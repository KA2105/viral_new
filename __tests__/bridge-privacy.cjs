const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');

test('account switching isolates selections and ignores late responses from previous account', async () => {
  const filename = path.resolve(__dirname, '../src/components/BridgeFeed.tsx');
  let auth = { backendUserId: 1, token: 'one' };
  const readKeys = [];
  const channel = 'UC_x5XG1OV2P6uZZ5FSM9Ttw';
  const mockStorage = {
    getItem: async key => { readKeys.push(key); return key.endsWith(':1') ? JSON.stringify([{ id: channel, title: 'Old channel' }]) : '[]'; },
    setItem: async () => {},
  };
  const mod = new Module(filename, module);
  mod.filename = filename; mod.paths = module.paths;
  const originalRequire = mod.require.bind(mod);
  mod.require = id => {
    if (id === 'react-native') return {
      View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable',
      Linking: { openURL: async () => {} },
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      StyleSheet: { create: value => value },
    };
    if (id === '@react-native-async-storage/async-storage') return mockStorage;
    if (id === 'react-i18next') return { useTranslation: () => ({ t: key => key, i18n: { language: 'en' } }) };
    if (id === '../store/useAuth') return { useAuth: selector => selector(auth) };
    if (id === '../config/api') return { API_BASE_URL: 'https://example.test' };
    return originalRequire(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
  const originalFetch = global.fetch;
  let finishOld;
  global.fetch = () => new Promise(resolve => { finishOld = resolve; });
  let view;
  const settle = () => new Promise(resolve => setImmediate(resolve));
  try {
    await act(async () => { view = create(React.createElement(mod.exports.default)); await settle(); });
    assert.equal(typeof finishOld, 'function');
    auth = { backendUserId: 2, token: 'two' };
    await act(async () => { view.update(React.createElement(mod.exports.default)); await settle(); });
    await act(async () => {
      finishOld({ ok: true, json: async () => ({ channel: { id: channel, title: 'Old channel' }, cards: [{ id: 'old', title: 'PRIVATE OLD CARD', url: 'https://www.youtube.com/watch?v=abcdefghijk', publishedAt: '2026-12-12T10:00:00Z' }] }) });
      await settle();
    });
    assert.deepEqual(readKeys, ['viral_bridge_youtube_v1:1', 'viral_bridge_youtube_v1:2']);
    assert.ok(!JSON.stringify(view.toJSON()).includes('PRIVATE OLD CARD'));
    auth = { backendUserId: null, token: null };
    await act(async () => { view.update(React.createElement(mod.exports.default)); });
    assert.equal(view.toJSON(), null);
  } finally {
    if (view) await act(async () => { view.unmount(); });
    global.fetch = originalFetch;
  }
});
