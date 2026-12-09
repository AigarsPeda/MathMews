/** Exercise the shared room menu, including taps on transparent room objects. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

let hooks, index;
const element = (type, props) => ({ type, props });
const mocks = {
  react: {
    useState(initial) {
      const slot = index++;
      const state = hooks;
      if (!(slot in state)) state[slot] = initial;
      return [state[slot], value => { state[slot] = value; }];
    },
    useRef(initial) { const slot = index++; return hooks[slot] ??= { current: initial }; },
  },
  'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: 'Fragment' },
  'react-native': { Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: styles => styles } },
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 40, bottom: 30, left: 0, right: 0 }) },
  'expo-font': { useFonts: () => [true] },
  '@/components/ui/AppIcon': { AppIcon: 'AppIcon' },
  '@/constants/game': { GameColors: { primaryDark: 'berry' } },
  '@/constants/puzzle-fonts': { PuzzleFontAssets: { MewsNunito700: 1 } },
};
const exports = {};
const { outputText } = ts.transpileModule(fs.readFileSync('components/ui/AppActionMenu.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
});
vm.runInNewContext(outputText, { exports, require: id => { assert.ok(id in mocks, id); return mocks[id]; } });
function render(component, props, slots) {
  hooks = slots; index = 0;
  function nodes(node) {
    if (Array.isArray(node)) return node.flatMap(nodes);
    return node?.props ? [node, ...nodes(node.props.children)] : [];
  }
  return nodes(component(props));
}

const selected = [];
const props = {
  label: 'Cat actions', size: { width: 44, height: 44 }, children: element('View', {}),
  actions: [
    { label: 'Sleep', icon: 'sleep', section: 'Care', onPress: () => selected.push('sleep') },
    { label: 'Grow', icon: 'zoom-in', section: 'Care', disabled: true, onPress: () => selected.push('grow') },
    { label: 'Remove', icon: 'trash', section: 'Tools', destructive: true, onPress: () => selected.push('remove') },
  ],
};

function openAt(x, y, menuProps = {}) {
  const slots = [];
  const room = (extra = {}) => render(exports.AppActionMenu, { ...props, ...menuProps, ...extra }, slots);
  const trigger = room().find(node => node.type === 'Pressable');
  assert.equal(trigger.props.style[1], props.size);
  trigger.props.ref.current = { measureInWindow: callback => callback(x, y, 44, 44) };
  trigger.props.onPress();
  const popover = room().find(node => typeof node.type === 'function');
  const menuSlots = [];
  const menu = () => render(popover.type, popover.props, menuSlots);
  menu().find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 360, height: 700 } } });
  const tree = menu();
  const card = tree.find(node => node.props.accessibilityRole === 'menu');
  return { tree, room, position: card.props.style[1], items: tree.filter(node => node.props.accessibilityRole === 'menuitem') };
}

const top = openAt(12, 68);
assert.equal(top.position.top, 118);
assert.equal(top.position.left, 12);
assert.equal(top.tree.filter(node => node.type === 'AppIcon').map(node => node.props.name).join(), 'sleep,zoom-in,trash');
assert.equal(top.items.map(node => node.props.accessibilityLabel).join(), 'Sleep,Grow,Remove');
assert.equal(top.items[1].props.disabled, true);
assert.equal(top.tree.filter(node => node.type === 'Text')[2].props.style.flat().some(s => s?.color === 'berry'), true);
assert.equal(top.tree.filter(node => node.type === 'View' && node.props.style?.height === 1).length, 1);
top.items[1].props.onPress();
assert.deepEqual(selected, []);
top.items[0].props.onPress();
top.items[0].props.onPress();
assert.deepEqual(selected, ['sleep']);
assert.ok(!top.room().some(node => typeof node.type === 'function'));

const grouped = openAt(12, 68, {
  showSectionTitles: true,
  actions: props.actions.map((action, index) => ({ ...action, icon: undefined, selected: index === 1 })),
});
assert.deepEqual(grouped.tree.filter(node => node.props.accessibilityRole === 'header').map(node => node.props.children), ['Care', 'Tools']);
assert.deepEqual(grouped.items.map(node => node.props.accessibilityState.selected), [false, true, false]);
assert.deepEqual(grouped.tree.filter(node => node.type === 'AppIcon').map(node => node.props.name), ['check']);

const edge = openAt(312, 600);
assert.equal(edge.position.bottom, 106);
assert.equal(edge.position.left + edge.position.width, 352);
assert.equal(edge.position.maxHeight, 546);
for (const dismiss of [
  tree => tree.find(node => node.type === 'Modal').props.onRequestClose(),
  tree => tree.find(node => node.props.accessibilityLabel === 'common.close').props.onPress(),
  tree => tree.find(node => node.props.onAccessibilityEscape).props.onAccessibilityEscape(),
]) {
  const { tree, room } = openAt(10, 100);
  dismiss(tree);
  assert.ok(!room().some(node => typeof node.type === 'function'));
}
for (const change of [{ blocked: true }, { actions: [] }]) {
  const { room } = openAt(0, 0);
  assert.ok(room(change).find(node => node.type === 'Pressable').props.disabled);
  assert.ok(!room().some(node => typeof node.type === 'function'));
}
assert.deepEqual(selected, ['sleep']);
console.log('Verified shared room menu placement, action groups, icons, disabled and destructive actions, dismissal and duplicate-tap handling.');
