import gaits from '@/constants/household-gaits.json';
import type { FridgeStep, Trip } from '@/utils/household';
import { firstStepRelease, firstStepShift, steppingSway } from '@/utils/household-balance';
import type { Person } from '@/utils/household-day';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';

export function smooth(value: number) {
  'worklet';
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}

export function baseWalkSpeed(id: Person) {
  'worklet';
  return id === 'mia' ? 0.79 : 0.82;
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
  const tangent = direction(along(path, walk, d - 0.32).p, along(path, walk, d + 0.38).p);
  const left = walk.length - d;
  if (left >= 0.84) return tangent;
  const final = direction(along(path, walk, walk.length - 0.32).p, path[walk.end]);
  const after = path[walk.end + 1];
  const facing = after ? direction(path[walk.end], after) : trip.facing;
  // Avoid walking backwards when the target is behind the character.
  // Leave the rest of the angle for a supported two-step turn.
  const limit = Math.min(after ? 0.42 : 0.68, 1.25 * walk.length);
  const turn = Math.max(-limit, Math.min(limit, angleDelta(facing - final)));
  return tangent + turn * smooth(1 - left / Math.min(0.84, walk.length));
}

function width(id: Person) {
  'worklet';
  return id === 'mia' ? 24 : 29;
}

// Check the opening and closing swings using the narrower stance of
// the two rigs. Project onto the side axis of each shoe: in a forward
// step the leading toe can already be past the supporting foot.
function clearTransfer(travel: number, stride: number, pairs: number, yaw: number, lead: number) {
  'worklet';
  const edge = lead * yaw > 0 ? 13.9 : 47.55;
  const delta = yaw / pairs;
  for (let j = 0; j < pairs; j++) {
    const from = travel - delta * j;
    const to = from - delta;
    for (let i = 4; i > 0; i--) {
      const arc = (delta * i) / 4;
      const gap = width('mia') * (1 + Math.cos(arc)) - edge * Math.abs(Math.sin(arc));
      const open = Math.max(lead * Math.sin(from), lead * Math.sin(from - arc));
      const close = Math.max(lead * Math.sin(to), lead * Math.sin(to + arc));
      if (gap + (Math.min(open, close) * stride * i) / (4 * gaits.unit) < 33) return false;
    }
  }
  return true;
}

// Within reach of the next work surface, open the stance towards it
// and bring the other foot along. The pelvis can stay facing the task
// even when the movement is sideways or backwards.
function closeApproach(trip: Trip, first: number, heading: number, length: number) {
  'worklet';
  const after = trip.path[first + 2];
  if (!length || length > (after ? 0.39 : 0.74)) return;
  const travel = angleDelta(direction(trip.path[first], trip.path[first + 1]) - heading);
  // A grid-sized offset in a doorway can precede a long clear aisle.
  // Step across the offset while turning towards the aisle.
  const facing = after ? direction(trip.path[first + 1], after) : trip.facing;
  const angle = angleDelta(facing - heading);
  // Once a forward approach needs a third contact, alternate feet.
  // Two shuffles here used to take longer than a slightly longer walk.
  if (length > 0.39 && Math.cos(travel - angle / 2) > 0.8 && Math.abs(angle) < 0.84) return;
  if (length > 0.47 && (Math.abs(angle) > 1.65 || Math.cos(travel - angle / 2) > 0.55)) return;
  let pairs = length > 0.39 || Math.abs(angle) > 1.65 ? 2 : 1;
  let yaw = angle;
  let lead = 0;
  // Try the other foot before leaving part of the rotation for a
  // pivot. A step straight back can use either resident's usual lead.
  while (Math.abs(yaw) > 0.02) {
    const stride = length / pairs;
    lead = Math.sign(Math.sin(travel - yaw / 2)) || Math.sign(yaw);
    if (clearTransfer(travel, stride, pairs, yaw, lead)) break;
    lead = -lead;
    if (clearTransfer(travel, stride, pairs, yaw, lead)) break;
    if (pairs === 1 && yaw === angle) pairs = 2;
    else {
      yaw = Math.sign(yaw) * Math.max(0, Math.abs(yaw) - 0.31);
      if (length <= 0.39 && Math.abs(yaw) <= 1.65) pairs = 1;
    }
  }
  if (Math.abs(yaw) <= 0.02) lead = Math.abs(Math.sin(travel)) > 0.1 ? Math.sign(Math.sin(travel)) : 0;
  // Ramp over a quarter of the move even for a few centimetres. A
  // fixed acceleration here would spin the pelvis up in a single frame.
  const duration = pairs * 0.54 + 0.96 * length + 0.31 * Math.abs(yaw);
  const pace = (4 * length) / (3 * duration);
  return { pairs, lead, yaw, pace, travel, acceleration: (4 * pace) / duration };
}

