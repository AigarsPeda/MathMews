import clips from '@/constants/household-clips.json';
import gaits from '@/constants/household-gaits.json';
import { facingPoint, type Scene, type Trip, type Fixture } from '@/utils/household';
import { drawingProgress, drawingTip, pencilMark, type DrawingPage, type PencilMark } from '@/utils/household-drawing';
import type { Person } from '@/utils/household-day';
import { bedTime, bedPhase, localPoint, nightProgress, pyjamas, type NightTask } from '@/utils/household-bedtime';
import { coffeeTiming, deskTiming, mealTiming, residentPoint, type Playback } from '@/utils/household-motion';
import { angleDelta, closingStep, firstStepSway, smooth as ease, walkFit } from '@/utils/household-steps';
import { fridgeHandle } from '@/utils/native-fridge';
import { offset, type Item, type Spot } from '@/utils/household-routine';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';
import { rugInset, type RugSurface } from '@/utils/native-ground-support';

export const nightPieces = [
  'BrushAlex',
  'BrushMia',
  'BrushCup',
  'FoldAlex',
  'FoldMia',
  'DayAlex',
  'DayMia',
  'LinenShelf',
  'DuvetAlex',
  'DuvetMia',
] as const;
export const pieces = [
  ...nightPieces,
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
  'BroomHandle',
  'Laptop',
  'Sketchpad',
  'Pencil',
] as const;
type Piece = (typeof pieces)[number] | 'Ball' | 'Loose';
type Pose = {
  p: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  size: number;
  stretch?: Vec3;
  folds?: number[];
  settle?: number;
  // A decoration in someone's hands. Its room draws it from these.
  lift?: number;
  turn?: number;
  palms?: [number, number]; // Half the width and the height from the centre.
};
type BedLoad = { position: Vec3; pressure: number };
export type Appliance = {
  position?: Vec3;
  heat?: boolean;
  doorOpen?: number;
  basin?: Vec3;
  rinse?: boolean;
  beds?: BedLoad[];
  screen?: { room: string; id: string };
  toy?: { room: string; id: string; offset: Vec3 };
};

// The stock bedspread bulges through the two loose quilts unless compressed.
// Keep it down until the last sleeper leaves. Preserve the cat's hiding pose.
export function bedCoverScale(control: Appliance | undefined, at: Vec3, catCovered: boolean) {
  'worklet';
  if (catCovered) return 6.6;
  let load = 0;
  if (control?.beds) {
    for (const { position, pressure } of control.beds) {
      if (
        Math.abs(position[0] - at[0]) < 0.001 &&
        Math.abs(position[1] - at[1]) < 0.001 &&
        Math.abs(position[2] - at[2]) < 0.001
      ) {
        load = Math.max(load, pressure);
      }
    }
  }
  return 1 - 0.86 * load;
}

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
  return key === 'Sketchpad' || key === 'Phone' || key === 'Paper' ? -Math.PI / 2 : 0;
}
function onSurface(key: Item, spot: Spot, slide: number) {
  'worklet';
  return pose(spot.appliance === 'rack' ? offset(spot, slide, 0) : spot.point, spot.restYaw ?? spot.front + Math.PI, flat(key));
}
function progress(trip: Trip, actor: Playback['actors']['alex']) {
  'worklet';
  if (actor.done) return 1;
  if (!actor.elapsed) return 0;
  if (trip.activity === 'take' || trip.activity === 'put') {
    const time = actor.fridge?.pickup ?? actor.elapsed;
    return Math.min(1, time / 2);
  }
  if (trip.activity === 'wait' || trip.activity === 'fetch') return 0;
  if (trip.sit?.mug || trip.desk) return 0;
  if (trip.dining && trip.sit) return mealTiming(trip, actor.elapsed).phase;
  const [a, b] = clips[trip.activity === 'tidy' ? 'cook' : trip.activity];
  return Math.max(0, Math.min(1, (actor.sample * 60 - a) / (b - a)));
}
// Pivot about the grip to keep the bristles away from passing pets.
// Shorten the sweep on the floor and allow a larger tilt while walking.
function angleBroom(hold: Pose, frame: Playback, onFloor: boolean, id: Person) {
  'worklet';
  const yaw = hold.yaw;
  let reach = onFloor ? .1 : .19;
  let dx = 0,
    dz = 0;
  for (const pet of [
    frame.cat?.point,
    frame.actors.maple?.position,
    frame.actors[id === 'mia' ? 'alex' : 'mia'].position,
  ]) {
    if (!pet) continue;
    const x = pet[0] - hold.p[0],
      z = pet[2] - hold.p[2];
    const gap = Math.hypot(x, z);
    if (gap >= 0.76) continue;
    // At the end of a stride the brush can be almost half a metre
    // ahead of the feet. Tip the shaft farther back as a pet passes
    // the bristles, keeping the normal sweep when resting on the floor.
    if (!onFloor) reach = Math.max(reach, Math.min(.35, .53-gap));
    const strength = ease((0.76 - gap) / 0.42) / Math.max(onFloor ? .24 : .18, gap);
    dx += x * strength;
    dz += z * strength;
  }
  const scale = reach / Math.max(1, Math.hypot(dx, dz));
  dx *= scale;
  dz *= scale;
  hold.p[0] -= dx;
  hold.p[2] -= dz;
  if (!onFloor) hold.p[1] += 0.5 * (dx * dx + dz * dz);
  hold.pitch += dx * Math.sin(yaw) + dz * Math.cos(yaw);
  hold.roll += dz * Math.sin(yaw) - dx * Math.cos(yaw);
}

// The wooden shaft pivots inside a level brush. The ends can be on
// opposite sides of a rug edge even when both shoes are on the floor.
function bristleHeight(head: Pose, rugs: RugSurface[]) {
  'worklet';
  let y = FLOOR_Y;
  for (const rug of rugs) {
    for (const side of [-0.17, 0, 0.17]) {
      const depth = rugInset(facingPoint(head.p, head.yaw, 0, side), rug);
      y = Math.max(y, FLOOR_Y + (rug.height - FLOOR_Y) * ease((depth + 0.065) / 0.095));
    }
  }
  return y - 0.5 * gaits.unit;
}

