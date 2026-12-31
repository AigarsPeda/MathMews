import { facingPoint, standingPoint, type Fixture, type Floor } from '@/utils/household';
import type { Person } from '@/utils/household-day';
import type { Vec3 } from '@/utils/native-room-geometry';

type Station = { fixture: Fixture; goal: Vec3 };
type Bed = Station & { pillow: Vec3; edge: number };
export type NightTask = { person: Person; duration: number } & (
  | { kind: 'change' | 'dress' | 'brush'; station: Station }
  | { kind: 'sleep' | 'wake'; station: Bed; settled?: boolean; nap?: number; quick?: boolean }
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

// The same physical contacts serve both clips. Phase 8 is standing,
// 6 is seated at the rim and 0 is lying down. Negative values continue
// the breathing loop. Each clip plays forwards at the resident's pace.
export function bedPhase(job: NightTask, elapsed: number) {
  'worklet';
  if (job.kind === 'wake' && job.quick) {
    // The scheduler assigns paired chairs at the end of this transfer.
    // Keep that boundary and the exact start pose on a second tap. Mia
    // leads at the pillow and takes longer to find her feet at the rim.
    const u = nightProgress(job, elapsed);
    const lead = (job.person === 'mia' ? 0.18 : -0.25) * job.duration * u * (1 - u);
    return Math.max(0, 8 - 2 * (job.duration - elapsed - lead));
  }
  if (job.kind === 'wake') return Math.max(0, 8 - (job.duration - elapsed) * (job.person === 'alex' ? 0.975 : 1.04));
  if (job.kind === 'sleep' && job.nap) return Math.min(8, Math.max(8 - elapsed, elapsed - 8 - job.nap));
  if (job.kind === 'sleep') return (job.settled ? 0 : 8) - elapsed * (8 / job.duration);
  return 8;
}

// Hold the quilt folded through the seated turn. Open it only after
// the legs have cleared the rim and the pelvis has stopped moving.
export function bedTime(job: NightTask, elapsed: number) {
  'worklet';
  const t = bedPhase(job, elapsed);
  if (t < 2) return 6 - t;
  if (t < 6) return 4 - (t - 2) * 0.5;
  return Math.max(0, 8 - t);
}

export function pyjamas(worn: boolean, job: NightTask | undefined, elapsed: number) {
  'worklet';
  if (job && (job.kind === 'change' || job.kind === 'dress') && nightProgress(job, elapsed) >= 0.5)
    return job.kind === 'change';
  return worn;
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
