import { FLOOR_Y, NATIVE_MODEL_CATALOG, placeObjectOnRugs, hasRoomItemSupport, type NativeRoomObject, type NativeRoomWorld } from '@/utils/native-room-world';
import { createRoomPlacementResolverCache, kitchenUnits, type RoomPlacementFeedback } from '@/utils/room-item-placement';
import { makeRoom, type Item, type Push } from '@/utils/room-floor-layout';
import { rearrange, closeGap } from '@/utils/room-kitchen-layout';
import { moveRoomSupportGroup, transformRoomObject } from '@/utils/room-support';

const quarter = Math.PI / 2;
const floorFurniture = (object: NativeRoomObject) => !object.supportId && object.wallAxis === undefined
  && object.collidable !== false && !object.movable && !/carpet|rug/i.test(object.modelId)
  && Math.abs(object.position[1] - (object.rugLift ?? 0) - FLOOR_Y) < .01;

// Use the actual floor rectangle, independent of the catalog thumbnail anchor.
// Cabinet backs line up even when a handle or appliance projects beyond the doors.
function footprint(object: NativeRoomObject, id: number): Item {
  const turn = Math.round(object.heading / quarter);
  if (kitchenUnits.has(object.modelId) && Math.abs(object.heading - turn * quarter) < .001) {
    const meta = NATIVE_MODEL_CATALOG[object.modelId];
    return { id, turn: (turn % 4 + 4) % 4, modular: true, x: object.position[0], z: object.position[2],
      width: (meta.max[0] - meta.min[0]) * object.scale, depth: -2 * meta.min[2] * object.scale };
  }
  return { id, turn: 0, modular: false, x: (object.min[0] + object.max[0]) / 2, z: (object.min[2] + object.max[2]) / 2,
    width: object.max[0] - object.min[0], depth: object.max[2] - object.min[2] };
}

/** One solver per pointer capture. All poses are relative to the unedited room. */
export function createRoomFurnitureDrag(world: NativeRoomWorld, origin: NativeRoomObject) {
  if (!floorFurniture(origin)) return;
  const furniture = world.objects.filter(floorFurniture);
  const items = furniture.map(footprint);
  const index = furniture.findIndex(piece => piece.instanceId === origin.instanceId);
  const source = items[index];
  if (!source) return;
  const validate = createRoomPlacementResolverCache();
  let previous: Push | undefined;

  return (candidate: NativeRoomObject, feedback: RoomPlacementFeedback) => {
    const prior = previous;
    previous = undefined;
    if (!floorFurniture(candidate) || feedback.unsupportedSurfaceId) return;
    const held = footprint(candidate, index);
    const kitchen = source.modular && held.modular;
    if (!kitchen && (!feedback.blockers.length || feedback.boundaries.length)) return;
    const row = kitchen ? rearrange(items, source, held) : undefined;
    const push = !row && feedback.blockers.length ? makeRoom(items, source, held, prior) : undefined;
    if (!row && !push && (!kitchen || feedback.blockers.length || feedback.boundaries.length)) return;
    const next = row?.items ?? push?.items ?? items.map(item => item === source ? held : item);
    const layout = kitchen && !row ? closeGap(items, source, next) : next;
    const changed = layout.filter(piece => piece.id !== index && piece !== items[piece.id]);
    if (!changed.length && !row) return;

    const move = (piece: Item) => {
      const root = furniture[piece.id];
      const moving = piece.id === index;
      const before = moving ? candidate : root;
      const box = moving ? held : items[piece.id];
      const [x, y, z] = before.position;
      const updated = transformRoomObject(before, [x + piece.x - box.x, y, z + piece.z - box.z],
        before.heading + (piece.turn - box.turn) * quarter);
      return moveRoomSupportGroup(world.objects, root, placeObjectOnRugs(updated, world.objects));
    };
    const objects = move(layout[index]);
    const displaced = changed.flatMap(move);
    const all = [...objects, ...displaced];
    const byId = new Map(all.map(item => [item.instanceId, item]));
    const arrangement = { ...world, objects: world.objects.map(item => byId.get(item.instanceId) ?? item) };
    // Rectangles propose a pose. Real model collisions, walls and the support
    // of every carried object decide whether the complete move is possible.
    const resolver = validate(arrangement, []);
    if (!all.every(item => resolver.canPlace(item) && hasRoomItemSupport(item, arrangement.objects))) return;
    previous = push?.push;
    return { objects, displaced, snapped: !!row || !!previous?.snapped };
  };
}
