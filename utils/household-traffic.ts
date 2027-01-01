import { APARTMENT_DOORS } from '@/utils/apartment-world';
import type { Trip } from '@/utils/household';
import type { Vec3 } from '@/utils/native-room-geometry';

export type Traffic = { point: Vec3; vx: number; vz: number; stationary?: number };

// Use the same rule for Maple's next step and the cat's forecast.
// When the cat catches up it has already braked. Keep trotting until
// there is room again, or both animals settle into a slow queue.
export const DOG_TROT = 1.65;

// The runner forecasts the same time to clear the threshold as the walker.
export const DOOR_TURN_RATE = 1.55;
export const DOOR_PACE = 1.15;
export const DOOR_ACCELERATION = 3.2;
export function dogClearsLane(position: Vec3, target: Vec3, cat: Vec3, runner?: Traffic) {
  'worklet';
  const dx = target[0]-position[0], dz = target[2]-position[2], left = Math.hypot(dx,dz);
  const x = position[0]-cat[0], z = position[2]-cat[2], ahead = x*dx + z*dz;
  const gap = Math.hypot(x,z);
  if (ahead <= -.55*left || gap >= 2.8) return false;
  if (runner && ahead > .5*left && Math.abs(x*dz-z*dx) < .8*left &&
      runner.vx*dx + runner.vz*dz > (gap < 1.4 ? .4 : DOG_TROT)*left) return true;
  return APARTMENT_DOORS.some(door => Math.hypot(door[0]-target[0],door[2]-target[2]) < 1.25);
}

// Keep a brief pause between two trips distinct from a pet settled
// at a player-selected spot. Keep rerouting for longer rests.
export function settledCat(traffic?: Traffic) {
  'worklet';
  return (traffic?.stationary ?? 0) > 10;
}

// A trail sprint reaches 3.5 m/s. Leave headroom for jumps and irregular
// frame spacing, but never project a change of rooms as a running velocity.
export function catJumpCut(from: Vec3, to: Vec3, dt: number) {
  'worklet';
  return (to[0] - from[0]) ** 2 + (to[2] - from[2]) ** 2 > (5.5 * dt) ** 2;
}

export function trackedCat(previous: Traffic | undefined, point: Vec3, dt: number): Traffic {
  'worklet';
  if (!previous || dt <= 0 || catJumpCut(previous.point, point, dt)) return { point, vx: 0, vz: 0 };
  const x = (point[0] - previous.point[0]) / dt;
  const z = (point[2] - previous.point[2]) / dt;
  const keep = Math.exp(-dt / 0.12);
  const stationary = x * x + z * z < 0.0004 ? (previous.stationary ?? 0) + dt : 0;
  return { point, stationary, vx: x + keep * (previous.vx - x), vz: z + keep * (previous.vz - z) };
}

// Room between a pillow and the cat asleep in the middle of the bed.
export const bedGap = 0.36;

// The cat is on its way somewhere, so the floor under it will be free again.
export function strolling(traffic?: Traffic) {
  'worklet';
  return !!traffic && traffic.vx * traffic.vx + traffic.vz * traffic.vz > 0.01;
}

// A cat perched on the table occupies more than the centre of its landing.
export function mugBlocked(mug: Vec3, cat: Vec3) {
  'worklet';
  return Math.abs(cat[1] - mug[1]) < 0.21 && Math.hypot(cat[0] - mug[0], cat[2] - mug[2]) < 0.36;
}

export function seatTaken(trip: Trip, cat: Vec3, dog: Vec3, landing?: Vec3, passing = false) {
  'worklet';
  const p = trip.support;
  if (!trip.sit || !p) return false;
  const surface = trip.sit.mug ?? trip.desk;
  if (surface && mugBlocked(surface, landing ?? cat)) return true;
  const night = trip.errand?.night;
  // Sofas and beds have a place for the cat between the two residents.
  const clearance = trip.sit.cushion ? 0.43 : night?.kind === 'sleep' ? bedGap : 0.65;
  const shared = clearance < 0.65;
  const near = (seat: Vec3, point: Vec3, radius = 0.65) => Math.hypot(seat[0] - point[0], seat[2] - point[2]) < radius;
  if (near(p, dog) || (landing && near(p, landing, clearance))) return true;
  // A diagonal jump into the middle passes over one of the side cushions.
  // Reserve the landing instead of cancelling a sitter mid-flight.
  if (!(shared && landing) && near(p, cat, clearance)) return true;
  // The pillow can be clear while the cat is sitting right where
  // the resident needs to put both feet before climbing.
  return (
    night?.kind === 'sleep' &&
    !night.settled &&
    ((!passing && near(trip.goal, cat)) || near(trip.goal, dog) || (!!landing && near(trip.goal, landing)))
  );
}

const CROSSING_LOOKAHEAD = 1.65;

// Sweep the actual polyline, including bends, against moving neighbours.
// Test simultaneous positions so a dog already leaving the path doesn't
// cause a detour. The returned point is reserved only for this replan.
export function crossing(trip: Trip, next: number, position: Vec3, traffic: Traffic[], pace = 0.8, trailGap?: number) {
  'worklet';
  let at = position,
    travelled = 0;
  for (let i = next; i < trip.path.length && travelled < CROSSING_LOOKAHEAD; i++) {
    const end = trip.path[i];
    const x = end[0] - at[0],
      z = end[2] - at[2];
    const length = Math.hypot(x, z);
    if (!length) continue;
    const steps = Math.ceil(Math.min(length, CROSSING_LOOKAHEAD - travelled) / 0.14);
    for (let j = 1; j <= steps; j++) {
      const d = Math.min(length, j * 0.14);
      const time = Math.min(1.95, (travelled + d) / pace);
      const px = at[0] + (x * d) / length,
        pz = at[2] + (z * d) / length;
      for (let index = 0; index < traffic.length; index++) {
        const { point, vx, vz } = traffic[index];
        const ox = point[0] + vx * time,
          oz = point[2] + vz * time;
        const gap = (px - ox) ** 2 + (pz - oz) ** 2;
        const restGap = index === 0 ? (trailGap ?? .59) : .64;
        const clearance = vx * vx + vz * vz > .01 ? Math.max(restGap, .68) : restGap;
        if (gap >= clearance * clearance) continue;
        // Already close together but separating, e.g. after a greeting.
        const initial = (position[0] - point[0]) ** 2 + (position[2] - point[2]) ** 2;
        if (gap + 0.001 >= initial) continue;
        // Block the leading side at the predicted crossing. Blocking
        // the trail would steer us in front of a moving animal.
        const lateral = Math.abs(vx * z - vz * x) / length;
        // ox,oz already predict the meeting time. A further .58 s of
        // sprinting would reserve a point two metres beyond the crossing
        // and send the resident back across the cat. Keep the offset within 15 cm.
        const lead = lateral <= .33 ? 0 : trailGap && index === 0 ? Math.min(.58, .15 / Math.hypot(vx, vz)) : .58;
        const predicted: Vec3 = [ox + vx * lead, point[1], oz + vz * lead];
        // A slower cat can still be within one clearance radius (.81 m)
        // when the walker checks again in .55 s. For long predictions
        // protect its live position too. A sprinter clears that spot.
        const keepOrigin = index === 0 && trailGap !== undefined && vx * vx + vz * vz < 1.5 ** 2 &&
          Math.hypot(predicted[0] - point[0], predicted[2] - point[2]) > CROSSING_LOOKAHEAD;
        return { index, point: predicted, keepOrigin };
      }
    }
    travelled += length;
    at = end;
  }
}
