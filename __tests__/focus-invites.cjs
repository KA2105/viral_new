require('../server/tests/load-ts.cjs');
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module'); const ts = require('typescript');
const { parseChainInvite } = require('../src/services/chainInvites.ts');
const { parseViralDeepLink } = require('../src/services/deepLinks.ts');

test('chain invitations support app and own HTTPS links; unrelated hosts and invalid tokens are rejected', () => {
  const code = '12345678-1234-1234-1234-123456789abc';
  assert.equal(parseChainInvite('viral://chain/12?invite=' + code).chainId, 12);
  assert.equal(parseViralDeepLink('https://viral-new.onrender.com/chain/12?invite=' + code).type, 'chain');
  assert.equal(parseChainInvite('https://evil.invalid/chain/12?invite=' + code), null);
  assert.equal(parseChainInvite('viral://chain/12?invite=invalid'), null);
  assert.equal(parseChainInvite('0:' + code), null);
});

test('Focus loads independent lists in parallel and shares duplicate hydration requests', async () => {
  const filename = path.resolve(__dirname, '../src/store/useFocusNetwork.ts');
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = id => id === '../config/api' ? { API_BASE_URL: 'https://focus.invalid' } : id === './useAuth' ? { useAuth: { getState: () => ({ backendUserId: 7, token: 'session-seven' }) } } : original(id);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
  const store = mod.exports.useFocusNetwork;
  const calls = []; const oldFetch = global.fetch; let resolveDiscover;
  global.fetch = async (url, options) => {
    calls.push(String(url)); assert.equal(options.headers.Authorization, 'Bearer session-seven');
    if (String(url).includes('/users/search') && !String(url).includes('page=2')) return new Promise(resolve => { resolveDiscover = resolve; });
    return { ok: true, json: async () => ({ items: String(url).includes('/friends/list') ? [{ id: 2, fullName: 'Friend' }] : [] }) };
  };
  try {
    const first = store.getState().hydrateAll({ userId: 7 });
    const second = store.getState().hydrateAll({ userId: 7 });
    assert.equal(calls.length, 3, 'friends and requests start before discover finishes; duplicate hydrate starts nothing');
    resolveDiscover({ ok: true, json: async () => ({ items: [{ id: 3, fullName: 'Discover' }] }) });
    await Promise.all([first, second]);
    assert.equal(store.getState().friends.length, 1);
    assert.equal(store.getState().hydrated, true);
    assert.equal(store.getState().discover.length, 2);
  } finally { global.fetch = oldFetch; }
});
