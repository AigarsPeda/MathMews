import { APARTMENT_WALL_BOUNDS as walls, NORTH, OUTLINE, PLAN_HEIGHT, PLAN_ROOMS, PLAN_WIDTH, WEST } from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { planCatJump } from '@/utils/cat-takeoff';
import { catFlightClear } from '@/utils/native-cat-clearance';
import { catClimbArc, catPacedPath, catWalkTiming, roundCatPath } from '@/utils/native-cat-locomotion';
import { catJourneyGait } from '@/utils/native-cat-gaits';
import { clearLine, clearOfFurniture, isFree } from '@/utils/native-room-collisions';
import { FLOOR_Y, type NativeRoomWorld, type NativeTravel, type Vec3 } from '@/utils/native-room-geometry';
import { catScreenPoint, findFoodBowlApproach, prepareNativeStep, seatDismount } from '@/utils/native-room-world';
import { buildRoomActivity, type RoomActivityCommand, type RoomActivityOptions } from '@/utils/room-activities';
import { buildCatTraversalLinks } from '@/utils/native-cat-traversal';
import { paceCatLegs, pathLength, searchFloor, type CatRoute } from '@/utils/native-room-navigation';

// A trail can stop anywhere on a board, without a recorded chair approach.
// Try toward the room interior first, using the trail's reach and swept jump clearance.
export function trailDismount(start: Vec3, world: NativeRoomWorld, roomId?: HomeRoomId, bowlId?: string): NativeTravel {
  const { home, catScale } = world;
  const room = PLAN_ROOMS.find(area => area.id === roomId);
  const global = ([x, y, z]: Vec3): Vec3 => [x + room!.x, y, z + room!.z];
  const bowl = bowlId && world.objects.find(o => o.instanceId === bowlId);
  const heading = Math.atan2(home[0] - start[0], home[2] - start[2]);
  const minimum = catClimbArc(start[1] - FLOOR_Y, catScale);
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]) {
    const angle = heading + turn * Math.PI / 8;
    for (const reach of [2.4, 3.5, 4.7, 5.5, 6.25]) {
      const end: Vec3 = [start[0] + Math.sin(angle) * reach * catScale, FLOOR_Y, start[2] + Math.cos(angle) * reach * catScale];
      if (!isFree(end, world) || room && !apartmentFlightClear(global(start), global(end), catScale)) continue;
      for (const height of [minimum, .35, .55, .75]) {
        if (height < minimum) continue;
        const flight = planCatJump(start, end, height, catScale);
        if (!flight || !catFlightClear(start, end, flight.arcHeight, world, true)) continue;
        // A fallen object can cut an otherwise clear landing off from the bowl.
        // Another arc to this same point cannot open a path across the floor.
        if (bowl && !findFoodBowlApproach(end, bowl, world)) break;
        return { ...flight, jump: true, path: [start, end], distance: pathLength([start, end]), blocked: false };
      }
    }
  }
  const seat = seatDismount(start, world);
  if (seat && (!room || apartmentFlightClear(global(start), global(seat.end), catScale))
      && (!bowl || findFoodBowlApproach(seat.end, bowl, world))) {
    const path = [start, seat.end];
    return { ...seat.flight, jump: true, path, distance: pathLength(path), blocked: false };
  }
  return { path: [start], blocked: true, jump: false, distance: 0, duration: .2 };
}

type Worlds = Partial<Record<HomeRoomId, NativeRoomWorld>>;
const grid = (from: number, span: number) => Array.from({ length: Math.ceil(span / .18) }, (_, i) => from + i * .18);
const columns = grid(WEST, PLAN_WIDTH), rows = grid(NORTH, PLAN_HEIGHT);

