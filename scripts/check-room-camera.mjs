import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createGameLoader } from './game-loader.mjs';
const modules = new Map();
let slots = [], index = 0, rnCalls = 0, now = 0;
const timings = [], delays = [];
const memo = (fn, deps) => { const i = index++, old = slots[i]; if (!old || deps.some((v,k) => v !== old.deps[k])) slots[i] = { deps, value: fn() }; return slots[i].value; };
class Gesture {
  constructor(kind) { this.kind = kind; this.handlers = {}; }
}
for (const name of ['enabled','minDistance','maxPointers','manualActivation','onStart','onUpdate','onFinalize','onTouchesDown','onTouchesMove','onTouchesUp'])
  Gesture.prototype[name] = function(value) { this.handlers[name] = value; return this; };
const mocks = {
  react: { useMemo: memo, useCallback: (fn,deps) => memo(() => fn,deps), useEffect: () => {}, useState: value => { const slot = memo(() => ({ value }), []); return [slot.value, next => { slot.value = next; }]; } },
  'react-native-reanimated': {
    useSharedValue: value => memo(() => ({ value, get() { return this.value; }, set(v) { this.value = v; } }), []),
    withTiming(value, options, done) { timings.push(options); done?.(true); return value; },
    withDelay(ms, value) { delays.push(ms); return value; },
    cancelAnimation() {},
  },
  'react-native-worklets': { scheduleOnRN: (fn,...args) => { rnCalls++; return fn(...args); } },
  'react-native-gesture-handler': { Gesture: { Pinch: () => new Gesture('pinch'), Pan: () => new Gesture('pan'), Simultaneous: (...gestures) => gestures } },
};
function load(id) {
  if (id in mocks) return mocks[id];
  if (modules.has(id)) return modules.get(id).exports;
  if (/\.(png|webp)$/.test(id)) return id;
  const file = id.replace('@/', '') + '.ts', module = { exports: {} }; modules.set(id,module);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { module, exports: module.exports, require: load, Math, performance: { now: () => now } }); return module.exports;
}
const { useRoomCamera: renderRoomCamera } = load('@/hooks/use-room-camera');
function render(panEnabled = true, frameScale = 1, frameY = 0) { index = 0; return renderRoomCamera(320,400,true,false,panEnabled,frameScale,frameY); }
let camera = render();
const [pinch, pan] = camera.gesture;
const manager = { activations:0, activate() { this.activations++; this.active = true; }, fail() { this.failed = true; } };
pan.handlers.onTouchesDown({ allTouches: [{ x: 60, y: 100 }] },manager);
assert.equal(manager.failed,true,'A normal-zoom touch releases the manual pan before any movement or timeout');
pan.handlers.onTouchesMove({ numberOfTouches: 1, allTouches: [{ x: 61, y: 101 }] }, manager);
assert.equal(manager.failed,true,'At 1× a scroll remains with the surrounding page');
pinch.handlers.onStart({ focalX: 200, focalY: 160 });
pinch.handlers.onUpdate({ scale: 1.73, focalX: 200, focalY: 160 });
assert.equal(camera.scale.get(),1.73,'Pinch does not snap to an integer');
assert.ok(Math.abs(camera.x.get() + 40*1.73 - 40) < 1e-8,'The point under the fingers stays under them');
assert.ok(Math.abs(camera.y.get() - 40*1.73 + 40) < 1e-8);
pinch.handlers.onFinalize(); camera = render(); assert.equal(camera.zoom,1.73);
manager.active = false;manager.failed=false;
pan.handlers.onTouchesDown({ allTouches: [{ x: 60, y: 100 }] },manager);
pan.handlers.onTouchesMove({ numberOfTouches: 1, allTouches: [{ x: 62, y: 101 }] }, manager);
assert.equal(manager.active,false,'A tap on a zoomed object never activates pan');
pan.handlers.onTouchesUp({},manager);
assert.equal(manager.failed,true,'A zoomed tap releases the manual pan on finger-up so its native menu can open');
manager.failed=false;
pan.handlers.onTouchesDown({ allTouches: [{ x: 60, y: 100 }] },manager);
pan.handlers.onTouchesMove({ numberOfTouches: 1, allTouches: [{ x: 63, y: 100 }] }, manager);
assert.equal(manager.active,false,'Movement below four points remains a tap');
pan.handlers.onTouchesMove({ numberOfTouches: 1, allTouches: [{ x: 64, y: 100 }] }, manager);
assert.equal(manager.active,true);
assert.equal(pan.handlers.minDistance,4,'The native recognizer uses the same threshold as the worklet');
const activations=manager.activations;
const callsBeforePan=rnCalls;
for(let frame=0;frame<120;frame++)pan.handlers.onTouchesMove({numberOfTouches:1,allTouches:[{x:85+frame,y:110}]},manager);
assert.equal(manager.activations,activations,'A pan requests native activation once, including moves before the start callback');
pan.handlers.onStart();
for(let frame=0;frame<120;frame++) {
  pan.handlers.onTouchesMove({numberOfTouches:1,allTouches:[{x:85+frame,y:110}]},manager);
  pan.handlers.onUpdate({translationX:frame*.25,translationY:0});
}
assert.equal(manager.activations,activations,'Active pan frames never reset the native recognizer to Began');
assert.equal(rnCalls,callsBeforePan,'Pan frames never schedule React state or JavaScript work');
pan.handlers.onUpdate({ translationX: 999, translationY: -999 });
pan.handlers.onTouchesUp({},manager);assert.equal(manager.failed,false,'An actual pan finishes normally without becoming a menu tap');
pan.handlers.onFinalize();
assert.ok(Math.abs(camera.x.get()-.73*160)<1e-8); assert.ok(Math.abs(camera.y.get()+.73*200)<1e-8);
pan.handlers.onTouchesDown({allTouches:[{x:60,y:100}]},manager);
pan.handlers.onTouchesMove({numberOfTouches:1,allTouches:[{x:64,y:100}]},manager);
assert.equal(manager.activations,activations+1,'A finished pan releases its activation latch for the next gesture');
pan.handlers.onStart();pan.handlers.onFinalize();
pinch.handlers.onStart({ focalX: 160, focalY: 200 });
pinch.handlers.onUpdate({ scale: .1, focalX: 160, focalY: 200 });
assert.equal(camera.scale.get(),1); assert.ok(Math.abs(camera.x.get())<1e-8); assert.ok(Math.abs(camera.y.get())<1e-8);
pinch.handlers.onUpdate({ scale: 100, focalX: 160, focalY: 200 });
assert.equal(camera.scale.get(),3,'A large pinch stops at the 3× maximum');
pinch.handlers.onStart({ focalX: 160, focalY: 200 });
pinch.handlers.onUpdate({ scale: 2, focalX: 160, focalY: 200 });
assert.equal(camera.scale.get(),3,'Repeated pinches cannot exceed 3×');
pinch.handlers.onStart({ focalX: 160, focalY: 200 });
pinch.handlers.onUpdate({ scale: 2.36 / 3, focalX: 160, focalY: 200 });
assert.ok(Math.abs(camera.scale.get()-2.36)<1e-8,'Pinching inward from the cap preserves fractional zoom');
pinch.handlers.onFinalize(); camera = render();
const modeFrame = load('@/utils/room-camera').roomEditingFrame(220,74,66);
const modeCamera = render(false, modeFrame.scale, modeFrame.y);
assert.equal(modeCamera.zoom, 2.36, 'Entering decoration mode keeps the selected zoom');
assert.equal(modeCamera.scale.get() * modeFrame.scale, 2.36, 'The displayed room keeps that zoom');
assert.equal(render().zoom, 2.36, 'Returning to game mode keeps the same zoom');
camera.reset(); assert.equal(camera.scale.get(),1); assert.equal(render().zoom,1);
const editingCamera = render(false);
assert.equal(editingCamera.gesture[0].handlers.enabled, true, 'Pinching remains available while decorating');
assert.equal(editingCamera.gesture[1].handlers.enabled, false, 'A one-finger item drag cannot move the camera while decorating');
console.log('Verified fractional focal-point pinch zoom, bounded panning, four-point activation, one native activation per pan, no JS work during pans, tap menus, scroll at 1× and reset.');

