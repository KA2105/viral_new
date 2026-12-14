const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

test('remote refresh preserves task type, uses canonical likes and retains distinct reposts', async () => {
  const data = new Map();
  const storage = { loadJson: async key => data.has(key) ? JSON.parse(data.get(key)) : null, saveJson: async (key, value) => data.set(key, JSON.stringify(value)) };
  data.set('feed_v1_like_overrides:7', JSON.stringify({ '1': 99 }));
  const auth = { backendUserId: 7, userId: '7', token: 'session', sessionActive: true };
  const useAuth = selector => selector(auth); useAuth.getState = () => auth;
  const filename = path.resolve(__dirname, '../src/store/useFeed.ts');
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = module.paths;
  const originalRequire = mod.require.bind(mod);
  mod.require = id => id === '../storage' ? storage : id === './useAuth' ? { useAuth } : id === '../config/api' ? { API_BASE_URL: 'https://feed.invalid' } : id === '../data/feed' ? { INITIAL_FEED: [] } : originalRequire(id);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
  const store = mod.exports.useFeed;
  const originalFetch = global.fetch;
  const records = [{ id: 1, userId: 1, author: 'One', taskTitle: 'Task stays visible', note: 'Details', isFreePost: false, likes: 4, likedByMe: true, createdAt: '2026-12-12T12:00:00Z' },
    { id: 2, userId: 2, author: 'Two', originalPostId: 1, taskTitle: 'Task stays visible', note: 'Details', isFreePost: false, likes: 0, likedByMe: false, createdAt: '2026-12-12T13:00:00Z' }];
  global.fetch = async () => ({ ok: true, status: 200, json: async () => records });
  try {
    await store.getState().hydrate();
    let posts = store.getState().posts;
    assert.equal(posts.length, 2);
    assert.equal(posts.find(p => p.id === '1').title, 'Task stays visible');
    assert.equal(posts.find(p => p.id === '1').isTaskCard, true);
    assert.equal(posts.find(p => p.id === '1').likes, 4);
    assert.equal(posts.find(p => p.id === '2').repostOfId, '1');
    records[0].likes = 6;
    await store.getState().hydrate();
    posts = store.getState().posts;
    assert.equal(posts.find(p => p.id === '1').likes, 6);
    assert.equal(posts.find(p => p.id === '1').isTaskCard, true);
    records.push({id:3,userId:8,chainId:10,postType:'chain-join',chainCard:{id:10,completed:0},createdAt:'2026-12-12T14:00:00Z'});
    await store.getState().hydrate();
    assert.ok(store.getState().posts.some(p=>p.chainId===10));
    assert.ok(!JSON.parse(data.get('feed_v1')).some(p=>p.chainId), 'chain cards must not persist offline');
    records.pop(); await store.getState().hydrate();
    assert.ok(!store.getState().posts.some(p=>p.chainId), 'revoked chain cards disappear on refresh');
  } finally { store.getState().clearAll(); global.fetch = originalFetch; }
});
