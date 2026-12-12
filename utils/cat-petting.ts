import type { ISharedValue } from 'react-native-worklets-core';
import type { CareView } from '@/utils/room-camera';

type Point = { x: number; y: number };
export type PetZone = 'petHead' | 'petBack' | 'petBelly';
export type PetAreas = { head: Point; chest: Point; hips: Point; ears?: Point[]; unit: number };
export type PetStroke = { zone: PetZone; distance: number; ear?: number };
export type CatPetting = {
  areas: ISharedValue<PetAreas | undefined>;
  touch: ISharedValue<PetStroke | 'done' | undefined>;
};

/** Find the nearer ear after head turns, using the live projected joints. */
export function petEarAt(finger: Point, camera: CareView, areas: PetAreas) {
  if (!areas.ears || areas.unit <= 0) return;
  const x = (finger.x - camera.x) / camera.scale;
  const y = (finger.y - camera.y) / camera.scale;
  let nearest: number | undefined, limit = .21 * areas.unit;
  areas.ears.forEach((ear, index) => {
    const distance = Math.hypot(x - ear.x, y - ear.y);
    if (distance < limit) {
      nearest = index;
      limit = distance;
    }
  });
  return nearest;
}

/** Project the finger back through both zooms. Distances below are in rig units. */
export function petZoneAt(finger: Point, camera: CareView, areas: PetAreas, previous?: PetZone): PetZone | undefined {
  const x = (finger.x - camera.x) / camera.scale;
  const y = (finger.y - camera.y) / camera.scale;
  const { head, chest, hips, unit } = areas;
  if (unit <= 0) return;
  const dx = (x - head.x) / unit, dy = (y - head.y) / unit;
  const headDistance = Math.hypot(dx / .53, dy / (dy < 0 ? .63 : .47));
  // Follow the shoulder-to-rump slope. Allow some overlap at the cheek and
  // a dead band along the flank so tiny reversals don't swap reactions.
  const span = hips.x - chest.x;
  const along = Math.abs(span) > .01 ? Math.max(0, Math.min(1, (x - chest.x) / span)) : .5;
  const across = (x - chest.x - span * along) / unit;
  const height = (y - chest.y - (hips.y - chest.y) * along) / unit;
  const body = Math.hypot(across / .39, height / .49) <= 1;
  if (!body) return headDistance <= 1 ? 'petHead' : undefined;
  // A tilted cheek may overlap the shoulder, never the middle of the back.
  const cheek = previous === 'petHead' ? .42 : .32;
  if (along < cheek && headDistance <= (previous === 'petHead' ? 1.08 : .90)) return 'petHead';
  const boundary = previous === 'petBack' ? .105 : previous === 'petBelly' ? -.065 : .025;
  return height < boundary ? 'petBack' : 'petBelly';
}

type Reaction = {
  zone?: PetZone;
  ear?: number;
  elapsed: number;
  distance: number;
  idle: number;
  finished: boolean;
};

/** A short release grace bridges finger lifts. The child's stroke advances
 * the loop a little faster, independently of touch-event and display rates. */
export function petReaction(previous: Reaction | undefined, input: PetStroke | 'done' | undefined, dt: number): Reaction {
  'worklet';
  const stroke = input === 'done' ? undefined : input;
  const idle = stroke ? 0 : (previous?.idle ?? 0) + dt;
  const zone = stroke?.zone ?? (idle < .28 ? previous?.zone : undefined);
  const distance = stroke?.distance ?? 0;
  const travel = Math.max(0, distance - (previous?.distance ?? 0));
  const elapsed = zone === previous?.zone ? (previous?.elapsed ?? 0) + .80 * dt + Math.min(dt, .14 * travel) : 0;
  return { zone, ear: stroke?.ear, elapsed, distance, idle, finished: input === 'done' || idle >= 7 };
}
