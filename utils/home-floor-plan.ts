import { PLAN_ROOMS, WEST, NORTH } from '@/constants/apartment-layout';
import { resolveCatRoomId } from '@/constants/cat-rooms';
import { FINISH_SWATCHES } from '@/constants/finish-swatches';
import { FLOOR_PLAN_MODELS } from '@/constants/floor-plan-models';
import type { HomeRoomId } from '@/constants/home-rooms';
import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';
import { roomProduct } from '@/utils/room-finishes';

type PlanRoom = { wallId?: string; floorId?: string; objects: readonly NativeRoomObject[]; home: Vec3 };
export type FloorPlanRooms = Partial<Record<HomeRoomId, PlanRoom>>;

// Retained backdrops share a snapshot. Publish only when
// a stage resolves its saved world, independently of camera and cat animation.
type PlanRef = { current: FloorPlanRooms };
const observers = new WeakMap<PlanRef, Set<() => void>>();
export function watchFloorPlan(ref: PlanRef, notify: () => void) {
  const set = observers.get(ref) ?? new Set();
  observers.set(ref, set);
  set.add(notify);
  return () => { set.delete(notify); };
}
export function publishRoom(ref: PlanRef, id: HomeRoomId, room?: PlanRoom) {
  const previous = ref.current[id];
  if (previous === room || (previous && room && previous.wallId === room.wallId && previous.floorId === room.floorId
    && previous.objects === room.objects && previous.home === room.home)) return;
  const next = { ...ref.current };
  if (room) next[id] = room;
  else delete next[id];
  ref.current = next;
  observers.get(ref)?.forEach(notify => notify());
}

export { PLAN_ROOMS };
type Slot = typeof PLAN_ROOMS[number];
const isRug = (object: NativeRoomObject) => /rug|carpet/i.test(object.modelId);
type Footprint = { left: number; right: number; top: number; bottom: number };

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

export function projectPlanRoom(slot: Slot, room: PlanRoom | undefined, unit: number, hasCat: boolean) {
  const all = room?.objects ?? [];
  const { door } = slot;
  const originX = slot.x - slot.left, originZ = slot.z - slot.top;
  const boxes: Footprint[] = all.filter(o => !isRug(o) && !o.supportId && !o.movable && o.solid)
    .map(o => ({ left: o.min[0], right: o.max[0], top: o.min[2], bottom: o.max[2] }));
  const objects = all.filter(obj => FLOOR_PLAN_MODELS[obj.modelId] && obj.wallAxis === undefined && !obj.supportId &&
    Math.max(obj.max[0] - obj.min[0], obj.max[2] - obj.min[2]) >= .4);
  // Sort a filtered copy only. Rugs retain their saved layer offsets below furniture.
  objects.sort((a, b) => Number(isRug(b)) - Number(isRug(a)) || a.max[1] - b.max[1]);
  const items = objects.map(obj => {
    const { source, span } = FLOOR_PLAN_MODELS[obj.modelId];
    const size = span * obj.scale * unit;
    const [x, , z] = obj.position;
    return {
      id: obj.instanceId, model: obj.modelId, color: obj.furnitureColor, source, size, rotation: -obj.heading,
      left: (x + originX) * unit - size / 2, top: (z + originZ) * unit - size / 2,
    };
  });
  const [catX, , catZ] = room?.home ?? [0, 0, 0];
  const marker = hasCat && markerPosition({ x: catX, z: catZ }, boxes);
  const catSize = unit * 1.5;
  return {
    id: slot.id, social: slot.social, width: slot.width * unit, depth: slot.depth * unit,
    left: (slot.left - WEST + .25) * unit, top: (slot.top - NORTH + .25) * unit,
    floor: FINISH_SWATCHES[roomProduct('floor', resolveCatRoomId(room?.floorId))],
    items,
    door: door && { x: (door.x - WEST + .25) * unit, z: (door.z - NORTH + .25) * unit,
      width: door.width * unit, vertical: door.vertical },
    cat: marker && {
      left: (marker.x + originX) * unit - catSize / 2,
      top: (marker.z + originZ) * unit - catSize / 2,
      width: catSize, height: catSize,
    },
  };
}