// Physics uses local coordinates for play. A journey uses the real wall
// segments (including the kitchen return), the door gaps and live furniture.
export function apartmentClearance(worlds: Worlds, scale: number, padding = 0, wallPadding = padding) {
  // Use the physical torso for tight gaps and leave extra room at door jambs.
  const radius = scale * .4 + padding, margin = scale * .55 + .09 + wallPadding;
  const bounds = walls.map(([left, top, right, bottom]) =>
    ({ left: left - margin, top: top - margin, right: right + margin, bottom: bottom + margin }));
  const rooms = PLAN_ROOMS.flatMap(({ id, x, z }) => {
    const world = worlds[id];
    if (!world?.objects.length) return [];
    const extents = (axis: 0 | 2) => radius + .02 + Math.max(0,
      ...world.objects.flatMap(o => [o, ...o.interactionBoxes ?? []]).map(box => Math.max(-box.min[axis], box.max[axis])));
    return [{ x, z, halfWidth: extents(0), halfDepth: extents(2), world: { ...world, kitchenNavigation: true, radius } }];
  });
  const free = (point: Vec3) => {
    const x = point[0], z = point[2];
    let inside = false;
    for (let i = 0; i < bounds.length; i++) {
      const box = bounds[i];
      if (x >= box.left && x <= box.right && z >= box.top && z <= box.bottom) return false;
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
    if (!free(a)) return false;
    // The outline is part of the wall set. A segment starting inside
    // stays inside unless it hits a wall. Test the two box axes and the
    // segment normal exactly, including corners between floor samples.
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const left = Math.min(a[0], b[0]), right = Math.max(a[0], b[0]);
    const top = Math.min(a[2], b[2]), bottom = Math.max(a[2], b[2]);
    for (let i = 0; i < bounds.length; i++) {
      const box = bounds[i];
      if (left > box.right || right < box.left || top > box.bottom || bottom < box.top) continue;
      const projection = dz * (box.left + box.right - 2 * a[0]) - dx * (box.top + box.bottom - 2 * a[2]);
      if (Math.abs(projection) <= Math.abs(dz) * (box.right - box.left) + Math.abs(dx) * (box.bottom - box.top)) return false;
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .04));
    for (const room of rooms) {
      if (left > room.x + room.halfWidth || right < room.x - room.halfWidth ||
        top > room.z + room.halfDepth || bottom < room.z - room.halfDepth) continue;
      for (let i = 1; i <= steps; i++) {
        const x = a[0] + dx * (i / steps) - room.x, z = a[2] + dz * (i / steps) - room.z;
        if (Math.abs(x) <= room.halfWidth && Math.abs(z) <= room.halfDepth &&
          !clearOfFurniture([x, FLOOR_Y, z], room.world)) return false;
      }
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
  // Long empty stretches need no intermediate cells. Include both sides
  // of each wall and furniture footprint for interactive path searches.
  const corners = (axis: 0 | 2) => {
    const pad = margin + .07;
    const values = walls.flatMap(w => [w[axis / 2] - pad, w[axis / 2 + 2] + pad]);
    const furniture: number[] = [];
    for (const { world, x, z } of rooms) {
      const offset = axis === 0 ? x : z;
      for (const o of world.objects) if (o.solid && o.min[1] <= FLOOR_Y + .8 * scale)
        furniture.push(offset + o.min[axis] - radius - .06, offset + o.max[axis] + radius + .06);
    }
    // Repeated rows of chairs and cabinets often differ by millimetres.
    // Keep every jamb, but let the fine grid handle narrow furniture gaps.
    for (const v of furniture.sort((a, b) => a - b))
      if (!values.some(other => Math.abs(v - other) < .16)) values.push(v);
    return [...new Set(values)].sort((a, b) => a - b);
  };
  const gridSamples = () => ({ columns: samples(0, columns), rows: samples(2, rows) });
  // Distinguish a wall beside an open aisle from a tight gap. Only
  // test the normal to a flat face, never a diagonal across a corner.
  // Use the same shell rectangles as collision checks, including built-ins.
  const besideWall = (p: Vec3, canMoveAside: (q: Vec3) => boolean) => {
    const [x, y, z] = p;
    for (const [left, top, right, bottom] of walls) {
      if (x >= left && x <= right && z >= top - margin && z <= bottom + margin) {
        if (canMoveAside([x, y, z + (z < top ? -scale : scale)])) return true;
      } else if (z >= top && z <= bottom && x >= left - margin && x <= right + margin) {
        if (canMoveAside([x + (x < left ? -scale : scale), y, z])) return true;
      }
    }
    return false;
  };
  return { free, clear, samples, corners, gridSamples, besideWall };
}

export function apartmentFlightClear(from: Vec3, to: Vec3, scale: number) {
  const margin = .55 * scale + .093;
  const left = Math.min(from[0], to[0]), right = Math.max(from[0], to[0]);
  const top = Math.min(from[2], to[2]), bottom = Math.max(from[2], to[2]);
  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i];
    if (right >= wall[0] - margin && left <= wall[2] + margin &&
        bottom >= wall[1] - margin && top <= wall[3] + margin) return false;
  }
  return true;
}

