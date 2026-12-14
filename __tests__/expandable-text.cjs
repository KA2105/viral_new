const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module');
const ts = require('typescript'); const React = require('react'); const { create, act } = require('react-test-renderer');

test('read-more follows actual line layout rather than character count and toggles without opening the card', () => {
  const filename = path.resolve(__dirname, '../src/components/ExpandableText.tsx');
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = id => id === 'react-native' ? { View: 'View', Text: 'Text', Pressable: 'Pressable' } : id === 'react-i18next' ? { useTranslation: () => ({ t: (key, fallback) => fallback }) } : original(id);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText, filename);
  let view; act(() => { view = create(React.createElement(mod.exports.default, { text: 'Short text on a narrow screen' })); });
  try {
    const measure = view.root.findAllByType('Text').find(node => node.props.onTextLayout);
    act(() => measure.props.onTextLayout({ nativeEvent: { lines: Array(6).fill({}) } }));
    const visible = () => view.root.findAllByType('Text').find(node => node.props.numberOfLines === 5);
    assert.ok(visible());
    let stopped = false;
    act(() => view.root.findByType('Pressable').props.onPress({ stopPropagation: () => { stopped = true; } }));
    assert.equal(stopped, true); assert.equal(visible(), undefined);
    act(() => measure.props.onTextLayout({ nativeEvent: { lines: Array(3).fill({}) } }));
    assert.equal(view.root.findAllByType('Pressable').length, 0);
  } finally { act(() => view.unmount()); }
});
