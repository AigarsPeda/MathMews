/** Furniture icons must stay on their furniture while a stroke scrolls the
 * apartment. Positions are compared with the native camera pose, in points.
 * TRAIL_COMPONENTS=<dir> measures other copies of the two components. */
import { apartmentTestWorlds } from './apartment-test-worlds.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import React, { act } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import Reconciler from 'react-reconciler';
import { DefaultEventPriority } from 'react-reconciler/constants.js';
import { createGameLoader } from './game-loader.mjs';
import { createSurfacePixel } from './trail-surface-pixel.mjs';

const load = createGameLoader();
const { project, nativeFrame } = createSurfacePixel(load);
const { apartmentTrail, trailLens } = load('@/utils/cat-trail/apartment-trail');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const baseline = process.env.TRAIL_COMPONENTS;
const [W = 360, H = 460] = process.argv.slice(2).map(Number);

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const fail = error => { throw error; };
const renderer = Reconciler({
  isPrimaryRenderer: true, supportsMutation: true,
  getRootHostContext: () => null, getChildHostContext: () => null,
  prepareForCommit: () => null, resetAfterCommit() {}, clearContainer() {},
  getCurrentUpdatePriority: () => DefaultEventPriority, setCurrentUpdatePriority() {},
  resolveUpdatePriority: () => DefaultEventPriority, maySuspendCommit: () => false,
  scheduleTimeout: setTimeout, cancelTimeout: clearTimeout, noTimeout: -1,
  supportsMicrotasks: true, scheduleMicrotask: queueMicrotask,
});
const root = renderer.createContainer({}, 1, null, false, null, '', fail, fail, fail, null);
let now = 1000, serial = 0, pointer;
const timers = new Map(), views = new Map();
const children = ({ children }) => React.Children.toArray(children).filter(React.isValidElement);
function View(props) {
  const [id] = React.useState(() => ++serial);
  if (props.onResponderGrant) pointer = props;
  React.useLayoutEffect(() => { views.set(id, props); return () => { views.delete(id); }; });
  return children(props);
}
const none = () => null;
const mocks = {
  react: React, 'react/jsx-runtime': jsxRuntime,
  'react-native': { View, Text: none, Pressable: none, BackHandler: {}, StyleSheet: { create: s => s, absoluteFill: {} } },
  '@expo/vector-icons/Ionicons': none, 'react-i18next': {}, '@/contexts/GameProvider': {}, '@/utils/haptics': {},
  '@/components/pet/RoomActionMenu': {}, './ApartmentViewport': {},
  '@shopify/react-native-skia': { PaintStyle: {}, StrokeCap: {}, StrokeJoin: {}, Skia: { Path: { Make: () => ({ moveTo() {}, lineTo() {}, trim() {} }) } },
    createPicture: () => ({}), SkiaPictureView: none },
};
function compile(file) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(baseline ? path.join(baseline, path.basename(file)) : file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: id => mocks[id] ?? load(id), performance: { now: () => now }, Math, Infinity,
    requestAnimationFrame: fn => { timers.set(fn, now + 1); return fn; }, cancelAnimationFrame: fn => timers.delete(fn), setTimeout: none, clearTimeout: none });
  return module.exports;
}
mocks['@/components/pet/CatTrailTrace'] = compile('components/pet/CatTrailTrace.tsx');
const { TrailCanvas } = compile('components/home/ApartmentTrail.tsx');
// One display frame, at an uneven rate like a busy phone.
async function frame(ms) {
  now += ms;
  const due = [...timers.keys()];
  timers.clear();
  await act(() => { for (const fn of due) fn(); });
}

const { roomObjectScale } = load('@/constants/room-scale');
const worlds = apartmentTestWorlds(load, { width: W, height: H, sizeScale: roomObjectScale(W) });

const pads = () => {
  const found = new Map();
  for (const [id, { style }] of views) {
    const s = Object.assign({}, ...[style].flat(9).filter(Boolean));
    if (s.backgroundColor !== '#F3FFFCED') continue;
    const shift = Object.assign({ translateX: 0, translateY: 0 }, ...(s.transform ?? []));
    found.set(id, { x: s.left + shift.translateX + s.width / 2, y: s.top + shift.translateY + s.height / 2 });
  }
  return found;
};
const worst = { anchor: 0, origin: 0, late: 0, returns: 0, early: 0, popped: 0, reassigned: 0, hit: 0, ink: 0 };
const count = { pans: 0, frames: 0, icons: 0, crossings: 0, taps: 0 };
const raise = (key, value) => { worst[key] = Math.max(worst[key], value); };
const event = (x, y) => ({ nativeEvent: { identifier: 1, locationX: x, locationY: y } });

