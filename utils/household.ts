import {
  LANDING,
  NORTH,
  OUTLINE,
  PARTITIONS,
  PLAN_HEIGHT,
  PLAN_ROOMS,
  PLAN_WIDTH,
  RETURNS,
  WEST,
} from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { isPlantDecorationId } from '@/constants/plant-decorations';
import { isSeatingSofaDecorationId } from '@/constants/sofa-decorations';
import { APARTMENT_ORIGIN, apartmentOffset } from '@/utils/apartment-world';
import type { Activity, Agenda, Resident, Stop } from '@/utils/household-day';
import type { Errand, Inventory } from '@/utils/household-routine';
import { roundCatPath } from '@/utils/native-cat-locomotion';
import { FLOOR_Y, type NativeRoomObject, type Vec3 } from '@/utils/native-room-geometry';

export const residents: Resident[] = ['alex', 'mia', 'maple'];
const range = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[2] - a[2]);
const origin = PLAN_ROOMS.find((r) => r.id === APARTMENT_ORIGIN)!;
const cell = 0.18,
  cols = Math.ceil(PLAN_WIDTH / cell),
  rows = Math.ceil(PLAN_HEIGHT / cell);
const left = WEST - origin.x,
  top = NORTH - origin.z;
const index = (x: number, z: number) => Math.round((z - top) / cell) * cols + Math.round((x - left) / cell);
const gridPoint = (i: number): Vec3 => [left + (i % cols) * cell, FLOOR_Y, top + Math.floor(i / cols) * cell];

function mark(grid: Uint8Array, x: number, z: number, endX: number, endZ: number, gap: number, occupied = 1) {
  const x0 = Math.max(0, Math.ceil((Math.min(x, endX) - gap - left) / cell));
  const x1 = Math.min(cols, 1 + Math.floor((Math.max(x, endX) + gap - left) / cell));
  const z0 = Math.max(0, Math.ceil((Math.min(z, endZ) - gap - top) / cell));
  const z1 = Math.min(rows, 1 + Math.floor((Math.max(z, endZ) + gap - top) / cell));
  for (let j = z0; j < z1; j++) grid.fill(occupied, j * cols + x0, j * cols + x1);
}

function markDisc(grid: Uint8Array, x: number, z: number, radius: number) {
  const centre = index(x, z),
    n = Math.ceil(radius / cell);
  for (let j = -n; j <= n; j++)
    for (let i = -n; i <= n; i++) {
      const k = centre + j * cols + i;
      const point = gridPoint(k);
      if (Math.hypot(point[0] - x, point[2] - z) < radius) grid[k] = 1;
    }
}

// The cutaway is strictly visual. Even the walls currently lowered by the
// camera occupy the same space here. Only the real doorways are traversable.
function shell() {
  const floor = new Uint8Array(cols * rows).fill(1);
  const areas = [...PLAN_ROOMS.map((r) => [r.left, r.top, r.left + r.width, r.top + r.depth]), LANDING];
  for (const [x, z, endX, endZ] of areas)
    mark(floor, x - origin.x, z - origin.z, endX - origin.x, endZ - origin.z, 0, 0);
  const outside = OUTLINE.map((p, i) => [...p, ...OUTLINE[(i + 1) % OUTLINE.length]]);
  for (const [x, z, endX, endZ] of [...PARTITIONS, ...RETURNS, ...outside])
    mark(floor, x - origin.x, z - origin.z, endX - origin.x, endZ - origin.z, 0.36);
  return floor;
}
const walls = shell();

type Kind =
  | 'storage'
  | 'fridge'
  | 'cupboard'
  | 'shelf'
  | 'plant'
  | 'desk'
  | 'table'
  | 'stove'
  | 'counter'
  | 'sofa'
  | 'bath';
export type Fixture = {
  name: string;
  position: Vec3;
  depth: number;
  latch: number;
  kind: Kind;
  room: HomeRoomId;
  center: Vec3;
  front: number;
  height: number;
  scale: number;
};
type ShelfBook = { position: Vec3; front: number };

