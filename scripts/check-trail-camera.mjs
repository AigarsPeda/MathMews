import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createGameLoader } from './game-loader.mjs';

const load = createGameLoader();
const { APARTMENT_LOW_WALLS, APARTMENT_ORIGIN, TRAIL_ZOOM, apartmentOffset, decorationFocus, fitApartment, roomOffset, switchApartmentView, trailCameraAt, trailCameraLift } = load('@/utils/apartment-world');
const { APARTMENT_ZOOM, apartmentFrame } = load('@/utils/room-camera');
assert.ok(TRAIL_ZOOM >= 1.2 * APARTMENT_ZOOM, 'frame the cat more tightly during playback');
const { trailLens } = load('@/utils/cat-trail/apartment-trail');
const { PLAN_ROOMS } = load('@/constants/apartment-layout');
const { elevation, FLOOR_Y, projectWorld, ROOM_SPAN } = load('@/utils/native-room-geometry');
const { actorInView, apartmentGroundY, approachCameraPitch, configureRoomCamera, ROOM_CAMERA_DISTANCE, sideFrameY, unprojectApartmentFloor, zoomApartmentFrame } = load('@/utils/native-room-camera');
const { advanceInkFrame, cameraLift, HIDDEN_HOUSEHOLD_POSITION, sideViewObstacles, sideViewClearance, stepInkCamera } = load('@/utils/native-room-camera');

{
  let state = { frames: 0 };
  const shown = [];
  for (const view of ['bath', 'bath', 'bath', 'bath', 'office', 'office', 'kids', 'kids', 'overview', 'overview', 'overview', undefined, 'bath']) {
    const next = advanceInkFrame(state, view);
    if (next !== state && next.frames === 3) shown.push(next.view);
    state = next;
  }
  assert.deepEqual(shown, ['bath', 'overview']);
  assert.equal(state.frames, 1, 'reopening the trail waits for a new frame');
  console.log('Verified rapid room changes discard unpresented marker layers.');
}