// Each continuous walk has a whole number of steps. Shorten the stride
// slightly to land with both feet together at a stop or a tight corner.
export function planWalk(trip: Trip, first: number, heading?: number, id: Person = 'alex') {
  'worklet';
  const { path } = trip;
  let end = first,
    length = 0,
    turning = 0;
  while (end < path.length - 1) {
    const a = path[end],
      b = path[++end],
      c = path[end + 1];
    length += Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (c) {
      const turn = Math.abs(angleDelta(direction(b, c) - direction(a, b)));
      if (turn > 0.84) break;
      turning += turn;
    }
  }
  const cycleLength = id === 'mia' ? gaits.walk.miaStride : gaits.walk.stride;
  // The outside shoe travels farther around a bend. Allow roughly
  // one additional contact per quarter turn without shortening a straight.
  const steps = Math.max(length > 0.39 ? 2 : 1, Math.ceil((2 * length) / cycleLength + 0.5 * turning));
  // At the bedside the backs of both knees need to face the rim
  // before the resident backs towards it, even from the drawer.
  const bedside =
    trip.errand?.night?.kind === 'sleep' &&
    path.length === 2 &&
    length < 0.32 &&
    Math.abs(angleDelta(direction(path[first], path[end]) - trip.facing)) > 2.65;
  const start = bedside ? trip.facing : heading;
  const close = start !== undefined && end === first + 1 ? closeApproach(trip, first, start, length) : undefined;
  // Cruising speed, needed to turn distance back into time on the first step.
  const pace = Math.min(baseWalkSpeed(id) * (trip.paceScale ?? 1), 0.51 + 0.33 * smooth((length - 0.39) / 0.48));
  const walk = { id, first, end, length, steps, distance: 0, close, pace, centre: false };
  const marks: { p: Vec3; yaw: number; d: number }[] = [];
  if (close && start !== undefined) {
    marks.push({ p: path[first], yaw: start, d: 0 }, { p: path[end], yaw: start + close.yaw, d: length });
    return { ...walk, steps: 1, marks, settle: 0, lead: close.lead };
  }
  const stride = length / steps;
  // Plan the stance orientations once. A tight bend and a final approach
  // can coincide. Limit their combined rotation over each planted step.
  for (let i = 0; i <= steps; i++) {
    const at = i * stride;
    const target = approachHeading(trip, walk, at);
    // A small change of course belongs to the opening step. Do not
    // march in place for half a second just to correct a few degrees.
    const blend = Math.min(0.62, 1.35 * length);
    const difference = angleDelta((heading ?? target) - target);
    // Avoid a token pivot for the few degrees just outside the blend.
    const entry = Math.abs(difference) < blend + 0.12 ? difference : Math.max(-blend, Math.min(blend, difference));
    const prev = i ? marks[i - 1].yaw : target + entry;
    const limit = 2.55 * stride;
    const yaw = i ? prev + Math.max(-limit, Math.min(limit, angleDelta(target - prev))) : prev;
    marks.push({ p: along(path, walk, at).p, yaw, d: at });
  }
  // A last bend can point away from the destination facing. Leave
  // enough rotation for a step turn to avoid a cross-legged landing.
  if (steps > 1) {
    const end = marks[steps],
      before = marks[steps - 1],
      prev = marks[steps - 2];
    const travel = direction(before.p, end.p);
    const offset = angleDelta(travel - (before.yaw + end.yaw) / 2);
    const correction = offset - Math.max(-0.24, Math.min(0.24, offset));
    const limit = 2.55 * stride;
    before.yaw = prev.yaw + Math.max(-limit, Math.min(limit, before.yaw + correction - prev.yaw));
    end.yaw = before.yaw + Math.max(-limit, Math.min(limit, end.yaw + correction - before.yaw));
  }
  // The outside foot just landed at the end of a two-step turn. Keep
  // that support while the inside foot starts the walk.
  const turn = angleDelta(marks[0].yaw - (heading ?? marks[0].yaw));
  const opening = angleDelta(direction(path[first], marks[1].p) - marks[0].yaw);
  const lead = Math.abs(opening) > 0.25 ? Math.sign(opening) : Math.abs(turn) > 0.015 ? Math.sign(turn) : 0;
  // Only a walk that ends standing can recentre early. Before a corner
  // or a final pivot the same leg keeps the weight for the next step.
  const centre =
    end === path.length - 1 &&
    trip.activity !== 'greet' &&
    Math.abs(angleDelta(trip.facing - marks[steps].yaw)) <= 0.015;
  return { ...walk, marks, settle: 0, lead, centre };
}
export type Walk = ReturnType<typeof planWalk>;

function arrival(walk: Walk) {
  'worklet';
  const remaining = walk.length - walk.distance;
  return smooth(1 - remaining / Math.min(0.34, walk.length * 0.48));
}

