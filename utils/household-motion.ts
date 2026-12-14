import clips from '@/constants/household-clips.json';
import gaits from '@/constants/household-gaits.json';
import { detour, facingPoint, type Floor, type Group, residents, type Scene, type Trip } from '@/utils/household';
import type { Resident } from '@/utils/household-day';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';

function atRest(trip: Trip, heading?: number) {
  return {
    position: trip.path[0],
    heading: heading ?? trip.facing,
    next: 1,
    elapsed: 0,
    phase: 0,
    speed: 0,
    waiting: 0,
    attempts: 0,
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
};

export function beginScene(scene: Scene, from?: Playback): Playback {
  const start = (id: Resident) => {
    const old = from?.actors[id],
      trip = scene.trips[id];
    const state = atRest(trip, old?.heading);
    if (trip.carrying) state.sample = clips.take[1] / 60;
    return state;
  };
  return { actors: { alex: start('alex'), mia: start('mia'), maple: start('maple') }, request: undefined, seconds: 0 };
}

// Re-route just the blocked resident. The other two retain their gestures,
// including an open book on a lap or a ball already on its return flight.
export function avoidOccupant(floor: Floor, scene: Scene, playback: Playback, id: Resident, cat: Vec3) {
  const state = playback.actors[id];
  const others = residents.filter((i) => i !== id).map((i) => playback.actors[i].position);
  const trip = scene.trips[id];
  const path = detour(floor, id, trip, state.position, [cat, ...others]);
  const actor = { ...state, attempts: state.attempts + 1, waiting: 0 };
  const trips = { ...scene.trips };
  if (path && actor.attempts < 4) {
    trips[id] = { ...trip, path };
    actor.next = 1;
  } else if (actor.attempts >= 4) {
    // A player can park the cat indefinitely at a door. Don't pretend to
    // use unreachable furniture or wait forever for a partner to arrive.
    actor.next = 1;
    trips[id] = { ...trip, path: [state.position], support: undefined, activity: id === 'maple' ? 'sniff' : 'look' };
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
    scene: { ...scene, trips },
    playback: { ...playback, request: undefined, actors: { ...playback.actors, [id]: actor } },
  };
}

export function smooth(value: number) {
  'worklet';
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}

function sampleFrame(trip: Trip, elapsed: number, night: boolean) {
  'worklet';
  const action = trip.activity;
  const hold = clips.take[1] / 60;
  if (action === 'wait' || (trip.carrying && (action === 'look' || action === 'stretch' || action === 'jump')))
    return { sample: trip.carrying ? hold : elapsed % 3, done: elapsed > 0.2 };
  const pickup = action === 'take' || action === 'put';
  const low = trip.errand?.spot && trip.errand.spot.point[1] < 0.77 && trip.errand.item !== 'Broom';
  const [start, end] = clips[pickup ? (low ? 'lower' : 'take') : action === 'fetch' ? 'throw' : action];
  const duration = (end - start) / 60;
  let time = pickup ? elapsed * (low ? 1 : 1.5) : elapsed;
  if (action === 'talk' && trip.wave) {
    // Fit a greeting into the first line without shifting the second
    // speaker's cue or the shared clock for an embrace.
    const wave = (clips.wave[1] - clips.wave[0]) / 60;
    if (time < wave) return { sample: clips.wave[0] / 60 + time, done: false };
    if (time < duration / 2) time = ((time - wave) * duration) / (duration - 2 * wave);
  }
  // Only extend the active middle. A reader sits and stands once. People
  // don't keep putting down and picking up their laptop on every loop.
  if (night && (action === 'rest' || action === 'nap') && time > 3) time = 4 - Math.cos((time - 3) * 1.6);
  else if (
    action === 'work' ||
    action === 'sketch' ||
    action === 'book' ||
    action === 'eat' ||
    action === 'read' ||
    action === 'nap' ||
    action === 'sweep'
  ) {
    const extra = action === 'work' ? 13 : action === 'book' ? 12 : action === 'nap' ? 9 : 5;
    const edge = duration * 0.25;
    if (time > edge)
      time =
        time < duration - edge + extra
          ? edge + ((time - edge) * (duration - 2 * edge)) / (duration - 2 * edge + extra)
          : time - extra;
  }
  if (action === 'talk' && trip.embrace && time >= duration) {
    const hug = (clips.hug[1] - clips.hug[0]) / 60;
    const done = time >= duration + hug;
    return { sample: done ? 0 : clips.hug[0] / 60 + time - duration, done };
  }
  const done = time >= duration;
  let sample = action === 'put' ? end / 60 - time : start / 60 + time;
  if (action === 'fetch') sample = elapsed % 3;
  if (done) sample = action === 'take' || (trip.carrying && action !== 'put') ? hold : (time - duration) % 3;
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
  night: boolean
): Motion {
  'worklet';
  const dog = id === 'maple';
  let { position, heading, next, elapsed, phase, speed, waiting, sample, previous, fade, ready, done } = state;
  let walking = false;
  const target = trip.path[next];
  let facing = trip.facing;
  if (target) facing = Math.atan2(target[0] - position[0], target[2] - position[2]);
  else if (trip.activity === 'greet') facing = Math.atan2(cat[0] - position[0], cat[2] - position[2]);
  if (trip.activity === 'wait' && !target) facing = heading;
  const turn = Math.atan2(Math.sin(facing - heading), Math.cos(facing - heading));
  const limit = dt * (dog ? 5 : 3.2);
  heading += Math.max(-limit, Math.min(limit, turn));
  const carrying = trip.carrying;
  if (target) {
    const dx = target[0] - position[0],
      dz = target[2] - position[2];
    const left = Math.hypot(dx, dz);
    let blocked = false;
    for (const other of others) {
      const x = other[0] - position[0],
        z = other[2] - position[2];
      const clearance = other === cat ? 0.56 : 0.63;
      // A tangent around the dog can initially approach it by millimetres.
      // Permit the detour when even the closest point stays outside its body.
      const towards = x * dx + z * dz;
      const distance2 = x * x + z * z;
      if (towards > 0 && distance2 < clearance * clearance && distance2 - (towards / left) ** 2 < 0.56 ** 2) {
        blocked = true;
        break;
      }
    }
    waiting = blocked ? waiting + dt : 0;
    const walk = dog ? 0.94 : id === 'mia' ? 0.79 : 0.82;
    const pace = !dog && next === trip.path.length - 1 ? Math.min(walk, Math.sqrt(4.8 * left)) : walk;
    speed = blocked || Math.abs(turn) > 0.84 ? 0 : speed + Math.max(-dt * 2.4, Math.min(dt * 2.4, pace - speed));
    const step = Math.min(speed * dt, left);
    if (step > 0) {
      position = [position[0] + (dx * step) / left, FLOOR_Y, position[2] + (dz * step) / left];
      const stride = dog ? 0.3038 : gaits.walk.stride;
      phase = (phase + step / stride) % 1;
      walking = true;
    }
    if (step >= left) next++;
    sample = walking
      ? (carrying ? clips.carry[0] : clips.walk[0]) / 60 + phase
      : carrying
        ? clips.take[1] / 60
        : 0;
  } else {
    speed = 0;
    if (Math.abs(turn) < 0.15) ready = true;
    if (ready && partnerReady) {
      elapsed += dt;
      const frame = sampleFrame(trip, elapsed, night);
      sample = frame.sample;
      done = frame.done;
    } else sample = carrying ? clips.take[1] / 60 : 0;
  }
  if (walking !== state.walking) {
    previous = state.sample;
    fade = 0;
  }
  fade = Math.min(1, fade + dt / 0.21);
  return {
    position,
    heading,
    next,
    elapsed,
    phase,
    speed,
    waiting,
    sample,
    previous,
    fade,
    walking,
    ready,
    done,
    attempts: state.attempts,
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

export function advanceScene(scene: Scene, state: Playback, seconds: number, cat: Vec3): Playback {
  'worklet';
  if (state.request || seconds <= 0) return state;
  const dt = Math.min(0.067, seconds);
  const { trips, night } = scene;
  const actors = { ...state.actors };
  const eat =
    (trips.alex.activity === 'eat' && trips.mia.activity === 'eat') ||
    (trips.alex.activity === 'talk' && trips.mia.activity === 'talk');
  const play = trips.mia.activity === 'throw' && trips.maple.activity === 'fetch';
  const eating = !eat || (actors.alex.ready && actors.mia.ready);
  const playing = !play || (actors.mia.ready && actors.maple.ready);
  let request: Playback['request'];
  for (const id of residents) {
    const peers = [cat];
    for (const key of residents) if (key !== id) peers.push(actors[key].position);
    const together = (id === 'maple' || eating) && (id === 'alex' || playing);
    const motion = advanceResident(actors[id], trips[id], id, dt, peers, cat, together, night);
    actors[id] = motion;
    if (motion.waiting > (id === 'maple' ? 0.7 : id === 'mia' ? 1.15 : 1.6)) request = id;
  }
  const time = state.seconds + dt;
  if ((actors.alex.done && actors.mia.done && actors.maple.done) || (!night && time > 75)) request = 'next';
  const frame: Playback = { actors, request, seconds: time };
  if (play && playing) {
    frame.looseBall = state.looseBall;
    frame.ball = fetchBall(frame, scene, cat, state.ball);
  }
  return frame;
}

// The approach stays in the navigation grid. The last seated movement is
// visual and reversible so the next walk starts at the same planted feet.
export function residentPoint(trip: Trip, actor: Motion, id: Resident): Vec3 {
  'worklet';
  const support = trip.support,
    p = actor.position;
  if (trip.embrace && trip.activity === 'talk' && !actor.done && actor.elapsed > 8) {
    const t = (actor.elapsed - 8) / 4.5;
    const close = smooth((t - 0.05) / 0.29) * smooth((0.95 - t) / 0.29);
    const step = facingPoint(p, actor.heading, 0.34 * close, -0.039 * close);
    step[1] += Math.sin(Math.PI * close) * 0.018;
    return step;
  }
  if (!support || actor.elapsed <= 0 || actor.done) return p;
  const bath = trip.activity === 'bath';
  const [first, last] = bath ? clips.bath : trip.activity === 'rest' ? clips.rest : clips.book;
  const t = (actor.sample * 60 - first) / (last - first);
  const weight = bath ? smooth((t - 0.105) * 7) * smooth((0.895 - t) * 7) : smooth(9 * t) * smooth(9 * (1 - t));
  const y = bath ? FLOOR_Y : support[1] - (id === 'alex' ? 0.815 : 0.715);
  return [p[0] + (support[0] - p[0]) * weight, p[1] + (y - p[1]) * weight, p[2] + (support[2] - p[2]) * weight];
}
