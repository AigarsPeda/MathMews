import {
  facingPoint,
  planScene,
  withinReach,
  type Floor,
  type Fixture,
  type Group,
  type Scene,
} from '@/utils/household';
import { nextAgenda, type Activity, type Agenda, type Person, type Stop } from '@/utils/household-day';
import type { Playback } from '@/utils/household-motion';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';
import type { WorldClock } from '@/utils/world-clock';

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
  | 'Sketchpad';
export type Spot = {
  room: Stop[0];
  point: Vec3;
  goal: Vec3;
  front: number;
  appliance?: 'open' | 'stove' | 'rack';
  base?: Vec3;
};
type Stock = Partial<Record<Item, Spot>>;
export type Inventory = {
  locations: Partial<Record<Item, Spot | Person>>;
  food: Record<Plate, 'pot' | 'served' | 'empty'>;
  rack?: Spot;
};
export type Errand = { stop: Stop; item?: Item; spot?: Spot };
type Beat = Record<Person, Errand> & { maple: Stop };
type Schedule = { agenda: Agenda; queue: Beat[]; layout: ReturnType<typeof furnishing> };
const people: Person[] = ['alex', 'mia'];

const tools: Partial<Record<Activity, Item>> = {
  phone: 'Phone',
  photo: 'Phone',
  sketch: 'Sketchpad',
  read: 'Paper',
  coffee: 'Mug',
  sweep: 'Broom',
  water: 'Can',
  throw: 'Ball',
  work: 'Laptop',
  take: 'Book',
  put: 'Book',
  book: 'Book',
};

// Offset from the actual furniture pivot, in apartment metres. Keep the standing
// target separate from the object, especially for drawers that slide out.
function place(f: Fixture, depth: number, side: number, y: number, gap = 0.52, appliance?: Spot['appliance']): Spot {
  const point = facingPoint(f.position, f.front, depth, side);
  point[1] = y;
  return { point, goal: facingPoint(point, f.front, gap), front: f.front, room: f.room, appliance, base: f.position };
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
    assign('Book', { room: 'livingRoom', point: position, front, goal: facingPoint(position, front, 0.55) });
  }
  for (const f of items) {
    const k = f.scale;
    if (/^office(Long)?Rack/.test(f.name)) {
      assign('Paper', place(f, 0.05, -0.27, FLOOR_Y + 1.375 * k + 0.009, 0.55));
      assign('Broom', place(f, 0, -0.8, FLOOR_Y, 0.58));
      assign('Sketchpad', place(f, 0.04, 0.22, FLOOR_Y + 1.375 * k + 0.035, 0.55));
    }
    if (f.kind === 'desk' && f.room === 'office') assign('Laptop', place(f, 0.29, -0.61 * k, f.height + 0.01, 0.44));
    if (/Nightstand/.test(f.name)) assign('Phone', place(f, 0.18, -0.13, f.height + 0.017, 0.55));
    if (/Wardrobe/.test(f.name)) assign('Broom', place(f, 0.12, -0.32, FLOOR_Y + 0.14, 0.71, 'open'));
    if (f.room === 'livingRoom' && /^shelf(Wood|Green)/.test(f.name))
      assign('Ball', place(f, 0, 0.12, FLOOR_Y + 0.175 * k + 0.079, 0.56));
  }
  const counters = kitchen.filter((f) => /Counter/.test(f.name));
  for (const f of kitchen.filter((o) => /Sink/.test(o.name))) {
    // Keep the pickup in front of the sink so two people can use the aisle.
    // On fitted kitchens the can sits just across the join on the adjacent
    // counter, leaving the dry strip beside the tap clear for the cat.
    const can = place(f, .11, .61 * f.scale, FLOOR_Y + 1.23 * f.scale + .141, .57);
    if (/^kitchenModernSink/.test(f.name)) {
      const right = facingPoint(f.position, f.front, 0, 1.84 * f.scale);
      const counter = counters.find(c => Math.hypot(c.position[0] - right[0], c.position[2] - right[2]) < .08
        && Math.cos(c.front - f.front) > .99);
      if (counter) can.point = place(counter, .11, -.64 * counter.scale, counter.height + .141).point;
    }
    assign('Can', can);
  }
  for (const f of counters) assign('Mug', place(f, 0.21, /^kitchenModern/.test(f.name) ? -.06 : -.19, f.height, 0.54));
  const fridge = kitchen.find((f) => f.kind === 'fridge');
  if (fridge) {
    const retro = fridge.name === 'kitchenFridge';
    const loft = fridge.name === 'kitchenLoftPantry';
    const graphite = fridge.name === 'kitchenGraphitePantry';
    const y = FLOOR_Y + (retro ? 1.08 : loft ? 0.31 : graphite ? 0.63 : 1.202) * fridge.scale + 0.065;
    assign('Bowl', place(fridge, 0.19 * fridge.scale, 0.35 * fridge.latch * fridge.scale, y, 0.79, 'open'));
  }
  // A fitted pantry has an accessible lower drawer or shelf for the plates.
  if (fridge && /Pantry/.test(fridge.name)) {
    const y = FLOOR_Y + (fridge.name === 'kitchenLoftPantry' ? 0.78 : 1.604) * fridge.scale;
    const a = place(fridge, 0.17, -0.158, y, 0.79, 'open'),
      b = place(fridge, 0.17, 0.158, y, 0.79, 'open');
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
      ? { fridge: homes.Bowl, plates: [homes.PlateA, homes.PlateB], stove, seats, slots }
      : undefined;
  return { homes, meal, rack };
}

