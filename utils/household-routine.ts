import clips from '@/constants/household-clips.json';
import gaits from '@/constants/household-gaits.json';
import { KIDS_CABINET, PLAN_ROOMS } from '@/constants/apartment-layout';
import { seatId, sightAction, taskAvailable, taskTools, type HouseholdTask } from '@/utils/household-tasks';
import { settledCat } from '@/utils/household-traffic';
import { sofaSample } from '@/utils/household-conversation';
import {
  facingPoint,
  fridgeApproach,
  planScene,
  roomAt,
  sharedTask,
  standingPoint,
  withinReach,
  type Floor,
  type Fixture,
  type FridgeStep,
  type Group,
  type Scene,
  type Trip,
} from '@/utils/household';
import { bedPhase, nightStations, pyjamas, type NightStations, type NightTask } from '@/utils/household-bedtime';
import { nextAgenda, welcomeAgenda, type Activity, type Agenda, type Person, type Stop } from '@/utils/household-day';
import { apartmentOffset } from '@/utils/apartment-world';
import { isFridgeDecorationId } from '@/constants/decoration-motion';
import type { Playback } from '@/utils/household-motion';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';
import { worldClockReading, type WorldClock } from '@/utils/world-clock';

type Plate = 'PlateA' | 'PlateB';
export type Item =
  | Plate
  | 'Bowl'
  | 'Mug'
  | 'Paper'
  | 'Book'
  | 'Can'
  | 'Phone'
  | 'Ball'
  | 'Broom'
  | 'Laptop'
  | 'Sketchpad'
  | 'Loose'; // A decoration the cat knocked over. Its mesh stays with the room.
export type Spot = {
  room: Stop[0];
  id?: string;
  point: Vec3;
  goal: Vec3;
  front: number;
  restYaw?: number;
  appliance?: 'open' | 'stove' | 'rack';
  base?: Vec3;
  stepIn?: FridgeStep;
};
type Stock = Partial<Record<Item, Spot>>;
type Loose = { id: string; key: string; radius: number; gripHeight: number; yaw: number; home: Spot };
// Pick up and return, only return again, or let go of a removed object.
// Someone idle in front of the shelf steps aside for the carrier.
export type Tidy = { person: Person; loose?: Loose; take?: Spot; aside?: Vec3 };
export type Inventory = {
  stations?: NightStations;
  nightwear?: Partial<Record<Person, boolean>>;
  locations: Partial<Record<Item, Spot | Person>>;
  food: Record<Plate, 'pot' | 'served' | 'tasted' | 'empty'>;
  rack?: Spot;
  loose?: Loose;
};
export type Errand = {
  loose?: string; // Key of the pickup. The same decoration can fall again later.
  task?: HouseholdTask;
  unavailable?: boolean;
  night?: NightTask;
  stop: Stop;
  item?: Item;
  spot?: Spot;
  taste?: boolean;
  nextJob?: Errand;
  personal?: boolean;
  extra?: number;
  gaze?: boolean; // Take in the thing in front of them.
};
type Beat = Record<Person, Errand> & { maple: Stop; miaFirst?: boolean };
export type { HouseholdTask } from '@/utils/household-tasks';
export type Schedule = {
  agenda: Agenda;
  queue: Beat[];
  layout: ReturnType<typeof furnishing>;
  requests?: HouseholdTask[];
};

const people: Person[] = ['alex', 'mia'];

function reservedItem(task: HouseholdTask, layout: Schedule['layout']) {
  if (task.person === 'both') return;
  if (task.action === 'deskDraw') return 'Sketchpad';
  // A fixed monitor does not reserve the portable laptop.
  if (task.action === 'work' && task.targetId && task.targetId !== layout.homes.Laptop?.id) return;
  return taskTools[task.action];
}

// A request only stays here while someone is getting up. Each resident
// has one current instruction, including when a pair splits up.
export function queueHouseholdTask(schedule: Schedule, task: HouseholdTask, scene?: Scene): Schedule {
  // Someone stretched out on the sofa sits up to make room.
  const peer = task.person === 'alex' ? 'mia' : 'alex';
  const lying = task.person !== 'both' && scene?.trips[peer].errand?.task;
  if (lying && lying.action === 'lie' && lying.room === task.room && lying.targetId === seatId(task)) {
    const { room, targetId, catSeat } = { ...task, targetId: seatId(task) };
    schedule = queueHouseholdTask(schedule, { person: peer, action: 'rest', room, targetId, catSeat });
  }
  const other = schedule.requests?.filter((pending) => {
    if (task.person === 'both' || pending.person === 'both' || task.person === pending.person) return false;
    // The pair cannot both pick up the single broom while waking.
    const tool = reservedItem(task, schedule.layout);
    if (tool && tool === reservedItem(pending, schedule.layout)) return false;
    return task.action !== 'brush' || pending.action !== 'brush';
  });
  return { ...schedule, requests: [...(other ?? []), task] };
}

// Each person can leave the shelf, use an item and return it at their
// own pace. Shared stations, meals and fetch still have explicit cues.
function chain(steps: Errand[]): Errand {
  return steps.reduceRight((nextJob, job) => ({ ...job, nextJob }));
}

// Use a real local fixture or borrow a free item. Don't take an item
// reserved for the other person's next errand, even before pickup.
function nearbyJob(
  floor: Floor,
  scene: Scene,
  state: Playback,
  inventory: Inventory,
  free: NonNullable<Playback['free']>
): Errand {
  const { id, seconds } = free;
  const p = state.actors[id].position;
  const peer = id === 'alex' ? 'mia' : 'alex';
  const occupied = scene.trips[peer].path.at(-1)!;
  const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const reserved = new Set<Item>();
  for (let job = scene.trips[peer].errand; job; job = job.nextJob) if (job.item) reserved.add(job.item);
  const room = roomAt(p)?.id ?? scene.trips[id].errand?.stop[0] ?? 'livingRoom';
  const prior = scene.trips[id].errand?.item;
  // A short delay during a shared job leaves no time to borrow a prop.
  // Stay at the current mark, away from the other person's approach.
  if (free.local) {
    const c = apartmentOffset(room);
    return {
      stop: [room, scene.trips[id].activity === 'stretch' ? 'look' : 'stretch', p[0] - c[0], p[2] - c[2]],
      personal: true,
    };
  }
  // Leave the approach to a shared doorway clear even if the item is
  // free. A short diversion should never cut across the partner's goal.
  const blocksApproach = (goal: Vec3) => {
    const x = goal[0] - p[0],
      z = goal[2] - p[2];
    const along = ((occupied[0] - p[0]) * x + (occupied[2] - p[2]) * z) / Math.max(0.01, x * x + z * z);
    const t = Math.max(0, Math.min(1, along));
    return Math.hypot(p[0] + x * t - occupied[0], p[2] + z * t - occupied[2]) < 1;
  };
  const choices: [Item, Activity, number][] = [
    ['Laptop', 'work', 21],
    ['Phone', 'phone', 11],
    ['Paper', 'read', 16],
    ['Sketchpad', 'sketch', 17],
  ];
  for (const [item, action, duration] of choices) {
    const spot = inventory.locations[item];
    if (!spot || typeof spot === 'string' || spot.room !== room || item === prior || reserved.has(item)) continue;
    const d = distance(p, spot.goal);
    if (d > 4.45 || blocksApproach(spot.goal) || duration + d / 0.75 + 2 > seconds) continue;
    if (action === 'work') return { ...at(action, item, spot), personal: true };
    return chain(
      [at('take', item, spot), at(action, item, spot), at('put', item, spot)].map((job) => ({ ...job, personal: true }))
    );
  }
  const nearby = floor.fixtures.filter(
    (f) => f.room === room && distance(p, f.center) < 3.7 && distance(occupied, f.center) > 1.15
  );
  const seat = nearby.find((f) => f.kind === 'sofa');
  if (seat && seconds > 15 && scene.trips[id].activity !== 'rest') return { stop: [seat.room, 'rest'], personal: true };
  const shelf = nearby.find((f) => f.kind === 'shelf');
  if (
    shelf &&
    scene.trips[id].activity !== 'shelf' &&
    !(scene.trips[id].errand?.personal && scene.trips[id].activity === 'look')
  ) {
    const extra = Math.min(13, Math.max(0, seconds - distance(p, shelf.center) / 0.74 - 5));
    return { stop: [shelf.room, 'shelf'], personal: true, extra };
  }
  const center = apartmentOffset(room);
  const look = scene.trips[id].activity === 'stretch' || seconds > 8;
  return {
    stop: [room, look ? 'look' : 'stretch', p[0] - center[0], p[2] - center[2]],
    personal: true,
    extra: look ? Math.min(9, Math.max(0, seconds - 5)) : 0,
  };
}

