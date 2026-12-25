import { idleGesture, idleHands, initialFocus, observe, type LeafFall } from '@/utils/household-attention';
import { bedPhase } from '@/utils/household-bedtime';
import clips from '@/constants/household-clips.json';
import {
  angleDelta,
  baseWalkSpeed,
  fridgeFeet,
  fridgeTiming,
  planWalk,
  redirectWalk,
  seatedDrop,
  seatPose,
  smooth,
  turnDuration,
  turnFeet,
  turnProgress,
  walkPose,
  walkStart,
  type Feet,
  type Turn,
  type Walk,
} from '@/utils/household-steps';
import { crossing, seatTaken, settledCat, strolling, trackedCat, type Traffic } from '@/utils/household-traffic';
import {
  anotherSeat,
  detour,
  passingPath,
  clearDogLane,
  fridgeStepPoint,
  facingPoint,
  type Floor,
  type Group,
  residents,
  sharedTask,
  type Scene,
  type Trip,
} from '@/utils/household';
import type { Person, Resident } from '@/utils/household-day';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';

function atRest(trip: Trip, id: Resident, heading?: number) {
  return {
    position: trip.path[0],
    heading: heading ?? trip.facing,
    next: 1,
    elapsed: 0,
    extension: 0,
    clock: 0,
    relaxed: 0,
    atCounter: 0,
    ...idleHands(),
    focus: initialFocus(),
    glance: 0,
    glanceRate: 0,
    phase: id === 'maple' ? 0 : walkStart(id),
    bend: 0,
    preview: 0,
    walk: undefined as Walk | undefined,
    turn: undefined as Turn | undefined,
    seated: 0,
    brace: 0,
    feet: undefined as Feet | undefined,
    fridge: undefined as (ReturnType<typeof fridgeTiming> & { point: Vec3 }) | undefined,
    clip: 'idle',
    previousClip: 'idle',
    speed: 0,
    waiting: 0,
    spareTime: 0,
    attempts: 0,
    checkIn: 0,
    ready: false,
    done: false,
    sample: 0,
    previous: 0,
    fade: 1,
    walking: false,
  };
}
type Motion = ReturnType<typeof atRest>;
export type Playback = {
  actors: Group<Motion>;
  request: Resident | 'next' | undefined;
  ball?: Vec3;
  looseBall?: boolean;
  seconds: number;
  cat?: Traffic;
  ahead?: ReturnType<typeof crossing>;
  landing?: Vec3;
  free?: { id: Person; seconds: number; local?: boolean };
};

// Each speaker has an independent clock, especially while settling
// onto adjacent cushions. A delayed arrival must delay the answer too.
// When someone joins later, the exchange follows the later arrival.
export function sofaClock(frame: Playback, id: Person) {
  'worklet';
  const own = frame.actors[id].elapsed;
  const peer = frame.actors[id === 'alex' ? 'mia' : 'alex'].elapsed;
  return Math.abs(own - peer) < 2 ? own : Math.min(own, peer);
}

export function speakingPerson(scene: Scene, frame: Playback): Person | undefined {
  'worklet';
  if (!scene.topic || scene.night) return;
  const { alex, mia } = frame.actors;
  if (scene.sofaChat) {
    const a = sofaClock(frame, 'alex'),
      m = sofaClock(frame, 'mia');
    if (a > 2.28 && a < 3.97) return 'alex';
    if (m > 4.1 && m < 5.86) return 'mia';
  } else {
    if (alex.clip === 'talk' && alex.elapsed > 0.3 && alex.elapsed < 3.82) return 'alex';
    if (mia.clip === 'talk' && mia.elapsed > 4.1 && mia.elapsed < 7.7) return 'mia';
  }
}

export function beginScene(scene: Scene, from?: Playback): Playback {
  const start = (id: Resident) => {
    const old = from?.actors[id],
      trip = scene.trips[id];
    if (old && scene.continuing?.[id]) return old;
    const state = atRest(trip, id, old?.heading);
    if (trip.carrying) state.sample = clips.take[1] / 60;
    if (old) {
      state.clock = old.clock;
      state.relaxed = old.relaxed;
      state.atCounter = old.atCounter;
      state.spare = old.spare;
      state.lastGesture = old.lastGesture;
      state.priorGesture = old.priorGesture;
      state.nextNotice = old.nextNotice;
      state.pastime = old.pastime;
      state.focus = old.focus;
      state.glance = old.glance;
      state.glanceRate = old.glanceRate;
      state.sample = old.sample;
      state.previous = old.previous;
      state.clip = old.clip;
      state.previousClip = old.previousClip;
      state.fade = old.fade;
    }
    if (trip.rise && old) {
      state.ready = true;
      state.seated = old.seated;
      state.clip = trip.activity;
      state.previousClip = old.clip;
      state.previous = old.sample;
      state.fade = 0;
      state.sample = exitSample(trip, 0).sample;
    }
    const job = trip.errand?.night;
    if ((job?.kind === 'sleep' && job.settled) || job?.kind === 'wake') {
      state.sample = job.kind === 'wake' && old ? old.sample : clips.lie[0] / 60 + 6;
      state.heading = job.station.fixture.front;
      state.clip = 'rest';
      state.fade = 1;
      state.seated = 1;
      state.ready = true;
    }
    return state;
  };
  return {
    actors: { alex: start('alex'), mia: start('mia'), maple: start('maple') },
    request: undefined,
    seconds: 0,
    cat: from?.cat,
    ball: scene.continuing?.maple ? from?.ball : undefined,
    looseBall: scene.continuing?.maple ? from?.looseBall : undefined,
  };
}

// While on furniture, navigate from the reserved landing but render at
// the actual support. The two positions meet before the next walk.
export function residentPoint(trip: Trip, actor: Motion, id: Resident): Vec3 {
  'worklet';
  const support = trip.support,
    p = actor.position;
  if (actor.fridge) return actor.fridge.point;
  const job = trip.errand?.night;
  if (!support || (!actor.elapsed && !actor.seated && !trip.rise) || actor.done) return p;
  if (id !== 'maple' && job && (job.kind === 'sleep' || job.kind === 'wake')) {
    const time = bedPhase(job, actor.elapsed);
    const moves = trip.sit?.climb?.transfers;
    if (time <= 6 && moves?.length) {
      let index = 0;
      while (index + 1 < moves.length && time > moves[index].end) index++;
      const move = moves[index];
      const phase = smooth((time - move.start) / (move.end - move.start));
      const lift = (job.kind === 'sleep' ? 0.026 : 0.034) * Math.sin(phase * Math.PI);
      const height = move.from[1] + (move.to[1] - move.from[1]) * phase;
      return [
        move.from[0] + (move.to[0] - move.from[0]) * phase,
        FLOOR_Y - seatedDrop(id, height) + lift,
        move.from[2] + (move.to[2] - move.from[2]) * phase,
      ];
    }
    const u = Math.min(2, 8 - time) / 8;
    const pose = seatPose(id, job.kind === 'wake' ? 1 - u : u, support[1], trip.sit);
    const edge = facingPoint(p, actor.heading, -pose.travel);
    edge[1] -= pose.drop;
    return edge;
  }
  if (id !== 'maple' && (trip.activity === 'rest' || trip.activity === 'book' || trip.dining)) {
    const [first, last] = trip.activity === 'book' ? clips.book : clips.rest;
    const pose = seatPose(id, (actor.sample * 60 - first) / (last - first), support[1], trip.sit);
    // Pivot around the seat centre, keeping the transfer on the approach axis.
    const point = facingPoint(p, trip.facing, -pose.travel);
    point[1] -= pose.drop;
    return point;
  }
  if (trip.activity !== 'bath') return p;
  const [first, last] = clips.bath;
  const t = (actor.sample * 60 - first) / (last - first);
  const weight = smooth((t - 0.105) * 7) * smooth((0.895 - t) * 7);
  return [p[0] + (support[0] - p[0]) * weight, FLOOR_Y, p[2] + (support[2] - p[2]) * weight];
}

