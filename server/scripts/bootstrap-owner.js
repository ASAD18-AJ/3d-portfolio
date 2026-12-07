import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { disposableTarget } from '../src/config/isolation.js';
import { parseEnv } from '../src/config/env.js';
import { createDatabase } from '../src/config/db.js';
import { createLogger } from '../src/config/logger.js';
import { authModels } from '../src/modules/auth/auth.model.js';
import { bootstrapOwner } from '../src/modules/auth/password.js';
import { ApiError } from '../src/utils/ApiError.js';

export function bootstrapArguments(args) {
  const values = {};
  for (let index = 0; index < args.length; index += 1) {
    const name = args[index];
    if (['--password-stdin', '--rotate-password'].includes(name) && !values[name]) values[name] = true;
    else if (['--local-uri', '--confirm-db', '--email'].includes(name) && values[name] === undefined && args[index + 1]) values[name] = args[++index];
    else throw new ApiError(422, 'INVALID_ARGUMENT', 'Use an explicit disposable --local-uri, exact --confirm-db, --email and --password-stdin. Password arguments and Atlas bootstrap are forbidden.');
  }
  const target = disposableTarget(values['--local-uri']);
  if (values['--confirm-db'] !== target.database || !values['--password-stdin'] || !values['--email']) {
    throw new ApiError(422, 'BOOTSTRAP_CONFIRMATION_REQUIRED', 'Confirm the exact disposable database and provide --email and --password-stdin.');
  }
  return { uri: values['--local-uri'], target, email: values['--email'], rotate: Boolean(values['--rotate-password']) };
}

async function stdinPassword() {
  if (process.stdin.isTTY) throw new ApiError(422, 'PROTECTED_STDIN_REQUIRED', 'Pipe a securely prompted password through stdin; terminal echo and password arguments are forbidden.');
  process.stdin.setEncoding('utf8');
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 512) throw new ApiError(422, 'PASSWORD_INVALID', 'Password input exceeds the limit.');
  }
  return input.replace(/\r?\n$/, '');
}

export async function bootstrapCli(args, readPassword = stdinPassword) {
  const input = bootstrapArguments(args);
  process.stderr.write(`BOOTSTRAP_TARGET ${JSON.stringify(input.target)}\n`);
  const password = await readPassword();
  const config = parseEnv({ NODE_ENV: 'test', MONGODB_URI: input.uri, CORS_ORIGIN: 'http://localhost:5173', LOG_LEVEL: 'silent' });
  const database = createDatabase({ config, logger: createLogger(config) });
  try {
    await database.connect();
    if (database.connection.name !== input.target.database) throw new ApiError(422, 'DATABASE_MISMATCH', 'Connected bootstrap database differs from the confirmed target.');
    const { Owner } = authModels(database.connection);
    return await bootstrapOwner({ Owner, email: input.email, password, rotate: input.rotate, cost: 12 });
  } finally { await database.disconnect(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  bootstrapCli(process.argv.slice(2)).then((result) => process.stdout.write(`${JSON.stringify(result)}\n`)).catch((error) => {
    process.stderr.write(`${error instanceof ApiError ? `${error.code}: ${error.message}` : 'BOOTSTRAP_FAILED: Check disposable database and input requirements.'}\n`);
    process.exitCode = 1;
  });
}
