/** Exercise the shared room menu, including taps on transparent room objects. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createGameLoader } from './game-loader.mjs';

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
  'react-native': { Image: 'Image', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: styles => styles } },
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
function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  return node?.props ? [node, ...nodes(node.props.children)] : [];
}
function render(component, props, slots) {
  hooks = slots; index = 0;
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

function openAt(x, y, menuProps = {}, nativeEvent) {
  const slots = [];
  const room = (extra = {}) => render(exports.AppActionMenu, { ...props, ...menuProps, ...extra }, slots);
  const trigger = room().find(node => node.type === 'Pressable');
  const size = menuProps.size ?? props.size;
  assert.equal(trigger.props.style[1], size);
  trigger.props.ref.current = { measureInWindow: callback => callback(x, y, size.width, size.height) };
  trigger.props.onPress({ nativeEvent });
  const popover = room().find(node => typeof node.type === 'function');
  const menuSlots = [];
  const menu = () => render(popover.type, popover.props, menuSlots);
  menu().find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 360, height: 700 } } });
  const tree = menu();
  const card = tree.find(node => node.props.accessibilityRole === 'menu');
  return { tree, room, position: card.props.style[1], items: tree.filter(node => node.props.accessibilityRole === 'menuitem') };
}

// Two taps on the same large, transparent target follow the finger, even when
// the room's local coordinates differ from the full-screen modal's coordinates.
const sofa = { size: { width: 200, height: 200 } };
const first = openAt(80, 220, sofa, { pageX: 135, pageY: 285, locationX: 55, locationY: 65 });
assert.equal(first.position.left + first.position.width / 2, 135);
assert.equal(first.position.top, 291);
const second = openAt(80, 220, sofa, { pageX: 225, pageY: 390, locationX: 145, locationY: 170 });
assert.equal(second.position.left + second.position.width / 2, 225);
assert.equal(second.position.bottom, 316);
assert.equal(second.position.maxHeight, 336);

const upperLeft = openAt(0, 40, {}, { pageX: 4, pageY: 42 });
assert.equal(upperLeft.position.left, 8);
assert.equal(upperLeft.position.top, 48);
const lowerRight = openAt(316, 626, {}, { pageX: 355, pageY: 665 });
assert.equal(lowerRight.position.left + lowerRight.position.width, 352);
assert.equal(lowerRight.position.bottom, 41);

// Accessibility activation without usable coordinates stays beside the control.
const top = openAt(12, 68);
assert.equal(top.position.top, 118);
assert.equal(top.position.left, 12);
assert.deepEqual(openAt(12, 68, {}, { pageX: 0, pageY: 0 }).position, top.position);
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

// A furniture row has one visible title and a separate, unambiguous
// accessibility target for each resident. Use the same callbacks as the game.
const load = createGameLoader();
const { householdMenu } = load('@/components/pet/household-menu');
const { CAT_FACES, CAT_SKIN_IDS, resolveCatSkinId } = load('@/constants/cat-skins');
for (const language of ['lv', 'en', 'ru']) {
  const { residents: strings, catCommands } = load('@/locales/' + language + '.json').home;
  const assigned = [];
  function tasks(id, actions, shared = [], person, items = [], seating) {
    return householdMenu({ current: {
      options: (room, targetId) => ({ room, targetId, person, actions, shared }),
      assign: task => assigned.push(task),
    } }, 'diningRoom', id, key => strings[key.split('.').at(-1)], items, seating).actions;
  }
  const commands = [];
  function cat(kind, skin) {
    return {
      label: catCommands[kind], catCommand: kind, icon: 'paw',
      actor: { label: strings.cat, tone: 'sky', faces: [CAT_FACES[resolveCatSkinId(skin)]] },
      onPress: () => commands.push(kind),
    };
  }
  const tree = tasks('tree-4', ['tree', 'sweep', 'read'], [], undefined, [cat('investigate')]);
  const menu = openAt(310, 120, { actions: tree });
  assert.equal(menu.position.left + menu.position.width, 352);
  assert.equal(menu.items.length, 7);
  assert.equal(menu.items[0].props.accessibilityLabel, strings.cat + ' · ' + strings.tree);
  assert.equal(tree.length, 3);
  for (const action of ['tree', 'sweep', 'read']) {
    assert.equal(menu.tree.filter(node => node.type === 'Text' && node.props.children === strings[action]).length, 1);
  }
  const choose = (menu, person, action) => {
    const target = menu.items.find(item => item.props.accessibilityLabel === strings[person] + ' · ' + strings[action]);
    assert.ok(target, language + ' ' + person + ' ' + action);
    const portraits = nodes(target).filter(node => node.type === 'Image');
    const people = person === 'both' ? ['alex', 'mia'] : [person];
    assert.deepEqual(portraits.map(node => node.props.source), people.map(who => load('@/assets/3d/household/cafe/' + who + '-face.png')));
    assert.ok(portraits.every(node => node.props.accessible === false && fs.existsSync(node.props.source)));
    assert.ok(!menu.tree.some(node => node.type === 'Text' && [strings.cat, strings.alex, strings.mia, strings.both].includes(node.props.children)));
    target.props.onPress();
    assert.equal(assigned.at(-1).person, person);
    assert.equal(assigned.at(-1).action, action);
    assert.ok(!menu.room().some(node => typeof node.type === 'function'));
  };
  choose(menu, 'mia', 'tree');
  menu.items[1].props.onPress();
  assert.equal(assigned.length, 1);
  assert.equal(assigned[0].targetId, 'tree-4');
  const tv = { action: 'watch', sofaId: 'seat', screenId: 'screen' };
  // Everyone is sent to the sofa separately. There are no pair or group
  // portraits, and the cat moves over before a resident sits down.
  const events = [];
  const seating = {
    join: (seat, screen) => ({ label: strings.cat, tone: 'sky', faces: [CAT_FACES.grey], onPress: () => events.push(['join', seat, screen]) }),
    makeRoom: seat => events.push(['room', seat, assigned.length]),
  };
  const sofaActions = tasks('seat', ['rest', 'lie'], [tv], undefined, [cat('sofaSit'), cat('sofaSleep')], seating);
  assert.equal(sofaActions.length, 3);
  for (const row of sofaActions) assert.deepEqual(Array.from(row.choices, c => c.label), [strings.cat, strings.alex, strings.mia]);
  const sofaMenu = () => openAt(10, 260, { actions: sofaActions });
  for (const person of ['alex', 'mia']) {
    for (const action of ['watch', 'rest']) {
      const before = assigned.length;
      choose(sofaMenu(), person, action);
      assert.equal(assigned.length, before + 1);
      assert.deepEqual(events.pop(), ['room', 'seat', before]);
      if (action === 'watch') assert.equal(assigned.at(-1).screenId, 'screen');
    }
    choose(sofaMenu(), person, 'lie');
    assert.equal(events.length, 0);
  }
  assert.equal(commands.length, 0);
  sofaActions.find(row => row.label === strings.watch).choices[0].onPress();
  assert.deepEqual(events.pop(), ['join', 'seat', 'screen']);
  const table = tasks('table', [], [{ action: 'dine' }]);
  assert.deepEqual(Array.from(table[0].choices, c => c.label), [strings.alex, strings.mia]);
  const breakfast = tasks('table', [], [{ action: 'breakfast' }]);
  assert.equal(breakfast[0].choices.length, 1);
  choose(openAt(0, 60, { actions: breakfast }), 'both', 'breakfast');
  for (const action of ['deskWork', 'deskDraw', 'readingNook', 'fireside']) {
    assert.ok(strings[action]);
    choose(openAt(0, 60, { actions: tasks('seat', [action]) }), 'alex', action);
  }
  const count = assigned.length;
  for (const [command, action] of [
    ['sofaSit', 'rest'], ['sofaSleep', 'lie'], ['bedSleep', 'sleep'], ['bathWash', 'bath'],
    ['showerWash', 'bath'], ['toyPlay', 'play'], ['mouseChase', 'play'], ['investigate', 'tree'],
    ['investigate', 'view'], ['windowWatch', 'window'],
  ]) {
    for (const skin of CAT_SKIN_IDS) {
      const actions = tasks('target', [action], [], undefined, [cat(command, skin)]);
      assert.equal(actions.length, 1);
      const row = openAt(0, 60, { actions });
      assert.equal(row.items.length, 3);
      const label = command === 'showerWash' ? catCommands.showerWash : strings[action];
      const target = row.items.find(item => item.props.accessibilityLabel === strings.cat + ' · ' + label);
      const face = nodes(target).find(node => node.type === 'Image');
      assert.equal(face.props.source, load('@/assets/3d/household/cat-' + skin + '-face.png'));
      assert.ok(fs.existsSync(face.props.source) && !face.props.accessible);
      target.props.onPress();
      assert.equal(commands.pop(), command);
      assert.ok(!row.room().some(node => typeof node.type === 'function'));
    }
  }
  assert.equal(assigned.length, count);
  const disabled = openAt(0, 60, { actions: tasks('bath', ['bath'], [], undefined, [{ ...cat('bathWash'), disabled: true }]) });
  disabled.items[0].props.onPress();
  assert.equal(commands.length, 0);
  choose(disabled, 'alex', 'bath');
  const items = tasks('bowl', ['sweep'], [], undefined, [cat('bowlEat'), props.actions[0]]);
  const separate = openAt(0, 60, { actions: items });
  assert.equal(separate.items[0].props.accessibilityLabel, strings.cat + ' · ' + catCommands.bowlEat);
  assert.equal(nodes(separate.items[0]).find(node => node.type === 'Image').props.source, CAT_FACES.orange);
  assert.equal(separate.items[1].props.accessibilityLabel, 'Sleep');
  separate.items[0].props.onPress();
  assert.equal(commands.pop(), 'bowlEat');
  choose(openAt(10, 260, { actions: tasks(undefined, ['wave'], [{ action: 'talk' }], 'alex') }), 'both', 'talk');
  const direct = tasks(undefined, ['sweep'], [], 'alex');
  assert.equal(direct[0].label, strings.sweep);
  direct[0].onPress();
  assert.equal(assigned.at(-1).person, 'alex');
}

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