function close(a, b, tolerance = 1e-7) {
  assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}, tolerance ${tolerance}`);
}

// Exercise the real Filament call boundary. A pan can change clipping even
// at constant zoom when a local room switches to a wide view.
function cameraProbe(width = 390) {
  const projections = [], poses = [];
  const camera = {
    setProjection(...args) { projections.push(args); },
    lookAt(...args) { poses.push(args); },
  };
  let projection;
  return { projections, poses, apply(frame, aspect = 1, groundY, lift = 0, topDown = false) {
    projection = configureRoomCamera(camera, aspect, frame, width, groundY, projection, cameraLift(topDown, lift));
    return poses.at(-1);
  } };
}
// Project a world point through Filament's actual pose and field of view,
// independently of the touch mapping. Include pans to non-origin rooms.
let rays = 0;
for (const [width, height] of [[288, 318], [390, 460], [768, 620]]) {
  const camera = cameraProbe(width);
  const rest = apartmentFrame(width, height);
  for (const { id } of PLAN_ROOMS) for (const overhead of [true, false]) {
    const fit = fitApartment(id, width, height, overhead);
    const stops = PLAN_ROOMS.map(({ id: room }) =>
      ({ id: room, ...roomOffset(id, room, width * rest.scale, overhead) }));
    const change = frame => switchApartmentView(id, frame, width, height, overhead, fit, stops);
    assert.deepEqual(change(fitApartment(id, width, height, !overhead)), fit);
    for (const stop of stops) {
      const old = roomOffset(id, stop.id, width * rest.scale, !overhead);
      const current = change({ x: old.x, y: old.y + rest.y, scale: rest.scale });
      close(current.x, stop.x);
      close(current.y, stop.y + rest.y);
      assert.equal(decorationFocus(id, current, width, height, overhead), stop.id);
      for (const frame of [current, fit, { x: (current.x + fit.x) / 2, y: (current.y + fit.y) / 2, scale: (current.scale + fit.scale) / 2 }]) {
        const offset = roomOffset(APARTMENT_ORIGIN, id, width * frame.scale);
        const ground = apartmentGroundY(width, height, frame.scale);
        const lens = { ...frame, x: frame.x + offset.x, y: offset.y + (overhead ? sideFrameY(frame.y, ground) : frame.y) };
        const [eye, aim] = camera.apply(lens, width / height, ground, 0, overhead);
        const sin = (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE;
        const cos = (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
        const [hx, hy, hz] = HIDDEN_HOUSEHOLD_POSITION;
        const hiddenDepth = (eye[0] - hx + eye[2] - hz) * Math.SQRT1_2 * cos + (eye[1] - hy) * sin;
        assert.ok(hiddenDepth - 3 > camera.projections.at(-1)[3], 'parked residents and held props clear the far plane');
        if (overhead) close(sin, Math.sin(74 * Math.PI / 180));
        const [cx, , cz] = apartmentOffset(stop.id);
        const [ox, , oz] = apartmentOffset(id);
        for (const delta of [-.8, 0, .8]) {
          const x = cx + delta, z = cz - .4 * delta;
          const along = (x - eye[0] + z - eye[2]) * Math.SQRT1_2;
          const dy = FLOOR_Y - eye[1], depth = -along * cos - dy * sin;
          const [fov, , near, far] = camera.projections.at(-1);
          assert.ok(depth > near && depth < far);
          const scale = height / (2 * depth * Math.tan(fov * Math.PI / 360));
          const px = width / 2 + (x - eye[0] - z + eye[2]) * Math.SQRT1_2 * scale;
          const py = height / 2 + (along * sin - dy * cos) * scale;
          const touch = unprojectApartmentFloor(px, py, frame, width, height, overhead);
          close(touch[0], x - ox);
          close(touch[2], z - oz);
          rays++;
        }
      }
    }
  }
}
console.log(`Verified ${rays} floor taps through both camera angles, seven rooms, three screen sizes and three zoom levels.`);
for (const fps of [15, 30, 60, 120]) {
  let pitch = 0;
  for (const target of [1, 0, 1]) {
    for (let i = 0; i < Math.ceil(.15 * fps); i++) {
      const prior = pitch;
      pitch = approachCameraPitch(prior, target, 1 / fps);
      assert.ok(Math.abs(pitch - prior) <= 1 / (.15 * fps) + 1e-8);
      assert.ok(Math.abs(target - pitch) <= Math.abs(target - prior));
    }
    close(pitch, target);
  }
}
close(approachCameraPitch(approachCameraPitch(.5, 1, .05), 0, .05), .5);
// Switch the fitted trail view and reverse before it has settled. The
// destination arrows cannot appear while the room is still moving.
for (const fps of [15, 30, 60, 120]) {
  const views = [false,true].map(top => trailLens('office', 370, 464, true, 370, 'office', top));
  const frames = views.map(({ x, y, zoom }) => ({ x, y, scale: zoom }));
  let pose = { ...frames[0], chaseLift: 0, inkProgress: 1, inkView: 'side' }, ink = { view: 'side', frames: 3 };
  for (const [index,goal] of [1,0,1].entries()) {
    const ticks = index === 0 ? Math.ceil(fps*.06) : Math.ceil(fps*.15)+3;
    for (let tick = 0; tick < ticks; tick++) {
      const view = goal ? 'above' : 'side';
      const move = stepInkCamera(pose, frames[goal], goal, view, 1/fps);
      const pitch = move?.pitch ?? goal;
      const next = move?.frame ?? frames[goal];
      for (const key of ['x','y','scale']) close(next[key], frames[0][key]*(1-pitch)+frames[1][key]*pitch);
      ink = advanceInkFrame(ink, view, !move);
      if (pitch !== goal) assert.equal(ink.frames, 0);
      pose = { ...next, chaseLift: pitch, inkView: view, inkProgress: move?.progress ?? 1 };
    }
    if (index > 0) assert.equal(ink.frames, 3);
  }
}
// Tilt up, back down, and reverse halfway, as fast taps do. The floor point in
// focus must hold its pixel on every frame, and neither end may add a jump.
const sidePitch = Math.asin(elevation);
let tilts = 0;
for (const [width, height] of [[288, 318], [390, 460], [716, 620]]) {
  const rest = apartmentFrame(width, height);
  for (const manual of [undefined, { x: 0, y: 60, scale: 1 }, { x: 25, y: -60, scale: 1.4 }]) for (const pan of [0, -140, 95]) {
    const base = { x: 33, y: rest.y + pan, scale: rest.scale };
    const frame = zoomApartmentFrame(base, manual);
    const ground = apartmentGroundY(width, height, frame.scale) + (manual?.y ?? 0);
    // Where the resting side view meets the floor plane of the camera target.
    const units = -ROOM_SPAN / (width * frame.scale), across = frame.x * units * Math.SQRT1_2;
    const along = (frame.y - ground) * units * Math.SQRT1_2 / Math.sin(sidePitch);
    const focus = [across + along, .9, along - across];
    const points = [focus, [focus[0] + 1.5, FLOOR_Y, focus[2] - 1], [focus[0] - 1.5, 1.8, focus[2] + 2]];
    const view = lift => {
      let eye, aim, fov;
      configureRoomCamera({ setProjection(angle) { fov = angle; }, lookAt(from, to) { eye = from; aim = to; } },
        width / height, frame, width, ground, undefined, lift);
      const sin = (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE, cos = (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
      return { sin, pixels: points.map(p => {
        const [dx, dy, dz] = p.map((v, i) => v - eye[i]);
        const near = (dx + dz) * Math.SQRT1_2, depth = -near * cos - dy * sin;
        const scale = height / (2 * depth * Math.tan(fov * Math.PI / 360));
        return [width / 2 + (dx - dz) * Math.SQRT1_2 * scale, height / 2 + (near * sin - dy * cos) * scale];
      }) };
    };
    const shift = (a, b) => Math.max(...a.pixels.map((p, i) => Math.hypot(p[0] - b.pixels[i][0], p[1] - b.pixels[i][1])));
    close(view(0).sin, Math.sin(sidePitch));
    close(view(1).sin, Math.sin(74 * Math.PI / 180));
    for (const [end, inside] of [[0, 1e-6], [1, 1 - 1e-6], [1, 1 + 1e-6]])
      assert.ok(shift(view(end), view(inside)) < .001, `${width} px jumps ${shift(view(end), view(inside))} at ${end}`);
    for (const fps of [30, 60, 120]) {
      let lift = 0, last = view(0);
      const smooth = Math.max(...Array.from({ length: 100 }, (_, i) => shift(view(i / 100), view((i + 1) / 100)))) * 100;
      for (const target of [1, 0, .5, 0, 1]) while (lift !== target) {
        const prior = lift;
        lift = approachCameraPitch(prior, target, 1 / fps);
        const next = view(lift);
        close(next.pixels[0][0], width / 2);
        close(next.pixels[0][1], height / 2 + ground);
        assert.ok(shift(last, next) <= smooth * Math.abs(lift - prior) * 1.05 + .001, `${width} px, uneven step into ${lift}`);
        last = next;
        tilts++;
      }
    }
  }
}
console.log(`Verified ${tilts} tilt frames without a jump at either end, on three screen sizes with vertical pans.`);
const pan = cameraProbe();
for (const x of [0, 1, 2, 0]) pan.apply({ x, y: 0, scale: 1 });
assert.deepEqual(pan.projections.map(p => p[3] - ROOM_CAMERA_DISTANCE), [8, 16, 8]);
assert.equal(pan.poses.length, 4);
assert.notDeepEqual(pan.poses[1], pan.poses[2]);
const zoomed = { x: 4, y: -7, scale: 2 };
pan.apply(zoomed);
pan.apply(zoomed, .8);
pan.apply(zoomed, .8, 0);
pan.apply(zoomed, .8, 10);
assert.equal(pan.projections.length, 6, 'zoom, aspect and clipping each invalidate the projection');
assert.notDeepEqual(pan.poses.at(-1), pan.poses.at(-2), 'ground height still changes the view');
const replacement = cameraProbe();
replacement.apply(zoomed, .8, 10);
assert.deepEqual(replacement.projections, pan.projections.slice(-1), 'a new camera receives its own projection');

// Sample identical times at every refresh rate. Repeated passes through the
// same point must track the current stride even when the route ends there.
function loop(start, t) {
  const phase = t % 6;
  const angle = Math.PI / 2 * Math.min(phase, 4);
  const reverse = Math.max(0, 1 - Math.abs(phase - 5));
  return [start[0] + Math.sin(angle) * 1.4 + reverse * 2.8,
    FLOOR_Y + Math.sin(angle) ** 2, start[2] + (1 - Math.cos(angle)) * .7];
}

let frames = 0, maxDifference = 0;
for (const [width, height] of [[288, 318], [390, 460], [768, 620]]) {
  for (const { id } of PLAN_ROOMS) {
    const start = apartmentOffset(id);
    for (const overview of [true, false]) {
      const { x, y, zoom } = trailLens(id, width, height, overview, width);
      const shift = roomOffset(APARTMENT_ORIGIN, id, width * zoom);
      const lens = { x: x + shift.x, y: y + shift.y, scale: zoom };
      const samples = [];
      for (const fps of [30, 60, 120]) {
        const camera = cameraProbe(width);
        let state = trailCameraAt(undefined, 6, lens, start, width, height, 0, false);
        close(trailCameraLift(state), 0);
        close(state.frame.scale, lens.scale);
        close(state.frame.x, lens.x);
        close(state.frame.y, lens.y);
        for (let i = 1; i <= 6 * fps; i++) {
          const t = i / fps, cat = loop(start, t), previous = state;
          state = trailCameraAt(previous, 6, lens, cat, width, height, 1 / fps, false);
          frames++;
          const frame = state.frame;
          assert.ok(actorInView(cat, 1, { ...frame, width, height }));
          // Check the drawn perspective, independently of the wider culling
          // bounds. A tilted camera must still frame the cat during push-in.
          const lift = trailCameraLift(state);
          assert.ok(lift >= trailCameraLift(previous) && lift <= 1);
          const [eye, aim] = camera.apply(frame, width / height, apartmentGroundY(width, height, frame.scale), lift);
          const [dx, dy, dz] = cat.map((v, k) => v - eye[k]);
          const sin = (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE;
          const cos = (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
          const along = (dx + dz) * Math.SQRT1_2;
          const depth = -along * cos - dy * sin;
          const [fov, aspect, near, far] = camera.projections.at(-1);
          const half = depth * Math.tan(fov * Math.PI / 360);
          assert.ok(depth > near && depth < far);
          assert.ok(Math.abs(dx - dz) * Math.SQRT1_2 < half * aspect);
          assert.ok(Math.abs(dy * cos - along * sin) < half);
          assert.ok(frame.scale >= previous.frame.scale && frame.scale <= TRAIL_ZOOM);
          if (overview && t <= .5) {
            const change = Math.log(frame.scale / previous.frame.scale);
            const total = Math.log(TRAIL_ZOOM / lens.scale);
            assert.ok(change <= 1.5 * total / (.45 * fps) + 1e-8, 'abrupt overview zoom');
          }
          if (i === 1) assert.ok(frame.scale > lens.scale, 'tracking starts on the first stride');
          if (t >= .5) {
            assert.equal(lift, 1);
            assert.equal(frame.scale, TRAIL_ZOOM);
            assert.ok(Math.hypot(cat[0] - state.x, cat[2] - state.z) < .28, 'bounded lag through U-turns');
            const step = Math.hypot(frame.x - previous.frame.x, frame.y - previous.frame.y);
            assert.ok(step * fps < width * .42, 'continuous movement through corners');
          }
          if (i % (fps / 30)) continue;
          if (fps === 30) samples.push(frame);
          else {
            const reference = samples[i * 30 / fps - 1];
            close(frame.scale, reference.scale);
            maxDifference = Math.max(maxDifference, Math.hypot(frame.x - reference.x, frame.y - reference.y));
          }
        }
        const held = trailCameraAt(state, 'finished', lens, start, width, height, 1 / fps, false);
        assert.deepEqual(held.frame, state.frame);
        assert.equal(trailCameraAt(held, 'finished', lens, [8, 0, 9], width, height, 1, false), held);
        assert.equal(trailCameraAt(held, 'drawing', lens, start, width, height, 1 / fps, false), undefined);
        const replay = trailCameraAt(held, 6, lens, start, width, height, 0, false);
        close(replay.frame.scale, lens.scale);
      }
    }
  }
}
assert.ok(maxDifference < .1, 'subpixel agreement across 30/60/120 fps');

// The camera reads only the current point, including while crossing the
// apartment origin. Hold height steady through jumps and resize on arrival.
const fit = fitApartment(APARTMENT_ORIGIN, 390, 460);
const step = (state, cat, dt, reduced = false, phase = 100) =>
  trailCameraAt(state, phase, fit, cat, 390, 460, dt, reduced);

// Cross-sections of the six-room run in scene metres. Test the actual eye
// ray from the spine against the near face, including the fixed shell below
// the moving cutaways. Repeat on the other axis and in both directions.
const sightlines = [
  // name, x, z, gap to face, depth, bottom, top
  ['sofa arm', 6.18, 3.306, .194, .26, .16, .943],
  ['office half-wall', -2.82, 7.67, .205, .23, .06, 1.216],
  ['island worktop', -.53, 6.35, .185, 1.07, .907, .973],
  ['refrigerator', .33, 3.49, .754, .91, .14, 2.365],
  ['extractor hood', -2.78, 2.97, 1.6, .65, 1.59, 1.86],
];
for (const [label, x, z, gap, depth, bottom, top] of sightlines) {
  for (const axis of [0, 2]) for (const direction of [-1, 1]) {
    const camera = cameraProbe();
    let state, obscured = 0;
    for (let i = 0; i <= 60; i++) {
      const cat = [x, FLOOR_Y, z];
      cat[2 - axis] += direction * (i / 60 - .5) * 2;
      state = step(state, cat, 1 / 60, i === 0);
      const ground = apartmentGroundY(390, 460, state.frame.scale);
      const [eye, aim] = camera.apply(state.frame, 390 / 460, ground, trailCameraLift(state));
      const [ordinary, normalAim] = camera.apply(state.frame, 390 / 460, ground);
      // The aim follows the pitch, so that the floor in focus keeps its pixel.
      const units = 390 * state.frame.scale / ROOM_SPAN;
      const down = p => (p[0] + p[2]) * Math.SQRT1_2 * (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE
        - p[1] * (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
      const rise = (.9 - normalAim[1]) / Math.cos(sidePitch), run = -rise * elevation * Math.SQRT1_2;
      const focus = [normalAim[0] + run, .9, normalAim[2] + run];
      close(-rise * units, ground);
      close(down(focus.map((v, k) => v - aim[k])) * units, ground, .1);
      close(Math.hypot(...eye.map((v, k) => v - aim[k])), ROOM_CAMERA_DISTANCE);
      close(eye[0] - aim[0], eye[2] - aim[2]);
      const height = (p, distance = gap) => .27 + distance * (p[1] - .27) / (p[axis] - cat[axis]);
      if (height(ordinary, gap + depth) >= bottom && height(ordinary) <= top) obscured++;
      assert.ok(height(eye) > top, label + ' blocks the cat');
      if (label === 'office half-wall') {
        const [raised] = camera.apply(state.frame, 390 / 460, ground, trailCameraLift(state), true);
        for (const p of [eye, raised]) {
          for (const [part, y, clearance] of [['paw', FLOOR_Y, .155], ['shoulder', .23, .137]]) {
            const rise = clearance * (p[1] - y) / (p[axis] - cat[axis] - (gap - clearance));
            assert.ok(y + rise > top, `${part} hidden by ${label} at ${clearance} m`);
          }
        }
      }
    }
    assert.ok(obscured > 30, label + ' must reproduce a prolonged obstruction');
    assert.equal(camera.projections.length, 1, 'pitch changes reuse the projection');
  }
}
console.log('Verified overhead spine visibility past the sofa, office partition, island, fridge and hood.');

// In side playback the office door stays open, but the fixed base hides
// the cat immediately after it turns down the far side of the partition.
for (const hz of [30, 60, 120]) {
  const door = [-2.5, FLOOR_Y, 9.78];
  assert.equal(sideViewClearance(APARTMENT_LOW_WALLS, door, 0, 1 / hz), 0);
  for (const direction of [-1, 1]) {
    let lift = 0, state;
    const camera = cameraProbe();
    for (let i = 0; i <= hz; i++) {
      const cat = [-2.82, FLOOR_Y, 7.67 + direction * (i / hz - .5) * 2];
      lift = sideViewClearance(APARTMENT_LOW_WALLS, cat, lift, 1 / hz);
      state = step(state, cat, 1 / hz, i === 0);
      const [eye] = camera.apply(state.frame, 390 / 460, apartmentGroundY(390, 460, state.frame.scale), lift);
      if (i > hz * .35) assert.ok(.23 + .205 * (eye[1] - .23) / (eye[0] - cat[0]) > 1.216,
        'side camera must clear the office wall at ' + hz + ' Hz');
    }
    for (let i = 0; i < hz; i++) lift = sideViewClearance(APARTMENT_LOW_WALLS, door, lift, 1 / hz);
    assert.equal(lift, 0);
  }
}
console.log('Verified side camera clearance along both directions of the office wall and release in the doorway.');

// On the way out of the study the cat has already cleared the jamb.
// The same positions in reverse need the advance lift for its nose.
for (const hz of [24, 30, 60, 120]) {
  for (const outward of [true, false]) {
    let state, lift = 0, peak = 0;
    for (let frame = 0; frame <= hz / 2; frame++) {
      const t = outward ? 2 * frame / hz : 1 - 2 * frame / hz;
      const cat = [-3.1 + .82 * t, FLOOR_Y, 9.32 + .22 * t];
      state = step(state, cat, 1 / hz, frame === 0);
      lift = sideViewClearance(APARTMENT_LOW_WALLS, cat, lift, 1 / hz, state);
      peak = Math.max(peak, lift);
    }
    assert.ok(outward ? peak === 0 : peak > .4, 'wrong approach direction at study door ' + hz + ' Hz');
  }
}
console.log('Verified no false camera lift when exiting the study and advance lift on re-entry.');

// Follow a cat behind the arm of the blue sofa, then emerge into open
// floor. Check the real pitch and eye ray at different update rates.
{
  const arm = { min: [6.05, .16, 3.50], max: [7.01, .943, 3.76] };
  const sofa = { modelId: 'sofaBlueClassic', min: [6.01, .06, 3.5], max: [7.01, 1.35, 5.68], collisionBoxes: [arm] };
  const plant = { modelId: 'plantTallGreen', leaves: [[10, 1, 3]], min: [9.56, .08, 2.46], max: [10.64, 1.47, 3.57] };
  const obstacles = sideViewObstacles([sofa, plant]);
  const cat = [6.18, FLOOR_Y, 3.306];
  assert.equal(sideViewClearance(obstacles, [6.6, .69, 4.7], 0, .05), 0);
  assert.equal(sideViewClearance(obstacles, [6.18, 1.4, 3.306], 0, .05), 0);
  assert.equal(sideViewClearance(obstacles, [10, FLOOR_Y, 3.9], 0, .05), 0);
  assert.ok(sideViewClearance(obstacles, [10, FLOOR_Y, 2.1], 0, .05) > 0);
  for (const hz of [30, 60, 120]) {
    let lift = 0, eye;
    for (let i = 0; i < hz; i++) {
      const next = sideViewClearance(obstacles, cat, lift, 1 / hz);
      assert.ok(next >= lift && next - lift <= 3 / hz + 1e-8);
      lift = next;
    }
    const { frame } = step(undefined, cat, 0, true);
    configureRoomCamera({ setProjection() {}, lookAt(p) { eye = p; } }, 390 / 460, frame, 390,
      apartmentGroundY(390, 460, frame.scale), undefined, lift);
    assert.ok(.27 + (arm.min[2] - cat[2]) * (eye[1] - .27) / (eye[2] - cat[2]) > arm.max[1]);
    for (let i = 0; i < hz; i++) lift = sideViewClearance(obstacles, [3, FLOOR_Y, 3], lift, 1 / hz);
    assert.equal(lift, 0, 'Return to the requested side angle in the open');
  }
  console.log('Verified side camera clearance behind a sofa, plant coverage and return to the original angle.');
}

const start = apartmentOffset('office'), end = apartmentOffset('bathroom');
let brief;
for (let i = 0; i < 5; i++) brief = step(brief, start, 1 / 30, false, .18);
assert.equal(brief.frame.scale, TRAIL_ZOOM, 'short strokes finish the zoom before the result');
assert.deepEqual(step(brief, start, 1 / 30, false, 'finished').frame, brief.frame);
const parked = step(undefined, start, 0, true);
const jump = step(parked, [start[0], 1.8, start[2]], 1 / 30);
assert.deepEqual(jump.frame, parked.frame);
assert.deepEqual(step(jump, end, 0, true).frame, step(undefined, end, 0, true).frame);
const latest = step(jump, end, 0, true, 'finished');
const stop = roomOffset(APARTMENT_ORIGIN, 'bathroom', 390 * TRAIL_ZOOM);
close(latest.frame.x, stop.x);
close(latest.frame.y, stop.y + apartmentGroundY(390, 460, TRAIL_ZOOM));
const resized = trailCameraAt(latest, 'finished', fit, start, 768, 620, 0, true);
close(resized.frame.x, stop.x * 768 / 390);
close(resized.frame.y, stop.y * 768 / 390 + apartmentGroundY(768, 620, TRAIL_ZOOM));
assert.deepEqual(step(parked, end, 5), step(parked, end, 1 / 15), 'resume caps stale frame time');

// Close can interrupt the opening zoom or follow a finished cross-room run.
// The room camera includes any detail zoom left in place before drawing.
const normal = roomOffset(APARTMENT_ORIGIN, 'bathroom', 390 * APARTMENT_ZOOM);
const room = { ...normal, y: normal.y + apartmentFrame(390, 460).y, scale: APARTMENT_ZOOM };
const detail = zoomApartmentFrame(room, { x: 23, y: -11, scale: 1.4 });
const exit = (state, lens, dt, reduced = false) =>
  trailCameraAt(state, undefined, lens, start, 390, 460, dt, reduced);
const running = step(undefined, end, 1 / 30);
assert.deepEqual(step(running, start, 0, false, 'finished').frame, running.frame, 'stop holds the partial zoom');
const delayed = exit(running, fit, .2);
assert.deepEqual(delayed.frame, running.frame, 'hold a stale first lens even after a dropped frame');
close(trailCameraLift(delayed), trailCameraLift(running));
assert.ok(exit(delayed, room, 1 / 60)?.exit.ease > 0, 'start easing when the room arrives');
for (const initial of [running, latest]) {
  for (const target of [room, detail]) {
    assert.equal(exit(initial, target, 0, true), undefined);
    for (const fps of [30, 60, 120]) {
      const dt = 1 / fps;
      const waiting = exit(initial, fit, dt);
      assert.deepEqual(waiting.frame, initial.frame, 'ignore stale drawing lens during handoff');
      let state = waiting;
      for (let i = 1; i <= Math.ceil(.15 * fps); i++) {
        state = exit(state, target, dt);
        const t = Math.min(1, i / (.15 * fps)), ease = t * t * (3 - 2 * t);
        close(trailCameraLift(state), trailCameraLift(initial) * (1 - ease));
        for (const axis of ['x', 'y', 'scale'])
          close((state?.frame ?? target)[axis], initial.frame[axis] * (1 - ease) + target[axis] * ease);
      }
      assert.equal(state, undefined, 'release to live lens at 150 ms');
      assert.equal(exit(state, target, dt), undefined, 'ordinary room frames stay untracked');
    }
    const active = exit(initial, target, 1 / 60);
    assert.equal(exit(active, target, 0, true), undefined, 'Reduce Motion cancels an exit');
    assert.equal(exit(active, { ...target, x: target.x + 1 }, 1 / 60), undefined, 'pan');
    assert.equal(exit(active, { ...target, scale: target.scale * 1.01 }, 1 / 60), undefined, 'pinch');
    assert.equal(step(active, start, 0, false, 'drawing'), undefined, 'new drawing takes over');
    assert.deepEqual(step(active, start, 0), step(undefined, start, 0), 'new run resets tracking');
  }
}

for (const fps of [30, 60, 120]) {
  const count = 100 * fps;
  const camera = cameraProbe();
  let state, zoomChanges = 0;
  const begin = performance.now();
  for (let i = 0; i < count; i++) {
    const t = (1 - Math.cos(Math.PI * i / (6 * fps))) / 2;
    const cat = [start[0] * (1 - t) + end[0] * t, FLOOR_Y, start[2] * (1 - t) + end[2] * t];
    const priorScale = state?.frame.scale;
    state = step(state, cat, 1 / fps);
    if (state.frame.scale !== priorScale) zoomChanges++;
    camera.apply(state.frame, 390 / 460, apartmentGroundY(390, 460, state.frame.scale), trailCameraLift(state));
    const point = projectWorld(cat, 390 * state.frame.scale);
    if (i >= fps / 2) {
      assert.ok(Math.abs(point.x + state.frame.x) < 390 * .08);
      assert.ok(Math.abs(point.y + state.frame.y) < 460 * .1);
    }
  }
  const elapsed = performance.now() - begin;
  assert.equal(camera.projections.length, zoomChanges);
  assert.equal(camera.poses.length, count);
  console.log(`${fps} fps, ${zoomChanges} projections for ${count} poses, ${(elapsed * 1000 / count).toFixed(2)} µs/sample including camera and checks in Node.`);
}
console.log(`Verified ${frames} loop and reversal frames across all rooms. Maximum refresh-rate difference ${maxDifference.toFixed(3)} px.`);
