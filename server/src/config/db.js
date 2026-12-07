import mongoose from 'mongoose';

export function createDatabase({ config, logger, client = new mongoose.Mongoose() }) {
  client.set('bufferCommands', false);
  client.set('strictQuery', true);

  // Driver messages may embed a URI or credentials, so log lifecycle events only.
  client.connection.on('connected', () => logger.info({ event: 'database_connected' }, 'MongoDB connected'));
  client.connection.on('disconnected', () => logger.warn({ event: 'database_disconnected' }, 'MongoDB disconnected'));
  client.connection.on('error', () => logger.error({ event: 'database_error' }, 'MongoDB connection error; check database availability and configuration'));

  return {
    connection: client.connection,
    isReady: () => client.connection.readyState === 1,
    async connect() {
      logger.info({ event: 'database_connecting' }, 'Connecting to MongoDB');
      try {
        await client.connect(config.MONGODB_URI, {
          serverSelectionTimeoutMS: 5000,
          connectTimeoutMS: 5000,
          heartbeatFrequencyMS: 2000,
          socketTimeoutMS: 45000,
          maxPoolSize: 10,
          minPoolSize: 0,
          autoIndex: config.NODE_ENV !== 'production',
        });
      } catch {
        logger.error({ event: 'database_connection_failed' }, 'Unable to connect to MongoDB; verify MONGODB_URI, network access, and database availability');
        throw new Error('MongoDB connection failed.');
      }
    },
    async disconnect() {
      await client.disconnect();
      logger.info({ event: 'database_closed' }, 'MongoDB connection closed');
    },
  };
}