// A shorter step brings the heel closer to the hip. The required drop
// changes approximately with the square of step length. Use the same
// correction for the leg solver and the object held between the hands.
export function walkFit(walk: Walk, phase: number, fade: number, speed: number) {
  'worklet';
  const step = walk.length / walk.steps;
  const moving = smooth(fade) * smooth(speed / 0.46) * (1 - arrival(walk));
  const cycle = walk.id === 'mia' ? gaits.walk.miaStride : gaits.walk.stride;
  const ratio = Math.max(0.61, Math.min(1, (2 * step) / cycle));
  const mid = 0.5 - 0.5 * Math.cos(4 * Math.PI * (phase - gaits.walk.low));
  return {
    height: 0.5 * gaits.walk[walk.id].shortening * (1 - ratio * ratio) * (1 - 0.62 * mid) * moving,
    forward: 1 - 1.65 * (1 - ratio) * moving,
    compact: (1 - smooth((step - 0.21) / 0.24)) * moving,
    launch: 0.84 * (1 - fade) ** 2,
  };
}

// Bring the hips over the final footprint while braking. Retain the
// correction on the outgoing walk sample through the crossfade.
export function closingStep(actor: { walk?: Walk; clip: string; previousClip: string; fade: number }, id: Person) {
  'worklet';
  const { walk, clip, previousClip, fade } = actor;
  const weight =
    clip === 'walk' || clip === 'carry' ? fade : previousClip === 'walk' || previousClip === 'carry' ? 1 - fade : 0;
  if (!weight || walk?.close) return;
  const finish = walk ? arrival(walk) : 1;
  if (!finish) return;
  const scale = weight * finish;
  return { height: 0.015 * scale, back: 0.8 * scale * gaits.walk[id].forward * gaits.unit };
}

// A footprint is in the actor's local glTF frame, in unscaled rig units.
// Yaw belongs to the footprint, so the shoe stays facing the same point
// in the room while the pelvis turns above it.
type Footprint = { x: number; z: number; lift: number; yaw: number; roll: number; airborne?: number; flex?: number; centre?: boolean };
export type Feet = Footprint[];

function stepIndex(walk: Walk) {
  'worklet';
  let i = 0;
  while (i + 1 < walk.steps && walk.marks[i + 1].d <= walk.distance) i++;
  return i;
}

// Replan from a future contact. Keep the current stance, swing target
// and original path up to that contact, including the phase of the feet.
export function redirectWalk(trip: Trip, walk: Walk, route: (from: Vec3) => Vec3[] | undefined) {
  // A closing step already has both final contacts committed.
  if (walk.close) return;
  const i = stepIndex(walk);
  const through = i + (walk.distance > (walk.marks[i].d + walk.marks[i + 1].d) / 2 ? 2 : 1);
  if (through > walk.steps || walk.settle) return;
  const anchor = walk.marks[through];
  const tail = route(anchor.p);
  if (!tail || tail.length < 2) return;
  const { next } = along(trip.path, walk, anchor.d);
  const path = trip.path.slice(0, next);
  path.push(...tail);
  const rest = planWalk({ ...trip, path }, next, anchor.yaw, walk.id);
  if (rest.length < 0.02) return;
  // Worklets Core exposes the playback array as a host object without
  // Array.prototype.slice. Copy only the contacts we are keeping.
  const marks = Array.from({ length: through + 1 }, (_, i) => walk.marks[i]);
  // A short detour can require a sideways step through the loaded
  // foot. Stop at the preserved contact if there is no room to turn.
  const blend = Math.min(1.15, 0.2 + (2.55 * rest.length) / rest.steps);
  if (rest.close || Math.abs(angleDelta(direction(tail[0], tail[1]) - anchor.yaw)) > blend) {
    // When the new goal is behind us, finish the loaded step and brake
    // at its landing before turning. Never replace a moving stance.
    return { path, walk: { ...walk, marks, length: anchor.d, steps: through, end: next, centre: false } };
  }
  for (const mark of rest.marks.slice(1)) {
    const prev = marks[marks.length - 1];
    const limit = 2.55 * (anchor.d + mark.d - prev.d);
    const yaw = prev.yaw + Math.max(-limit, Math.min(limit, angleDelta(mark.yaw - prev.yaw)));
    marks.push({ ...mark, d: anchor.d + mark.d, yaw });
  }
  return {
    path,
    walk: { ...walk, marks, length: anchor.d + rest.length, steps: marks.length - 1, end: rest.end, centre: false },
  };
}

export function walkStart(id: Person, lead = 0) {
  'worklet';
  // Half a cycle separates the two leading feet. When starting
  // straight from rest each resident favours a different foot.
  return (lead || (id === 'mia' ? -1 : 1)) > 0 ? 0.8 : 0.3;
}