const tools: Partial<Record<Activity, Item>> = {
  ...taskTools,
  photo: 'Phone', // Only on their own initiative, never from a menu.
  read: 'Paper',
  cook: undefined,
  throw: 'Ball',
  take: 'Book',
  put: 'Book',
};

// Offset from the actual furniture pivot, in apartment metres. Keep the standing
// target separate from the object, especially for drawers that slide out.
function place(f: Fixture, depth: number, side: number, y: number, gap = 0.52, appliance?: Spot['appliance']): Spot {
  const point = facingPoint(f.position, f.front, depth, side);
  point[1] = y;
  return {
    id: f.id,
    point,
    goal: facingPoint(point, f.front, gap),
    front: f.front,
    room: f.room,
    appliance,
    base: f.position,
  };
}

export function furnishing(floor: Floor, cat?: Vec3) {
  const homes: Stock = {};
  const items = floor.fixtures;
  const kitchen = items.filter((f) => f.room === 'kitchen');
  const fit = (spot: Spot) => withinReach(floor, spot.goal);
  const assign = (item: Item, spot: Spot) => {
    if (!homes[item] && fit(spot)) homes[item] = spot;
  };
  if (floor.book) {
    const { front, position } = floor.book;
    // At a corner the wall can rule out a straight approach to the end
    // of the shelf. Stand closer to its centre and face the same book.
    for (const side of [0, -0.18, 0.18]) {
      assign('Book', { room: 'livingRoom', point: position, front, goal: facingPoint(position, front, 0.55, side) });
    }
  }
  for (const f of items) {
    const k = f.scale;
    if (/^office(Long)?Rack/.test(f.name)) {
      assign('Paper', place(f, 0.05, -0.27, FLOOR_Y + 1.375 * k + 0.009, 0.55));
      assign('Broom', place(f, 0, -0.8, FLOOR_Y, 0.58));
      assign('Sketchpad', place(f, 0.04, 0.22, FLOOR_Y + 1.375 * k + 0.035, 0.55));
    }
    if (f.laptop) assign('Laptop', place(f, f.laptop.depth, f.laptop.side, f.laptop.y, 0.44));
    if (/Nightstand/.test(f.name)) assign('Phone', place(f, 0.18, -0.13, f.height + 0.017, 0.55));
    if (/Wardrobe/.test(f.name)) assign('Broom', place(f, 0.12, -0.32, FLOOR_Y + 0.14, 0.71, 'open'));
    if (f.room === 'livingRoom' && /^shelf(Wood|Green)/.test(f.name))
      assign('Ball', place(f, 0.15 * k, 0.025, FLOOR_Y + 0.175 * k + 0.079, 0.5));
  }
  // The other bedside table stays free of the folded nightwear.
  const stands = items.filter((f) => f.name === 'bedroomLoftStand');
  if (stands.length > 1) assign('Phone', place(stands[1], 0.16, -0.07, stands[1].height + 0.017, 0.54));
  const counters = kitchen.filter((f) => /Counter/.test(f.name));
  let canCounter: Fixture | undefined;
  for (const f of kitchen.filter((o) => /Sink/.test(o.name))) {
    // Keep the pickup in front of the sink so two people can use the aisle.
    // On fitted kitchens the can sits just across the join on the adjacent
    // counter, leaving the dry strip beside the tap clear for the cat.
    const can = place(f, 0.11, 0.61 * f.scale, FLOOR_Y + 1.23 * f.scale + 0.141, 0.57);
    if (/^kitchenModernSink/.test(f.name)) {
      const right = facingPoint(f.position, f.front, 0, 1.84 * f.scale);
      const counter = counters.find(
        (c) =>
          Math.hypot(c.position[0] - right[0], c.position[2] - right[2]) < 0.08 && Math.cos(c.front - f.front) > 0.99
      );
      if (counter && counter.scale >= 0.6) {
        // The fixed-size spout fits along the worktop behind the landing.
        // Keep the can within arm's reach from the sink side of the join.
        can.point = place(counter, -0.10, -0.79 * counter.scale, counter.height + 0.141).point;
        can.restYaw = counter.front + Math.PI / 2;
        canCounter = counter;
      } else if (counter) can.point = place(counter, 0.225, -0.64 * counter.scale, counter.height + 0.141).point;
    }
    assign('Can', can);
  }
  for (const f of counters) {
    const mug = place(f, 0.21, /^kitchenModern/.test(f.name) ? -0.06 : -0.19, f.height, 0.54);
    if (f === canCounter) mug.point = place(f, -0.05, 0.015, f.height).point;
    assign('Mug', mug);
  }
  const fridge = kitchen.find((f) => f.kind === 'fridge');
  if (fridge) {
    const retro = fridge.name === 'kitchenFridge';
    const loft = fridge.name === 'kitchenLoftPantry';
    const graphite = fridge.name === 'kitchenGraphitePantry';
    const y = FLOOR_Y + (retro ? 1.08 : loft ? 0.31 : graphite ? 0.63 : 1.202) * fridge.scale + 0.065;
    const hinged = isFridgeDecorationId(fridge.name);
    // A tall modern fridge has a deeper shelf. Draw the bowl forward
    // while leaving its rim behind the closed door's inner liner.
    const inset = 0.19 * fridge.scale;
    const shelf = place(
      fridge,
      hinged && !retro ? Math.max(inset, 0.37 * fridge.scale - 0.157) : inset,
      graphite ? 0 : (hinged ? 0.28 : 0.35) * fridge.latch * fridge.scale,
      y,
      graphite ? 0.65 : 0.79,
      'open'
    );
    if (hinged) {
      const approach = fridgeApproach(floor, fridge, shelf.point);
      if (approach) assign('Bowl', { ...shelf, ...approach });
    } else assign('Bowl', shelf);
  }
  // A fitted pantry has an accessible lower drawer or shelf for the plates.
  if (fridge && /Pantry/.test(fridge.name)) {
    const y = FLOOR_Y + (fridge.name === 'kitchenLoftPantry' ? 0.78 : 1.604) * fridge.scale;
    const gap = fridge.name === 'kitchenGraphitePantry' ? 0.69 : 0.79;
    const a = place(fridge, 0.17, -0.158, y, gap, 'open'),
      b = place(fridge, 0.17, 0.158, y, gap, 'open');
    if (fridge.name === 'kitchenGraphitePantry') {
      // Keep both elbows between the open leaves even for a side plate.
      a.goal = facingPoint(a.goal, fridge.front, 0, 0.11);
      b.goal = facingPoint(b.goal, fridge.front, 0, -0.11);
    }
    if (fit(a) && fit(b)) {
      homes.PlateA = a;
      homes.PlateB = b;
    }
  }
  const hob = kitchen.find((f) => f.kind === 'stove');
  const cookingIsland = hob?.name === 'kitchenGraphiteIsland';
  const stove =
    hob &&
    place(
      cookingIsland ? { ...hob, front: hob.front + Math.PI } : hob,
      0.24 * hob.scale,
      0.25 * hob.scale,
      FLOOR_Y + 1.246 * hob.scale + 0.065,
      0.62,
      'stove'
    );
  // Prefer the open shelf. For fitted kitchens use a free section of the worktop.
  for (const f of [...kitchen.filter((o) => o.kind === 'cupboard'), ...counters]) {
    if (homes.PlateA) break;
    const open = f.kind === 'cupboard';
    const a = place(f, open ? 0.17 : 0.2, -0.158, open ? FLOOR_Y + 0.675 * f.scale : f.height, 0.6);
    const b = place(f, open ? 0.17 : 0.2, 0.158, a.point[1], 0.6);
    if (fit(a) && fit(b)) {
      homes.PlateA = a;
      homes.PlateB = b;
      break;
    }
  }
  const island = kitchen.find((o) => /Island/.test(o.name));
  const table = items.find((f) => f.kind === 'table' && f.room === 'diningRoom');
  const far = island && place(island, 0.39 * island.scale, 0.6 * island.scale, 0, 0.61);
  const blocked = cat && far && Math.hypot(cat[0] - far.goal[0], cat[2] - far.goal[2]) < 0.87;
  const seats = island
    ? [1, -1].map((s) =>
        place(island, 0.39 * island.scale, s * 0.6 * island.scale, FLOOR_Y + 1.23 * island.scale, 0.61)
      )
    : table
      ? [1, -1].map((s) => place({ ...table, front: table.front + (s * Math.PI) / 2 }, 0.24, 0, table.height, 0.61))
      : [];
  if (island && blocked) {
    const end = { ...island, front: island.front + Math.PI / 2 };
    seats[0] = place(end, 1.08 * island.scale, -0.45 * island.scale, seats[0].point[1], 0.62);
  }
  if (island && /Loft|Graphite/.test(island.name)) {
    for (const [i, s] of [-1, 1].entries()) {
      const end = { ...island, front: island.front + (s * Math.PI) / 2 };
      seats[i] = place(end, 1.22 * island.scale, 0, seats[0].point[1], 0.62);
    }
  }
  const cabinet = counters[0] ?? kitchen.find((f) => /Sink/.test(f.name));
  const rack = cabinet && place(cabinet, cabinet.depth - 0.125, 0, FLOOR_Y + 0.53, 0.84, 'rack');
  const slots =
    rack && [1, -1].map((s) => ({ ...rack, point: offset(rack, 0.0, s * 0.157), goal: offset(rack, 0.84, s * 0.157) }));
  const meal =
    homes.Bowl &&
    homes.PlateA &&
    homes.PlateB &&
    stove &&
    fit(stove) &&
    slots?.every(fit) &&
    seats.length === 2 &&
    seats.every(fit)
      ? {
          fridge: homes.Bowl,
          plates: [homes.PlateA, homes.PlateB],
          stove,
          seats,
          slots,
          singleFile: cookingIsland || !!blocked,
        }
      : undefined;
  // The built-in low cabinet remains in an unfurnished apartment. A spare
  // broom and props appear there only when the player needs them.
  const spares: Stock = {};
  if (!homes.Broom || !homes.Book || !homes.Can) {
    const room = PLAN_ROOMS.find((r) => r.id === 'kidsRoom')!;
    const center = apartmentOffset(room.id);
    for (const side of [1, -1]) {
      const x = (side === 1 ? KIDS_CABINET[0] : KIDS_CABINET[2]) + side * 0.32;
      const point: Vec3 = [center[0] + x - room.x, FLOOR_Y, center[2] + KIDS_CABINET[3] - room.z + 0.12];
      const goal = standingPoint(floor, facingPoint(point, 0, 0.58), 0.12);
      if (goal) {
        spares.Broom ??= { room: room.id, point, goal, front: 0 };
        const top = facingPoint(point, 0, -0.31, 0.43 * side);
        const approach = standingPoint(floor, facingPoint(top, 0, 0.64), 0.12);
        if (!approach) continue;
        const key = spares.Book ? 'Can' : 'Book';
        top[1] = 0.715 + 0.085 + 0.032 + (key === 'Book' ? 35 * gaits.unit : 0.141);
        spares[key] = { room: room.id, point: top, goal: approach, front: 0 };
      }
    }
  }
  if (!homes.Bowl && stove && fit(stove)) spares.Bowl = stove;
  return { homes, meal, rack, spares, stove: stove && fit(stove) ? stove : undefined };
}