// The foot of the bed is a landing, not a permanent obstacle when
// the other resident has already moved onto the mattress.
function trafficPoint(trip: Trip, actor: Motion) {
  'worklet';
  const night = trip.errand?.night;
  if (actor.seated === 1 && night && trip.support) return residentPoint(trip, actor, night.person);
  return actor.fridge?.point ?? actor.position;
}

// Re-route just the blocked resident. The other two retain their gestures,
// including an open book on a lap or a ball already on its return flight.
export function avoidOccupant(floor: Floor, scene: Scene, playback: Playback, id: Resident, cat: Vec3) {
  const result = rerouteResident(floor, scene, playback, id, cat);
  const trip = result.scene.trips[id];
  if (
    id === 'maple' ||
    !sharedTask(scene.trips.alex.errand, scene.trips.mia.errand) ||
    trip.activity === trip.errand?.stop[1]
  )
    return result;
  // The other diner may already be standing at the chair. Release both
  // reservations if there is no replacement place at the selected object.
  const trips = { ...result.scene.trips };
  const actors = { ...result.playback.actors };
  for (const person of ['alex', 'mia'] as const) {
    const actor = actors[person];
    const p = actor.position;
    trips[person] = { path: [p], goal: p, facing: actor.heading, activity: 'wait', errand: trips[person].errand };
    actors[person] = { ...actor, next: 1, ready: true, walk: undefined, turn: undefined, speed: 0, waiting: 0 };
  }
  return {
    scene: { ...result.scene, trips, sofaChat: false, topic: undefined },
    playback: { ...result.playback, actors, request: undefined },
  };
}

