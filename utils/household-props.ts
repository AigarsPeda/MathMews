import clips from '@/constants/household-clips.json';
import gaits from '@/constants/household-gaits.json';
import { facingPoint, type Scene, type Trip, type Fixture } from '@/utils/household';
import type { Person } from '@/utils/household-day';
import { bedTime, wakeTime, localPoint, nightProgress, pyjamas, type NightTask } from '@/utils/household-bedtime';
import { mealTiming, residentPoint, type Playback } from '@/utils/household-motion';
import { smooth as ease } from '@/utils/household-steps';
import { fridgeHandle } from '@/utils/native-fridge';
import { offset, type Item, type Spot } from '@/utils/household-routine';
import type { Vec3 } from '@/utils/native-room-geometry';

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
  'Laptop',
  'Sketchpad',
  'Pencil',
] as const;
type Piece = (typeof pieces)[number] | 'Ball';
type Pose = { p: Vec3; yaw: number; pitch: number; roll: number; size: number; stretch?: Vec3; folds?: number[] };
export type Appliance = { position?: Vec3; heat?: boolean; doorOpen?: number; basin?: Vec3; rinse?: boolean };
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
  return pose(spot.appliance === 'rack' ? offset(spot, slide, 0) : spot.point, spot.front + Math.PI, flat(key));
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
  const [a, b] = clips[trip.activity === 'tidy' ? 'cook' : trip.activity];
  return Math.max(0, Math.min(1, (actor.sample * 60 - a) / (b - a)));
}
function grip(scene: Scene, frame: Playback, id: Person, key: Item, t: number, ground: number) {
  'worklet';
  const actor = frame.actors[id],
    trip = scene.trips[id],
    action = trip.activity;
  const p = residentPoint(trip, actor, id),
    yaw = actor.heading;
  const { sway, dip, rise, low } = gaits.walk;
  const weight = actor.clip === 'carry' ? actor.fade : actor.previousClip === 'carry' ? 1 - actor.fade : 0;
  const turn = actor.turn ? (actor.turn.angle < 0 ? 1 - actor.turn.t : actor.turn.t) : 0;
  const arc = Math.sin(Math.PI * turn);
  const extra = id === 'mia' ? 2.1 * (1 + Math.cos(4 * Math.PI * (actor.phase - 0.015))) * gaits.unit : 0;
  const bob =
    weight * (dip + extra - 0.5 * rise * (1 - Math.cos((actor.phase - low) * 4 * Math.PI))) +
    5 * gaits.unit * arc * arc * actor.fade;
  const base = pose([p[0], p[1] + ground, p[2]], yaw);
  let hold = shifted(
    base,
    0.345,
    weight * sway * Math.sin(actor.phase * 2 * Math.PI) - 7 * gaits.unit * Math.sin(2 * Math.PI * turn) * actor.fade,
    (key === 'Broom' ? 0.14 : 1.075) - bob
  );
  hold.pitch = key === 'Book' ? 0.56 : flat(key);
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
  if (key === 'Ball' && frame.ball) return pose(frame.ball, yaw);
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
  const use = shifted(
    base,
    0.116 - tip * Math.cos(yaw),
    0.015 * Math.sin(angle) - tip * Math.sin(yaw),
    (mia ? 1.462 : 1.694) - 0.134 * Math.cos(pitch) - 0.013 * Math.sin(pitch) + 0.005 * Math.sin(angle * 2)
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
    if (bed) {
      const u = job ? bedTime(job, actor.elapsed) : 0;
      const cover = ease((u - 4.31) / 1.29);
      const size = bed.fixture.scale;
      // Raise only the leading edge before pulling it across. Wait for
      // the feet to be inside, then settle the fabric onto the mattress.
      const centre = localPoint(bed.fixture, 0.449, (mia ? 1 : -1) * (0.758 - 0.338 * cover), 0.58);
      const lift = ease((u - 4.09) / 0.54);
      const settle = ease((u - 5.34) / 0.6);
      const duvet = pose(centre, bed.fixture.front);
      // Add clearance for the fingers and the toe caps as the fabric
      // crosses them. Scale from the mattress so the seam stays planted.
      duvet.stretch = [size * (0.197 + 0.803 * cover), 1 + 0.07 * lift, size];
      duvet.folds = [1 - lift, lift - settle];
      result[mia ? 'DuvetMia' : 'DuvetAlex'] = duvet;
    }
  }
  return {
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
    if (job.kind === 'wake' && moves?.length && climb?.brace) {
      const time = wakeTime(job, actor.elapsed);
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
    if (!duvet?.stretch || !duvet.folds || u < 3.41 || u > 5.94) return;
    const [folded, raised] = duvet.folds;
    const hand = shifted(
      duvet,
      (-0.492 + (job.kind === 'wake' ? (mia ? 0.133 : 0.225) : 0.519) * ease((5.13 - u) / 1.04)) * f.scale,
      (mia ? -1 : 1) * 0.282 * duvet.stretch[0],
      0.166 - 0.115 * folded + 0.16 * raised
    );
    const pull = (job.kind === 'wake' ? ease((u - 3.89) / 0.55) : ease((u - 3.41) / 0.68)) * ease((5.94 - u) / 0.62);
    return {
      right: hand.p,
      left: hand.p,
      weight: mia ? pull : 0,
      leftWeight: mia ? 0 : pull,
      squat: 0,
      lying: true,
      clearance: job.kind === 'wake' ? 1 : 0,
    };
  }
  if (job.kind === 'brush') {
    const brush = objects[mia ? 'BrushMia' : 'BrushAlex'];
    if (!brush) return;
    const { u, tap, rinse } = washing(t);
    const reach = ease(u / 0.07);
    const spa = f.name === 'bathroomSpaVanity',
      double = f.name === 'bathroomDoubleVanity';
    const control = localPoint(
      f,
      spa ? -0.282 : double ? -0.125 : -0.218,
      spa ? 0.128 : double ? 0.59 : 0.155,
      spa ? 1.414 : 1.115
    );
    const rest = localPoint(f, spa ? 0.413 : 0.357, spa ? -0.038 : double ? 0.433 : -0.042, spa ? 1.397 : 1.274);
    const right = blend(pose(rest), pose(control), tap, 0.131);
    const mixer = ease((u - 0.107) / 0.089) * ease((0.412 - u) / 0.08);
    const cup = reach * ease((0.171 - u) / 0.065);
    const side = spa ? -0.138 * cup + 0.153 * mixer : -0.058 * cup + 0.04 * mixer;
    const lean = (mia ? 0.19 : 0.115) * cup + (mia ? 0.176 : 0.125) * mixer * (1 - 0.46 * rinse);
    return {
      left: brush.p,
      right: right.p,
      weight: ease((u - 0.073) / 0.062) * ease((0.414 - u) / 0.047),
      leftWeight: reach,
      squat: 0,
      shift: [side, lean],
      clearance: reach * ease((0.409 - u) / 0.056),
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
    lean: stand || wardrobe || dresser ? 0 : 0.74 * bend,
    squat: bend * (wardrobe ? 0 : stand ? 0.33 : dresser ? 0.18 : 0.55 - 0.171 * open),
    shift: [0, slide],
    clearance: stand || wardrobe ? 0 : 1.35 * take * ease((0.34 - u) / 0.066),
  };
}

// Every mesh has a single transform. During pickup and set-down interpolate
// between real endpoints, keeping the resting pose until fingers arrive.
export function propsAt(scene: Scene, frame: Playback, rise?: Record<Person, number>) {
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
      typeof loc === 'string' ? grip(scene, frame, loc, key, times[loc], rise?.[loc] ?? 0) : onSurface(key, loc, slide);
    for (const id of people) {
      const trip = scene.trips[id],
        job = trip.errand;
      if (job?.item !== key || !job.spot) continue;
      if (trip.activity === 'take' || trip.activity === 'put') {
        const t = trip.activity === 'take' ? times[id] : 1 - times[id];
        const move = ease((t - 0.36) / 0.42);
        const surface = onSurface(key, job.spot, slide);
        const held = grip(scene, frame, id, key, times[id], rise?.[id] ?? 0);
        current = blend(surface, held, move, job.spot.appliance === 'open' ? 0.028 : 0.06);
        // Draw low objects out past the board above before lifting.
        if (surface.p[1] < 0.77 && key !== 'Broom' && !job.spot.appliance && move > 0 && move < 1) {
          const lift = ease((t - 0.46) / 0.32);
          current.p[1] = surface.p[1] + (held.p[1] - surface.p[1]) * lift + 0.025 * Math.sin(Math.PI * move);
          const pull = 0.12 * Math.sin(Math.PI * move);
          current.p[0] += pull * Math.sin(job.spot.front);
          current.p[2] += pull * Math.cos(job.spot.front);
        }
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
    let eaten = food[plate] === 'empty' ? 1 : food[plate] === 'tasted' ? 1 / 3 : 0;
    for (const id of people) {
      const trip = scene.trips[id],
        t = times[id];
      if (trip.errand?.item !== plate) continue;
      if (trip.activity === 'serve') {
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
        const lean = 0.38 - 0.2 * bite;
        const lip = id === 'alex' ? 8 : 10.5;
        const head = id === 'alex' ? 497 : 426;
        const hand = shifted(
          pose(actor.position, actor.heading),
          (34 * Math.cos(lean) + lip * Math.sin(lean)) * gaits.unit + forward,
          side,
          (head + lip * Math.cos(lean) - 34 * Math.sin(lean)) * gaits.unit - below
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
    }
    if (eaten < 1) {
      const source = shifted(bowl, 0, a ? -0.05 : 0.05, 0.031);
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
  return { result, appliance };
}

// Grasp points in the prop's frame, shared by approach, contact and carry.
// Positive depth is away from the reader. A hand on the near rim can reach
// a plate without the torso having to lean as far as the plate centre.
export function handTargets(trip: Trip, actor: Playback['actors']['alex'], objects: Props) {
  'worklet';
  if (trip.errand?.night && actor.elapsed && !actor.done) return nightHands(trip, trip.errand.night, actor, objects);
  const key = trip.errand?.item;
  if (!key) return;
  const obj = objects[key];
  if (!obj) return;
  const active = actor.elapsed > 0 && !actor.done;
  const action = active ? trip.activity : undefined;
  const pull = trip.errand?.spot?.stepIn?.pull;
  if (pull && actor.fridge?.hand) {
    const { hand, open } = actor.fridge;
    // Pull with the near hand and release before the free edge passes.
    const right = pull.fridgeHingeSide === 'left';
    const release = ease((open - 0.1) / 0.28);
    const grip = fridgeHandle(pull, open + (0.25 - open) * release, 0.047);
    const palm = facingPoint(grip, pull.heading, 0.13 * release, (right ? 0.23 : -0.23) * release);
    palm[1] = grip[1] - 0.16 * release;
    return { left: palm, right: palm, weight: right ? hand : 0, leftWeight: right ? 0 : hand, squat: 0 };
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
    height = -0.023 * (1 + Math.sin(obj.pitch));
  } else if (key === 'Phone' || key === 'Mug') {
    width = key === 'Phone' ? 0.045 : 0.063;
    height = key === 'Phone' ? 0.01 : 0.056;
    depth = 0;
  } else if (key === 'Laptop') {
    width = 0.092;
    depth = -0.032;
    height = 0.046;
  } else if (key === 'Broom') {
    width = 0.021;
    height = 0.99;
    depth = 0;
  }
  let left = shifted(obj, depth, -width, height).p;
  let right = shifted(obj, depth, width, height).p;
  if (key === 'Broom') {
    // Points on the sloping handle, above the bristles.
    const handle = (side: number) => {
      'worklet';
      const h = height + side * 0.095;
      return shifted(obj, h * Math.sin(obj.pitch), side * width - h * Math.sin(obj.roll), h * Math.cos(obj.roll)).p;
    };
    left = handle(-1);
    right = handle(1);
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
  return { left, right, weight, leftWeight: weight * (1 - release), squat };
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
