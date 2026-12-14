import clips from '@/constants/household-clips.json';
import gaits from '@/constants/household-gaits.json';
import { facingPoint, type Scene, type Trip } from '@/utils/household';
import type { Person } from '@/utils/household-day';
import { residentPoint, smooth as ease, type Playback } from '@/utils/household-motion';
import { offset, type Item, type Spot } from '@/utils/household-routine';
import type { Vec3 } from '@/utils/native-room-geometry';

export const pieces = [
  'PlateA',
  'PlateB',
  'SpoonA',
  'SpoonB',
  'FoodA',
  'FoodB',
  'Spoon',
  'Bowl',
  'Rack',
  'Mug',
  'Paper',
  'Book',
  'Can',
  'Phone',
  'Broom',
  'Laptop',
  'Sketchpad',
  'Pencil',
] as const;
type Piece = (typeof pieces)[number] | 'Ball';
type Pose = { p: Vec3; yaw: number; pitch: number; roll: number; size: number };
export type Appliance = { position: Vec3; heat: boolean };
type Props = Partial<Record<Piece, Pose>>;

function pose(p: Vec3, yaw = 0, pitch = 0, roll = 0, size = 1): Pose {
  'worklet';
  return { p, yaw, pitch, roll, size };
}
function shifted(p: Pose, d: number, x: number, h: number): Pose {
  'worklet';
  const v = facingPoint(p.p, p.yaw, d, x);
  v[1] = p.p[1] + h;
  return pose(v, p.yaw);
}
function blend(a: Pose, b: Pose, u: number, lift = 0) {
  'worklet';
  if (u <= 0) return a;
  if (u >= 1) return b;
  const angle = b.yaw - a.yaw;
  return pose(
    [
      a.p[0] + (b.p[0] - a.p[0]) * u,
      a.p[1] + (b.p[1] - a.p[1]) * u + 4 * u * (1 - u) * lift,
      a.p[2] + (b.p[2] - a.p[2]) * u,
    ],
    a.yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * u,
    a.pitch + u * (b.pitch - a.pitch),
    a.roll + u * (b.roll - a.roll),
    a.size + u * (b.size - a.size)
  );
}
function flat(key: Item) {
  'worklet';
  return key === 'Book' || key === 'Sketchpad' || key === 'Phone' || key === 'Paper' ? -Math.PI / 2 : 0;
}
function onSurface(key: Item, spot: Spot, slide: number) {
  'worklet';
  return pose(spot.appliance === 'rack' ? offset(spot, slide, 0) : spot.point, spot.front + Math.PI, flat(key));
}
function progress(trip: Trip, actor: Playback['actors']['alex']) {
  'worklet';
  if (actor.done) return 1;
  if (!actor.elapsed) return 0;
  if (trip.activity === 'take' || trip.activity === 'put') return Math.min(1, actor.elapsed / 2);
  if (trip.activity === 'wait' || trip.activity === 'fetch') return 0;
  const [a, b] = clips[trip.activity];
  return Math.max(0, Math.min(1, (actor.sample * 60 - a) / (b - a)));
}
function grip(scene: Scene, frame: Playback, id: Person, key: Item, t: number) {
  'worklet';
  const actor = frame.actors[id],
    trip = scene.trips[id],
    action = trip.activity;
  const p = residentPoint(trip, actor, id),
    yaw = actor.heading;
  const { sway, dip, rise, low } = gaits.walk;
  const weight = trip.carrying ? (actor.walking ? actor.fade : 1 - actor.fade) : 0;
  const bob = weight * (dip - 0.5 * rise * (1 - Math.cos((actor.phase - low) * 4 * Math.PI)));
  const base = pose(p, yaw);
  const hold = shifted(
    base,
    0.345,
    weight * sway * Math.sin(actor.phase * 2 * Math.PI),
    (key === 'Broom' ? 0.14 : 1.075) - bob
  );
  hold.pitch = flat(key);
  if (key === 'Ball' && frame.ball) return pose(frame.ball);
  if (!actor.elapsed || actor.done) return hold;
  const w = ease(t * 6) * ease((1 - t) * 6),
    phase = t * Math.PI * 2;
  const r = id === 'mia' ? 0.84 : 1;
  const h = (id === 'mia' ? 245 : 275) * 0.00335;
  let use: Pose;
  switch (action) {
    case 'sweep': {
      const dx = 0.258 * Math.sin(phase * 3) * r;
      use = shifted(base, 0.379 * r, dx, 0.008);
      use.roll = 0.284 * dx;
      use.pitch = 0.057;
      break;
    }
    case 'water': {
      const pour = ease((t - 0.2) * 6) * ease((0.8 - t) * 6);
      use = shifted(base, 0.392 * r, 0.02 * r, h + (0.248 + 0.09 * pour) * r);
      use.pitch = 0.96 * pour;
      break;
    }
    case 'phone':
      use = shifted(base, 0.047, 0.178, h + (id === 'mia' ? 0.658 : 0.778));
      use.yaw += 1.23;
      break;
    case 'photo':
      use = shifted(base, 0.419, 0.03, h + 0.543 * r + 0.02 * Math.sin(phase * 2));
      break;
    case 'coffee': {
      const lift = ease(4 * t) * ease(4 * (1 - t));
      use = shifted(base, 0.155, 0.05, h + (id === 'mia' ? 0.536 : 0.67));
      use.pitch = -0.17 - 0.28 * Math.sin(Math.PI * t) ** 6;
      return blend(hold, use, lift, 0.064);
    }
    case 'book':
      use = shifted(base, 0.392 * r, 0, h + (0.295 + 0.01 * Math.sin(phase * 4)) * r);
      use.pitch = 0.52;
      use.yaw += 0.09 * Math.sin(phase * 3);
      break;
    case 'read':
      use = shifted(base, 0.382 * r, 0, h + (0.328 + 0.023 * Math.sin(phase * 2)) * r);
      use.pitch = 0.35;
      use.yaw += 0.07 * Math.sin(phase * 2);
      break;
    case 'sketch':
      use = shifted(base, 0.385 * r, -0.064 * r, h + 0.308 * r);
      use.pitch = 0.62;
      use.yaw -= 0.09;
      break;
    default:
      return hold;
  }
  return blend(hold, use, w);
}

