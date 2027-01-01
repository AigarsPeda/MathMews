/** Furniture icons must stay on their furniture while a stroke scrolls the
 * apartment. The renderer draws on its own clock and skips busy frames, so
 * positions are compared with the pose it last drew, in points.
 * TRAIL_COMPONENTS=<dir> runs the same checks against a saved pair of components. */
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
const { advanceInkPan } = load('@/utils/native-room-camera');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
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
let visibleInk = [], inkPaths = [];
const mocks = {
  './TrailLibrary': { TrailLibrary: () => null },
  react: React, 'react/jsx-runtime': jsxRuntime,
  'react-native': { View, Text: none, Pressable: none, BackHandler: {}, StyleSheet: { create: s => s, absoluteFill: {} } },
  '@expo/vector-icons/Ionicons': none, 'react-i18next': {}, '@/contexts/GameProvider': {}, '@/utils/haptics': {},
  '@/components/pet/RoomActionMenu': {}, './ApartmentViewport': {},
  '@shopify/react-native-skia': { PaintStyle: {}, StrokeCap: {}, StrokeJoin: {}, Skia: { Color: tint => tint, Path: { Make() {
    const points = [];
    return { points, moveTo(x,y) { points.push([x,y]); }, lineTo(x,y) { points.push([x,y]); }, trim() {} };
  } }, Paint: () => ({ setAntiAlias() {}, setStyle() {}, setStrokeCap() {}, setStrokeJoin() {},
    setColor(tint) { this.tint = tint; }, setStrokeWidth() {}, setAlphaf() {} }) },
    createPicture(draw) {
      const paths = [];
      draw({ drawPath: ({ points }, { tint }) => paths.push({ points, tint }) });
      return { paths };
    },
    // Only a committed picture is on screen.
    SkiaPictureView({ picture }) {
      React.useLayoutEffect(() => { inkPaths = picture.paths; visibleInk = inkPaths.at(-1).points; }, [picture]);
      return null;
    } },
};
function compile(file) {
  const module = { exports: {} };
  const dir = process.env.TRAIL_COMPONENTS;
  const source = dir ? path.join(dir, path.basename(file)) : file;
  const code = ts.transpileModule(fs.readFileSync(source, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: id => mocks[id] ?? load(id), performance: { now: () => now }, Math, Infinity,
    requestAnimationFrame: fn => { timers.set(fn, now + 1); return fn; }, cancelAnimationFrame: fn => timers.delete(fn),
    setTimeout: (fn, delay) => { timers.set(fn,now+delay); return fn; }, clearTimeout: fn => timers.delete(fn) });
  return module.exports;
}
mocks['@/components/pet/CatTrailTrace'] = compile('components/pet/CatTrailTrace.tsx');
const { TrailCanvas } = compile('components/home/ApartmentTrail.tsx');
// One display frame, at an uneven rate like a busy phone. The drawing
// thread takes the latest camera request before JS makes its next one, then
// reports which one it drew. A busy GPU skips the frame and reports nothing.
let screen, turns = 0;
async function frame(ms, { skip = false, late = false } = {}) {
  now += ms;
  const report = async () => {
    const steps = screen.reports.splice(0, screen.reports.length - (late ? 1 : 0));
    for (const step of steps) await act(() => { screen.panned.current?.(step); });
  };
  if (!skip && screen.asked) {
    screen.camera = screen.asked.camera;
    screen.reports.push(screen.asked.step);
    screen.asked = undefined;
  }
  // The report can reach JS on either side of its own frame callback.
  const early = turns++ % 2;
  if (early) await report();
  const due = [...timers.keys()].filter(fn=>timers.get(fn)<=now);
  for (const fn of due) timers.delete(fn);
  await act(() => { for (const fn of due) fn(); });
  if (!early) await report();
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
const worst = { anchor: 0, origin: 0, late: 0, returns: 0, trail: 0, wet: 0, popped: 0, reassigned: 0, hit: 0, ink: 0 };
const count = { pans: 0, frames: 0, icons: 0, crossings: 0, taps: 0 };
const raise = (key, value) => { worst[key] = Math.max(worst[key], value); };
const event = (x, y) => ({ nativeEvent: { identifier: 1, locationX: x, locationY: y } });

async function mount(course, room, focus, overview, topDown, drawing) {
  const base = trailLens(room, W, H, overview, W, focus, topDown);
  const state = screen = { camera: nativeFrame(base, focus), base, course, room, focus, reports: [], panned: { current: undefined } };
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
  const trail = { course, drawing, overview, playable: true, currentRoom: focus, trackRoom() { count.crossings++; },
    draw(plan) { state.drawing = plan(); } };
  let steps = 0;
  const moveCamera = lens => {
    state.asked = { step: ++steps, camera: nativeFrame(lens, focus) };
    return steps;
  };
  await act(() => renderer.updateContainer(React.createElement(TrailCanvas,
    { key: [room, focus, overview, topDown, ++serial].join(), trail, lens: base, moveCamera, pannedRef: state.panned }), root, null, null));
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

// Only submitted steps reach the screen. A release must flush the last
// one exactly once, and a view change cancels any in-flight report.
{
  // Native shared objects retain their identity across assignments.
  const state={submitted:0,reported:0};
  const frame={get value() { return state; }, set value(next) { Object.assign(state,next); }};
  const reports=[];
  for (const step of [1,4,8,8,8,10,0,13,13]) {
    const presented=advanceInkPan(frame,step);
    if (presented) reports.push(presented);
  }
  assert.deepEqual(reports,[1,4,8,13]);
}
// Stall longer than the old 250 ms timeout. Both lines must wait for
// the apartment, and the renderer must not resume a whole room ahead.
for (const ms of [20,50]) for (const topDown of [false,true]) {
  const room='livingRoom', course=apartmentTrail(worlds[room],worlds[room].home,room,worlds);
  const preview=[{x:0,y:0},{x:22,y:7}];
  const state=await mount(course,room,room,false,topDown,{points:preview,result:{preview}});
  await act(()=>{
    pointer.onResponderGrant(event(W/2,H/2));
    pointer.onResponderMove(event(4,H/2));
  });
  await frame(17,{skip:true});
  const frozen=JSON.stringify(inkPaths), start=state.camera;
  for(let i=0;i<30;i++) await frame(ms,{skip:true});
  assert.equal(JSON.stringify(inkPaths),frozen,'ink moved without a presented frame');
  const budget = ms === 20 ? 11 : Math.min(18,.05*Math.min(W,H));
  assert.ok(state.asked);
  assert.ok(Math.abs(state.asked.camera.x-start.x-budget)<.05,'edge requests did not saturate at the pan limit');
  // Reverse before the renderer wakes up. The full queue must let the
  // camera come back without waiting for a report from the other edge.
  await act(()=>pointer.onResponderMove(event(W-4,H/2)));
  await frame(20,{skip:true});
  assert.ok(state.asked.camera.x-start.x<budget-1,'backlogged pan ignored a direction change');
  const pending=state.asked.step;
  await act(()=>pointer.onResponderTerminate());
  await act(()=>pointer.onResponderGrant(event(W/2,H/2)));
  await frame(17);
  assert.equal(inkPaths.some(path=>path.tint==='#F07824'),false,'a delayed scroll drew a new stroke');
  assert.equal(state.panned.current(pending),undefined,'applied the same frame twice');
  await act(()=>pointer.onResponderTerminate());
}

// Start on the high bookcase and move down the left edge while the
// room scrolls underneath. One diagonal should not alternate vertical
// finger samples and horizontal camera-only samples.
for (const topDown of [false,true]) {
  const room = 'livingRoom';
  const course = apartmentTrail(worlds[room],worlds[room].home,room,worlds);
  const state = await mount(course,room,room,false,topDown);
  const shelf = course.markers(false).find(p=>p.surfaceY>1);
  const at = () => project(shelf,room,state.camera,W,H);
  await act(() => pointer.onResponderGrant(event(at().x,at().y)));
  const move = async i => {
    await act(() => pointer.onResponderMove(event(4,H*.45+3*i)));
    await frame(17);
  };
  await move(0);
  let drift = 0;
  for (let i=1;i<=29;i++) {
    await move(i);
    drift = Math.max(drift,Math.hypot(visibleInk[0][0]-at().x,visibleInk[0][1]-at().y));
  }
  const steps = visibleInk.slice(2).filter(([x,y],i) =>
    Math.min(Math.abs(x-visibleInk[i+1][0]),Math.abs(y-visibleInk[i+1][1]))<.01);
  console.log(topDown?'Overhead':'Side','shelf drift px',drift.toFixed(3),'stair steps',steps.length);
  assert.ok(drift<.01,'stroke slipped off the shelf');
  assert.ok(visibleInk.length>=30 && steps.length<=1,'diagonal edge drag became a staircase');
  await act(() => pointer.onResponderTerminate());

  // Two move events may arrive between camera frames. Keep a real
  // reversal even though ordinary moves share a single pan sample.
  await mount(course,room,room,false,topDown);
  await act(() => {
    pointer.onResponderGrant(event(W/2,H/2));
    pointer.onResponderMove(event(8,H/2));
    pointer.onResponderMove(event(4,H/2-24));
    pointer.onResponderMove(event(9,H/2));
  });
  await frame(17);
  assert.ok(visibleInk.some(([,y])=>y<H/2-20),'lost the tip of a quick return at the edge');
  await act(() => pointer.onResponderTerminate());
}
// Replay the iPhone 15 stroke through three arrows and back along the
// left edge. Before release all three looked selected, but the long
// return made the planner drop the first sofa and the bookcase.
if (W === 360 && H === 460) {
  const { unprojectFloor, FLOOR_Y } = load('@/utils/native-room-geometry');
  const room = 'livingRoom', view = trailLens(room,W,H,false,W,room,false);
  const stroke = [[44,285],[62,270],[87,253],[114,219],[137,193],[167,168],[187,146],[182,133],
    [157,117],[142,99],[135,68],[131,38],[102,73],[73,109],[47,145],[23,167],[9,180],[6,186],
    [6,192],[7,200],[12,205],[36,216],[70,231],[102,244],[140,262]].map(([x,y])=>[x,y+5]);
  const [x,y] = stroke[0];
  const start = unprojectFloor(view.read({ x: x-W/2, y: y-H/2 }),FLOOR_Y,W);
  const id = (room,model) => worlds[room].objects.find(o=>o.modelId===model).instanceId;
  const expected = [id(room,'sofaBlueClassic'),id(room,'shelfWood'),'diningRoom:'+id('diningRoom','sofaCreamCloud')];
  const course = apartmentTrail(worlds[room],start,room,worlds);
  for (const steps of [2,3,4,6,8,12]) {
    const state = await mount(course,room,room,false,false);
    await act(()=>pointer.onResponderGrant(event(x,y)));
    for (let i=1;i<stroke.length;i++) for (let j=1;j<=steps;j++) {
      const p=stroke[i].map((v,k)=>stroke[i-1][k]+(v-stroke[i-1][k])*j/steps);
      await act(()=>pointer.onResponderMove(event(...p)));
      await frame(105/steps);
    }
    await act(()=>pointer.onResponderRelease(event(...stroke.at(-1))));
    const { result } = state.drawing;
    assert.ok(state.camera.x-nativeFrame(view,room).x>90 && !result.trimmed && result.blocked===undefined);
    const legs = result.beats[0].native.legs;
    assert.deepEqual(Array.from(legs.filter(l=>l.animation==='jumpOn'),l=>l.supportId),expected);
    assert.equal(legs.at(-1).kind,'walk');
  }
  console.log('Six edge returns kept both sofas, the shelf and the floor finish.');
}
// Extend an accepted trail from the far edge. Its line, the new stroke and
// the icons all have to move in the frame that moves the furniture.
for (const late of [false, true]) for (const topDown of [false, true]) {
  const room = 'livingRoom', gaps = [], steps = [];
  const course = apartmentTrail(worlds[room], worlds[room].home, room, worlds);
  const first = await mount(course, room, room, false, topDown);
  const shelf = course.markers(false).find(p => p.surfaceY > 1), at = project(shelf, room, first.camera, W, H);
  await act(() => { pointer.onResponderGrant(event(at.x, at.y)); pointer.onResponderRelease(event(at.x, at.y)); });
  const { drawing } = first, { preview } = drawing.result;
  assert.ok(preview.some(p => p.surfaceY > 1), 'the accepted trail climbs the shelf');
  const state = await mount(course, room, room, false, topDown, drawing);
  const [x, y] = [W * .55, H * .8];
  await act(() => pointer.onResponderGrant(event(x, y)));
  for (let i = 1; i <= 6; i++) await act(() => pointer.onResponderMove(event(x + (4 - x) * i / 6, y)));
  // Find the floor under the first touch in the pose it was drawn over.
  const lens = state.base, touch = lens.read({ x: (x - W / 2) / lens.scale, y: (y - H / 2) / lens.scale });
  for (let i = 0; i < 60; i++) {
    const before = project(touch, room, state.camera, W, H);
    await frame([8, 17, 16, 33, 16][i % 5], { skip: i % 7 === 3, late });
    const truth = project(touch, room, state.camera, W, H);
    steps.push(Math.hypot(truth.x - before.x, truth.y - before.y));
    const line = inkPaths.at(-1).points, wet = inkPaths.find(p => p.tint === '#F07824').points;
    assert.equal(line.length, preview.length);
    const slip = Math.max(...preview.map((p, i) => {
      const q = project(p, room, state.camera, W, H);
      return Math.hypot(q.x - line[i][0], q.y - line[i][1]);
    }));
    const lag = Math.hypot(wet[0][0] - truth.x, wet[0][1] - truth.y);
    if (!late) { raise('trail', slip); raise('wet', lag); }
    gaps.push(Math.max(slip, lag));
  }
  assert.ok(Math.hypot(state.camera.x - nativeFrame(state.base, room).x, 0) > 60, 'the room did not pan');
  if (late) console.log(topDown ? 'Overhead' : 'Side', 'ink with every report one frame late:', Math.max(...gaps).toFixed(1), 'px, largest camera step', Math.max(...steps).toFixed(1), 'px');
  if (late) assert.ok(Math.max(...gaps) < 12, 'a late report dragged the line across a marker');
  if (late) assert.ok(Math.max(...gaps) < 1.5 * Math.max(...steps), 'a slow report leaves the ink more than one move behind');
  await act(() => pointer.onResponderTerminate());
  for (let i = 0; i < 3; i++) await frame(16);
  const line = inkPaths.at(-1).points, end = project(preview.at(-1), room, state.camera, W, H);
  assert.ok(Math.hypot(line.at(-1)[0] - end.x, line.at(-1)[1] - end.y) < .01, 'the trail stopped away from its landing');
}
const corners = [[W - 1, H - 1], [1, 1], [W - 1, 1], [1, H - 1]];
for (const { id: room } of PLAN_ROOMS) {
  const course = apartmentTrail(worlds[room], worlds[room].home, room, worlds);
  const solve = course.plan;
  let planned;
  const capturePlan = (...args) => {
    planned = args;
    return { points: args[1], result: { preview: [], beats: [] } };
  };
  course.plan = capturePlan;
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
      let skipped = 0;
      for (let i = 0; i < 70; i++) {
        const old = state.camera;
        // Every seventh frame is dropped, and now and then two in a row.
        const skip = i % 7 === 3 || i % 21 === 4;
        skipped += +skip;
        await frame([8, 17, 16, 33, 16][i % 5], { skip });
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
      assert.ok(skipped > 10);
      // Stop: leave the edge, wait and lift. The move already on its way
      // to the renderer still lands. After that nothing may drift.
      await act(() => pointer.onResponderMove(event(W / 2, H / 2)));
      sample(W / 2, H / 2);
      await frame(16);
      check(state);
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
      if (cx !== cy) {
        // Tap one visible landing with the real planner after the pan.
        course.plan = solve;
        const target = [...state.anchors().values()].find(p => p.x > 20 && p.x < W - 20 && p.y > 20 && p.y < H - 20);
        if (target) {
          await act(() => { pointer.onResponderGrant(event(target.x, target.y)); pointer.onResponderRelease(event(target.x, target.y)); });
          const { points, result } = state.drawing;
          if (!result.trimmed) { assert.equal(points.at(-1).id, target.id, 'a tap chose different furniture'); count.taps++; }
        }
        course.plan = capturePlan;
      }
    }
  }
}
await act(() => renderer.updateContainer(null, root, null, null));
const f = v => v.toFixed(2);
console.log(`${count.pans} edge pans, ${count.frames} frames, ${count.icons} icon positions, ${count.crossings} room crossings, ${count.taps} landing taps.`);
console.log(`Icon to furniture ${f(worst.anchor)} px (${f(worst.origin)} px at the camera origin). Accepted trail ${f(worst.trail)} px, wet ink ${f(worst.wet)} px. ${worst.late} icons popped up inside the view, up to ${f(worst.popped)} px from the rim.`);
console.log(`Views moved to other furniture ${worst.reassigned}. Visible icon to hit target ${f(worst.hit)} px. Ink to finger path ${f(worst.ink)} px.`);
assert.ok(count.crossings > 20 && count.taps > 10);
assert.ok(worst.anchor < .01, 'icons slide over the furniture');
assert.ok(worst.trail < .01, 'the accepted trail slides over the floor');
assert.ok(worst.wet < .01, 'wet ink slides over the floor');
assert.equal(worst.reassigned, 0, 'an icon jumps to other furniture');
assert.ok(worst.origin < .01, 'icons slide in the dining room');
assert.ok(worst.returns < 2, 'an icon flickers beside the ink');
assert.ok(worst.popped < 30, 'icons appear in the middle of a pan');
assert.ok(worst.hit < .01, 'the hit target is away from the icon');
assert.ok(worst.ink < 3, 'pan lost the finger path');