export function offset(spot: Spot, forward: number, side: number) {
  'worklet';
  const p = facingPoint(spot.point, spot.front, forward, side);
  p[1] = spot.point[1];
  return p;
}

const at = (action: Activity, item: Item, spot: Spot): Errand => ({ stop: [spot.room, action], item, spot });
const wait: Errand = { stop: ['kitchen', 'wait'] };
const clearAisle: Errand = { stop: ['kitchen', 'look', 2.55, 0] };
const pause: Stop = ['diningRoom', 'wait'];
type Kitchen = NonNullable<ReturnType<typeof furnishing>['meal']>;
function prepare({ fridge, plates: [a, b], stove, seats: [left, right], slots: [first, second] }: Kitchen): Beat[] {
  const sequence: Beat[] = [];
  const step = (alex: Errand, mia = wait, maple: Stop = pause) => sequence.push({ alex, mia, maple });
  // The farther diner enters first. This leaves an exit even in a galley kitchen.
  step(at('take', 'Bowl', fridge), clearAisle, ['diningRoom', 'sniff', 2.45, 1.38]);
  step(at('put', 'Bowl', stove));
  step(at('cook', 'Bowl', stove), { stop: ['kitchen', 'stretch', 2.55, 0] });
  step(at('take', 'PlateA', a));
  step(at('serve', 'PlateA', stove));
  step(at('put', 'PlateA', left));
  step(wait, at('take', 'PlateB', b));
  step(wait, at('serve', 'PlateB', stove));
  step(wait, at('put', 'PlateB', right));
  step(at('eat', 'PlateA', left), at('eat', 'PlateB', right), ['diningRoom', 'bow', 2.45, 1.38]);
  step(at('take', 'PlateA', left), at('take', 'PlateB', right));
  step(wait, at('put', 'PlateB', second));
  step(wait, at('take', 'Bowl', stove));
  step(wait, at('put', 'Bowl', fridge));
  step(at('put', 'PlateA', first), clearAisle);
  step({ stop: ['kitchen', 'look', -0.9, 0.2] });
  step(at('take', 'PlateA', first));
  step(at('put', 'PlateA', a));
  step(at('take', 'PlateB', second));
  step(at('put', 'PlateB', b));
  return sequence;
}

// A blocked return trip must not strand the dishes for the rest of the
// session. Resume from their last committed positions before the next meal.
function finishMeal(kitchen: Kitchen, inventory: Inventory): Beat[] {
  const steps: Beat[] = [];
  const step = (alex: Errand) => steps.push({ alex, mia: wait, maple: pause });
  const bowl = inventory.locations.Bowl;
  if (bowl && typeof bowl !== 'string' && !sameSpot(bowl, kitchen.fridge)) {
    step(at('take', 'Bowl', bowl));
    step(at('put', 'Bowl', kitchen.fridge));
  }
  for (const [i, key] of (['PlateA', 'PlateB'] as const).entries()) {
    const source = inventory.locations[key],
      home = kitchen.plates[i];
    if (!source || typeof source === 'string') continue;
    const served = inventory.food[key] === 'served';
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
      if (unfinished.length) return [{ alex: wait, mia: clearAisle, maple }, ...unfinished];
      inventory.food = { PlateA: 'pot', PlateB: 'pot' };
      return prepare(meal);
    }
    return [{ alex: { stop: ['kitchen', 'look'] }, mia: { stop: ['diningRoom', 'stretch'] }, maple }];
  }
  const reserved = new Set<Item>();
  function jobs(stop: Stop): Errand[] {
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
    return [at('take', item, source), { stop, item }, at('put', item, home)];
  }
  const a = jobs(alex),
    b = jobs(mia);
  // If the cat occupies the other exit of a narrow aisle, two people
  // cannot pass each other while collecting adjacent items. Take turns.
  const x = a[0].spot?.goal,
    y = b[0].spot?.goal;
  if (
    a.length === 3 &&
    b.length === 3 &&
    x &&
    y &&
    Math.hypot(x[0] - y[0], x[2] - y[2]) < 0.9 &&
    Math.min(Math.hypot(x[0] - cat[0], x[2] - cat[2]), Math.hypot(y[0] - cat[0], y[2] - cat[2])) < 1.8
  ) {
    return [
      { alex: a[0], mia: wait, maple },
      { alex: a[1], mia: wait, maple: pause },
      { alex: a[2], mia: wait, maple: pause },
      { alex: clearAisle, mia: wait, maple: pause },
      ...b.map((job) => ({ alex: wait, mia: job, maple: pause })),
    ];
  }
  const fetch = maple[1] === 'fetch';
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({
    alex: a[i] ?? wait,
    mia: b[i] ?? wait,
    maple: fetch
      ? b[i]?.stop[1] === 'throw'
        ? maple
        : i === 0
          ? ['livingRoom', 'sniff', 1, 2.4]
          : pause
      : i === 0
        ? maple
        : pause,
  }));
}

