import { OUTLINE, PLAN_ROOMS, type ApartmentFloor } from '@/constants/apartment-layout';
import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';
import type { FloorPlanRooms } from '@/utils/home-floor-plan';
import { isWindowFrame } from '@/constants/window-decorations';
import { isLampDecorationId } from '@/constants/decoration-motion';
import { windowCurtains } from '@/utils/native-curtains';

// The cutaway shell glazes long south and east facades (see apartment.py).
// Split a continuous bay at room boundaries so the office and kitchen both
// receive light. Positions stay in apartment space until the last transform.
export const GLASS_BAYS = OUTLINE.flatMap(([x, z], i) => {
  const [endX, endZ] = OUTLINE[(i + 1) % OUTLINE.length];
  const south = x - endX > 5, east = endZ - z > 5;
  if (!south && !east) return [];
  return PLAN_ROOMS.flatMap(room => {
    const { left, top, width, depth } = room;
    if (Math.abs(south ? top + depth - z : left + width - x) > .001) return [];
    const start = south ? Math.max(left, endX) : Math.max(top, z);
    const end = south ? Math.min(left + width, x) : Math.min(top + depth, endZ);
    if (end <= start) return [];
    const mid = (start + end) / 2;
    const position: Vec3 = south ? [mid, 1.94, z - .24] : [x - .24, 1.94, mid];
    const direction: Vec3 = south ? [0, -.54, -.84] : [-.84, -.54, 0];
    return [{ id: room.id + (south ? '-S' : '-E'), position, direction, area: Math.min(2.4, (end - start) * .34) }];
  });
});

type Origin = Pick<ApartmentFloor, 'x' | 'z'>;
export function relativePoint([x, y, z]: Vec3, origin: Origin): Vec3 {
  return [x - origin.x, y, z - origin.z];
}

// Source selection is independent of the distance-based mesh budget. The
// active room supplies its own interactive lights, including live drag poses.
export function neighboringLights(plan: FloorPlanRooms, origin: ApartmentFloor) {
  const lamps: NativeRoomObject[] = [];
  const windows: { object: NativeRoomObject; curtains: ReturnType<typeof windowCurtains> }[] = [];
  for (const room of PLAN_ROOMS) {
    if (room.id === origin.id) continue;
    const objects = plan[room.id]?.objects ?? [];
    for (const item of objects) {
      const window = isWindowFrame(item.modelId);
      if (!window && !(item.poweredOn && isLampDecorationId(item.modelId))) continue;
      const [x, y, z] = item.position;
      const position = relativePoint([x + room.x, y, z + room.z], origin);
      const object = { ...item, instanceId: room.id + ':' + item.instanceId, position };
      if (window) windows.push({ object, curtains: windowCurtains(item, objects) });
      else lamps.push(object);
    }
  }
  return { lamps, windows };
}
