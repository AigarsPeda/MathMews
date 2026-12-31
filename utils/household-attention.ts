import { OUTLINE, PARTITIONS, PLAN_ROOMS, RETURNS } from '@/constants/apartment-layout';
import gaits from '@/constants/household-gaits.json';
import { APARTMENT_ORIGIN } from '@/utils/apartment-world';
import type { Person } from '@/utils/household-day';
import { angleDelta, smooth } from '@/utils/household-steps';
import type { Vec3 } from '@/utils/native-room-geometry';

const origin = PLAN_ROOMS.find((room) => room.id === APARTMENT_ORIGIN)!;
const outer = OUTLINE.map((p, i) => [...p, ...OUTLINE[(i + 1) % OUTLINE.length]]);
// Door gaps stay open. Lowering a wall for the camera doesn't remove it.
const walls = [...PARTITIONS, ...RETURNS, ...outer].map(([x, z, u, v]) => [
  x - origin.x,
  z - origin.z,
  u - origin.x,
  v - origin.z,
]);

export type SightBlock = { min: Vec3; max: Vec3 };
export type LeafFall = { at: number; point: Vec3 };
export const LEAF_REACTION_SECONDS = 2.15;

export function canSee(from: Vec3, to: Vec3, blocks?: SightBlock[]) {
  'worklet';
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  for (const [x, z, u, v] of walls) {
    const vertical = x === u;
    const t = vertical ? (x - from[0]) / dx : (z - from[2]) / dz;
    if (!(t > 0 && t < 1)) continue;
    const offset = vertical ? from[2] + t * dz : from[0] + t * dx;
    if (vertical ? (offset - z) * (offset - v) <= 0 : (offset - x) * (offset - u) <= 0) return false;
  }
  // Clip the eye-to-target segment against the actual furniture parts.
  if (blocks)
    for (const { min, max } of blocks) {
      let start = 0.001,
        end = 0.999;
      for (let k = 0; k < 3 && start < end; k++) {
        const d = to[k] - from[k];
        if (Math.abs(d) < 1e-6) {
          if (from[k] < min[k] || from[k] > max[k]) end = 0;
        } else {
          const a = (min[k] - from[k]) / d,
            b = (max[k] - from[k]) / d;
          start = Math.max(start, Math.min(a, b));
          end = Math.min(end, Math.max(a, b));
        }
      }
      if (start < end) return false;
    }
  return true;
}

export type Focus = {
  index: number;
  age: number;
  eyeYaw: number;
  eyePitch: number;
  gaze: number;
  down: number;
  attention: number;
  warning: number;
  lastFall: number;
};
export function initialFocus(): Focus {
  'worklet';
  return { index: -1, age: 0, eyeYaw: 0, eyePitch: 0, gaze: 0, down: 0, attention: 0, warning: 0, lastFall: 0 };
}

// Neighbours are the cat, the partner and Maple, in that order. Keep
// eye contact through small score changes instead of darting between them.
export function observe(
  old: Focus,
  id: Person,
  position: Vec3,
  heading: number,
  others: Vec3[],
  dt: number,
  blocks?: SightBlock[],
  fall?: LeafFall
) {
  'worklet';
  const eye: Vec3 = [position[0], position[1] + gaits.head[id].eyes * gaits.unit, position[2]];
  let best = 0,
    index = -1,
    yaw = 0,
    pitch = 0;
  let warning = Math.max(0, old.warning - dt),
    lastFall = old.lastFall;
  for (let i = 0; i < others.length; i++) {
    const p = others[i],
      dx = p[0] - position[0],
      dz = p[2] - position[2];
    const d = Math.hypot(dx, dz),
      person = i === 1;
    const fresh =
      i === 0 &&
      fall &&
      fall.at !== lastFall &&
      Math.hypot(p[0] - fall.point[0], p[2] - fall.point[2]) < 1.6 &&
      canSee(eye, fall.point, blocks);
    const alert = i === 0 && (fresh || warning > 0);
    if (d > (alert ? 3.5 : person ? 4.5 : 2.65)) continue;
    const angle = angleDelta(Math.atan2(dx, dz) - heading);
    if (Math.abs(angle) > 1.93) continue;
    const score = (alert ? 8 : person ? 3.65 : 2.65) - d - 0.31 * Math.abs(angle) + (i === old.index ? 0.38 : 0);
    if (score <= best) continue;
    const height = person ? gaits.head[id === 'alex' ? 'mia' : 'alex'].eyes * gaits.unit : i === 0 ? 0.34 : 0.46;
    const target: Vec3 = [p[0], p[1] + height, p[2]];
    if (!canSee(eye, target, blocks)) continue;
    if (fresh) {
      // If both see it, Mia reacts first. Do not restart the gesture
      // when the next leaf falls during the same flurry of swats.
      if (!warning) warning = LEAF_REACTION_SECONDS + (id === 'alex' ? 0.31 : 0);
      lastFall = fall.at;
    }
    best = score;
    index = i;
    yaw = Math.max(-1.07, Math.min(1.07, angle));
    pitch = Math.max(-0.35, Math.min(0.76, Math.atan2(eye[1] - target[1], d) * 0.72));
  }
  // On acquisition the eyes move before the neck. Integrate just the
  // part of this frame after the delay, even on a slow device.
  const age = index === old.index ? old.age + dt : dt;
  const neckTime = index < 0 ? dt : Math.max(0, Math.min(dt, age - 0.065));
  return {
    index,
    age,
    eyeYaw: yaw,
    eyePitch: pitch,
    warning: index === 0 ? warning : 0,
    lastFall,
    gaze: old.gaze + (yaw - old.gaze) * (1 - Math.exp(-4.3 * neckTime)),
    down: old.down + (pitch - old.down) * (1 - Math.exp(-3.7 * neckTime)),
    // Let the responding arm finish its arc when a listener leaves view.
    attention: Math.min(1, Math.max(0, old.attention + (index < 0 ? -dt : dt) / 0.52)),
  };
}