// Only commit completed hand-offs. If the cat blocked a path the item stays
// with its last owner, and no subsequent action can borrow it remotely.
function finish(scene: Scene, state: Playback): Inventory {
  const prev = scene.inventory;
  const locations = { ...prev.locations },
    food = { ...prev.food };
  for (const id of people) {
    const { activity, errand } = scene.trips[id];
    if (!state.actors[id].done || !errand?.item) continue;
    const { item, spot } = errand;
    if (activity === 'take') locations[item] = id;
    if (activity === 'put' && spot) locations[item] = spot;
    if (item === 'PlateA' || item === 'PlateB') {
      if (activity === 'serve') food[item] = 'served';
      if (activity === 'eat') food[item] = 'empty';
    }
  }
  if (state.looseBall && state.ball) {
    const front = scene.trips.mia.facing + Math.PI;
    locations.Ball = { room: 'livingRoom', point: state.ball, front, goal: facingPoint(state.ball, front, 0.55) };
  }
  return { ...prev, locations, food };
}

function sameSpot(a: Spot | Person | undefined, b: Spot | undefined) {
  return (
    a &&
    typeof a !== 'string' &&
    b &&
    Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1], a.point[2] - b.point[2]) < 0.01
  );
}

export function nextBeat(
  floor: Floor,
  cat: Vec3,
  clock?: WorldClock,
  schedule?: Schedule,
  old?: Scene,
  state?: Playback,
  now = Date.now()
) {
  let layout = schedule?.layout ?? furnishing(floor, cat);
  const inventory: Inventory =
    old && state
      ? finish(old, state)
      : { locations: { ...layout.homes }, food: { PlateA: 'pot', PlateB: 'pot' }, rack: layout.rack };
  let agenda = schedule?.agenda;
  let queue = schedule?.queue ?? [];
  const ball = inventory.locations.Ball;
  if (old && state?.looseBall && ball && typeof ball !== 'string') {
    queue = [{ alex: wait, mia: at('take', 'Ball', ball), maple: ['diningRoom', 'sniff', 2.45, 1.38] }, ...queue];
  }
  if (!agenda || !queue.length) {
    agenda = nextAgenda(clock, agenda, now);
    if (schedule && agenda.tasks.alex[1] === 'cook') layout = furnishing(floor, cat);
    queue = routine(floor, agenda, inventory, layout, cat);
  }
  const [beat, ...remaining] = queue;
  const tasks = { ...agenda.tasks, maple: beat.maple };
  const jobs: Partial<Group<Errand>> = {};
  for (const id of people) {
    let job = beat[id];
    const { item, spot, stop } = job;
    const action = stop[1];
    const held = (Object.keys(inventory.locations) as Item[]).find((k) => inventory.locations[k] === id);
    const source = item && inventory.locations[item];
    const valid =
      !item ||
      (action === 'take' || action === 'work' || action === 'cook' || action === 'eat'
        ? sameSpot(source, spot) && (action !== 'eat' || inventory.food[item as Plate] === 'served')
        : source === id && (action !== 'serve' || sameSpot(inventory.locations.Bowl, spot)));
    if (held && held !== item && action !== 'wait' && layout.homes[held]) job = at('put', held, layout.homes[held]!);
    else if (!valid) job = wait;
    jobs[id] = job;
    tasks[id] = job.stop;
  }
  if (tasks.mia[1] !== 'throw' && tasks.maple[1] === 'fetch') tasks.maple = ['livingRoom', 'bow'];
  const p = state?.actors;
  const scene = planScene(
    floor,
    { ...agenda, tasks },
    cat,
    p ? { alex: p.alex.position, mia: p.mia.position, maple: p.maple.position } : {},
    inventory,
    jobs
  );
  return { scene, schedule: { agenda, queue: remaining, layout } };
}