// Speed builds at 2.4 m/s² in `advanceResident`. Reading time back from
// distance keeps the muscle response in step with the feet at any frame
// rate, and holds it still if the path is blocked.
function firstStepTime(walk: Walk) {
  'worklet';
  const { distance, pace } = walk;
  const ramp = (pace * pace) / 4.8;
  return distance < ramp ? Math.sqrt(distance / 1.2) : pace / 2.4 + (distance - ramp) / pace;
}

// Hold both shoes down until the hips have unloaded the free foot. A
// short step has less room, so its foot leaves before the load is gone.
function firstLift(walk: Walk) {
  'worklet';
  const seconds = firstStepRelease(walk.id);
  return Math.min(0.08, (1.2 * seconds * seconds) / walk.marks[1].d);
}

// Bring the pelvis back between the feet as the last shoe comes down, in
// one movement that continues through the blend out of the walk. It used
// to park over the old support, stop, and only then drift to the middle.
const CLOSE = 0.22;
const RELEASE = 0.26;
function lastStepSway(actor: Stepping) {
  'worklet';
  const { walk, clip, previousClip, fade, phase } = actor;
  const walking = clip === 'walk' || clip === 'carry';
  const leaving = previousClip === 'walk' || previousClip === 'carry';
  let time = 0;
  if (walk) {
    if (!walk.centre || (!walking && !leaving)) return 0;
    // Braking is a constant 2.4 m/s², so distance gives the time left.
    time = -Math.sqrt(Math.max(0, walk.length - walk.distance) / 1.2);
    if (time <= -CLOSE) return 0;
  } else if (walking) {
    // Final frame of the walk. A corner ends in the same pose.
    if (!actor.feet?.[0].centre) return 0;
  } else {
    if (clip === 'turn' || !leaving) return 0;
    // Both feet are down only at the two contact phases. Leave a walk
    // which was replaced in the middle of a step to the plain blend.
    if (Math.abs((phase % 0.5) - 0.3) > 1e-6) return 0;
    time = RELEASE * (0.5 - Math.sin(Math.asin(1 - 2 * fade) / 3));
  }
  const wanted = 1 - smooth((time + CLOSE) / (CLOSE + RELEASE));
  // Blocked in the last step, the correction leaves with the walk pose.
  const shown = walking ? fade : 1 - fade;
  const change = walk || walking ? shown * (wanted - 1) * (1 - (walk?.settle ?? 0)) : wanted - shown;
  return change * gaits.walk.sway * Math.sin(2 * Math.PI * phase);
}

type Stepping = { walk?: Walk; clip: string; previousClip: string; fade: number; phase: number; feet?: Feet };

// Sideways pelvis correction in metres. Replaces the clip's sway with the
// simulated body shift over the first step, then hands back to the clip.
export function firstStepSway(actor: Stepping, id: Person) {
  'worklet';
  const { walk, clip, previousClip, fade, phase } = actor;
  const closing = lastStepSway(actor);
  if (!walk || walk.close || !walk.distance) return closing;
  const weight = (1 - smooth((walk.distance / walk.marks[1].d - 0.35) / 0.5)) * (1 - walk.settle);
  if (!weight) return closing;
  const shown =
    clip === 'walk' || clip === 'carry' ? fade : previousClip === 'walk' || previousClip === 'carry' ? 1 - fade : 0;
  const support = walkStart(id, walk.lead) < 0.5 ? 1 : -1;
  const sway = shown * gaits.walk.sway * Math.sin(2 * Math.PI * phase);
  return closing + weight * (support * firstStepShift(id, firstStepTime(walk)) - sway);
}

// Round the change of angular velocity around a footprint. The two
// tangents meet halfway between contacts. The planted shoe keeps its
// own heading even as the pelvis turns above it.
function walkHeading(walk: Walk, beat: number, d: number) {
  'worklet';
  const m = walk.marks[beat];
  const a = walk.marks[Math.max(0, beat - 1)];
  const b = walk.marks[Math.min(walk.steps, beat + 1)];
  const left = (m.yaw - a.yaw) / Math.max(1e-8, m.d - a.d);
  const right = (b.yaw - m.yaw) / Math.max(1e-8, b.d - m.d);
  const r = 0.5 * Math.min(m.d - a.d, b.d - m.d);
  const x = d - m.d;
  if (x <= -r) return m.yaw + left * x;
  if (x >= r) return m.yaw + right * x;
  return m.yaw + left * x + ((right - left) * (x + r) ** 2) / (4 * r);
}

