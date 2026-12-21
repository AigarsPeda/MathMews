import type { HomeRoomId } from '@/constants/home-rooms';

export function clampRoomCamera(x: number, y: number, scale: number, width: number, height: number) {
  'worklet';
  const maxX = (scale - 1) * width / 2, maxY = (scale - 1) * height / 2;
  return { x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)), scale };
}

/** Let the editor pan across any room area covered by its toolbar or dock. */
export function clampRoomEditingCamera(x: number, y: number, scale: number, width: number, height: number, overlap: number, toolbarHeight: number) {
  const camera = clampRoomCamera(x, y, scale, width, height);
  const visibleHeight = Math.max(1, height - overlap - toolbarHeight);
  const maxY = Math.max((scale - 1) * height / 2, (scale * width - visibleHeight) / 2, 0);
  return { ...camera, y: Math.max(-maxY, Math.min(maxY, y)) };
}

export function pinchRoomCamera(start: { x: number; y: number; scale: number; focalX: number; focalY: number }, factor: number, focalX: number, focalY: number, width: number, height: number) {
  'worklet';
  const scale = Math.max(1, Math.min(3, start.scale * factor));
  const ratio = scale / start.scale;
  return clampRoomCamera(focalX + (start.x - start.focalX) * ratio, focalY + (start.y - start.focalY) * ratio, scale, width, height);
}

/** Keep the room at the same zoom while centering it above the editing dock.
 * Saved coordinates and drag anchors must not change with the dock's height. */
export function roomEditingFrame(dockHeight: number, slotHeight: number, navigationHeight: number, toolbarHeight: number) {
  const overlap = Math.max(0, dockHeight - slotHeight - navigationHeight - 8);
  return { overlap, scale: 1, y: (toolbarHeight - overlap) / 2 };
}

export type CareView = { x: number; y: number; scale: number };
export const WIDE_VIEW: CareView = { x: 0, y: 0, scale: 1 };

/** A temporary camera inside the user's pan/zoom. Keep a fixed composition
 * through each bite instead of chasing the moving head. */
export function frameCatCare(width: number, height: number, size: number, manual: CareView,
  cat: { x: number; y: number }, bowl?: { x: number; y: number }): CareView {
  if (width <= 0 || height <= 0 || size <= 0) return WIDE_VIEW;
  const dx = bowl ? bowl.x - cat.x : 0;
  const dy = bowl ? bowl.y - cat.y : 0;
  const scale = Math.max(manual.scale, Math.min(bowl ? 5.5 : 6,
    width * .84 / (size + .75 * Math.abs(dx)), height * .80 / (size + .65 * Math.abs(dy))));
  const centerX = cat.x + .40 * dx;
  const centerY = cat.y + .35 * dy - (bowl ? .05 : .10) * size;
  const view = clampRoomCamera(-centerX * scale, -centerY * scale, scale, width, height);
  return { x: (view.x - manual.x) / manual.scale, y: (view.y - manual.y) / manual.scale,
    scale: scale / manual.scale };
}

export type ApartmentStop = { id: HomeRoomId; x: number; y: number };
export const APARTMENT_ZOOM = 1.08;
export const APARTMENT_PAN_DISTANCE = 2.5;

export function apartmentFrame(width: number, height: number) {
  'worklet';
  return { x: 0, y: -Math.min(.035 * width, .04 * height), scale: APARTMENT_ZOOM };
}

// The projected room centres form an irregular convex boundary. Find its
// outward-facing edges once per layout instead of testing every pair per move.
export function apartmentBoundary(stops: ApartmentStop[]) {
  const edges = [];
  for (const a of stops) for (const b of stops) {
    const vx = b.x - a.x, vy = b.y - a.y;
    if ((vx || vy) && stops.every(p => (p.x - a.x) * vy - (p.y - a.y) * vx <= .001)) {
      edges.push({ x: a.x, y: a.y, vx, vy, lengthSquared: vx * vx + vy * vy });
    }
  }
  return edges;
}

type Boundary = ReturnType<typeof apartmentBoundary>;

export function dragApartment(boundary: Boundary, dx: number, dy: number, padding = 0) {
  'worklet';
  let x = dx, y = dy, best = Infinity;
  for (const edge of boundary) {
    const px = dx - edge.x, py = dy - edge.y;
    if (px * edge.vy - py * edge.vx <= .001) continue;
    const t = Math.max(0, Math.min(1, (px * edge.vx + py * edge.vy) / edge.lengthSquared));
    const cx = edge.x + t * edge.vx, cy = edge.y + t * edge.vy;
    const distance = (dx - cx) ** 2 + (dy - cy) ** 2;
    if (distance < best) { best = distance; x = cx; y = cy; }
  }
  // Give an outward pull at a corner some visible travel. Only the live
  // drag gets this allowance. Release and overview stay inside the hull.
  if (padding && best < Infinity) {
    const t = Math.min(1, padding / Math.sqrt(best));
    return { x: x + (dx - x) * t, y: y + (dy - y) * t };
  }
  return { x, y };
}

