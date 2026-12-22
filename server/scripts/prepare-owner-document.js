import { writeFile } from 'node:fs/promises';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { emailInput, passwordTools } from '../src/modules/auth/password.js';

export async function prepareOwnerDocument(args, input) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    database: { type: 'string' },
    'confirm-db': { type: 'string' },
    email: { type: 'string' },
    output: { type: 'string' },
  } });
  const { database, 'confirm-db': confirmation, email, output } = values;
  const normalizedEmail = emailInput.safeParse(email);
  if (new Set(tokens.map((token) => token.name)).size !== tokens.length
      || !['portfolio_cms_staging', 'portfolio_cms'].includes(database)
      || database !== confirmation || !normalizedEmail.success || !output || input.isTTY) {
    throw new Error('Explicit database confirmation, a valid owner email, a new output file, and protected stdin are required.');
  }

  input.setEncoding('utf8');
  let password = '';
  for await (const chunk of input) {
    password += chunk;
    if (password.length > 512) throw new Error('Password input exceeds the limit.');
  }
  const passwordHash = await passwordTools(12).hash(password.replace(/\r?\n$/, ''));
  const timestamp = { $date: new Date().toISOString() };
  await writeFile(output, JSON.stringify({
    _id: 'owner', email: normalizedEmail.data, role: 'owner', active: true,
    authVersion: 0, passwordHash, __v: 0, createdAt: timestamp, updatedAt: timestamp,
  }), { flag: 'wx', mode: 0o600 });
  return database;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  prepareOwnerDocument(process.argv.slice(2), process.stdin).then((database) => {
    process.stdout.write(`Prepared owner document for ${database}. No database connection was opened.\n`);
  }).catch(() => {
    process.stderr.write('Owner document preparation failed. Check arguments, password policy, stdin and destination permissions.\n');
    process.exitCode = 1;
  });
}