function rerouteResident(floor: Floor, scene: Scene, playback: Playback, id: Resident, cat: Vec3) {
  const state = playback.actors[id];
  const others = residents.filter((i) => i !== id).map((i) => trafficPoint(scene.trips[i], playback.actors[i]));
  const trip = scene.trips[id];
  const neighbors = [cat, ...others];
  for (const peer of residents) {
    const reach = peer !== id && fridgeStepPoint(scene.trips[peer]);
    if (reach) neighbors.push(reach);
    if (peer !== id && scene.trips[peer].sit) neighbors.push(scene.trips[peer].support!);
  }
  if (playback.landing) neighbors.push(playback.landing);
  const occupied = seatTaken(trip, cat, playback.actors.maple.position, playback.landing, strolling(playback.cat));
  // A cat in mid-air needs its landing kept free, not the cushion below it.
  const seated = playback.landing ? [playback.landing, ...neighbors.slice(1, -1)] : neighbors;
  const replacement = occupied ? anotherSeat(floor, id, trip, state.position, seated) : undefined;
  const planned = replacement ?? trip;
  if (playback.ahead && !occupied) {
    const { index, point } = playback.ahead;
    neighbors[index] = point;
    if (index === 0) neighbors.push([...point]);
  }
  const reroute = (from: Vec3) => {
    const path = detour(floor, id, planned, from, neighbors);
    if (!path) return path;
    // Once walkers have actually stopped nose to nose, a longer
    // route can be the only way out of a single-file room.
    if (settledCat(playback.cat) || (!playback.ahead && Math.hypot(cat[0] - from[0], cat[2] - from[2]) > 1.3))
      return path;
    // A predicted crossing is short-lived. Brake instead of abandoning
    // this corridor for a much longer route through another room.
    const length = (route: Vec3[]) =>
      route.reduce((d, p, i) => (i ? d + Math.hypot(p[0] - route[i - 1][0], p[2] - route[i - 1][2]) : 0), 0);
    return length(path) <= length([from, ...planned.path.slice(state.next)]) + 2.5 ? path : undefined;
  };
  const redirected =
    state.walk && (!occupied || replacement) && redirectWalk({ ...trip, facing: planned.facing }, state.walk, reroute);
  if (playback.ahead || occupied) {
    let candidate = planned;
    const actor = { ...state, checkIn: 0.55 };
    if (redirected) {
      candidate = { ...planned, path: redirected.path };
      actor.walk = redirected.walk;
    } else if (occupied || (!state.speed && !state.turn && !state.walk?.settle)) {
      const path = occupied ? replacement?.path : reroute(state.position);
      if (path || occupied) {
        candidate = path
          ? { ...planned, path }
          : {
              ...trip,
              path: [state.position],
              goal: state.position,
              activity: trip.errand?.task ? 'wait' : 'look',
              errand: trip.errand?.night ? { ...trip.errand, night: undefined } : trip.errand,
              support: undefined,
              sit: undefined,
              facing: state.heading,
            };
        actor.next = 1;
        actor.ready = false;
        actor.walk = undefined;
        actor.turn = undefined;
      }
    }
    const trips = { ...scene.trips, [id]: candidate };
    const separate =
      scene.sofaChat && occupied && (!replacement || replacement.sit?.sofa.some((v, i) => v !== trip.sit?.sofa[i]));
    return {
      scene: separate ? { ...scene, trips, sofaChat: false, topic: undefined } : { ...scene, trips },
      playback: {
        ...playback,
        request: undefined,
        ahead: undefined,
        landing: undefined,
        actors: { ...playback.actors, [id]: actor },
      },
    };
  }
  let path = reroute(state.position);
  const peerId = id === 'alex' ? 'mia' : 'alex';
  const peerState = playback.actors[peerId];
  // If they have already met on the approach, face each other here.
  // Don't pull either of them through the other to reach the original
  // marks. The embrace needs its full clearance, so omit it here.
  if (
    trip.activity === 'talk' &&
    scene.trips[peerId].activity === 'talk' &&
    peerState.ready &&
    Math.hypot(state.position[0] - peerState.position[0], state.position[2] - peerState.position[2]) < 1.45
  ) {
    const trips = { ...scene.trips },
      actors = { ...playback.actors };
    for (const key of [id, peerId] as const) {
      const current = actors[key],
        p = current.position,
        q = key === id ? peerState.position : state.position;
      trips[key] = { ...trips[key], goal: p, path: [p], facing: Math.atan2(q[0] - p[0], q[2] - p[2]), embrace: false };
      actors[key] = { ...current, walk: undefined, ready: false, next: 1, speed: 0, waiting: 0 };
    }
    return { scene: { ...scene, trips }, playback: { ...playback, request: undefined, actors } };
  }
  const dog = playback.actors.maple;
  const pet = scene.trips.maple;
  if (
    id !== 'maple' &&
    pet.activity !== 'fetch' &&
    Math.hypot(dog.position[0] - state.position[0], dog.position[2] - state.position[2]) < 0.76
  ) {
    const aside = clearDogLane(floor, trip, state.position, state.next, dog.position, peerState.position, cat);
    if (aside) {
      const step = { ...pet, path: aside, goal: aside.at(-1)!, activity: 'sniff' as const };
      return {
        scene: { ...scene, trips: { ...scene.trips, maple: step } },
        playback: {
          ...playback,
          request: undefined,
          actors: {
            ...playback.actors,
            maple: { ...atRest(step, 'maple', dog.heading), previous: dog.sample, fade: 0 },
            [id]: { ...state, waiting: -0.8 },
          },
        },
      };
    }
  }
  const goal = trip.path.at(-1)!;
  // Water from the clear side of the pot when a pet sits at the
  // original mark. Face the actual plant, within the spout's reach.
  if (
    trip.activity === 'water' &&
    Math.hypot(trip.goal[0] - state.position[0], trip.goal[2] - state.position[2]) < 0.66
  ) {
    const facing = Math.atan2(trip.goal[0] - state.position[0], trip.goal[2] - state.position[2]);
    const step = { ...trip, path: [state.position], facing };
    return {
      scene: { ...scene, trips: { ...scene.trips, [id]: step } },
      playback: {
        ...playback,
        request: undefined,
        actors: {
          ...playback.actors,
          [id]: { ...state, walk: undefined, ready: false, next: 1, speed: 0, waiting: 0 },
        },
      },
    };
  }
  // A photo or a view of the room does not require the exact mark.
  // Never apply that tolerance to a grip, a seat or a night station.
  if (
    !trip.errand?.night &&
    !trip.support &&
    !trip.errand?.spot &&
    ['photo', 'look', 'stretch'].includes(trip.activity) &&
    Math.hypot(goal[0] - state.position[0], goal[2] - state.position[2]) < 0.75
  ) {
    path = [state.position];
  } else if (
    id !== 'maple' &&
    peerState.waiting > 0 &&
    Math.hypot(peerState.position[0] - state.position[0], peerState.position[2] - state.position[2]) < 0.81
  ) {
    path =
      passingPath(
        floor,
        trip,
        state.position,
        scene.trips[peerId],
        peerState.position,
        peerState.next,
        cat,
        playback.actors.maple.position
      ) ?? path;
  }
  const petAtGoal = !path && trip.errand?.spot && Math.hypot(cat[0] - goal[0], cat[2] - goal[2]) < 0.85;
  const actor = { ...state, attempts: state.attempts + 1, waiting: petAtGoal ? -0.8 : 0 };
  const trips = { ...scene.trips };
  const actors = { ...playback.actors, [id]: actor };
  // Something keeps standing where this person wanted to sit down. Take
  // the other end of the sofa, or the nearest free seat.
  const beside = !path && trip.sit && actor.attempts > 1 ? anotherSeat(floor, id, trip, state.position, neighbors) : undefined;
  if (beside) path = beside.path;
  if (path && actor.attempts < 4) {
    trips[id] = { ...(beside ?? trip), path };
    actor.next = 1;
    actor.walk = undefined;
    // Two people facing each other can otherwise choose the same escape
    // route. Give the first one time to turn and clear the blocked lane.
    if (path.length > 1) {
      for (const key of residents) {
        const peer = actors[key];
        if (
          key !== id &&
          peer.waiting > 0 &&
          Math.hypot(peer.position[0] - actor.position[0], peer.position[2] - actor.position[2]) < 0.81
        )
          actors[key] = { ...peer, waiting: -1.5 };
      }
    }
  } else if (actor.attempts >= 4) {
    // A player can park the cat indefinitely at a door. Don't pretend to
    // use unreachable furniture or wait forever for a partner to arrive.
    actor.next = 1;
    actor.walk = undefined;
    trips[id] = {
      ...trip,
      path: [state.position],
      support: undefined,
      sit: undefined,
      activity: id === 'maple' ? 'sniff' : trip.errand?.task ? 'wait' : 'look',
      errand: trip.errand?.night ? { ...trip.errand, night: undefined } : trip.errand,
    };
    if (trip.activity === 'talk') {
      trips.alex = { ...trips.alex, activity: 'look', embrace: false };
      trips.mia = { ...trips.mia, activity: 'look', embrace: false };
    }
    if (trip.activity === 'throw' || trip.activity === 'fetch') {
      trips.mia = { ...trips.mia, activity: 'look' };
      trips.maple = { ...trips.maple, activity: 'bow' };
    }
  }
  return {
    scene: { ...scene, trips, sofaChat: scene.sofaChat && !!trips.alex.sit && !!trips.mia.sit },
    playback: { ...playback, request: undefined, actors },
  };
}

// The eat clip is symmetric at the plate. Keep the spoon in the hand
// between bites and come back through the same poses for the second one.
// Food is consumed on each lift, independent of the direction of playback.
export function mealTiming(trip: Trip, elapsed: number) {
  'worklet';
  if (trip.dining && trip.sit) elapsed = Math.max(0, elapsed - 2.7);
  const second = trip.secondDiner;
  const reach = second ? 1.27 : 1.12;
  const lips = second ? 2.46 : 2.13;
  const lower = lips + (second ? 0.48 : 0.37);
  const plate = lower + (second ? 1.05 : 1.26);
  const firstBite = smooth((elapsed - reach) / (lips - reach));
  if (trip.errand?.taste && elapsed >= plate) {
    const exit = Math.min(1, (elapsed - plate) / 1.25);
    return { phase: 0.82 + 0.18 * exit, eaten: 1, pause: 0, done: exit >= 1 };
  }
  const lift = plate + (second ? 2.21 : 1.54);
  const again = lift + (second ? 1.08 : 1.17);
  const release = again + (second ? 0.34 : 0.47);
  const down = release + (second ? 1.23 : 1.07);
  const end = down + 1.21;
  const t = elapsed;
  let phase = 0;
  if (t < reach) phase = (0.18 * t) / reach;
  else if (t < lips) phase = 0.18 + (0.25 * (t - reach)) / (lips - reach);
  else if (t < lower) phase = 0.43 + (0.14 * (t - lips)) / (lower - lips);
  else if (t < plate) phase = 0.57 + (0.25 * (t - lower)) / (plate - lower);
  else if (t < lift) phase = 0.82;
  else if (t < again) phase = 0.82 - (0.25 * (t - lift)) / (again - lift);
  else if (t < release) phase = 0.57 - (0.14 * (t - again)) / (release - again);
  else if (t < down) phase = 0.43 - (0.25 * (t - release)) / (down - release);
  else if (t < end) phase = (0.18 * (end - t)) / (end - down);
  const eaten = trip.errand?.taste ? firstBite : 0.48 * firstBite + 0.52 * smooth((t - lift) / (again - lift));
  const pause = smooth((t - plate) / (lift - plate));
  return { phase, eaten, pause, done: t >= end };
}