// Expand the allowed camera centres from one fitted view to the hull of
// room centres. At normal zoom this is exactly the existing swipe boundary.
export function clampApartmentFrame(frame: CareView, fit: CareView, resting: CareView, boundary: Boundary): CareView {
  'worklet';
  if (frame.scale <= fit.scale) return fit;
  const t = Math.min(1, (frame.scale - fit.scale) / (resting.scale - fit.scale));
  const x = fit.x + (resting.x - fit.x) * t;
  const y = fit.y + (resting.y - fit.y) * t;
  const offset = dragApartment(boundary, (frame.x - x) / t, (frame.y - y) / t);
  return { x: x + offset.x * t, y: y + offset.y * t, scale: Math.min(resting.scale, frame.scale) };
}

export function nearestApartmentStop(stops: ApartmentStop[], x: number, y: number) {
  'worklet';
  let best = stops[0], distance = Infinity;
  for (const stop of stops) {
    const d = Math.hypot(x - stop.x, y - stop.y);
    if (d < distance) { distance = d; best = stop; }
  }
  return best;
}

type Point = { x: number; y: number };

// A pinch can start a drag off-centre. Pan back through that offset before
// counting travel in the opposite direction towards another room.
function remainingOffset(start: number, next: number) {
  'worklet';
  return Math.max(Math.min(0, start), Math.min(Math.max(0, start), next));
}

export function dragZoomedApartment(boundary: Boundary, frame: Point, start: { manualX: number; manualY: number },
  x: number, y: number, zoom: number, width: number, height: number, padding: number) {
  'worklet';
  // The lens moves in apartment coordinates. The detail transform is in
  // screen points and can reach beyond the outermost room centres.
  const anchorX = remainingOffset(start.manualX, x), anchorY = remainingOffset(start.manualY, y);
  const nextX = frame.x + (x - anchorX) / zoom, nextY = frame.y + (y - anchorY) / zoom;
  const offset = dragApartment(boundary, nextX, nextY);
  const manualX = anchorX + (nextX - offset.x) * zoom, manualY = anchorY + (nextY - offset.y) * zoom;
  const detail = clampRoomCamera(manualX, manualY, zoom, width, height);
  // Apply edge resistance only after exhausting the extra space in close-up.
  const lens = detail.x === manualX && detail.y === manualY ? offset : dragApartment(boundary,
    offset.x + (manualX - detail.x) / zoom, offset.y + (manualY - detail.y) / zoom, padding / zoom);
  return { lens, detail };
}

/** A lift after a pause can still carry the last nonzero native velocity.
 * Limit a flick by both viewport size and actual finger travel. */
export function apartmentCoast(width: number, distance: number, vx: number, vy: number, idleMs: number) {
  'worklet';
  const speed = Math.hypot(vx, vy);
  const freshness = Math.max(0, Math.min(1, (90 - idleMs) / 50));
  const travel = freshness * Math.min(width * .26, Math.max(0, distance - 10) * 1.15,
    Math.max(0, speed - width * .5) * .11);
  const seconds = travel / Math.max(1, speed);
  return { x: vx * seconds, y: vy * seconds };
}

export function apartmentRelease(stops: ApartmentStop[], width: number, end: Point, coast: Point, boundary: Boundary, zoom = 1) {
  'worklet';
  // The selected room stays at the local origin even after several short
  // drags or a re-grab halfway through a change of rooms.
  const from = nearestApartmentStop(stops, 0, 0);
  const here = nearestApartmentStop(stops, end.x, end.y);
  const distanceTo = (p: Point) => Math.hypot(p.x - end.x, p.y - end.y);
  // A fast swipe that already landed at another centre should not skip it.
  const landed = here.id !== from.id && distanceTo(here) < width * .16;
  const projected = landed ? here : dragApartment(boundary, end.x + coast.x, end.y + coast.y);
  const { x, y } = projected;
  const next = nearestApartmentStop(stops, x, y);
  // Require a slight lead across a midpoint on a slow drag. This also keeps
  // a few pixels of finger jitter from changing the room on release.
  const momentum = Math.min(1, Math.hypot(coast.x, coast.y) / Math.max(1, width * .18));
  const margin = width * .03 * (1 - momentum);
  const travel = Math.hypot(x, y);
  let destination = travel <= Math.hypot(x - next.x, y - next.y) + margin ? from : next;
  // Some neighbouring centres are more than a viewport apart. For a
  // deliberate centre-to-edge drag, look ahead along the drag direction
  // so reaching such a neighbour doesn't require a flick or a second pull.
  if (!landed && travel * zoom >= width * .4 && travel < width * .8) {
    const reach = width * .8 / travel;
    const ahead = nearestApartmentStop(stops, x * reach, y * reach);
    const along = x * ahead.x + y * ahead.y;
    // Stay within 20 degrees and don't add a screenful of motion in close-up.
    if (along > .94 * travel * Math.hypot(ahead.x, ahead.y) && distanceTo(ahead) * zoom <= width * .8) destination = ahead;
  }
  // Only tidy up small offsets. A deliberate look around the current room
  // can stop between centres and the next drag can continue from there.
  const target = destination.id === from.id && (zoom > 1 || travel > width * .06) ? projected : destination;
  const distance = distanceTo(target);
  const along = ((target.x - end.x) * coast.x + (target.y - end.y) * coast.y) / Math.max(1, distance);
  const glide = Math.max(0, Math.min(1, along / Math.max(1, width * .18)));
  const duration = distance < 1 ? 0 : Math.round(110 + Math.min(1, distance / Math.max(1, width * .5)) * 120 - 40 * glide);
  return { destination, target, duration, glide };
}
