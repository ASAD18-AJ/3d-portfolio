import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { startServer } from '../src/server.js';
import { config, logger } from './support/fixtures.js';

test('server waits for MongoDB before listening and closes both resources', async (t) => {
  let allowConnection;
  let connected = false;
  let disconnects = 0;
  const events = [];
  const database = {
    isReady: () => connected,
    connect: () => new Promise((resolve) => { allowConnection = () => { connected = true; resolve(); }; }),
    disconnect: async () => { connected = false; disconnects += 1; },
  };
  const pending = startServer({
    config: { ...config, PORT: 0 },
    logger: { info: (entry) => events.push(entry.event), warn: () => {}, error: () => {} },
    database,
  });
  assert.equal(events.includes('server_listening'), false);
  allowConnection();
  const runtime = await pending;
  t.after(() => runtime.shutdown());
  await request(runtime.server).get('/api/v1/ready').expect(200);
  assert.ok(events.includes('server_listening'));
  await runtime.shutdown();
  assert.equal(runtime.server.listening, false);
  assert.equal(disconnects, 1);
});

test('a failed MongoDB startup rejects, cleans up, and never announces listening', async () => {
  let disconnected = false;
  const events = [];
  await assert.rejects(startServer({
    config: { ...config, PORT: 0 },
    logger: { info: (entry) => events.push(entry.event) },
    database: {
      isReady: () => false,
      connect: async () => { throw new Error('private-test-marker'); },
      disconnect: async () => { disconnected = true; },
    },
  }), /Startup failed/);
  assert.equal(disconnected, true);
  assert.equal(events.includes('server_listening'), false);
});

test('shutdown immediately disables readiness and repeated calls share one shutdown', async (t) => {
  let finishDisconnect;
  const runtime = await startServer({
    config: { ...config, PORT: 0 },
    logger,
    database: {
      isReady: () => true,
      connect: async () => {},
      disconnect: () => new Promise((resolve) => { finishDisconnect = resolve; }),
    },
  });
  t.after(() => runtime.server.closeAllConnections());
  const pending = runtime.shutdown();
  assert.equal(runtime.shutdown(), pending);
  await request(runtime.app).get('/api/v1/ready').expect(503);
  finishDisconnect();
  await pending;
});