function extraSeconds(action: Trip['activity']) {
  'worklet';
  if (action === 'work') return 13;
  if (action === 'book') return 12;
  if (action === 'nap') return 9;
  return action === 'read' || action === 'sketch' || action === 'sweep' ? 5 : 0;
}

// The last quarter of the clip returns from the cushion or bath to
// the exact standing mark. Start there even when interrupted mid-entry.
function exitSample(trip: Trip, elapsed: number) {
  'worklet';
  const [first, last] = trip.activity === 'bath' ? clips.bath : clips.rest;
  const left = Math.max(0, (trip.rise ?? 0) - elapsed / 4.8);
  return { sample: (last - left * (last - first)) / 60, done: !left };
}

function sampleFrame(trip: Trip, elapsed: number, night: boolean, id: Resident) {
  'worklet';
  if (trip.rise) return exitSample(trip, elapsed);
  const action = trip.activity;
  const job = trip.errand?.night;
  if (job) {
    if (job.kind === 'sleep' || job.kind === 'wake') {
      const time = bedPhase(job, elapsed);
      if (job.kind === 'sleep' && job.nap && elapsed >= 8 + job.nap) {
        const sample = time < 6 ? clips.wake[0] / 60 + time : clips.rest[1] / 60 - (8 - time);
        return { sample, done: time >= 8 };
      }
      if (job.kind === 'wake') {
        const sample = time < 6 ? clips.wake[0] / 60 + time : clips.rest[1] / 60 - (8 - time);
        return { sample, done: elapsed >= job.duration };
      }
      const sample =
        time >= 6 ? clips.rest[0] / 60 + (8 - time) : clips.lie[0] / 60 + 6 + (time > 0 ? -time : -time % 4);
      return { sample, done: false };
    }
    return { sample: 0, done: elapsed >= job.duration };
  }
  const hold = clips.take[1] / 60;
  if (action === 'eat' && trip.dining && trip.sit) {
    // Let both diners settle and finish two bites before rising. The
    // seated loop drives the pelvis, with independent spoon timing.
    const u = elapsed < 2 ? elapsed : elapsed < 14 ? 2 + (elapsed - 2) / 3 : elapsed - 8;
    return { sample: elapsed >= 16 ? 0 : clips.rest[0] / 60 + u, done: elapsed >= 16 };
  }
  if (action === 'eat') {
    const { phase, done } = mealTiming(trip, elapsed);
    const [start, end] = clips.eat;
    return { sample: done ? 0 : (start + (end - start) * phase) / 60, done };
  }
  if (action === 'wait' || (trip.carrying && (action === 'look' || action === 'stretch' || action === 'jump')))
    return { sample: trip.carrying ? hold : id === 'maple' ? elapsed % 3 : 0, done: elapsed > 0.2 };
  if (action === 'look' && id !== 'maple')
    return {
      sample: trip.errand?.task?.action === 'tree' ? elapsed % 3 : 0,
      done: elapsed >= (id === 'alex' ? 2.8 : 2.16) + (trip.errand?.extra ?? 0),
    };
  if (action === 'shelf' && trip.errand?.task?.action === 'play') {
    // Settle into the low pickup crouch, then stand back up after play.
    const crouch = smooth(Math.min(elapsed, 5 - elapsed) / 1.05);
    return { sample: (clips.lower[0] + 49 * crouch) / 60, done: elapsed >= 5 };
  }
  const pickup = action === 'take' || action === 'put';
  const low = trip.errand?.spot && trip.errand.spot.point[1] < 0.77 && trip.errand.item !== 'Broom';
  const clip = pickup
    ? low
      ? 'lower'
      : 'take'
    : action === 'tidy'
      ? 'cook'
      : action === 'fetch'
        ? 'throw'
        : action === 'talk' && trip.wave
          ? 'talkWave'
          : action;
  const [start, end] = clips[clip];
  const duration = (end - start) / 60;
  const pace = id === 'mia' && (action === 'stretch' || action === 'photo' || action === 'water') ? 1.08 : 1;
  let time = pickup ? elapsed * (low ? 1 : 1.5) : elapsed * pace;
  if (action === 'coffee') {
    // Approach and put down at a comfortable speed. A sip lasts less
    // than a second even though the middle of the source clip lasts two.
    const sip = id === 'mia' ? 0.63 : 0.91;
    const lift = id === 'mia' ? 1.12 : 1.29;
    if (time < lift) time /= lift;
    else if (time < lift + sip) time = 1 + (2 * (time - lift)) / sip;
    else time = 3 + (time - lift - sip) / 1.32;
  }
  // Only extend the active middle. A reader sits and stands once. People
  // don't keep putting down and picking up their laptop on every loop.
  const extra = extraSeconds(action) + (trip.errand?.extra ?? 0);
  if (night && (action === 'rest' || action === 'nap') && time > 3) time = 4 - Math.cos((time - 3) * 1.6);
  else if (extra) {
    const edge = duration * 0.25;
    if (time >= duration - edge + extra) time -= extra;
    else if (time > edge) {
      const progress = (time - edge) / (duration - 2 * edge + extra);
      // Keep typing, sketching and scanning the page during a long
      // session. Three passes join with zero velocity at each reversal.
      const repeat =
        action === 'shelf' || action === 'work' || action === 'read' || action === 'sketch' || action === 'book';
      const fraction = repeat ? 0.5 - 0.5 * Math.cos(3 * Math.PI * progress) : progress;
      time = edge + (duration - 2 * edge) * fraction;
    }
  }
  if (action === 'talk' && trip.embrace && time >= duration) {
    const hug = (clips.hug[1] - clips.hug[0]) / 60;
    const done = time >= duration + hug;
    return { sample: done ? 0 : clips.hug[0] / 60 + time - duration, done };
  }
  const done = time >= duration;
  let sample = action === 'put' ? end / 60 - time : start / 60 + time;
  if (action === 'fetch') sample = elapsed % 3;
  if (done)
    sample =
      action === 'take' || (trip.carrying && action !== 'put') ? hold : id === 'maple' ? (time - duration) % 3 : 0;
  return { sample, done };
}

// A full cup or plate needs a calmer stride, especially entering bends.
// Keep the speed used to predict crossings in step with the walker.
function approachPace(trip: Trip, id: Person) {
  'worklet';
  const base = baseWalkSpeed(id) * (trip.paceScale ?? 1);
  const item = trip.errand?.item;
  const careful = trip.carrying && (item === 'Mug' || item === 'Bowl' || item === 'PlateA' || item === 'PlateB');
  return careful ? base * 0.91 : base;
}