async function mount(course, room, focus, overview, topDown) {
  const base = trailLens(room, W, H, overview, W, focus, topDown);
  const state = { camera: nativeFrame(base, focus), base, course, room, focus };
  const markers = course.markers(true, room);
  // Which piece of furniture is each view nearest to in this frame?
  state.anchors = (camera = state.camera) => {
    const targets = markers.map(m => ({ id: m.id, ...project(m, room, camera, W, H) }));
    const placed = new Map();
    for (const [view, p] of pads()) {
      let best = { distance: Infinity };
      for (const t of targets) {
        const distance = Math.hypot(p.x - t.x, p.y - t.y);
        if (distance < best.distance) best = { id: t.id, distance, x: p.x, y: p.y };
      }
      placed.set(view, best);
    }
    return placed;
  };
  const trail = { course, overview, playable: true, currentRoom: focus, trackRoom() { count.crossings++; },
    draw(plan) { state.drawing = plan(); } };
  const moveCamera = lens => {
    state.camera = nativeFrame(lens, focus);
    // The room is released here. The icons must already be in place.
    for (const p of state.anchors().values()) raise('early', p.distance);
  };
  await act(() => renderer.updateContainer(React.createElement(TrailCanvas,
    { key: [room, focus, overview, topDown, ++serial].join(), trail, lens: base, moveCamera }), root, null, null));
  return state;
}
const check = state => {
  const placed = state.anchors();
  // The unpanned dining room used to lose its ground offset at 0,0.
  const { x, y, scale, topDown } = state.camera;
  const origin = !topDown && scale === 1 && !x && !y;
  for (const p of placed.values()) { raise(origin ? 'origin' : 'anchor', p.distance); count.icons++; }
  return placed;
};

