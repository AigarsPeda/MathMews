/** Verify native status-bar control survives Expo generation and theme changes. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const plist = createRequire(import.meta.url)('@expo/plist').default;

const config = JSON.parse(execFileSync(process.execPath,
  ['node_modules/expo/bin/cli', 'config', '--type', 'introspect', '--json'],
  { encoding: 'utf8', env: { ...process.env, EXPO_NO_DOTENV: '1' } }));
assert.equal(config._internal.modResults.ios.infoPlist.UIViewControllerBasedStatusBarAppearance, true,
  'Expo prebuild must retain view-controller-based status bars');
assert.equal(config._internal.modResults.ios.infoPlist.CFBundleDisplayName, config.name);
assert.equal(config._internal.modResults.android.strings.resources.string.find(item => item.$.name === 'app_name')?._, config.name);
for (const nativePlist of ['ios/Zinika/Info.plist', 'ios/MathMews/Info.plist']) {
  if (!fs.existsSync(nativePlist)) continue;
  const native = plist.parse(fs.readFileSync(nativePlist, 'utf8'));
  assert.equal(native.CFBundleDisplayName, config.name, 'Regenerate the native app name with Expo prebuild');
  assert.equal(native.UIViewControllerBasedStatusBarAppearance, true,
    'The existing native project must use the same status-bar mode');
}

let colorScheme = 'light';
const platform = { OS: 'ios' };
const module = { exports: {} };
const code = ts.transpileModule(fs.readFileSync('app/_layout.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
vm.runInNewContext(code, { module, exports: module.exports, require: id => {
  if (id === 'react') return { useEffect() {}, useState: initial => [initial, () => {}] };
  if (id === 'react/jsx-runtime') return {
    jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }),
  };
  if (id === 'react-native') return {
    View: 'View', useColorScheme: () => colorScheme,
    Platform: platform,
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
  };
  if (id === 'react-native-safe-area-context') return { SafeAreaProvider: 'SafeAreaProvider', initialWindowMetrics: null };
  if (id === 'expo-router') return {
    Stack: { Screen: 'Screen' }, ThemeProvider: 'ThemeProvider', DarkTheme: 'dark', DefaultTheme: 'light',
  };
  assert.notEqual(id, 'expo-status-bar', 'The root must not mount legacy global status-bar control');
  return new Proxy({}, { get: (_, name) => name === 'GameColors' ? { background: '#FFF5EB' } : name });
} });
function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  return node?.props ? [node, ...nodes(node.props.children)] : [];
}
for (const os of ['ios', 'android']) for (const [theme, expectedStyle] of [['light', 'dark'], ['dark', 'light'], [null, 'dark']]) {
  platform.OS = os;
  colorScheme = theme;
  const stack = nodes(module.exports.default()).find(node => node.type?.Screen === 'Screen');
  assert.equal(stack.props.screenOptions.statusBarStyle, expectedStyle,
    'Native-stack status-bar text must follow the system theme');
  for (const route of ['index', 'onboarding/name-pet']) {
    const screen = nodes(stack).find(node => node.props.name === route);
    assert.equal(screen.props.options.statusBarStyle, 'dark',
      `${os}/${theme}: ${route} must keep status icons readable over the mint cover and light safe area`);
  }
  assert.equal(stack.props.screenOptions.animation, os === 'ios' ? 'simple_push' : 'slide_from_right',
    'iOS must use a transition that supports a custom duration');
  assert.equal(stack.props.screenOptions.animationDuration, 220);
  assert.equal(stack.props.screenOptions.gestureEnabled, true, 'Faster transitions retain native back gestures');
}
console.log('Verified generated/native status bars, theme changes and native transition settings on iOS and Android.');