export function offset(spot: Spot, forward: number, side: number) {
  'worklet';
  const p = facingPoint(spot.point, spot.front, forward, side);
  p[1] = spot.point[1];
  return p;
}

const at = (action: Activity, item: Item, spot: Spot): Errand => ({ stop: [spot.room, action], item, spot });
const wait: Errand = { stop: ['kitchen', 'wait'] };
const islandEnd: Errand = { stop: ['kitchen', 'look', 1.9, 2.5] };
const clearAisle: Errand = { stop: ['kitchen', 'look', 2.55, 0] };
const pause: Stop = ['diningRoom', 'wait'];
type Kitchen = NonNullable<ReturnType<typeof furnishing>['meal']>;
function prepare({
  fridge,
  plates: [a, b],
  stove,
  seats: [left, right],
  slots: [first, second],
  singleFile,
}: Kitchen): Beat[] {
  const sequence: Beat[] = [];
  const step = (alex: Errand, mia = wait, maple: Stop = pause) => sequence.push({ alex, mia, maple });
  // The farther diner enters first. This leaves an exit even in a galley kitchen.
  const doorway: Errand = { stop: ['diningRoom', 'look', 1.75, 2.45] };
  const kitchenExit: Errand = { stop: ['kitchen', 'look', 1.9, -1.05] };
  const bow: Stop = ['diningRoom', 'bow', 2.45, 1.38];
  const wave: Errand = { stop: ['diningRoom', 'wave', 1.75, 2.45] };
  const stretch: Errand = { stop: ['diningRoom', 'stretch', 1.75, 2.45] };
  step(
    chain([at('take', 'Bowl', fridge), at('put', 'Bowl', stove), at('cook', 'Bowl', stove)]),
    chain([doorway, stretch, kitchenExit]),
    ['diningRoom', 'sniff', 2.45, 1.38]
  );
  // At an island hob or with a cat in the aisle the cook must pass the pantry on the way out.
  // Keep the second plate on the shelf until the exit is free.
  if (singleFile) {
    step(
      chain([at('take', 'PlateA', a), at('serve', 'PlateA', stove), at('put', 'PlateA', left)]),
      chain([clearAisle, doorway, wave, { stop: ['kitchen', 'stretch', 2.55, 0] }]),
      bow
    );
    step(islandEnd, at('take', 'PlateB', b));
    step(at('tidy', 'PlateA', left), at('serve', 'PlateB', stove));
  } else {
    step(at('take', 'PlateA', a), clearAisle);
    step(at('serve', 'PlateA', stove), at('take', 'PlateB', b));
    step(at('put', 'PlateA', left), at('serve', 'PlateB', stove));
  }
  step({ ...at('eat', 'PlateA', left), taste: true }, at('put', 'PlateB', right));
  step(at('eat', 'PlateA', left), at('eat', 'PlateB', right), bow);
  step(wait, at('take', 'PlateB', right));
  const unload: Errand[] = [{ stop: ['kitchen', 'look', -0.9, 0.2] }, at('take', 'PlateA', first)];
  if (singleFile) {
    step(islandEnd, at('put', 'PlateB', second));
    step({ ...at('tidy', 'PlateA', left), extra: 5 }, chain([at('take', 'Bowl', stove), at('put', 'Bowl', fridge)]));
    step(
      chain([at('take', 'PlateA', left), at('put', 'PlateA', first), ...unload]),
      // Check the other end of the table while Alex circles the island.
      // Stretching already ends at the doorway, so a second doorway
      // target would leave Mia there for both trips to the pantry.
      chain([clearAisle, doorway, stretch, { stop: ['diningRoom', 'look', 0.15, 2.35] }])
    );
  } else {
    step({ ...at('tidy', 'PlateA', left), extra: 2 }, chain([at('put', 'PlateB', second), at('take', 'Bowl', stove)]));
    step(
      chain([at('take', 'PlateA', left), at('put', 'PlateA', first), unload[0]]),
      // Take the short way back to the dining room past the fridge.
      chain([at('put', 'Bowl', fridge), kitchenExit])
    );
    step(unload[1], doorway);
  }
  step(
    chain([at('put', 'PlateA', a), at('take', 'PlateB', second), at('put', 'PlateB', b)]),
    chain([wave, clearAisle, { stop: ['kitchen', 'look', 2.88, -1.6] }]),
    bow
  );
  return sequence;
}

