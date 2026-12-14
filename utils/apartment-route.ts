import { NORTH, OUTLINE, PARTITIONS, PLAN_HEIGHT, PLAN_ROOMS, PLAN_WIDTH, RETURNS, WEST } from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { catPacedPath, catWalkTiming, roundCatPath } from '@/utils/native-cat-locomotion';
import { catJourneyGait } from '@/utils/native-cat-gaits';
import { clearOfFurniture, isFree } from '@/utils/native-room-collisions';
import { FLOOR_Y, type NativeRoomWorld, type NativeTravel, type Vec3 } from '@/utils/native-room-geometry';
import { catScreenPoint, prepareNativeStep } from '@/utils/native-room-world';
import { buildRoomActivity, type RoomActivityCommand, type RoomActivityOptions } from '@/utils/room-activities';
import { pathLength, searchFloor } from '@/utils/native-room-navigation';

type Worlds = Partial<Record<HomeRoomId, NativeRoomWorld>>;
const walls = [...PARTITIONS, ...RETURNS, ...OUTLINE.map((a, i) => [...a, ...OUTLINE[(i + 1) % OUTLINE.length]])]
  .map(([x, z, endX, endZ]) => [Math.min(x, endX), Math.min(z, endZ), Math.max(x, endX), Math.max(z, endZ)]);
const grid = (from: number, span: number) => Array.from({ length: Math.ceil(span / .18) }, (_, i) => from + i * .18);
const columns = grid(WEST, PLAN_WIDTH), rows = grid(NORTH, PLAN_HEIGHT);

// Physics uses local coordinates for play. A journey uses the real wall
// segments (including the kitchen return), the door gaps and live furniture.
export function apartmentClearance(worlds: Worlds, scale: number, padding = 0) {
  // Use the physical torso for tight gaps and leave extra room at door jambs.
  const radius = scale * .4 + padding, margin = scale * .55 + .09 + padding;
  const rooms = PLAN_ROOMS.flatMap(({ id, x, z }) => {
    const world = worlds[id];
    if (!world) return [];
    const extents = (axis: 0 | 2) => radius + .02 + Math.max(0,
      ...world.objects.flatMap(o => [o, ...o.interactionBoxes ?? []]).map(box => Math.max(-box.min[axis], box.max[axis])));
    return [{ x, z, halfWidth: extents(0), halfDepth: extents(2), world: { ...world, kitchenNavigation: true, radius } }];
  });
  const free = ([x, , z]: Vec3) => {
    let inside = false;
    for (const [left, top, right, bottom] of walls) {
      if (x >= left - margin && x <= right + margin && z >= top - margin && z <= bottom + margin) return false;
    }
    for (let i = 0; i < OUTLINE.length; i++) {
      const a = OUTLINE[i], b = OUTLINE[(i + 1) % OUTLINE.length];
      if ((a[1] > z) !== (b[1] > z) && a[0] > x) inside = !inside;
    }
    if (!inside) return false;
    for (const room of rooms) {
      const dx = x - room.x, dz = z - room.z;
      if (Math.abs(dx) <= room.halfWidth && Math.abs(dz) <= room.halfDepth && !clearOfFurniture([dx, FLOOR_Y, dz], room.world)) return false;
    }
    return true;
  };
  const clear = (a: Vec3, b: Vec3) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / .04));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (!free([a[0] + (b[0] - a[0]) * t, FLOOR_Y, a[2] + (b[2] - a[2]) * t])) return false;
    }
    return true;
  };
  // Sample the centre of any walkable gap narrower than the normal grid.
  // This includes the passage between the washer and the round laundry bin.
  const samples = (axis: 0 | 2, base: number[]) => {
    const extra = new Set<number>();
    for (const { world, x, z } of rooms) {
      const obstacles = world.objects.filter(o => o.solid);
      for (const a of obstacles) for (const b of obstacles) {
        const space = b.min[axis] - a.max[axis];
        if (space > 2 * radius && space < 2 * radius + .22)
          extra.add((axis === 0 ? x : z) + a.max[axis] + space / 2);
      }
    }
    return [...base, ...extra].sort((a, b) => a - b);
  };
  return { free, clear, samples };
}

// Include the approach to a requested item in the uninterrupted floor walk.
// Leave jumps, hops, play and final contact to the destination's own planner.
function approachPath(room: RoomActivityOptions, command: NonNullable<RoomActivityCommand['nextAction']>,
  world: NativeRoomWorld, entry: Vec3) {
  const local = { ...world, home: entry };
  const task = buildRoomActivity({ ...room, nativeWorld: local }, 0, command.kind, command.instanceId);
  const step = task?.steps[0];
  if (!task || !step?.animation?.startsWith('walk') || step.leavingRoom || step.toyBeat) return [];
  const { native } = prepareNativeStep(task, { ...step, enteringRoom: true, entryPoint: entry },
    catScreenPoint(entry, local), local, FLOOR_Y);
  if (native.blocked || native.jump || native.legs?.length || native.objectPath || native.brushSide !== undefined) return [];
  // The final stride belongs to the task, with its precise orientation.
  return catPacedPath(native.path, world.catScale).slice(1, -1);
}

export function apartmentRoute(worlds: Worlds, from: HomeRoomId, to: HomeRoomId, position: Vec3,
  nextAction?: RoomActivityCommand['nextAction'], room?: RoomActivityOptions): NativeTravel {
  const origin = PLAN_ROOMS.find(room => room.id === from)!;
  const target = PLAN_ROOMS.find(room => room.id === to)!;
  const start: Vec3 = [origin.x + position[0], FLOOR_Y, origin.z + position[2]];
  const blocked: NativeTravel = { path: [position], blocked: true, distance: 0, duration: .2, jump: false };
  const source = worlds[from], destination = worlds[to];
  if (!source || !destination) return blocked;
  const scale = source.catScale;
  const end: Vec3 = [target.x + destination.home[0], FLOOR_Y, target.z + destination.home[2]];
  const { free, clear, samples } = apartmentClearance(worlds, scale, .003);
  if (!free(start) || !free(end)) return blocked;
  const route = clear(start, end) ? [start, end] : searchFloor(start, end, samples(0, columns), samples(2, rows), scale, free, clear).path;
  if (route.length < 2) return blocked;
  const samplesOnRoute = catPacedPath(roundCatPath(route, .85 * scale, clear), scale);
  // Join the two floor paths before playback so the cat doesn't wait for
  // a room update mid-stride. Recheck local samples against apartment walls.
  let apartmentEntry: Vec3 | undefined;
  const path: Vec3[] = [];
  for (const [x, y, z] of samplesOnRoute) {
    path.push([x - origin.x, y, z - origin.z]);
    if (nextAction && path.length > 1) {
      const local: Vec3 = [x - target.x, y, z - target.z];
      if (isFree(local, destination)) {
        apartmentEntry = local;
        let previous: Vec3 = [x, y, z];
        for (const point of room ? approachPath(room, nextAction, destination, local) : []) {
          const next: Vec3 = [point[0] + target.x, point[1], point[2] + target.z];
          if (!isFree(point, destination) || !clear(previous, next)) break;
          path.push([next[0] - origin.x, next[1], next[2] - origin.z]);
          previous = next;
          apartmentEntry = point;
        }
        break;
      }
    }
  }
  const distance = pathLength(path);
  const through = !!apartmentEntry;
  return { path, distance, jump: false, apartment: to, apartmentEntry, through,
    ...catWalkTiming(path, scale, catJourneyGait('roomTravel', distance, scale), undefined, through) };
}
