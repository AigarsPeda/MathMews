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
import gaits from '@/constants/household-gaits.json';
import { isPlantDecorationId } from '@/constants/plant-decorations';
import { isSeatingSofaDecorationId } from '@/constants/sofa-decorations';
import { APARTMENT_ORIGIN, apartmentOffset } from '@/utils/apartment-world';
import type { Activity, Agenda, Resident, Stop } from '@/utils/household-day';
import type { Errand, Inventory } from '@/utils/household-routine';
import { roundCatPath } from '@/utils/native-cat-locomotion';
import { fridgeDoorSweepDistance, fridgeHandle, type FridgePose } from '@/utils/native-fridge';
import { buildRugSurfaces, rugInset, type RugSurface } from '@/utils/native-ground-support';
import { nativeObstacleDistance } from '@/utils/native-room-collisions';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomObject, type Vec3 } from '@/utils/native-room-geometry';

export const residents: Resident[] = ['alex', 'mia', 'maple'];
const range = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[2] - a[2]);
const origin = PLAN_ROOMS.find((r) => r.id === APARTMENT_ORIGIN)!;
// Resolve the narrow passage between a coffee table and a cushion.
const cell = 0.09,
  cols = Math.ceil(PLAN_WIDTH / cell),
  rows = Math.ceil(PLAN_HEIGHT / cell);
const left = WEST - origin.x,
  top = NORTH - origin.z;
const index = (x: number, z: number) => Math.round((z - top) / cell) * cols + Math.round((x - left) / cell);
const gridPoint = (i: number): Vec3 => [left + (i % cols) * cell, FLOOR_Y, top + Math.floor(i / cols) * cell];

function mark(
  grid: Uint8Array,
  x: number,
  z: number,
  endX: number,
  endZ: number,
  gap: number,
  occupied = 1,
  inside?: (point: Vec3) => boolean
) {
  const x0 = Math.max(0, Math.ceil((Math.min(x, endX) - gap - left) / cell));
  const x1 = Math.min(cols, 1 + Math.floor((Math.max(x, endX) + gap - left) / cell));
  const z0 = Math.max(0, Math.ceil((Math.min(z, endZ) - gap - top) / cell));
  const z1 = Math.min(rows, 1 + Math.floor((Math.max(z, endZ) + gap - top) / cell));
  for (let j = z0; j < z1; j++) {
    if (!inside) grid.fill(occupied, j * cols + x0, j * cols + x1);
    else for (let k = j * cols + x0; k < j * cols + x1; k++) if (inside(gridPoint(k))) grid[k] = occupied;
  }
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
  | 'bed'
  | 'basin'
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
  fridgeOpen?: NativeRoomObject['fridgeOpen'];
  kind: Kind;
  room: HomeRoomId;
  center: Vec3;
  front: number;
  height: number;
  scale: number;
  cushion?: { left: number; right: number; edge: number };
};
type ShelfBook = { position: Vec3; front: number };

