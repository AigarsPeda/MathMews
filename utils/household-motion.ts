import { APARTMENT_DOORS, DOOR_AXES } from '@/utils/apartment-world';
import { conversationSample, lines, sofaRise, sofaSample } from '@/utils/household-conversation';
import { counterPause } from '@/utils/household-counter';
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
import { catJumpCut, crossing, DOG_TROT, DOOR_ACCELERATION, DOOR_PACE, DOOR_TURN_RATE, dogClearsLane, seatTaken, settledCat, strolling, trackedCat, type Traffic } from '@/utils/household-traffic';
import {
  anotherSeat,
  detour,
  passingPath,
  clearDogLane,
  stepAsideAtDoor,
  stepClearOfCat,
  nearbySweep,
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
    withdrawal: 0,
    hoist: 0, // 1 with a carried decoration held above its shelf.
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
    pairedEntry: false,
    exitAge: 0,
    talkTime: 0,
    seatLoop: undefined as { anchor: number; age: number } | undefined,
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
type Motion = ReturnType<typeof atRest> & {
  doorYield?: boolean;
  flagYield?: boolean;
  aside?: { door: Vec3; next: number; until: number; hurry?: boolean };
};
export type Playback = {
  actors: Group<Motion>;
  request: Resident | 'next' | 'tidy' | undefined; // 'tidy' holds the frame while JS picks who cleans up.
  ball?: Vec3;
  looseBall?: boolean;
  seconds: number;
  cat?: Traffic;
  catFrame?: number;
  course?: { x: number; z: number }; // The cat's velocity over the last second or so.
  ahead?: ReturnType<typeof crossing>;
  blockedDoor?: Vec3;
  yieldDirection?: Vec3;
  crowded?: boolean; // The requested resident stands in a waiting cat's way.
  landing?: Vec3;
  free?: { id: Person; seconds: number; local?: boolean };
};

// A second independent order can make either actor arrive first.
// Anchor both lines to the later arrival and keep Mia's reaction delay.
const SOFA_DELAY = 0.34;
export function sofaClock(frame: Playback, id: Person) {
  'worklet';
  const { alex, mia } = frame.actors;
  return Math.min(alex.elapsed, mia.elapsed + (id === 'alex' ? SOFA_DELAY : 0));
}

export function speakingPerson(scene: Scene, frame: Playback): Person | undefined {
  'worklet';
  if (!scene.topic || scene.night) return;
  const { alex, mia } = frame.actors;
  const timing = scene.sofaChat ? lines.seated : lines.standing;
  const a = scene.sofaChat ? sofaClock(frame, 'alex') : alex.elapsed;
  const m = scene.sofaChat ? sofaClock(frame, 'mia') : mia.elapsed;
  if ((scene.sofaChat || alex.clip === 'talk') && a > timing.alex[0] && a < timing.alex[1]) return 'alex';
  if ((scene.sofaChat || mia.clip === 'talk') && m > timing.mia[0] && m < timing.mia[1]) return 'mia';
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
      state.talkTime = old.talkTime;
      state.relaxed = old.relaxed;
      state.atCounter = old.atCounter;
      state.hoist = old.hoist;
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
      // If the turn is still fading out, the two ends of the rest
      // clip are nearly identical. Keep the visible turn contribution.
      if (!(old.clip === 'rest' && old.previousClip === 'turn' && old.fade < 1)) {
        state.previousClip = old.clip;
        state.previous = old.sample;
        state.fade = 0;
      }
      state.sample = exitSample(trip, 0, id).sample;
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
    course: from?.course,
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
  if (id !== 'maple' && (trip.activity === 'rest' || trip.activity === 'book' || trip.dining || trip.desk || trip.sit?.mug)) {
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
export function avoidOccupant(floor: Floor, scene: Scene, playback: Playback, id: Resident, cat: Vec3,
  trail?: { path: Vec3[]; offset: Vec3 }) {
  // The closest recess can be on the runner's approach. Prefer the
  // other jamb, falling back to the local check for a crowded loop.
  const clear = trail && playback.blockedDoor && id !== 'maple' ? (p: Vec3) => {
    const x = p[0]-trail.offset[0], z = p[2]-trail.offset[2];
    return trail.path.every(q => (x-q[0])**2 + (z-q[2])**2 > .855**2);
  } : undefined;
  let result = rerouteResident(floor, scene, playback, id, cat, clear);
  if (clear && result.scene === scene) result = rerouteResident(floor,scene,playback,id,cat);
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

function roamingDog(trip: Trip) {
  'worklet';
  return trip.activity === 'sniff' || trip.activity === 'greet';
}

// A walker this close to a door shares the lane that leads to it.
const DOOR_LANE = 3.2;
const DOOR_STEP = .25;
function inDoorLane(p: Vec3) {
  'worklet';
  for (const door of APARTMENT_DOORS) if (Math.hypot(p[0] - door[0], p[2] - door[2]) < DOOR_LANE) return true;
  return false;
}

// The feet can follow this much of a turn without stopping.
const OPEN_TURN = .85;

// A route planned beside the cat can begin with a small step back or
// straight out from its reserved circle. That turn would stop the walker
// at the next contact, in the very lane they are clearing. Aim for a
// later point on the same route if the way there is free and no closer.
function openTurns(floor: Floor, id: Resident, trip: Trip, route: Vec3[], position: Vec3, neighbors: Vec3[]) {
  const path = [...route];
  let before = position, travelled = 0;
  for (let k = 0; k < path.length - 2 && travelled < 1.2; k++) {
    const from = path[k];
    const far = (p: Vec3) => Math.hypot(p[0] - from[0], p[2] - from[2]);
    // Skip a point that only repeats the contact itself.
    while (path.length > k + 2 && far(path[k + 1]) < .03) path.splice(k + 1, 1);
    if (far(before) > .03) {
      const heading = Math.atan2(from[0] - before[0], from[2] - before[2]);
      const sharp = (p: Vec3) =>
        Math.abs(angleDelta(Math.atan2(p[0] - from[0], p[2] - from[2]) - heading)) >= OPEN_TURN;
      const clear = (p: Vec3) => neighbors.every((q) => {
        const dx = p[0] - from[0], dz = p[2] - from[2], ox = q[0] - from[0], oz = q[2] - from[2];
        const t = Math.max(0, Math.min(1, (ox * dx + oz * dz) / Math.max(1e-6, dx * dx + dz * dz)));
        return Math.hypot(ox - dx * t, oz - dz * t) >= Math.min(.76, Math.hypot(ox, oz) - .01);
      });
      let joined = !sharp(path[k + 1]);
      for (let i = k + 2; i < path.length && !joined && far(path[i - 1]) < 1.4; i++) {
        const a = path[i - 1], b = path[i];
        // The next bend can be half a metre on. Join partway along as well.
        const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / .12));
        for (let j = 1; j <= steps && !joined; j++) {
          const p: Vec3 = j === steps ? b : [a[0] + ((b[0] - a[0]) * j) / steps, a[1], a[2] + ((b[2] - a[2]) * j) / steps];
          if (far(p) < .2 || far(p) > 1.4 || sharp(p) || !clear(p)) continue;
          // Two points mean an unbroken line past the furniture.
          if (detour(floor, id, { ...trip, path: [p] }, from, [])?.length !== 2) continue;
          path.splice(k + 1, i - k - (j === steps ? 0 : 1), p);
          joined = true;
        }
      }
    }
    travelled += far(path[k + 1]);
    before = from;
  }
  return path;
}

function rerouteResident(floor: Floor, scene: Scene, playback: Playback, id: Resident, cat: Vec3,
  clearOfTrail?: (p: Vec3) => boolean) {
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
  if (playback.blockedDoor) {
    const door = playback.blockedDoor;
    const recess = clearOfTrail && state.ready && id !== 'maple'
      ? stepClearOfCat(floor,state.position,neighbors,id,undefined,state.heading,clearOfTrail) : undefined;
    const out = recess ?? stepAsideAtDoor(floor, id, state.position, door, neighbors, undefined, clearOfTrail);
    const actor = { ...state, checkIn: .55 };
    if (out) {
      // Retrace the checked path after the cat passes. Preserve every
      // remaining waypoint, including the precise end of a night errand.
      const path = [...out, ...out.slice(0, -1).reverse(), ...trip.path.slice(state.next)];
      scene = { ...scene, trips: { ...scene.trips, [id]: { ...trip, path } } };
      actor.aside = { door, next: out.length, until: playback.seconds + 7, hurry: !!clearOfTrail && id !== 'maple' };
      actor.walk = undefined;
      actor.next = 1;
      actor.waiting = actor.elapsed = 0;
      actor.ready = actor.done = false;
    }
    return { scene, playback: { ...playback, request: undefined, blockedDoor: undefined,
      actors: { ...playback.actors, [id]: actor } } };
  }
  if (playback.crowded) {
    // The cat may have moved on while this request reached JS.
    const near = Math.hypot(cat[0] - state.position[0], cat[2] - state.position[2]) <
      (id === 'maple' ? DOG_SPRINT_REACH : YIELD_DISTANCE);
    const redirectSniff = id === 'maple' && !state.ready && state.next < trip.path.length;
    const path = near || clearOfTrail
      ? stepClearOfCat(floor, state.position, neighbors, id, playback.yieldDirection, state.heading, clearOfTrail, redirectSniff)
      : undefined;
    const actor = { ...state, checkIn: 1 };
    if (path && id !== 'maple' && !state.done) {
      // Pause the activity and retrace the checked path to the same mark
      // once the cat has gone. A hand on a shelf needs its exact reach.
      const step = { ...trip, path: [...path, ...path.slice(0, -1).reverse()] };
      scene = { ...scene, trips: { ...scene.trips, [id]: step } };
      actor.aside = { door: state.position, next: path.length, until: playback.seconds + 7 };
      actor.next = 1;
      actor.ready = false;
      actor.waiting = actor.attempts = 0;
    } else if (path) {
      // Preserve the activity clock. A person stays finished, and
      // a dog interrupted mid-sniff can resume at the new spot.
      const [p, q] = [path.at(-1)!, state.position];
      const step = { ...trip, path, goal: p, facing: Math.atan2(q[0] - p[0], q[2] - p[2]) };
      // Wake on the old spot and stay up after stepping aside. Resuming
      // the middle of the nap clip here would drop the dog to the floor.
      if (id === 'maple' && trip.activity === 'nap') {
        step.activity = 'sniff';
        actor.elapsed = 0;
      }
      // The item changed hands at the end of the gesture. Walk with it
      // in both hands after a pickup, and with free arms after a return.
      if (trip.activity === 'take' || trip.activity === 'put') step.carrying = trip.activity === 'take';
      scene = { ...scene, trips: { ...scene.trips, [id]: step } };
      actor.next = 1;
      actor.ready = false;
      actor.waiting = actor.attempts = 0;
    }
    return { scene, playback: { ...playback, request: undefined, crowded: undefined,
      actors: { ...playback.actors, [id]: actor } } };
  }
  const occupied = seatTaken(trip, cat, playback.actors.maple.position, playback.landing, strolling(playback.cat));
  // A cat in mid-air needs its landing kept free, not the cushion below it.
  const seated = playback.landing ? [playback.landing, ...neighbors.slice(1, -1)] : neighbors;
  const replacement = occupied ? anotherSeat(floor, id, trip, state.position, seated) : undefined;
  const planned = replacement ?? trip;
  if (playback.ahead && !occupied) {
    const { index, point, keepOrigin } = playback.ahead;
    neighbors[index] = point;
    if (index === 0) {
      // A cat waiting to pass moves up as soon as there is room. Start
      // the arc around its next step instead of its present place.
      const x = state.position[0] - point[0], z = state.position[2] - point[2], gap = Math.hypot(x, z);
      const step = inDoorLane(state.position) && gap > 1 ? DOOR_STEP / gap : 0;
      neighbors.push(keepOrigin && id !== 'maple' ? cat : [point[0] + x * step, point[1], point[2] + z * step]);
    }
  }
  const reroute = (from: Vec3) => {
    let path = detour(floor, id, planned, from, neighbors);
    if (!path) return path;
    if (playback.ahead && state.walk) path = openTurns(floor, id, planned, path, state.position, neighbors);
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
    } else if (occupied || (id === 'maple' && roamingDog(trip)) || (!state.speed && !state.turn && !state.walk?.settle)) {
      // The dog steers from its live position. Keep the current stride
      // and heading so a new path still obeys the normal turn rate.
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
  // Only activities with interchangeable spots can move their destination.
  let beside: Trip | undefined;
  if (!path && actor.attempts > 1) {
    if (trip.sit) beside = anotherSeat(floor, id, trip, state.position, neighbors);
    else if (trip.activity === 'sweep' && !state.speed && !strolling(playback.cat) &&
             Math.hypot(goal[0]-state.position[0], goal[2]-state.position[2]) < .75)
      beside = nearbySweep(floor, trip, state.position, neighbors);
    if (beside) path = beside.path;
  }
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

// Sit and rise once. The mug rests between two sips and is picked up
// again before standing. Close the hand before moving the cup each time.
const coffeeDuration = 19;
const deskDuration = 21;

export function deskTiming(t: number) {
  'worklet';
  const edge = Math.min(t, deskDuration - t);
  return { reach: smooth((edge - 2.45) / 0.94), stroke: smooth((edge - 3.42) / 0.63) };
}

export function coffeeTiming(t: number, mia: boolean) {
  'worklet';
  const edge = Math.min(t, coffeeDuration - t);
  const carry = 1 - smooth((edge - 2) / 1.14);
  const transfer = smooth((edge - 0.58) / 0.48) * smooth((1.85 - edge) / 0.48);
  const free = smooth((edge - 1.55) / 0.67);
  const first = t < 9.3;
  const start = first ? 5 : 10.36;
  const lips = start + (mia ? 1.16 : 1.29);
  const lower = lips + (mia ? 0.66 : 0.85) + (first ? 0 : 0.13);
  const down = lower + 1.21;
  const lift = smooth((t - start) / (lips - start)) * smooth((down - t) / (down - lower));
  const sip = Math.sin(Math.PI * smooth((t - lips) / (lower - lips))) ** 2;
  const grip = Math.max(
    1 - smooth((edge - 3.14) / 0.69),
    smooth((t - start + 0.69) / 0.69) * smooth((down + 0.69 - t) / 0.69)
  );
  // Match the chest and neck motion baked into the middle of rest.
  const phase = Math.PI * (0.5 + (t - 2) / (coffeeDuration - 4));
  const breath = mia ? Math.sin(1.63 * phase + 0.73) : Math.sin(2 * phase);
  const nod = 0.16 - 0.115 * sip;
  return { carry, lift, sip, grip, breath, nod, transfer, free };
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
function exitSample(trip: Trip, elapsed: number, id: Resident) {
  'worklet';
  const [first, last] = trip.activity === 'bath' ? clips.bath : clips.rest;
  let start = trip.rise ?? 0;
  // Brake in the current direction, then accelerate out of the reversal.
  // The area under each linear velocity ramp is half its duration.
  if (trip.riseMomentum) {
    const brake = id === 'mia' ? 0.17 : 0.12;
    const t = Math.min(brake, elapsed);
    start += (trip.riseMomentum * t * (1 - 0.5 * t / brake)) / 8;
    const out = Math.max(0, elapsed - brake);
    elapsed = out < 0.18 ? (out * out) / 0.36 : out - 0.09;
  }
  const u = start ? Math.min(1, elapsed / (4.8 * start)) : 1;
  const lead = (id === 'mia' ? 0.26 : -0.32) * u * (1 - u);
  const left = start * Math.max(0, 1 - u - lead);
  return { sample: (last - left * (last - first)) / 60, done: !left };
}

// Accelerate for the first fifth and brake over the last fifth.
// The straight middle keeps a high arm from whipping past the shoulder.
// Invert the displayed weight so a reversed blend needs no extra timer.
function releaseFade(weight: number, step: number) {
  'worklet';
  const ramp = 0.2;
  const speed = 1 / (1 - ramp);
  const w = Math.min(weight, 1 - weight);
  const t = w < (speed * ramp) / 2 ? Math.sqrt((2 * ramp * w) / speed) : ramp / 2 + w / speed;
  const phase = (weight < 0.5 ? t : 1 - t) + step;
  if (phase >= 1) return 1;
  const u = Math.min(phase, 1 - phase);
  const value = speed * (u < ramp ? (u * u) / (2 * ramp) : u - ramp / 2);
  return phase < 0.5 ? value : 1 - value;
}

function sampleFrame(trip: Trip, elapsed: number, night: boolean, id: Resident) {
  'worklet';
  if (trip.rise) return exitSample(trip, elapsed, id);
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
  if (trip.sit && (trip.sit.mug || trip.desk || (action === 'eat' && trip.dining))) {
    // Keep the two-second transfers and stretch only the seated loop.
    const duration = trip.desk ? deskDuration : trip.sit.mug ? coffeeDuration : 16;
    if (elapsed >= duration) return { sample: trip.sit.mug ? hold : 0, done: true };
    const u = elapsed < 2 ? elapsed : elapsed < duration - 2 ? 2 + (4 * (elapsed - 2)) / (duration - 4) : 8 + elapsed - duration;
    return { sample: clips.rest[0] / 60 + u, done: false };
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
      sample: trip.errand?.gaze ? elapsed % 3 : 0,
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
  const extra = trip.desk ? deskDuration - duration : extraSeconds(action) + (trip.errand?.extra ?? 0);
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
  // Borrow a little time from the overhead hold. The hand starts
  // coming down earlier without moving the end of the five-second clip.
  if (action === 'stretch' && id !== 'maple') {
    time += 0.19 * smooth((time - 2.45) / 1.01) * smooth((duration - time) / 1.54);
  }
  // A standalone wave is not a contact cue. Mia leads with a quicker
  // lift and lingers at the wrist. Leave the greeting within talk intact.
  if (action === 'wave' && id === 'mia') {
    time = elapsed * 1.085;
    time += 0.095 * smooth(time / 0.61) * smooth((duration - time) / 1.5);
  }
  if (action === 'talk' && id !== 'maple') time = conversationSample(id, time, trip.wave);
  if (action === 'talk' && trip.embrace && time >= duration) {
    const hug = (clips.hug[1] - clips.hug[0]) / 60;
    const done = time >= duration + hug;
    const t = time - duration;
    // Keep the full embrace and final landing shared. The individual
    // transfers have a different lead on approach and when stepping back.
    const lead = id === 'mia' ? 0.085 : -0.055;
    const enter = smooth(t / 0.55) * smooth((1.46 - t) / 0.68);
    const leave = smooth((t - 3.04) / 0.8) * smooth((hug - t) / 0.52);
    return { sample: done ? 0 : clips.hug[0] / 60 + t + lead * (enter - leave), done };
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
type PaceFactors = { alex: number; mia: number };

function approachPace(trip: Trip, id: Person, factors?: PaceFactors) {
  'worklet';
  const base = baseWalkSpeed(id) * (trip.paceScale ?? 1) * (factors?.[id] ?? 1);
  const item = trip.errand?.item;
  const careful = trip.carrying && (item === 'Mug' || item === 'Bowl' || item === 'PlateA' || item === 'PlateB');
  return careful ? base * 0.91 : base;
}

// Wait, look and idle show the same relaxed or carrying pose.
function standing(clip: string) {
  'worklet';
  return clip === 'idle' || clip === 'wait' || clip === 'look';
}

// From rest the last few centimetres take less time than the blend into
// the walk pose, so the walk would be cut off as soon as it appeared.
const LAST_REACH = 0.045;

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
  previousFrame: Playback,
  peerExitAge: number,
  followingTrail: boolean,
  fall?: LeafFall,
  factors?: PaceFactors,
  flag?: Vec3,
  doorPass = 0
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
  let pairedEntry = state.pairedEntry;
  let withdrawal = 0;
  let exitAge = 0;
  let seatLoop: Motion['seatLoop'];
  let feet: Feet | undefined;
  let fridge: Motion['fridge'];
  let flagYield = false;
  // Greet the runner by turning in place when nearby or at a doorway.
  // Chasing the original position can trap both pets in a narrow aisle.
  // Let an active stride or a sidestep finish.
  if (dog && followingTrail && trip.activity === 'greet' && !yielding && !state.checkIn &&
      !speed && next === 1 && !state.aside && cat[1] < FLOOR_Y + .1 &&
      Math.hypot(trip.goal[0]-cat[0],trip.goal[2]-cat[2]) < .8 &&
      (inDoorLane(position) || Math.hypot(position[0]-cat[0],position[2]-cat[2]) < 2.2)) next = trip.path.length;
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
  const clearing = state.aside?.hurry && next < state.aside.next;
  if (!dog && turn) {
    // At the threshold the first turn can take almost two seconds.
    // Quicken those same planted steps before the runner reaches it.
    const hurry = clearing ? DOOR_TURN_RATE : 1;
    const t = Math.min(1, turn.t + hurry * dt / turnDuration(turn.angle));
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
    // A person who is already walking can reach the same doorway as
    // the runner. Brake before the jamb, leaving space for the cat to
    // turn out. Let people already in the opening finish the crossing.
    if (!dog && doorPass && !state.aside && left > 0) {
      const index = Math.abs(doorPass)-1;
      const door = APARTMENT_DOORS[index], axis = DOOR_AXES[index];
      const side = Math.sign(doorPass)*(position[axis]-door[axis]);
      const x = door[0]-position[0], z = door[2]-position[2];
      if (side > 1.15 && side < 2.8 && x*dx + z*dz > 0 &&
          Math.abs(x*dz-z*dx) < .75*left && Math.sign(doorPass)*(target[axis]-door[axis]) < .7) {
        room = Math.hypot(x,z)-2;
        flagYield = true;
      }
    }
    // A greeting targets the cat's old position, often the replay flag.
    // Brake on approach only. A dog leaving the flag keeps walking.
    if (flag && dog && roamingDog(trip) && !state.aside &&
        Math.hypot(trip.goal[0]-flag[0],trip.goal[2]-flag[2]) < .7) {
      const x = flag[0]-position[0], z = flag[2]-position[2];
      const distance = Math.hypot(x,z);
      if (distance > .85 && x*dx + z*dz > 0) {
        room = distance - 1.12;
        flagYield = room < .32;
      }
    }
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
    waiting = blocked && !flagYield ? waiting + dt : 0;
    if (dog) {
      const followed = previousFrame.catFrame && trip.activity === 'sniff' && !state.aside &&
        dogClearsLane(position, target, cat, previousFrame.cat);
      const pace = followed ? DOG_TROT : Math.max(.94, speed - dt*2.4);
      speed = blocked || Math.abs(delta) > 0.84 ? 0 : Math.min(safe, pace, speed + dt * 2.4);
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
      const straight = clearing && walk.length > .7
        ? DOOR_PACE
        : Math.min(approachPace(trip, id, factors), 0.51 + 0.33 * smooth((walk.length - 0.39) / 0.48));
      const curve = smooth((Math.abs(state.bend ?? 0) - 0.25) / 0.64);
      const pace = close?.pace ?? Math.max(speed - 1.6 * dt, straight - 0.18 * curve);
      // Integrate the braking envelope over the frame, including a stop
      // at a corner which could not be rounded without hitting furniture.
      const settle = walk.distance === 0 ? 0 : Math.max(0, Math.min(1, walk.settle + (blocked ? dt : -dt) / 0.6));
      const braking = blocked || settle > 0;
      const acceleration = close?.acceleration ?? (clearing ? DOOR_ACCELERATION : 2.4);
      const dv = acceleration * dt;
      const brake = Math.sqrt(2 * acceleration * remaining);
      const v = braking ? 0 : Math.min(pace, safe, speed + dv, Math.max(0, brake - dv));
      const step = braking ? 0 : Math.min(remaining, 0.5 * (speed + v) * dt);
      speed = v;
      // Resumed almost at the mark. Finish from the standing pose, with
      // the footprints of the walk guiding the shoes. After a brief hold
      // the walk pose still dominates, so blend back into it.
      const reaching =
        walk.distance > 0 && remaining < LAST_REACH && standing(state.clip) && state.fade >= 0.5;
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
      walking = !braking && !reaching;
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
      // Stop only this action clock. Preserve the bite, grip and dish owner
      // through withdrawal and return while the other actors keep moving.
      if (!dog && !done && trip.errand?.spot)
        withdrawal = counterPause(trip, state.withdrawal, dt, cat, previousFrame.cat, previousFrame.landing);
      if (!waitToEat && !withdrawal) elapsed += dt;
      // When one route is much longer, stay with the open book, desk
      // or bath. Insert whole cycles in the active middle, matching both
      // time and velocity at the join. Keep the real clock for handoffs.
      const action = trip.activity;
      let local = elapsed;
      if (
        !night &&
        !trip.errand?.night &&
        !trip.desk &&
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
        // A continuing sitter already owns a place. A partner leaving
        // for an unrelated job must not extend that resident's rest.
        const waitingOnSeat = action === 'rest' && (scene.sofaChat || scene.continuing?.[id]);
        if (partnerTravelling && !waitingOnSeat && !done && elapsed - extension >= middle) extension += cycle;
        local = elapsed - extension;
        if (extension && local < middle)
          local = middle + (Math.sin(((local - middle) * 2 * Math.PI) / cycle) * cycle) / (2 * Math.PI);
      }
      // Keep the entry chosen on the first frame even if the other
      // resident joins or leaves halfway through the weight transfer.
      if (!state.elapsed) pairedEntry = action === 'rest' && !!scene.sofaChat;
      if (id !== 'maple' && action === 'rest' && !trip.rise && !trip.sit?.mug && !trip.errand?.night &&
          (pairedEntry || scene.sofaChat || scene.continuing?.[id])) {
        if (local < 2 ? pairedEntry : scene.sofaChat) local = sofaSample(id, local);
        // Keep a resident who sat first on the cushion through the reply.
        // On a later order never reverse an already visible transfer.
        const extra = trip.errand?.extra ?? 0;
        if (state.elapsed && state.clip === 'rest' && state.sample >= clips.rest[0] / 60 + 2) {
          const prior = state.seatLoop?.anchor ?? state.sample - clips.rest[0] / 60;
          const peer = id === 'alex' ? 'mia' : 'alex';
          const companion = scene.trips[peer];
          // Two orders can lead to nearby chairs instead of one sofa.
          // Give the second sitter time to settle there too.
          const nearby = companion.activity === 'rest' && !companion.rise && trip.errand?.task &&
            companion.errand?.task?.room === trip.errand.task.room && !previousFrame.actors[peer].done;
          const shared = scene.sofaChat ? sofaSample(id, sofaClock(previousFrame, id) + dt)
            : nearby && previousFrame.actors[peer].elapsed < 12 ? 0 : local;
          // Invert the linear stretch in sampleFrame before limiting the
          // step. A late join must never replay the descent or skip the rise.
          const last = prior + extra * Math.min(1, (prior - 2) / 4);
          const limit = Math.max(5.8 + extra, shared);
          local = prior > 6 ? last + dt : Math.max(last, Math.min(last + dt, local, limit));
          // Repeat only the breathing portion, never a step or a rise.
          // The logical clock stays at the anchor. Return to that pose
          // at zero speed before handing control back to the exit.
          const held = prior <= 6 && last >= limit - 1e-6 && shared < last - 0.1;
          if (held || state.seatLoop) {
            const period = id === 'alex' ? 5.2 : 4.7;
            const age = (state.seatLoop?.age ?? 0) + dt;
            if (held || age < period) {
              seatLoop = { anchor: prior, age: age % period };
              local = last;
            }
          }
          // A breathing loop can end on exactly the other actor's exit.
          // Reserve the first part of the transfer for whoever starts it.
          // Read the live peer age so even same-frame ties have one lead.
          if (local > 6 + extra) {
            const busy = scene.sofaChat && peerExitAge > 0 && peerExitAge < 0.76;
            if (state.exitAge) exitAge = state.exitAge + dt;
            else if (!busy) exitAge = local - 6 - extra;
            local = 6 + extra + sofaRise(id, exitAge);
          }
        }
      }
      const stepIn = (action === 'take' || action === 'put') && trip.errand?.spot?.stepIn;
      const timing = stepIn ? fridgeTiming(stepIn, action === 'take', elapsed) : undefined;
      const frame = sampleFrame(trip, timing?.pickup ?? local, night, id);
      sample = frame.sample;
      if (trip.riseMomentum && previousClip === 'rest' && fade < 1) {
        // Continue the descending arm arc during braking. Freezing the
        // source frame here would stop the wrists ahead of the pelvis.
        previous = (clips.rest[0] + clips.rest[1]) / 60 - sample;
      }
      if (seatLoop) {
        const phase = (2 * Math.PI * seatLoop.age) / (id === 'alex' ? 5.2 : 4.7);
        sample -= 0.68 * (1 - Math.cos(phase));
      }
      done = timing ? elapsed >= timing.duration : frame.done;
      if (!dog && stepIn && timing && !done) {
        const w = smooth(timing.step);
        fridge = { ...timing, point: facingPoint(position, heading, stepIn.forward * w, stepIn.side * w) };
        if (w > 0 && (w < 1 || stepIn.lean)) feet = fridgeFeet(id, stepIn, timing);
      }
      if (!done) clip = trip.activity === 'talk' && elapsed >= 8 ? 'hug' : trip.activity;
      // The scheduler starts the new route on the next frame. Keep the
      // actual landing pose as its source instead of inserting one idle
      // frame that would discard the visible hand position.
      else if (trip.rise && scene.pendingCommand && action === 'rest') clip = 'rest';
      if (!dog && !done && trip.support && (action === 'book' || action === 'rest' || trip.dining || trip.desk || trip.sit?.mug)) {
        const [start, end] = trip.activity === 'book' ? clips.book : clips.rest;
        if (trip.sit?.facing !== undefined && !trip.rise) {
          // The reading clip loops in the middle. Turn once after sitting
          // down and once before rising, even when the stay is extended.
          const duration = (end - start) / 60;
          const stay = trip.desk ? deskDuration : trip.sit.mug ? coffeeDuration :
            trip.dining ? 16 : duration + extraSeconds(action) + (trip.errand?.extra ?? 0);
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
  // Wait, look and idle share the same head-motion clock. Keep the
  // outgoing raised pose if a fresh gesture starts during its return.
  // Its first sample is neutral, so reversing the blend would snap
  // the hand to the hip even when repeating the very same gesture.
  const gesture = clip === 'wave' || clip === 'stretch';
  const continuingRelease =
    (free || gesture) &&
    fade < 1 &&
    (previousClip === 'wave' || previousClip === 'stretch') &&
    (state.clip === 'wait' || state.clip === 'idle' || state.clip === 'look');
  // A carried cup is only looked at briefly. Finish leaving the last step
  // when look turns into idle, which shows the very same pose.
  const hold = clips.take[1] / 60;
  const continuingStep =
    !dog &&
    fade < 1 &&
    standing(clip) &&
    standing(state.clip) &&
    (previousClip === 'walk' || previousClip === 'carry' || previousClip === 'turn') &&
    (sample === hold) === (state.sample === hold);
  // The walk may end while still blending in after a brief hold. Leave from
  // that visible mix, not from the full walk pose.
  const undoingStep =
    !dog &&
    (state.clip === 'walk' || state.clip === 'carry' || state.clip === 'turn') &&
    standing(clip) &&
    standing(state.previousClip) &&
    (sample === hold) === (state.previous === hold);
  if (!continuingRelease && !continuingStep && (clip !== state.clip || ready !== state.ready || done !== state.done)) {
    // Reverse the same pair in place. A new scene can introduce a third
    // clip immediately after a pickup, already at the shared grip pose.
    const reversing = clip === state.previousClip || (undoingStep && state.fade < 1);
    if (reversing || state.fade >= 1 || state.clip !== 'idle' || !ready) {
      previous = state.sample;
      previousClip = state.clip;
      fade = reversing ? 1 - state.fade : 0;
    }
  }
  const strideBlend = clip === 'walk' || clip === 'carry' || previousClip === 'walk' || previousClip === 'carry';
  const pivotBlend = clip === 'turn' || previousClip === 'turn';
  // Crossfades hold the last sample of the outgoing clip. A high hand
  // has much farther to travel than one already resting at the hip.
  // Use the lift envelope from gesture() without delaying a walk or grip.
  let releaseTime = 0;
  if ((free || gesture) && fade < 1 && (previousClip === 'wave' || previousClip === 'stretch')) {
    const [start, end] = clips[previousClip];
    const phase = (previous * 60 - start) / (end - start);
    // Let a fully extended arm travel at close to its normal descent
    // speed. The shorter reach covers less distance in the same arc.
    const overhead = id === 'mia' ? 1.15 : 1.31;
    releaseTime =
      previousClip === 'wave'
        ? 0.21 + 0.78 * smooth((phase - 0.04) / 0.32) * smooth((0.98 - phase) / 0.34)
        : 0.21 + overhead * smooth((phase - 0.06) / 0.26) * smooth((0.96 - phase) / 0.31);
    // The incoming gesture is already lifting its own arm. Complete
    // the handoff in time for the first wave or the overhead hold.
    if (gesture) {
      const overlap = clip === 'wave' ? 0.76 : previousClip === 'stretch' ? 0.84 : 1.1;
      releaseTime -= Math.max(0, releaseTime - overlap) * smooth(elapsed / 0.3);
    }
  }
  if (releaseTime) fade = releaseFade(fade, dt / releaseTime);
  else if (!dog && (strideBlend || pivotBlend) && fade < 1 && !walk?.settle && !state.walk?.settle) {
    // At full extension a linear drop of the pelvis bends the knee
    // abruptly. Recover time from the displayed smoothstep weight,
    // so an interrupted blend can still reverse from its visible pose.
    const time = 0.5 - Math.sin(Math.asin(1 - 2 * fade) / 3);
    fade = smooth(time + dt / (strideBlend ? 0.26 : 0.21));
  } else if (!dog && fade < 1 && (clip === 'rest' || previousClip === 'rest' || clip === 'talk' || previousClip === 'talk')) {
    // Soften the first and last frames of the seated/standing handoff.
    // Keep the contact schedule and reverse from the displayed weight.
    fade = releaseFade(fade, dt / (trip.riseMomentum ? 0.38 : 0.21));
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
  // Raise a decoration above its shelf over the last steps, before the
  // turn swings it in. Start at the pickup if it landed close by.
  const loose = scene.inventory?.loose;
  const raising = !!loose && trip.errand?.item === 'Loose' && trip.errand.loose === loose.key &&
    (trip.carrying ? trip.activity === 'put' : trip.activity === 'take' && elapsed > 1.5) &&
    Math.hypot(position[0] - loose.home.goal[0], position[2] - loose.home.goal[2]) < 1.15;
  const hoist = Math.max(0, Math.min(1, state.hoist + (raising ? dt : -dt) / 0.8));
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
    withdrawal,
    hoist,
    phase,
    bend,
    preview,
    speed,
    waiting,
    flagYield,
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
    pairedEntry,
    exitAge,
    talkTime: clip === 'talk' ? elapsed : previousClip === 'talk' && fade < 1 ? state.talkTime : 0,
    seatLoop,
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
    // Mia's clock pauses while she steps aside.
    maple.sample = maple.elapsed % 3;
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
function timeAvailable(scene: Scene, actors: Playback['actors'], id: Person, factors?: PaceFactors) {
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
    (job.desk ? deskDuration : job.sit?.mug ? coffeeDuration : undefined) ??
    (action === 'put' || action === 'take'
      ? job.errand?.spot?.stepIn
        ? fridgeTiming(job.errand.spot.stepIn, action === 'take', 0).duration
        : 2
      : action === 'wait' || action === 'fetch'
        ? 0
        : (clips[action][1] - clips[action][0]) / 60 + extraSeconds(action));
  return d / approachPace(job, peer, factors) + Math.max(0, duration + other.extension - other.elapsed);
}

// How far inside the cat can be and still reach the door first. The dog
// sets off at once and trots; a person has to turn before the first step.
const DOOR_REACH = 4;
const DOG_DOOR_REACH = 3.5;
const DOOR_CLOSING = .05;
const DOOR_LOOK = 1;
const DOOR_BACKING = .5;
// Everyone gives way this long. Only a cat still on its way to the door
// can hold them for the extra seconds.
const DOOR_WAIT = 3;
const DOOR_EXTRA = 6;

// Remember which way the cat was going through a short stop in traffic.
function catCourse(state: Playback, tracked: Traffic, dt: number): Playback['course'] {
  'worklet';
  if (!state.cat) return;
  if (catJumpCut(state.cat.point, tracked.point, dt)) return { x: 0, z: 0 };
  const old = state.course ?? { x: tracked.vx, z: tracked.vz };
  const keep = Math.exp(-dt);
  return { x: tracked.vx + keep * (old.x - tracked.vx), z: tracked.vz + keep * (old.z - tracked.vz) };
}

// A walker starting outside a narrow doorway can leave the first stride
// to an arriving cat. Keep the standing position clear of the opening.
// Never interrupt a turn, a planted stride or a trip already under way.
function giveWayAtDoor(actor: Motion, trip: Trip, tracked: Traffic, course: Playback['course'], seconds: number, late: boolean, dog?: Vec3) {
  'worklet';
  const dogTrip = roamingDog(trip);
  const first = trip.path[1];
  if (!first || actor.next !== 1 || actor.walk || actor.turn || actor.speed || actor.ready || actor.elapsed) return false;
  const cat = tracked.point;
  const end = trip.path[trip.path.length - 1];
  for (let i=0; i<APARTMENT_DOORS.length; i++) {
    const door = APARTMENT_DOORS[i];
    const gap = Math.hypot(actor.position[0]-door[0],actor.position[2]-door[2]);
    // A metre away there is still room to pass someone beside the jamb.
    if (gap < 1 || gap > 3.5) continue;
    const dx = cat[0]-door[0], dz = cat[2]-door[2], d = Math.hypot(dx,dz);
    // A turn inside the room can point the cat away from the door
    // just as a walker sets off. If the dog is already in that lane,
    // let the cat finish its loop before committing to the crossing.
    if (dog && (!late || (tracked.stationary ?? 0) < .5) && d < 5.5 && Math.hypot(first[0]-door[0],first[2]-door[2]) < .9 &&
        Math.hypot(dog[0]-door[0],dog[2]-door[2]) < 2.25) {
      const axis = DOOR_AXES[i];
      const side = actor.position[axis]-door[axis];
      if ((cat[axis]-door[axis])*side < 0 && (dog[axis]-door[axis])*side < 0) return true;
    }
    if (gap > 2.5) continue;
    // Maple can approach the exit sideways around a waiting resident.
    // In that case the destination, not the first step, occupies the lane.
    // Start yielding only for a cat already close to the crossing.
    if (Math.hypot(first[0]-door[0],first[2]-door[2]) > .9 &&
        (!dogTrip || Math.hypot(end[0]-door[0],end[2]-door[2]) > 1.25 ||
         (!actor.doorYield && d > 2.8))) continue;
    const approaching = dx*(actor.position[0]-door[0]) + dz*(actor.position[2]-door[2]) < 0;
    // Turning and walking through takes the resident about three seconds.
    // A cat held up behind someone else still gets there first, so judge
    // it by its recent course. A new trip starts with a look: a cat that
    // has only paused isn't mistaken for one that is staying. Someone
    // already waiting also lets it back up to get around another walker.
    const least = actor.doorYield ? -DOOR_BACKING : seconds < DOOR_LOOK ? -DOOR_CLOSING : DOOR_CLOSING;
    // A turn around a blocker can briefly take the cat sideways. Its
    // current stride already points back to the door before the filtered
    // course catches up. Extend only an existing yield during that turn.
    const returning = actor.doorYield && -(dx*tracked.vx + dz*tracked.vz) > DOOR_CLOSING*d;
    const circling = actor.doorYield && Math.hypot(tracked.vx, tracked.vz) > .15;
    const closing = circling || returning || !course || -(dx*course.x + dz*course.z) > (late ? DOOR_CLOSING : least)*d;
    // At timeout the cat may have just crossed the centre and still
    // be turning past the jamb. Starting a walk now projects that turn
    // straight down the aisle and sends the walker on a long detour.
    if (late && !approaching && circling && d < .75 && !dogTrip) return true;
    if (approaching && d < (dogTrip ? DOG_DOOR_REACH : DOOR_REACH) && closing) return true;
    // Let the walker depart as soon as the cat clears the near side.
    if (!late && d < (approaching ? 2.2 : 1.25)) return true;
  }
  return false;
}

// Close enough to be what a waiting cat is waiting for.
const CROWDED = 1.05;
const YIELD_DISTANCE = 2;
const DOG_SPRINT_REACH = 4.5;

// A new sniff order can arrive during the planted turn at launch.
// Keep the line reserved through that turn, even after an initial yield.
export const TRAIL_DEPARTURE_SECONDS = 1.6;

// Only anticipate the first stride of a new run. Project onto the
// drawn segments so a dog beyond a bend or behind the cat stays put.
function departureBlocked(path: Vec3[], cat: Vec3, dog: Vec3) {
  'worklet';
  if (Math.hypot(cat[0]-path[0][0],cat[2]-path[0][2]) > .22) return false;
  for (let i = 1; i < path.length; i++) {
    const a = path[i-1], b = path[i];
    const x = dog[0]-a[0], z = dog[2]-a[2], dx = b[0]-a[0], dz = b[2]-a[2];
    const t = Math.max(0, Math.min(1, (x*dx+z*dz)/(dx*dx+dz*dz)));
    if (Math.hypot(x-t*dx,z-t*dz) < .48) return true;
  }
  return false;
}

function blockingCat(id: Resident, point: Vec3, cat: Vec3, tracked: Traffic, done: boolean, sniffTime: number) {
  'worklet';
  const x = point[0] - cat[0], z = point[2] - cat[2];
  const gap = Math.hypot(x, z);
  // Interrupt a person only for a cat that has just been held up. One
  // resting nearby must not send them back and forth.
  if (id !== 'maple' && !done && settledCat(tracked)) return false;
  if (gap < CROWDED && (tracked.stationary ?? 0) > (id === 'maple' ? .12 : .55)) return true;
  // A finished resident can step clear before the cat brakes. Only
  // react to a direct approach, not to a route passing alongside.
  // A dog on the finish needs time to turn and take a full step.
  // React a second ahead only on a fast, direct collision course.
  if (gap >= (id === 'maple' ? DOG_SPRINT_REACH : YIELD_DISTANCE)) return false;
  const speed = Math.hypot(tracked.vx, tracked.vz);
  // A dog already sniffing on the line can turn away before the
  // runner is at its feet. Give a new arrival time to settle first.
  // On a short approach the cat is still accelerating when it comes
  // within two metres. A dog already sniffing there needs the same
  // lead time as on a long straight, even before full gallop.
  const closing = speed > 2.5 || (gap < YIELD_DISTANCE && speed > 1.25);
  if (id === 'maple' && (done || sniffTime > .6) && closing && gap < 1.35*speed &&
      x*tracked.vx + z*tracked.vz > 0 && Math.abs(x*tracked.vz - z*tracked.vx) < .20*speed) return true;
  if (gap >= YIELD_DISTANCE) return false;
  if (id !== 'maple' && !done) return false;
  // An active sniff can move only at close quarters, on a direct
  // collision course. Leave the dog alone when the cat runs past.
  if (!done) return gap < CROWDED && speed > .4 && x*tracked.vx + z*tracked.vz > .7*speed &&
    Math.abs(x*tracked.vz - z*tracked.vx) < .20*speed;
  return speed > .4 && x*tracked.vx + z*tracked.vz > .8*speed &&
    Math.abs(x*tracked.vz - z*tracked.vx) < (id === 'maple' ? .65 : .55)*speed;
}

// Stay put when seated or committed to a task, partner or piece of furniture.
function freeToMove(trip: Trip, actor: Motion, dog: boolean, leaving = false) {
  'worklet';
  const errand = trip.errand, action = trip.activity;
  // Redirect a nearby sniff before the dog turns back into the lane.
  // Never interrupt a stride, a committed turn or a longer errand.
  const startingSniff = leaving && dog && action === 'sniff' && actor.next === 1 &&
    Math.hypot(actor.position[0]-trip.goal[0],actor.position[2]-trip.goal[2]) < 1.05;
  if ((!actor.ready && !startingSniff) || actor.speed || actor.walk || actor.turn || actor.seated || actor.fridge ||
      trip.support || trip.sit || trip.rise || errand?.night || errand?.task?.person === 'both') return false;
  if (dog) return (action === 'sniff' || action === 'nap' || action === 'greet') &&
    !trip.carrying && !errand?.spot && !errand?.nextJob;
  // These can pause with empty hands and resume on the same mark.
  if (!actor.done) return !trip.carrying && !errand?.spot && !trip.contact && !trip.desk &&
    (action === 'shelf' || action === 'read' || action === 'look' || action === 'stretch' || action === 'photo');
  if (errand?.nextJob) return false;
  // Once an item is in hand, or back in its place, the floor in front
  // of the shelf is free. The step into a fridge stays reserved.
  if (action === 'take' || action === 'put') return errand?.item !== 'Loose' && !errand?.spot?.stepIn;
  return !trip.carrying && !errand?.spot;
}

// A regular traffic scan sets this timer even on a clear path.
// A longer delay protects a recently issued detour.
const WALKER_SCAN_SECONDS = .14;

// A runner can start detouring before a stationary person sees it coming.
// For repeated passes, leave room for the entire loop, even if the
// approach starts in a different room.
// Check on JS at launch and when a new household activity starts.
export function makeRoomForTrail(floor: Floor, scene: Scene, playback: Playback, cat: Vec3,
  path: Vec3[], offset: Vec3) {
  if (playback.request || playback.landing || scene.night || scene.topic || scene.sofaChat ||
      scene.pendingCommand || cat[1] > FLOOR_Y + .1) return;
  const original = scene;
  const line: Vec3[] = [];
  const distances: number[] = [];
  for (const id of ['alex', 'mia'] as const) {
    const actor = playback.actors[id], trip = scene.trips[id];
    if (actor.aside || actor.checkIn > (actor.walk ? WALKER_SCAN_SECONDS : 0) || trip.carrying || trip.errand || trip.embrace || trip.wave ||
        trip.sit || trip.rise || trip.support || trip.contact || trip.desk || actor.turn || actor.seated) continue;
    // Only a casual activity can use a different standing spot. Furniture,
    // paired actions and jobs need their exact destination.
    const walking = !actor.ready && actor.next < trip.path.length;
    if (walking) {
      if (trip.activity !== 'look' && trip.activity !== 'stretch' && trip.activity !== 'photo') continue;
    } else if (!actor.done || !freeToMove(trip, actor, false)) continue;
    const target = walking ? trip.path[trip.path.length-1] : actor.position;
    const x = target[0]-offset[0], z = target[2]-offset[2];
    // Sample only if somebody can move. Both people use the same
    // distances, including at a self-crossing in another room.
    if (!line.length) {
      let distance = 0;
      for (const p of path) {
        const prev = line[line.length-1];
        if (prev) {
          const step = Math.hypot(p[0]-prev[0], p[2]-prev[2]);
          if (step < .10 && p !== path[path.length-1]) continue;
          distance += step;
        }
        line.push(p);
        distances.push(distance);
      }
    }
    // At launch a person can already be on the threshold, too close
    // to brake outside it. Let them step clear before their first stride
    // and resume through the same door after the cat has passed.
    if (walking && !actor.walk && !actor.speed && actor.next === 1 &&
        Math.hypot(cat[0]-offset[0]-line[0][0],cat[2]-offset[2]-line[0][2]) < .2) {
      const index = APARTMENT_DOORS.findIndex(d =>
        Math.hypot(actor.position[0]-d[0],actor.position[2]-d[2]) < 1.16 &&
        line.some((p,i) => distances[i] < 10 && Math.hypot(p[0]+offset[0]-d[0],p[2]+offset[2]-d[2]) < .5));
      if (index >= 0) {
        const door = APARTMENT_DOORS[index];
        const clear = (p: Vec3) => line.every(q =>
          (p[0]-offset[0]-q[0])**2 + (p[2]-offset[2]-q[2])**2 > 1.15**2);
        const result = rerouteResident(floor,scene,{...playback,blockedDoor:door},id,cat,clear);
        if (result.scene !== scene) {
          ({scene, playback} = result);
          continue;
        }
      }
    }
    let first = -1, last = -1;
    for (let i=0;i<line.length;i++) {
      const p = line[i];
      if ((p[0]-x)**2 + (p[2]-z)**2 < .8**2) {
        if (first < 0) first = distances[i];
        last = distances[i];
      }
    }
    // At a doorway even one pass needs a clear lane. Waiting for the
    // cat to brake there can leave both actors facing a blocked exit.
    if (first < 0) continue;
    const doorIndex = APARTMENT_DOORS.findIndex(door =>
      Math.hypot(target[0]-door[0],target[2]-door[2]) < 1.35);
    if (doorIndex < 0 && (first < 10 || last-first < 4)) continue;
    const door = APARTMENT_DOORS[doorIndex], axis = DOOR_AXES[doorIndex];
    const incoming = door && (cat[axis]-door[axis])*(target[axis]-door[axis]) >= 0;
    const across = axis === 0 ? 2 : 0;
    // Leave the normal 85 cm bypass radius plus a sampling margin.
    // Reserve the first sidestep as well as the current positions.
    const reserved = scene !== original ? scene.trips.alex.goal : undefined;
    const clear = (p: Vec3) => {
      if (reserved && Math.hypot(p[0]-reserved[0],p[2]-reserved[2]) < .75) return false;
      // Step beside the jamb. Backing straight along the lane can
      // block the approach even when the final spot itself is clear.
      if (incoming && Math.abs(p[across]-door[across]) < .30) return false;
      const px = p[0]-offset[0], pz = p[2]-offset[2];
      return line.every(q => (px-q[0])**2 + (pz-q[2])**2 > .855**2);
    };
    if (walking) {
      const neighbors = [cat, ...residents.filter(peer => peer !== id)
        .map(peer => trafficPoint(scene.trips[peer], playback.actors[peer]))];
      const goal = stepClearOfCat(floor, target, neighbors, id, undefined, actor.heading, clear)?.at(-1);
      if (!goal) continue;
      const candidate = { ...trip, goal, path: [goal] };
      const route = (from: Vec3) => detour(floor, id, candidate, from, neighbors);
      // A walker already in motion must finish the planted step first.
      const redirect = actor.walk && redirectWalk(trip, actor.walk, route);
      const path = actor.walk ? redirect?.path : route(actor.position);
      if (!path || !clear(path[path.length-1])) continue;
      const moved = { ...actor, walk: redirect?.walk, next: redirect ? actor.next : 1 };
      scene = { ...scene, trips: { ...scene.trips, [id]: { ...candidate, path } } };
      playback = { ...playback, actors: { ...playback.actors, [id]: moved } };
      continue;
    }
    const result = rerouteResident(floor, scene, { ...playback, crowded: true }, id, cat, clear);
    if (result.scene !== scene && result.scene.trips[id].path.length === 2) {
      ({scene, playback} = result);
    }
  }
  if (scene !== original) return { scene, playback };
}

export function advanceScene(
  scene: Scene,
  state: Playback,
  seconds: number,
  cat: Vec3,
  fall?: LeafFall,
  catLanding?: Vec3,
  factors?: PaceFactors,
  trailSampleSeconds?: number,
  departure?: Vec3[],
  flag?: Vec3,
  doorPass = 0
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
  // Mia can step aside after the throw. Keep the loose ball and Maple going.
  const playing = !play || ((actors.mia.ready || actors.mia.done) && actors.maple.ready);
  let request: Playback['request'];
  const tracked = trackedCat(state.cat, cat, trailSampleSeconds ?? dt);
  const course = catCourse(state, tracked, trailSampleSeconds ?? dt);
  let ahead: Playback['ahead'];
  // A greeting targets an earlier cat position. Maple can be standing
  // on the sill when the runner comes back through the same door.
  const dogTrip = roamingDog(trips.maple);
  let blockedDoor: Vec3 | undefined;
  let crowded: boolean | undefined, yieldDirection: Vec3 | undefined;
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
    const moving = actors[id];
    const aside = moving.aside;
    const crossingDoor = doorPass ? APARTMENT_DOORS[Math.abs(doorPass)-1] : undefined;
    const clearingDoor = aside && crossingDoor && crossingDoor[0] === aside.door[0] && crossingDoor[2] === aside.door[2];
    // A queued resident may spend the entire initial crossing window
    // waiting for the leader. Give them the same bounded opportunity
    // to yield before they start their own first step.
    const queueWindow = first ? (trips[id].yieldFrom ? 4.3 : 2.6) : 0;
    const doorYield = !!trailSampleSeconds && (aside
      ? moving.next === aside.next && state.seconds < aside.until &&
        (Math.hypot(cat[0] - aside.door[0], cat[2] - aside.door[2]) < 1.7 || !!clearingDoor)
      : (id !== 'maple' || dogTrip) &&
        state.seconds < queueWindow + DOOR_WAIT + DOOR_EXTRA &&
        giveWayAtDoor(moving, trips[id], tracked, course, state.seconds, state.seconds >= queueWindow + DOOR_WAIT,
          id !== 'maple' && dogTrip ? actors.maple.position : undefined));
    // Two simultaneous departures can close both sides of the cat's
    // escape lane. Let the walker take the first stride before Maple
    // sets off towards the cat. Never interrupt an existing stride.
    let waitForWalker = false;
    if (trailSampleSeconds && id === 'maple' && dogTrip &&
        state.seconds < 1.65 && moving.next === 1 && !moving.turn && !moving.speed && !moving.ready) {
      const p = moving.position, goal = trips.maple.goal;
      const dx = cat[0]-p[0], dz = cat[2]-p[2], gap = Math.hypot(dx,dz);
      const x = goal[0]-p[0], z = goal[2]-p[2];
      // If the cat is already alongside, release the dog after the
      // first step. The normal crossing check can then steer it away.
      waitForWalker = (state.seconds < .85 || gap > 1.3) && gap < 5.12 &&
        dx*x+dz*z > .35*gap*Math.hypot(x,z) &&
        [trips.alex, trips.mia].some(t => t.path.length > 1 &&
          Math.hypot(p[0]-t.path[0][0],p[2]-t.path[0][2]) < 3.6);
    }
    const yielding = waitForWalker || doorYield || (
      !!leader &&
      !cleared &&
      !leader.ready &&
      !leader.done &&
      state.seconds < queueWindow &&
      !actors[id].walk &&
      !actors[id].turn &&
      actors[id].next === 1 &&
      !actors[id].ready);
    // A person may have finished walking to the sill after the trail
    // was planned. The door reservation still applies to their last
    // waypoint. Step aside and return to it after the cat passes.
    if (trailSampleSeconds && crossingDoor && id !== 'maple' && !request && !yielding && !aside &&
        !moving.checkIn && moving.ready && !moving.walk && !moving.turn && !moving.speed &&
        !moving.seated && cat[1] < FLOOR_Y+.1 &&
        Math.hypot(moving.position[0]-crossingDoor[0],moving.position[2]-crossingDoor[2]) < 1.15) {
      const trip = trips[id];
      const casual = (trip.activity === 'wave' || trip.activity === 'wait') && !trip.errand;
      if (!trip.sit && !trip.rise && !trip.support && !trip.contact && !trip.carrying &&
          !trip.embrace && !trip.wave && !trip.desk && !moving.fridge &&
          (casual || freeToMove(trip,moving,false))) {
        blockedDoor = crossingDoor;
        request = id;
        continue;
      }
    }
    // A dog that stopped on the last tile in a doorway can
    // start stepping out of the way as the cat approaches. Others wait
    // for a confirmed stop so a passing cat doesn't disrupt an errand.
    // Leave fixed blockers, seated residents and planted turns alone.
    if (trailSampleSeconds && !request && !yielding && !aside && !moving.checkIn &&
        !moving.speed && !moving.turn && !moving.seated && !trips[id].rise &&
        (id === 'maple' ? dogTrip : moving.next < trips[id].path.length) &&
        // A detour can end at its first point when the door is blocked.
        (moving.next > 1 || moving.waiting > 0 || (id === 'maple' && trips[id].path.length === 1 && moving.ready)) &&
        cat[1] < FLOOR_Y + .1) {
      const dx = moving.position[0] - cat[0], dz = moving.position[2] - cat[2];
      const gap = Math.hypot(dx, dz);
      const approaching = id === 'maple' && moving.next >= trips[id].path.length &&
        gap < DOG_DOOR_REACH && dx*tracked.vx + dz*tracked.vz > .25*gap;
      if (approaching || ((tracked.stationary ?? 0) > .12 && gap < 1.05)) {
        for (const door of APARTMENT_DOORS) {
          if (Math.hypot(moving.position[0] - door[0], moving.position[2] - door[2]) < (id === 'maple' ? 1.65 : 1) &&
              Math.hypot(cat[0] - door[0], cat[2] - door[2]) < (approaching ? 2 : 1.6)) {
            blockedDoor = door;
            break;
          }
        }
      }
      if (blockedDoor) {
        request = id;
        continue;
      }
    }
    // Let a sleeping dog rest through a pass. Wake only for a cat held
    // at close quarters, where even a detour cannot clear the flag.
    // A loop may pass a sleeping dog several times. Only reserve the
    // occupied tile on the final approach, while there is time to turn.
    const clearFlag = flag && id === 'maple' &&
      Math.hypot(moving.position[0]-flag[0], moving.position[2]-flag[2]) < .70 &&
      Math.hypot(cat[0]-moving.position[0],cat[2]-moving.position[2]) < DOG_SPRINT_REACH;
    const sleeping = id === 'maple' && trips[id].activity === 'nap';
    const leaving = id === 'maple' && departure && dogTrip &&
      (departureBlocked(departure, cat, moving.position) ||
        (!moving.ready && departureBlocked(departure, cat, trips[id].goal)));
    if (trailSampleSeconds && !request && !yielding && !aside && !moving.checkIn && (!catLanding || leaving) &&
        (!sleeping || clearFlag || (tracked.stationary ?? 0) > .12 && !settledCat(tracked) &&
          Math.hypot(moving.position[0]-cat[0], moving.position[2]-cat[2]) < .8) &&
        freeToMove(trips[id], moving, id === 'maple', leaving) && cat[1] < FLOOR_Y + .1 &&
        (leaving || clearFlag || blockingCat(id, moving.position, cat, tracked, moving.done, trips[id].activity === 'sniff' ? moving.elapsed : 0))) {
      let atDoor = false;
      for (const door of APARTMENT_DOORS)
        if (Math.hypot(moving.position[0] - door[0], moving.position[2] - door[2]) < 1) atDoor = true;
      if (!atDoor) {
        // A smoothed velocity still points across the aisle just
        // after a turn. Use the latest stride to pick the safe side.
        if (leaving) {
          const end = departure[departure.length-1];
          yieldDirection = [end[0]-cat[0], 0, end[2]-cat[2]];
        } else if (clearFlag && flag) {
          yieldDirection = [flag[0]-cat[0],0,flag[2]-cat[2]];
        } else if (state.cat && id !== 'maple' && !tracked.stationary) {
          const dx = cat[0]-state.cat.point[0], dz = cat[2]-state.cat.point[2];
          const stride = Math.hypot(dx,dz);
          if (stride > .001) {
            // Estimate the tangent one filter interval ahead as the
            // cat leaves a bend. Ignore a stale velocity after a pivot.
            const speed = Math.hypot(tracked.vx,tracked.vz);
            const lead = dx*tracked.vx + dz*tracked.vz > .94*stride*speed ? stride/speed : 0;
            yieldDirection = [2*dx-lead*tracked.vx,0,2*dz-lead*tracked.vz];
          } else if (Math.hypot(tracked.vx,tracked.vz) > .001) yieldDirection = [tracked.vx,0,tracked.vz];
        }
        crowded = true;
        request = id;
        continue;
      }
    }
    // At 3.5 + .95 m/s the animals close 3.2 m in .72 s. If the
    // cat is still outside the dog's lane, steer before it enters.
    // Once aligned, a long prediction tends to send the dog back
    // across the approaching cat as it slows.
    // Keep an active sidestep intact. Replanning towards the original target
    // here can turn Maple back into the doorway before the cat passes.
    if (trailSampleSeconds && id === 'maple' && !aside && dogTrip &&
        !request && !yielding && !moving.checkIn && !moving.waiting &&
        moving.next < trips[id].path.length) {
      const dx = moving.position[0] - cat[0], dz = moving.position[2] - cat[2];
      const gap = Math.hypot(dx, dz);
      let headOn = false;
      if (moving.speed > 0 && gap < 3.7) {
        const sin = Math.sin(moving.heading), cos = Math.cos(moving.heading);
        const across = Math.abs(dx*cos - dz*sin);
        headOn = sin*tracked.vx + cos*tracked.vz < -1.5 && (gap < 3.2 || across > .76);
      }
      // When both are braking, steer before they stop nose to nose.
      const close = gap < 1.65 && (!moving.speed || Math.hypot(tracked.vx, tracked.vz) < (moving.speed < .5 ? .5 : .3));
      if (headOn || close) {
        ahead = crossing(trips[id], moving.next, moving.position, [tracked], .95, .76);
        if (ahead) {
          request = id;
          continue;
        }
      }
    }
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
        // The sidestep was checked against the bent sprint. Extrapolating
        // the cat's incoming stride through the wall can undo that step.
        // Keep the live position and the ordinary swept braking check.
        const traffic = [clearingDoor ? { point: cat, vx: 0, vz: 0 } : tracked];
        for (const key of residents) {
          if (key === id) continue;
          const peer = state.actors[key],
            goal = trips[key].path[peer.next];
          const dx = goal ? goal[0] - peer.position[0] : 0;
          const dz = goal ? goal[2] - peer.position[2] : 0;
          const rate = peer.speed / Math.max(0.01, Math.hypot(dx, dz));
          traffic.push({ point: trafficPoint(trips[key], peer), vx: dx * rate, vz: dz * rate });
        }
        // The cat has to come back past a walker near the only way out.
        // Give it a full lane there. In the open it can go around.
        ahead = crossing(trips[id], moving.next, moving.position, traffic, approachPace(trips[id], id, factors),
          trailSampleSeconds ? (inDoorLane(moving.position) ? .8 : .59) : undefined);
        if (ahead) request = id;
        actors[id] = { ...moving, checkIn: WALKER_SCAN_SECONDS };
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
      (scene.sofaChat && paired && id === 'mia' && actors.alex.elapsed < SOFA_DELAY) ||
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
      state,
      actors[peer].exitAge,
      !!trailSampleSeconds,
      fall,
      factors,
      flag,
      doorPass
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
    if (doorYield) motion.doorYield = true;
    if (aside && motion.next <= aside.next) motion.aside = aside;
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
  // The greeting was aimed at the cat's original position. Once the
  // cat has gone, don't keep both people waiting for an empty spot.
  const greeting = trips.maple.goal;
  const missedGreeting = trips.maple.activity === 'greet' &&
    Math.hypot(cat[0]-greeting[0],cat[2]-greeting[2]) > 1.5 &&
    Math.max(actors.alex.spareTime, actors.mia.spareTime) > 6 &&
    Math.min(actors.alex.spareTime, actors.mia.spareTime) > 1;
  const finished =
    actors.alex.done &&
    actors.mia.done &&
    (actors.maple.done || missedGreeting ||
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
      return actors[id].done && !state.actors[id].done &&
        (trips[id].rise || trips[id].errand?.item === 'Loose' || (job?.kind === 'wake' && job.quick));
    });
  // An object on its way back to the shelf outlasts the usual scene.
  const tidying = (['alex', 'mia'] as const).some((id) => trips[id].errand?.item === 'Loose' && !actors[id].done);
  // Let someone making room for the cat plant both feet first.
  const stepping = !!blockedDoor || (crowded && request === 'maple') || (actors.maple.done && !actors.maple.ready) ||
    (actors.alex.done && !actors.alex.ready) || (actors.mia.done && !actors.mia.ready);
  if (stoodUp || (!night && time > (tidying ? 150 : 75)) || (!stepping && (calledDone || (!request && nextJob && !inFlight) || finished)))
    request = 'next';
  const frame: Playback = { actors, request, seconds: time, cat: tracked, course, ahead, blockedDoor, crowded, yieldDirection, landing: catLanding };
  // Only scheduled scenes have a queue that can accept an extra job.
  // Standalone animated scenes must finish both original clips.
  if (
    !request &&
    !stepping &&
    scene.independent !== undefined &&
    !night &&
    !scene.overnight &&
    !scene.pendingCommand &&
    !paired &&
    !play &&
    actors.alex.done !== actors.mia.done
  ) {
    const id = actors.alex.done ? 'alex' : 'mia';
    const seconds = timeAvailable(scene, actors, id, factors);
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

// Keep pace with the cat's live trail clock during a slow frame. Each
// collision check still spans at most 67 ms. A detour request from the
// first half stops both steps until JS supplies the new household route.
export function advanceTrailScene(
  scene: Scene, state: Playback, seconds: number, cat: Vec3,
  fall?: LeafFall, catLanding?: Vec3, factors?: PaceFactors, departure?: Vec3[], flag?: Vec3, doorPass = 0
) {
  'worklet';
  const dt = Math.min(1 / 8, seconds);
  // Household runs before the cat. Its latest position therefore covers
  // the *previous* frame, which can be much longer than the current one.
  const sample = state.catFrame ?? dt;
  let next: Playback;
  if (dt <= .067) {
    next = advanceScene(scene, state, dt, cat, fall, catLanding, factors, sample, departure, flag, doorPass);
  } else {
    const from = state.cat?.point;
    const mid: Vec3 = from && !catJumpCut(from, cat, sample)
      ? [(from[0] + cat[0]) / 2, (from[1] + cat[1]) / 2, (from[2] + cat[2]) / 2] : cat;
    const half = advanceScene(scene, state, dt / 2, mid, fall, catLanding, factors, sample / 2, departure, flag, doorPass);
    next = advanceScene(scene, half, dt / 2, cat, fall, catLanding, factors, sample / 2, undefined, flag, doorPass);
  }
  if (next !== state) next.catFrame = dt;
  return next;
}
