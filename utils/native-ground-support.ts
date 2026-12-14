import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-world';

export type RugSurface = {
  position: Vec3;
  cos: number;
  sin: number;
  centerX: number;
  centerZ: number;
  halfX: number;
  halfZ: number;
  height: number;
  round: boolean;
};

/** Cache rug footprints once per layout. Rugs remain traversable navigation surfaces. */
export function buildRugSurfaces(world?: Pick<NativeRoomWorld, 'objects'>): RugSurface[] {
  return (world?.objects ?? []).flatMap(object => {
    if (!/carpet|rug/i.test(object.modelId)) return [];
    const meta = NATIVE_MODEL_CATALOG[object.modelId];
    if (!meta) return [];
    return [{ position: object.position, cos: Math.cos(object.heading), sin: Math.sin(object.heading),
      centerX: (meta.min[0] + meta.max[0]) * object.scale / 2,
      centerZ: (meta.min[2] + meta.max[2]) * object.scale / 2,
      halfX: (meta.max[0] - meta.min[0]) * object.scale / 2,
      halfZ: (meta.max[2] - meta.min[2]) * object.scale / 2,
      height: object.max[1], round: /round|flower|^rugJute$/i.test(object.modelId) }];
  });
}

export function rugInset(point: Vec3, surface: RugSurface) {
  'worklet';
  const dx = point[0] - surface.position[0], dz = point[2] - surface.position[2];
  const x = dx * surface.cos - dz * surface.sin - surface.centerX;
  const z = dx * surface.sin + dz * surface.cos - surface.centerZ;
  return surface.round
    ? (1 - Math.hypot(x / surface.halfX, z / surface.halfZ)) * Math.min(surface.halfX, surface.halfZ)
    : Math.min(surface.halfX - Math.abs(x), surface.halfZ - Math.abs(z));
}

/** The rigid body rolls on the continuous floor. Raise the visible ball and
 * its paw target together over the soft rim, without injecting an impulse. */
export function rollingToyPosition(center: Vec3, radius: number, rugs: RugSurface[]): Vec3 {
  'worklet';
  let y = center[1];
  for (const rug of rugs) {
    if (rug.halfX <= 0 || rug.halfZ <= 0 || radius <= 0) continue;
    const inset = rugInset(center, rug);
    if (inset <= -radius) continue;
    const t = Math.min(1, (inset + radius) / (radius * 1.25));
    const lift = (rug.height - FLOOR_Y) * t * t * (3 - 2 * t);
    y = Math.max(y, FLOOR_Y + radius + lift);
  }
  return y === center[1] ? center : [center[0], y, center[2]];
}

/** Blend floor contact into the compressible pile under the toe pads. */
export function rugPawLift(baseY: number, paw: Vec3, surfaces: RugSurface[], scale: number, uprightPads = false): number {
  'worklet';
  let lift = 0;
  // The paw pivot is narrower than its pad. Support spreads across the pad
  // as it crosses the edge, then settles below the top of the pile.
  const radius = .20 * scale;
  for (const surface of surfaces) {
    if (surface.halfX <= 0 || surface.halfZ <= 0) continue;
    const thickness = Math.max(0, surface.height - FLOOR_Y);
    const support = thickness - Math.min(thickness * .40, .055 * scale);
    const inside = rugInset(paw, surface);
    // At the rim the pad is already bearing weight, even though its pivot
    // has only just crossed. A reclining toe reaches farther past the pivot.
    const coverage = uprightPads ? (inside + 1.5 * radius) / (2 * radius) : (inside + 2 * radius) / radius;
    const overlap = Math.max(0, Math.min(1, coverage));
    const weight = overlap * overlap * (3 - 2 * overlap);
    if (weight === 0) continue;
    // An upright pivot rests .10 above the floor with .105 of pad below
    // it. Keep that support plane through lift-off or the pile absorbs
    // the first .005 of lift while the toes are already moving forward.
    const bottom = Math.min(baseY - (uprightPads ? .005 * scale : 0), paw[1] - .105 * scale);
    lift = Math.max(lift, (FLOOR_Y + support - bottom) * weight);
  }
  return lift;
}