// A blocked return trip must not strand the dishes for the rest of the
// session. Resume from their last committed positions before the next meal.
function finishMeal(kitchen: Kitchen, inventory: Inventory): Errand[] {
  const steps: Errand[] = [];
  const step = (job: Errand) => steps.push(job);
  const bowl = inventory.locations.Bowl;
  if (bowl && typeof bowl !== 'string' && !sameSpot(bowl, kitchen.fridge)) {
    step(at('take', 'Bowl', bowl));
    step(at('put', 'Bowl', kitchen.fridge));
  }
  for (const [i, key] of (['PlateA', 'PlateB'] as const).entries()) {
    const source = inventory.locations[key],
      home = kitchen.plates[i];
    if (!source || typeof source === 'string') continue;
    const served = inventory.food[key] === 'served' || inventory.food[key] === 'tasted';
    if (!served && sameSpot(source, home)) continue;
    const seat = kitchen.seats[i],
      rack = kitchen.slots[i];
    if (served && !sameSpot(source, seat)) {
      step(at('take', key, source));
      step(at('put', key, seat));
    }
    if (served) step(at('eat', key, seat));
    if (served || !sameSpot(source, rack)) {
      step(at('take', key, served ? seat : source));
      step(at('put', key, rack));
    }
    step(at('take', key, rack));
    step(at('put', key, home));
  }
  return steps;
}

function routine(
  floor: Floor,
  agenda: Agenda,
  inventory: Inventory,
  layout: ReturnType<typeof furnishing>,
  cat: Vec3
): Beat[] {
  const { homes, meal } = layout;
  const { alex, mia, maple } = agenda.tasks;
  if (alex[1] === 'cook') {
    if (meal) {
      const unfinished = finishMeal(meal, inventory);
      if (unfinished.length) {
        const recover = chain(unfinished);
        const breakTime: Errand = { stop: ['diningRoom', 'rest'], personal: true };
        return [
          { alex: wait, mia: clearAisle, maple },
          { alex: recover, mia: breakTime, maple: pause },
        ];
      }
      inventory.food = { PlateA: 'pot', PlateB: 'pot' };
      return prepare(meal);
    }
    return [{ alex: { stop: ['kitchen', 'look'] }, mia: { stop: ['diningRoom', 'stretch'] }, maple }];
  }
  const reserved = new Set<Item>();
  function jobs(stop: Stop, partner: Stop): Errand[] {
    const [room, action] = stop;
    const item = tools[action];
    if (!item) return [{ stop }];
    const home = homes[item];
    const idle: Errand[] = [{ stop: [room, 'look'] }];
    if (!home || reserved.has(item)) return idle;
    reserved.add(item);
    const current = inventory.locations[item];
    const source = current && typeof current !== 'string' ? current : home;
    if (action === 'work' || action === 'take' || action === 'put') return [at(action, item, home)];
    if (action === 'book') return [{ stop, item }];
    if (action === 'water' && !floor.fixtures.some((f) => f.kind === 'plant' && f.room === room)) return idle;
    const steps = [at('take', item, source), { stop, item }, at('put', item, home)];
    // The library story spans three agenda entries. Work on one project
    // alongside the reader, with each item staying in its owner's hands.
    const phase = partner[1];
    if (phase === 'take') return [steps[0]];
    if (phase === 'book') return [steps[1]];
    if (phase === 'put') return [steps[2]];
    return steps;
  }
  const a = jobs(alex, mia),
    b = jobs(mia, alex);
  // Two pickups at the same end of a narrow aisle can't both reserve
  // the floor in front of the shelf, even before the cat walks in.
  const x = a[0].spot?.goal,
    y = b[0].spot?.goal;
  const gap = x && y ? Math.hypot(x[0] - y[0], x[2] - y[2]) : Infinity;
  if (
    a.length === 3 &&
    b.length === 3 &&
    x &&
    y &&
    (gap < 0.7 ||
      (gap < 0.9 && Math.min(Math.hypot(x[0] - cat[0], x[2] - cat[2]), Math.hypot(y[0] - cat[0], y[2] - cat[2])) < 1.8))
  ) {
    // Alternate visits to the shelf. One person
    // leaves with their item while the other approaches the free end.
    return [
      { alex: a[0], mia: { stop: ['livingRoom', 'rest'] }, maple },
      { alex: a[1], mia: b[0], maple: pause },
      { alex: a[2], mia: b[1], maple: pause, miaFirst: true },
      { alex: clearAisle, mia: b[2], maple: pause },
    ];
  }
  const fetch = maple[1] === 'fetch';
  // A pickup, use and return can span three rooms. Give the person
  // without a prop their own route instead of two full trips of waiting.
  function alongside(own: Errand[], other: Errand[]): Errand[] {
    if (own.length !== 1 || other.length !== 3) return own;
    const [job] = own;
    const [room, action] = job.stop;
    if (action === 'wait' || action === 'put' || action === 'take' || action === 'book') return own;
    const stretch: Errand = { stop: [room, 'stretch', 1.4, 1.8] };
    const pauseAtSofa: Errand = { stop: [room === 'livingRoom' ? room : 'diningRoom', 'rest'] };
    if (action === 'work') {
      const byShelf = other[0].spot?.room === room;
      return [{ stop: byShelf ? [room, 'look', 1.4, 1.8] : [room, 'shelf'] }, job, stretch];
    }
    if (action === 'bath') return [stretch, job, { stop: ['bedroom', 'look', -1, 2.1] }];
    if (action === 'rest') return [{ stop: [room, 'look'] }, job, stretch];
    if (action === 'stretch') return [job, pauseAtSofa, { stop: [room, 'look', 1.8, 2.1] }];
    return [job, stretch, pauseAtSofa];
  }
  const left = alongside(a, b),
    right = alongside(b, a);
  return [{ alex: chain(left), mia: chain(right), maple: fetch ? ['livingRoom', 'sniff', 1, 2.4] : maple }];
}