// Match walk_roll in the Blender rig. The trailing heel keeps rising
// past toe-off. Plant the arriving heel before lowering the forefoot.
function shoeRoll(phase: number, flight: number, push: number, land: number) {
  'worklet';
  const g = gaits.walk;
  const t = Math.max(0, Math.min(1, (phase - g.push) / (g.peak - g.push)));
  const toe = push * t ** 3 * (4 - 3 * t) * (1 - smooth((flight - 0.16) / 0.56));
  const heel = land * (1 - smooth(phase / 0.1) + smooth((flight - 0.65) / 0.31));
  return g.toe * toe - g.heel * heel;
}

// Yielding mid-stride must not leave a shoe suspended until replanning.
// Finish the free foot first and reverse the transfer if the path clears.
function settleFeet(feet: Feet, id: Person, supportIndex: number, settle: number) {
  'worklet';
  if (!settle) return;
  for (let j = 0; j < 2; j++) {
    const foot = feet[j];
    const w = smooth(settle * 2 - (j === supportIndex ? 1 : 0));
    foot.x += ((j ? 1 : -1) * width(id) - foot.x) * w;
    foot.z *= 1 - w;
    foot.lift = foot.lift * (1 - w) + 10 * Math.sin(Math.PI * w);
    foot.roll *= 1 - w;
    foot.yaw *= 1 - w;
  }
}

// Round the transition from a toe pivot to a heel pivot in flight.
// The difference in the two derivatives is the length of the sole.
function roundAnkle(roll: number, arc: number) {
  'worklet';
  const span = 0.065 * arc;
  const edge = Math.max(0, span - Math.abs(roll));
  return span ? ((47.55 + 13.9) * edge * edge) / (4 * span) : 0;
}

function closePose(id: Person, walk: Walk, close: NonNullable<Walk['close']>) {
  'worklet';
  const t = walk.distance / walk.length;
  const { pairs, travel } = close;
  const pair = Math.min(pairs - 1, Math.floor(t * pairs));
  const beat = t * pairs - pair;
  const yaw = close.yaw * t;
  const stride = walk.length / pairs;
  const lead = close.lead || (id === 'alex' ? 1 : -1);
  const effort = Math.min(1, stride / 0.36 + Math.abs(close.yaw) * 0.36);
  const feet: Feet = [];
  for (const side of [-1, 1]) {
    const first = side === lead;
    const u = Math.max(0, Math.min(1, (beat - (first ? 0.015 : 0.51)) / 0.475));
    const arc = Math.sin(Math.PI * u) ** 2;
    // Interpolate between two *room* footprints. Only the free foot
    // changes place, even if the body turns while the stance is open.
    const contact = (pair + smooth(u)) / pairs;
    const offset = ((contact - t) * walk.length) / gaits.unit;
    const angle = close.yaw * contact - yaw;
    const reach = side * (width(id) + 3 * arc * effort);
    const roll = 0.11 * Math.cos(travel - yaw) * effort * arc * Math.sin(2 * Math.PI * u);
    feet.push({
      x: offset * Math.sin(travel - yaw) + reach * Math.cos(angle),
      z: offset * Math.cos(travel - yaw) - reach * Math.sin(angle),
      // On a shuffle the shoe just clears the floor. When backing up,
      // release the toes first and reverse the roll before taking weight.
      lift: (3 + (first ? 7.5 : 5.5) * effort) * arc + roundAnkle(roll, arc),
      roll,
      yaw: angle,
      flex: smooth(Math.min(t, 1 - t) * 5),
    });
  }
  settleFeet(feet, id, (beat < 0.5 ? -lead : lead) > 0 ? 1 : 0, walk.settle);
  return {
    feet,
    heading: walk.marks[0].yaw + yaw,
    phase: lead > 0 ? beat : 1 - beat,
    bend: Math.max(-1.8, Math.min(1.8, close.yaw)) * 4 * t * (1 - t),
    preview: Math.sin(travel - yaw) * effort * Math.sin(Math.PI * t),
  };
}