// Every mesh has a single transform. During pickup and set-down interpolate
// between real endpoints, keeping the resting pose until fingers arrive.
export function propsAt(scene: Scene, frame: Playback) {
  'worklet';
  const result: Props = {};
  const { locations, rack, food } = scene.inventory;
  const people: Person[] = ['alex', 'mia'];
  let slide = 0;
  let appliance: Appliance | undefined;
  const times = {
    alex: progress(scene.trips.alex, frame.actors.alex),
    mia: progress(scene.trips.mia, frame.actors.mia),
  };
  for (const id of people) {
    const trip = scene.trips[id],
      spot = trip.errand?.spot,
      t = times[id];
    if (!spot?.appliance || !spot.base || !frame.actors[id].elapsed) continue;
    if (trip.activity === 'take' || trip.activity === 'put') {
      if (spot.appliance === 'rack') slide = 0.36 * ease(t / 0.22) * ease((1 - t) / 0.22);
      if (spot.appliance === 'open' && t < 0.84) appliance = { position: spot.base, heat: false };
    } else if (trip.activity === 'cook' && t < 0.95) appliance = { position: spot.base, heat: true };
  }
  if (rack) result.Rack = pose(offset(rack, slide, 0), rack.front);
  for (const key of Object.keys(locations) as Item[]) {
    const loc = locations[key];
    if (!loc) continue;
    let current = typeof loc === 'string' ? grip(scene, frame, loc, key, times[loc]) : onSurface(key, loc, slide);
    for (const id of people) {
      const trip = scene.trips[id],
        job = trip.errand;
      if (job?.item !== key || !job.spot) continue;
      if (trip.activity === 'take' || trip.activity === 'put') {
        const t = trip.activity === 'take' ? times[id] : 1 - times[id];
        const move = ease((t - 0.36) / 0.42);
        current = blend(
          onSurface(key, job.spot, slide),
          grip(scene, frame, id, key, times[id]),
          move,
          job.spot.appliance === 'open' ? 0.028 : 0.06
        );
      }
    }
    result[key] = current;
  }
  if (result.Sketchpad) {
    const pad = result.Sketchpad;
    let pencil = shifted(pad, 0, 0.03, 0.033);
    for (const id of people) {
      if (scene.trips[id].activity !== 'sketch') continue;
      const t = times[id],
        a = t * 12 * Math.PI;
      const nib = shifted(pad, -0.077 + 0.03 * Math.sin(a), 0.087 + 0.064 * Math.cos(a), 0.034 + 0.044 * Math.sin(a));
      nib.yaw += 0.57;
      pencil = blend(pencil, nib, ease(t * 6) * ease((1 - t) * 6));
    }
    result.Pencil = pencil;
  }
  const bowl = result.Bowl;
  if (bowl) {
    const spoon = shifted(bowl, 0, 0.122, 0.069);
    result.Spoon = spoon;
    for (const id of people) {
      const action = scene.trips[id].activity,
        t = times[id];
      if (action !== 'cook') continue;
      const a = t * Math.PI * 8;
      const stir = shifted(bowl, 0.034 * Math.cos(a), 0.11 + 0.045 * Math.sin(a), 0.103);
      stir.roll = 0.55;
      result.Spoon = blend(spoon, stir, ease(t * 6) * ease((1 - t) * 6));
    }
  }
  for (const a of [true, false]) {
    const plate = a ? 'PlateA' : 'PlateB',
      dish = result[plate];
    if (!dish || !bowl) continue;
    const spoonKey = a ? 'SpoonA' : 'SpoonB',
      foodKey = a ? 'FoodA' : 'FoodB';
    const spoon = shifted(dish, -0.083, 0.095, 0.044);
    result[spoonKey] = spoon;
    let served = food[plate] === 'pot' ? 0 : 1;
    let eaten = food[plate] === 'empty' ? 1 : 0;
    for (const id of people) {
      const trip = scene.trips[id],
        t = times[id];
      if (trip.errand?.item !== plate) continue;
      if (trip.activity === 'serve') {
        served = ease((t - 0.3) / 0.32);
        const scoop = shifted(bowl, 0, 0.11, 0.08);
        result[spoonKey] = blend(spoon, scoop, ease(t / 0.28) * (1 - served), 0.07);
      }
      if (trip.activity === 'eat') {
        const actor = frame.actors[id];
        const lips = shifted(pose(actor.position, actor.heading), 0.135, 0.119, id === 'alex' ? 1.62 : 1.398);
        const bite = ease((t - 0.18) * 4) * ease((0.82 - t) * 4);
        result[spoonKey] = blend(spoon, lips, bite, 0.05);
        eaten = ease((t - 0.3) / 0.5);
      }
    }
    if (eaten < 1) {
      const portion = blend(shifted(bowl, 0, a ? -0.05 : 0.05, 0.031), shifted(dish, 0, 0, -0.013), served, 0.16);
      portion.size = (0.48 + 0.23 * served) * (1 - eaten);
      if (eaten > 0) portion.p[1] += 0.03 * eaten;
      result[foodKey] = portion;
    }
  }
  return { result, appliance };
}

export function applianceOn(control: Appliance | undefined, at: Vec3) {
  'worklet';
  return (
    !!control &&
    Math.abs(control.position[0] - at[0]) < 0.001 &&
    Math.abs(control.position[2] - at[2]) < 0.001 &&
    Math.abs(control.position[1] - at[1]) < 0.001
  );
}