const { roomEditingFrame, clampRoomEditingCamera, clampRoomCamera } = load('@/utils/room-camera');
for (const [width, height] of [[320, 380], [390, 460], [768, 700]]) {
  const dock = Math.min(260, Math.max(160, height * .55));
  const frame = roomEditingFrame(dock, 74, 66);
  assert.equal(frame.overlap, dock - 74 - 8, 'The dock overlaps the scene above the stats and gap');
  // The editor may cover part of the room on short screens, but opening it
  // cannot silently change the user's chosen zoom level.
  const top = height / 2 + frame.y - width * frame.scale / 2;
  const bottom = height / 2 + frame.y + width * frame.scale / 2;
  assert.equal(frame.scale, 1);
  assert.ok(Math.abs((top + bottom) / 2 - (66 + height - frame.overlap) / 2) < 1e-8);
  const hidden = Math.max(0, (width - (height - frame.overlap - 66)) / 2);
  assert.equal(clampRoomEditingCamera(0, 1000, 1, width, height, frame.overlap, 66).y, hidden);
  assert.equal(clampRoomEditingCamera(0, -1000, 1, width, height, frame.overlap, 66).y, -hidden);
  assert.equal(clampRoomCamera(0, hidden, 1, width, height).y, 0, 'Returning to play recenters a panned 1× room');
}
console.log('Verified editing frames preserve room zoom and let short screens pan covered room areas.');