function fixture(o: NativeRoomObject): Fixture | undefined {
  const name = o.modelId;
  let kind: Kind;
  if (isSeatingSofaDecorationId(name)) kind = 'sofa';
  else if (isPlantDecorationId(name) && o.min[1] < 0.6) kind = 'plant';
  else if (o.bathroom?.kind === 'bath' || o.bathroom?.kind === 'shower') kind = 'bath';
  else if (/^desk|officeDrawingTable/i.test(name)) kind = 'desk';
  else if (/DiningTable|officeKitchenTable/i.test(name)) kind = 'table';
  else if (/^kitchen.*(Fridge|Pantry)/i.test(name)) kind = 'fridge';
  else if (/^kitchen.*FloorShelf/i.test(name)) kind = 'cupboard';
  else if (/Wardrobe|Nightstand/i.test(name)) kind = 'storage';
  else if (/Induction|Range|GraphiteIsland/i.test(name)) kind = 'stove';
  else if (/^kitchen.*(Counter|Island|Sink)/i.test(name)) kind = 'counter';
  else if (
    /shel[fv]|bookcase|officeRack|officeLongRack|bookCubby/i.test(name) &&
    !/^kitchen|^bathroom/i.test(name) &&
    o.min[1] < 1.65 &&
    o.max[1] > 1
  )
    kind = 'shelf';
  else return;
  const center: Vec3 = [(o.min[0] + o.max[0]) / 2, FLOOR_Y, (o.min[2] + o.max[2]) / 2];
  const x = center[0] + origin.x,
    z = center[2] + origin.z;
  const room = PLAN_ROOMS.find((r) => x >= r.left && x < r.left + r.width && z >= r.top && z < r.top + r.depth);
  if (!room) return;
  const front = o.heading + (name === 'sofaB' ? Math.PI / 2 : 0);
  // Only horizontal positions/bounds are projected into apartment space.
  if (kind === 'sofa') {
    const depth = (name === 'sofaPoppy' ? 0.32 : /Loft|Lilac/.test(name) ? 0.28 : 0.16) * o.scale;
    center[0] = o.position[0] + Math.sin(front) * depth;
    center[2] = o.position[2] + Math.cos(front) * depth;
  }
  const depth = Math.abs(Math.sin(front)) > 0.7 ? o.max[0] - center[0] : o.max[2] - center[2];
  const latch = (o.fridgeHingeSide ?? (name === 'kitchenFridge' ? 'right' : 'left')) === 'left' ? 1 : -1;
  return {
    name,
    position: o.position,
    depth,
    latch,
    kind,
    room: room.id,
    center,
    front,
    height: o.seat?.[1] ?? o.max[1],
    scale: o.scale,
  };
}

// Ignore the changing local instance IDs when the cat crosses a doorway.
export function householdFloor(objects: NativeRoomObject[]) {
  const adult = walls.slice(),
    dog = walls.slice();
  const fixtures: Fixture[] = [];
  let book: ShelfBook | undefined;
  for (const item of objects) {
    if (/rug|carpet/i.test(item.modelId)) continue;
    const anchor = fixture(item);
    if (anchor) fixtures.push(anchor);
    // The third board of these bookcases has room to the right of the
    // storage box. A separate volume can actually leave and return to it.
    if (!book && anchor?.room === 'livingRoom' && /^shelf(Wood|Green|Blue)$/.test(item.modelId)) {
      const position = facingPoint(item.position, item.heading, 0.118 * item.scale, 0.265 * item.scale);
      position[1] = item.position[1] + 1.375 * item.scale + 0.023;
      if (Math.abs(position[1] - (FLOOR_Y + 0.93)) < 0.17) book = { position, front: item.heading };
    }
    for (const { min, max } of [item, ...(item.interactionBoxes ?? [])]) {
      if (min[1] > 2.05 || max[1] < 0.16) continue;
      // The laundry basket is round and its hanging cloth projects beyond
      // the wicker at knee height. The aisle behind it is a real exit.
      if (item.modelId === 'bathroomLaundryHamper' || item.modelId === 'livingSmallTable') {
        const [x, , z] = item.position;
        const radius = (item.modelId === 'bathroomLaundryHamper' ? 0.36 : 0.855) * item.scale;
        for (const grid of [dog, adult]) markDisc(grid, x, z, radius + 0.186);
        continue;
      }
      if (min[1] < 0.74) mark(dog, min[0], min[2], max[0], max[2], 0.22);
      mark(adult, min[0], min[2], max[0], max[2], max[1] < 0.6 ? 0.18 : 0.235);
    }
  }
  return { adult, dog, fixtures, book };
}