const corners = [[W - 1, H - 1], [1, 1], [W - 1, 1], [1, H - 1]];
for (const { id: room } of PLAN_ROOMS) {
  const course = apartmentTrail(worlds[room], worlds[room].home, room, worlds);
  const solve = course.plan;
  let planned;
  course.plan = (...args) => { planned = args; return { points: args[1], result: { preview: [], beats: [] } }; };
  for (const topDown of [false, true]) {
    // Both scales at rest, and every room reached from the header menu.
    for (const { id: focus } of PLAN_ROOMS) check(await mount(course, room, focus, false, topDown));
    check(await mount(course, room, room, true, topDown));
    for (const [cx, cy] of corners) {
      const state = await mount(course, room, room, false, topDown);
      let previous = check(state);
      const seen = new Set([...previous.values()].map(p => p.id)), returns = new Map();
      count.pans++;
      await act(() => pointer.onResponderGrant(event(W / 2, H / 2)));
      const truth = [];
      const sample = (x, y) => truth.push({ x, y, camera: state.camera });
      for (let i = 1; i <= 6; i++) {
        const x = W / 2 + (cx - W / 2) * i / 6, y = H / 2 + (cy - H / 2) * i / 6;
        await act(() => pointer.onResponderMove(event(x, y)));
        sample(x, y);
      }
      for (let i = 0; i < 70; i++) {
        const old = state.camera;
        await frame([8, 17, 16, 33, 16][i % 5]);
        const placed = check(state);
        count.frames++;
        for (const [view, p] of placed) {
          const before = previous.get(view);
          if (before && before.id !== p.id) worst.reassigned++;
          // An icon may only enter over the rim, never in the middle.
          // One hidden by the ink may return when the line slides clear.
          if (before || old === state.camera) continue;
          if (seen.has(p.id)) {
            returns.set(p.id, (returns.get(p.id) ?? 0) + 1);
            raise('returns', returns.get(p.id));
            continue;
          }
          seen.add(p.id);
          const inside = Math.min(p.x + 10, W + 10 - p.x, p.y + 10, H + 10 - p.y);
          raise('popped', inside);
          if (inside > 30) worst.late++;
        }
        previous = placed;
        sample(cx, cy);
      }
      // Stop: leave the edge, wait and lift. Nothing may drift.
      await act(() => pointer.onResponderMove(event(W / 2, H / 2)));
      await frame(16);
      const held = JSON.stringify([...check(state)]), camera = state.camera;
      for (let i = 0; i < 5; i++) await frame(16);
      assert.equal(state.camera, camera, 'the room kept moving after leaving the edge');
      assert.equal(JSON.stringify([...check(state)]), held, 'icons drifted after the pan stopped');
      await act(() => pointer.onResponderRelease(event(W / 2, H / 2)));
      check(state);
      const [, stroke, , view] = planned;
      const px = p => { const q = view.show(p); return { x: W / 2 + q.x * view.scale, y: H / 2 + q.y * view.scale }; };
      const tip = px(stroke.at(-1));
      raise('ink', Math.hypot(tip.x - W / 2, tip.y - H / 2));
      // Reproject each sample taken in its own camera frame. The planner
      // must receive the same floor points, not just a good-looking line.
      const line = truth.map(({ x, y, camera }) => {
        // Invert the native projection numerically on the floor plane.
        let p = { x: 0, y: 0 };
        for (let i = 0; i < 12; i++) {
          const at = project(p, room, camera, W, H), dx = project({ x: p.x + 1, y: p.y }, room, camera, W, H), dy = project({ x: p.x, y: p.y + 1 }, room, camera, W, H);
          const a = dx.x - at.x, b = dy.x - at.x, c = dx.y - at.y, d = dy.y - at.y, det = a * d - b * c;
          p = { x: p.x + (d * (x - at.x) - b * (y - at.y)) / det, y: p.y + (a * (y - at.y) - c * (x - at.x)) / det };
        }
        return p;
      });
      line.push(stroke.at(-1));
      for (const p of stroke.slice(1)) {
        let nearest = Infinity;
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], b = line[i], ex = b.x - a.x, ey = b.y - a.y;
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey || 1)));
          nearest = Math.min(nearest, Math.hypot(p.x - a.x - t * ex, p.y - a.y - t * ey));
        }
        raise('ink', nearest);
      }
      // Hit testing must use the icon the player sees.
      for (const p of state.anchors().values()) {
        const marker = course.markers(true, room).find(m => m.id === p.id), q = px(marker);
        raise('hit', Math.hypot(q.x - p.x, q.y - p.y));
      }
      if (cx !== cy && !baseline) {
        // Tap one visible landing with the real planner after the pan.
        course.plan = solve;
        const target = [...state.anchors().values()].find(p => p.x > 20 && p.x < W - 20 && p.y > 20 && p.y < H - 20);
        if (target) {
          await act(() => { pointer.onResponderGrant(event(target.x, target.y)); pointer.onResponderRelease(event(target.x, target.y)); });
          const { points, result } = state.drawing;
          if (!result.trimmed) { assert.equal(points.at(-1).id, target.id, 'a tap chose different furniture'); count.taps++; }
        }
        course.plan = (...args) => { planned = args; return { points: args[1], result: { preview: [], beats: [] } }; };
      }
    }
  }
}
await act(() => renderer.updateContainer(null, root, null, null));
const f = v => v.toFixed(2);
console.log(`${count.pans} edge pans, ${count.frames} frames, ${count.icons} icon positions, ${count.crossings} room crossings, ${count.taps} landing taps.`);
console.log(`Icon to furniture ${f(worst.anchor)} px (${f(worst.origin)} px at the camera origin). Camera ahead of icons ${f(worst.early)} px. ${worst.late} icons popped up inside the view, up to ${f(worst.popped)} px from the rim.`);
console.log(`Views moved to other furniture ${worst.reassigned}. Visible icon to hit target ${f(worst.hit)} px. Ink to finger path ${f(worst.ink)} px.`);
if (!baseline) {
  assert.ok(count.crossings > 20 && count.taps > 10);
  assert.ok(worst.anchor < .01, 'icons slide over the furniture');
  assert.ok(worst.early < .01, 'the camera moves before its icons');
  assert.equal(worst.reassigned, 0, 'an icon jumps to other furniture');
  assert.ok(worst.origin < .01, 'icons slide in the dining room');
  assert.ok(worst.returns < 2, 'an icon flickers beside the ink');
  assert.ok(worst.popped < 30, 'icons appear in the middle of a pan');
  assert.ok(worst.hit < .01, 'the hit target is away from the icon');
  assert.ok(worst.ink < 3, 'pan lost the finger path');
}
