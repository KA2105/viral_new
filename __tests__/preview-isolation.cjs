const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
function api(preview) {
  const filename = path.resolve(__dirname, '../src/config/api.ts');
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = id => id === '../i18n' ? { t: key => key } : id === './preview' ? { PREVIEW_MODE: preview, PREVIEW_API_URL: 'http://localhost:4100' } : id === 'react-native' ? { Platform: { OS: 'android' } } : original(id);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
  return mod.exports;
}
test('preview uses loopback only and does not fall back to production on a connection failure', async () => {
  const previousDev = global.__DEV__, previousFetch = global.fetch; global.__DEV__ = false;
  const requests = [];
  global.fetch = async url => { requests.push(String(url)); throw new Error('Network request failed'); };
  try {
    const preview = api(true); assert.equal(preview.API_BASE_URL, 'http://localhost:4100');
    await assert.rejects(preview.getMe(1));
    assert.ok(requests.length > 0); assert.ok(requests.every(url => url.startsWith('http://localhost:4100/')));
    assert.equal(api(false).API_BASE_URL, 'https://viral-new.onrender.com');
  } finally { global.__DEV__ = previousDev; global.fetch = previousFetch; }
});

test('preview notification module loads without a Firebase app and never registers background handlers', async () => {
  const filename = path.resolve(__dirname, '../src/services/pushNotifications.ts');
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = module.paths;
  let firebaseCalls = 0;
  const messaging = () => { firebaseCalls++; throw new Error('No default Firebase app'); };
  const original = mod.require.bind(mod);
  mod.require = id => id === '../config/preview' ? { PREVIEW_MODE: true }
    : id === 'react-native' ? { DeviceEventEmitter: { emit() {} }, PermissionsAndroid: {}, Platform: { OS: 'android', Version: 35 } }
    : id === '@react-native-async-storage/async-storage' ? { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} }
    : id === '@react-native-firebase/messaging' ? messaging
    : id === '../config/api' ? { API_BASE_URL: 'http://localhost:4100' }
    : id === '../store/useAuth' ? { useAuth: { getState: () => ({}) } } : original(id);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
  assert.equal(typeof mod.exports.installPushOpenHandlers(), 'function');
  assert.equal(typeof await mod.exports.registerPushDevice({ userId: 1 }), 'function');
  assert.equal(firebaseCalls, 0);
});
