import type { CareView } from '@/utils/room-camera';
import { ROOM_SPAN, type Vec3 } from '@/utils/native-room-world';

export const ROOM_CAMERA_EYE: Vec3 = [56, 43.6, 56];
export const ROOM_CAMERA_TARGET: Vec3 = [0, .9, 0];
export const ROOM_CAMERA_DISTANCE = Math.hypot(56, 42.7, 56);

/** Distant perspective avoids Filament's orthographic local-light culling seams. */
export function configureRoomCamera(camera: {
  setProjection: (fov: number, aspect: number, near: number, far: number, direction: 'vertical') => void;
  lookAt: (eye: Vec3, target: Vec3, up: Vec3) => void;
}, aspect: number, focus?: CareView, width = 1) {
  'worklet';
  // Keep the entire room inside Filament's default 100-unit lighting range.
  const distance = ROOM_CAMERA_DISTANCE;
  const zoom = focus?.scale ?? 1;
  const fov = 2 * Math.atan(ROOM_SPAN / (2 * aspect * distance * zoom)) * 180 / Math.PI;
  // The native binding needs its fifth argument, despite the four-argument TS declaration.
  const range = zoom <= 1.1 && (focus?.x || focus?.y) ? 16 : 8;
  camera.setProjection(fov, aspect, distance - range, distance + range, 'vertical');
  if (!focus || zoom === 1 && !focus.x && !focus.y) {
    camera.lookAt(ROOM_CAMERA_EYE, ROOM_CAMERA_TARGET, [0, 1, 0]);
    return;
  }
  // Translate both ends along screen right and down. This preserves the
  // lighting range, viewing direction and projected room menu coordinates.
  const units = -ROOM_SPAN / (Math.max(1, width) * zoom);
  const right = focus.x * units * Math.SQRT1_2;
  const down = focus.y * units * Math.SQRT1_2 * ROOM_CAMERA_EYE[0] / distance;
  const across = down * (ROOM_CAMERA_EYE[1] - ROOM_CAMERA_TARGET[1]) / ROOM_CAMERA_EYE[0];
  const shift = (p: Vec3): Vec3 => [p[0] + right + across, p[1] - 2 * down, p[2] - right + across];
  camera.lookAt(shift(ROOM_CAMERA_EYE), shift(ROOM_CAMERA_TARGET), [0, 1, 0]);
}

/** The standing cat spans about two rig units. A gap between thresholds
 * keeps subpixel hairs from flickering during a slow pinch or camera ease. */
export function showCatFur(width: number, catScale: number, zoom: number, visible = false) {
  'worklet';
  const height = 2 * catScale * width * zoom / ROOM_SPAN;
  return height >= (visible ? 78 : 96);
}