slots = []; index = 0;
const shifted = renderRoomCamera(320, 400, true, false, false, modeFrame.scale, modeFrame.y);
const [shiftedPinch] = shifted.gesture;
shiftedPinch.handlers.onStart({ focalX: 200, focalY: 200 + modeFrame.y + 40 });
shiftedPinch.handlers.onUpdate({ scale: 1.5, focalX: 200, focalY: 200 + modeFrame.y + 40 });
assert.ok(Math.abs(160 + shifted.x.get() + 40 * 1.5 - 200) < 1e-8);
assert.ok(Math.abs(200 + modeFrame.y + shifted.y.get() + 40 * 1.5 - (200 + modeFrame.y + 40)) < 1e-8);
console.log('Verified pinch keeps its focal point while the editing frame shifts the room.');

for (const zoom of [1, 2.4]) {
  slots = []; index = 0;
  const swipes = [], hit = { get: () => ({ id: 'ball', x: -40, y: 30 }) };
  const view = renderRoomCamera(320,400,true,false,true,1,0,undefined,hit,(...args) => swipes.push(args));
  view.scale.set(zoom);
  const drag = view.gesture[1].handlers;
  const finger = { x: 160-40*zoom, y: 200+30*zoom };
  const end = { x: finger.x+60, y: finger.y-45, velocityX: 400, velocityY: -300 };
  for (const success of [false,true]) {
    drag.onTouchesDown({allTouches:[finger]},manager);
    drag.onTouchesMove({numberOfTouches:1,allTouches:[end]},manager);
    drag.onStart();
    drag.onUpdate({translationX:60,translationY:-45});
    drag.onFinalize(end,success);
  }
  assert.deepEqual(swipes,[['ball',60,-45,500]], 'Only a completed ball swipe launches the toy');
  assert.equal(view.x.get(),0); assert.equal(view.y.get(),0);
}

