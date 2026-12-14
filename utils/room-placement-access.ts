import { findCatRoomRoute, findSeatApproach, findFoodBowlApproach, hasNativeArrived,
  nativeRoomEdge, nearestFree, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-world';

/** Called after the pointer rests or at commit, never once per animation frame. */
export function roomPlacementAccess(before: NativeRoomWorld, after: NativeRoomWorld, start: Vec3, includeOptional = true) {
  const origin = nearestFree(start, after);
  const reaches = (world: NativeRoomWorld, from: Vec3, target: Vec3) => {
    const last = findCatRoomRoute(from, target, world).path.at(-1);
    return !!last && hasNativeArrived(last, target);
  };
  const exits = [-1, 1].map(side => nativeRoomEdge(before, side as -1 | 1));
  const hadExit = exits.some(target => reaches(before, start, target));
  const blockedExit = hadExit && !exits.some(target => reaches(after, origin, target));
  // Warn only if this edit creates a problem. Some existing tables and
  // seats have no approach even in the original room.
  const accessible = (item: NativeRoomObject, world: NativeRoomWorld, from: Vec3) => {
    if (item.bed || item.seat) return !!findSeatApproach(from, item, world);
    if (/bowl/i.test(item.modelId)) return !!findFoodBowlApproach(from, item, world);
    return true;
  };
  const unreachable = (includeOptional ? after.objects : []).filter(object => {
    if (accessible(object, after, origin)) return false;
    const original = before.objects.find(item => item.instanceId === object.instanceId);
    return !original || original.modelId !== object.modelId || accessible(original, before, nearestFree(start, before));
  }).map(object => object.instanceId);
  return { blockedExit, unreachable, origin };
}