function advanceResident(
  state: Motion,
  trip: Trip,
  id: Resident,
  dt: number,
  others: Vec3[],
  cat: Vec3,
  partnerReady: boolean,
  partnerTravelling: boolean,
  scene: Scene,
  yielding: boolean,
  fall?: LeafFall
): Motion {
  'worklet';
  const dog = id === 'maple';
  const night = scene.night;
  let {
    position,
    heading,
    next,
    elapsed,
    extension,
    phase,
    speed,
    waiting,
    previous,
    fade,
    ready,
    done,
    walk,
    turn,
    previousClip,
  } = state;
  let walking = false,
    clip = 'idle';
  let bend = 0;
  let preview = 0;
  let sample = trip.carrying ? clips.take[1] / 60 : 0;
  let seated = 0,
    brace = 0;
  let feet: Feet | undefined;
  let fridge: Motion['fridge'];
  const target = yielding ? undefined : trip.path[next];
  if (!dog && target && !walk) walk = planWalk(trip, next - 1, heading, id);
  let facing = yielding || trip.activity === 'wait' ? heading : trip.facing;
  if (target)
    facing = walk
      ? walk.distance
        ? heading
        : walk.marks[0].yaw
      : Math.atan2(target[0] - position[0], target[2] - position[2]);
  else if (!yielding && trip.activity === 'greet') facing = Math.atan2(cat[0] - position[0], cat[2] - position[2]);
  const delta = angleDelta(facing - heading);
  if (dog) heading += Math.max(-dt * 5, Math.min(dt * 5, delta));
  else if (!turn && !ready && Math.abs(delta) > 0.015) {
    // Split reversals to keep the feet from crossing. Lead with the foot
    // on the inside of the turn, then bring the trailing foot alongside.
    turn = { start: heading, angle: delta, t: 0, preview: state.preview };
  }
  if (!dog && turn) {
    const t = Math.min(1, turn.t + dt / turnDuration(turn.angle));
    turn = { ...turn, t };
    const progress = turnProgress(turn);
    heading = turn.start + progress.yaw;
    feet = turnFeet(id, turn, progress);
    phase = progress.sample;
    clip = 'turn';
    speed = 0;
    if (t >= 1) turn = undefined;
  } else if (target) {
    const close = walk?.close;
    const dx = target[0] - position[0],
      dz = target[2] - position[2];
    const left = Math.hypot(dx, dz);
    let room = Infinity;
    for (const other of others) {
      const x = other[0] - position[0],
        z = other[2] - position[2];
      const clearance = other === cat ? 0.59 : 0.64;
      const towards = x * dx + z * dz;
      const distance2 = x * x + z * z;
      if (towards <= 0 || distance2 > 1.25 || !left) continue;
      const along = towards / left;
      const inside = clearance * clearance - (distance2 - along * along);
      if (inside > 0) room = Math.min(room, along - Math.sqrt(inside));
    }
    // Leave braking distance even when the predicted detour is blocked.
    // The short range check still handles a pet suddenly landing nearby.
    const safe = Math.max(0, Math.sqrt(4.8 * Math.max(0, room)) - dt * 2.4);
    const blocked = safe <= 0.001;
    waiting = blocked ? waiting + dt : 0;
    if (dog) {
      speed = blocked || Math.abs(delta) > 0.84 ? 0 : Math.min(safe, 0.94, speed + dt * 2.4);
      const step = Math.min(speed * dt, left);
      if (step > 0) {
        position = [position[0] + (dx * step) / left, FLOOR_Y, position[2] + (dz * step) / left];
        phase = (phase + step / 0.3038) % 1;
        walking = true;
      }
      if (step >= left) next++;
    } else if (walk && walk.length > 0) {
      const remaining = walk.length - walk.distance;
      // Keep short alternating steps at a walk through the transition
      // from a single transfer to a normal stride.
      const straight = Math.min(approachPace(trip, id), 0.51 + 0.33 * smooth((walk.length - 0.39) / 0.48));
      const curve = smooth((Math.abs(state.bend ?? 0) - 0.25) / 0.64);
      const pace = close?.pace ?? Math.max(speed - 1.6 * dt, straight - 0.18 * curve);
      // Integrate the braking envelope over the frame, including a stop
      // at a corner which could not be rounded without hitting furniture.
      const settle = walk.distance === 0 ? 0 : Math.max(0, Math.min(1, walk.settle + (blocked ? dt : -dt) / 0.6));
      const braking = blocked || settle > 0;
      const acceleration = close?.acceleration ?? 2.4;
      const dv = acceleration * dt;
      const brake = Math.sqrt(2 * acceleration * remaining);
      const v = braking ? 0 : Math.min(pace, safe, speed + dv, Math.max(0, brake - dv));
      const step = braking ? 0 : Math.min(remaining, 0.5 * (speed + v) * dt);
      speed = v;
      const arrived = remaining - step < 1e-8 || (!braking && brake <= dv);
      walk = { ...walk, settle, distance: arrived ? walk.length : walk.distance + step };
      const pose = walkPose(trip, id, walk);
      position = pose.position;
      heading += angleDelta(pose.heading - heading);
      feet = pose.feet;
      phase = pose.phase;
      bend = pose.bend;
      preview = pose.preview;
      next = arrived ? walk.end + 1 : pose.next;
      walking = !braking;
      if (arrived) {
        speed = 0;
        walk = undefined;
      }
    } else {
      next++;
      walk = undefined;
    }
    if (walking) {
      clip = close ? 'turn' : trip.carrying ? 'carry' : 'walk';
      sample = (trip.carrying ? clips.carry[0] : clips.walk[0]) / 60 + phase;
    }
  } else if (!yielding) {
    speed = 0;
    // An interrupted sitter turns back toward the landing during the rise.
    if (!dog) heading += trip.rise ? (delta * dt) / Math.max(dt, 0.3 - elapsed) : delta;
    if (!dog || Math.abs(delta) < 0.15) ready = true;
    if (ready && partnerReady) {
      // Sit down first, then wait with the meal for someone on their way.
      const waitToEat = trip.dining && partnerTravelling && elapsed >= 2.5 && elapsed < 2.7;
      if (!waitToEat) elapsed += dt;
      // When one route is much longer, stay with the open book, desk
      // or bath. Insert whole cycles in the active middle, matching both
      // time and velocity at the join. Keep the real clock for handoffs.
      const action = trip.activity;
      let local = elapsed;
      if (
        !night &&
        !trip.errand?.night &&
        (action === 'book' ||
          action === 'cook' ||
          action === 'work' ||
          action === 'read' ||
          action === 'sketch' ||
          action === 'phone' ||
          action === 'bath' ||
          action === 'rest')
      ) {
        const [start, end] = clips[action];
        const middle = ((end - start) / 60 + extraSeconds(action)) / 2;
        const cycle = id === 'alex' ? 5.2 : 4.7;
        if (partnerTravelling && !done && elapsed - extension >= middle) extension += cycle;
        local = elapsed - extension;
        if (extension && local < middle)
          local = middle + (Math.sin(((local - middle) * 2 * Math.PI) / cycle) * cycle) / (2 * Math.PI);
      }
      const stepIn = (action === 'take' || action === 'put') && trip.errand?.spot?.stepIn;
      const timing = stepIn ? fridgeTiming(stepIn, action === 'take', elapsed) : undefined;
      const frame = sampleFrame(trip, timing?.pickup ?? local, night, id);
      sample = frame.sample;
      done = timing ? elapsed >= timing.duration : frame.done;
      if (!dog && stepIn && timing && !done) {
        const w = smooth(timing.step);
        fridge = { ...timing, point: facingPoint(position, heading, stepIn.forward * w, stepIn.side * w) };
        if (w > 0 && (w < 1 || stepIn.lean)) feet = fridgeFeet(id, stepIn, timing);
      }
      if (!done) clip = trip.activity === 'talk' && elapsed >= 8 ? 'hug' : trip.activity;
      if (!dog && !done && trip.support && (trip.activity === 'book' || trip.activity === 'rest' || trip.dining)) {
        const [start, end] = trip.activity === 'book' ? clips.book : clips.rest;
        if (trip.sit?.facing !== undefined && !trip.rise) {
          // The reading clip loops in the middle. Turn once after sitting
          // down and once before rising, even when the stay is extended.
          const duration = (end - start) / 60;
          const stay = trip.dining ? 16 : duration + extraSeconds(action) + (trip.errand?.extra ?? 0);
          const pivot = smooth((Math.min(local, stay - local) - (1.65 / 8) * duration) / 0.94);
          heading += angleDelta(trip.sit.facing - heading) * pivot;
        }
        const job = trip.errand?.night;
        const time = job ? bedPhase(job, elapsed) : 8;
        if (job?.kind === 'wake' || job?.kind === 'sleep') {
          const front = job.station.fixture.front;
          const facingAtRim = front + (trip.facing - front) * smooth((time - 3.16) / 1.21);
          heading = state.heading + angleDelta(facingAtRim - state.heading);
        }
        if (time < 6) seated = 1;
        else {
          const t = (sample * 60 - start) / (end - start);
          const pose = seatPose(id, t, trip.support[1], trip.sit);
          feet = pose.feet;
          seated = pose.down;
          brace = pose.brace;
        }
      }
    }
  }
  const free = !dog && (clip === 'idle' || clip === 'wait' || clip === 'look');
  if (clip === 'turn') {
    // Both pivots and close approaches transfer weight between two
    // supports. Keep the carrying pose on that same footfall clock.
    const range = trip.carrying ? clips.turnCarry : clips.turn;
    sample = (range[0] + (range[1] - range[0]) * phase) / 60;
  }
  const holding = trip.activity === 'take' ? done : trip.carrying && !(trip.activity === 'put' && done);
  const clock = state.clock + dt;
  // Keep the small head motion running through consecutive stops. The
  // grip pose and the visual turn towards a prop own the head when carrying.
  if (free && !holding) {
    const [start, end] = clips.look;
    sample = start / 60 + ((clock * (id === 'alex' ? 0.79 : 0.91)) % ((end - start) / 60));
  }
  if (clip !== state.clip || ready !== state.ready || done !== state.done) {
    // Reverse the same pair in place. A new scene can introduce a third
    // clip immediately after a pickup, already at the shared grip pose.
    const reversing = clip === state.previousClip;
    if (reversing || state.fade >= 1 || state.clip !== 'idle' || !ready) {
      previous = state.sample;
      previousClip = state.clip;
      fade = reversing ? 1 - state.fade : 0;
    }
  }
  const strideBlend = clip === 'walk' || clip === 'carry' || previousClip === 'walk' || previousClip === 'carry';
  const pivotBlend = clip === 'turn' || previousClip === 'turn';
  if (!dog && (strideBlend || pivotBlend) && fade < 1 && !walk?.settle && !state.walk?.settle) {
    // At full extension a linear drop of the pelvis bends the knee
    // abruptly. Recover time from the displayed smoothstep weight,
    // so an interrupted blend can still reverse from its visible pose.
    const time = 0.5 - Math.sin(Math.asin(1 - 2 * fade) / 3);
    fade = smooth(time + dt / (strideBlend ? 0.26 : 0.21));
  } else fade = Math.min(1, fade + dt / 0.21);
  if (!feet && !dog && fade < 1 && (previousClip === 'walk' || previousClip === 'carry'))
    feet = turnFeet(id, { start: heading, angle: 0, t: 0 });
  // Keep the focus of attention through short planning boundaries. A
  // nearby pet draws the eyes down, a moving partner draws them sideways.
  // An adjustment at the face travels much farther than a nod. Keep
  // updating the hand until idleGesture has finished releasing it.
  const release = state.pastime ? 0.69 : 0.29;
  const relaxed = Math.max(0, Math.min(1, state.relaxed + (free ? dt / 0.53 : -dt / release)));
  // Keep the elbows in after setting things down. A change of errand
  // can happen partway through a gesture, while still beside the counter.
  const close = (trip.errand?.spot || trip.shelfEdge) && done;
  const atCounter = Math.max(0, Math.min(1, state.atCounter + (close ? dt : -dt) / 0.46));
  const focus =
    !dog && (free || walking || state.focus.warning > 0)
      ? observe(state.focus, id, position, heading, others, dt, scene.sight, fall)
      : state.focus;
  // Losing sight of a pet resets focus.age. Do not replay a fresh
  // glance towards its old position. Carry the visible weight through
  // the stop until the quiet pose or the next activity takes over.
  const watching = (clip === 'walk' || clip === 'carry') && focus.index >= 0;
  const attention = focus.warning ? 0.68 : 0.34 * smooth((1.74 - focus.age) / 0.65);
  const goal = watching ? attention * (1 - smooth(Math.max(Math.abs(bend), Math.abs(preview)))) : 0;
  // Exact critically damped response. Preserve velocity as well as
  // direction when the resident stops or looks around the next corner.
  const rate = free ? 10 : 14;
  const decay = Math.exp(-rate * dt);
  const change = dt * (state.glanceRate + rate * (state.glance - goal));
  const glance = goal + (state.glance - goal + change) * decay;
  const glanceRate = (state.glanceRate - rate * change) * decay;
  const available = free && !turn && (!trip.errand?.night || (!seated && (done || !elapsed)));
  const idle = dog
    ? idleHands()
    : idleGesture(state, focus, id, clock, dt, available, !!holding, !!scene.inventory?.nightwear?.[id]);
  return {
    ...idle,
    focus,
    glance,
    glanceRate,
    position,
    heading,
    next,
    elapsed,
    extension,
    clock,
    relaxed,
    atCounter,
    phase,
    bend,
    preview,
    speed,
    waiting,
    spareTime: done ? state.spareTime + dt : 0,
    sample,
    previous,
    fade,
    walking,
    ready,
    done,
    walk,
    turn,
    feet,
    fridge,
    seated,
    brace,
    clip,
    previousClip,
    attempts: state.attempts,
    checkIn: Math.max(0, state.checkIn - dt),
  };
}