// A new game opens on the whole family in the living room. Only its own
// starter furniture on the first morning qualifies, never an older save.
function isWelcome(floor: Floor, clock: WorldClock | undefined, now: number) {
  if (!clock) return false;
  const { day, minute } = worldClockReading(clock, now);
  const has = (id: string, kind: Fixture['kind']) =>
    floor.fixtures.some((f) => f.id === id && f.kind === kind && f.room === 'livingRoom');
  return day === 1 && minute >= 540 && minute < 600 && has('starter-sofa', 'sofa') && has('starter-shelf', 'shelf');
}

// The starter furniture is fitted to the screen just after the first plan.
// Until somebody has moved, plan again instead of adjusting that scene.
export function restartWelcome(
  floor: Floor,
  clock: WorldClock | undefined,
  schedule: Schedule,
  state: Playback,
  now = Date.now()
) {
  return !state.actors.alex.clock && !schedule.requests?.length && isWelcome(floor, clock, now);
}

function welcome({ homes }: Schedule['layout'], inventory: Inventory, still: boolean): Beat | undefined {
  const room = 'livingRoom';
  // A still picture has no grips. Leave the ball and the book on the shelf.
  if (still) return { alex: { stop: [room, 'rest'] }, mia: { stop: [room, 'look'] }, maple: [room, 'sniff'] };
  const { Book, Ball } = homes;
  if (!Book || !Ball) return;
  inventory.locations.Book = 'alex';
  inventory.locations.Ball = 'mia';
  const throwBall: Errand = { stop: [room, 'throw'], item: 'Ball' };
  return {
    alex: chain([{ stop: [room, 'book'], item: 'Book', extra: 2 }, at('put', 'Book', Book)]),
    // Joining Alex on the sofa also leaves the shelf free for his book.
    mia: chain([throwBall, throwBall, throwBall, throwBall, at('put', 'Ball', Ball), { stop: [room, 'rest'], extra: 4 }]),
    maple: [room, 'fetch'],
  };
}

// They use different rooms first, then swap. Each can get into bed as
// soon as their own things are put away, even if the other is still busy.
function bedtime(stations: NightStations, agenda: Agenda, old?: Scene): Beat {
  const waking = agenda.chapter !== 'night';
  const settled = !old;
  const { closet, basin, beds } = stations;
  const tasks = (person: Person) => {
    const steps: Errand[] = [];
    const bed = beds[person];
    const small = person === 'mia';
    if (waking && bed && old?.trips[person].errand?.night?.kind === 'sleep') {
      steps.push({
        stop: [bed.fixture.room, 'rest'],
        night: { person, kind: 'wake', station: bed, duration: small ? 7.92 : 9.18 },
      });
    }
    const change: Errand | undefined = closet && {
      stop: [closet.fixture.room, 'stretch'],
      night: { person, kind: waking ? 'dress' : 'change', station: closet, duration: small ? 10.4 : 9.6 },
    };
    const brush: Errand | undefined = basin && {
      stop: [basin.fixture.room, 'stretch'],
      night: { person, kind: 'brush', station: basin, duration: small ? 19.9 : 18.6 },
    };
    if (!settled && (waking || !old?.overnight)) {
      const first = small !== waking;
      const ordered = first ? [change, brush] : [brush, change];
      if (!ordered[0] && ordered[1]) steps.push({ stop: ['bedroom', 'stretch', 1.2, 1.8] });
      for (const task of ordered) if (task) steps.push(task);
    }
    if (!waking)
      steps.push(
        bed
          ? {
              stop: [bed.fixture.room, 'rest'],
              night: { person, kind: 'sleep', station: bed, duration: 8 / (small ? 1.03 : 0.94), settled },
            }
          : { stop: agenda.tasks[person] }
      );
    return steps.length ? chain(steps) : wait;
  };
  return { alex: tasks('alex'), mia: tasks('mia'), maple: waking ? pause : agenda.tasks.maple };
}

// Only commit completed hand-offs. If the cat blocked a path the item stays
// with its last owner, and no subsequent action can borrow it remotely.
function finish(scene: Scene, state: Playback): Inventory {
  const prev = scene.inventory;
  let loose = prev.loose;
  const nightwear = { ...prev.nightwear };
  const locations = { ...prev.locations },
    food = { ...prev.food };
  for (const id of people) {
    const { activity, errand } = scene.trips[id];
    if (errand?.night && state.actors[id].done)
      nightwear[id] = pyjamas(!!nightwear[id], errand.night, state.actors[id].elapsed);
    if (!state.actors[id].done || !errand?.item || errand.task?.action === 'dine' || errand.task?.action === 'breakfast') continue;
    const { item, spot } = errand;
    if (item === 'Loose') {
      // A finished trip can outlive its errand while the other one tidies.
      if (errand.loose !== loose?.key) continue;
      if (activity === 'take') locations.Loose = id;
      else if (activity === 'put' || locations.Loose !== id) {
        delete locations.Loose;
        loose = undefined;
      }
      continue;
    }
    if (activity === 'take') locations[item] = id;
    if (activity === 'put' && spot) locations[item] = spot;
    if (item === 'PlateA' || item === 'PlateB') {
      if (activity === 'serve') food[item] = 'served';
      if (activity === 'eat') food[item] = errand.taste ? 'tasted' : 'empty';
    }
  }
  if (state.looseBall && state.ball) {
    const front = scene.trips.mia.facing + Math.PI;
    locations.Ball = { room: 'livingRoom', point: state.ball, front, goal: facingPoint(state.ball, front, 0.55) };
  }
  return { ...prev, locations, food, nightwear, loose };
}

const putBack = (loose: Loose): Errand => ({ ...at('put', 'Loose', loose.home), loose: loose.key });

function sameSpot(a: Spot | Person | undefined, b: Spot | undefined) {
  return (
    a &&
    typeof a !== 'string' &&
    b &&
    Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1], a.point[2] - b.point[2]) < 0.01
  );
}

