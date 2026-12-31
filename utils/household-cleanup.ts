import { armReach, reachStance, residents, stepClearOfCat, type Floor, type Scene, type Trip } from '@/utils/household';
import type { Person } from '@/utils/household-day';
import { beginScene, type Playback } from '@/utils/household-motion';
import type { propsAt } from '@/utils/household-props';
import { nextBeat, type Schedule, type Spot, type Tidy } from '@/utils/household-routine';
import type { Vec3 } from '@/utils/native-room-geometry';
import type { WorldClock } from '@/utils/world-clock';

/** Something the cat knocked over. All points are centres in apartment space. */
export type CleanupJob = {
  id: string;
  from: Vec3; // Where it came to rest.
  to: Vec3; // Where it belongs.
  radius: number; // Half the width between the palms.
  gripHeight?: number; // Height of the palms from the centre once upright.
  // Written by the household.
  position?: Vec3; // Follows the hands from the pickup on.
  lift?: number; // 0 as it fell, 1 upright.
  turn?: number; // Yaw added by the carrier's turns, 0 at both ends.
  done?: boolean; // Back at `to`.
};

const people: Person[] = ['alex', 'mia'];
let pickups = 0;
export const CLEANUP_RETRY = 3000; // ms before looking for a way through again

function owns(scene: Scene, trip: Trip) {
  'worklet';
  const loose = scene.inventory.loose;
  return !!loose && trip.errand?.item === 'Loose' && trip.errand.loose === loose.key;
}

// From the moment they set off until the object is back on its spot.
export function tidyingPerson(scene: Scene, frame: Playback): Person | undefined {
  'worklet';
  for (const id of ['alex', 'mia'] as const) {
    const trip = scene.trips[id];
    if (owns(scene, trip) && !(frame.actors[id].done && trip.activity === 'put')) return id;
  }
}

// The way back is blocked, right at the start or on arrival. They stand
// still with the object in their hands.
function stranded(scene: Scene, frame: Playback, id: Person) {
  'worklet';
  const { activity } = scene.trips[id],
    actor = frame.actors[id];
  return scene.inventory.locations.Loose === id && activity !== 'put' && activity !== 'take' &&
    (actor.done || !(actor.elapsed || actor.walk || actor.turn));
}

// Never pull anyone out of a seat, a stride, a shared moment or a job the
// player gave them. An errand they have not started yet can wait.
export function freeToTidy(scene: Scene, frame: Playback, id: Person) {
  'worklet';
  if (scene.night || scene.overnight || scene.pendingCommand || scene.sofaChat || frame.looseBall) return false;
  const trip = scene.trips[id],
    actor = frame.actors[id];
  const { activity, errand } = trip;
  const peer = scene.trips[id === 'alex' ? 'mia' : 'alex'].activity;
  if ((activity === 'talk' || activity === 'eat') && peer === activity) return false;
  if (activity === 'throw' && scene.trips.maple.activity === 'fetch' && !actor.done) return false;
  const night = errand?.night?.kind;
  if (errand?.task || night === 'sleep' || night === 'wake') return false;
  if (trip.rise || actor.seated || actor.fridge || actor.speed || actor.walk || actor.turn) return false;
  if (trip.carrying && !(activity === 'put' && actor.done)) return false;
  if (actor.done) return activity !== 'take';
  if (!actor.elapsed) return true;
  return !night && (activity === 'look' || activity === 'stretch' || activity === 'jump' || activity === 'wave' || activity === 'wait');
}

// The object was removed, or its shelf moved while it was being carried.
function rerouted(jobs: readonly CleanupJob[], scene: Scene, frame: Playback, id: Person) {
  'worklet';
  const { activity } = scene.trips[id],
    actor = frame.actors[id];
  // Finish a lift or a landing that has already begun.
  if (actor.elapsed && (activity === 'take' || activity === 'put')) return false;
  const loose = scene.inventory.loose!;
  for (let i = 0; i < jobs.length; i++) {
    const { id: key, to } = jobs[i];
    const p = loose.home.point;
    // Re-aim between strides. A new route would restart the step.
    if (key === loose.id)
      return !actor.walk && !actor.turn && Math.hypot(to[0] - p[0], to[1] - p[1], to[2] - p[2]) > 0.01;
  }
  return true;
}

// Cheap enough for every frame. The planner on JS makes the actual choice.
export function cleanupDue(jobs: readonly CleanupJob[], scene: Scene, frame: Playback) {
  'worklet';
  if (frame.request) return false;
  const busy = tidyingPerson(scene, frame);
  if (busy) return stranded(scene, frame, busy) || rerouted(jobs, scene, frame, busy);
  let waiting = false;
  for (let i = 0; i < jobs.length; i++) if (!jobs[i].done) waiting = true;
  return waiting && (freeToTidy(scene, frame, 'alex') || freeToTidy(scene, frame, 'mia'));
}

