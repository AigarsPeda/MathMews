import type { Trip } from '@/utils/household';
import type { Vec3 } from '@/utils/native-room-geometry';

export type Traffic = { point: Vec3; vx: number; vz: number; stationary?: number };

// Keep a brief pause between two trips distinct from a pet settled
// at a player-selected spot. Keep rerouting for longer rests.
export function settledCat(traffic?: Traffic) {
  return (traffic?.stationary ?? 0) > 10;
}

export function trackedCat(previous: Traffic | undefined, point: Vec3, dt: number): Traffic {
  'worklet';
  if (!previous) return { point, vx: 0, vz: 0 };
  const x = (point[0] - previous.point[0]) / dt;
  const z = (point[2] - previous.point[2]) / dt;
  // A new room or a jump cut is not a running cat.
  if (x * x + z * z > 9) return { point, vx: 0, vz: 0 };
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

export function seatTaken(trip: Trip, cat: Vec3, dog: Vec3, landing?: Vec3, passing = false) {
  'worklet';
  const p = trip.support;
  if (!trip.sit || !p) return false;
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

// Sweep the actual polyline, including bends, against moving neighbours.
// Test simultaneous positions so a dog already leaving the path doesn't
// cause a detour. The returned point is reserved only for this replan.
export function crossing(trip: Trip, next: number, position: Vec3, traffic: Traffic[], pace = 0.8) {
  'worklet';
  let at = position,
    travelled = 0;
  for (let i = next; i < trip.path.length && travelled < 1.65; i++) {
    const end = trip.path[i];
    const x = end[0] - at[0],
      z = end[2] - at[2];
    const length = Math.hypot(x, z);
    if (!length) continue;
    const steps = Math.ceil(Math.min(length, 1.65 - travelled) / 0.14);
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
        const clearance = vx * vx + vz * vz > 0.01 ? 0.68 : index === 0 ? 0.59 : 0.64;
        if (gap >= clearance * clearance) continue;
        // Already close together but separating, e.g. after a greeting.
        const initial = (position[0] - point[0]) ** 2 + (position[2] - point[2]) ** 2;
        if (gap + 0.001 >= initial) continue;
        // Block the leading side at the predicted crossing. Blocking
        // the trail would steer us in front of a moving animal.
        const lateral = Math.abs(vx * z - vz * x) / length;
        const lead = lateral > 0.33 ? 0.58 : 0;
        return { index, point: [ox + vx * lead, point[1], oz + vz * lead] as Vec3 };
      }
    }
    travelled += length;
    at = end;
  }
}