export function walkPose(trip: Trip, id: Person, walk: Walk) {
  'worklet';
  const d = walk.distance;
  const { p, next } = along(trip.path, walk, d);
  if (walk.close) return { position: p, next, ...closePose(id, walk, walk.close) };
  const i = stepIndex(walk);
  const stride = walk.marks[i + 1].d - walk.marks[i].d;
  const cycle = Math.min(walk.steps, i + (d - walk.marks[i].d) / Math.max(1e-8, stride));
  const beat = Math.round(cycle);
  const heading = walkHeading(walk, beat, d);
  const nextYaw = walk.marks[i + 1].yaw;
  const ahead = nextYaw + (walk.marks[Math.min(walk.steps, i + 2)].yaw - nextYaw) * (cycle - i);
  const moving = smooth(cycle * 1.6) * (1 - walk.settle);
  const bend = (ahead - heading) * moving;
  // Look around a sharp corner before the feet stop. Base the side
  // on the final footprint so a reversal cannot flip the gaze mid-step.
  const exit = walk.marks[walk.steps];
  const after = trip.path[walk.end + 1];
  const facing = after ? direction(exit.p, after) : trip.facing;
  const angle = angleDelta(facing - exit.yaw);
  const residual = after ? smooth((Math.abs(angle) - 0.74) / 0.32) : 1;
  const preview = Math.max(-1, Math.min(1, angle)) * smooth(1 - (walk.length - d) / 0.58) * moving * residual;
  const start = walkStart(id, walk.lead);
  const supportIndex = (beat + (start < 0.5 ? 1 : 0)) % 2;
  const span = 1 - gaits.walk.stance;
  const from = beat ? beat - span : firstLift(walk),
    to = Math.min(walk.steps, beat + span);
  let u = Math.min(1, Math.max(0, (cycle - from) / (to - from)));
  // During the final braking step, distance falls quadratically with
  // time. Use the remaining time to swing the trailing foot around a
  // tight bend, keeping the support contact and heel strike unchanged.
  if (beat === walk.steps && u > 0 && u < 1) {
    const turn = Math.abs(exit.yaw - walk.marks[beat - 1].yaw);
    const arc = 0.62 + 0.38 * smooth((turn - 0.25) / 0.65);
    u += (1 - Math.sqrt(1 - u) - u) * arc;
  }
  const footprint = (step: number, side: number) => {
    'worklet';
    const mark = walk.marks[step];
    const a = mark.p;
    // Land closer to the line of travel than in a two-foot stance.
    // Width belongs to the contact, so it remains fixed through turns.
    const halfWidth = step === 0 || step === walk.steps ? width(id) : id === 'mia' ? 20 : 22;
    const yaw = mark.yaw - heading;
    const dx = (a[0] - p[0]) / gaits.unit,
      dz = (a[2] - p[2]) / gaits.unit;
    return {
      x: dx * Math.cos(heading) - dz * Math.sin(heading) + side * halfWidth * Math.cos(yaw),
      z: dx * Math.sin(heading) + dz * Math.cos(heading) - side * halfWidth * Math.sin(yaw),
      yaw,
    };
  };
  const stance = footprint(beat, supportIndex ? 1 : -1);
  const feet: Feet = [];
  const loaded = (gaits.walk.stance + cycle - beat) / 2;
  // Use the step on the corresponding side of the loaded footprint.
  // Even after a reroute the shoe keeps the same roll at the handoff.
  const into = beat ? walk.marks[beat].d - walk.marks[beat - 1].d : 0;
  const out = beat < walk.steps ? walk.marks[beat + 1].d - walk.marks[beat].d : 0;
  // Keep enough heel rise for full extension. On a short stride the
  // same roll makes the trailing knee kick up as the foot is released.
  const push = smooth(out / 0.46),
    land = smooth(into / 0.46);
  for (const side of [-1, 1]) {
    if (side === (supportIndex ? 1 : -1)) {
      const roll = shoeRoll(loaded, 0, push, land);
      feet.push({ ...stance, lift: 0, roll, flex: smooth(Math.min(cycle, walk.steps - cycle) * 5) });
      continue;
    }
    const a = footprint(Math.max(0, beat - 1), side);
    const b = footprint(Math.min(walk.steps, beat + 1), side);
    const landed = cycle >= beat + span;
    const swing = loaded + (landed ? -0.5 : 0.5);
    const roll = shoeRoll(swing, landed ? 0 : u, land, push);
    const arc = Math.sin(Math.PI * u);
    // Let the heel rise first, then carry the free shoe around the
    // planted ankle and extend the knee before heel contact.
    const passing = beat > 0 && beat < walk.steps;
    const recovery = passing ? 0.008 * smooth(Math.min(into, out) / 0.4) : 0;
    const w = smooth(u) - recovery * arc * arc;
    const amplitude = Math.min(1, (into + out) / (passing ? 0.72 : 0.36)) * (passing ? 1 : 0.74);
    // A straight chord between two footprints cuts across the other
    // ankle on an inside bend. Pass beside the actual stance contact.
    const mid = footprint(beat, side);
    const curve = passing ? 4 * w * (1 - w) : 0;
    const x = a.x + (b.x - a.x) * w + (mid.x - (a.x + b.x) * 0.5) * curve + side * 5 * arc * arc * amplitude;
    const z = a.z + (b.z - a.z) * w + (mid.z - (a.z + b.z) * 0.5) * curve;
    // As the trailing heel rises, turn the free toe toward the new
    // direction so it clears the corner. Keep both contacts unchanged.
    const toeIn = 0.25 * arc * arc * smooth((roll - 0.25) / 0.4);
    const yaw = (a.yaw + (b.yaw - a.yaw) * w + (mid.yaw - (a.yaw + b.yaw) * 0.5) * curve) * (1 - toeIn);
    // At a bend the toe can sweep across the other heel even when
    // the ankles clear. Guide only the free shoe past the support.
    const cs = Math.cos(stance.yaw),
      sn = Math.sin(stance.yaw);
    const forward = (x - stance.x) * sn + (z - stance.z) * cs;
    const lateral = side * ((x - stance.x) * cs - (z - stance.z) * sn);
    const slope = side * Math.sin(yaw - stance.yaw);
    const across = lateral + Math.min(-13.9 * slope, 47.55 * slope);
    const clearance =
      side *
      Math.max(0, 33 - across) *
      smooth((136 - Math.abs(forward)) / 95) *
      smooth(u / 0.3) *
      smooth((1 - u) / 0.3);
    // Let the toe pass low under the body. Keep enough clearance for the
    // shin to unfold before loading the heel, especially on the last step.
    const settle = smooth((u - 0.6) / 0.24) * (1 - smooth((u - 0.79) / 0.21));
    // Ease the change of pivot from toe to heel while airborne. A
    // sharp switch of sole edges puts a kink in the ankle path.
    const blend = Math.max(0, 1 - Math.abs(roll) / 0.115);
    const round = 1.77 * blend * blend * smooth(arc * 2);
    // Both feet start flat. Build up clearance gently on the first lift.
    const release = beat === 0 ? smooth(u / 0.19) : smooth(arc * 1.35);
    const recoveryHeight = gaits.walk[id].lift;
    const lift = passing ? recoveryHeight * (1 - 0.7 * smooth((u - 0.49) / 0.48)) : 6;
    feet.push({
      x: x + cs * clearance,
      z: z - sn * clearance,
      lift: ((lift * arc + 3.3 * release) * arc + 2.25 * settle + round) * amplitude,
      yaw,
      roll,
    });
  }
  settleFeet(feet, id, supportIndex, walk.settle);
  if (walk.centre) feet[0].centre = true;
  const phase = (start + cycle / 2) % 1;
  return { position: p, heading, next, feet, phase, bend, preview };
}

