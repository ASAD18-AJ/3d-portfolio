import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from '../src/config/env.js';
import { createDatabase } from '../src/config/db.js';
import { disposableTarget } from '../src/config/isolation.js';
import { createLogger } from '../src/config/logger.js';
import { startServer } from '../src/server.js';
import { createContentRepository } from '../src/modules/shared/repository.js';
import { createAdminContentService } from '../src/modules/shared/admin.service.js';
import { buildMigrationPlan, loadPortfolioSource } from '../src/migration/source.js';

// Opt-in acceptance check: creates only an isolated temporary MongoDB instance.
// Phase 3's npm test integration fixtures launch separate disposable instances too.
async function availablePort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((done) => probe.close(done));
  return port;
}

async function waitFor(check, message, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error(message);
}

function portIsOpen(port) {
  return new Promise((done) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    const finish = (open) => { socket.destroy(); done(open); };
    socket.setTimeout(500, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

const temporaryRoot = await realpath(tmpdir());
const directory = await mkdtemp(join(temporaryRoot, 'portfolio-cms-smoke-'));
const mongoPort = await availablePort();
let httpPort = await availablePort();
while (httpPort === mongoPort) httpPort = await availablePort();
const config = parseEnv({
  NODE_ENV: 'test',
  PORT: String(httpPort),
  MONGODB_URI: `mongodb://127.0.0.1:${mongoPort}/portfolio_cms_smoke_${process.pid}`,
  CORS_ORIGIN: 'http://localhost:5173',
  LOG_LEVEL: 'info',
  SESSION_SECRET: randomBytes(48).toString('base64url'),
  BCRYPT_COST: '4',
});
const logger = createLogger(config);
console.log(`SMOKE_TARGET ${JSON.stringify(disposableTarget(config.MONGODB_URI))}`);
let mongo;
let runtime;
let checkpoint = 'MongoDB startup';

async function runSeed(args) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./seed-portfolio.js', import.meta.url)), ...args], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  let errors = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { errors += chunk; });
  try {
    const [code] = await once(child, 'exit', { signal: AbortSignal.timeout(20_000) });
    assert.equal(code, 0, errors);
    return JSON.parse(output);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }
}

async function startMongo() {
  let launchError;
  mongo = spawn(process.argv[2] ?? 'mongod', [
    '--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', String(mongoPort),
    '--logpath', join(directory, 'mongo.log'), '--logappend',
  ], { windowsHide: true, stdio: 'ignore' });
  mongo.once('error', () => { launchError = true; });
  await waitFor(async () => {
    if (launchError || mongo.exitCode !== null) {
      throw new Error('Temporary MongoDB could not start. Check the mongod executable and local prerequisites.');
    }
    return portIsOpen(mongoPort);
  }, 'Temporary MongoDB did not become reachable.');
}

async function stopMongo() {
  if (!mongo || !mongo.pid || mongo.exitCode !== null) return;
  const exited = once(mongo, 'exit', { signal: AbortSignal.timeout(10_000) });
  // Deliberate abrupt stop to verify connection-loss detection and recovery.
  mongo.kill('SIGKILL');
  await exited;
  mongo = undefined;
}

async function response(path) {
  return fetch(`http://127.0.0.1:${httpPort}/api/v1/${path}`, { signal: AbortSignal.timeout(2000) });
}

try {
  await startMongo();
  const database = createDatabase({ config, logger });
  runtime = await startServer({ config, logger, database });
  assert.equal((await response('health')).status, 200);
  assert.equal((await response('ready')).status, 200);

  checkpoint = 'seed dry runs';
  const repository = createContentRepository(database.connection);
  const collectionsBeforePreview = (await database.connection.db.listCollections().toArray()).map((item) => item.name).sort();
  const expected = { projects: 7, experiences: 3, skills: 30, testimonials: 6, site_settings: 1 };
  const dry = await runSeed([]);
  assert.equal(dry.writes, 0);
  assert.deepEqual(dry.sourceCounts, expected);
  const localArgs = ['--local-uri', config.MONGODB_URI];
  const inspected = await runSeed(localArgs);
  assert.equal(inspected.writes, 0);
  assert.ok(Object.values(inspected.databaseCounts).every((count) => count === 0));
  assert.deepEqual((await database.connection.db.listCollections().toArray()).map((item) => item.name).sort(), collectionsBeforePreview);

  checkpoint = 'seed CLI apply';
  const applied = await runSeed([...localArgs, '--apply']);
  assert.equal(applied.writes, 47);
  for (const [kind, count] of Object.entries(expected)) assert.equal(await repository.count(kind), count);
  assert.deepEqual((await (await response('projects')).json()).data, []);
  assert.equal((await response('site-settings')).status, 404);

  checkpoint = 'seed rerun preserves edits';
  const projects = createAdminContentService('projects', repository);
  let current = await repository.findOne('projects', { legacyKey: 'professional:innovora' });
  current = await projects.update(String(current._id), { title: `${current.title} (local smoke edit)` }, { version: current.__v });
  const beforeRerun = await repository.getById('projects', String(current._id));
  const repeated = await runSeed([...localArgs, '--apply']);
  assert.equal(repeated.writes, 0);
  assert.equal(repeated.skipped, 47);
  assert.deepEqual(await repository.getById('projects', String(current._id)), beforeRerun);
  for (const [kind, count] of Object.entries(expected)) assert.equal(await repository.count(kind), count);

  checkpoint = 'real MongoDB unique indexes and concurrency';
  const plan = await buildMigrationPlan(await loadPortfolioSource());
  await assert.rejects(repository.insert('projects', { ...plan.records[0].record, legacyKey: 'smoke:slug-conflict' }), (error) => error.code === 11000);
  await assert.rejects(repository.insert('projects', { ...plan.records[0].record, slug: 'smoke-legacy-conflict' }), (error) => error.code === 11000);
  await assert.rejects(repository.insert('site_settings', plan.records.find((item) => item.kind === 'site_settings').record), (error) => error.code === 11000);
  const competing = await Promise.allSettled([
    projects.update(String(current._id), { caption: 'First concurrency smoke edit' }, { version: current.__v }),
    projects.update(String(current._id), { caption: 'Second concurrency smoke edit' }, { version: current.__v }),
  ]);
  assert.equal(competing.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(competing.find((item) => item.status === 'rejected').reason.code, 'VERSION_CONFLICT');

  checkpoint = 'public projection and publication';
  current = await repository.getById('projects', String(current._id));
  current = await projects.approve(String(current._id), { version: current.__v, resolvedFlags: current.reviewFlags });
  current = await projects.publish(String(current._id), { version: current.__v });
  const visible = await (await response('projects')).json();
  assert.equal(visible.meta.total, 1);
  assert.equal(visible.data[0].title, current.title);
  assert.equal(visible.data[0].legacyKey, undefined);
  assert.equal(visible.data[0].reviewFlags, undefined);
  assert.equal((await response('projects/xora-ai-video-editor')).status, 404);
  assert.equal((await response('projects/effortless-hair-perfection-made-simple-with-beauty')).status, 404);
  assert.deepEqual((await (await response('testimonials')).json()).data, []);
  console.log(`PHASE 2 SEED SMOKE PASSED: ${JSON.stringify({ counts: expected, inserted: applied.writes, rerunInserted: repeated.writes, skipped: repeated.skipped, warnings: applied.warnings.length, editsPreserved: true, uniqueIndexes: true, versionConflict: true, publicProjection: true, dryRunCollectionsCreated: 0 })}`);

  checkpoint = 'connection loss and recovery';
  await stopMongo();
  await waitFor(async () => (await response('ready')).status === 503, 'Readiness did not detect a MongoDB stop.');
  assert.equal((await response('health')).status, 200);

  await startMongo();
  await waitFor(async () => (await response('ready')).status === 200, 'Readiness did not recover after MongoDB restarted.');

  await runtime.shutdown();
  assert.equal(runtime.server.listening, false);
  assert.equal(database.isReady(), false);
  runtime = undefined;
  await stopMongo();

  checkpoint = 'unavailable database startup';
  const unavailableDatabase = createDatabase({ config, logger });
  await assert.rejects(startServer({ config, logger, database: unavailableDatabase }), /Startup failed/);
  console.log('SMOKE PASSED: health 200; connected ready 200; stopped DB ready 503; liveness 200 during outage; recovered ready 200; HTTP and DB shutdown; unavailable DB startup rejected.');
} catch {
  console.error(`SMOKE FAILED at ${checkpoint}: inspect lifecycle events and local MongoDB prerequisites.`);
  process.exitCode = 1;
} finally {
  if (runtime) await runtime.shutdown();
  await stopMongo();
  // Verify the resolved cleanup target is the specific directory we created.
  const target = resolve(directory);
  assert.equal(dirname(target), temporaryRoot);
  assert.ok(basename(target).startsWith('portfolio-cms-smoke-'));
  await rm(target, { recursive: true, force: true });
}