export type Floor = ReturnType<typeof householdFloor>;
function nearest(grid: Uint8Array, target: Vec3) {
  let best = -1,
    score = Infinity;
  const x = (target[0] - left) / cell,
    z = (target[2] - top) / cell;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i]) continue;
    const d = ((i % cols) - x) ** 2 + (Math.floor(i / cols) - z) ** 2;
    if (d < score) {
      best = i;
      score = d;
    }
  }
  return best;
}

function route(grid: Uint8Array, position: Vec3, goal: Vec3, roomCenter?: Vec3) {
  const start = index(position[0], position[2]);
  const queue = new Int32Array(grid.length),
    parent = new Int32Array(grid.length).fill(-1);
  // Pick the closest reachable point, even when a new layout covers the goal.
  let distance = Infinity,
    best = start,
    count = 1;
  queue[0] = parent[start] = start;
  const x = (goal[0] - left) / cell,
    z = (goal[2] - top) / cell;
  const adjacent = [1, -1, cols, -cols];
  for (let read = 0; read < count; read++) {
    const i = queue[read];
    const col = i % cols,
      row = Math.floor(i / cols);
    // A partition may have shelves on either side. Approach from the
    // requested room, even if a point in the next room is slightly closer.
    const outside =
      roomCenter &&
      (Math.abs(left + col * cell - roomCenter[0]) > 2.5 || Math.abs(top + row * cell - roomCenter[2]) > 2.5);
    const d = (col - x) ** 2 + (row - z) ** 2 + (outside ? 500 : 0);
    if (d < distance) {
      best = i;
      distance = d;
    }
    if (distance < 0.25) break;
    for (const delta of adjacent) {
      const next = i + delta;
      if (grid[next] || parent[next] !== -1) continue;
      parent[next] = i;
      queue[count++] = next;
    }
  }
  const clear = (a: Vec3, b: Vec3) => {
    const dx = b[0] - a[0],
      dz = b[2] - a[2];
    const n = Math.ceil(Math.hypot(dx, dz) / (cell * 0.25));
    for (let j = 1; j <= n; j++) if (grid[index(a[0] + (j * dx) / n, a[2] + (j * dz) / n)]) return false;
    return true;
  };
  const reverse: Vec3[] = [];
  for (let i = best; i !== start; i = parent[i]) reverse.push(gridPoint(i));
  const path = [position];
  for (let end = reverse.length; end > 0; ) {
    let next = 0;
    while (next < end - 1 && !clear(path[path.length - 1], reverse[next])) next++;
    path.push(reverse[next]);
    end = next;
  }
  return roundCatPath(path, 0.42, clear);
}

export type Trip = {
  activity: Activity;
  path: Vec3[];
  facing: number;
  support?: Vec3; // Seat or centre of the bath, reached only during the gesture.
  goal: Vec3;
  errand?: Errand;
  carrying?: boolean;
  embrace?: boolean;
  wave?: boolean;
};
export type Group<T> = Record<Resident, T>;
export type Scene = { topic?: string; trips: Group<Trip>; night: boolean; inventory: Inventory };
type Target = { activity: Activity; goal: Vec3; focus?: Vec3; support?: Vec3; facing?: number };

export function facingPoint(p: Vec3, angle: number, along: number, side = 0): Vec3 {
  'worklet';
  return [
    p[0] + Math.sin(angle) * along + Math.cos(angle) * side,
    FLOOR_Y,
    p[2] + Math.cos(angle) * along - Math.sin(angle) * side,
  ];
}

