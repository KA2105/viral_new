const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const express = require('express');
const https = require('https');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const filename = path.resolve(__dirname, '../src/bridge.ts');
const mod = new Module(filename, module);
mod.filename = filename;
mod.paths = module.paths;
mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
const { parseChannel, bridgeRouter } = mod.exports;

test('channel validation rejects foreign hosts and malformed channels', () => {
  assert.deepEqual(parseChannel('https://youtube.com/@example'), { forHandle: '@example' });
  assert.deepEqual(parseChannel('UC_x5XG1OV2P6uZZ5FSM9Ttw'), { id: 'UC_x5XG1OV2P6uZZ5FSM9Ttw' });
  for (const input of ['https://youtube.com.evil.test/@example', 'https://localhost/@example', 'https://youtube.com:444/@example', 'https://youtube.com/watch?v=123', '', '@a']) assert.throws(() => parseChannel(input));
});

test('authenticated private endpoint, configuration, cache and safe outbound cards', async () => {
  const originalGet = https.get;
  const oldKey = process.env.YOUTUBE_API_KEY;
  let upstreamCalls = 0;
  const app = express();
  app.use((req, res, next) => { if (req.headers.authorization === 'Bearer test-session') req.authUserId = 1; next(); });
  app.use('/bridge', bridgeRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/bridge/youtube?channel=@example`;
  const headers = { Authorization: 'Bearer test-session' };
  try {
    assert.equal((await fetch(base)).status, 401);
    delete process.env.YOUTUBE_API_KEY;
    assert.equal((await fetch(base, { headers })).status, 503);
    process.env.YOUTUBE_API_KEY = 'test-key';
    https.get = (url, callback) => {
      upstreamCalls++;
      const request = new EventEmitter();
      request.setTimeout = () => request;
      request.destroy = error => request.emit('error', error);
      process.nextTick(() => {
        const response = new EventEmitter(); response.statusCode = 200; callback(response);
        const body = String(url).includes('/channels?')
          ? { items: [{ id: 'UC_x5XG1OV2P6uZZ5FSM9Ttw', snippet: { title: 'Example' }, contentDetails: { relatedPlaylists: { uploads: 'uploads' } } }] }
          : { items: [{ snippet: { title: 'Video' }, contentDetails: { videoId: 'abcdefghijk', videoPublishedAt: '2026-12-12T10:00:00Z' } }, { contentDetails: { videoId: 'javascript:bad' } }] };
        response.emit('data', JSON.stringify(body)); response.emit('end');
      });
      return request;
    };
    const response = await fetch(base, { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const data = await response.json();
    assert.equal(data.cards.length, 1);
    assert.equal(data.cards[0].url, 'https://www.youtube.com/watch?v=abcdefghijk');
    await fetch(base, { headers });
    assert.equal(upstreamCalls, 2, 'second request uses cached channel and uploads');
    assert.equal((await fetch(base.replace('@example', 'https://evil.test'), { headers })).status, 400);
  } finally {
    https.get = originalGet;
    if (oldKey === undefined) delete process.env.YOUTUBE_API_KEY; else process.env.YOUTUBE_API_KEY = oldKey;
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