export type Turn = { start: number; angle: number; t: number; preview?: number };
function turnPairs(angle: number) {
  'worklet';
  return Math.abs(angle) > 1.65 ? 2 : 1;
}

// A close approach shares the quarter-turn clip. Scale the planted
// weight shift and the free arm swing by the work done *per pair*.
export function stepEffort(turn?: Turn, walk?: Walk) {
  'worklet';
  if (turn) return Math.min(1, Math.abs(turn.angle) / (1.32 * turnPairs(turn.angle)));
  if (!walk?.close) return 0;
  return Math.min(1, (walk.length / 0.36 + Math.abs(walk.close.yaw) * 0.55) / walk.close.pairs);
}

export function turnDuration(angle: number) {
  'worklet';
  const arc = Math.abs(angle);
  return turnPairs(angle) === 2 ? 0.7 + 0.44 * arc : Math.max(0.52, 0.29 + 0.51 * arc);
}

/** Pelvis shift for a pivot or a close approach, in metres. */
export function transferSway(id: Person, turn?: Turn, walk?: Walk) {
  'worklet';
  if (turn) return steppingSway(id, turnDuration(turn.angle) / turnPairs(turn.angle));
  if (!walk?.close) return 0;
  // `closeApproach` peaks at 4/3 of the average speed.
  return steppingSway(id, (4 * walk.length) / (3 * walk.close.pace * walk.close.pairs));
}

// A reversal takes four alternating steps, with continuous rotation
// through the middle instead of two separate starts and stops.
export function turnProgress(turn: Turn) {
  'worklet';
  const { angle, t } = turn;
  const pairs = turnPairs(angle);
  const pair = Math.min(pairs - 1, Math.floor(t * pairs));
  const beat = t * pairs - pair;
  const edge = Math.min(t, 1 - t);
  const progress = edge < 0.25 ? (8 / 3) * edge * edge : (edge - 0.125) / 0.75;
  const yaw = angle * (pairs === 1 ? smooth(t) : t < 0.5 ? progress : 1 - progress);
  // Ease the weight transfer into and out of the standing pose, but
  // keep it moving across the middle of a four-step reversal.
  const ramp = Math.min(0.18, t, 1 - t);
  const eased = ramp * (1 - smooth(ramp / 0.18)) * 0.76;
  const sample = beat + (t < 0.5 ? -eased : eased) * pairs;
  return { beat, pair, pairs, yaw, sample: angle < 0 ? 1 - sample : sample };
}