// Keep the request on every leg, including the trip back to the cupboard.
// This lets a new command cancel the whole chain from any step.
function requestedJob(
  task: HouseholdTask,
  floor: Floor,
  layout: Schedule['layout'],
  inventory: Inventory
): Errand | undefined {
  const { room } = task;
  const step = (activity: Activity, x?: number, z?: number): Errand => ({ task, stop: [room, activity, x, z] });
  if (task.person === 'both') {
    return step(task.action === 'breakfast' ? 'eat' : task.action);
  }
  const { action } = task;
  if (action === 'dine') return step('eat');
  if (action === 'deskWork') return step('work');
  if (action === 'deskDraw') return step('sketch');
  // Stay long enough for the others to come and sit down too.
  if (action === 'watch' || action === 'fireside' || action === 'rest') return { ...step('rest'), extra: 26 };
  const object = floor.targets.find((o) => o.id === task.targetId && o.room === room);
  if (object && action === sightAction(object.model)) return { ...step('look'), extra: 3, gaze: true };
  if (action === 'play') return step('shelf');
  if (action === 'lie') return step('rest');
  if (action === 'sleep') {
    const station = inventory.stations?.beds[task.person];
    if (!station || (task.targetId && station.fixture.id !== task.targetId)) return;
    return { ...step('rest'), night: { person: task.person, kind: 'sleep', station, duration: 8, nap: 18 } };
  }
  if (action === 'cook') {
    const stove = layout.stove!;
    const source = (inventory.locations.Bowl ??= layout.spares.Bowl!);
    if (typeof source === 'string') return;
    const cook = { ...at('cook', 'Bowl', stove), task };
    if (sameSpot(source, stove)) return cook;
    return chain(
      [
        at('take', 'Bowl', source),
        at('put', 'Bowl', stove),
        cook,
        at('take', 'Bowl', stove),
        at('put', 'Bowl', source),
      ].map((job) => ({ ...job, task }))
    );
  }
  if (
    action === 'work' &&
    floor.targets.some((o) => o.id === task.targetId && o.room === room && o.model.startsWith('computer'))
  )
    return step('work');
  if (action === 'workout') {
    return chain([step('stretch'), step('jump'), step('jump'), step('jump'), step('stretch')]);
  }
  if (action === 'dust' || action === 'wipe') return step('shelf');
  if (action === 'brush') {
    const person = task.person;
    return {
      ...step('stretch'),
      night: { person, kind: 'brush', station: inventory.stations!.basin!, duration: person === 'mia' ? 19.9 : 18.6 },
    };
  }
  const activity = action === 'readingNook' ? 'book' : action === 'drink' ? 'coffee' : (action as Activity);
  const item = taskTools[task.action];
  if (!item) return step(activity);
  const home = layout.homes[item] ?? layout.spares[item]!;
  if (action === 'work') return { ...at(action, item, home), task };
  const source = (inventory.locations[item] ??= home);
  const use = action === 'sweep' && !task.targetId ? [step(action), step(action, -0.85, 1.65)] : [step(activity)];
  return chain([
    { ...at('take', item, typeof source === 'string' ? home : source), task },
    ...use.map((job) => ({ ...job, item })),
    { ...at('put', item, home), task },
  ]);
}

// Keep only the movement needed to leave the support. Use the visible
// phase so a second tap mid-rise cannot make someone sit back down.
function standUp(trip: Trip, actor: Playback['actors'][Person], id: Person): Trip | undefined {
  if (actor.done) return;
  const job = trip.errand?.night;
  const goal = actor.position;
  const base = { path: [goal], goal, support: trip.support, sit: trip.sit, facing: trip.facing };
  if (job?.kind === 'sleep' || job?.kind === 'wake') {
    if (!trip.sit || (job.kind === 'sleep' && !job.settled && !actor.elapsed)) return;
    const phase = Math.max(0, bedPhase(job, actor.elapsed));
    if (phase >= 7.99) return;
    const wake: Errand = {
      stop: [job.station.fixture.room, 'rest'],
      night: { kind: 'wake', person: id, station: job.station, quick: true, duration: (8 - phase) / 2 },
    };
    return { ...base, activity: 'rest', errand: wake };
  }
  if (!actor.elapsed || !trip.support || (!trip.sit && trip.activity !== 'bath')) return;
  const activity = trip.activity === 'bath' ? 'bath' : 'rest';
  const [first, last] = trip.activity === 'book' ? clips.book : clips[activity];
  const phase = (actor.sample * 60 - first) / (last - first);
  const rise = Math.min(phase, 1 - phase, 0.25);
  if (rise <= 0.001) return;
  if (trip.activity === 'rest' && phase > 0 && phase < 1.7 / 8 && !trip.rise && !trip.sit?.climb && !trip.sit?.mug) {
    const t = actor.elapsed;
    const riseMomentum = actor.pairedEntry ? (sofaSample(id, t + 0.005) - sofaSample(id, t - 0.005)) / 0.01 : 1;
    return { ...base, activity, rise, riseMomentum };
  }
  return { ...base, activity, rise };
}

// An interrupted project never makes a detour to its shelf. Return
// borrowed props to stock immediately, including temporary room tools.
function releaseItem(inventory: Inventory, layout: Schedule['layout'], item: Item) {
  const home = layout.homes[item];
  if (home) inventory.locations[item] = home;
  else delete inventory.locations[item];
  if (item === 'PlateA' || item === 'PlateB') inventory.food[item] = 'pot';
}

function reservesTool(task: HouseholdTask, trip: Trip, layout: Schedule['layout']) {
  const tool = reservedItem(task, layout);
  for (let job = trip.errand; job; job = job.nextJob) {
    if ((tool && job.item === tool) || (task.action === 'brush' && job.night?.kind === 'brush')) return true;
  }
  return false;
}

export type TaskResult = { task: HouseholdTask; success: boolean };

