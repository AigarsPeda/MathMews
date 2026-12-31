import type { PetProfile, RoomLayerItem } from '@/types/game';
import { applyRoomObjectEdits, type RoomPlacementDraft } from '@/utils/room-edit';
import { createRoomPlacementResolver, roomItemAnchor } from '@/utils/room-item-placement';
import { roomPlacementAccess } from '@/utils/room-placement-access';
import { getRoomItemRotation, setRoomItemRotation } from '@/utils/room-rotation';
import { moveRoomSupportGroup, roomSupport, roomSupportGroup } from '@/utils/room-support';
import { hasRoomItemSupport, type NativeRoomWorld } from '@/utils/native-room-world';
import { ROOM_SPAN, NATIVE_MODEL_CATALOG } from '@/utils/native-room-geometry';
import { ballOnSofa, itemId, playOptions } from '@/scripts/native/apartment-play/room';

export const playBox: RoomLayerItem[] = [
  ...['japaneseVase', 'booksPile', 'japaneseCup', 'livingLowTable', 'shelfWood', 'booksNotebooks', 'kitchenLoftJar',
    'officePencilHolder', 'plantSmall', 'sofaA'].map(id =>
    ({ kind: 'decoration' as const, decorationId: id, instanceId: id })),
  { kind: 'decoration', decorationId: 'plantA', instanceId: 'plantA' },
  { kind: 'toy', toyId: 'blueBall', instanceId: 'blueBall' },
  { kind: 'decoration', decorationId: 'yarnRed', instanceId: 'yarnRed' },
  { kind: 'toy', toyId: 'scratchPostGreen', instanceId: 'scratchPostGreen' },
];

type Point = { x: number; y: number };

// Check the actual rebuilt layout, including objects carried by a moving shelf.
function safeEdit(before: NativeRoomWorld, next: PetProfile, id: string) {
  const after = playOptions(next).nativeWorld;
  const group = roomSupportGroup(after.objects, [id]);
  const resolver = createRoomPlacementResolver(after);
  if (!group.some(o => o.instanceId === id) || !group.every(o => resolver.canPlace(o) && hasRoomItemSupport(o, after.objects))) return;
  if (roomPlacementAccess(before, after, before.home, false).blockedExit) return;
  return next;
}

export function moveFurniture(pet: PetProfile, world: NativeRoomWorld, id: string, point: Point) {
  return placement(pet, world, id)?.drop(point);
}

export function placement(pet: PetProfile, before: NativeRoomWorld, selection: string | RoomPlacementDraft) {
  const id = typeof selection === 'string' ? selection : itemId(selection.item);
  const draft = typeof selection !== 'string';
  const layout = draft ? applyRoomObjectEdits(pet, [], [], selection) : pet;
  const world = draft ? playOptions(layout).nativeWorld : before;
  const original = world.objects.find(item => item.instanceId === id);
  if (!original) return;
  const group = roomSupportGroup(world.objects, [id]);
  const resolver = createRoomPlacementResolver(world, group.map(o => o.instanceId));
  const preview = (point: Point) => {
    const result = resolver.drop(id, point);
    const candidate = result?.accepted ? result.object : resolver.move(id,point)?.object;
    if (!candidate) return;
    const [root, ...editingChildren] = moveRoomSupportGroup(world.objects, original, candidate);
    const valid = !!result?.accepted && [root,...editingChildren].every(o=>resolver.canPlace(o));
    return { valid, object:{ ...root, editingChildren } };
  };
  const drop = (point: Point) => {
    const result = resolver.drop(id, point);
    if (!result?.accepted) return;
    const moved = moveRoomSupportGroup(world.objects, original, result.object);
    if (moved.some(item => !resolver.canPlace(item))) return;
    const edits = moved.map(item => {
      const anchor = roomItemAnchor(item, world.width);
      const size = item.scale * world.width * NATIVE_MODEL_CATALOG[item.modelId].renderScale / ROOM_SPAN;
      const support = moved.find(parent => parent.instanceId === item.supportId)
        ?? world.objects.find(parent => parent.instanceId === item.supportId);
      return { instanceId: item.instanceId,
        offset: { x: 2 * anchor.x / Math.max(2, world.width - size), y: 2 * anchor.y / Math.max(2, world.height - size) },
        support: support ? roomSupport(item, support) : undefined };
    });
    return safeEdit(before, applyRoomObjectEdits(layout, edits), id);
  };
  const rotate = !draft && original.wallAxis === undefined && !original.supportId && !original.movable
    ? (item: RoomLayerItem) => safeEdit(before, setRoomItemRotation(pet, item, getRoomItemRotation(pet, item) + 90), id)
    : undefined;
  const suggested = (point:Point, next:PetProfile, sofa:boolean) => {
    const objects = playOptions(next).nativeWorld.objects;
    const root = objects.find(o=>o.instanceId===id)!;
    const editingChildren = roomSupportGroup(objects,[id]).filter(o=>o!==root);
    return { point, next, sofa, object:{...root,editingChildren} };
  };
  const suggest = () => {
    // Use the child's selected ball even when another ball already exists.
    if (/Ball$/.test(original.modelId) && !original.supportId) {
      const sofa = ballOnSofa(layout, id);
      if (sofa && safeEdit(before, sofa.pet, id)) {
        const ball = playOptions(sofa.pet).nativeWorld.objects.find(o => o.instanceId === id)!;
        return suggested(roomItemAnchor(ball, world.width), sofa.pet, true);
      }
    }
    const start = roomItemAnchor(original, world.width);
    // Keep suggestions away from the move handle. Bound the work in crowded rooms.
    for (const y of [65, 36, 90, 8, -24, -55, -86]) {
      for (const x of [0, -48, 48, -95, 95, -126, 126]) {
        const point = { x, y };
        if (!draft && Math.hypot(x - start.x, y - start.y) < 44) continue;
        const candidate = resolver.move(id, point);
        if (!candidate || !resolver.canPlace(candidate.object)) continue;
        const next = drop(point);
        if (next) return suggested(point, next, false);
      }
    }
  };
  return { drop, rotate, suggest, preview, world };
}