// Read the horizontal cushions in the sofa's own frame. The chaise on
// a sectional projects past the normal sitting edge and blocks that end.
function cushionBounds(o: NativeRoomObject) {
  if (!o.seat) return;
  const height = (o.seat[1] - o.position[1]) / o.scale;
  const boxes = NATIVE_MODEL_CATALOG[o.modelId]?.collisionBoxes
    ?.filter((b) => Math.abs(b.max[1] - height) < 0.01)
    .map(({ min, max }) =>
      o.modelId === 'sofaB'
        ? { left: -max[2], right: -min[2], edge: max[0] }
        : { left: min[0], right: max[0], edge: max[2] }
    );
  if (!boxes?.length) return;
  const edge = Math.min(...boxes.map((b) => b.edge));
  const row = boxes.filter((b) => b.edge < edge + 0.01);
  return {
    left: Math.min(...row.map((b) => b.left)) * o.scale,
    right: Math.max(...row.map((b) => b.right)) * o.scale,
    edge: edge * o.scale,
  };
}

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
  else if (o.bed && /^bedroom/.test(name)) kind = 'bed';
  else if (/^bathroom(WcFurniture|SpaVanity|DoubleVanity)$/.test(name)) kind = 'basin';
  else if (/Wardrobe|Nightstand|^bedroom(Dresser|LoftStand)/i.test(name)) kind = 'storage';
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
  const cushion = kind === 'sofa' ? cushionBounds(o) : undefined;
  if (cushion) {
    const mid = facingPoint(o.position, front, cushion.edge, (cushion.left + cushion.right) / 2);
    center[0] = mid[0];
    center[2] = mid[2];
  }
  const depth = Math.abs(Math.sin(front)) > 0.7 ? o.max[0] - center[0] : o.max[2] - center[2];
  const latch = (o.fridgeHingeSide ?? (name === 'kitchenFridge' ? 'right' : 'left')) === 'left' ? 1 : -1;
  return {
    name,
    position: o.position,
    depth,
    latch,
    fridgeOpen: o.fridgeOpen,
    kind,
    room: room.id,
    center,
    front,
    height: o.seat?.[1] ?? o.max[1],
    scale: o.scale,
    cushion,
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
    // Stand the volume in front of the built-in vase, clear of the box.
    // The cover extends 35 rig units below the spine pivot.
    if (!book && anchor?.room === 'livingRoom' && /^shelf(Wood|Green|Blue)$/.test(item.modelId)) {
      const position = facingPoint(item.position, item.heading, 0.208 * item.scale, 0.265 * item.scale);
      const board = item.position[1] + 1.375 * item.scale;
      if (Math.abs(board - (FLOOR_Y + 0.91)) < 0.17) {
        position[1] = board + 35 * gaits.unit;
        book = { position, front: item.heading };
      }
    }
    // The exported bath shell has a single rectangular bounds box.
    // Use the rounded rim from bathroom_additions.py to keep the passage
    // between the tub and the shower screen open.
    if (item.modelId === 'bathroomBathSpa') {
      const c = Math.cos(item.heading),
        s = Math.sin(item.heading);
      for (const grid of [adult, dog]) {
        const gap = grid === adult ? 0.235 : 0.22;
        mark(grid, item.min[0], item.min[2], item.max[0], item.max[2], gap, 1, ([x, , z]) => {
          const dx = x - item.position[0],
            dz = z - item.position[2];
          return (
            (Math.abs(dx * c - dz * s) / (1.23 * item.scale + gap)) ** 3 +
              (Math.abs(dx * s + dz * c) / (0.61 * item.scale + gap)) ** 3 <
            1
          );
        });
      }
      continue;
    }
    // Rasterise the actual parts for sofas and diagonal furniture. Their
    // enclosing rectangles can otherwise close an entire walkable aisle.
    const shaped =
      anchor?.kind === 'sofa' || item.modelId === 'bathroomShowerSpa' || Math.abs(Math.sin(2 * item.heading)) > 0.001;
    const parts = shaped && item.collisionBoxes?.length ? item.collisionBoxes : [item];
    const boxes = [...parts, ...(item.interactionBoxes ?? [])];
    for (const [i, { min, max }] of boxes.entries()) {
      if (min[1] > 2.05 || max[1] < 0.16) continue;
      // The laundry basket is round and its hanging cloth projects beyond
      // the wicker at knee height. The aisle behind it is a real exit.
      if (item.modelId === 'bathroomLaundryHamper' || item.modelId === 'livingSmallTable') {
        const [x, , z] = item.position;
        const radius = (item.modelId === 'bathroomLaundryHamper' ? 0.36 : 0.855) * item.scale;
        for (const grid of [dog, adult])
          markDisc(grid, x, z, radius + (item.modelId === 'livingSmallTable' ? 0.211 : 0.186));
        continue;
      }
      const block = (grid: Uint8Array, gap: number) => {
        const test =
          shaped && i < parts.length && NATIVE_MODEL_CATALOG[item.modelId]
            ? (p: Vec3) => nativeObstacleDistance(p, item, i) < gap
            : undefined;
        mark(grid, min[0], min[2], max[0], max[2], gap, 1, test);
      };
      if (min[1] < 0.74) block(dog, 0.22);
      block(adult, anchor?.kind === 'sofa' ? 0.245 : 0.235);
    }
  }
  return { adult, dog, fixtures, book, rugs: buildRugSurfaces({ objects }) };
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

function flood(grid: Uint8Array, start: number, stop?: (i: number) => boolean) {
  const queue = new Int32Array(grid.length),
    parent = new Int32Array(grid.length).fill(-1);
  let count = 1;
  queue[0] = parent[start] = start;
  const adjacent = [1, -1, cols, -cols];
  for (let read = 0; read < count; read++) {
    const i = queue[read];
    if (stop?.(i)) break;
    for (const delta of adjacent) {
      const next = i + delta;
      if (grid[next] || parent[next] !== -1) continue;
      parent[next] = i;
      queue[count++] = next;
    }
  }
  return parent;
}