function unoccupied(base: Uint8Array, position: Vec3 | undefined, neighbors: Vec3[]) {
  const grid = base.slice();
  for (const p of neighbors) {
    // When two paths meet, leave an exit away from the other walker.
    const gap = p === neighbors[0] ? 0.585 : 0.81;
    const i = index(p[0], p[2]);
    const radius = Math.ceil(gap / cell);
    for (let row = -radius; row <= radius; row++)
      for (let col = -radius; col <= radius; col++) {
        const j = i + row * cols + col;
        const point = gridPoint(j);
        if (range(point, p) >= gap) continue;
        if (
          position &&
          (position[0] - p[0]) * (point[0] - position[0]) + (position[2] - p[2]) * (point[2] - position[2]) > 0.01
        )
          continue;
        grid[j] = 1;
      }
  }
  return grid;
}

function seatTarget(sofa: Fixture, grid: Uint8Array, neighbors: Vec3[], activity: Activity): Target | undefined {
  // Choose a cushion with an open approach. A low table often covers the
  // centre, or the cat may already be asleep on one end.
  for (const side of [0, -0.4, 0.4, -0.57, 0.57]) {
    const support = facingPoint(sofa.center, sofa.front, 0.045, side * sofa.scale);
    support[1] = sofa.height;
    if (neighbors.some((p) => range(p, support) < 0.68)) continue;
    for (const offset of [0, -0.22, 0.22]) {
      const goal = facingPoint(support, sofa.front, 0.85, offset);
      if (grid[index(goal[0], goal[2])]) continue;
      return { activity, goal, support, facing: sofa.front };
    }
  }
}

function destination(floor: Floor, grid: Uint8Array, stop: Stop, neighbors: Vec3[], cat: Vec3): Target {
  const [room, activity, x = 0.8, z = 1.1] = stop;
  const offset = apartmentOffset(room);
  const goal: Vec3 = [offset[0] + x, FLOOR_Y, offset[2] + z];
  const fixtures = floor.fixtures
    .filter((o) => o.room === room)
    .sort((a, b) => range(a.center, goal) - range(b.center, goal));
  const find = (kind: Kind) => fixtures.find((o) => o.kind === kind);
  const fallback: Target = { goal, activity: 'stretch' };
  switch (activity) {
    case 'jump': {
      // Allow extra room for the backswing and bent knees. A new sofa or
      // another resident may have taken the original exercise spot.
      for (const [dx, dz] of [[0, 0], [-0.72, 0], [0.72, 0], [0, -0.72], [0, 0.72]]) {
        const centre = index(goal[0] + dx, goal[2] + dz);
        const open = [-cols, 0, cols].every((row) =>
          [-1, 0, 1].every((col) => grid[centre + row + col] === 0)
        );
        if (open) return { goal: gridPoint(centre), activity };
      }
      return { goal, activity: 'look' };
    }
    case 'shelf':
    case 'water': {
      const item = find(activity === 'water' ? 'plant' : 'shelf');
      if (!item) return { goal, activity: 'look' };
      return { goal: item.center, focus: item.center, activity };
    }
    case 'rest':
    case 'book': {
      for (const sofa of fixtures.filter((f) => f.kind === 'sofa')) {
        const seat = seatTarget(sofa, grid, neighbors, activity);
        if (seat) return seat;
      }
      return { goal, activity: 'look' };
    }
    case 'bath': {
      const bath = find('bath');
      if (!bath || neighbors.some((p) => range(bath.center, p) < 1.12)) return fallback;
      return { goal: bath.center, support: bath.center, activity, facing: Math.PI / 4 };
    }
    case 'greet':
      return { goal: cat, focus: cat, activity };
    case 'photo':
      return { goal, activity, focus: find('plant')?.center ?? cat };
    default:
      return { goal, activity };
  }
}

