import { facingPoint, standingPoint, type Fixture, type Floor } from '@/utils/household';
import type { Person } from '@/utils/household-day';
import { smooth } from '@/utils/household-steps';
import type { Vec3 } from '@/utils/native-room-geometry';

type Station = { fixture: Fixture; goal: Vec3 };
type Bed = Station & { pillow: Vec3; edge: number };
export type NightTask = { person: Person; duration: number } & (
  | { kind: 'change' | 'dress' | 'brush'; station: Station }
  | { kind: 'sleep' | 'wake'; station: Bed; settled?: boolean }
);
export type NightStations = { closet?: Station; basin?: Station; beds: Partial<Record<Person, Bed>> };

// Coordinates belong to the fixture, including its rotation and floor/rug height.
export function localPoint(f: Fixture, depth: number, side: number, y: number) {
  'worklet';
  const p = facingPoint(f.position, f.front, depth * f.scale, side * f.scale);
  p[1] = f.position[1] + y * f.scale;
  return p;
}

export function nightStations(floor: Floor): NightStations {
  const stations: NightStations = { beds: {} };
  const items = floor.fixtures;
  // A wardrobe behind the bed is unusable. Try a reachable drawer, then
  // the top of an open bedside stand. Never open a door into the mattress.
  for (const name of ['bedroomWardrobe', 'bedroomDresser', 'bedroomNightstand', 'bedroomLoftStand']) {
    for (const f of items) {
      if (f.name !== name || stations.closet) continue;
      const stand = name === 'bedroomLoftStand';
      const depth = name === 'bedroomWardrobe' ? 0.45 : stand ? 0.25 : name === 'bedroomDresser' ? 0.94 : 0.79;
      const goal = standingPoint(floor, facingPoint(f.position, f.front, depth * f.scale + (stand ? 0.46 : 0.39)));
      if (goal) stations.closet = { fixture: f, goal };
    }
  }
  for (const f of items) {
    if (f.kind === 'basin' && !stations.basin) {
      const side = f.name === 'bathroomSpaVanity' ? 0.55 : f.name === 'bathroomDoubleVanity' ? 0.63 : 0.28;
      const goal = standingPoint(floor, facingPoint(f.position, f.front, 0.48 * f.scale + 0.235, side * f.scale), 0.18);
      if (goal) stations.basin = { fixture: f, goal };
    }
    if (f.kind !== 'bed' || f.scale < 0.89) continue;
    const edge = (f.name === 'bedroomBedLoft' ? 1.17 : 1.12) * f.scale;
    for (const id of ['alex', 'mia'] as const) {
      if (stations.beds[id]) continue;
      const side = (id === 'alex' ? -1 : 1) * 0.42;
      const goal = standingPoint(floor, facingPoint(f.position, f.front, edge + 0.43, side * f.scale), 0.19);
      if (!goal) continue;
      // Leave space for the actual leg length under the foot of the
      // duvet, even on a smaller bed. The quilt is higher in the middle.
      const depth = (id === 'alex' ? 0.14 : 0.05) + (f.name === 'bedroomBedLoft' ? 0.104 : 0);
      const pillow = localPoint(f, Math.min(depth, 0.947 - (id === 'alex' ? 0.91 : 0.81) / f.scale), side, 0.621);
      stations.beds[id] = { fixture: f, goal, pillow, edge };
    }
  }
  return stations;
}

export function nightProgress(job: NightTask, elapsed: number) {
  'worklet';
  return Math.min(1, elapsed / job.duration);
}

// Six seconds of authored waking and two seconds to step down.
// The morning clock starts from the same breathing pose for both rigs.
export function wakeTime(job: NightTask, elapsed: number) {
  'worklet';
  return Math.max(0, 8 - (job.duration - elapsed) * (job.person === 'alex' ? 0.975 : 1.04));
}

export function bedTime(job: NightTask, elapsed: number) {
  'worklet';
  if (job.kind === 'wake') {
    // The quilt uses the same contact windows in both directions. Hold
    // it folded during the seated turn before the descent starts.
    const t = wakeTime(job, elapsed);
    if (t < 2) return 6 - t;
    if (t < 6) return 4 - (t - 2) * 0.5;
    return Math.max(0, 8 - t);
  }
  if (job.kind !== 'sleep') return 0;
  return (job.settled ? 6 : 0) + elapsed * (job.person === 'alex' ? 0.94 : 1.03);
}

export function pyjamas(worn: boolean, job: NightTask | undefined, elapsed: number) {
  'worklet';
  if (job && (job.kind === 'change' || job.kind === 'dress') && nightProgress(job, elapsed) >= 0.5)
    return job.kind === 'change';
  return worn;
}

// Two weight transfers with a pause to fold the knees onto the mattress.
export function bedSlide(t: number) {
  'worklet';
  return 0.37 * smooth((t - 2.52) / 0.84) + 0.63 * smooth((t - 3.49) / 1.52);
}

// Remove outdoor accessories, change the trousers, then button the shirt.
// At dawn the same sequence plays out in reverse.
export function outfitAt(worn: boolean, job: NightTask | undefined, elapsed: number) {
  'worklet';
  if (job && (job.kind === 'change' || job.kind === 'dress')) {
    const phase = nightProgress(job, elapsed);
    const t = job.kind === 'change' ? phase : 1 - phase;
    return (t >= 0.338 ? 1 : 0) | (t >= 0.417 ? 2 : 0) | (t >= 0.5 ? 4 : 0);
  }
  if (!worn) return 0;
  return job && bedTime(job, elapsed) > 5.27 ? 15 : 7;
}
