import gaits from '@/constants/household-gaits.json';
import type { FridgeStep, Trip } from '@/utils/household';
import type { Person } from '@/utils/household-day';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';

export function smooth(value: number) {
  'worklet';
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}

export function angleDelta(angle: number) {
  'worklet';
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function direction(a: Vec3, b: Vec3) {
  'worklet';
  return Math.atan2(b[0] - a[0], b[2] - a[2]);
}

type Section = { first: number; end: number; length: number };

// Keep helpers above their callers. Filament captures each worklet's
// dependencies when the module loads, before later declarations run.
function along(path: Vec3[], walk: Section, d: number) {
  'worklet';
  if (d <= 0) return { p: path[walk.first], next: walk.first + 1 };
  for (let i = walk.first + 1; i <= walk.end; i++) {
    const a = path[i - 1],
      b = path[i];
    const x = b[0] - a[0],
      z = b[2] - a[2],
      len = Math.hypot(x, z);
    if (d < len) {
      const p: Vec3 = [a[0] + (x * d) / len, FLOOR_Y, a[2] + (z * d) / len];
      return { p, next: i };
    }
    d -= len;
  }
  return { p: path[walk.end], next: walk.end + 1 };
}

function approachHeading(trip: Trip, walk: Section, d: number) {
  'worklet';
  const { path } = trip;
  const tangent = direction(along(path, walk, d - 0.24).p, along(path, walk, d + 0.24).p);
  const left = walk.length - d;
  if (walk.end !== path.length - 1 || left >= 0.6) return tangent;
  const final = direction(along(path, walk, walk.length - 0.24).p, path[walk.end]);
  // Avoid walking backwards when the target is behind the character.
  // Leave the rest of the angle for a supported two-step turn.
  const limit = Math.min(0.54, 1.25 * walk.length);
  const turn = Math.max(-limit, Math.min(limit, angleDelta(trip.facing - final)));
  return tangent + turn * smooth(1 - left / Math.min(0.6, walk.length));
}

// Each continuous walk has a whole number of steps. Shorten the stride
// slightly to land with both feet together at a stop or a tight corner.
export function planWalk(trip: Trip, first: number, heading?: number) {
  'worklet';
  const { path } = trip;
  let end = first,
    length = 0;
  while (end < path.length - 1) {
    const a = path[end],
      b = path[++end],
      c = path[end + 1];
    length += Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (c && Math.abs(angleDelta(direction(b, c) - direction(a, b))) > 0.84) break;
  }
  const steps = Math.max(1, Math.ceil((2 * length) / gaits.walk.stride));
  const walk = { first, end, length, steps, distance: 0 };
  const marks: { p: Vec3; yaw: number; d: number }[] = [];
  const stride = length / steps;
  // Plan the stance orientations once. A tight bend and a final approach
  // can coincide. Limit their combined rotation over each planted step.
  for (let i = 0; i <= steps; i++) {
    const at = i * stride;
    const target = approachHeading(trip, walk, at);
    // A small change of course belongs to the opening step. Do not
    // march in place for half a second just to correct a few degrees.
    const blend = Math.min(0.5, 1.35 * length);
    const entry = Math.max(-blend, Math.min(blend, angleDelta((heading ?? target) - target)));
    const prev = i ? marks[i - 1].yaw : target + entry;
    const limit = 2.55 * stride;
    const yaw = i ? prev + Math.max(-limit, Math.min(limit, angleDelta(target - prev))) : prev;
    marks.push({ p: along(path, walk, at).p, yaw, d: at });
  }
  return { ...walk, marks, settle: 0 };
}
export type Walk = ReturnType<typeof planWalk>;

// A footprint is in the actor's local glTF frame, in unscaled rig units.
// Yaw belongs to the footprint, so the shoe stays facing the same point
// in the room while the pelvis turns above it.
type Footprint = { x: number; z: number; lift: number; yaw: number; roll: number; airborne?: number };
export type Feet = Footprint[];
function width(id: Person) {
  'worklet';
  return id === 'mia' ? 24 : 29;
}

function stepIndex(walk: Walk) {
  'worklet';
  let i = 0;
  while (i + 1 < walk.steps && walk.marks[i + 1].d <= walk.distance) i++;
  return i;
}

// Replan from a future contact. Keep the current stance, swing target
// and original path up to that contact, including the phase of the feet.
export function redirectWalk(trip: Trip, walk: Walk, route: (from: Vec3) => Vec3[] | undefined) {
  const i = stepIndex(walk);
  const through = i + (walk.distance > (walk.marks[i].d + walk.marks[i + 1].d) / 2 ? 2 : 1);
  if (through > walk.steps || walk.settle) return;
  const anchor = walk.marks[through];
  const tail = route(anchor.p);
  if (!tail || tail.length < 2) return;
  const { next } = along(trip.path, walk, anchor.d);
  const path = trip.path.slice(0, next);
  path.push(...tail);
  const rest = planWalk({ ...trip, path }, next, anchor.yaw);
  if (rest.length < 0.02) return;
  // Worklets Core exposes the playback array as a host object without
  // Array.prototype.slice. Copy only the contacts we are keeping.
  const marks = Array.from({ length: through + 1 }, (_, i) => walk.marks[i]);
  if (Math.abs(angleDelta(direction(tail[0], tail[1]) - anchor.yaw)) > 1.15) {
    // When the new goal is behind us, finish the loaded step and brake
    // at its landing before turning. Never replace a moving stance.
    return { path, walk: { ...walk, marks, length: anchor.d, steps: through, end: next } };
  }
  for (const mark of rest.marks.slice(1)) {
    const prev = marks[marks.length - 1];
    const limit = 2.55 * (anchor.d + mark.d - prev.d);
    const yaw = prev.yaw + Math.max(-limit, Math.min(limit, angleDelta(mark.yaw - prev.yaw)));
    marks.push({ ...mark, d: anchor.d + mark.d, yaw });
  }
  return {
    path,
    walk: { ...walk, marks, length: anchor.d + rest.length, steps: marks.length - 1, end: rest.end },
  };
}

export function walkPose(trip: Trip, id: Person, walk: Walk) {
  'worklet';
  const d = walk.distance;
  const { p, next } = along(trip.path, walk, d);
  const i = stepIndex(walk);
  const stride = walk.marks[i + 1].d - walk.marks[i].d;
  const cycle = Math.min(walk.steps, i + (d - walk.marks[i].d) / Math.max(1e-8, stride));
  const heading = walk.marks[i].yaw + (walk.marks[i + 1].yaw - walk.marks[i].yaw) * (cycle - i);
  const beat = Math.round(cycle);
  const span = 1 - gaits.walk.stance;
  const from = Math.max(0, beat - span),
    to = Math.min(walk.steps, beat + span);
  const u = Math.min(1, Math.max(0, (cycle - from) / (to - from)));
  const footprint = (step: number, side: number) => {
    'worklet';
    const mark = walk.marks[step];
    const a = mark.p;
    const yaw = mark.yaw - heading;
    const dx = (a[0] - p[0]) / gaits.unit,
      dz = (a[2] - p[2]) / gaits.unit;
    return {
      x: dx * Math.cos(heading) - dz * Math.sin(heading) + side * width(id) * Math.cos(yaw),
      z: dx * Math.sin(heading) + dz * Math.cos(heading) - side * width(id) * Math.sin(yaw),
      yaw,
    };
  };
  const feet: Feet = [];
  for (const side of [-1, 1]) {
    if (side === (beat % 2 ? 1 : -1)) {
      const toe = beat === walk.steps ? 0 : 0.33 * smooth((cycle - beat - 0.3) / 0.3);
      const heel = beat === 0 ? 0 : 0.18 * smooth((beat - cycle - 0.4) / 0.2);
      feet.push({ ...footprint(beat, side), lift: 0, roll: toe - heel });
      continue;
    }
    const a = footprint(Math.max(0, beat - 1), side);
    const b = footprint(Math.min(walk.steps, beat + 1), side);
    const w = smooth((u - 0.035) / 0.93);
    // Rotate around the loaded edge before release and after landing.
    const toe = beat === 0 ? 0 : 0.33 * smooth((cycle - beat + span + 0.3) / 0.3);
    const heel = beat === walk.steps ? 0 : 0.18 * smooth((beat + span + 0.2 - cycle) / 0.2);
    const arc = Math.sin(Math.PI * u);
    feet.push({
      x: a.x + (b.x - a.x) * w,
      z: a.z + (b.z - a.z) * w,
      lift: (13 * arc + 3) * arc * Math.min(1, stride / 0.33) * (beat && beat < walk.steps ? 1 : 0.74),
      yaw: a.yaw + angleDelta(b.yaw - a.yaw) * w,
      roll: toe - (toe + heel) * smooth((u - 0.15) / 0.7),
    });
  }
  // Yielding mid-stride must not leave a shoe suspended until replanning.
  // Finish the free foot first and reverse the transfer if the path clears.
  if (walk.settle > 0) {
    for (let j = 0; j < 2; j++) {
      const foot = feet[j];
      const w = smooth(walk.settle * 2 - (j === beat % 2 ? 1 : 0));
      foot.x += ((j ? 1 : -1) * width(id) - foot.x) * w;
      foot.z *= 1 - w;
      foot.lift = foot.lift * (1 - w) + 10 * Math.sin(Math.PI * w);
      foot.roll *= 1 - w;
      foot.yaw *= 1 - w;
    }
  }
  return { position: p, heading, next, feet, phase: (0.8 + cycle / 2) % 1 };
}

export type Turn = { start: number; angle: number; t: number };
export function turnFeet(id: Person, turn: Turn) {
  'worklet';
  const feet: Feet = [];
  for (const side of [-1, 1]) {
    const u = Math.min(1, Math.max(0, 2 * turn.t - (side * turn.angle > 0 ? 0 : 1)));
    const yaw = turn.angle * (smooth(u) - smooth(turn.t));
    const arc = Math.sin(Math.PI * u) ** 2 * Math.min(1, Math.abs(turn.angle) / 1.1);
    const x = side * (width(id) + 7 * arc);
    feet.push({ x: x * Math.cos(yaw), z: -x * Math.sin(yaw), yaw, lift: 14 * arc, roll: 0 });
  }
  return feet;
}

// The same clock drives the hinge, both steps and the two-second transfer.
// Reverse the footfalls on the way out, before the hinge starts moving.
export function fridgeTiming(move: FridgeStep, take: boolean, elapsed: number) {
  'worklet';
  const pull = take && move.pull;
  const reach = pull ? 0.54 : 0;
  const closing = 0.65;
  const opening = pull ? 0.96 : closing;
  const pairs = Math.hypot(move.side, move.forward) > 0.62 ? 2 : 1;
  const stride = pairs === 1 ? 0.9 : 1.48;
  const lead = reach + opening + stride;
  const duration = lead + 2 + stride + closing;
  const step = Math.min(elapsed - reach - opening, duration - elapsed - closing);
  const open = smooth(Math.min((elapsed - reach) / opening, (duration - elapsed) / closing));
  return {
    duration,
    pairs,
    open,
    hand: pull && elapsed < lead ? smooth(elapsed / reach) * (1 - smooth((elapsed - reach - 0.23) / 0.53)) : 0,
    step: Math.max(0, Math.min(1, step / stride)),
    pickup: Math.max(0, Math.min(2, elapsed - lead)),
  };
}

export function fridgeFeet(id: Person, move: FridgeStep, timing: ReturnType<typeof fridgeTiming>) {
  'worklet';
  const feet: Feet = [];
  const { step, pairs } = timing;
  const pair = Math.floor(step * pairs);
  for (const side of [-1, 1]) {
    const first = side * move.side > 0;
    const foot = smooth(2 * (step * pairs - pair) - (first ? 0 : 1));
    const planted = (pair + foot) / pairs;
    const offset = (planted - smooth(step)) / gaits.unit;
    const arc = Math.sin(Math.PI * foot);
    feet.push({
      x: side * width(id) + offset * move.side,
      z: offset * move.forward - (planted * move.lean) / gaits.unit,
      lift: 14 * arc,
      airborne: arc,
      roll: 0,
      yaw: 0,
    });
  }
  return feet;
}

export function seatedDrop(id: Person, height: number) {
  'worklet';
  const standing = (id === 'alex' ? 275 : 245) * gaits.unit;
  return standing + FLOOR_Y - height - gaits.seat.hip;
}

// A hand-assisted mount. The toes keep their world contacts through
// loading, then the palms carry the hips across the lip. On the way down
// the feet reach first and the knees absorb the landing before stepping out.
function highSeatPose(id: Person, t: number, height: number, sit: NonNullable<Trip['sit']>, rise: number) {
  'worklet';
  const leaving = t > 0.5;
  const u = Math.min(t, 1 - t) * 8;
  const back = smooth(u / 0.76);
  const load = smooth((u - 0.56) / 0.37);
  const push = smooth((u - 0.93) / 0.22);
  const lift = smooth((u - 1.15) / (leaving ? 0.36 : 0.41));
  const down = smooth((u - 1.13) / 0.52);
  const travel = sit.step * back + (sit.travel - sit.step) * down;
  const rim = leaving && sit.climb?.transfers ? sit.climb.brace : undefined;
  // For a bed the hands already rest on the rim. Keep them there
  // until the toes make contact, then release before stepping away.
  const brace = rim ? smooth((u - 0.43) / 0.54) : smooth((u - 0.32) / 0.46) * (1 - smooth((u - 1.63) / 0.46));
  const support = rim ? smooth((u - 0.59) / 0.38) : down;
  const resting = seatedDrop(id, rim?.[1] ?? height);
  const compression = (leaving ? 0.064 : 0.051) + 0.16 * rise;
  const arc = Math.sin(Math.PI * lift);
  let drop =
    0.016 * Math.sin(Math.PI * back) +
    compression * (load - push) -
    Math.min(0.026, rise - 0.043) * (push - lift) +
    resting * lift -
    (0.015 + rise * 0.29) * arc;
  if (rim) {
    // When the toes reach for a rug, let the knees fold instead of
    // lifting the shoulders out of reach of the mattress.
    const forward = sit.travel - travel;
    const bend = 0.082 * smooth((forward - 0.08) / 0.31);
    const limit = resting + bend;
    drop += Math.max(0, limit - drop) * support;
  }
  const feet: Feet = [];
  for (const side of [-1, 1]) {
    const step = smooth((u - (side > 0 ? 0 : 0.38)) / 0.38);
    const lead = (side === 1) !== leaving ? 0 : 0.042;
    const free = smooth((u - 1.13 - lead) / 0.46);
    const swing = smooth((u - 1.18 - lead) / 0.49);
    const pendulum = Math.sin((u - 1.58 - lead) * 11) * Math.exp(-4.6 * Math.max(0, u - 1.58));
    const forward = (id === 'alex' ? 0.382 : 0.341) + 0.047 * pendulum;
    const depth = travel - sit.step * step + (forward - (sit.travel - sit.step)) * swing;
    // Once airborne, measure the shoes from the pelvis, independent of
    // floor height. A hanging shin leaves the upper leg nearly level.
    const tuck = (id === 'alex' ? 0.389 : 0.344) * free;
    feet.push({
      x: side * width(id),
      z: depth / gaits.unit,
      lift: (drop * (1 - free) + tuck) / gaits.unit + 13 * Math.sin(Math.PI * step),
      roll: 0.36 * (push - free) + (0.16 + 0.045 * pendulum) * free,
      yaw: 0,
      airborne: free,
    });
  }
  return { feet, drop, travel, down: support, brace };
}

export function seatPose(id: Person, t: number, height: number, sit?: Trip['sit']) {
  'worklet';
  if (sit?.climb) return highSeatPose(id, t, height, sit, sit.climb.rise);
  const u = Math.min(t, 1 - t) * 8;
  const back = smooth(u / 0.86);
  const down = smooth((u - 0.86) / 0.84);
  const seat = gaits.seat;
  const stride = sit?.step ?? seat.step;
  const travel = stride * back + ((sit?.travel ?? seat[id]) - stride) * down;
  const drop = seatedDrop(id, height) * down + 0.024 * Math.sin(Math.PI * down) + 0.018 * Math.sin(Math.PI * back);
  const feet: Feet = [];
  for (const side of [-1, 1]) {
    const step = smooth((u - (side > 0 ? 0 : 0.43)) / 0.43);
    feet.push({
      x: side * width(id),
      z: (travel - stride * step) / gaits.unit,
      lift: drop / gaits.unit + 13 * Math.sin(Math.PI * step),
      roll: (sit?.roll ?? 0) * down,
      yaw: 0,
    });
  }
  return { feet, drop, travel, down, brace: 0 };
}
