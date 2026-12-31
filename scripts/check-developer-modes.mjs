import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { readPuzzles } from './puzzles/catalog.mjs';

function harness(dev) {
  const cache = new Map(), imports = [], routes = [], subscribers = [];
  const jsx = (type, props) => ({ type, props });
  const mocks = {
    react: { useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
      useSyncExternalStore: (subscribe, get) => { subscribers.push(subscribe); return get(); } },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { StyleSheet: { create: value => value }, Text: 'Text', View: 'View', Pressable: 'Pressable', Switch: 'Switch' },
    'react-native-safe-area-context': { SafeAreaProvider: 'SafeAreaProvider', SafeAreaView: 'SafeAreaView' },
    'react-i18next': { useTranslation: () => ({ t: key => key }) },
    'expo-router': { Stack:{Screen:'StackScreen'}, Redirect: 'Redirect', useRouter: () => ({ replace: route => routes.push(route), dismissTo: route => routes.push(route) }) },
    '@/components/recovery/RecoveryBoundary': { RecoveryBoundary: 'RecoveryBoundary' },
    '@/constants/game': { GameColors: {} },
    '@/constants/curriculum': { LEARNING_CATALOG: JSON.parse(fs.readFileSync('data/puzzle-curriculum.json')) },
    '@/data/puzzle-path-extras.json': { __esModule: true, default: JSON.parse(fs.readFileSync('data/puzzle-path-extras.json')) },
  };
  function load(id) {
    if (id in mocks) return mocks[id];
    if (cache.has(id)) return cache.get(id);
    imports.push(id);
    if (id.includes('/scripts/native/') && !id.endsWith('/examples')) {
      const file = id.replace('@/', '') + '.tsx';
      assert.ok(fs.existsSync(file), file);
      const source = fs.readFileSync(file, 'utf8');
      assert.match(source, /export default function/);
      if (id.includes('cat-capture')) assert.match(source, /export function CatCapturePreview/);
      return { default: () => null, CatCapturePreview: () => null };
    }
    const file = ['.ts', '.tsx'].map(ext => id.replace('@/', '') + ext).find(fs.existsSync);
    assert.ok(file, id);
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText, { __DEV__: dev, require: load, exports: module.exports, module });
    cache.set(id, module.exports);
    return module.exports;
  }
  return { load, imports, routes, subscribers };
}
function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...[node.props?.children].flat(2).flatMap(nodes)];
}
const h = harness(true);
const { DEVELOPER_TESTS: tests } = h.load('@/constants/developer-tests');
const fixtures = fs.readdirSync('scripts/native', { recursive: true }).filter(file => /(?:^|\/)\w[^/]*fixture\.tsx$/.test(file) || file.endsWith('/fixture.tsx'));
assert.equal(tests.length, fixtures.length, 'Every existing fixture is in Settings');
assert.equal(new Set(tests.map(test => test.id)).size, tests.length);
const visualTest = tests.find(test => test.id === 'puzzle-visuals');
assert.equal(visualTest.titleKey, 'developer.puzzleVisuals.title');
assert.ok(!visualTest.usesSavedProgress);
const { comparisonFor, foodFor, usesGlass, usesSplitTenth } = h.load('@/utils/puzzle-visuals');
const { examples, indexSessions, representativeViews, visualKind } = h.load('@/scripts/native/puzzle-visuals/examples');
const { PUZZLE_PATHS } = h.load('@/constants/puzzle-path');
const indexed = indexSessions(PUZZLE_PATHS);
const pathIds = PUZZLE_PATHS.flatMap(lesson => lesson.levels.flatMap(level => level.puzzleIds));
assert.equal(indexed.size, pathIds.length, 'Every level and phase must resolve to its own puzzle');
const allPuzzles = locale => ['easy', 'medium', 'hard'].flatMap(level => readPuzzles(locale, level));
const kinds = new Map(allPuzzles('en').map(p => [p.id, visualKind(p)]));
const catalogIds = [...kinds.keys()];
assert.deepEqual([...indexed.keys()].sort(), catalogIds.sort(), 'Preview must cover the complete puzzle catalog');
for (const [id, { level, phase }] of indexed) assert.equal(level.puzzleIds[phase], id);
assert.equal(new Set(examples.map(item => item.id)).size, examples.length);
assert.equal(new Set(examples.map(item => item.key)).size, examples.length);
for (const { id } of examples) assert.ok(indexed.has(id), 'Missing preview puzzle ' + id);
for (const locale of ['lv', 'en', 'ru']) {
  const { developer, puzzleVisuals: strings } = JSON.parse(fs.readFileSync('locales/' + locale + '.json'));
  const { names } = developer.puzzleVisuals;
  for (const key of ['types', 'typeCount', 'play', 'correct', 'wrong']) assert.ok(developer.puzzleVisuals[key]?.trim(), locale + ': ' + key);
  const puzzles = allPuzzles(locale);
  assert.deepEqual(puzzles.map(p => p.id).sort(), catalogIds, locale + ': cover each level exactly once');
  const glasses = puzzles.filter(p => usesGlass(p.id));
  assert.ok(glasses.length && glasses.every(p => p.everyday.model.kind === 'capacity' && visualKind(p).includes('.glass.')));
  const comparisons = puzzles.filter(p => comparisonFor(p.id));
  assert.deepEqual(comparisons.map(p => comparisonFor(p.id)).sort(), ['sameBooks', 'sameLeaves']);
  for (const p of comparisons) {
    assert.equal(p.type, 'true_false');
    assert.match(p.payload.statement, /^\d+\s*=\s*\d+$/);
    const [left, right] = p.payload.statement.split('=').map(Number);
    assert.equal(left === right, p.isTrue);
    const question = strings[comparisonFor(p.id)];
    assert.match(question, /\?$/);
    assert.doesNotMatch(question, /[\d=<>]/, locale + ': let the child count the two sets');
  }
  const splits = puzzles.filter(p => usesSplitTenth(p.id));
  assert.deepEqual(splits.map(p => p.id), puzzles.filter(p => p.type === 'decimal_place_value' && !p.response
    && p.payload.mode === 'split' && p.payload.exchangeUnit === 'hundredths').map(p => p.id));
  assert.ok(splits.length && strings.splitTenth?.includes('10') && strings.tapBar?.trim(), locale + ': explain the exchange');
  const remaining = puzzles.filter(p => foodFor(p.id).startsWith('remaining'));
  assert.ok(remaining.some(p => p.id === 'v2-easy-fractions-explore-5-1'));
  for (const p of remaining) {
    // Missing sectors have meaning only for reading a given fraction, never for colouring one.
    assert.equal(p.type, 'multiple_choice', p.id);
    const { numerator, denominator } = p.fractionExample;
    assert.ok(numerator > 0 && numerator < denominator, p.id);
    assert.equal(p.choices[p.correctIndex], numerator + '/' + denominator, p.id);
    const question = strings[foodFor(p.id)];
    assert.ok(question?.trim() && !question.includes('/'), locale + ': ' + p.id);
  }
  for (const key of ['remainingHint', 'remainingDiagram', 'remainingExplanation', 'countRemaining']) {
    assert.ok(strings[key]?.trim(), locale + ': ' + key);
  }
  const rows = puzzles.map(p => ({ id: p.id, kind: visualKind(p) }));
  assert.equal(rows.length, kinds.size);
  for (const row of rows) assert.equal(row.kind, kinds.get(row.id), locale + ': preview group changed for ' + row.id);
  const sample = representativeViews(rows);
  assert.equal(sample.length, new Set(kinds.values()).size);
  assert.deepEqual(new Set(sample.map(p => p.kind)), new Set(kinds.values()));
  for (const { key } of examples) assert.ok(names[key]?.trim(), locale + ': missing puzzle title ' + key);
}
console.log('Preview covers ' + kinds.size + ' puzzles, ' + new Set(kinds.values()).size + ' display variants and ' + examples.length + ' featured examples.');
// A five-rod tray must keep its loose pieces on screen, even during regrouping.
const { countingTrays, comparisonLayout } = h.load('@/utils/quantity-task-scene');
for (const [left, right] of [[57, 8], [58, 7], [53, 24], [54, 35]]) {
  const model = { kind: 'join', left, right, object: 'leaf' };
  const proof = countingTrays(model, 340, 0, true, false, { fitColumns: true });
  assert.ok(proof.height <= 300);
  assert.ok(proof.frames.every(({ a }) => a.marks.every(mark => mark.value !== 10 || mark.row === 0)));
  // The iPhone 15 preview has 348 × 376 pt left after the prompt and answer controls.
  for (const [width, editorHeight] of [[340, 412], [348, 376]]) {
    const { frames, amounts, flights, height } = countingTrays(model, width, 0, true, true, { editorHeight, pieceFloor: 37 });
    assert.ok(height <= editorHeight, `${left} + ${right} needs ${height} of ${editorHeight} pt`);
    if (left + right === 65) {
      // The sixth ten must fit beside the supply when the ones regroup.
      assert.ok(frames.every(({ a }) => a.marks.every(mark => mark.value !== 10 || mark.row === 0)));
    }
    assert.equal(frames[0].a.marks.filter(m => m.value === 10 && m.row === 0).length, 5);
    for (const { target } of flights) assert.ok(target.y + target.height <= editorHeight);
    for (const [i, { a, b }] of frames.entries()) {
      assert.ok(a.x >= 0 && b.x + b.width <= width + 0.01);
      const total = tray => tray.marks.reduce((sum, mark) => sum + mark.value, 0);
      assert.equal(total(a), left + amounts[i]);
      assert.equal(total(b), right - amounts[i]);
    }
  }
}
for (const [left, right] of [[15, 8], [9, 15], [11, 4]]) {
  const model = { kind: 'compare', left, right, owners: ['anna', 'max'] };
  const wrapped = comparisonLayout(model, 320);
  assert.ok(wrapped.pitch >= 30);
  const wide = comparisonLayout(model, 500);
  assert.equal(wide.columns, Math.max(left, right));
  assert.equal(wrapped.pieces.filter(piece => piece.secondary).length, Math.abs(left - right));
  assert.equal(new Set(wrapped.pieces.map(({ from }) => [from.x, from.y].join(','))).size, left + right);
  for (let i = 0; i < Math.min(left, right); i++) {
    assert.equal(wrapped.pieces[i].from.x, wrapped.pieces[Math.max(left, right) + i].from.x);
  }
}
const mode = h.load('@/lib/developer-mode');
assert.equal(mode.getDeveloperMode(), null, 'Fresh sessions start off');
mode.useDeveloperMode();
let updates = 0;
const unsubscribe = h.subscribers[0](() => updates++);
const { DeveloperTestHost } = h.load('@/components/dev/DeveloperTestHost');
for (const test of tests) {
  assert.equal(typeof test.load(), 'function', test.id);
  mode.setDeveloperMode(test.id);
  assert.equal(mode.getDeveloperMode(), test.id);
  const tree = DeveloperTestHost(), all = nodes(tree);
  const screen = all.find(node => node.type === 'StackScreen');
  assert.equal(screen?.props.options.gestureEnabled, test.id==='apartment-play' ? false : undefined);
  const off = all.find(node => node.type === 'Pressable' && nodes(node).some(child => child.props?.children === 'developer.off'));
  const boundary = all.find(node => node.type === 'RecoveryBoundary');
  assert.ok(off && boundary, `${test.id} has an exit outside its error boundary`);
  assert.ok(!nodes(boundary).includes(off));
  off.props.onPress();
  assert.equal(mode.getDeveloperMode(), null);
  assert.equal(h.routes.at(-1), '/');
  assert.equal(DeveloperTestHost().type, 'Redirect');
}
assert.equal(updates, tests.length * 2);
const { DeveloperTestSettings } = h.load('@/components/dev/DeveloperTestSettings');
const decoration = nodes(DeveloperTestSettings()).find(node => node.type === 'Switch' && node.props.accessibilityLabel === 'developer.decoration.title');
assert.ok(decoration, 'Decoration is discoverable in developer settings');
decoration.props.onValueChange(true);
assert.equal(mode.getDeveloperMode(), 'room-decoration');
const open = nodes(DeveloperTestSettings()).find(node => node.type === 'Pressable' && nodes(node).some(child => child.props?.children === 'developer.open'));
open.props.onPress();
assert.equal(h.routes.at(-1), '/dev-test');
decoration.props.onValueChange(false);
unsubscribe(); mode.setDeveloperMode('missing'); assert.equal(mode.getDeveloperMode(), null);
const release = harness(false);
assert.equal(release.load('@/constants/developer-tests').DEVELOPER_TESTS.length, 0);
release.load('@/lib/developer-mode').setDeveloperMode('cat-feeding');
assert.equal(release.load('@/lib/developer-mode').getDeveloperMode(), null);
for (const route of ['@/app/dev-test', '@/app/settings/developer']) assert.equal(release.load(route).default().type, 'Redirect');
assert.ok(!release.imports.some(id => id.includes('/components/dev/') || id.includes('/scripts/native/')));
console.log(`Verified all ${tests.length} test screens have an off control, session reset, subscriptions, and release route guards.`);
