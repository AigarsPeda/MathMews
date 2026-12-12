/** Check the editable operation path before and after submission. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = process.cwd(), cache = new Map();
const strings = JSON.parse(fs.readFileSync('locales/en.json', 'utf8'));
const translate = (key, params = {}) => key.split('.').reduce((value, part) => value[part], strings)
  .replace(/{{(\w+)}}/g, (_, name) => params[name]);
const jsx = (type, props) => ({ type, props });
// Component state persists across renders by call order, like React's hook slots.
let hookSlots = [], hookCursor = 0;
function useState(initial) {
  const slot = hookSlots[hookCursor++] ??= { value: initial };
  return [slot.value, next => { slot.value = next; }];
}
function load(id, base = root) {
  if (id === 'react') return { Fragment: 'Fragment', useMemo: fn => fn(), useState };
  if (id === '@/components/puzzle/tiles/TileMotion') return { HapticTick: 'HapticTick' };
  if (id === '@/components/puzzle/kit/useRevealBeats') return { useRevealBeats: count => ({ landed: count, done: true }) };
  if (id === '@/components/puzzle/PuzzleText' || id === './PuzzleText') return { PuzzleText: 'Text' };
  if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
  if (id === 'react-i18next') return { useTranslation: () => ({ t: translate }) };
  if (id === 'react-native') return { Pressable: 'Pressable', View: 'View', StyleSheet: { create: styles => styles } };
  if (id === '@/constants/game') return { GameColors: {} };
  if (id === '@/utils/scale') return { moderateScale: value => value };
  if (id === './PressFace') return { PressFace: 'PressFace' };
  const file = id.startsWith('@/') ? path.join(root, id.slice(2)) : path.resolve(base, id);
  const resolved = ['.ts', '.tsx'].map(ext => file + ext).find(fs.existsSync);
  assert.ok(resolved, id);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const module = { exports: {} }; cache.set(resolved, module);
  const source = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(source, { module, exports: module.exports, require: child => load(child, path.dirname(resolved)) });
  return module.exports;
}
function flatten(node) {
  if (node == null || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (typeof node !== 'object') return [node];
  if (typeof node.type === 'function') return flatten(node.type(node.props));
  return [node, ...flatten(node.props.children)];
}
const { OperationPathTask } = load('@/components/puzzle/OperationPathTask');
const puzzle = { id: 'editable-path', payload: {
  start: 10, target: 14, steps: [{ operand: 2, operator: '-' }, { operand: 6, operator: '+' }],
} };
let selectedOperators = [null, null], answered = false;
const render = () => (hookCursor = 0, flatten(OperationPathTask({
  puzzle, selectedOperators, answered, isCorrect: false,
  onSelectOperator: (index, operator) => { selectedOperators[index] = operator; },
})));
const button = label => render().find(node => node?.type === 'Pressable' && node.props.accessibilityLabel === label);
// Only inactive slots need a tap. The four choices announce their destination.
function pick(operator, step) {
  const sign = selectedOperators[step - 1]?.replace('-', '−') ?? '?';
  button(`Step ${step} operation: ${sign}`)?.props.onPress();
  const choices = render().filter(node => node?.type === 'Pressable' && node.props.accessibilityLabel?.startsWith('Pick '));
  assert.deepEqual(choices.map(node => node.props.accessibilityLabel).sort(),
    ['+', '-', '×', '÷'].map(sign => `Pick ${sign} for step ${step}`).sort());
  button(`Pick ${operator} for step ${step}`).props.onPress();
}
function displayed() {
  const model = render().find(node => node?.props?.testID === 'play-entry-model');
  return flatten(model).filter(node => typeof node === 'string' || typeof node === 'number').join(' ');
}
assert.ok(button('Pick + for step 1'), 'The first empty step starts focused');
assert.equal(displayed(), '10 ? 2 ? 6 = 14');
assert.equal(button('Check answer'), undefined, 'The parent owns Check');
pick('+', 2);
assert.deepEqual(selectedOperators, [null, '+']);
assert.equal(displayed(), '10 ? 2 + 6 = 14');
assert.ok(button('Pick - for step 1'), 'Focus returns to the remaining empty step');
pick('-', 1);
assert.equal(displayed(), '10 − 2 + 6 = 14', 'Intermediate values stay hidden');
assert.equal(button('Pick - for step 1').props.accessibilityState.selected, true);
pick('×', 1);
assert.equal(displayed(), '10 × 2 + 6 = 14', 'Earlier choices stay editable');
pick('÷', 2);
assert.equal(displayed(), '10 × 2 ÷ 6 = 14');
answered = true;
const checked = render();
assert.ok(!checked.some(node => node?.type === 'Pressable'), 'Submission locks the path');
assert.ok(checked.includes('Step 2 of 2'));
assert.ok(!checked.some(node => node?.props?.accessibilityLiveRegion), 'Invalid division clears the previous result');

answered = false;
puzzle.payload.steps.push({ operand: 2, operator: '×' });
selectedOperators = [null, null, null]; hookSlots = [];
pick('×', 3);
pick('+', 2);
pick('-', 1);
assert.equal(displayed(), '10 − 2 + 6 × 2 = 14');
answered = true;
assert.ok(render().includes('28 ≠ 14'), 'The checked path compares the final computed result to its goal');
console.log('Operation path checks passed for two and three steps, alternate choices, invalid division, hidden intermediate values and the checked result.');
