import type { Trip } from '@/utils/household';
import type { Traffic } from '@/utils/household-traffic';
import type { Vec3 } from '@/utils/native-room-geometry';

// Stand clear for a crossing, including the part of a jump above the worktop.
// The spot already includes the fixture's scale, rotation and surface height.
// Allow a cat's head ahead of its root, the dish rim and the hand beside it.
export function counterPause(trip: Trip, prior: number, dt: number, cat: Vec3, traffic?: Traffic, landing?: Vec3) {
  'worklet';
  const spot = trip.errand?.spot;
  const item = trip.errand?.item;
  if (
    !spot ||
    trip.sit ||
    (item !== 'PlateA' && item !== 'PlateB' && item !== 'Bowl') ||
    spot.appliance === 'open' ||
    spot.appliance === 'rack' ||
    spot.point[1] < 0.77
  )
    return 0;
  const action = trip.activity;
  if (
    action !== 'eat' &&
    action !== 'tidy' &&
    action !== 'cook' &&
    action !== 'serve' &&
    action !== 'take' &&
    action !== 'put'
  )
    return 0;
  const [x, y, z] = spot.point;
  const dx = cat[0] - x,
    dz = cat[2] - z;
  const vx = traffic?.vx ?? 0,
    vz = traffic?.vz ?? 0;
  // Look ahead through one withdrawal plus the lag of the velocity filter.
  const t = Math.max(0, Math.min(0.46, -(dx * vx + dz * vz) / Math.max(0.01, vx * vx + vz * vz)));
  const gap = Math.hypot(dx + t * vx, dz + t * vz);
  const close = cat[1] > y - 0.27 && cat[1] < y + 0.68 && gap < (prior ? 0.78 : 0.66);
  // A reserved perch may be only the first stop on a long route. Release it
  // as the cat moves away, even if the command still names that landing.
  const incoming =
    landing &&
    Math.abs(landing[1] - y) < 0.16 &&
    Math.hypot(landing[0] - x, landing[2] - z) < 0.66 &&
    Math.hypot(dx, dz) < 1.65 &&
    dx * vx + dz * vz < -0.1;
  return close || incoming ? Math.min(1, prior + dt / 0.34) : Math.max(0, prior - dt / 0.46);
}