const gestures = ['cuff', 'shoulders', 'hair', 'hands'] as const;
const seconds = { cuff: 3.8, shoulders: 4.6, hair: 2.85, hands: 4.6, notice: 2.65, inspect: 4.1 };
type Action = keyof typeof seconds;
type Gesture = { action: Action; target: number; time: number; duration: number; weight: number };
export function idleHands() {
  'worklet';
  return { spare: 0, pastime: undefined as Gesture | undefined, lastGesture: -1, priorGesture: -1, nextNotice: 0 };
}

export function idleGesture(
  state: ReturnType<typeof idleHands>,
  focus: Focus,
  id: Person,
  clock: number,
  dt: number,
  available: boolean,
  holding: boolean,
  nightwear: boolean
) {
  'worklet';
  let { pastime, lastGesture, priorGesture, nextNotice } = state;
  const mia = id === 'mia';
  let spare = available && !pastime ? state.spare + dt : 0;
  const delay = (mia ? 0.26 : 0.38) + 0.14 * (1 + Math.sin(clock - spare));
  if (!pastime && !focus.warning && spare > delay) {
    let action: Action = 'inspect';
    if (!holding) {
      if (focus.index >= 0 && focus.age > 0.22 && clock >= nextNotice) {
        action = 'notice';
        nextNotice = clock + (mia ? 14 : 18);
      } else {
        // Vary the order without randomness per frame. Don't repeat either
        // of the previous gestures or touch the hair at bedtime.
        const first = Math.floor(
          (0.5 + 0.499 * Math.sin(5.31 * (clock - spare) + (mia ? 1.4 : 4.9))) * gestures.length
        );
        for (let i = 0; i < gestures.length; i++) {
          const choice = (first + i) % gestures.length;
          if (choice === lastGesture || choice === priorGesture || (nightwear && gestures[choice] === 'hair'))
            continue;
          action = gestures[choice];
          priorGesture = lastGesture;
          lastGesture = choice;
          break;
        }
      }
    }
    const duration = seconds[action] * (1 + 0.065 * Math.sin(clock * 1.83));
    pastime = { action, target: focus.index, duration, time: 0, weight: 0 };
    spare = 0;
  }
  if (pastime) {
    const { action, duration } = pastime;
    const t = pastime.time + dt;
    const continueGesture =
      available &&
      !focus.warning &&
      (action === 'inspect') === holding &&
      (action !== 'notice' || focus.index === pastime.target) &&
      (action !== 'hair' || !nightwear);
    const weight = continueGesture
      ? Math.min(pastime.weight + dt / 0.6, smooth(t / 0.8) * smooth((duration - t) / 0.86))
      : Math.max(0, pastime.weight - dt / 0.66);
    pastime = weight > 0 ? { ...pastime, time: t, weight } : undefined;
  }
  return { spare, pastime, lastGesture, priorGesture, nextNotice };
}