// The dog waits for the wind-up, chases the bounce, dips to collect the
// ball and turns back with it. Both actors and the ball use the same clock.
function fetchBall(frame: Playback, scene: Scene, cat: Vec3, last?: Vec3): Vec3 | undefined {
  'worklet';
  const { mia, maple } = frame.actors;
  const t = mia.elapsed;
  if (t <= 0 || (t >= 6 && !frame.looseBall)) return;
  const angle = scene.trips.mia.facing;
  const run = smooth((t - 1.29) / 1.32),
    back = smooth((t - 3.42) / 1.38);
  const turn = smooth((t - 2.95) / 0.53);
  const at = (d: number, x = 0) => {
    'worklet';
    return facingPoint(mia.position, angle, d, x);
  };
  const start = scene.trips.maple.path[scene.trips.maple.path.length - 1];
  const target = at(2.46);
  const amount = run - back;
  const p: Vec3 = [start[0] + amount * (target[0] - start[0]), FLOOR_Y, start[2] + amount * (target[2] - start[2])];
  // The cat may cross the lane after release. Finish the flight even if
  // Maple has to stop, and leave the ball on the floor for collection.
  if (t > 1.29 && t < 4.8 && !frame.looseBall) {
    for (const obstacle of [cat, frame.actors.alex.position]) {
      if (Math.hypot(obstacle[0] - p[0], obstacle[2] - p[2]) < 0.58) frame.looseBall = true;
    }
  }
  const dip = smooth((t - 2.45) / 0.33) * smooth((3.14 - t) / 0.32);
  if (frame.looseBall) {
    maple.sample = t % 3;
    if (t >= 2.8 && last) return [last[0], Math.max(FLOOR_Y + 0.083, last[1] - 0.06), last[2]];
  } else {
    maple.position = p;
    maple.heading = angle + Math.PI * turn;

    maple.sample =
      dip > 0
        ? clips.sniff[0] / 60 + dip
        : amount > 0 && (run < 1 || back > 0)
          ? clips.walk[0] / 60 + ((((run + back) * 1.56) / 0.3038) % 1)
          : t % 3;
  }
  if (t < 1.2) {
    const release = smooth((t - 0.7) / 0.5);
    const ball = at(0.16 + 0.27 * release, 0.16);
    ball[1] += 0.97 + 0.32 * release;
    const grip = at(0.345);
    const wind = smooth(t / 0.42);
    return [
      grip[0] + (ball[0] - grip[0]) * wind,
      FLOOR_Y + 1.075 + wind * (ball[1] - FLOOR_Y - 1.075),
      grip[2] + (ball[2] - grip[2]) * wind,
    ];
  }
  if (t < 2.8) {
    const u = Math.min(1, (t - 1.2) / 1.04);
    const flight = at(0.43 + 2.35 * u, 0.16 * (1 - u));
    const bounce = Math.max(0, Math.min(1, (t - 2.24) / 0.45));
    flight[1] += 0.083 + 1.21 * (1 - u) + 2.5 * u * (1 - u) + 0.7 * bounce * (1 - bounce);
    return flight;
  }
  const ball = facingPoint(p, maple.heading, 0.315);
  const pass = smooth((t - 4.85) / 0.55);
  const hand = at(0.34, 0.13);
  ball[0] += (hand[0] - ball[0]) * pass;
  ball[2] += (hand[2] - ball[2]) * pass;
  ball[1] += 0.36 - 0.26 * dip + 0.31 * pass;
  const upright = smooth((t - 5.4) / 0.6);
  const grip = at(0.345);
  ball[0] += (grip[0] - ball[0]) * upright;
  ball[1] += (FLOOR_Y + 1.075 - ball[1]) * upright;
  ball[2] += (grip[2] - ball[2]) * upright;
  return ball;
}

