import { createServer } from 'node:http';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { ConfigurationError, loadEnv, validateDatabaseTarget, validateRuntimeConfig } from './config/env.js';
import { createDatabase } from './config/db.js';
import { createLogger } from './config/logger.js';
import { createContentRepository } from './modules/shared/repository.js';
import { createPrivatePersistence } from './config/persistence.js';

export async function startServer({ config, logger, database, contentRepository, notifier }) {
  validateRuntimeConfig(config);
  validateDatabaseTarget(config);
  let shuttingDown = false;
  const repository = contentRepository ?? (database.connection ? createContentRepository(database.connection) : undefined);
  const persistence = database.connection ? createPrivatePersistence({ connection: database.connection, config, logger, notifier }) : undefined;
  const app = createApp({ config, logger, contentRepository: repository, persistence, isDatabaseReady: () => !shuttingDown && database.isReady() });
  const server = createServer(app);
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 5000;

  try {
    await database.connect();
    if (config.MONGODB_EXPECTED_DATABASE && database.connection?.name !== config.MONGODB_EXPECTED_DATABASE) {
      throw new ConfigurationError('Connected MongoDB database does not match MONGODB_EXPECTED_DATABASE.');
    }
    if (persistence) {
      await repository.ensureIndexes();
      await persistence.ensureIndexes();
    }
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen({ port: config.PORT, host: config.BIND_HOST }, () => {
        server.off('error', reject);
        resolve();
      });
    });
  } catch (error) {
    await database.disconnect().catch(() => {});
    if (error instanceof ConfigurationError) throw error;
    // Keep driver and startup details outside the error returned to callers.
    // eslint-disable-next-line preserve-caught-error
    throw new Error('Startup failed. Verify MongoDB availability and that PORT is available.');
  }

  logger.info({ event: 'server_listening', port: server.address().port }, 'HTTP server listening');

  let shutdownPromise;
  function shutdown() {
    if (shutdownPromise) return shutdownPromise;
    shuttingDown = true;
    logger.info({ event: 'shutdown_started' }, 'Stopping HTTP server and MongoDB');

    shutdownPromise = (async () => {
      let timer;
      try {
        await Promise.race([
          (async () => {
            await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
            await database.disconnect();
          })(),
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              server.closeAllConnections();
              reject(new Error('Graceful shutdown timed out.'));
            }, 10_000);
          }),
        ]);
        logger.info({ event: 'shutdown_complete' }, 'Shutdown complete');
      } finally {
        clearTimeout(timer);
      }
    })();
    return shutdownPromise;
  }

  return { app, server, shutdown };
}

async function main() {
  let logger;
  try {
    const config = loadEnv();
    logger = createLogger(config);
    const database = createDatabase({ config, logger });
    const runtime = await startServer({ config, logger, database });
    let stopping = false;
    const stop = async (exitCode, event) => {
      if (stopping) return;
      stopping = true;
      logger[exitCode ? 'fatal' : 'info']({ event }, 'Process stopping');
      try {
        await runtime.shutdown();
        process.exitCode = exitCode;
      } catch {
        logger.fatal({ event: 'shutdown_failed' }, 'Shutdown failed or exceeded 10 seconds');
        process.exit(1);
      }
    };
    process.once('SIGINT', () => void stop(0, 'sigint'));
    process.once('SIGTERM', () => void stop(0, 'sigterm'));
    process.once('uncaughtException', () => void stop(1, 'uncaught_exception'));
    process.once('unhandledRejection', () => void stop(1, 'unhandled_rejection'));
    runtime.server.on('error', () => void stop(1, 'http_server_error'));
  } catch (error) {
    if (error instanceof ConfigurationError) {
      process.stderr.write(`${error.message}\n`);
    } else if (logger) {
      logger.fatal({ event: 'startup_failed' }, 'Startup failed. Verify MongoDB availability, MONGODB_URI, and PORT.');
      if (!logger.isLevelEnabled('fatal')) {
        process.stderr.write('Startup failed. Verify MongoDB availability, MONGODB_URI, and PORT.\n');
      }
    } else {
      process.stderr.write('Server startup failed. Check backend configuration.\n');
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