// Reserve a real, clear throw lane. The dog runs the same segment back,
// so a cupboard, a new sofa or a sleeping cat can rule out a direction.
function fetchLane(floor: Floor, cat: Vec3, previous?: Vec3): [Target, Target] | undefined {
  const centre = apartmentOffset('livingRoom');
  for (const [x, z] of [
    [2.48, 3.15],
    [-0.4, 3.15],
    [-0.8, 2.65],
    [1.9, 2.55],
    [2.5, -0.35],
    [-0.7, 1.7],
    [0.2, 3.35],
    [2.65, 1.5],
  ]) {
    const start = gridPoint(index(centre[0] + x, centre[2] + z));
    if (floor.adult[index(start[0], start[2])]) continue;
    for (let j = 0; j < 8; j++) {
      const facing = ((2 + j) * Math.PI) / 4;
      let clear = true;
      for (let k = 0; k <= 30; k++) {
        const p = facingPoint(start, facing, k * 0.1);
        if (floor.dog[index(p[0], p[2])] !== 0 || range(p, cat) < 0.83 || (previous && range(p, previous) < 0.8)) {
          clear = false;
          break;
        }
      }
      if (clear)
        return [
          { goal: start, facing, activity: 'throw' },
          { goal: facingPoint(start, facing, 0.9), facing, activity: 'fetch' },
        ];
    }
  }
}

// Reject a source on the other side of a wall or behind a second counter.
export function withinReach(floor: Floor, goal: Vec3) {
  const best = nearest(floor.adult, goal);
  return best >= 0 && range(gridPoint(best), goal) < 0.29;
}

// Reserve two facing positions and the space between them. The animation
// steps into this space only after both people have reached their marks.
function meeting(floor: Floor, room: HomeRoomId, cat: Vec3, positions: Partial<Group<Vec3>>) {
  const centre = apartmentOffset(room);
  const candidates =
    room === 'kitchen'
      ? [
          [2.48, 1.3],
          [1.98, 2.52],
          [2.5, -0.4],
          [0.4, 2.59],
        ]
      : [
          [1.6, 2.94],
          [0.1, 2.8],
          [2.2, 0.6],
          [0.6, 2.2],
        ];
  const clear = (p: Vec3) =>
    !floor.adult[index(p[0], p[2])] && range(p, cat) > 0.83 && (!positions.maple || range(p, positions.maple) > 0.83);
  for (const [x, z] of candidates) {
    const c = gridPoint(index(centre[0] + x, centre[2] + z));
    for (const delta of [cols - 1, cols, 1, cols + 1]) {
      const mid = index(c[0], c[2]);
      const steps = delta === 1 || delta === cols ? 3 : 2;
      const a = gridPoint(mid + steps * delta),
        b = gridPoint(mid - steps * delta);
      if (![c, a, b, gridPoint(mid + delta), gridPoint(mid - delta)].every(clear)) continue;
      const swap =
        positions.alex &&
        positions.mia &&
        range(positions.alex, a) + range(positions.mia, b) > range(positions.alex, b) + range(positions.mia, a);
      return swap ? { alex: b, mia: a } : { alex: a, mia: b };
    }
  }
}