// A nearby project must fit in the other person's remaining journey.
// Count the routed distance, including detours around furniture and pets.
function timeAvailable(scene: Scene, actors: Playback['actors'], id: Person) {
  'worklet';
  const peer = id === 'alex' ? 'mia' : 'alex';
  const other = actors[peer];
  const job = scene.trips[peer];
  const own = scene.trips[id];
  if (
    !actors[id].done ||
    other.done ||
    (job.errand?.personal && !actors[id].spareTime) ||
    own.activity === 'take' ||
    (own.carrying && own.activity !== 'put')
  )
    return 0;
  let d = 0,
    p = other.position;
  for (let i = other.next; i < job.path.length; i++) {
    const q = job.path[i];
    d += Math.hypot(q[0] - p[0], q[2] - p[2]);
    p = q;
  }
  const action = job.activity === 'tidy' ? 'cook' : job.activity;
  const duration =
    job.errand?.night?.duration ??
    (action === 'put' || action === 'take'
      ? job.errand?.spot?.stepIn
        ? fridgeTiming(job.errand.spot.stepIn, action === 'take', 0).duration
        : 2
      : action === 'wait' || action === 'fetch'
        ? 0
        : (clips[action][1] - clips[action][0]) / 60 + extraSeconds(action));
  return d / approachPace(job, peer) + Math.max(0, duration + other.extension - other.elapsed);
}

