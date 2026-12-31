import { apartmentFrame, APARTMENT_ZOOM, type CareView } from '@/utils/room-camera';
import { isSeatingSofaDecorationId } from '@/constants/sofa-decorations';
import { elevation, FLOOR_Y, projectWorld, ROOM_SPAN, TOP_PITCH, topElevation, topVertical, unprojectFloor, vertical, type CollisionBox, type NativeRoomObject, type Vec3 } from '@/utils/native-room-geometry';

export const ROOM_CAMERA_EYE: Vec3 = [56, 43.6, 56];
export const ROOM_CAMERA_TARGET: Vec3 = [0, .9, 0];
export const ROOM_CAMERA_DISTANCE = Math.hypot(56, 42.7, 56);
// Down alone stays inside the side camera's depth range in the wide shot.
// Move away along all three axes so a parked rig also clears the far plane
// while the camera tilts between the room and overhead views.
export const HIDDEN_HOUSEHOLD_POSITION: Vec3 = [-40, -40, -40];
const ROOM_PITCH = Math.asin(elevation);
// At 74° the spine clears the low partitions, but a paw 15 cm from
// the wall is still hidden. Raise the playback lens during its existing
// push-in, keeping both drawing angles and their touch projections intact.
export const FOLLOW_PITCH = 80 * Math.PI / 180;

export function cameraLift(topDown: boolean, follow: number, sideFollow = false) {
  'worklet';
  if (sideFollow) return topDown ? 1 - follow : 0;
  return (topDown ? 1 : follow) + follow * (FOLLOW_PITCH - TOP_PITCH) / (TOP_PITCH - ROOM_PITCH);
}

// Keep just the obstructing faces in the camera worklet. A single sofa
// envelope would treat the empty space above the seat as a solid backrest.
export function sideViewObstacles(objects: NativeRoomObject[]) {
  const faces: number[] = [];
  for (const item of objects) {
    const sofa = isSeatingSofaDecorationId(item.modelId);
    if (!sofa && !(item.leaves?.length && item.min[1] < FLOOR_Y + .15)) continue;
    // Plant collision boxes cover the pot. The leaves also block the camera.
    for (const { min, max } of sofa && item.collisionBoxes?.length ? item.collisionBoxes : [item]) {
      if (max[1] > FLOOR_Y + .35) faces.push(min[0], min[2], max[0], max[2], max[1]);
    }
  }
  return faces;
}

export function sideViewClearance(faces: number[], cat: Vec3, previous: number, seconds: number,
  follow?: { x: number; z: number }) {
  'worklet';
  // The eye lies along +X,+Z. Intersect that ray with each footprint and
  // raise the lens just enough to see the shoulders over the closest edge.
  // The tracking centre trails the cat. When both axes are advancing
  // toward the eye, the nose has already passed any post behind the
  // centre. Applying the approach margin there causes a second tilt.
  const emerging = follow && cat[0] >= follow.x && cat[2] >= follow.z &&
    cat[0] - follow.x + cat[2] - follow.z > .02;
  let slope = 0;
  for (let i = 0; i < faces.length; i += 5) {
    const rise = faces[i + 4] - cat[1] - .15;
    if (rise <= 0) continue;
    const near = Math.max(faces[i] - cat[0], faces[i + 1] - cat[2]);
    const far = Math.min(faces[i + 2] - cat[0], faces[i + 3] - cat[2]);
    // At a doorway the nose rounds the post before the centre ray
    // intersects it. Leave room for the front of the cat and the lens
    // rise, including when the centre is still just outside the span.
    if (near < 0 || far < (emerging ? 0 : -.28) || near > far + .62) continue;
    // When the cat is between the jambs, the far post lies beyond
    // its reach and the sightline misses the end of the wall.
    const overlap = Math.min(1, (far - near + .32) / .32);
    const edge = Math.min(1, (far + .28) / .10, (.42 - near) / .16);
    const coverage = Math.max(overlap, edge);
    if (coverage <= 0) continue;
    slope = Math.max(slope, rise / (Math.SQRT2 * Math.max(.06, near - .06)) *
      coverage);
  }
  const goal = Math.max(0, (Math.min(FOLLOW_PITCH, Math.atan(slope)) - ROOM_PITCH) / (TOP_PITCH - ROOM_PITCH));
  const dt = Math.min(1 / 15, Math.max(0, seconds));
  return Math.max(previous - dt * 1.6, Math.min(previous + dt * 3, goal));
}

export type RoomViewport = CareView & { width: number; height: number };

export type ApartmentLens = CareView & { manual?: CareView; topDown?: boolean; inkView?: string; sideFollow?: boolean };

// The render callback runs before Filament presents its frame. Allow both
// queued buffers to retire before placing touch markers over the new room.
export function advanceInkFrame(previous: { view?: string; frames: number }, view?: string, settled = true) {
  'worklet';
  if (view && !settled) return previous.view === view && !previous.frames ? previous : { view, frames: 0 };
  if (view !== previous.view) return { view, frames: view ? 1 : 0 };
  if (!view || previous.frames >= 3) return previous;
  return { view, frames: previous.frames + 1 };
}

