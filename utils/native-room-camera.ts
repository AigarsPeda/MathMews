import { apartmentFrame, APARTMENT_ZOOM, type CareView } from '@/utils/room-camera';
import { elevation, FLOOR_Y, projectWorld, ROOM_SPAN, unprojectFloor, vertical, type CollisionBox, type Vec3 } from '@/utils/native-room-geometry';

export const ROOM_CAMERA_EYE: Vec3 = [56, 43.6, 56];
export const ROOM_CAMERA_TARGET: Vec3 = [0, .9, 0];
export const ROOM_CAMERA_DISTANCE = Math.hypot(56, 42.7, 56);

export type RoomViewport = CareView & { width: number; height: number };

export type ApartmentLens = CareView & { manual?: CareView };

// Zoom the projection itself, keeping the UI's coordinate system at the
// unscaled viewport centre. Furniture picking uses the same transform.
export function zoomApartmentFrame(base: CareView, manual?: CareView): CareView {
  'worklet';
  if (!manual) return base;
  return { x: manual.x + manual.scale * base.x, y: manual.y + manual.scale * base.y,
    scale: manual.scale * base.scale };
}

export function zoomApartmentPoint(x: number, y: number, width: number, height: number, manual?: CareView) {
  if (!manual) return { x, y };
  return { x: width / 2 + manual.x + (x - width / 2) * manual.scale,
    y: height / 2 + manual.y + (y - height / 2) * manual.scale };
}

// The apartment camera translates without rotating. Store the extrema of
// the projected box in units of viewport width, before zoom and pan.
export function effectBounds({ min, max }: CollisionBox) {
  const left = projectWorld([min[0], 0, max[2]], 1).x;
  const right = projectWorld([max[0], 0, min[2]], 1).x;
  const top = projectWorld([min[0], max[1], min[2]], 1).y;
  const bottom = projectWorld([max[0], min[1], max[2]], 1).y;
  return { left, right, top, bottom };
}

export function effectInView(bounds: ReturnType<typeof effectBounds>, frame: RoomViewport) {
  'worklet';
  const { x, y, width, height, scale } = frame;
  if (!width || !height) return true;
  // Objects on the far plane project up to 16 / 90 closer to the centre.
  // Leave some extra space for the first visible frame of a fast swipe.
  const halfWidth = width * .62, halfHeight = height * .62;
  const pixels = width * scale;
  return x + pixels * bounds.right >= -halfWidth && x + pixels * bounds.left <= halfWidth
    && y + pixels * bounds.bottom >= -halfHeight && y + pixels * bounds.top <= halfHeight;
}

// A window illuminates a rounded patch on the floor, narrowing toward
// the opening. Project its footprint and the opening separately: a tall
// box around both would keep distant rooms in several extra shadow passes.
export function windowShadowBounds(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  const roof = dy < -.9;
  const reach = roof ? 0 : 2.4;
  const radius = (roof ? 2.7 : 2.05) / ROOM_SPAN;
  const floor = projectWorld([x + dx * reach, FLOOR_Y, z + dz * reach], 1);
  const opening = projectWorld([x, y, z], 1);
  const sill = (roof ? .65 : 1.25) / ROOM_SPAN;
  return {
    left: Math.min(floor.x - radius, opening.x - sill),
    right: Math.max(floor.x + radius, opening.x + sill),
    top: Math.min(floor.y - radius * elevation - vertical / ROOM_SPAN, opening.y - sill * elevation),
    bottom: Math.max(floor.y + radius * elevation, opening.y + sill * elevation),
  };
}

// Reserve space for limbs, held objects and nearby shadows. Simulation stays
// live outside these limits so the first frame back uses the current pose.
export function actorInView(point: Vec3, height: number, frame: RoomViewport) {
  'worklet';
  if (!frame.width || !frame.height) return true;
  const base = projectWorld(point, 1);
  const pixels = frame.width * frame.scale;
  const padding = pixels * 1.15 / ROOM_SPAN;
  const x = frame.x + base.x * pixels, y = frame.y + base.y * pixels;
  return Math.abs(x) <= frame.width * .62 + padding && y >= -frame.height * .62 - padding
    && y <= frame.height * .62 + padding + height * vertical * pixels / ROOM_SPAN;
}

export function apartmentGroundY(width: number, height: number, scale: number) {
  'worklet';
  return apartmentFrame(width, height).y * scale / APARTMENT_ZOOM;
}

// Intersect the actual perspective ray with the slab. At apartment scale,
// treating the image as orthographic can miss the nearest corners by a metre.
export function unprojectApartmentFloor(x: number, y: number, frame: CareView, width: number, height: number) {
  const groundY = apartmentGroundY(width, height, frame.scale);
  const units = ROOM_SPAN / (width * frame.scale);
  const eyeHeight = ROOM_CAMERA_EYE[1] + groundY * units * vertical;
  const down = y - height / 2;
  const depth = (eyeHeight - FLOOR_Y) / (ROOM_CAMERA_EYE[1] - ROOM_CAMERA_TARGET[1] + down * units * vertical);
  return unprojectFloor({
    x: (x - width / 2) * depth - frame.x,
    y: down * depth - frame.y,
  }, FLOOR_Y, width * frame.scale);
}

/** Distant perspective avoids Filament's orthographic local-light culling seams. */
export function configureRoomCamera(camera: {
  setProjection: (fov: number, aspect: number, near: number, far: number, direction: 'vertical') => void;
  lookAt: (eye: Vec3, target: Vec3, up: Vec3) => void;
}, aspect: number, focus?: CareView, width = 1, groundY?: number) {
  'worklet';
  // Keep the entire room inside Filament's default 100-unit lighting range.
  const distance = ROOM_CAMERA_DISTANCE;
  const zoom = focus?.scale ?? 1;
  const fov = 2 * Math.atan(ROOM_SPAN / (2 * aspect * distance * zoom)) * 180 / Math.PI;
  // The native binding needs its fifth argument, despite the four-argument TS declaration.
  const range = groundY !== undefined || (zoom <= 1.1 && (focus?.x || focus?.y)) ? 16 : 8;
  camera.setProjection(fov, aspect, distance - range, distance + range, 'vertical');
  if (!focus || zoom === 1 && !focus.x && !focus.y) {
    camera.lookAt(ROOM_CAMERA_EYE, ROOM_CAMERA_TARGET, [0, 1, 0]);
    return;
  }
  // Translate both ends along screen right and down. This preserves the
  // lighting range, viewing direction and projected room menu coordinates.
  const units = -ROOM_SPAN / (Math.max(1, width) * zoom);
  const right = focus.x * units * Math.SQRT1_2;
  if (groundY !== undefined) {
    // Follow the floor plane rather than a vertical screen plane. This keeps
    // the lens at constant height and distance over even the farthest rooms.
    const slope = ROOM_CAMERA_EYE[1] - ROOM_CAMERA_TARGET[1];
    const along = (focus.y - groundY) * units * Math.SQRT1_2 * distance / slope;
    const tilt = groundY * units * Math.SQRT1_2 / distance;
    const move = (p: Vec3): Vec3 => [p[0] + right + along + tilt * slope,
      p[1] - 2 * tilt * ROOM_CAMERA_EYE[0], p[2] - right + along + tilt * slope];
    camera.lookAt(move(ROOM_CAMERA_EYE), move(ROOM_CAMERA_TARGET), [0, 1, 0]);
    return;
  }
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