function grip(scene: Scene, frame: Playback, id: Person, key: Item, t: number, ground: number, rugs: RugSurface[]) {
  'worklet';
  const actor = frame.actors[id],
    trip = scene.trips[id],
    action = trip.activity;
  const p = residentPoint(trip, actor, id),
    yaw = actor.heading;
  const { sway, dip, rise, low } = gaits.walk;
  const weight = actor.clip === 'carry' ? actor.fade : actor.previousClip === 'carry' ? 1 - actor.fade : 0;
  const stride = actor.clip === 'carry' ? actor.phase : actor.previous - clips.carry[0] / 60;
  const turn = actor.clip === 'turn' ? actor.phase : 0;
  const arc = Math.sin(Math.PI * turn);
  // The carry clip moves the pelvis relative to the root. Follow its
  // fore-aft offset and its height through both sides of a crossfade.
  const fit = gaits.walk[id];
  const mid = 0.5 - 0.5 * Math.cos((stride - low) * 4 * Math.PI);
  const extra = (fit.load * (1 - mid) + fit.mid * mid) * gaits.unit;
  const adjust =
    actor.clip === 'carry' && actor.walk && !actor.walk.close
      ? walkFit(actor.walk, stride, actor.fade, actor.speed)
      : undefined;
  const stop = weight ? closingStep(actor, id) : undefined;
  const drop = weight * (dip + extra - rise * mid) - (adjust?.height ?? 0);
  const bob =
    drop * (1 - 0.34 * (adjust?.compact ?? 0) - (adjust?.launch ?? 0)) -
    (stop?.height ?? 0) +
    5 * gaits.unit * arc * arc * actor.fade;
  const lateral =
    weight * sway * (1 - 0.18 * (adjust?.compact ?? 0)) * Math.sin(stride * 2 * Math.PI) + firstStepSway(actor, id);
  const base = pose([p[0], p[1] + ground, p[2]], yaw);
  let hold = shifted(
    base,
    0.345 + weight * fit.forward * gaits.unit * (adjust?.forward ?? 1) - (stop?.back ?? 0),
    lateral - 5 * gaits.unit * Math.sin(2 * Math.PI * turn) * actor.fade,
    (key === 'Broom' ? 0.14 : key === 'Paper' || key === 'Sketchpad' ? 1.19 : 1.075) - bob
  );
  hold.pitch = key === 'Book' ? 0.56 : flat(key);
  const loose = key === 'Loose' && scene.inventory.loose;
  if (loose) {
    // A high shelf brings it level with the face. Hold it farther out.
    const rise = Math.max(0, loose.home.point[1] + 0.04 - hold.p[1]);
    const up = ease(actor.hoist);
    hold = shifted(hold, 0.05 * up * Math.min(1, rise / 0.3), 0, rise * up);
  }
  if (actor.pastime?.action === 'inspect') {
    const { time, weight } = actor.pastime;
    const glance = shifted(
      hold,
      -0.035,
      0.057 * Math.sin(1.9 * time),
      key === 'Broom' ? 0.012 : 0.098 + 0.016 * Math.sin(time * 2.9)
    );
    glance.yaw += 0.21 * Math.sin(2.4 * time);
    glance.pitch = hold.pitch + (key === 'Phone' || key === 'Paper' ? 0.6 : 0);
    hold = blend(hold, glance, weight);
  }
  if (key === 'Broom') {
    // Carry the head ahead of the swinging toes with the handle
    // sloping back into the high hand.
    hold = { ...shifted(hold, 0.044, -0.035, 0.027), pitch: -0.092, roll: -0.081 };
    angleBroom(hold, frame, false, id);
    // Finish lifting from the last visible stroke as the first foot turns.
    const lift = trip.broomLift;
    if (lift && actor.clock < lift.at + 0.36) {
      const start = pose(lift.p, lift.yaw, lift.pitch, lift.roll);
      return blend(start, hold, ease((actor.clock - lift.at) / 0.36));
    }
  }
  if (key === 'Ball' && frame.ball) return pose(frame.ball, yaw);
  if (!actor.elapsed || actor.done) return hold;
  const w = ease(t * 6) * ease((1 - t) * 6),
    phase = t * Math.PI * 2;
  const r = id === 'mia' ? 0.84 : 1;
  const h = (id === 'mia' ? 245 : 275) * gaits.unit;
  let use: Pose;
  switch (action) {
    case 'sweep': {
      // The extended middle of the baked clip slows down. Use elapsed
      // seconds for the strokes and clip time only for pickup/release.
      const beat = actor.elapsed * (id === 'mia' ? 3.25 : 2.98);
      const stroke = beat + 0.13 * Math.sin(beat - 0.4) + 0.15 * Math.sin(beat * 0.5);
      const dx = (0.229 + 0.016 * Math.sin(beat * 0.5)) * Math.sin(stroke);
      const push = 0.042 * Math.cos(stroke) - 0.024 * Math.sin(stroke) ** 2;
      use = shifted(base, (id === 'mia' ? 0.453 : 0.488) + push, dx, 0);
      use.roll = 0.93 * dx - 0.062;
      use.pitch = -0.176 - push * 0.53;
      angleBroom(use, frame, true, id);
      use.p[1] = bristleHeight(use, rugs);
      break;
    }
    case 'water': {
      const pour = ease((t - 0.2) * 6) * ease((0.8 - t) * 6);
      use = shifted(base, 0.392 * r, 0.02 * r, h + (0.248 + 0.09 * pour) * r);
      use.pitch = 0.96 * pour;
      break;
    }
    case 'phone': {
      const { forward, side, belowEyes } = gaits.head.phone;
      // Follow standing_load in the baked clip. Bring the phone from the
      // palm guide to the outer ear, leaving room for Mia's side locks.
      const load = ease(t / 0.19) * ease((1 - t) / 0.19);
      const shift = 5 * (0.42 * Math.sin(phase) - 0.24) * load;
      const inset = id === 'mia' ? 0.006 : 0.02;
      use = shifted(
        base,
        forward * gaits.unit,
        (side + shift) * gaits.unit - inset,
        (gaits.head[id].eyes - belowEyes - 1.15 * load * load) * gaits.unit
      );
      // Swing clear of the shoulder instead of pulling the phone straight
      // through the inner boundary of the elbow's reach.
      const arc = 4 * w * (1 - w);
      const phone = blend(hold, use, w);
      phone.p = shifted(phone, 0.12 * arc, 0.04 * arc, 0).p;
      phone.yaw += 1.23 * w;
      return phone;
    }
    case 'photo':
      use = shifted(base, 0.419, 0.03, h + 0.543 * r + 0.02 * Math.sin(phase * 2));
      break;
    case 'coffee': {
      const table = trip.sit?.mug;
      const seated = table && coffeeTiming(actor.elapsed, id === 'mia');
      if (table && seated && !seated.lift) {
        const rest = pose(table, yaw);
        if (!seated.carry) return rest;
        // Carry ahead of the chest while bending to sit or stand.
        const out = shifted(hold, 0.19 * seated.transfer, 0, -0.035 * seated.transfer);
        return blend(rest, out, seated.carry, 0.145);
      }
      const lift = seated ? seated.lift : ease(4 * t) * ease(4 * (1 - t));
      // Bring the opening on the far edge of the lid to the lips. As the
      // head tips back the cup pivots around that opening, not its base.
      const sip = seated ? seated.sip : Math.sin(Math.PI * t) ** 6;
      const nod = seated ? seated.nod : 0.16 - 0.115 * sip;
      const tilt = -0.17 - 0.28 * sip;
      const { pivotBelowEyes, lipForward } = gaits.head;
      const lip = pivotBelowEyes - gaits.head[id].lipBelowEyes;
      const forward = lipForward * Math.cos(nod) + lip * Math.sin(nod);
      // Follow the weight shift in standing_load through the entire sip.
      const load = ease(t / 0.19) * ease((1 - t) / 0.19);
      const shift = 5 * (0.42 * Math.sin(phase) + 0.48) * load;
      // The sideways roll in followAction moves the lips with the head.
      const roll = 0.035 * ease((t - 0.15) / 0.21) * ease((0.85 - t) / 0.21);
      const pivot = gaits.head[id].eyes - pivotBelowEyes - (id === 'mia' ? 245 : 275);
      const lean = seated ? 0.075 - 0.023 * seated.breath : 0;
      const rise = seated ? 1.55 * seated.breath : -1.15 * load * load;
      const height = pivot * Math.cos(lean) + lip * Math.cos(nod) - lipForward * Math.sin(nod) + rise;
      use = shifted(
        base,
        gaits.unit * (pivot * Math.sin(lean) + forward - 47 * Math.sin(tilt) + 13 * Math.cos(tilt)),
        (shift - lip * Math.sin(roll)) * gaits.unit,
        h + gaits.unit * (height - 47 * Math.cos(tilt) - 13 * Math.sin(tilt))
      );
      use.pitch = tilt;
      if (table && seated) {
        // Keep the cup level until it clears the rim and the knees.
        const drink = blend(pose(table, yaw), use, lift, 0.14);
        drink.pitch = tilt * ease((lift - 0.67) / 0.33);
        return drink;
      }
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

// Attach both brushes to the same cup, even when the bathroom is rotated.
// The handle is the mesh origin. Keep the bristles at the lips as the
// wrist changes its angle and the stroke moves from one cheek to the other.
// Enter and leave the sink in reverse order. The free hand can reach the
// mixer only while the toothbrush is parked clear of the spout.
function washing(t: number) {
  'worklet';
  const u = Math.min(t, 1 - t);
  const turnOn = ease((u - 0.132) / 0.064) * ease((0.235 - u) / 0.039);
  const turnOff = ease((u - 0.291) / 0.041) * ease((0.395 - u) / 0.063);
  return {
    u,
    tap: turnOn + turnOff,
    rinse: ease((u - 0.207) / 0.046) * ease((0.317 - u) / 0.043),
    running: u > 0.196 && u < 0.332,
  };
}

function toothbrush(f: Fixture, id: Person, base: Pose, t: number, elapsed: number) {
  'worklet';
  const mia = id === 'mia',
    spa = f.name === 'bathroomSpaVanity',
    double = f.name === 'bathroomDoubleVanity';
  const side = mia ? 1 : -1;
  const cup = pose(
    localPoint(
      f,
      spa ? -0.175 : double ? 0.17 : -0.118,
      (spa ? 1.019 : double ? 0.94 : 0.472) + side * 0.037,
      spa ? 1.35 : double ? 1.19 : 1.215
    ),
    f.front + Math.PI,
    0,
    side * 0.16
  );
  if (!t || t >= 1) return cup;
  const { u, rinse } = washing(t);
  const lifted = shifted(cup, 0.058, 0, 0.137);
  const out = blend(cup, lifted, ease((u - 0.07) / 0.04));
  const held = shifted(base, 0.484, -0.182, mia ? 1.186 : 1.299);
  held.pitch = 0.39;
  const safe = blend(out, held, ease((u - 0.11) / 0.064), 0.046);
  // Point the tip diagonally into the stream from the cup side.
  const spout = localPoint(f, double ? -0.02 : 0.015, double ? 0.49 : 0, spa ? 1.326 : 1.177);
  const sink = pose(facingPoint(spout, f.front, 0.077, 0.096), base.yaw + 0.896, 2.1);
  sink.p[1] = spout[1] + 0.078;
  const rinsing = blend(safe, sink, rinse, 0.059);
  const angle = elapsed * (mia ? 14.1 : 12.9);
  const yaw = -0.84 + 0.23 * Math.sin(1.43 * elapsed);
  const pitch = -1.2 + 0.08 * Math.sin(angle);
  const tip = 0.134 * Math.sin(pitch) - 0.013 * Math.cos(pitch);
  // Aim the centre of each brushing stroke just above the relaxed lip line.
  const face = gaits.head[id];
  const bristleHeight = (face.eyes - face.lipBelowEyes) * gaits.unit + 0.004;
  const use = shifted(
    base,
    gaits.head.lipForward * gaits.unit + 0.002 - tip * Math.cos(yaw),
    0.015 * Math.sin(angle) - tip * Math.sin(yaw),
    bristleHeight - 0.134 * Math.cos(pitch) - 0.013 * Math.sin(pitch) + 0.005 * Math.sin(angle * 2)
  );
  use.yaw += yaw;
  use.pitch = pitch;
  return blend(rinsing, use, ease((u - 0.368) / 0.061), 0.039);
}

function opening(t: number) {
  'worklet';
  return ease((t - 0.078) / 0.098) * ease((0.922 - t) / 0.098);
}

function folded(f: Fixture, id: Person, base: Pose, t: number, open: number) {
  'worklet';
  const mia = id === 'mia',
    wardrobe = f.name === 'bedroomWardrobe',
    stand = f.name === 'bedroomLoftStand',
    dresser = f.name === 'bedroomDresser';
  const depth = wardrobe ? 0.21 : stand ? 0.1 : dresser ? 0.21 + 0.558 * open : 0.18 + 0.45 * open;
  const y = wardrobe ? 1.015 : stand ? 0.636 : dresser ? 0.925 : 0.531;
  const stack = pose(localPoint(f, depth, (mia ? 1 : -1) * 0.142, y), f.front + Math.PI, 0, 0, Math.min(1, f.scale));
  const u = Math.min(t, 1 - t);
  const drawer = !stand && !wardrobe;
  const pickup = drawer ? 0.248 : 0.219;
  if (u <= pickup) return stack;
  const lift = shifted(stack, 0, 0, drawer ? (dresser ? 0.29 : 0.235) * f.scale : 0.052);
  const free = blend(stack, lift, ease((u - pickup) / 0.052));
  const unfold = ease((u - 0.35) / 0.111);
  const collar = shifted(base, 0.318 - 0.145 * unfold, 0, (mia ? 0.93 : 1.07) + (mia ? 0.196 : 0.24) * unfold);
  collar.pitch = 1.46 * unfold;
  const obj = blend(free, collar, ease((u - pickup - 0.052) / 0.099), 0.046);
  obj.stretch = [1 + 0.54 * unfold, 1, 1 + 1.6 * unfold];
  return obj;
}

function nightProps(scene: Scene, frame: Playback, result: Props, rise?: Record<Person, number>) {
  'worklet';
  const stations = scene.inventory.stations;
  if (!stations) return;
  const sink = stations.basin?.fixture,
    f = stations.closet?.fixture;
  let open = 0,
    running = false;
  const people: Person[] = ['alex', 'mia'];
  const beds: BedLoad[] = [];
  for (const id of people) {
    const job = scene.trips[id].errand?.night;
    if (!job || !frame.actors[id].elapsed) continue;
    const t = nightProgress(job, frame.actors[id].elapsed);
    if (job.kind === 'brush') running = washing(t).running;
    if (job.kind === 'change' || job.kind === 'dress') open = opening(t);
  }
  if (sink?.name === 'bathroomDoubleVanity')
    result.BrushCup = pose(localPoint(sink, 0.17, 0.94, 1.105), sink.front, 0, 0, sink.scale);
  if (f?.name === 'bedroomWardrobe') result.LinenShelf = pose(localPoint(f, 0, 0, 0.96), f.front, 0, 0, f.scale);
  if (f?.name === 'bedroomNightstand') {
    const linen = pose(localPoint(f, 0.11 + 0.45 * open, 0, 0.383), f.front);
    linen.stretch = [0.371 * f.scale, 7.77 * f.scale, 0.516 * f.scale];
    result.LinenShelf = linen;
  }
  for (const id of people) {
    const actor = frame.actors[id],
      job = scene.trips[id].errand?.night;
    const t = job ? nightProgress(job, actor.elapsed) : 0;
    const mia = id === 'mia',
      p = actor.position;
    const base = pose([p[0], p[1] + (rise?.[id] ?? 0), p[2]], actor.heading);
    if (sink)
      result[mia ? 'BrushMia' : 'BrushAlex'] = toothbrush(sink, id, base, job?.kind === 'brush' ? t : 0, actor.elapsed);
    if (f) {
      const worn = pyjamas(!!scene.inventory.nightwear?.[id], job, actor.elapsed);
      const key = worn ? (mia ? 'DayMia' : 'DayAlex') : mia ? 'FoldMia' : 'FoldAlex';
      result[key] = folded(f, id, base, job?.kind === 'change' || job?.kind === 'dress' ? t : 0, open);
    }
    const bed = stations.beds[id];
    if (bed && job?.station.fixture.kind !== 'sofa') {
      const u = job ? bedTime(job, actor.elapsed) : 0;
      if (u > 1.1) beds.push({ position: bed.fixture.position, pressure: ease((u - 1.1) / 1.3) });
      const cover = ease((u - 4.43) / 1.16);
      const foot = ease((u - 4.58) / 1.21);
      const size = bed.fixture.scale;
      // Raise only the leading edge before pulling it across. Wait for
      // the feet to be inside, then settle the fabric onto the mattress.
      const centre = localPoint(bed.fixture, 0.449, (mia ? 1 : -1) * 0.42, 0.58);
      const lift = ease((u - 4.24) / 0.56) * (1 - ease((u - 5.06) / 0.82));
      const draw = 4 * cover * (1 - cover);
      // The loose edge follows the binding at the knees, then clears
      // the toes. The same phases release the feet first on waking.
      // The leading edge needs the full arch to cross the toes.
      // Unload it as the padding moves in, leaving a softer trailing fold.
      const unload = ease((u - 5.15) / 0.43);
      const sweep = ease((u - 4.53) / 0.44) * (1 - 0.62 * unload) * (1 - ease((u - 5.25) / 0.67));
      const duvet = pose(centre, bed.fixture.front);
      // The mesh unfolds from the fixed outside seam. Let the binding
      // lead the foot, then slacken the cloth as the hand releases it.
      duvet.stretch = [size, 1 + 0.07 * cover, size];
      // Follow the four-second lie loop only at the chest. Let the
      // fabric settle before the person sits up or catches the binding.
      const breath = ease((u - 5.94) / 0.26) * (0.5 + 0.5 * Math.sin((u - 6) * Math.PI * 0.5));
      // The corner rolls back over the wrist independently of the foot.
      const tuck = ease((u - 5.34) / 0.32) * (1 - ease((u - 5.87) / 0.13));
      duvet.folds = [1 - cover, lift, draw, cover - foot, sweep, breath, tuck];
      // The wrist clears the binding before the quilt moulds to the legs.
      // Reverse this envelope on waking, including a cold start in bed.
      duvet.settle = ease((u - 5.34) / 0.66);
      result[mia ? 'DuvetMia' : 'DuvetAlex'] = duvet;
    }
  }
  return {
    beds,
    basin: sink?.position,
    rinse: running,
    closet: open && f?.name !== 'bedroomLoftStand' ? f?.position : undefined,
    open,
  };
}

function nightHands(trip: Trip, job: NightTask, actor: Playback['actors']['alex'], objects: Props) {
  'worklet';
  const t = nightProgress(job, actor.elapsed);
  const mia = job.person === 'mia';
  const f = job.station.fixture;
  if (job.kind === 'sleep' || job.kind === 'wake') {
    const u = bedTime(job, actor.elapsed);
    const climb = trip.sit?.climb;
    const moves = climb?.transfers;
    if (moves?.length && climb?.brace) {
      const time = bedPhase(job, actor.elapsed);
      if (time >= moves[0].start - 0.45) {
        if (time >= 6) return;
        const edge = climb.brace;
        const weight = ease((time - moves[0].start + 0.45) / 0.45);
        if (!weight) return;
        // Hold both palms fixed while loaded, lifting them only while
        // seated between pushes. The targets stay in mattress space.
        let i = 0;
        while (i + 1 < moves.length && time >= moves[i + 1].start) i++;
        const a = moves[i],
          b = moves[i + 1];
        const move = (side: 'right' | 'left') => {
          if (time <= a.end) return a[side];
          if (!b) {
            // Match the exact contact that braceOnSeat takes over.
            const width = gaits.brace[job.person];
            const rim = facingPoint(
              edge,
              trip.facing,
              climb.inset - gaits.brace.setback,
              side === 'right' ? width : -width
            );
            rim[1] = edge[1] + gaits.brace.height;
            return blend(pose(a[side], 0), pose(rim, 0), ease((time - a.end) / (5.94 - a.end)), 0.054).p;
          }
          const phase = ease((time - a.end) / (b.start - a.end));
          return blend(pose(a[side], 0), pose(b[side], 0), phase, 0.081).p;
        };
        return {
          right: move('right'),
          left: move('left'),
          weight,
          leftWeight: weight,
          squat: 0,
          lying: true,
          bracing: true,
        };
      }
    }
    const duvet = objects[mia ? 'DuvetMia' : 'DuvetAlex'];
    if (!duvet?.stretch || !duvet.folds || u < 3.89 || u > 5.99) return;
    const [folded, raised, draw] = duvet.folds;
    // Sample the cream binding at column 24 (mirrored for Mia). Its
    // ripple is asymmetric. Keep the centre of the palm 12 mm above it.
    const height = mia
      ? 0.20372 - 0.11586 * folded + 0.20489 * raised + 0.01024 * draw
      : 0.20345 - 0.11568 * folded + 0.20543 * raised + 0.01156 * draw;
    const hand = shifted(
      duvet,
      ((mia ? -0.53477 : -0.54526) + 0.18 * folded) * f.scale,
      (mia ? -1 : 1) * (0.3015 - 0.58631 * folded + 0.05571 * draw) * f.scale,
      0.012 + height * duvet.stretch[1]
    );
    // Come back around the top edge before tucking the arm inside.
    // The reverse arc frees the wrist above the blanket on waking.
    const release = ease((u - 5.28) / 0.44);
    const returnToChest = shifted(duvet, (mia ? -0.71 : -0.8) * f.scale, (mia ? 0.13 : -0.29) * f.scale, 0.34);
    const palm = blend(hand, returnToChest, release, 0.083).p;
    const pull = ease((u - 3.89) / 0.35) * ease((5.99 - u) / 0.31);
    return {
      right: palm,
      left: palm,
      weight: mia ? pull : 0,
      leftWeight: mia ? 0 : pull,
      squat: 0,
      lying: true,
      quilt: 1 - release,
    };
  }
  if (job.kind === 'brush') {
    const brush = objects[mia ? 'BrushMia' : 'BrushAlex'];
    if (!brush) return;
    const { u, tap, rinse } = washing(t);
    const reach = ease(u / 0.07);
    const spa = f.name === 'bathroomSpaVanity',
      double = f.name === 'bathroomDoubleVanity',
      raised = f.name === 'bathroomWcFurniture';
    const control = localPoint(
      f,
      spa ? -0.282 : double ? -0.125 : -0.218,
      spa ? 0.128 : double ? 0.59 : 0.155,
      spa ? 1.414 : raised ? 1.27 : 1.115
    );
    const rest = localPoint(f, spa ? 0.413 : 0.357, spa ? -0.038 : double ? 0.433 : -0.042, spa ? 1.397 : 1.274);
    // Mia's shoulder passes close to the high return arc over the
    // double basin. Clear the spout without folding the elbow shut.
    const right = blend(pose(rest), pose(control), tap, double && mia ? 0.028 : 0.131);
    const mixer = ease((u - 0.107) / 0.089) * ease((0.412 - u) / 0.08);
    const cup = reach * ease((0.171 - u) / 0.065);
    const side = spa ? -0.138 * cup + 0.153 * mixer : -0.058 * cup + 0.04 * mixer;
    // Load the knees as the weight moves over the planted feet. A
    // straight leg would tip the entire figure towards the basin.
    const far = spa && mia;
    const distance = (mia ? 0.19 : 0.115) * cup + (mia ? 0.176 : 0.125) * mixer * (1 - 0.46 * rinse);
    const forward = distance * (far ? 0.94 : spa ? 0.82 : 0.7);
    const load = reach * ease((0.411 - u) / 0.078);
    const squat = 0.01 * load + (side * side + forward * forward) * (mia ? 1.12 : 0.84);
    // Anticipate both touches of the mixer. Keep the chest inclined
    // while the hand travels back over the spout between touches.
    const turn =
      ease((u - 0.137) / 0.053) * ease((0.247 - u) / 0.045) + ease((u - 0.276) / 0.049) * ease((0.386 - u) / 0.046);
    const tapPitch = spa ? (mia ? 0.407 : 0.245) : mia ? 0.397 : 0.317;
    const lean = (spa ? 0.47 : 0.28) * load + (far ? 0.246 : 0.132) * cup + tapPitch * turn;
    return {
      left: brush.p,
      right: right.p,
      weight: (raised || spa ? ease(u / 0.085) : ease((u - 0.073) / 0.062)) * ease((0.414 - u) / 0.047),
      leftWeight: reach,
      overEdge: true,
      raised,
      squat,
      lean,
      shift: [side, forward],
      clearance: (raised || spa ? 1.28 : 1) * reach * ease((0.409 - u) / 0.056),
    };
  }
  if (job.kind !== 'change' && job.kind !== 'dress') return;
  const cloth = mia ? (objects.FoldMia ?? objects.DayMia) : (objects.FoldAlex ?? objects.DayAlex);
  if (!cloth) return;
  const u = Math.min(t, 1 - t),
    open = opening(t);
  const wardrobe = f.name === 'bedroomWardrobe',
    stand = f.name === 'bedroomLoftStand',
    dresser = f.name === 'bedroomDresser';
  const take = stand ? 1 : ease((u - 0.145) / 0.074);
  const weight = ease(u / (stand ? 0.205 : 0.092));
  const h = dresser ? 0.968 : 0.383;
  // Release hinged handles once the panels have momentum. Do not
  // follow them to the far outside of the open cabinet.
  const angle = Math.min(0.79, open * 1.658);
  const width = cloth.stretch?.[0] ?? 1;
  const palm = (s: number) => {
    'worklet';
    const handle = wardrobe
      ? localPoint(f, 0.46 + 0.645 * Math.sin(angle), -s * (0.72 - 0.645 * Math.cos(angle)), 1.135)
      : localPoint(f, dresser ? 0.465 + 0.558 * open : 0.435 + 0.45 * open, dresser ? -s * 0.4 : 0, h);
    const grip = shifted(cloth, -0.012, s * 0.085 * width * cloth.size, 0.008);
    if (stand || wardrobe) return blend(pose(handle), grip, take).p;
    grip.p[1] += 0.024 * ease((0.315 - u) / 0.053);
    // Let go on the outside of the drawer. Both wrists pass above
    // the lip before descending together onto the folded shirt.
    const high = dresser ? 1.32 : 0.81;
    const outside = pose(localPoint(f, dresser ? 1.14 : 0.96, -s * 0.19, high));
    const above = pose([grip.p[0], outside.p[1], grip.p[2]]);
    const up = !dresser && s < 0 ? outside : blend(pose(handle), outside, ease((u - 0.162) / 0.038));
    const over = blend(up, above, ease((u - 0.192) / 0.034), 0.022);
    return blend(over, grip, ease((u - 0.219) / 0.029)).p;
  };
  const bend = weight * ease((0.369 - u) / 0.108);
  const slide = wardrobe ? 0 : stand ? 0 : bend * (mia ? 0.148 : 0.082) * (1 - 0.55 * open);
  return {
    left: palm(-1),
    right: palm(1),
    weight,
    leftWeight: weight * (stand || wardrobe || dresser ? 1 : ease((u - 0.092) / 0.086)),
    overEdge: stand,
    // Keep the torso engaged as the wrists pass over the drawer front.
    lean: stand || wardrobe || dresser ? 0 : (0.74 + 0.24 * ease((0.209 - u) / 0.072)) * bend,
    squat: bend * (wardrobe ? 0 : stand ? 0.33 : dresser ? 0.18 : 0.55 - 0.171 * open),
    shift: [0, slide],
    clearance: stand || wardrobe ? 0 : 1.35 * take * ease((0.34 - u) / 0.066),
  };
}

// The model and the reaching wrist follow the same short push and return.
// Move along the axles' rolling direction for a train, across the hands for a ball.
function toyOffset(trip: Trip, actor: Playback['actors']['alex']): Vec3 {
  'worklet';
  const w = ease((actor.elapsed - 0.96) / 0.25) * ease((4.04 - actor.elapsed) / 0.25);
  const stroke = w * 0.115 * Math.sin((actor.elapsed - 1) * Math.PI * 1.5);
  const axis = trip.toyAxis ?? trip.facing;
  return [stroke * Math.cos(axis), 0, -stroke * Math.sin(axis)];
}

// The pencil's short end is 18 rig units from the grip. Pivot about
// the tip on the paper, then lay the pencil flat before withdrawing.
function deskPencil(sheet: Vec3, facing: number, time: number, page?: DrawingPage) {
  'worklet';
  const { stroke } = deskTiming(time);
  const tip = drawingTip(drawingProgress(time));
  const radius = page?.radius ?? 0.1;
  const roll = 0.96 * stroke;
  const angle = facing - (page?.heading ?? facing);
  const side = radius * (tip.x * Math.cos(angle) + tip.z * Math.sin(angle));
  const slope = page?.tilt ?? 0;
  // Match the ink plane, including the slight pitch of the open book.
  const dx = side * (Math.cos(slope) - 1);
  const x = radius * tip.x + dx * Math.cos(angle);
  const z = radius * tip.z + dx * Math.sin(angle);
  const lift = 0.035 * Math.sin(Math.PI * stroke) + stroke * (side * Math.sin(slope) + tip.lift);
  const rest = radius + 0.014;
  const nib = shifted(pose(sheet, facing), stroke * z, rest + stroke * (x - rest), 0.009 - 0.003 * stroke + lift);
  const grip = shifted(nib, 0, 18 * gaits.unit * Math.cos(roll), 18 * gaits.unit * Math.sin(roll));
  grip.roll = roll;
  return grip;
}

// A loose spoon stays on the dish. Once the grip has closed, lift it
// clear of the rim and keep it level in front of the resident's chest.
function withdrawSpoon(
  actor: Playback['actors'][Person], id: Person, t: number, spoon: Pose, rest: Pose, rise: number
) {
  'worklet';
  if (!actor.withdrawal) return spoon;
  const held = t >= 1 / 6 && t <= 5 / 6;
  const safe = held
    ? shifted(pose(actor.position, actor.heading), 0.26, 0.155, (id === 'mia' ? 1.14 : 1.27) + rise)
    : rest;
  return blend(spoon, safe, ease(actor.withdrawal), held ? 0.055 : 0);
}

// Every mesh has a single transform. During pickup and set-down interpolate
// between real endpoints, keeping the resting pose until fingers arrive.
export function propsAt(scene: Scene, frame: Playback, rise?: Record<Person, number>, rugs: RugSurface[] = []) {
  'worklet';
  const result: Props = {};
  const { locations, rack, food } = scene.inventory;
  const people: Person[] = ['alex', 'mia'];
  let slide = 0;
  let appliance: Appliance | undefined;
  let mark: PencilMark | undefined;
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
      const fridge = frame.actors[id].fridge;
      if (fridge) appliance = { position: spot.base, heat: false, doorOpen: fridge.open };
      else if (spot.appliance === 'open' && t < 0.84) appliance = { position: spot.base, heat: false };
    } else if (trip.activity === 'cook' && t < 0.95) appliance = { position: spot.base, heat: true };
  }
  if (rack) result.Rack = pose(offset(rack, slide, 0), rack.front);
  for (const key of Object.keys(locations) as Item[]) {
    const loc = locations[key];
    if (!loc) continue;
    let current =
      typeof loc === 'string'
        ? grip(scene, frame, loc, key, times[loc], rise?.[loc] ?? 0, rugs)
        : onSurface(key, loc, slide);
    for (const id of people) {
      const trip = scene.trips[id],
        job = trip.errand;
      if (job?.item !== key || !job.spot || job.loose !== (key === 'Loose' ? scene.inventory.loose?.key : undefined)) continue;
      if (trip.activity === 'take' || trip.activity === 'put') {
        const t = trip.activity === 'take' ? times[id] : 1 - times[id];
        // Reverse along the same lifted path only while both hands own it.
        const withdrawal = frame.actors[id].withdrawal;
        let move = ease((t - 0.36) / 0.42);
        if (withdrawal && t >= 0.36) move += (1 - move) * ease(withdrawal);
        const surface = onSurface(key, job.spot, slide);
        const held = grip(scene, frame, id, key, times[id], rise?.[id] ?? 0, rugs);
        current = blend(surface, held, move, job.spot.appliance === 'open' ? 0.028 : 0.06 * (1 - (key === 'Loose' ? ease(frame.actors[id].hoist) : 0)));
        // Lift the plate above the shelf, slide the far rim past the
        // front edge, then lower to the carrying height. Reverse on return.
        if (
          job.spot.appliance === 'open' &&
          (key === 'PlateA' || key === 'PlateB') &&
          surface.p[1] > held.p[1] &&
          move > 0 &&
          move < 1
        ) {
          const pull = ease((t - 0.36) / 0.31);
          const lower = ease((t - 0.62) / 0.16);
          current = blend(surface, held, pull);
          current.p[1] = surface.p[1] + 0.026 * Math.sin(Math.PI * pull) + (held.p[1] - surface.p[1]) * lower;
        }
        // Draw low objects out past the board above before lifting.
        if (surface.p[1] < 0.77 && key !== 'Broom' && (!job.spot.appliance || key === 'Bowl') && move > 0 && move < 1) {
          const lift = ease((t - 0.46) / 0.32);
          current.p[1] = surface.p[1] + (held.p[1] - surface.p[1]) * lift + 0.025 * Math.sin(Math.PI * move);
          const pull = 0.12 * Math.sin(Math.PI * move);
          current.p[0] += pull * Math.sin(job.spot.front);
          current.p[2] += pull * Math.cos(job.spot.front);
        }
      }
    }
    const { loose } = scene.inventory;
    if (key === 'Loose' && loose) {
      const id = typeof loc === 'string' ? loc : undefined;
      // Clear the floor before turning it upright between the palms.
      const picker = people.find((who) => scene.trips[who].errand?.loose === loose.key);
      current.lift = id ? 1 : picker ? ease((times[picker] - 0.5) / 0.3) : 0;
      if (picker && !id && scene.trips[picker].activity !== 'take') current.lift = 0;
      const turned = id ? angleDelta(frame.actors[id].heading - loose.yaw) : 0;
      current.turn = id && scene.trips[id].activity === 'put' ? turned * (1 - ease((times[id] - 0.22) / 0.42)) : turned;
      current.palms = [Math.max(0.05, Math.min(0.19, loose.radius)), loose.gripHeight * current.lift];
    }
    if (key === 'Broom') {
      const shaft = shifted(current, 0, 0, 36 * gaits.unit);
      shaft.pitch = current.pitch;
      shaft.roll = current.roll;
      result.BroomHandle = shaft;
      current = pose(current.p, current.yaw);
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
  for (const id of people) {
    const trip = scene.trips[id];
    if (trip.desk && trip.activity === 'sketch') {
      const facing = trip.sit?.facing ?? trip.facing;
      const elapsed = frame.actors[id].elapsed;
      result.Pencil = deskPencil(trip.desk, facing, elapsed, trip.page);
      if (trip.page) mark = pencilMark(trip.page, facing, elapsed);
    }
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
      const current = blend(spoon, stir, ease(t * 6) * ease((1 - t) * 6));
      result.Spoon = withdrawSpoon(frame.actors[id], id, t, current, spoon, rise?.[id] ?? 0);
    }
  }
  for (const a of [true, false]) {
    const plate = a ? 'PlateA' : 'PlateB';
    const place = scene.trips[a ? 'alex' : 'mia'].dining;
    if (place) result[plate] = pose(place.plate, place.facing);
    const dish = result[plate];
    if (!dish || (!bowl && !place)) continue;
    const spoonKey = a ? 'SpoonA' : 'SpoonB',
      foodKey = a ? 'FoodA' : 'FoodB';
    const spoon = shifted(dish, -0.083, 0.095, 0.044);
    result[spoonKey] = spoon;
    let served = place || food[plate] !== 'pot' ? 1 : 0;
    let eaten = place ? 0 : food[plate] === 'empty' ? 1 : food[plate] === 'tasted' ? 1 / 3 : 0;
    for (const id of people) {
      const trip = scene.trips[id],
        t = times[id];
      if (trip.errand?.item !== plate) continue;
      if (trip.activity === 'serve' && bowl) {
        served = ease((t - 0.3) / 0.32);
        const scoop = shifted(bowl, -0.065, 0.11, 0.08);
        result[spoonKey] = blend(spoon, scoop, ease(t / 0.28) * (1 - served), 0.07);
      }
      if (trip.activity === 'tidy') {
        // Gather the last crumbs and settle the spoon before lifting the dish.
        const arc = 4 * Math.PI * t;
        const sweep = shifted(dish, -0.024 + 0.056 * Math.cos(arc), 0.068 + 0.052 * Math.sin(arc), 0.052);
        sweep.roll = 0.28 + 0.14 * Math.sin(arc);
        result[spoonKey] = blend(spoon, sweep, ease((t - 0.16) * 6) * ease((0.84 - t) * 6), 0.034);
      }
      if (trip.activity === 'eat') {
        const actor = frame.actors[id];
        const bite = ease((t - 0.18) * 4) * ease((0.82 - t) * 4);
        // The spoon mesh extends along local -X. Turn its outer edge
        // onto the lips while the grip stays in front of and below them.
        const { forward, below, tip } = gaits.bite;
        const side = Math.sqrt(tip * tip - forward * forward - below * below);
        const seated = !!trip.dining && !!trip.sit;
        const lean = seated ? 0.08 : 0.38 - 0.2 * bite;
        const { pivotBelowEyes, lipForward } = gaits.head;
        const lip = pivotBelowEyes - gaits.head[id].lipBelowEyes;
        const head = gaits.head[id].eyes - pivotBelowEyes;
        const hand = shifted(
          pose(seated ? residentPoint(trip, actor, id) : actor.position, actor.heading),
          (lipForward * Math.cos(lean) + lip * Math.sin(lean)) * gaits.unit + forward,
          side,
          (head + lip * Math.cos(lean) - lipForward * Math.sin(lean)) * gaits.unit - below
        );
        hand.p[1] += rise?.[id] ?? 0;
        hand.yaw -= Math.atan2(forward, side);
        hand.roll = -Math.asin(below / tip);
        const meal = mealTiming(trip, actor.elapsed);
        const scoop = Math.sin(Math.PI * meal.pause);
        const from = shifted(spoon, 0.042 * scoop, -0.02 * Math.sin(2 * Math.PI * meal.pause), -0.012 * scoop);
        result[spoonKey] = blend(from, hand, bite);
        eaten += meal.eaten * (trip.errand.taste ? 1 / 3 : 1 - eaten);
      }
      if (trip.activity === 'eat' || trip.activity === 'serve' || trip.activity === 'tidy')
        result[spoonKey] = withdrawSpoon(frame.actors[id], id, t, result[spoonKey]!, spoon, rise?.[id] ?? 0);
    }
    if (eaten < 1) {
      const source = bowl ? shifted(bowl, 0, a ? -0.05 : 0.05, 0.031) : dish;
      const destination = shifted(dish, 0, 0, -0.013);
      // The spoon carries the portion over the plate before tipping it in.
      let portion = served ? destination : source;
      if (served > 0 && served < 1) {
        const scoop = shifted(result[spoonKey]!, 0, -0.105, -0.01);
        portion = blend(blend(source, scoop, ease(served * 4)), destination, ease((served - 0.7) / 0.3));
      }
      portion.size = (0.48 + 0.23 * served) * (1 - eaten);
      if (eaten > 0) portion.p[1] += 0.03 * eaten;
      result[foodKey] = portion;
    }
  }
  const night = nightProps(scene, frame, result, rise);
  if (night?.closet) appliance = { position: night.closet, doorOpen: night.open, heat: false };
  if (night?.basin) appliance = { ...appliance, basin: night.basin, rinse: night.rinse };
  if (night?.beds.length) appliance = { ...appliance, beds: night.beds };
  for (const id of people) {
    const trip = scene.trips[id],
      task = trip.errand?.task;
    // A single seated viewer keeps the screen on even while the other
    // resident opens the refrigerator or works at the stove.
    if (trip.screen && trip.errand?.task?.action !== 'fireside' && trip.sit && frame.actors[id].seated) {
      appliance = { ...appliance, screen: { room: trip.sit.room, id: trip.screen.id } };
    }
    if (task?.action === 'play' && task.targetId && frame.actors[id].clip === 'shelf') {
      appliance = {
        ...appliance,
        toy: { room: task.room, id: task.targetId, offset: toyOffset(trip, frame.actors[id]) },
      };
    }
  }
  return { result, appliance, mark };
}

// Grasp points in the prop's frame, shared by approach, contact and carry.
// Positive depth is away from the reader. A hand on the near rim can reach
// a plate without the torso having to lean as far as the plate centre.
export function handTargets(trip: Trip, actor: Playback['actors']['alex'], objects: Props) {
  'worklet';
  if (trip.errand?.night && actor.elapsed && !actor.done) return nightHands(trip, trip.errand.night, actor, objects);
  if (trip.desk && (actor.clip === 'work' || actor.clip === 'sketch')) {
    const base = pose(trip.desk, trip.sit?.facing ?? trip.facing);
    const t = actor.elapsed;
    const { reach, stroke } = deskTiming(t);
    const typing = (side: number) => {
      const tap = 0.5 + 0.5 * Math.sin(15 * t + side);
      return shifted(base, 0.012 * Math.sin(4 * t), 0.094 * side + 0.024 * Math.sin(3 * t + side),
        0.027 + 0.018 * tap).p;
    };
    const draw = actor.clip === 'sketch' && objects.Pencil;
    return {
      left: draw ? shifted(base, 0, -0.115, 0.028).p : typing(-1),
      right: draw ? draw.p : typing(1),
      weight: reach, leftWeight: reach, squat: 0, overEdge: true, lean: stroke * (draw ? 0.19 : 0.08),
    };
  }
  if (trip.contact && actor.clip === 'work') {
    const t = actor.elapsed;
    const weight = ease(t / 0.6) * ease((21 - t) / 0.6);
    const hand = (side: number) => {
      const p = facingPoint(trip.contact!, trip.facing, 0, side * 0.09 + Math.sin(4 * t) * 0.018);
      p[1] = trip.contact![1] + 0.014 * Math.sin(15 * t + side);
      return p;
    };
    return { left: hand(-1), right: hand(1), weight, leftWeight: weight, squat: 0, overEdge: true };
  }
  if (trip.contact && actor.clip === 'shelf' && trip.errand?.task?.action === 'play') {
    const [dx, , dz] = toyOffset(trip, actor);
    const weight = ease(actor.elapsed / 1.05) * ease((5 - actor.elapsed) / 1.05);
    const point: Vec3 = [trip.contact[0] + dx, trip.contact[1] + 0.05, trip.contact[2] + dz];
    return { left: point, right: point, weight, leftWeight: 0, squat: weight * Math.max(0, 0.96 - point[1]) * 0.62 };
  }
  if (trip.shelfEdge && actor.clip === 'shelf') {
    const t = progress(trip, actor);
    const leftWeight = Math.min(1, t / 0.22, (1 - t) / 0.22);
    const cleaning = trip.errand?.task?.action;
    if (cleaning === 'dust' || cleaning === 'wipe') {
      const contact = ease((t - 0.2) / 0.6);
      const stroke = Math.sin(4 * Math.PI * contact);
      const flat = cleaning === 'wipe';
      const left = facingPoint(trip.shelfEdge, trip.facing, flat ? 0.085 : 0, 0.08 + 0.135 * stroke);
      left[1] = trip.shelfEdge[1] + (flat ? 0.09 * (1 - leftWeight) : 0.045 * Math.sin(2 * Math.PI * contact));
      return { left, right: left, weight: 0, leftWeight, squat: 0, shelf: true, wipe: flat };
    }
    return { left: trip.shelfEdge, right: trip.shelfEdge, weight: 0, leftWeight, squat: 0, shelf: true };
  }
  const key = trip.errand?.item;
  if (!key) return;
  const obj = objects[key];
  if (!obj) return;
  const active = actor.elapsed > 0 && !actor.done;
  const action = active ? trip.activity : undefined;
  // A blocked pickup can become a glance or stretch. The errand still
  // names the object for scheduling, but it never left its shelf.
  if (!trip.carrying && (action === 'look' || action === 'stretch')) return;
  const pull = trip.errand?.spot?.stepIn?.pull;
  if (pull && actor.fridge?.hand) {
    const { hand, open } = actor.fridge;
    // Pull with the near hand and release before the free edge passes.
    const right = pull.fridgeHingeSide === 'left';
    const release = ease((open - 0.1) / 0.28);
    const grip = fridgeHandle(pull, open + (0.25 - open) * release, 0.047);
    // Let the elbow extend in front of the panel. Close the last few
    // centimetres along the door normal as the shoulder comes forward.
    const approach = 0.088 * (1 - hand) * (1 - release);
    // Let the elbow fold farther out as a wider door swings past it.
    const clearance = 0.11 + 0.04 * ease((pull.scale - 1) / 0.1);
    const palm = facingPoint(grip, pull.heading, approach + clearance * release, (right ? 0.23 : -0.23) * release);
    palm[1] = grip[1] - 0.16 * release;
    // The wrist follows the hinge immediately. Let the body unbend
    // over the pull instead of snapping upright as reach becomes easy.
    return {
      left: palm,
      right: palm,
      weight: right ? hand : 0,
      leftWeight: right ? 0 : hand,
      squat: 0,
      pullFrom: fridgeHandle(pull, 0, 0.047),
      pullLean: hand * (1 - ease(open / 0.66)),
    };
  }
  const t = progress(trip, actor);
  const pickup = action === 'take' || action === 'put';
  const contact = action === 'put' ? 1 - t : t;
  const use = ease(t * 6) * ease((1 - t) * 6);
  const holding = trip.carrying ? !(trip.activity === 'put' && actor.done) : trip.activity === 'take' && actor.done;
  const weight = pickup ? ease(contact / 0.36) : holding ? 1 : active ? use : 0;
  if (weight <= 0) return;
  const plate = key === 'PlateA' || key === 'PlateB';
  const tool = plate ? objects[key === 'PlateA' ? 'SpoonA' : 'SpoonB'] : objects.Spoon;
  let width = 0.11,
    depth = -0.02,
    height = 0;
  if (plate) {
    width = 0.116;
    depth = -0.074;
    height = 0.035;
  } else if (key === 'Bowl') {
    width = 0.148;
    height = 0.026;
    if (pickup && trip.errand?.spot?.stepIn) {
      // Hold the near rim of a high bowl, easing back to the handles as
      // it comes down to carrying height.
      const near = ease((obj.p[1] - 1.26) / 0.2);
      depth -= 0.065 * near;
      width -= 0.024 * near;
      height -= 0.035 * near;
    }
  } else if (key === 'Loose') {
    [width, height] = obj.palms ?? [width, height];
  } else if (key === 'Ball') {
    width = 0.064;
    depth = -0.044;
    height = 0.036;
    if (action === 'throw') {
      // The baked throw owns the hand from wind-up through the catch.
      const transfer = 1 - ease(actor.elapsed / 0.42) + ease((actor.elapsed - 5.4) / 0.6);
      if (!transfer) return;
      return {
        left: shifted(obj, depth, -width, height).p,
        right: shifted(obj, depth, width, height).p,
        weight: transfer,
        leftWeight: transfer,
        squat: 0,
      };
    }
  } else if (key === 'Book' || key === 'Sketchpad' || key === 'Paper') {
    width = key === 'Paper' ? 0.197 : 0.142;
    depth = -0.036;
    // At the shelf the paper lies flat. Pinch its edge from above,
    // then slide the palm down the side as the page turns upright.
    height = -0.023 * (1 + Math.sin(obj.pitch)) + 0.037 * ease(-Math.sin(obj.pitch));
  } else if (key === 'Phone' || key === 'Mug') {
    width = key === 'Phone' ? 0.045 : 0.063;
    height = key === 'Phone' ? 0.01 + 0.019 * ease(-Math.sin(obj.pitch)) : 0.056;
    depth = 0;
  } else if (key === 'Laptop') {
    width = 0.092;
    depth = -0.032;
    height = 0.046;
  } else if (key === 'Broom' && objects.BroomHandle) {
    // Match Filament's X, Z, Y rotation order exactly. Keep the thumb
    // towards the cap and seat the shaft inside each curled hand.
    const handle = objects.BroomHandle;
    const c = Math.cos(handle.pitch),
      s = Math.sin(handle.pitch);
    const cr = Math.cos(handle.roll),
      sr = Math.sin(handle.roll);
    const x = Math.cos(handle.yaw),
      z = Math.sin(handle.yaw);
    const axis: Vec3 = [s * z - sr * c * x, cr * c, s * x + sr * c * z];
    const by: Vec3 = [cr * x, sr, -cr * z];
    const front: Vec3 = [c * z + s * sr * x, -s * cr, c * x - s * sr * z];
    const hand = (side: number) => {
      'worklet';
      const h = side < 0 ? 0.738 : 1.029;
      const back: Vec3 = [0, 0, 0],
        palm: Vec3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        back[k] = side * 0.6 * by[k] - 0.8 * front[k];
        const across = side * 0.8 * by[k] + 0.6 * front[k];
        palm[k] = handle.p[k] + axis[k] * h + across * 0.029 + back[k] * 0.015;
      }
      return { back, palm };
    };
    const lower = hand(-1),
      upper = hand(1);
    return {
      left: lower.palm,
      right: upper.palm,
      weight,
      leftWeight: weight,
      squat: 0,
      shaft: axis,
      wrists: [lower.back, upper.back],
    };
  }
  let left = shifted(obj, depth, -width, height).p;
  let right = shifted(obj, depth, width, height).p;
  if (action === 'coffee' && trip.sit?.mug && trip.support) {
    const mia = trip.errand?.task?.person === 'mia';
    const { grip, free } = coffeeTiming(actor.elapsed, mia);
    // Keep the free palm on the thigh through the forward lean. Release
    // the cup only on the table and withdraw above the near edge.
    const lap = pose(trip.support, actor.heading);
    const height = mia ? 0.065 : 0.09;
    const brace = grip * ease((trip.support[1] + 0.23 - obj.p[1]) / 0.4);
    const knee = shifted(lap, 0.2 + 0.105 * brace, -0.155, height - 0.105 * brace);
    left = blend(pose(left), knee, free, 0.045).p;
    right = shifted(obj, 0.056 * Math.sin(obj.pitch), width, 0.056 * Math.cos(obj.pitch)).p;
    right = blend(shifted(lap, 0.2, 0.155, height), pose(right), grip, 0.19).p;
    return { left, right, weight: 1, leftWeight: 1, squat: 0, mugGrip: [1 - free, grip] };
  }
  if (action === 'work') {
    right = shifted(
      obj,
      depth,
      width + 0.046 * Math.sin(6 * Math.PI * t),
      height + 0.012 * Math.sin(34 * Math.PI * t)
    ).p;
  }
  if (tool && (action === 'serve' || action === 'eat' || action === 'tidy' || action === 'cook')) {
    right = action === 'serve' ? blend(pose(right), tool, use).p : tool.p;
  }
  if (action === 'sketch' && objects.Pencil) right = blend(pose(right), objects.Pencil, use).p;
  // Let the free hand relax as the eater straightens up. The authored
  // head and the spoon then meet at exactly the same point.
  const release =
    action === 'eat'
      ? ease((t - 0.18) * 4) * ease((0.82 - t) * 4)
      : action === 'coffee' || action === 'phone'
        ? use
        : 0;
  const low = pickup && key !== 'Broom' ? trip.errand?.spot?.point[1] : undefined;
  const squat = low && low < 0.77 ? Math.max(0, 0.7 - low) * weight * (1 - ease((contact - 0.36) / 0.42)) : 0;
  // Keep both elbows in the opening when retrieving a bowl. The
  // same tuck leaves room beside a rack while carrying a broad sheet.
  const tuck =
    key === 'Paper' ? 1 : key === 'Bowl' && pickup && trip.errand?.spot?.stepIn ? ease((0.86 - contact) / 0.29) : 0;
  const overEdge =
    (pickup && trip.errand?.spot?.appliance !== 'rack' && key !== 'Broom' && key !== 'Ball' &&
      !(key === 'Loose' && low && low < 0.4)) ||
    action === 'work' ||
    action === 'eat' ||
    action === 'tidy' ||
    action === 'cook';
  // Keep a carried dish in both hands. Release a resting rim as the
  // spoon comes back, or both hands if they haven't closed yet.
  const carried = !action || action === 'serve' || (pickup && contact >= 0.36);
  const reach = actor.withdrawal && !carried ? 1 - ease(actor.withdrawal) : 1;
  return {
    left, right, weight: weight === 1 ? 1 : weight * reach,
    leftWeight: weight * (1 - release) * reach, squat, overEdge, tuck,
    // Nothing hangs over an object on the open floor, so they can bend to it.
    stoop: key === 'Loose' && !!low && low < 0.4,
  };
}

export function applianceOn(control: Appliance | undefined, at: Vec3) {
  'worklet';
  return (
    !!control?.position &&
    Math.abs(control.position[0] - at[0]) < 0.001 &&
    Math.abs(control.position[2] - at[2]) < 0.001 &&
    Math.abs(control.position[1] - at[1]) < 0.001
  );
}