export function planScene(
  floor: Floor,
  agenda: Agenda,
  cat: Vec3,
  positions: Partial<Group<Vec3>>,
  inventory: Inventory,
  jobs: Partial<Group<Errand>>
): Scene | undefined {
  const trips = {} as Group<Trip>;
  const chatting = agenda.tasks.alex[1] === 'talk' && agenda.tasks.mia[1] === 'talk';
  const gathering = chatting ? meeting(floor, agenda.tasks.alex[0], cat, positions) : undefined;
  const lane = agenda.tasks.mia[1] === 'throw' ? fetchLane(floor, cat, positions.alex) : undefined;
  for (const id of residents) {
    const dog = id === 'maple';
    const position = positions[id];
    const neighbors = [cat];
    for (const other of residents) {
      if (other === id) continue;
      const p = positions[other];
      if (p && !position) neighbors.push(p);
      if (trips[other] && !lane) neighbors.push(trips[other].path.at(-1)!);
    }
    const base = dog ? floor.dog : floor.adult;
    const grid = unoccupied(base, position, neighbors);
    const stop = agenda.tasks[id];
    const errand = jobs[id];
    const spot = errand?.spot;
    let target: Target;
    if (stop[1] === 'talk' && id !== 'maple') {
      target = gathering
        ? { goal: gathering[id], focus: gathering[id === 'mia' ? 'alex' : 'mia'], activity: 'talk' }
        : { goal: position ?? apartmentOffset(stop[0]), activity: 'look' };
    } else if (spot) target = { goal: spot.goal, focus: spot.point, activity: stop[1] };
    else if (stop[1] === 'wait') target = { goal: position ?? apartmentOffset(stop[0]), activity: 'wait' };
    else if (stop[1] === 'throw')
      target = lane?.[0] ?? { goal: apartmentOffset('livingRoom'), activity: 'look', focus: cat };
    else if (stop[1] === 'fetch') target = lane?.[1] ?? { goal: apartmentOffset('livingRoom'), activity: 'bow' };
    else target = destination(floor, grid, stop, neighbors, cat);
    const { focus, goal, support } = target;
    let path: Vec3[];
    if (!position || base[index(position[0], position[2])]) {
      const spawn = nearest(grid, position ?? goal);
      if (spawn === -1) return;
      path = route(grid, gridPoint(spawn), goal);
    } else {
      grid[index(position[0], position[2])] = 0;
      path = route(
        grid,
        position,
        goal,
        focus && !spot && stop[1] !== 'talk' && stop[1] !== 'greet' ? apartmentOffset(stop[0]) : undefined
      );
    }
    const end = path.at(-1)!;
    const precise =
      (support && target.activity !== 'bath') || target.activity === 'fetch' || target.activity === 'throw' || !!spot;
    const missed =
      ((target.activity === 'talk' || target.activity === 'jump') && range(end, goal) > 0.02) ||
      (spot && range(end, spot.point) > (spot.appliance === 'rack' ? 0.99 : 0.84)) ||
      range(end, goal) > (spot ? 0.32 : precise ? 0.29 : target.activity === 'bath' ? 1.38 : 1.12);
    const activity = missed ? (dog ? 'sniff' : 'stretch') : target.activity;
    const facing =
      target.facing ?? (focus ? Math.atan2(focus[0] - end[0], focus[2] - end[2]) : id === 'mia' ? 1.04 : 0.47);
    trips[id] = {
      path,
      facing,
      activity,
      goal,
      errand,
      carrying: id !== 'maple' && Object.values(inventory.locations).includes(id),
      support: missed ? undefined : support,
    };
  }
  if (lane && (trips.mia.activity !== 'throw' || trips.maple.activity !== 'fetch')) {
    trips.mia.activity = 'look';
    trips.maple.activity = 'bow';
  }
  if (trips.alex.activity === 'talk' && trips.mia.activity === 'talk') {
    const topic =
      agenda.chapter === 'morning'
        ? 'morning'
        : agenda.chapter === 'lunch'
          ? 'lunch'
          : agenda.chapter === 'dinner'
            ? 'dinner'
            : agenda.chapter === 'afternoon'
              ? 'play'
              : 'evening';
    trips.alex.embrace = trips.mia.embrace = topic === 'morning' || topic === 'evening' || topic === 'dinner';
    if (topic === 'morning' || topic === 'play') trips[agenda.day % 2 ? 'mia' : 'alex'].wave = true;
    return { trips, inventory, night: false, topic: topic + (agenda.day % 2 ? 'A' : 'B') };
  }
  for (const trip of [trips.alex, trips.mia]) if (trip.activity === 'talk') trip.activity = 'look';
  return { trips, inventory, night: agenda.chapter === 'night' };
}

export function detour(floor: Floor, id: Resident, trip: Trip, position: Vec3, neighbors: Vec3[]) {
  const grid = unoccupied(id === 'maple' ? floor.dog : floor.adult, position, neighbors);
  grid[index(position[0], position[2])] = 0;
  const goal = trip.path[trip.path.length - 1];
  const path = route(grid, position, goal);
  return range(path.at(-1)!, goal) < 0.15 ? path : undefined;
}