export function turnFeet(id: Person, turn: Turn, phase?: ReturnType<typeof turnProgress>) {
  'worklet';
  const progress = phase ?? turnProgress(turn);
  const feet: Feet = [];
  for (const side of [-1, 1]) {
    const lead = side * turn.angle > 0;
    const u = Math.min(1, Math.max(0, (progress.beat - (lead ? 0.035 : 0.51)) / (lead ? 0.45 : 0.435)));
    const delta = turn.angle / progress.pairs;
    const swing = smooth(u);
    // Keep the middle contacts staggered. The second shoe passes the
    // first instead of landing square and restarting the same pivot.
    const middle = progress.pairs === 1 ? 0 : progress.pair === 0 ? swing : 1 - swing;
    const pass = middle * delta * (lead ? -0.07 : 0.07);
    const base = delta * (progress.pair + swing) + pass - progress.yaw;
    // Lift the trailing heel, pivoting on the planted toe until the
    // other shoe can take the weight. Unwind in the trailing swing.
    const pivot = lead ? 0 : 0.245 * delta * smooth((progress.beat - 0.12) / 0.35) * (1 - smooth(u / 0.8));
    const yaw = base + pivot;
    // At extension the knee angle is proportional to the square root
    // of shoe lift. Ease both ends before applying that relation.
    const toe = Math.sin(Math.PI * u);
    const arc = toe * toe * (0.58 + 0.42 * toe) * Math.min(1, Math.abs(delta) / 1.12);
    const x = side * (width(id) + (lead ? 9 : 5) * arc);
    const roll = 0.45 * Math.abs(pivot) + 0.08 * arc * Math.sin(2 * Math.PI * u);
    feet.push({
      x: x * Math.cos(base) + 47.55 * (Math.sin(base) - Math.sin(yaw)),
      z: -x * Math.sin(base) + 47.55 * (Math.cos(base) - Math.cos(yaw)),
      yaw,
      lift: (lead ? 14 : 10) * arc + roundAnkle(roll, arc),
      roll,
      flex: turn.angle ? smooth(Math.min(turn.t, 1 - turn.t) * 5) : undefined,
    });
  }
  return feet;
}

// The same clock drives the hinge, both steps and the two-second transfer.
// Reverse the footfalls on the way out, before the hinge starts moving.
export function fridgeTiming(move: FridgeStep, take: boolean, elapsed: number) {
  'worklet';
  const pull = take && move.pull;
  const reach = pull ? 0.66 : 0;
  const closing = 0.65;
  // The elbow follows the handle most quickly at the start of the pull.
  // Leave time to fold the arm and detach before the door swings free.
  const opening = pull ? 1.28 : closing;
  const pairs = Math.hypot(move.side, move.forward) > 0.62 ? 2 : 1;
  const stride = pairs === 1 ? 0.9 : 1.48;
  // Finish the pull and transfer weight before stepping into the
  // opening. On the way out clear the panel before it starts to close.
  const pause = 0.075;
  const lead = reach + opening + pause + stride;
  const duration = lead + 2 + stride + pause + closing;
  const step = Math.min(elapsed - reach - opening, duration - elapsed - closing) - pause;
  const open = smooth(Math.min((elapsed - reach) / opening, (duration - elapsed) / closing));
  return {
    duration,
    pairs,
    open,
    hand:
      pull && elapsed < lead ? smooth(elapsed / reach) * (1 - smooth(((elapsed - reach) / opening - 0.24) / 0.55)) : 0,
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
      flex: smooth(Math.min(step, 1 - step) * 6),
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

// Shoe lift relative to the pelvis with the lower leg hanging freely.
function hangingLift(id: Person) {
  'worklet';
  return id === 'alex' ? 0.389 : 0.344;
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
  const rim = sit.climb?.transfers ? sit.climb.brace : undefined;
  // Over the bed rim the palms stay planted for the whole interval
  // that the soles are off the floor, up to the seated handoff.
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
    const tuck = hangingLift(id) * free;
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
  const resting = seatedDrop(id, height);
  const drop = resting * down + 0.024 * Math.sin(Math.PI * down) + 0.018 * Math.sin(Math.PI * back);
  // Keeping the feet on the floor pulls the hips through a tall stool.
  // Tuck the shoes clear of the cabinet before pivoting toward the island.
  const free = sit?.stool && resting < hangingLift(id) ? smooth((u - 1.1) / 0.6) : 0;
  const lift = drop + (hangingLift(id) - drop) * free;
  const feet: Feet = [];
  for (const side of [-1, 1]) {
    const step = smooth((u - (side > 0 ? 0 : 0.43)) / 0.43);
    feet.push({
      x: side * width(id),
      z: (travel - stride * step - 0.06 * free) / gaits.unit,
      lift: lift / gaits.unit + 13 * Math.sin(Math.PI * step),
      roll: (sit?.roll ?? 0) * down + 0.2 * free,
      airborne: free,
      yaw: 0,
    });
  }
  return { feet, drop, travel, down, brace: 0 };
}
