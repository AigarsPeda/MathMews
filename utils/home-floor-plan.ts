import { resolveCatRoomId } from '@/constants/cat-rooms';
import { FINISH_SWATCHES } from '@/constants/finish-swatches';
import { FLOOR_PLAN_MODELS } from '@/constants/floor-plan-models';
import type { HomeRoomId } from '@/constants/home-rooms';
import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';
import { roomProduct } from '@/utils/room-finishes';

type PlanRoom = { floorId?: string; objects: readonly NativeRoomObject[]; home: Vec3 };
export type FloorPlanRooms = Partial<Record<HomeRoomId, PlanRoom>>;

// Same world units as render-floor-plan.py. Prefer the two authored walls
// (back and left in the 3D view) on the outside corners of the house.
export const PLAN_WIDTH = 10.5, PLAN_HEIGHT = 11.7, ROOM_WIDTH = 5, HALL_WIDTH = 1.2;
export const PLAN_ROOMS = [
  { id: 'bedroom',    bottom: false, right: false, turns: 0 },
  { id: 'bathroom',   bottom: false, right: true,  turns: 1 },
  { id: 'livingRoom', bottom: true,  right: false, turns: 3 },
  { id: 'kitchen',    bottom: true,  right: true,  turns: 2 },
] as const satisfies readonly { id: HomeRoomId; bottom: boolean; right: boolean; turns: number }[];

const half = ROOM_WIDTH / 2;
const isRug = (object: NativeRoomObject) => /rug|carpet/i.test(object.modelId);
type Footprint = { left: number; right: number; top: number; bottom: number };

// Positive native Z points down the screen. Turn the entire room clockwise
// in quarter turns, preserving every relative position and facing.
function turn([x, , z]: Vec3, turns: number) {
  switch (turns) {
    case 1: return { x: -z, z: x };
    case 2: return { x: -x, z: -z };
    case 3: return { x: z, z: -x };
    default: return { x, z };
  }
}

function footprint(obj: NativeRoomObject, turns: number): Footprint {
  const a = turn(obj.min, turns), b = turn(obj.max, turns);
  return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x),
    top: Math.min(a.z, b.z), bottom: Math.max(a.z, b.z) };
}

// Subtract the footprints in the approach strip from the shared wall. A door
// needs its entire swing and both jambs clear, not just an empty centre point.
function opening(boxes: Footprint[], bottom: boolean, depth: number, width: number) {
  const blocked = boxes.filter(box => (bottom ? -box.top : box.bottom) > half - depth)
    .sort((a, b) => a.left - b.left);
  const end = half - .16;
  let start = -end, gap = 0, center: number | undefined;
  for (const box of [...blocked, { left: end, right: end }]) {
    const length = Math.min(end, box.left) - start;
    if (length >= width * 1.2 && length > gap) {
      gap = length;
      center = start + length / 2;
    }
    start = Math.max(start, box.right);
  }
  return center === undefined ? undefined : { center, width };
}

function orient(slot: typeof PLAN_ROOMS[number], objects: readonly NativeRoomObject[]) {
  // A rug can run through the doorway. Even small stationary objects omitted
  // from the drawing still keep a doorway away from their occupied floor.
  const obstacles = objects.filter(o => !isRug(o) && !o.supportId && !o.movable &&
    (o.solid || o.wallAxis !== undefined || FLOOR_PLAN_MODELS[o.modelId]));
  const preferred = slot.turns;
  const alternate = slot.bottom ? (preferred === 3 ? 2 : 3) : (preferred === 0 ? 1 : 0);
  const options = [preferred, alternate, (preferred + 2) % 4, (alternate + 2) % 4].map(turns => ({
    turns, boxes: obstacles.map(o => footprint(o, turns)),
  }));
  // First try both open edges, then a narrower door or another orientation.
  for (const [depth, width] of [[1.45, 1], [1.12, 1], [.94, .82]]) {
    for (const option of options) {
      const door = opening(option.boxes, slot.bottom, depth, width);
      if (door) return { ...option, door };
    }
  }
  // An overfilled save can block all four edges. Keep the room selectable
  // without drawing a false entrance through a solid object.
  return { ...options[0], door: undefined };
}

function markerPosition(home: { x: number; z: number }, boxes: Footprint[]) {
  let best = { x: 0, z: 0 }, bestScore = Infinity;
  for (let x = -1.75; x <= 1.75; x += .25) {
    for (let z = -1.5; z <= 1.5; z += .25) {
      let score = Math.hypot(x - home.x, z - home.z);
      for (const box of boxes) {
        const clearance = Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - z, 0, z - box.bottom));
        score += Math.max(0, .56 - clearance) * 12;
      }
      if (score < bestScore) {
        best = { x, z };
        bestScore = score;
      }
    }
  }
  return best;
}

export function projectPlanRoom(slot: typeof PLAN_ROOMS[number], room: PlanRoom | undefined, unit: number, hasCat: boolean) {
  const all = room?.objects ?? [];
  const { turns, boxes, door } = orient(slot, all);
  const objects = all.filter(obj => FLOOR_PLAN_MODELS[obj.modelId] && obj.wallAxis === undefined && !obj.supportId &&
    Math.max(obj.max[0] - obj.min[0], obj.max[2] - obj.min[2]) >= .4);
  // Sort a filtered copy only. Rugs retain their saved layer offsets below furniture.
  objects.sort((a, b) => Number(isRug(b)) - Number(isRug(a)) || a.max[1] - b.max[1]);
  const angle = turns * Math.PI / 2;
  const items = objects.map(obj => {
    const { source, span } = FLOOR_PLAN_MODELS[obj.modelId];
    const size = span * obj.scale * unit;
    const { x, z } = turn(obj.position, turns);
    return {
      id: obj.instanceId, model: obj.modelId, color: obj.furnitureColor, source, size, rotation: angle - obj.heading,
      left: (x + half) * unit - size / 2, top: (z + half) * unit - size / 2,
    };
  });
  if (door) boxes.push({ left: door.center - door.width / 2, right: door.center + door.width / 2,
    top: slot.bottom ? -half : half - door.width, bottom: slot.bottom ? -half + door.width : half });
  const marker = hasCat && markerPosition(turn(room?.home ?? [0, 0, 0], turns), boxes);
  const catSize = unit * 1.5;
  return {
    id: slot.id, bottom: slot.bottom, angle,
    left: (slot.right ? half * 2 + .25 : .25) * unit,
    top: (slot.bottom ? ROOM_WIDTH + HALL_WIDTH + .25 : .25) * unit,
    floor: FINISH_SWATCHES[roomProduct('floor', resolveCatRoomId(room?.floorId))],
    items,
    door: door && { center: (door.center + half) * unit, width: door.width * unit },
    cat: marker && {
      left: (marker.x + half) * unit - catSize / 2,
      top: (marker.z + half) * unit - catSize / 2,
      width: catSize, height: catSize,
    },
  };
}