export function nextBeat(
  floor: Floor,
  cat: Vec3,
  clock?: WorldClock,
  schedule?: Schedule,
  old?: Scene,
  state?: Playback,
  now = Date.now(),
  still = false,
  tidy?: Tidy
) {
  let layout = schedule?.layout ?? furnishing(floor, cat);
  const inventory: Inventory =
    old && state
      ? finish(old, state)
      : {
          stations: nightStations(floor),
          locations: { ...layout.homes },
          food: { PlateA: 'pot', PlateB: 'pot' },
          rack: layout.rack,
        };
  let agenda = schedule?.agenda;
  let queue = schedule?.queue ?? [];
  const ball = inventory.locations.Ball;
  const collect: Beat | undefined =
    old && state?.looseBall && ball && typeof ball !== 'string'
      ? { alex: wait, mia: at('take', 'Ball', ball), maple: ['diningRoom', 'sniff', 2.45, 1.38] }
      : undefined;
  let requests = schedule?.requests;
  const results: TaskResult[] = [];
  // A spare tool exists only during a player's errand. Release before
  // dispatching the next request, which may need that very same tool.
  if (state && old)
    for (const id of people) {
      const { activity, errand } = old.trips[id];
      const item = errand?.item;
      // A scheduled diner finishing alone no longer has a cleanup beat.
      if (activity === 'eat' && !errand?.task && item && !queue.length && state.actors[id].done) {
        releaseItem(inventory, layout, item);
      }
      if (
        item &&
        !layout.homes[item] &&
        state.actors[id].done &&
        !errand.nextJob &&
        (activity === 'put' || (activity === 'cook' && errand.task)) &&
        typeof inventory.locations[item] !== 'string'
      )
        delete inventory.locations[item];
    }
  const active: Partial<Group<Trip>> = {};
  const continuing: Partial<Group<boolean>> = {};
  const interrupted = new Set<Person>();
  if (old && state && agenda && requests?.length) {
    const next: Beat = { alex: wait, mia: wait, maple: pause };
    const pending = requests;
    requests = [];
    // Multi-beat meals and alternating shelf visits share transfers.
    // Once interrupted, none of those future steps can run on their own.
    const meal = agenda.tasks.alex[1] === 'cook' && !people.some((id) => old.trips[id].errand?.task);
    const shared = sharedTask(old.trips.alex.errand, old.trips.mia.errand);
    const dining = old.trips.alex.activity === 'eat' && old.trips.mia.activity === 'eat';
    const joint =
      (!dining && (queue.length || meal)) ||
      !!shared ||
      (old.trips.alex.activity === 'talk' && old.trips.mia.activity === 'talk');
    if (meal) releaseItem(inventory, layout, 'Bowl');
    // Never drop a decoration in mid-air. The new order can wait until
    // it is back on its shelf. One still on the floor is left for later.
    const holding = new Set<Person>();
    for (const id of people) {
      const trip = old.trips[id],
        actor = state.actors[id];
      const job = trip.errand?.night;
      const { loose } = inventory;
      const lifting = trip.activity === 'take' && !!actor.elapsed && !actor.done && !!loose && trip.errand?.loose === loose.key;
      if (loose && (lifting || inventory.locations.Loose === id)) {
        holding.add(id);
        if (!actor.done) {
          active[id] = trip;
          continuing[id] = true;
        } else next[id] = putBack(loose);
        continue;
      }
      const selected = pending.some((task) => task.person === id || task.person === 'both');
      // Keep the remaining diner's plate and partially eaten portion.
      if (meal && (!dining || selected || actor.done))
        releaseItem(inventory, layout, id === 'alex' ? 'PlateA' : 'PlateB');
      const releasing = !actor.done && (trip.rise || (job?.kind === 'wake' && job.quick));
      if (releasing || (!joint && !selected && !pending.some((task) => reservesTool(task, trip, layout)))) {
        if (!actor.done) {
          active[id] = trip;
          continuing[id] = true;
        } else if (trip.errand?.nextJob) next[id] = trip.errand.nextJob;
        continue;
      }
      interrupted.add(id);
      if (loose && trip.errand?.loose === loose.key) {
        delete inventory.locations.Loose;
        delete inventory.loose;
      }
      if (job)
        inventory.nightwear = {
          ...inventory.nightwear,
          [id]: pyjamas(!!inventory.nightwear?.[id], job, actor.elapsed),
        };
      for (const item of Object.keys(inventory.locations) as Item[]) {
        if (
          inventory.locations[item] === id ||
          (item === 'Bowl' && trip.errand?.task?.action === 'cook') ||
          (trip.activity === 'eat' && !trip.errand?.task && item === trip.errand?.item) ||
          (item === 'Ball' && id === 'mia' && state.looseBall)
        )
          releaseItem(inventory, layout, item);
      }
      const leave = standUp(trip, actor, id);
      if (leave) active[id] = leave;
    }
    if (continuing.mia && old.trips.maple.activity === 'fetch') {
      active.maple = old.trips.maple;
      continuing.maple = true;
    }
    for (const task of pending) {
      const sofa = floor.fixtures.find((f) => f.room === task.room && f.id === seatId(task));
      const busy = (id: Person) => {
        const trip = active[id];
        if (!trip || task.person === id || task.person === 'both')
          return !!trip || (holding.has(id) && (task.person === id || task.person === 'both'));
        // Wait for the other one to get off the same sofa.
        const leaving = trip.rise || trip.errand?.night?.kind === 'wake';
        return !!leaving && !!sofa && !!trip.sit?.sofa.every((v, i) => v === sofa.position[i]);
      };
      if (people.some(busy)) {
        requests.push(task);
        continue;
      }
      let job = taskAvailable(task, floor, layout, inventory.stations) && requestedJob(task, floor, layout, inventory);
      // Changing rooms with the same broom (or camera, can, etc.)
      // should turn the resident around, not send them to the shelf.
      if (
        job &&
        job.item &&
        job.stop[1] === 'take' &&
        job.nextJob &&
        task.person !== 'both' &&
        old.inventory.locations[job.item] === task.person
      ) {
        inventory.locations[job.item] = task.person;
        job = job.nextJob;
      }
      if (!job) results.push({ task, success: false });
      else {
        if (task.person !== 'mia') next.alex = job;
        if (task.person !== 'alex') next.mia = job;
      }
    }
    queue = [next];
  } else if (
    old &&
    state &&
    agenda &&
    (tidy || state.free || people.some((id) => state.actors[id].done && old.trips[id].errand?.nextJob))
  ) {
    const next: Beat = { alex: wait, mia: wait, maple: pause };
    for (const id of people) {
      let job = state.actors[id].done && old.trips[id].errand?.nextJob;
      const previous = old.trips[id];
      if (job && previous.errand?.task && previous.activity !== previous.errand.stop[1]) {
        // On a blocked approach skip the rest of the exercise or project.
        // If a tool was picked up, still put it away without claiming success.
        const held = previous.errand.item;
        const home = held && (layout.homes[held] ?? layout.spares[held]);
        job = held && home && inventory.locations[held] === id ? at('put', held, home) : wait;
      }
      // The cat was in the way of the pickup. Carry on without it.
      if (job && job.loose && inventory.locations.Loose !== id) job = job.nextJob ?? wait;
      if (tidy?.person === id) {
        const { errand } = previous;
        const { done, elapsed } = state.actors[id];
        let rest = done || elapsed ? errand?.nextJob : errand;
        while (rest?.loose) rest = rest.nextJob;
        if (rest?.personal) rest = undefined;
        const { loose, take } = tidy;
        const steps = loose ? [putBack(loose)] : [];
        if (loose && take) {
          steps.unshift({ ...at('take', 'Loose', take), loose: loose.key });
          inventory.locations.Loose = take;
        }
        if (loose) inventory.loose = loose;
        else {
          delete inventory.locations.Loose;
          delete inventory.loose;
        }
        if (rest) steps.push(rest);
        next[id] = steps.length ? chain(steps) : wait;
      } else if (tidy?.aside) {
        const room = roomAt(tidy.aside)!.id;
        const centre = apartmentOffset(room);
        const { errand } = previous;
        let rest = job || (state.actors[id].done || state.actors[id].elapsed ? undefined : errand);
        if (rest && rest.personal) rest = undefined;
        next[id] = {
          stop: [room, 'look', tidy.aside[0] - centre[0], tidy.aside[2] - centre[2]],
          personal: true,
          nextJob: rest || undefined,
        };
      } else if (state.free?.id === id) next[id] = nearbyJob(floor, old, state, inventory, state.free);
      else if (job) next[id] = job;
      else {
        active[id] = old.trips[id];
        continuing[id] = true;
      }
    }
    // If Mia has already cleared the doorway when cooking starts,
    // check the other end of the island while Alex uses the stove.
    if (
      next.alex.stop[1] === 'cook' &&
      !next.alex.task &&
      continuing.mia &&
      state.actors.mia.done &&
      active.mia?.activity === 'look'
    ) {
      delete active.mia;
      delete continuing.mia;
      next.mia = islandEnd;
    }
    const reader = [next.alex, next.mia].find((job) => job.item === 'Book' && !job.task);
    if (collect) {
      // Collect a dropped ball before the planned trip back to the shelf.
      next.mia = { ...collect.mia, nextJob: next.mia };
      next.maple = collect.maple;
    } else if (reader)
      next.maple = reader.stop[1] === 'book' ? ['livingRoom', 'nap', 0.4, 2.5] : ['livingRoom', 'greet'];
    else if (next.mia.stop[1] === 'throw') next.maple = agenda.tasks.maple;
    else if (next.mia.item === 'Ball' && next.mia.stop[1] === 'put') next.maple = pause;
    else {
      active.maple = old.trips.maple;
      continuing.maple = true;
    }
    queue = [next, ...queue];
  } else if (collect) queue = [collect, ...queue];
  const opening = !agenda && isWelcome(floor, clock, now) ? welcome(layout, inventory, still) : undefined;
  if (opening) {
    agenda = welcomeAgenda();
    queue = [opening];
  }
  if (!agenda || !queue.length) {
    agenda = nextAgenda(clock, agenda, now);
    if (schedule && agenda.tasks.alex[1] === 'cook') layout = furnishing(floor, cat);
    if (agenda.chapter === 'night' && inventory.stations) {
      if (!old && inventory.stations.closet) inventory.nightwear = { alex: true, mia: true };
      queue = [bedtime(inventory.stations, agenda, old)];
      if (old?.overnight)
        for (const id of people) {
          const job = old.trips[id].errand?.night;
          if (job?.kind === 'sleep' && !job.nap) {
            active[id] = old.trips[id];
            continuing[id] = true;
          }
        }
    } else queue = routine(floor, agenda, inventory, layout, cat);
    if (agenda.tasks.alex[1] === 'take' || agenda.tasks.mia[1] === 'take') {
      // Borrow, read and return span three agenda entries. Reserve each
      // project once, then let its owner decide when to turn the page.
      const middle = nextAgenda(clock, agenda, now);
      agenda = nextAgenda(clock, middle, now);
      const read = routine(floor, middle, inventory, layout, cat)[0];
      const put = routine(floor, agenda, inventory, layout, cat)[0];
      for (const id of people) queue[0][id] = chain([queue[0][id], read[id], put[id]]);
    }
    if ((old?.night || old?.overnight) && agenda.chapter !== 'night' && inventory.stations)
      queue.unshift(bedtime(inventory.stations, agenda, old));
  }
  const [beat, ...remaining] = queue;
  const tasks = { ...agenda.tasks, maple: beat.maple };
  const jobs: Partial<Group<Errand>> = {};
  for (const id of people) {
    let job = beat[id];
    const other = id === 'alex' ? 'mia' : 'alex';
    const shared = job.night;
    // Leave the approach clear until the first person has put the
    // brush back. Move to the side of the vanity, giving them an exit.
    if (
      shared &&
      (shared.kind === 'brush' || shared.kind === 'change' || shared.kind === 'dress') &&
      shared.kind === active[other]?.errand?.night?.kind &&
      !state?.actors[other].done
    ) {
      const { fixture, goal } = shared.station;
      const side = facingPoint(goal, fixture.front, 0.94, 0.76);
      const centre = apartmentOffset(fixture.room);
      job = {
        stop: [
          fixture.room,
          old?.trips[id].activity === 'stretch' && !old.trips[id].errand?.night ? 'look' : 'stretch',
          side[0] - centre[0],
          side[2] - centre[2],
        ],
        nextJob: job,
      };
    }
    const { item, spot, stop } = job;
    const action = stop[1];
    const held = (Object.keys(inventory.locations) as Item[]).find((k) => inventory.locations[k] === id);
    const source = item && inventory.locations[item];
    const valid =
      !item ||
      (action === 'take' || action === 'work' || action === 'cook' || action === 'tidy' || action === 'eat'
        ? sameSpot(source, spot) &&
          (action !== 'eat' || inventory.food[item as Plate] === 'served' || inventory.food[item as Plate] === 'tasted')
        : source === id && (action !== 'serve' || sameSpot(inventory.locations.Bowl, spot)));
    const home = held && (layout.homes[held] ?? layout.spares[held]);
    if (held === 'Loose' && item !== 'Loose' && inventory.loose) {
      job = { ...putBack(inventory.loose), nextJob: job === wait ? undefined : job };
    } else if (
      job.task &&
      (job.unavailable ||
        (job.task.targetId &&
          !['take', 'put'].includes(action) &&
          !taskAvailable(job.task, floor, layout, inventory.stations)))
    ) {
      results.push({ task: job.task, success: false });
      job = held && home ? at('put', held, home) : wait;
    } else if (held && held !== item && action !== 'wait' && home) {
      const put = at('put', held, home);
      job = job.night ? { ...put, nextJob: job } : put;
    } else if (!valid) {
      if (job.task) results.push({ task: job.task, success: false });
      job = wait;
    }
    // The pair use the plate meshes while the normal meal is paused.
    // The cupboard, cooking pot and any interrupted portions stay intact.
    if (job.task?.action === 'dine' || job.task?.action === 'breakfast')
      job = { ...job, item: id === 'alex' ? 'PlateA' : 'PlateB' };
    // Reserve the shared pencil without borrowing the portable drawing board.
    if (job.task?.action === 'deskDraw') job = { ...job, item: 'Sketchpad' };
    jobs[id] = held && !job.item ? { ...job, item: held } : job;
    tasks[id] = job.stop;
  }
  if (tasks.mia[1] !== 'throw' && tasks.maple[1] === 'fetch') tasks.maple = ['livingRoom', 'bow'];
  // Nobody is on their way any more. Leave the object for the next one.
  if (inventory.loose && !people.some((id) => {
    let job = active[id] ? active[id].errand : jobs[id];
    while (job && !job.loose) job = job.nextJob;
    return !!job;
  })) {
    delete inventory.locations.Loose;
    delete inventory.loose;
  }
  const p = state?.actors;
  const scene = planScene(
    floor,
    { ...agenda, tasks },
    cat,
    p ? { alex: p.alex.position, mia: p.mia.position, maple: p.maple.position } : {},
    inventory,
    jobs,
    beat.miaFirst,
    active,
    p,
    settledCat(state?.cat)
  );
  if (scene && Object.keys(active).length) scene.continuing = continuing;
  if (scene) {
    // A companion arriving during the last two seconds of a sit can
    // take the free seat, but cannot pull a standing person back down.
    if (scene.sofaChat && state && people.some((id) => {
      const actor = state.actors[id];
      return continuing[id] && actor.clip === 'rest' && actor.sample > clips.rest[0] / 60 + 6;
    })) {
      scene.sofaChat = false;
      scene.topic = undefined;
    }
    // Cleanup after an interrupted meal only needs one person. In a
    // normal meal both are responsible for the dishes until the end.
    const preparing = !!scene.trips.alex.errand?.night || !!scene.trips.mia.errand?.night;
    if (requests?.length) scene.pendingCommand = true;
    const sharedKitchen = agenda.tasks.alex[1] === 'cook' && !preparing && !scene.trips.mia.errand?.personal;
    if (agenda.chapter === 'night' && (requests?.length || people.some((id) => scene.trips[id].errand?.task))) {
      scene.overnight = true;
      scene.night = false;
    }
    if (scene.night && people.some((id) => scene.trips[id].errand?.nextJob)) scene.night = false;
    scene.independent =
      !requests?.length &&
      agenda.chapter !== 'night' &&
      (preparing || !remaining.length) &&
      !sharedKitchen &&
      scene.trips.maple.activity !== 'fetch';
  }
  if (old && state) {
    for (const id of people) {
      const { errand } = old.trips[id];
      const task = errand?.task;
      if (!task || interrupted.has(id) || continuing[id]) continue;
      // A split pair no longer owes a joint completion notification.
      if (task.person === 'both' && (id === 'mia' || interrupted.size || !sharedTask(errand, old.trips.mia.errand)))
        continue;
      const performed = (who: Person) => {
        const trip = old.trips[who];
        const job = trip.errand;
        return (
          state.actors[who].done &&
          trip.activity === job?.stop[1] &&
          (task.action !== 'brush' || job.night?.kind === 'brush') &&
          ((task.action !== 'sleep' && task.action !== 'lie') || job.night?.kind === 'sleep') &&
          (job.spot || roomAt(state.actors[who].position)?.id === task.room)
        );
      };
      const success = !!performed(id) && (task.person !== 'both' || !!performed('mia'));
      if (!success || !errand.nextJob) results.push({ task, success });
    }
  }
  return { scene, schedule: { agenda, queue: remaining, layout, requests }, results };
}