{
  const { apartmentFrame } = load('@/utils/room-camera');
  const stops = [
    { id: 'kitchen', x: 200, y: 95 }, { id: 'livingRoom', x: 0, y: 0 },
    { id: 'bedroom', x: 400, y: 0 }, { id: 'bathroom', x: 200, y: -95 },
  ];
  const rest = apartmentFrame(320, 400);
  const focus = { value: rest, get() { return this.value; }, set(value) { this.value = value; } };
  const visits = [], swipes = [];
  slots = []; index = 0;
  const cam = renderRoomCamera(320, 400, true, false, true, 1, 0, focus,
    { get: () => ({ id: 'ball', x: -40, y: 30 }) }, id => swipes.push(id), stops, id => visits.push(id));
  const drag = cam.gesture[1].handlers;
  function travel(dx, dy, success = true, finger = { x: 50, y: 85 }) {
    const end = { x: finger.x + dx, y: finger.y + dy, velocityX: 0, velocityY: 0 };
    const handler = { fail: () => assert.fail('Apartment drag should activate at 1×'), activate() {} };
    drag.onTouchesDown({ allTouches: [finger] }, handler);
    drag.onTouchesMove({ numberOfTouches: 1, allTouches: [end] }, handler);
    drag.onStart(end);
    drag.onUpdate({ ...end, translationX: dx, translationY: dy });
    const moved = focus.get();
    drag.onFinalize(end, success);
    return moved;
  }
  assert.equal(travel(100, 47.5, false).x, 100, 'The rendered camera follows the finger before release');
  assert.equal(focus.get().x, 0);
  travel(12, 4);
  travel(210, 92, true, { x: 160 - 40 * rest.scale, y: 200 + rest.y + 30 * rest.scale });
  assert.deepEqual(swipes, ['ball']);
  assert.deepEqual(visits, [], 'Short movements, cancellation and swatting do not change rooms');
  travel(204, 92);
  assert.deepEqual(visits, ['kitchen']);
  assert.equal(focus.get().scale, rest.scale);
  focus.set(rest);
  travel(186, -98);
  assert.deepEqual(visits, ['kitchen', 'bathroom']);
  console.log('Verified fixed apartment framing, continuous panning, cancellation, room selection and ball priority.');

  slots = []; index = 0;
  const fit = { x: 65, y: 0, scale: .3 };
  focus.set(rest);
  const wide = renderRoomCamera(320,400,true,false,true,1,0,focus,undefined,undefined,stops,
    id => visits.push(id),fit);
  const [shrink, move] = wide.gesture.map(g => g.handlers);
  const middle = { focalX: 160, focalY: 200 };
  function pinchBy(factor) {
    shrink.onStart(middle);
    shrink.onUpdate({ ...middle, scale: factor });
    shrink.onFinalize();
  }
  pinchBy(.7);
  assert.equal(wide.scale.get(), 1, 'Keep the native viewport at full size');
  assert.equal(focus.get().scale, rest.scale * .7);
  const first = focus.get();
  move.onTouchesDown({ allTouches: [{ x: 0, y: 0 }] }, manager);
  move.onStart({ x: 0, y: 0 });
  move.onUpdate({ x: 70, y: 20 });
  const releaseX = focus.get().x;
  assert.ok(releaseX > first.x);
  move.onFinalize({ x: 70, y: 20, velocityX: 560, velocityY: 150 }, true);
  assert.ok(focus.get().x > releaseX, 'A flick in the overview coasts forward');
  const coast = timings.at(-1).easing;
  assert.match(coast.toString(), /['"]worklet['"]/, 'React Compiler must not hoist the easing onto the JS thread');
  assert.equal(coast(.5), .75);
  assert.equal(focus.get().scale, first.scale, 'Panning at a wider zoom stays zoomed out');
  pinchBy(.1);
  assert.deepEqual(focus.get(), fit);
  pinchBy(.2);
  assert.deepEqual(focus.get(), fit);
  assert.equal(visits.length, 2, 'Zooming out does not select another room');
  pinchBy(5);
  assert.equal(focus.get().scale, rest.scale);
  assert.equal(visits.at(-1), 'kitchen', 'Pinching back in snaps to the nearest room');
  const partial = { ...rest, x: 55, y: rest.y + 12 };
  focus.set(partial);
  pinchBy(2);
  assert.equal(wide.scale.get(), 2, 'Room-detail zoom is still available');
  assert.deepEqual(focus.get(), partial, 'Detail zoom preserves a partial drag');
  pinchBy(.5);
  assert.deepEqual(focus.get(), partial, 'Returning from detail keeps the same framing');
  pinchBy(2);
  pinchBy(.1);
  assert.equal(wide.scale.get(), 1);
  assert.deepEqual(focus.get(), fit, 'A continuous pinch can cross from detail to full apartment');
  console.log('Verified apartment zoom-out, intermediate pan, full fit and snap back to a room.');
}

// Replay a short iPhone fling. The recognizer resets translation partway
// through the gesture, and the final move may arrive only on finger-up.
{
  const { apartmentBoundary, apartmentFrame, apartmentRelease } = load('@/utils/room-camera');
  const width = 361, rest = apartmentFrame(width, 394);
  const stops = [
    { id: 'livingRoom', x: 0, y: 0 }, { id: 'diningRoom', x: 150, y: 220 },
    { id: 'kitchen', x: 392, y: 105 }, { id: 'bedroom', x: -61, y: 321 },
    { id: 'bathroom', x: -205, y: 155 }, { id: 'kidsRoom', x: 327, y: 352 },
    { id: 'office', x: 588, y: 198 },
  ];
  const visits = [];
  const focus = { value: rest, get() { return this.value; }, set(value) { this.value = value; } };
  slots = []; index = 0;
  const render = reduced => renderRoomCamera(width,394,true,reduced,true,1,0,focus,undefined,undefined,stops,
    id => visits.push(id)).gesture[1].handlers;
  function flick(pause, reduced = false) {
    const pan = render(reduced);
    focus.set(rest);
    delays.length = visits.length = 0;
    const calls = rnCalls;
    const first = { x: 129, y: 132, translationX: 0, translationY: 0 };
    const next = { x: 141, y: 150, translationX: 12, translationY: 18 };
    pan.onTouchesDown({ allTouches: [{ x: 106, y: 98 }] }, manager);
    pan.onTouchesMove({ numberOfTouches: 1, allTouches: [first] }, manager);
    assert.equal(focus.get().x, 23, 'The first drag sample moves the lens before native activation');
    pan.onTouchesMove({ numberOfTouches: 1, allTouches: [next] }, manager);
    assert.equal(focus.get().x, 35, 'Continue tracking while native activation is pending');
    pan.onStart(first);
    assert.equal(focus.get().x, 35, 'A late start cannot undo newer movement');
    pan.onUpdate(next);
    assert.equal(focus.get().x, 35);
    assert.equal(focus.get().y, rest.y + 52);
    assert.equal(rnCalls, calls);
    now += pause;
    pan.onFinalize({ x: 151, y: 164, translationX: 22, translationY: 32, velocityX: 464, velocityY: 660 }, true);
    return timings.at(-1);
  }
  const fast = flick(10);
  assert.deepEqual(visits, ['diningRoom']);
  assert.deepEqual(delays, [], 'A moving flick continues immediately');
  const held = flick(190);
  assert.deepEqual(visits, [], 'Stale release velocity cannot pull a held drag across the midpoint');
  assert.deepEqual(delays, [], 'No pause before settling');
  assert.equal(held.duration, 0);
  assert.equal(focus.get().x, 45, 'A deliberate partial drag stays where the finger stopped');
  assert.equal(focus.get().y, rest.y + 66);
  assert.ok(fast.easing(.1) > held.easing(.1));
  for (const timing of [fast, held]) {
    for (let i = 1; i <= 100; i++) assert.ok(timing.easing(i / 100) >= timing.easing((i - 1) / 100));
    assert.equal(timing.easing(1), 1);
  }
  assert.equal(flick(10, true).duration, 0);
  assert.deepEqual(delays, [], 'Reduced motion never waits for a snap');
  const boundary = apartmentBoundary(stops);
  const goal = (x, y, coast = { x: 0, y: 0 }) => apartmentRelease(stops, width, { x, y }, coast, boundary).destination.id;
  assert.equal(goal(78, 114), 'livingRoom', 'Small midpoint jitter keeps the current room');
  assert.equal(goal(90, 132), 'diningRoom');
  assert.equal(goal(160, 225, { x: 120, y: 78 }), 'diningRoom', 'A centred landing cannot skip a zone');
  const pan = render(false);
  visits.length = 0;
  focus.set(rest);
  const start = { x: 80, y: 120 };
  function dragBy(dx, dy, reverse = false) {
    const end = { x: start.x + dx, y: start.y + dy };
    pan.onTouchesDown({ allTouches: [start] }, manager);
    pan.onTouchesMove({ numberOfTouches: 1, allTouches: [{ x: 82, y: 122 }] }, manager);
    assert.equal(focus.get().x, 2, 'Track the first 2.8-point iPhone sample');
    pan.onStart(start);
    if (reverse) pan.onUpdate({ x: end.x + 25, y: end.y + 35 });
    pan.onUpdate(end);
    pan.onFinalize({ ...end, velocityX: reverse ? 600 : 0, velocityY: reverse ? 900 : 0 }, true);
  }
  dragBy(55, 80, true);
  assert.deepEqual(visits, [], 'Lifting immediately after reversing ignores stale forward velocity');
  assert.equal(focus.get().x, 55);
  focus.set(rest);
  dragBy(45, 66);
  const firstPosition = focus.get();
  assert.equal(firstPosition.x, 45);
  pan.onTouchesDown({ allTouches: [start] }, manager);
  pan.onTouchesMove({ numberOfTouches: 1, allTouches: [{ x: 125, y: 186 }] }, manager);
  pan.onFinalize({}, false);
  assert.deepEqual(focus.get(), firstPosition, 'Cancellation restores the prior framing');
  pan.onTouchesDown({ allTouches: [start] }, manager);
  pan.onTouchesMove({ numberOfTouches: 1, allTouches: [{ x: 125, y: 186 }] }, manager);
  pan.onFinalize({ x: 125, y: 186, velocityX: 0, velocityY: 0 }, true);
  assert.deepEqual(visits, ['diningRoom'], 'Two successive partial drags can reach the next room');
  visits.length = 0;
  focus.set(rest);
  const down = { x: 100, y: 280 }, edge = { x: 50, y: 130 };
  pan.onTouchesDown({ allTouches: [down] }, manager);
  pan.onTouchesMove({ numberOfTouches: 1, allTouches: [edge] }, manager);
  pan.onStart(edge);
  const limit = focus.get();
  const overscroll = Math.hypot(limit.x, limit.y - rest.y);
  assert.ok(overscroll > 0 && overscroll <= 16, 'An outward drag gives bounded feedback at a corner');
  pan.onUpdate({ x: 55, y: 140 });
  assert.ok(Math.abs(focus.get().x - limit.x - 5) < 1e-6);
  assert.ok(Math.abs(focus.get().y - limit.y - 10) < 1e-6, 'Reversing from a boundary has no overscroll dead zone');
  pan.onFinalize({}, false);
  assert.deepEqual({ ...focus.get() }, { ...rest });
  assert.deepEqual(visits, []);
  console.log('Verified immediate tracking, fast swipes, held positions, midpoint tolerance and reduced motion.');
}

// Start in the middle of the viewport, including after a pinch has already
// put the room against the lower-right limit of its local pan.
{
  const game = createGameLoader();
  const { PLAN_ROOMS } = game('@/constants/apartment-layout');
  const { roomOffset, fitApartment } = game('@/utils/apartment-world');
  const { apartmentFrame, clampRoomCamera } = load('@/utils/room-camera');
  function room(id, width, height, zoom, focal = { focalX: width / 2, focalY: height / 2 }) {
    const rest = apartmentFrame(width, height);
    const stops = PLAN_ROOMS.map(room => ({ id: room.id, ...roomOffset(id, room.id, width * rest.scale) }));
    const focus = { value: rest, get() { return this.value; }, set(value) { this.value = value; } };
    const visits = [];
    slots = []; index = 0;
    const cam = renderRoomCamera(width,height,true,false,true,1,0,focus,undefined,undefined,stops,
      (id, scale) => visits.push([id, scale]),fitApartment(id,width,height));
    const [pinch, pan] = cam.gesture.map(g => g.handlers);
    pinch.onStart(focal);
    pinch.onUpdate({ ...focal, scale: zoom });
    pinch.onFinalize();
    const centre = { x: width / 2, y: height / 2 };
    const position = () => ({
      x: cam.x.get() + (focus.get().x - rest.x) * zoom,
      y: cam.y.get() + (focus.get().y - rest.y) * zoom,
    });
    function drag(dx, dy, success = true) {
      const before = position(), calls = rnCalls;
      pan.onTouchesDown({ allTouches: [centre] }, manager);
      const steps = Math.min(8, Math.floor(Math.hypot(dx, dy) / 3));
      for (let i = 1; i <= steps; i++) {
        const previous = focus.get();
        const point = { x: centre.x + dx * i / steps, y: centre.y + dy * i / steps };
        pan.onTouchesMove({ numberOfTouches: 1, allTouches: [point] }, manager);
        if (i === 1) pan.onStart({ ...point, translationX: 0, translationY: 0 });
        pan.onUpdate({ ...point, translationX: dx * (i-1)/steps, translationY: dy * (i-1)/steps });
        const next = focus.get();
        if (previous.x === next.x && previous.y === next.y && previous.scale === next.scale)
          assert.equal(next, previous, 'Manual movement alone must not republish the apartment lens');
        const p = position();
        assert.ok(Math.hypot(p.x - before.x - dx * i/steps, p.y - before.y - dy * i/steps) < .001,
          id + ' at ' + zoom + '× should track the finger past the local pan limit');
      }
      assert.equal(rnCalls, calls);
      pan.onFinalize({ x: centre.x + dx, y: centre.y + dy, velocityX: 0, velocityY: 0 }, success);
      assert.equal(cam.scale.get(), zoom);
      if (!success) assert.deepEqual(position(), before);
    }
    return { drag, position, visits, stops };
  }
  for (const [width, height] of [[320,380], [361,394], [768,700]]) {
    const corner = room('livingRoom',width,height,1.35,{ focalX: 0, focalY: 0 });
    const limit = clampRoomCamera(width,height,1.35,width,height);
    assert.ok(Math.abs(corner.position().x - limit.x) < .001 && Math.abs(corner.position().y - limit.y) < .001);
    corner.drag(width * .40, height * .38, false);
    corner.drag(width * .40, height * .38);
    assert.deepEqual(corner.visits, [['diningRoom',1.35]]);
    for (const { id } of PLAN_ROOMS) {
      const view = room(id,width,height,1.7);
      const nearest = view.stops.filter(s => s.id !== id).sort((a,b) => Math.hypot(a.x,a.y) - Math.hypot(b.x,b.y))[0];
      view.drag(nearest.x / 2, nearest.y / 2);
      assert.deepEqual(view.visits, [], 'A partial detail pan stays in ' + id);
      view.drag(nearest.x / 2, nearest.y / 2);
      assert.deepEqual(view.visits, [[nearest.id,1.7]], 'A second drag continues across the edge of ' + id);
      for (const focalX of [0,width]) for (const focalY of [0,height]) {
        const close = room(id,width,height,3,{ focalX, focalY });
        close.drag(focalX ? 4 : -4, focalY ? 4 : -4);
        assert.deepEqual(close.visits, [], 'A small adjustment after an off-centre pinch stays in ' + id);
      }
    }
    const edge = room('livingRoom',width,height,2);
    edge.drag(0,-12);
    assert.ok(Math.abs(edge.position().y + 12) < .001, 'Small detail pans at the outer edge stay put');
    edge.drag(0,12);
    assert.ok(Math.abs(edge.position().y) < .001);
    for (const [id, next] of [['livingRoom','kitchen'], ['kitchen','office'], ['office','kitchen'], ['kitchen','livingRoom']]) {
      const view = room(id,width,height,1);
      const stop = view.stops.find(s => s.id === next);
      const fraction = width * .43 / Math.abs(stop.x);
      view.drag(stop.x * fraction, stop.y * fraction);
      assert.deepEqual(view.visits, [[next,1]], id + ' → ' + next + ' should fit a centre-to-edge drag without momentum');
    }
  }
  console.log('Verified zoomed corner drags, precise close-ups and centre-to-edge travel through the kitchen.');
}

// Replay reproducible, jagged paths on the real floor plan, including
// duplicated native updates, corner reversals, abrupt lifts and cancellations.
{
  const game = createGameLoader();
  const { PLAN_ROOMS } = game('@/constants/apartment-layout');
  const { roomOffset } = game('@/utils/apartment-world');
  const { behindRoomWall, wallProgressAt, cutawayStops } = game('@/utils/apartment-walls');
  const { apartmentBoundary, apartmentFrame, dragApartment } = load('@/utils/room-camera');
  const { unprojectApartmentFloor } = game('@/utils/native-room-camera');
  const rest = apartmentFrame(361, 394);
  const wall = unprojectApartmentFloor(319, 141, rest, 361, 394);
  const floor = unprojectApartmentFloor(227, 363, { ...rest, x: -54, y: rest.y - 40 }, 361, 394);
  assert.ok(behindRoomWall(PLAN_ROOMS.find(r => r.id === 'livingRoom'), wall[0], wall[2]), 'Living room wallpaper covers the bathroom floor');
  assert.ok(!behindRoomWall(PLAN_ROOMS.find(r => r.id === 'kidsRoom'), floor[0], floor[2]), 'Dining area is exposed after a short drag');
  let seed = 177;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32;
  for (const width of [320, 361, 768]) for (const origin of PLAN_ROOMS) {
    const rest = apartmentFrame(width, 420);
    const stops = PLAN_ROOMS.map(({ id }) => ({ id, ...roomOffset(origin.id, id, width * rest.scale) }));
    const boundary = apartmentBoundary(stops);
    for (const cut of cutawayStops(origin).filter(c => c.target === origin.id)) {
      for (const reduced of [true, false]) {
        assert.equal(wallProgressAt(cut, -.15, -.11, origin.id, reduced), 0,
          'A short diagonal pan must leave the selected room visible');
      }
    }
    const focus = { value: rest, get() { return this.value; }, set(value) { this.value = value; } };
    const visits = [];
    slots = []; index = 0;
    const pan = renderRoomCamera(width,420,true,false,true,1,0,focus,undefined,undefined,stops,
      id => visits.push(id)).gesture[1].handlers;
    for (let trial = 0; trial < 50; trial++) {
      const before = rnCalls, count = manager.activations;
      visits.length = 0;
      focus.set(rest);
      let point = { x: width / 2, y: 210 };
      pan.onTouchesDown({ allTouches: [point] }, manager);
      for (let step = 0; step < 32; step++) {
        const previous = focus.get();
        const next = { x: random() * width, y: random() * 420 };
        now += 4 + random() * 26;
        pan.onTouchesMove({ numberOfTouches: 1, allTouches: [next] }, manager);
        if (step === 2) pan.onStart(point);
        if (step >= 2) pan.onUpdate(next);
        const frame = focus.get();
        assert.ok(Math.hypot(frame.x - previous.x, frame.y - previous.y)
          <= Math.hypot(next.x - point.x, next.y - point.y) + 1e-6, 'Never travel farther than the pointer');
        assert.equal(frame.scale, rest.scale);
        point = next;
      }
      assert.equal(manager.activations, count + 1);
      assert.equal(rnCalls, before, 'No JS work while dragging');
      const success = trial % 5 !== 0;
      pan.onFinalize({ ...point, velocityX: (random() - .5) * 8000, velocityY: (random() - .5) * 8000 }, success);
      const { x, y } = focus.get();
      const inside = dragApartment(boundary, x, y - rest.y);
      assert.ok(Math.hypot(inside.x - x, inside.y + rest.y - y) < 1e-6, 'Settle inside the apartment');
      assert.ok(visits.length <= (success ? 1 : 0));
      if (!success || visits.length) {
        const stop = stops.find(s => s.id === (visits[0] ?? origin.id));
        assert.ok(Math.hypot(stop.x - x, rest.y + stop.y - y) < 1e-6, 'Camera and room choice agree');
      }
    }
  }
  console.log('Verified 1,050 erratic gestures across seven furnished room positions and three viewport sizes.');
}

const { frameCatCare } = load('@/utils/room-camera');
// Isolate projection math from the furniture registry and collision data.
const ROOM_SPAN = 8;
mocks['@/utils/native-room-geometry'] = { ROOM_SPAN };
const { showCatFur } = load('@/utils/native-room-camera');
for (const width of [320, 390, 768]) {
  const catScale = .45;
  const visible = (height, previous) => showCatFur(width, catScale, height * ROOM_SPAN / (2 * width * catScale), previous);
  assert.equal(visible(95.9, false), false);
  assert.equal(visible(96.1, false), true);
  assert.equal(visible(78.1, true), true);
  assert.equal(visible(77.9, true), false);
}
for (const scale of [1, 1.73, 3]) {
  const manual = { x: 55 * (scale-1), y: -70 * (scale-1), scale };
  const cat = { x: 45, y: -31 }, bowl = { x: 59, y: -15 };
  for (const target of [undefined, bowl]) {
    const focus = frameCatCare(390, 420, 48, manual, cat, target);
    assert.ok(Math.abs(focus.scale * scale - (target ? 5.5 : 6)) < 1e-6);
    for (const point of [cat, target ?? cat]) {
      const x = manual.x + scale * (focus.x + focus.scale * point.x);
      const y = manual.y + scale * (focus.y + focus.scale * point.y);
      assert.ok(Math.abs(x) < 120 && Math.abs(y) < 120, 'Cat and bowl stay framed after a manual pan');
    }
  }
}