export function advanceScene(
  scene: Scene,
  state: Playback,
  seconds: number,
  cat: Vec3,
  fall?: LeafFall,
  catLanding?: Vec3
): Playback {
  'worklet';
  // JS can still be applying a furniture edit when a job ends. Keep the
  // other resident's stride and both idle gestures running while we wait.
  // Never walk past a requested detour or start a new job on this thread.
  if (seconds <= 0 || (state.request && (state.request !== 'next' || scene.night))) return state;
  const dt = Math.min(0.067, seconds);
  const { trips, night } = scene;
  const actors = { ...state.actors };
  // Separate orders start when each person arrives.
  const solo = (['alex', 'mia'] as const).some((id) => {
    const task = trips[id].errand?.task;
    return !!task && task.person !== 'both';
  });
  const paired =
    !solo &&
    (scene.sofaChat ||
      (trips.alex.activity === 'eat' && trips.mia.activity === 'eat') ||
      (trips.alex.activity === 'talk' && trips.mia.activity === 'talk'));
  const play = trips.mia.activity === 'throw' && trips.maple.activity === 'fetch';
  const partnersReady = !paired || (actors.alex.ready && actors.mia.ready);
  const playing = !play || (actors.mia.ready && actors.maple.ready);
  let request: Playback['request'];
  const tracked = trackedCat(state.cat, cat, dt);
  let ahead: Playback['ahead'];
  for (const id of residents) {
    const first = trips[id].yieldTo;
    const leader = first && actors[first];
    const origin = first && (trips[id].yieldFrom ?? trips[first].path[0]);
    const cleared =
      origin &&
      leader &&
      !trips[id].sit &&
      trips[id].activity !== 'serve' &&
      Math.hypot(leader.position[0] - origin[0], leader.position[2] - origin[2]) >
        Math.max(0.88, Math.hypot(origin[0] - trips[id].path[0][0], origin[2] - trips[id].path[0][2]));
    // Let the leader enter the aisle. Keep the follower's gaze, hands
    // and blend clock live while holding their route at the first step.
    const yielding =
      !!leader &&
      !cleared &&
      !leader.ready &&
      !leader.done &&
      state.seconds < (trips[id].yieldFrom ? 4.3 : 2.6) &&
      !actors[id].walk &&
      !actors[id].turn &&
      actors[id].next === 1 &&
      !actors[id].ready;
    const moving = actors[id];
    if (!yielding && id !== 'maple' && !trips[id].rise && !moving.elapsed && !request) {
      if (
        trips[id].errand?.night?.kind !== 'wake' &&
        seatTaken(trips[id], cat, actors.maple.position, catLanding, strolling(tracked))
      ) {
        // Book the landing when the approach starts, before either
        // walker has committed to the last steps in a narrow aisle.
        request = id;
        continue;
      }
      if (!moving.checkIn && !moving.turn && moving.waiting === 0 && moving.next < trips[id].path.length) {
        const traffic = [tracked];
        for (const key of residents) {
          if (key === id) continue;
          const peer = state.actors[key],
            goal = trips[key].path[peer.next];
          const dx = goal ? goal[0] - peer.position[0] : 0;
          const dz = goal ? goal[2] - peer.position[2] : 0;
          const rate = peer.speed / Math.max(0.01, Math.hypot(dx, dz));
          traffic.push({ point: trafficPoint(trips[key], peer), vx: dx * rate, vz: dz * rate });
        }
        ahead = crossing(trips[id], moving.next, moving.position, traffic, approachPace(trips[id], id));
        if (ahead) request = id;
        actors[id] = { ...moving, checkIn: 0.14 };
      }
    }
    const peers = [cat];
    for (const key of residents)
      if (key !== id) {
        peers.push(trafficPoint(trips[key], actors[key]));
        // Leave space for the whole step towards the open refrigerator.
        const reach = fridgeStepPoint(trips[key]);
        if (reach && !actors[key].done && actors[key].next >= trips[key].path.length - 1) peers.push(reach);
      }
    // Give the second sitter a beat to follow. They can look at each
    // other without performing the same weight transfer in lockstep.
    const peer = id === 'alex' ? 'mia' : 'alex';
    const follow =
      (scene.sofaChat && paired && id === 'mia' && actors.alex.elapsed < 0.34) ||
      (trips[id].secondDiner && paired && state.actors[peer].elapsed < 1.19) ||
      (id === 'maple' && trips.mia.activity === 'wave' && state.actors.mia.elapsed < 0.52);
    const reach = !moving.elapsed && fridgeStepPoint(trips[id]);
    const occupied = reach && peers.some((p) => Math.hypot(p[0] - reach[0], p[2] - reach[2]) < 0.59);
    const together = !occupied && !follow && (id === 'maple' || partnersReady) && (id === 'alex' || playing);
    const invited = id !== 'maple' && trips[id].dining && trips[peer].errand?.task;
    const joining =
      !!invited &&
      invited.action === 'dine' &&
      invited.targetId === trips[id].errand?.task?.targetId &&
      !!trips[peer].dining &&
      !state.actors[peer].ready;
    const travelling =
      !trips[id].dining &&
      id !== 'maple' &&
      !paired &&
      (!trips[id].errand?.nextJob || trips[id].activity === 'book') &&
      (!trips[peer].errand?.personal || trips[id].activity === 'work') &&
      moving.elapsed < 32 &&
      (!state.actors[peer].ready || (trips[id].activity === 'cook' && !!trips.mia.errand?.nextJob));
    const motion = advanceResident(
      actors[id],
      trips[id],
      id,
      dt,
      peers,
      cat,
      together,
      travelling || joining,
      scene,
      yielding,
      fall
    );
    // A final look around the room is optional when a partner has
    // finished collecting the dishes. Finish the walk and glance before
    // releasing the shared cleanup job.
    if (
      id !== 'maple' &&
      trips[id].activity === 'look' &&
      !trips[id].errand?.nextJob &&
      !trips[id].carrying &&
      moving.elapsed > 0.66 &&
      trips[peer].activity === 'take' &&
      state.actors[peer].spareTime > 4 &&
      !trips[peer].errand?.nextJob
    )
      motion.done = true;
    actors[id] = motion;
    if (!request && motion.waiting > (id === 'maple' ? 0.7 : id === 'mia' ? 0.88 : 1.2)) request = id;
  }
  const time = state.seconds + dt;
  const nextJob = (actors.alex.done && trips.alex.errand?.nextJob) || (actors.mia.done && trips.mia.errand?.nextJob);
  // A thrown ball and the dog's catch share the current playback frame.
  // Don't rebuild it in mid-flight just because the other job ended.
  const inFlight = play && actors.mia.elapsed > 0 && !actors.mia.done;
  // An independent sniff or nap can end when the people leave. Only
  // wait for the dog's part of a shared activity.
  const finished =
    actors.alex.done &&
    actors.mia.done &&
    (actors.maple.done ||
      (scene.independent !== undefined && !play && Math.min(actors.alex.spareTime, actors.mia.spareTime) > 2.4));
  // During a night command a sleeping partner keeps breathing and
  // never signals 'done'. Only the requested residents must finish.
  const calledDone =
    scene.overnight &&
    (['alex', 'mia'] as const).every((id) => {
      const job = trips[id].errand;
      return actors[id].done || (job?.night?.kind === 'sleep' && !job.task);
    });
  // A new order can start at the foot landing even while the other
  // resident is still occupied. Never wait for their independent clock.
  const stoodUp =
    scene.pendingCommand &&
    (['alex', 'mia'] as const).some((id) => {
      const job = trips[id].errand?.night;
      return actors[id].done && !state.actors[id].done && (trips[id].rise || (job?.kind === 'wake' && job.quick));
    });
  if (stoodUp || calledDone || (!request && nextJob && !inFlight) || finished || (!night && time > 75))
    request = 'next';
  const frame: Playback = { actors, request, seconds: time, cat: tracked, ahead, landing: catLanding };
  // Only scheduled scenes have a queue that can accept an extra job.
  // Standalone animated scenes must finish both original clips.
  if (
    !request &&
    scene.independent !== undefined &&
    !night &&
    !scene.overnight &&
    !scene.pendingCommand &&
    !paired &&
    !play &&
    actors.alex.done !== actors.mia.done
  ) {
    const id = actors.alex.done ? 'alex' : 'mia';
    const seconds = timeAvailable(scene, actors, id);
    // Both are returning items. Once the first has put theirs away,
    // a short local activity fits while the other finishes the trip.
    const returning = trips.alex.activity === 'put' && trips.mia.activity === 'put';
    const peer = id === 'mia' ? 'alex' : 'mia';
    const returnTrip = trips[peer].activity === 'photo' && trips[peer].errand?.nextJob?.spot;
    const returningSoon =
      returnTrip &&
      Math.hypot(returnTrip.goal[0] - actors[peer].position[0], returnTrip.goal[2] - actors[peer].position[2]) > 3;
    if (trips[id].activity === 'wait' && trips[id].errand?.task && !trips[id].errand?.nextJob) {
      // There was no place left. Report it now, not when the other one leaves.
      frame.request = 'next';
      frame.free = { id, seconds, local: true };
    } else if (scene.independent && !trips[peer].errand?.personal && seconds > (returning ? 5.2 : 6.1)) {
      frame.request = 'next';
      frame.free = { id, seconds };
    } else if (
      actors[id].spareTime > 2.8 &&
      (seconds > 3 || returningSoon) &&
      !trips[id].errand?.night &&
      !trips[id].errand?.nextJob &&
      !trips[id].support
    ) {
      frame.request = 'next';
      frame.free = { id, seconds, local: true };
    }
  }
  if (play && playing) {
    frame.looseBall = state.looseBall;
    frame.ball = fetchBall(frame, scene, cat, state.ball);
  }
  return frame;
}