// Furniture is authored in room space. Translate the checked arcs once,
// keeping every landing in its own zone and every flight away from walls.
function apartmentShortcuts(worlds: Worlds, scale: number, free: (p: Vec3) => boolean) {
  return PLAN_ROOMS.flatMap(({ id, x, z }) => {
    const world = worlds[id];
    if (!world) return [];
    const global = ([u, y, v]: Vec3): Vec3 => [u + x, y, v + z];
    return buildCatTraversalLinks(world, p => isFree(p, world) && free(global(p))).flatMap(link => {
      const from = global(link.from), to = global(link.to);
      if (!apartmentFlightClear(from, to, scale)) return [];
      return [{ from, to, leg: { ...link.leg, path: [from, to] } }];
    });
  });
}

// Include the approach to a requested item in the uninterrupted floor walk.
// Leave jumps, hops, play and final contact to the destination's own planner.
function approachPath(room: RoomActivityOptions, command: NonNullable<RoomActivityCommand['nextAction']>,
  world: NativeRoomWorld, entry: Vec3) {
  const local = { ...world, home: entry };
  const task = buildRoomActivity({ ...room, nativeWorld: local, groupSeat: command.groupSeat }, 0, command.kind, command.instanceId);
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
  const route: CatRoute = clear(start, end) ? { path: [start, end] }
    : searchFloor(start, end, samples(0, columns), samples(2, rows), scale, free, clear, apartmentShortcuts(worlds, scale, free));
  if (route.path.length < 2) return blocked;
  // Only the last floor stretch may merge with the next task. Smoothing
  // across a takeoff would turn a jump into a walk through the furniture.
  const tail = route.legs?.at(-1);
  const floorTail = tail?.kind === 'walk' && !tail.supportId;
  const approach = tail ? floorTail ? tail.path : [end] : route.path;
  const samplesOnRoute = catPacedPath(roundCatPath(approach, .85 * scale, clear), scale);
  // Join the two floor paths before playback so the cat doesn't wait for
  // a room update mid-stride. Recheck local samples against apartment walls.
  let entryIndex = samplesOnRoute.length - 1;
  let apartmentEntry: Vec3 | undefined;
  if (nextAction && isFree(destination.home, destination)) {
    // The apartment can squeeze through tighter gaps than the local planner.
    // Walk back from home along the connected suffix: the first free spot
    // after a doorway can be an isolated pocket behind a coffee table.
    apartmentEntry = destination.home;
    while (entryIndex > 1) {
      const [x, y, z] = samplesOnRoute[entryIndex - 1];
      const local: Vec3 = [x - target.x, y, z - target.z];
      if (!clearLine(local, apartmentEntry, destination)) break;
      apartmentEntry = local;
      entryIndex--;
    }
  }
  const local = ([x, y, z]: Vec3): Vec3 => [x - origin.x, y, z - origin.z];
  const path = samplesOnRoute.slice(0, entryIndex + 1).map(local);
  if (room && nextAction && apartmentEntry) {
    let previous = samplesOnRoute[entryIndex];
    for (const point of approachPath(room, nextAction, destination, apartmentEntry)) {
      const next: Vec3 = [point[0] + target.x, point[1], point[2] + target.z];
      if (!isFree(point, destination) || !clear(previous, next)) break;
      path.push([next[0] - origin.x, next[1], next[2] - origin.z]);
      previous = next;
      apartmentEntry = point;
    }
  }
  const through = !!apartmentEntry;
  if (route.legs) {
    const prefix = floorTail ? route.legs.slice(0, -1) : route.legs;
    const steps = prefix.map(leg => ({ ...leg, path: leg.path.map(local) }));
    if (path.length > 1) steps.push({ kind: 'walk', path, duration: 0 });
    const legs = paceCatLegs(steps, scale, 'roomTravel', through);
    const journey = legs.flatMap((leg, i) => i ? leg.path.slice(1) : leg.path);
    return { path: journey, legs, distance: pathLength(journey), jump: false, apartment: to, apartmentEntry, through,
      duration: legs.reduce((total, leg) => total + leg.duration, 0) };
  }
  const distance = pathLength(path);
  return { path, distance, jump: false, apartment: to, apartmentEntry, through,
    ...catWalkTiming(path, scale, catJourneyGait('roomTravel', distance, scale), undefined, through) };
}
