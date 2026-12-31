import { NATIVE_MODEL_CATALOG, type CollisionBox, type NativeRoomObject } from '@/utils/native-room-geometry';

// The open laptop is a household prop, so it has no decoration in the
// room model. Share its resting place with the cat's collision checks.
export function officeLaptop(desk: NativeRoomObject, objects: NativeRoomObject[]) {
  if (!/^desk|^officeDrawingTable/i.test(desk.modelId)) return;
  const top = NATIVE_MODEL_CATALOG[desk.modelId]?.supportSurfaces?.[0];
  if (!top) return;
  const { position, heading, scale } = desk;
  const c = Math.cos(heading), s = Math.sin(heading);
  // Prop Laptop in props.glb, including the tilt of the open lid.
  const halfWidth = .195, back = .173, front = .121;
  const right = top.max[0]*scale - halfWidth - .03;
  const left = top.min[0]*scale + halfWidth + .03;
  // Leave the front lip clear for the cat's head during the ascent.
  const depth = Math.min(.20, top.max[2]*scale - front - .02);
  if (left > right || depth - back < top.min[2]*scale) return;
  const y = position[1] + top.max[1]*scale + .01;
  const halfDepth = (back + front)/2;
  const dx = Math.abs(c)*halfWidth + Math.abs(s)*halfDepth;
  const dz = Math.abs(s)*halfWidth + Math.abs(c)*halfDepth;
  for (const side of [right, left]) {
    const mid = depth + (front - back)/2;
    const x = position[0] + side*c + mid*s, z = position[2] - side*s + mid*c;
    const box: CollisionBox = { min: [x-dx,y-.009,z-dz], max: [x+dx,y+.256,z+dz] };
    if (!objects.some(o => o.supportId === desk.instanceId && o.min[1] < box.max[1] &&
        o.max[0] > x-dx-.01 && o.min[0] < x+dx+.01 && o.max[2] > z-dz-.01 && o.min[2] < z+dz+.01))
      return { side, depth, y, box };
  }
}