// Ease a room choice, zoom and tilt together. Reversing starts from the
// last rendered pose. A touch or live edge pan takes over immediately.
export function stepInkCamera(previous: CareView & { chaseLift: number; inkView?: string; inkProgress: number },
  target: CareView, goal: number, view: string, seconds: number) {
  'worklet';
  if (!previous.inkView) return;
  if (previous.chaseLift === goal && previous.scale === target.scale &&
      previous.x === target.x && previous.y === target.y) return;
  const start = previous.inkView === view ? previous.inkProgress : 0;
  const progress = start + Math.min(1/15, Math.max(0, seconds)) / .15;
  if (progress >= 1 - 1e-6) return;
  // Remaining distance after smoothstep(t) is (1-t)^2 * (1+2t).
  const t = 1 - ((1-progress)/(1-start)) ** 2 * (1+2*progress)/(1+2*start);
  const frame = {
    x: previous.x + (target.x - previous.x) * t,
    y: previous.y + (target.y - previous.y) * t,
    scale: previous.scale + (target.scale - previous.scale) * t,
  };
  return { frame, progress, pitch: previous.chaseLift + (goal - previous.chaseLift) * t };
}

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

// Use the shallow room view for culling. Raising the chase camera preserves
// screen right and narrows the stretch of floor visible along the diagonal.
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
export function unprojectApartmentFloor(x: number, y: number, frame: CareView, width: number, height: number, topDown = false) {
  const groundY = apartmentGroundY(width, height, frame.scale);
  const units = ROOM_SPAN / (width * frame.scale);
  const rise = ROOM_CAMERA_DISTANCE * (topDown ? topElevation : elevation);
  const up = topDown ? topVertical : vertical;
  const eyeHeight = ROOM_CAMERA_TARGET[1] + rise + groundY * units * up;
  const down = y - height / 2;
  const depth = (eyeHeight - FLOOR_Y) / (rise + down * units * up);
  return unprojectFloor({
    x: (x - width / 2) * depth - frame.x,
    y: down * depth - frame.y,
  }, FLOOR_Y, width * frame.scale, topDown);
}

// Walls, culling and follow targets use the original room coordinates.
// Only the extra vertical distance of a pan depends on camera elevation.
export function sideFrameY(y: number, groundY: number) {
  'worklet';
  return groundY + (y - groundY) * elevation / topElevation;
}

// Limit the angular speed, including when a second tap reverses the move.
export function approachCameraPitch(previous: number, target: number, seconds: number) {
  'worklet';
  const step = Math.min(1 / 15, Math.max(0, seconds)) / .15;
  return previous < target ? Math.min(target, previous + step) : Math.max(target, previous - step);
}

export type RoomProjection = { aspect: number; zoom: number; range: number };

/** Reuse the last projection of this camera while translating the view. */
export function configureRoomCamera(camera: {
  setProjection: (fov: number, aspect: number, near: number, far: number, direction: 'vertical') => void;
  lookAt: (eye: Vec3, target: Vec3, up: Vec3) => void;
}, aspect: number, focus?: CareView, width = 1, groundY?: number, projection?: RoomProjection, chaseLift = 0): RoomProjection {
  'worklet';
  // Keep the entire room inside Filament's default 100-unit lighting range.
  const distance = ROOM_CAMERA_DISTANCE;
  const zoom = focus?.scale ?? 1;
  const range = groundY !== undefined || (zoom <= 1.1 && (focus?.x || focus?.y)) ? 16 : 8;
  if (projection?.aspect !== aspect || projection.zoom !== zoom || projection.range !== range) {
    // Distant perspective avoids Filament's orthographic local-light culling seams.
    const fov = 2 * Math.atan(ROOM_SPAN / (2 * aspect * distance * zoom)) * 180 / Math.PI;
    // The native binding needs its fifth argument, despite the four-argument TS declaration.
    camera.setProjection(fov, aspect, distance - range, distance + range, 'vertical');
    projection = { aspect, zoom, range };
  }
  // A ground offset still moves the lens at the exact origin. Skipping it
  // there shifts the apartment for the single frame a pan crosses 0, 0.
  if (!focus || !chaseLift && !groundY && zoom === 1 && !focus.x && !focus.y) {
    camera.lookAt(ROOM_CAMERA_EYE, ROOM_CAMERA_TARGET, [0, 1, 0]);
    return projection;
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
    // Shift the editing dock and manual pan in the screen plane of the current
    // pitch. The floor focus then stays under the finger through the whole
    // tilt, and either end meets its neighbouring frame without a jump. The
    // extra follow pitch orbits the top-down target.
    const pitch = ROOM_PITCH + chaseLift * (TOP_PITCH - ROOM_PITCH);
    const plane = Math.min(pitch, TOP_PITCH);
    const depth = along + groundY * units * Math.sin(plane) * Math.SQRT1_2;
    const target: Vec3 = [right + depth, ROOM_CAMERA_TARGET[1] - groundY * units * Math.cos(plane), depth - right];
    // Keep the yaw, lens and lighting distance fixed through jumps and doorways.
    const side = Math.cos(pitch) * distance * Math.SQRT1_2;
    camera.lookAt([target[0] + side, target[1] + Math.sin(pitch) * distance, target[2] + side], target, [0, 1, 0]);
    return projection;
  }
  const down = focus.y * units * Math.SQRT1_2 * ROOM_CAMERA_EYE[0] / distance;
  const across = down * (ROOM_CAMERA_EYE[1] - ROOM_CAMERA_TARGET[1]) / ROOM_CAMERA_EYE[0];
  const shift = (p: Vec3): Vec3 => [p[0] + right + across, p[1] - 2 * down, p[2] - right + across];
  camera.lookAt(shift(ROOM_CAMERA_EYE), shift(ROOM_CAMERA_TARGET), [0, 1, 0]);
  return projection;
}

/** The standing cat spans about two rig units. A gap between thresholds
 * keeps subpixel hairs from flickering during a slow pinch or camera ease. */
export function showCatFur(width: number, catScale: number, zoom: number, visible = false) {
  'worklet';
  const height = 2 * catScale * width * zoom / ROOM_SPAN;
  return height >= (visible ? 78 : 96);
}