// Copy the grip into the shared list. Returns nothing while nobody has
// lifted anything, so a prop at rest is never rewritten.
export function carryCleanup(
  jobs: readonly CleanupJob[],
  scene: Scene,
  frame: Playback,
  object?: NonNullable<ReturnType<typeof propsAt>['result']['Loose']>
): CleanupJob[] | undefined {
  'worklet';
  const loose = scene.inventory.loose;
  if (!loose || !object) return;
  for (const id of ['alex', 'mia'] as const) {
    const trip = scene.trips[id],
      actor = frame.actors[id];
    if (!owns(scene, trip)) continue;
    const held = scene.inventory.locations.Loose === id;
    if (!held && (trip.activity !== 'take' || (!object.lift && !actor.done && actor.elapsed < 0.72))) return;
    const done = held && trip.activity === 'put' && actor.done;
    const next: CleanupJob[] = [];
    let changed = false;
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      if (job.id !== loose.id || job.done) {
        next.push(job);
        continue;
      }
      const p = done ? job.to : object.p;
      changed = true;
      next.push({
        id: job.id,
        from: job.from,
        to: job.to,
        radius: job.radius,
        gripHeight: job.gripHeight,
        position: [p[0], p[1], p[2]],
        lift: done ? 1 : (object.lift ?? 0),
        turn: done ? 0 : (object.turn ?? 0),
        done,
      });
    }
    return changed ? next : undefined;
  }
}

function spotFor(
  floor: Floor,
  scene: Scene,
  frame: Playback,
  id: Person,
  from: Vec3,
  point: Vec3,
  radius: number,
  cat?: Vec3,
  ignore?: Person
) {
  const neighbors: Vec3[] = [];
  if (cat) {
    neighbors.push(cat);
    for (const other of residents) {
      if (other === id || other === ignore) continue;
      neighbors.push(frame.actors[other].position, scene.trips[other].path.at(-1)!);
      if (scene.trips[other].support) neighbors.push(scene.trips[other].support!);
    }
  }
  const stance = reachStance(floor, from, point, neighbors, radius, armReach(id, point[1]));
  if (!stance) return;
  const front = Math.atan2(stance.goal[0] - point[0], stance.goal[2] - point[2]);
  const spot: Spot = { room: stance.room, point, goal: stance.goal, front };
  return { spot, distance: stance.distance, short: stance.short };
}

// Whoever is nearest goes, but someone with nothing to do goes first.
// Leave a long reach to the longer arms.
function chooseTidy(floor: Floor, scene: Scene, frame: Playback, jobs: readonly CleanupJob[], cat: Vec3): Tidy | undefined {
  const busy = tidyingPerson(scene, frame);
  const loose = scene.inventory.loose;
  if (busy && loose) {
    const moved = rerouted(jobs, scene, frame, busy);
    if (!moved && !stranded(scene, frame, busy)) return;
    const job = jobs.find((o) => o.id === loose.id);
    // On its way or not, a new pickup starts over with a fresh choice.
    if (!job || scene.inventory.locations.Loose !== busy) return { person: busy };
    const { position } = frame.actors[busy];
    const home = spotFor(floor, scene, frame, busy, position, job.to, loose.radius, cat)?.spot;
    if (home) return { person: busy, loose: { ...loose, home } };
    const peer = busy === 'alex' ? 'mia' : 'alex';
    if (!freeToTidy(scene, frame, peer)) return;
    const behind = spotFor(floor, scene, frame, busy, position, job.to, loose.radius, cat, peer)?.spot;
    const at = frame.actors[peer].position;
    const aside = behind && stepClearOfCat(floor, at, [behind.goal, position, cat, frame.actors.maple.position], peer)?.at(-1);
    return aside && { person: busy, loose: { ...loose, home: behind }, aside };
  }
  const free = people.filter((id) => freeToTidy(scene, frame, id));
  if (!free.length) return;
  for (const job of jobs) {
    if (job.done) continue;
    let best: Tidy | undefined, cost = Infinity;
    for (const person of free) {
      if (!armReach(person, Math.max(job.from[1], job.to[1]))) continue;
      const { position, done } = frame.actors[person];
      const take = spotFor(floor, scene, frame, person, position, job.from, job.radius, cat);
      // Pets move on during the walk. Only furniture decides the way back.
      const home = take && spotFor(floor, scene, frame, person, take.spot.goal, job.to, job.radius);
      if (!take || !home) continue;
      const score = take.distance + (done ? 0 : 4) + 60 * (take.short + home.short);
      if (score >= cost) continue;
      cost = score;
      best = {
        person,
        take: take.spot,
        loose: {
          id: job.id,
          key: job.id + '#' + ++pickups,
          radius: job.radius,
          gripHeight: job.gripHeight ?? 0,
          yaw: take.spot.front + Math.PI,
          home: home.spot,
        },
      };
    }
    if (best) return best;
  }
}

// Send someone over between two of their activities. The other resident,
// Maple and the rest of the day's plan carry on from where they are.
export function tidyHousehold(
  floor: Floor,
  scene: Scene,
  frame: Playback,
  schedule: Schedule,
  jobs: readonly CleanupJob[],
  cat: Vec3,
  clock?: WorldClock,
  now?: number
) {
  if (schedule.requests?.length) return;
  const tidy = chooseTidy(floor, scene, frame, jobs, cat);
  if (!tidy) return;
  const next = nextBeat(floor, cat, clock, schedule, scene, { ...frame, request: undefined, free: undefined }, now, false, tidy);
  if (!next.scene) return;
  return { scene: next.scene, schedule: next.schedule, playback: beginScene(next.scene, frame) };
}
