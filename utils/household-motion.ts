import { bedTime, bedSlide, wakeTime } from '@/utils/household-bedtime';
import clips from '@/constants/household-clips.json';
import {
  angleDelta,
  fridgeFeet,
  fridgeTiming,
  planWalk,
  redirectWalk,
  seatedDrop,
  seatPose,
  smooth,
  turnFeet,
  walkPose,
  type Feet,
  type Turn,
  type Walk,
} from '@/utils/household-steps';
import { crossing, seatTaken, trackedCat, type Traffic } from '@/utils/household-traffic';
import {
  anotherSeat,
  detour,
  facingPoint,
  type Floor,
  type Group,
  residents,
  type Scene,
  type Trip,
} from '@/utils/household';
import type { Person, Resident } from '@/utils/household-day';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';

type Pastime = {
  action: 'glasses' | 'cuff' | 'hands' | 'inspect' | 'shoulders';
  time: number;
  duration: number;
  weight: number;
};

function atRest(trip: Trip, heading?: number) {
  return {
    position: trip.path[0],
    heading: heading ?? trip.facing,
    next: 1,
    elapsed: 0,
    extension: 0,
    clock: 0,
    relaxed: 0,
    spare: 0,
    pauses: 0,
    pastime: undefined as Pastime | undefined,
    gaze: 0,
    glanceDown: 0,
    phase: 0.8,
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
  free?: { id: Person; seconds: number };
};

export function beginScene(scene: Scene, from?: Playback): Playback {
  const start = (id: Resident) => {
    const old = from?.actors[id],
      trip = scene.trips[id];
    if (old && scene.continuing?.[id]) return old;
    const state = atRest(trip, old?.heading);
    if (id === 'maple') state.phase = 0;
    if (trip.carrying) state.sample = clips.take[1] / 60;
    if (old) {
      state.clock = old.clock;
      state.relaxed = old.relaxed;
      state.spare = old.spare;
      state.pauses = old.pauses;
      state.pastime = old.pastime;
      state.gaze = old.gaze;
      state.glanceDown = old.glanceDown;
      state.sample = old.sample;
      state.previous = old.previous;
      state.clip = old.clip;
      state.previousClip = old.previousClip;
      state.fade = old.fade;
    }
    const job = trip.errand?.night;
    if ((job?.kind === 'sleep' && job.settled) || job?.kind === 'wake') {
      state.sample = job.kind === 'wake' && old ? old.sample : clips.lie[0] / 60 + 4;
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
  if (!support || (!actor.elapsed && !actor.seated) || actor.done) return p;
  if (id !== 'maple' && job && (job.kind === 'sleep' || job.kind === 'wake')) {
    const u = bedTime(job, actor.elapsed);
    const climb = trip.sit?.climb;
    if (job.kind === 'wake' && climb?.transfers?.length && u >= 2) {
      const time = wakeTime(job, actor.elapsed);
      const moves = climb.transfers;
      const move = moves.find((m) => m.end >= time) ?? moves[moves.length - 1];
      const phase = smooth((time - move.start) / (move.end - move.start));
      const lift = 0.034 * Math.sin(phase * Math.PI);
      const height = move.from[1] + (move.to[1] - move.from[1]) * phase;
      return [
        move.from[0] + (move.to[0] - move.from[0]) * phase,
        FLOOR_Y - seatedDrop(id, height) + lift,
        move.from[2] + (move.to[2] - move.from[2]) * phase,
      ];
    }
    const t = Math.min(2, u) / 8;
    const pose = seatPose(id, job.kind === 'wake' ? 1 - t : t, support[1], trip.sit);
    const edge = facingPoint(p, actor.heading, -pose.travel);
    const w = job.kind === 'sleep' ? bedSlide(u) : 0;
    const lift = 0.015 * Math.sin(w * 2 * Math.PI) ** 2;
    const edgeHeight = climb?.brace?.[1] ?? job.station.fixture.position[1] + 0.58 * job.station.fixture.scale;
    const rim = job.kind === 'wake' && climb?.transfers ? 0 : (support[1] - edgeHeight) * (1 - w) * pose.down;
    return [
      edge[0] + (support[0] - edge[0]) * w,
      FLOOR_Y - pose.drop + lift - rim,
      edge[2] + (support[2] - edge[2]) * w,
    ];
  }
  if (id !== 'maple' && (trip.activity === 'rest' || trip.activity === 'book')) {
    const [first, last] = clips[trip.activity];
    const pose = seatPose(id, (actor.sample * 60 - first) / (last - first), support[1], trip.sit);
    const point = facingPoint(p, actor.heading, -pose.travel);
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
  const state = playback.actors[id];
  const others = residents.filter((i) => i !== id).map((i) => trafficPoint(scene.trips[i], playback.actors[i]));
  const trip = scene.trips[id];
  const neighbors = [cat, ...others];
  for (const peer of residents) {
    if (peer !== id && scene.trips[peer].sit) neighbors.push(scene.trips[peer].support!);
  }
  const occupied = !!trip.sit && [cat, playback.actors.maple.position].some((p) => seatTaken(trip, p));
  const replacement = occupied ? anotherSeat(floor, id, trip, state.position, neighbors) : undefined;
  const planned = replacement ?? trip;
  if (playback.ahead && !occupied) {
    const { index, point } = playback.ahead;
    neighbors[index] = point;
    if (index === 0) neighbors.push([...point]);
  }
  const reroute = (from: Vec3) => detour(floor, id, planned, from, neighbors);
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
              activity: 'look',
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
      playback: { ...playback, request: undefined, ahead: undefined, actors: { ...playback.actors, [id]: actor } },
    };
  }
  const path = reroute(state.position);
  const actor = { ...state, attempts: state.attempts + 1, waiting: 0 };
  const trips = { ...scene.trips };
  const actors = { ...playback.actors, [id]: actor };
  if (path && actor.attempts < 4) {
    trips[id] = { ...trip, path };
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
      activity: id === 'maple' ? 'sniff' : 'look',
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

function sampleFrame(trip: Trip, elapsed: number, night: boolean, id: Resident) {
  'worklet';
  const action = trip.activity;
  const job = trip.errand?.night;
  if (job) {
    if (job.kind === 'sleep' || job.kind === 'wake') {
      const u = bedTime(job, elapsed);
      if (job.kind === 'wake') {
        const time = wakeTime(job, elapsed);
        const sample = time < 6 ? clips.wake[0] / 60 + time : clips.rest[1] / 60 - u;
        return { sample, done: elapsed >= job.duration };
      }
      const sample = u < 2 ? clips.rest[0] / 60 + u : clips.lie[0] / 60 + (u < 6 ? u - 2 : 4 + ((u - 6) % 4));
      return { sample, done: false };
    }
    return { sample: 0, done: elapsed >= job.duration };
  }
  const hold = clips.take[1] / 60;
  if (action === 'eat') {
    const { phase, done } = mealTiming(trip, elapsed);
    const [start, end] = clips.eat;
    return { sample: done ? 0 : (start + (end - start) * phase) / 60, done };
  }
  if (action === 'wait' || (trip.carrying && (action === 'look' || action === 'stretch' || action === 'jump')))
    return { sample: trip.carrying ? hold : id === 'maple' ? elapsed % 3 : 0, done: elapsed > 0.2 };
  if (action === 'look' && id !== 'maple') return { sample: 0, done: elapsed >= (id === 'alex' ? 2.8 : 2.16) };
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

function advanceResident(
  state: Motion,
  trip: Trip,
  id: Resident,
  dt: number,
  others: Vec3[],
  cat: Vec3,
  partnerReady: boolean,
  partnerTravelling: boolean,
  night: boolean
): Motion {
  'worklet';
  const dog = id === 'maple';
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
  let sample = trip.carrying ? clips.take[1] / 60 : 0;
  let seated = 0,
    brace = 0;
  let feet: Feet | undefined;
  let fridge: Motion['fridge'];
  const target = trip.path[next];
  if (!dog && target && !walk) walk = planWalk(trip, next - 1, heading);
  let facing = trip.activity === 'wait' ? heading : trip.facing;
  if (target)
    facing = walk
      ? walk.distance
        ? heading
        : walk.marks[0].yaw
      : Math.atan2(target[0] - position[0], target[2] - position[2]);
  else if (trip.activity === 'greet') facing = Math.atan2(cat[0] - position[0], cat[2] - position[2]);
  const delta = angleDelta(facing - heading);
  if (dog) heading += Math.max(-dt * 5, Math.min(dt * 5, delta));
  else if (!turn && !ready && Math.abs(delta) > 0.015) {
    // Split reversals to keep the feet from crossing. Lead with the foot
    // on the inside of the turn, then bring the trailing foot alongside.
    const pairs = Math.ceil(Math.abs(delta) / (Math.PI / 2));
    turn = { start: heading, angle: delta / pairs, t: 0 };
  }
  if (!dog && turn) {
    const t = Math.min(1, turn.t + dt / (0.29 + 0.51 * Math.abs(turn.angle)));
    turn = { ...turn, t };
    heading = turn.start + turn.angle * smooth(t);
    feet = turnFeet(id, turn);
    const range = trip.carrying ? clips.turnCarry : clips.turn;
    sample = (range[0] + (range[1] - range[0]) * (turn.angle < 0 ? 1 - t : t)) / 60;
    clip = 'turn';
    speed = 0;
    if (t >= 1) turn = undefined;
  } else if (target) {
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
      const pace = id === 'mia' ? 0.79 : 0.82;
      // Integrate the braking envelope over the frame, including a stop
      // at a corner which could not be rounded without hitting furniture.
      const settle = walk.distance === 0 ? 0 : Math.max(0, Math.min(1, walk.settle + (blocked ? dt : -dt) / 0.6));
      const yielding = blocked || settle > 0;
      const brake = Math.sqrt(4.8 * remaining);
      const v = yielding ? 0 : Math.min(pace, safe, speed + 2.4 * dt, Math.max(0, brake - 2.4 * dt));
      const step = yielding ? 0 : Math.min(remaining, 0.5 * (speed + v) * dt);
      speed = v;
      const arrived = remaining - step < 1e-8 || (!yielding && brake <= 2.4 * dt);
      walk = { ...walk, settle, distance: arrived ? walk.length : walk.distance + step };
      const pose = walkPose(trip, id, walk);
      position = pose.position;
      heading += angleDelta(pose.heading - heading);
      feet = pose.feet;
      phase = pose.phase;
      next = arrived ? walk.end + 1 : pose.next;
      walking = !yielding;
      if (arrived) {
        speed = 0;
        walk = undefined;
      }
    } else {
      next++;
      walk = undefined;
    }
    if (walking) {
      clip = trip.carrying ? 'carry' : 'walk';
      sample = (trip.carrying ? clips.carry[0] : clips.walk[0]) / 60 + phase;
    }
  } else {
    speed = 0;
    if (!dog) heading += delta;
    if (!dog || Math.abs(delta) < 0.15) ready = true;
    if (ready && partnerReady) {
      elapsed += dt;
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
      if (!dog && !done && trip.support && (trip.activity === 'book' || trip.activity === 'rest')) {
        const [start, end] = clips[trip.activity];
        const job = trip.errand?.night;
        if (job?.kind === 'wake') {
          const front = job.station.fixture.front;
          const time = wakeTime(job, elapsed);
          heading = front + (trip.facing - front) * smooth((time - 3.16) / 1.21);
        }
        const bed = job ? bedTime(job, elapsed) : 0;
        if (bed >= 2) seated = 1;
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
  fade = Math.min(1, fade + dt / 0.21);
  if (!feet && !dog && fade < 1 && (previousClip === 'walk' || previousClip === 'carry'))
    feet = turnFeet(id, { start: heading, angle: 0, t: 0 });
  // Keep the focus of attention through short planning boundaries. A
  // nearby pet draws the eyes down, a moving partner draws them sideways.
  const clock = state.clock + dt;
  const free = !dog && (clip === 'idle' || clip === 'wait' || clip === 'look');
  const relaxed = Math.max(0, Math.min(1, state.relaxed + (free ? dt / 0.53 : -dt / 0.29)));
  let gaze = state.gaze,
    glanceDown = state.glanceDown;
  if (free) {
    let best = 0,
      yaw = 0,
      pitch = 0;
    for (let i = 0; i < others.length; i++) {
      const dx = others[i][0] - position[0],
        dz = others[i][2] - position[2];
      const d = Math.hypot(dx, dz);
      const angle = angleDelta(Math.atan2(dx, dz) - heading);
      if (Math.abs(angle) > 2.03) continue;
      const person = i === 1;
      const score = (person ? 4.5 : 2.65) - d - 0.31 * Math.abs(angle);
      if (score <= best) continue;
      best = score;
      yaw = Math.max(-1.07, Math.min(1.07, angle));
      pitch = person ? (id === 'alex' ? 0.12 : -0.12) : Math.atan2(1.1, d) * 0.64;
    }
    gaze += (yaw - gaze) * (1 - Math.exp(-4.3 * dt));
    glanceDown += (pitch - glanceDown) * (1 - Math.exp(-3.7 * dt));
  }
  // Short, interruptible gestures need no reservation. Keep their clock
  // across a partner's hand-offs, but relinquish the hands before contact.
  const available = free && !turn && (done || !elapsed || trip.activity === 'wait');
  let { pastime, pauses } = state;
  let spare = available && !pastime ? state.spare + dt : 0;
  if (!pastime && spare > (id === 'alex' ? 1.68 : 1.41)) {
    const holding = trip.activity === 'take' ? done : trip.carrying && !(trip.activity === 'put' && done);
    const choice = (pauses + (id === 'mia' ? 2 : 0)) % 4;
    const action = holding
      ? 'inspect'
      : choice === 0
        ? 'cuff'
        : choice === 1
          ? 'shoulders'
          : choice === 2
            ? 'glasses'
            : 'hands';
    const duration = action === 'glasses' ? 2.85 : action === 'inspect' ? 4.1 : action === 'cuff' ? 3.8 : 4.6;
    pastime = { action, duration, time: 0, weight: 0 };
    if (!holding) pauses++;
    spare = 0;
  }
  if (pastime) {
    const { duration } = pastime;
    const t = pastime.time + dt;
    const weight = available
      ? Math.min(pastime.weight + dt / 0.6, smooth(t / 0.94) * smooth((duration - t) / 0.96))
      : Math.max(0, pastime.weight - dt / 0.48);
    pastime = weight > 0 ? { ...pastime, time: t, weight } : undefined;
  }
  return {
    spare,
    pauses,
    pastime,
    position,
    heading,
    next,
    elapsed,
    extension,
    clock,
    relaxed,
    gaze,
    glanceDown,
    phase,
    speed,
    waiting,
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
    job.errand?.personal ||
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
  return d / 0.82 + Math.max(0, duration + other.extension - other.elapsed);
}

export function advanceScene(scene: Scene, state: Playback, seconds: number, cat: Vec3): Playback {
  'worklet';
  if (state.request || seconds <= 0) return state;
  const dt = Math.min(0.067, seconds);
  const { trips, night } = scene;
  const actors = { ...state.actors };
  const paired =
    scene.sofaChat ||
    (trips.alex.activity === 'eat' && trips.mia.activity === 'eat') ||
    (trips.alex.activity === 'talk' && trips.mia.activity === 'talk');
  const play = trips.mia.activity === 'throw' && trips.maple.activity === 'fetch';
  const partnersReady = !paired || (actors.alex.ready && actors.mia.ready);
  const playing = !play || (actors.mia.ready && actors.maple.ready);
  let request: Playback['request'];
  const tracked = trackedCat(state.cat, cat, dt);
  let ahead: Playback['ahead'];
  for (const id of residents) {
    const first = trips[id].yieldTo;
    // Let the leader enter the aisle before following at walking pace.
    if (first && !actors[first].ready && !actors[first].done && state.seconds < 2.6) {
      actors[id] = { ...actors[id], sample: trips[id].carrying ? clips.take[1] / 60 : state.seconds % 3 };
      continue;
    }
    const moving = actors[id];
    if (id !== 'maple' && !moving.elapsed && !request) {
      if (
        trips[id].errand?.night?.kind !== 'wake' &&
        (seatTaken(trips[id], cat) || seatTaken(trips[id], actors.maple.position))
      ) {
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
        ahead = crossing(trips[id], moving.next, moving.position, traffic);
        if (ahead) request = id;
        actors[id] = { ...moving, checkIn: 0.14 };
      }
    }
    const peers = [cat];
    for (const key of residents) if (key !== id) peers.push(trafficPoint(trips[key], actors[key]));
    // Give the second sitter a beat to follow. They can look at each
    // other without performing the same weight transfer in lockstep.
    const peer = id === 'alex' ? 'mia' : 'alex';
    const follow =
      (scene.sofaChat && id === 'mia' && actors.alex.elapsed < 0.34) ||
      (trips[id].secondDiner && paired && state.actors[peer].elapsed < 1.19) ||
      (id === 'maple' && trips.mia.activity === 'wave' && state.actors.mia.elapsed < 0.52);
    const together = !follow && (id === 'maple' || partnersReady) && (id === 'alex' || playing);
    const travelling =
      id !== 'maple' &&
      !paired &&
      (!trips[id].errand?.nextJob || trips[id].activity === 'book') &&
      !trips[peer].errand?.personal &&
      moving.elapsed < 32 &&
      (!state.actors[peer].ready || (trips[id].activity === 'cook' && !!trips.mia.errand?.nextJob));
    const motion = advanceResident(actors[id], trips[id], id, dt, peers, cat, together, travelling, night);
    actors[id] = motion;
    if (!request && motion.waiting > (id === 'maple' ? 0.7 : id === 'mia' ? 0.88 : 1.2)) request = id;
  }
  const time = state.seconds + dt;
  const nextJob = (actors.alex.done && trips.alex.errand?.nextJob) || (actors.mia.done && trips.mia.errand?.nextJob);
  // A thrown ball and the dog's catch share the current playback frame.
  // Don't rebuild it in mid-flight just because the other job ended.
  const inFlight = play && actors.mia.elapsed > 0 && !actors.mia.done;
  const finished = actors.alex.done && actors.mia.done && actors.maple.done;
  if ((!request && nextJob && !inFlight) || finished || (!night && time > 75)) request = 'next';
  const frame: Playback = { actors, request, seconds: time, cat: tracked, ahead };
  if (!request && scene.independent && !night && !paired && !play && actors.alex.done !== actors.mia.done) {
    const id = actors.alex.done ? 'alex' : 'mia';
    const seconds = timeAvailable(scene, actors, id);
    if (seconds > 7.5) {
      frame.request = 'next';
      frame.free = { id, seconds };
    }
  }
  if (play && playing) {
    frame.looseBall = state.looseBall;
    frame.ball = fetchBall(frame, scene, cat, state.ball);
  }
  return frame;
}
