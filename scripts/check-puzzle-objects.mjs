import { createGameLoader } from './game-loader.mjs';
import { readPuzzles } from './puzzles/catalog.mjs';
/** The pictures must represent the authored quantities without overlap or answer hints. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const en=['easy','medium','hard'].flatMap(t=>readPuzzles('en', t));
const lv=['easy','medium','hard'].flatMap(t=>readPuzzles('lv', t));
const load = createGameLoader();
const { getQuantityTaskTokens, getQuantityTaskHeight } = load('@/utils/quantity-task-scene');
let illustrated=0;
for(const puzzle of en){
 const counterpart=lv.find(p=>p.id===puzzle.id);
 assert.deepEqual(puzzle.taskVisual,counterpart.taskVisual);
 assert.equal(puzzle.payload?.object,counterpart.payload?.object);
 const model=puzzle.taskVisual??(puzzle.type==='fair_share'?{kind:'share',items:puzzle.payload.items,groups:puzzle.payload.people,object:puzzle.payload.object}:undefined);
 if(model?.object){
  illustrated++;
  let total;
  switch (model.kind) {
   case 'make_up': total = model.target; break;
   case 'share': total = model.items; break;
   case 'array': total = model.rows * model.columns; break;
   case 'compare':
   case 'join': total = model.left + model.right; break;
   case 'take_away': total = model.left; break;
   default: assert.fail(`Unknown quantity model: ${model.kind}`);
  }
  let identities;
  for(let step=0;step<=(model.kind==='share'?Math.floor(model.items/model.groups):1);step++){
   const tokens=getQuantityTaskTokens(model,step).filter(t=>t.id.startsWith('counter-'));
   assert.equal(tokens.length,total,`${puzzle.id}: no counted objects are lost`);
   if(identities)assert.deepEqual(tokens.map(t=>t.id),identities);else identities=tokens.map(t=>t.id);
   assert.ok(tokens.every(t=>t.object===model.object&&t.label===''),'The objects do not write the answer');
   const visible=tokens.filter(t=>t.visible!==false);
   for(const token of visible){
    assert.ok(token.x-token.width/2>=0&&token.x+token.width/2<=300,`${puzzle.id}: object fits horizontally`);
    assert.ok(token.y-token.height/2>=0&&token.y+token.height/2<=getQuantityTaskHeight(model),`${puzzle.id}: object fits vertically`);
   }
   for(let i=0;i<visible.length;i++)for(let j=i+1;j<visible.length;j++){
    const a=visible[i],b=visible[j];
    assert.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2||Math.abs(a.y-b.y)>=(a.height+b.height)/2,`${puzzle.id}: countable objects cannot overlap`);
   }
  }
 }
 if(puzzle.type==='compare'&&puzzle.payload.object){
  illustrated++;
  for(const value of [puzzle.payload.optionA,puzzle.payload.optionB])assert.ok(Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<=24);
 }
}
// Exercise the Skia trays used by both the question and its worked solution.
const jsx = (type, props) => ({ type, props });
const mocks = {
  'react/jsx-runtime': { jsx, jsxs: jsx },
  react: { useState: initial => [initial, () => {}] },
  'react-native': { View: 'View', Image: 'Image', StyleSheet: { absoluteFill: {} }, useWindowDimensions: () => ({ width: 320 }) },
  'react-native-reanimated': { useSharedValue: value => ({ value }) },
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  '@shopify/react-native-skia': { Canvas: 'Canvas', Group: 'Group', RoundedRect: 'RoundedRect', useCanvasRef: () => null },
  '@/components/puzzle/art/icons': { icons: { mouse: 'Mouse' } },
  '@/constants/puzzle-theme': load('@/constants/puzzle-theme'),
  './QuantityPractice': { QuantityEntryBuild: 'Entry', useFirstQuantityEncounter: () => false },
  './QuantityStage': { QuantityStage: 'Stage' },
  './useModelPaint': { useModelPaint() {} },
  '../kit/PracticeAffordances': { IdleHint: 'IdleHint' },
  '../kit/proofHaptics': { landTick() {} },
};
const component = { exports: {} };
const source = fs.readFileSync('components/puzzle/counting/CompareTrays.tsx', 'utf8');
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { module: component, exports: component.exports, require: id => mocks[id] });
function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  return node?.props ? [node, ...nodes(node.props.children)] : [];
}
for (const counts of [[3, 8], [19, 7], [12, 18]]) {
  for (const worked of [false, true]) {
    const tree = component.exports.CompareTrays({ counts, object: 'mouse', selected: null, worked,
      beats: worked ? { settled: true } : undefined });
    const canvas = nodes(tree).find(n => n.type === 'Canvas');
    const trays = canvas.props.children;
    assert.equal(trays.length, 2);
    const sizes = new Set();
    for (const [i, count] of counts.entries()) {
      const pieces = nodes(trays[i]).filter(n => n.props.children?.type === 'Mouse');
      assert.equal(pieces.length, count, `Tray ${i} must show ${count} objects`);
      for (const piece of pieces) {
        const scale = piece.props.transform.find(t => 'scale' in t)?.scale;
        assert.ok(scale > 0, 'Illustrations must be visible');
        sizes.add(scale);
      }
    }
    assert.equal(sizes.size, 1, 'Both trays use the same object size');
    assert.ok(!nodes(tree).some(n => n.type === 'Image'), 'No extra frame image around the counted objects');
  }
}
// Every authored object has a vector illustration; models never fall back to bitmaps.
const objectType=fs.readFileSync('types/puzzle-object.ts','utf8');
const objects=[...objectType.matchAll(/"([a-z_]+)"/g)].map(m=>m[1]);
const icons = fs.readFileSync('components/puzzle/art/icons.ts','utf8');
const registry = icons.slice(icons.indexOf('export const icons'));
const glyphNames = new Set([...registry.matchAll(/\b([a-z_]+):\s*[A-Z]\w*/g)].map(m => m[1]));
for(const name of objects)assert.ok(glyphNames.has(name),`${name}: vector glyph exists`);
assert.ok(!/require\(|Image/.test(fs.readFileSync('components/puzzle/kit/DiagramIcon.tsx','utf8')),'DiagramIcon draws vectors, not bitmaps');
console.log(`Verified ${illustrated} illustrated puzzles in both languages, exact object counts, stable animated identities, non-overlapping layouts, equal object sizes, no extra frames, and ${objects.length} vector object glyphs.`);