function route(grid: Uint8Array, position: Vec3, goal: Vec3, roomCenter?: Vec3) {
  const start = index(position[0], position[2]);
  // Pick the closest reachable point, even when a new layout covers the goal.
  let distance = Infinity,
    best = start;
  const x = (goal[0] - left) / cell,
    z = (goal[2] - top) / cell;
  const parent = flood(grid, start, (i) => {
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
    return distance < 0.25;
  });
  return smoothRoute(grid, position, best, parent);
}

function smoothRoute(grid: Uint8Array, position: Vec3, best: number, parent: Int32Array) {
  const start = index(position[0], position[2]);
  const clear = (a: Vec3, b: Vec3) => {
    const dx = b[0] - a[0],
      dz = b[2] - a[2];
    const n = Math.ceil(Math.hypot(dx, dz) / (cell * 0.25));
    // Keep an extra fraction of a cell around a bend. A centre-line
    // test alone can steer a planted shoe into a table leg or jamb.
    const margin = cell * 0.3;
    for (let j = 1; j <= n; j++) {
      const x = a[0] + (j * dx) / n,
        z = a[2] + (j * dz) / n;
      if (
        grid[index(x - margin, z - margin)] ||
        grid[index(x + margin, z - margin)] ||
        grid[index(x - margin, z + margin)] ||
        grid[index(x + margin, z + margin)]
      )
        return false;
    }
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
  // A wide arc may cut into a table or door jamb. Try a tighter one
  // before leaving a corner for the walker to stop and step around.
  const rounded = [position];
  for (let i = 1; i < path.length - 1; i++) {
    const corner = [rounded[rounded.length - 1], path[i], path[i + 1]];
    for (const radius of [0.52, 0.24, 0.1]) {
      const arc = roundCatPath(corner, radius, clear);
      if (arc.length > 3 || radius === 0.1) {
        rounded.push(...arc.slice(1, -1));
        break;
      }
    }
  }
  if (path.length > 1) rounded.push(path[path.length - 1]);
  return rounded;
}

export type Trip = {
  activity: Activity;
  path: Vec3[];
  facing: number;
  support?: Vec3; // Seat or centre of the bath, reached only during the gesture.
  goal: Vec3;
  sit?: {
    travel: number;
    step: number;
    roll: number;
    sofa: Vec3;
    room: HomeRoomId;
    climb?: { inset: number; rise: number; brace?: Vec3; transfers?: BedTransfer[] };
  };
  errand?: Errand;
  carrying?: boolean;
  embrace?: boolean;
  wave?: boolean;
  secondDiner?: boolean;
  yieldTo?: Resident;
};
export type Group<T> = Record<Resident, T>;
export type Scene = {
  sofaChat?: boolean;
  topic?: string;
  trips: Group<Trip>;
  night: boolean;
  inventory: Inventory;
  continuing?: Partial<Group<boolean>>;
  independent?: boolean;
};
type Target = {
  activity: Activity;
  goal: Vec3;
  focus?: Vec3;
  support?: Vec3;
  facing?: number;
  sit?: Trip['sit'];
  path?: Vec3[];
};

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

function seatTarget(
  sofa: Fixture,
  grid: Uint8Array,
  neighbors: Vec3[],
  activity: Activity,
  id: Resident,
  rugs: RugSurface[],
  reachable?: Int32Array,
  share = false
): Target | undefined {
  const { cushion, height, front, center } = sofa;
  if (!cushion || id === 'maple') return;
  // Measure from the standing pelvis. A high transfer needs room on
  // both sides of the hips to push against the front of the cushion.
  const standing = (id === 'alex' ? 275 : 245) * gaits.unit;
  const floorDrop = standing + FLOOR_Y - height - gaits.seat.hip;
  const width = (cushion.right - cushion.left) / 2 - 0.23;
  const radius = Math.ceil((width + 0.65) / cell);
  const origin = index(center[0], center[2]);
  const c = Math.cos(front),
    s = Math.sin(front);
  let best: Target | undefined,
    score = Infinity;
  for (let row = -radius; row <= radius; row++)
    for (let col = -radius; col <= radius; col++) {
      const k = origin + row * cols + col;
      if (grid[k] !== 0 || reachable?.[k] === -1) continue;
      const goal = gridPoint(k);
      const dx = goal[0] - center[0],
        dz = goal[2] - center[2];
      const side = c * dx - s * dz,
        gap = s * dx + c * dz;
      if (Math.abs(side) > width || gap < 0.25 || gap > 0.56) continue;
      // Count rug height only when both final ankle positions have
      // full support. A rug under just the sofa doesn't extend leg reach.
      let drop = floorDrop;
      const heels = facingPoint(goal, front, 0.16 - gap);
      for (const rug of rugs) {
        if (rugInset(heels, rug) >= 0.22) drop = Math.max(drop, floorDrop + rug.height - FLOOR_Y);
      }
      const high = drop < -0.01;
      // The supporting arm must still be able to press down while the
      // knees are flexed. Reject a ledge above the loaded shoulder.
      if (high && (-drop > (id === 'mia' ? 0.26 : 0.35) || Math.abs(side) > width - 0.065)) continue;
      const inset = high ? (id === 'mia' ? 0.18 : 0.2) : Math.min(0.16, 0.09 + 0.35 * drop);
      // Bring the heels under the knees before rolling onto the toes.
      // Keep some knee flexion even on the highest reachable cushion.
      const reach = high ? inset + 0.15 : Math.min(gaits.seat[id] - gaits.seat.step, 0.19 + 1.15 * drop);
      const roll = high ? 0 : Math.max(0, 0.52 - 5 * drop);
      const travel = gap + inset;
      const step = travel - reach;
      if (step < 0 || step > 0.36) continue;
      // Keep the middle clear for a second person. Prefer the side
      // nearest the approach so the two paths need not cross.
      const offset = share ? Math.min(width, 0.45) * (id === 'alex' ? -1 : 1) : 0;
      const cost = Math.abs(side - offset) + 2 * Math.abs(step - (high ? 0.17 : gaits.seat.step));
      if (cost >= score) continue;
      const support = facingPoint(goal, front, -travel);
      support[1] = height;
      if (neighbors.some((p) => range(p, support) < 0.68)) continue;
      score = cost;
      const climb = high ? { inset, rise: -drop } : undefined;
      best = {
        activity,
        goal,
        support,
        facing: front,
        sit: { travel, step, roll, climb, sofa: sofa.position, room: sofa.room },
      };
    }
  return best;
}

function destination(
  floor: Floor,
  grid: Uint8Array,
  stop: Stop,
  neighbors: Vec3[],
  cat: Vec3,
  id: Resident,
  position?: Vec3,
  share?: boolean,
  beside?: Vec3
): Target {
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
      for (const [dx, dz] of [
        [0, 0],
        [-0.72, 0],
        [0.72, 0],
        [0, -0.72],
        [0, 0.72],
      ]) {
        const centre = index(goal[0] + dx, goal[2] + dz);
        const open = [-2 * cols, 0, 2 * cols].every((row) => [-2, 0, 2].every((col) => grid[centre + row + col] === 0));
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
      // A coffee table can leave a free but isolated pocket at the front.
      const reachable = position ? flood(grid, index(position[0], position[2])) : undefined;
      let selected: Target | undefined;
      const sofas = fixtures.filter((f) => f.kind === 'sofa');
      if (beside) sofas.sort((a, b) => range(a.position, beside) - range(b.position, beside));
      for (const sofa of sofas) {
        const seat = seatTarget(sofa, grid, neighbors, activity, id, floor.rugs, reachable, share);
        if (!seat) continue;
        if (beside && range(sofa.position, beside) < 0.01) {
          selected = seat;
          break;
        }
        if (!selected || !seat.sit?.climb) selected = seat;
        if (!seat.sit?.climb) break;
      }
      if (!selected) return { goal, activity: 'look' };
      // Reuse the search tree that established reachability.
      if (position && reachable)
        selected.path = smoothRoute(grid, position, index(selected.goal[0], selected.goal[2]), reachable);
      return selected;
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
export function standingPoint(floor: Floor, goal: Vec3, tolerance = 0.29) {
  const best = nearest(floor.adult, goal);
  if (best >= 0 && range(gridPoint(best), goal) < tolerance) return gridPoint(best);
}

export function withinReach(floor: Floor, goal: Vec3) {
  return !!standingPoint(floor, goal);
}

export type FridgeStep = { forward: number; side: number; lean: number; pull?: FridgePose };

// Wait outside the entire door arc, including the bowl carried in front.
// Only the short, straight step to the shelf happens with the door open.
export function fridgeApproach(floor: Floor, fridge: Fixture, point: Vec3) {
  const { position, scale, name: modelId, front: heading, latch } = fridge;
  const fridgeHingeSide = latch > 0 ? 'left' : 'right';
  const door = { modelId, position, scale, heading, fridgeHingeSide } as const;
  // A higher shelf shortens the horizontal reach. Keep the shoes out
  // of the plinth even on a tall cabinet.
  const high = Math.max(0, point[1] - FLOOR_Y - 1.16);
  const atShelf = facingPoint(point, heading, 0.77 - Math.min(0.055, high * 0.45));
  const centre = index(atShelf[0], atShelf[2]);
  // A projecting freezer pull can block the last shoe placement. Keep
  // both feet one cell farther back and shift the weight over the toes.
  const lean = floor.adult[centre] ? cell : 0;
  const heels = facingPoint(atShelf, heading, lean);
  const facing = heading + Math.PI;
  const maxStep = 0.76;
  const radius = Math.ceil(maxStep / cell);
  let best: { goal: Vec3; stepIn: FridgeStep } | undefined;
  const handle = fridgeHandle(door, 0);
  let score = Infinity;
  for (let z = -radius; z <= radius; z++) {
    for (let x = -radius; x <= radius; x++) {
      const i = centre + z * cols + x;
      if (floor.adult[i] !== 0) continue;
      const goal = gridPoint(i);
      const distance = range(goal, atShelf);
      const dx = atShelf[0] - goal[0],
        dz = atShelf[2] - goal[2];
      const forward = dx * Math.sin(facing) + dz * Math.cos(facing);
      const side = dx * Math.cos(facing) - dz * Math.sin(facing);
      const canPull = !fridge.fridgeOpen && range(goal, handle) < 0.81;
      const cost = distance + Math.abs(side) * 0.35 - (canPull ? 0.25 : 0);
      if (distance > maxStep || forward < 0.18 || cost >= score) continue;
      if (
        fridgeDoorSweepDistance(goal, door) < 0.3 ||
        fridgeDoorSweepDistance(facingPoint(goal, facing, 0.345), door) < 0.21
      )
        continue;
      const steps = Math.ceil(distance / (cell / 3));
      let clear = true;
      for (let n = 1; n <= steps; n++) {
        const x = goal[0] + ((heels[0] - goal[0]) * n) / steps;
        const z = goal[2] + ((heels[2] - goal[2]) * n) / steps;
        if (floor.adult[index(x, z)] !== 0) {
          clear = false;
          break;
        }
      }
      if (clear) {
        score = cost;
        best = { goal, stepIn: { forward, side, lean, pull: canPull ? door : undefined } };
      }
    }
  }
  return best;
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
      const steps = Math.round((delta === 1 || delta === cols ? 0.54 : 0.36) / cell);
      const a = gridPoint(mid + steps * delta),
        b = gridPoint(mid - steps * delta);
      if (!Array.from({ length: 2 * steps + 1 }, (_, i) => gridPoint(mid + (i - steps) * delta)).every(clear)) continue;
      const swap =
        positions.alex &&
        positions.mia &&
        range(positions.alex, a) + range(positions.mia, b) > range(positions.alex, b) + range(positions.mia, a);
      return swap ? { alex: b, mia: a } : { alex: a, mia: b };
    }
  }
}

type BedTransfer = {
  start: number;
  end: number;
  from: Vec3;
  to: Vec3;
  left: Vec3;
  right: Vec3;
};

// Pick a connected landing on the sleeper's own side. A clear cell
// behind a wardrobe may be too narrow for the swing or have no way out.
function bedExit(floor: Floor, fixture: Fixture, pillow: Vec3, foot: Vec3, side: number, neighbors: Vec3[]) {
  const facing = fixture.front + (side * Math.PI) / 2;
  const edge = 0.95 * fixture.scale;
  const depth =
    (pillow[0] - fixture.position[0]) * Math.sin(fixture.front) +
    (pillow[2] - fixture.position[2]) * Math.cos(fixture.front);
  // Only one forward push precedes the turn. Use the foot exit if
  // getting past the bedside furniture would require a longer slide.
  const accessible = flood(floor.adult, index(foot[0], foot[2]));
  for (const advance of [0.08, 0.17, 0.26]) {
    const goal = standingPoint(
      floor,
      facingPoint(fixture.position, fixture.front, depth + advance, side * (edge + 0.43)),
      0.085
    );
    if (!goal || neighbors.some((p) => range(p, goal) < 0.68)) continue;
    if (accessible[index(goal[0], goal[2])] < 0) continue;
    return { goal, facing, edge };
  }
}

// Each push has a pair of fixed palm contacts. Keep the pelvis
// stationary while the hands reposition between consecutive pushes.
function bedTransfers(start: Vec3, end: Vec3, front: number, facing: number, id: Resident) {
  const moves: BedTransfer[] = [];
  const width = id === 'mia' ? 0.222 : 0.249;
  const add = (to: Vec3, angle: number, a: number, b: number) => {
    const from = moves.at(-1)?.to ?? start;
    const center = from.map((v, i) => (v + to[i]) / 2) as Vec3;
    const palm = (side: number): Vec3 => {
      const p = facingPoint(center, angle, 0.036, side * width);
      p[1] = center[1] + 0.045;
      return p;
    };
    moves.push({ from, to, left: palm(-1), right: palm(1), start: a, end: b });
  };
  if (facing === front) {
    // Keep to this half of the bed when its side exit is blocked. Move
    // in short supported pushes, lifting the heels before advancing.
    const n = Math.max(3, Math.ceil(range(start, end) / 0.28));
    const period = 2.76 / n;
    for (let i = 0; i < n; i++)
      add(
        start.map((v, k) => v + ((end[k] - v) * (i + 1)) / n) as Vec3,
        front,
        2.7 + i * period,
        2.7 + (i + 0.59) * period
      );
  } else {
    const along = (end[0] - start[0]) * Math.sin(front) + (end[2] - start[2]) * Math.cos(front);
    const pivot = facingPoint(start, front, along);
    pivot[1] = start[1];
    add(pivot, front, 2.71, 3.2);
    add(pivot.map((v, i) => (v + end[i]) / 2) as Vec3, front + 0.85 * (facing - front), 3.88, 4.35);
    add(end, facing, 4.77, 5.25);
  }
  return moves;
}

export function planScene(
  floor: Floor,
  agenda: Agenda,
  cat: Vec3,
  positions: Partial<Group<Vec3>>,
  inventory: Inventory,
  jobs: Partial<Group<Errand>>,
  miaFirst = false,
  active?: Partial<Group<Trip>>
): Scene | undefined {
  const trips = { ...active } as Group<Trip>;
  const chatting = agenda.tasks.alex[1] === 'talk' && agenda.tasks.mia[1] === 'talk';
  const gathering = chatting ? meeting(floor, agenda.tasks.alex[0], cat, positions) : undefined;
  const lane = agenda.tasks.mia[1] === 'throw' ? fetchLane(floor, cat, positions.alex) : undefined;
  const sharing =
    !jobs.alex?.night &&
    !jobs.mia?.night &&
    agenda.tasks.alex[0] === agenda.tasks.mia[0] &&
    [agenda.tasks.alex[1], agenda.tasks.mia[1]].every((a) => a === 'book' || a === 'rest');
  const order: Resident[] = miaFirst ? ['mia', 'alex', 'maple'] : residents;
  for (const id of order) {
    if (active?.[id]) continue;
    const dog = id === 'maple';
    let position = positions[id];
    const neighbors = [cat];
    for (const other of residents) {
      if (other === id) continue;
      const p = positions[other];
      if (p && (!position || (!trips[other] && agenda.tasks[other][1] === 'wait'))) neighbors.push(p);
      if (trips[other] && !lane) {
        neighbors.push(trips[other].path.at(-1)!);
        if (trips[other].sit) neighbors.push(trips[other].support!);
      }
    }
    if (sharing && id === order[0] && position) {
      const waiting = positions[order[1]];
      if (waiting) neighbors.push(waiting);
    }
    const base = dog ? floor.dog : floor.adult;
    const grid = unoccupied(base, position, neighbors);
    if (position && base[index(position[0], position[2])]) {
      // A furniture edit may cover the previous standing position.
      const spawn = nearest(grid, position);
      if (spawn === -1) return;
      position = gridPoint(spawn);
    }
    if (position) grid[index(position[0], position[2])] = 0;
    const stop = agenda.tasks[id];
    const errand = jobs[id];
    const spot = errand?.spot;
    let target: Target;
    const ritual = errand?.night;
    if (ritual) {
      const { fixture, goal } = ritual.station;
      target = { goal, facing: fixture.front + Math.PI, activity: stop[1] };
      if (ritual.kind === 'sleep' || ritual.kind === 'wake') {
        const { pillow } = ritual.station;
        const exit =
          ritual.kind === 'wake' ? bedExit(floor, fixture, pillow, goal, id === 'alex' ? -1 : 1, neighbors) : undefined;
        const edge = exit?.edge ?? ritual.station.edge;
        const facing = exit?.facing ?? fixture.front;
        const landing = exit?.goal ?? goal;
        const along =
          (landing[0] - fixture.position[0]) * Math.sin(facing) + (landing[2] - fixture.position[2]) * Math.cos(facing);
        const rise = pillow[1] + gaits.seat.hip - FLOOR_Y - (id === 'mia' ? 245 : 275) * gaits.unit;
        target.facing = facing;
        target.goal = landing;
        // The previous navigation point is at the foot of the bed. The
        // actor is already lying down and only walks after standing up.
        if (ritual.kind === 'wake') target.path = [landing];
        target.support = pillow;
        const travel = along - edge + 0.19;
        const brace = facingPoint(landing, facing, -travel);
        brace[1] = fixture.position[1] + (exit ? 0.63 : 0.58) * fixture.scale;
        const transfers = ritual.kind === 'wake' ? bedTransfers(pillow, brace, fixture.front, facing, id) : undefined;
        target.sit = {
          room: fixture.room,
          sofa: fixture.position,
          travel,
          step: Math.min(0.23, along - edge - 0.1),
          roll: 0,
          climb: { rise: Math.max(0.05, rise), inset: 0.19, brace, transfers },
        };
      }
    } else if (stop[1] === 'talk' && id !== 'maple') {
      target = gathering
        ? { goal: gathering[id], focus: gathering[id === 'mia' ? 'alex' : 'mia'], activity: 'talk' }
        : { goal: position ?? apartmentOffset(stop[0]), activity: 'look' };
    } else if (spot)
      target = {
        goal: spot.goal,
        focus: spot.point,
        facing: spot.stepIn ? spot.front + Math.PI : undefined,
        activity: stop[1],
      };
    else if (stop[1] === 'wait') target = { goal: position ?? apartmentOffset(stop[0]), activity: 'wait' };
    else if (stop[1] === 'throw')
      target = lane?.[0] ?? { goal: apartmentOffset('livingRoom'), activity: 'look', focus: cat };
    else if (stop[1] === 'fetch') target = lane?.[1] ?? { goal: apartmentOffset('livingRoom'), activity: 'bow' };
    else
      target = destination(
        floor,
        grid,
        stop,
        neighbors,
        cat,
        id,
        position,
        sharing,
        sharing ? trips[order[0]]?.sit?.sofa : undefined
      );
    const { focus, goal, support } = target;
    let path: Vec3[];
    if (target.path) path = target.path;
    else if (!position) {
      const spawn = nearest(grid, goal);
      if (spawn === -1) return;
      path = route(grid, gridPoint(spawn), goal);
    } else {
      path = route(
        grid,
        position,
        goal,
        focus && !spot && stop[1] !== 'talk' && stop[1] !== 'greet' ? apartmentOffset(stop[0]) : undefined
      );
    }
    // A partner leaving the same room may still reserve the doorway
    // or sink. Keep that trip and let live traffic handle the crossing.
    if (ritual && position && range(path.at(-1)!, goal) > 0.02) {
      const clear = unoccupied(base, position, [cat]);
      clear[index(position[0], position[2])] = 0;
      path = route(clear, position, goal);
    }
    const end = path.at(-1)!;
    const precise =
      (support && target.activity !== 'bath') || target.activity === 'fetch' || target.activity === 'throw' || !!spot;
    const missed =
      (ritual && range(end, goal) > 0.11) ||
      ((target.activity === 'talk' ||
        target.activity === 'jump' ||
        target.activity === 'book' ||
        target.activity === 'rest') &&
        range(end, goal) > 0.02) ||
      (spot && !spot.stepIn && range(end, spot.point) > (spot.appliance === 'rack' ? 0.99 : 0.84)) ||
      range(end, goal) >
        (spot?.stepIn ? 0.01 : spot ? 0.32 : precise ? 0.29 : target.activity === 'bath' ? 1.38 : 1.12);
    // A personal errand is optional. Don't cross the apartment for a
    // blocked phone or leave a pickup queued after missing its shelf.
    if (
      position &&
      id !== 'maple' &&
      errand?.personal &&
      !Object.values(inventory.locations).includes(id) &&
      (missed || (spot && path.reduce((d, p, i) => (i ? d + range(path[i - 1], p) : d), 0) > 6))
    ) {
      trips[id] = {
        path: [position],
        goal: position,
        facing: target.facing ?? (id === 'alex' ? 0.47 : 1.04),
        activity: 'stretch',
        carrying: false,
        errand: { stop: [errand.stop[0], 'stretch'], personal: true },
      };
      continue;
    }
    const activity = missed ? (dog ? 'sniff' : 'stretch') : target.activity;
    const facing =
      target.facing ?? (focus ? Math.atan2(focus[0] - end[0], focus[2] - end[2]) : id === 'mia' ? 1.04 : 0.47);
    trips[id] = {
      path,
      facing,
      activity,
      goal,
      errand: missed && ritual ? { ...errand, night: undefined } : errand,
      carrying: id !== 'maple' && Object.values(inventory.locations).includes(id),
      support: missed ? undefined : support,
      sit: missed ? undefined : target.sit,
    };
  }
  // If one person is already in the only entrance, let them lead.
  // Reserve the deeper seat before anyone occupies the narrow approach.
  if (sharing) {
    const [first, second] = order;
    if (trips[first].sit && trips[second].sit) {
      if (trips[first].path.some((p) => range(p, trips[second].goal) < 0.81)) trips[second].yieldTo = first;
    } else if (!miaFirst) {
      const reverse = planScene(floor, agenda, cat, positions, inventory, jobs, true);
      if (reverse?.trips.alex.sit && reverse.trips.mia.sit) return reverse;
    }
  }
  if (trips.mia.activity === 'wave') {
    const p = trips.mia.path.at(-1)!;
    const dog = trips.maple.path.at(-1)!;
    trips.mia.facing = Math.atan2(dog[0] - p[0], dog[2] - p[2]);
    if (trips.maple.activity === 'bow') trips.maple.facing = trips.mia.facing + Math.PI;
  }
  if (trips.mia.activity === 'serve' && trips.alex.activity === 'put') trips.mia.yieldTo = 'alex';
  if (trips.alex.activity === 'eat' && trips.mia.activity === 'eat') {
    const second = (agenda.day + (agenda.chapter === 'lunch' ? 1 : 0)) % 2 ? 'mia' : 'alex';
    trips[second].secondDiner = true;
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
  const a = trips.alex,
    b = trips.mia;
  if (
    !a.errand?.night &&
    !b.errand?.night &&
    agenda.chapter !== 'night' &&
    a.activity === 'rest' &&
    b.activity === 'rest' &&
    a.sit &&
    b.sit &&
    range(a.sit.sofa, b.sit.sofa) < 0.01 &&
    range(a.support!, b.support!) < 1.65
  )
    return { trips, inventory, night: false, sofaChat: true, topic: agenda.day % 2 ? 'sofaA' : 'sofaB' };
  return { trips, inventory, night: agenda.chapter === 'night' };
}

// Re-resolve the fixture as well as the route if a pet claims the
// cushion during the approach. Preserve the errand and its held item.
export function anotherSeat(floor: Floor, id: Resident, trip: Trip, position: Vec3, neighbors: Vec3[]) {
  if (!trip.sit) return;
  const grid = unoccupied(floor.adult, position, neighbors);
  grid[index(position[0], position[2])] = 0;
  const target = destination(
    floor,
    grid,
    [trip.sit.room, trip.activity],
    neighbors,
    neighbors[0],
    id,
    position,
    true,
    trip.sit.sofa
  );
  if (!target.path || !target.sit || target.facing === undefined) return;
  return { ...trip, ...target, path: target.path, facing: target.facing };
}

export function detour(floor: Floor, id: Resident, trip: Trip, position: Vec3, neighbors: Vec3[]) {
  const grid = unoccupied(id === 'maple' ? floor.dog : floor.adult, position, neighbors);
  grid[index(position[0], position[2])] = 0;
  const goal = trip.path[trip.path.length - 1];
  const path = route(grid, position, goal);
  return range(path.at(-1)!, goal) < (trip.errand?.spot?.stepIn ? 0.01 : 0.15) ? path : undefined;
}
