// The apartment and residents are measured in metres. Convert the authored
// 361-point view linearly, independently of text and control scaling.
export const ROOM_REFERENCE_WIDTH = 361;
export const ROOM_REFERENCE_HEIGHT = 394;
export const ROOM_CAT_SIZE = 41.5;
export const ROOM_OBJECT_SCALE = 1.15;
export function roomObjectScale(width: number) {
  return ROOM_OBJECT_SCALE * (width || ROOM_REFERENCE_WIDTH) / ROOM_REFERENCE_WIDTH;
}
export function roomCatSize(width: number) {
  return ROOM_CAT_SIZE * (width || ROOM_REFERENCE_WIDTH) / ROOM_REFERENCE_WIDTH;
}
