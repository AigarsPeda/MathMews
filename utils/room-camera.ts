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

export function apartmentFrame(width: number, height: number) {
  'worklet';
  return { x: 0, y: -Math.min(.035 * width, .04 * height), scale: APARTMENT_ZOOM };
}

/** Bound a drag to the convex hull of the projected focus points. The
 * footprint has setbacks, so stops do not form horizontal or diagonal rows.
 * Inside a hull every line through the point has stops on both sides. */
export function dragApartment(stops: ApartmentStop[], dx: number, dy: number) {
  'worklet';
  let x = 0, y = 0, best = Infinity;
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i];
    for (let j = i + 1; j < stops.length; j++) {
      const vx = stops[j].x - a.x, vy = stops[j].y - a.y;
      const outside = (dx - a.x) * vy - (dy - a.y) * vx;
      if (Math.abs(outside) < .001) continue;
      let boundary = true;
      for (const b of stops) {
        if (((b.x - a.x) * vy - (b.y - a.y) * vx) * Math.sign(outside) > .001) {
          boundary = false;
          break;
        }
      }
      if (!boundary) continue;
      const t = Math.max(0, Math.min(1, ((dx - a.x) * vx + (dy - a.y) * vy) / (vx * vx + vy * vy)));
      const px = a.x + t * vx, py = a.y + t * vy;
      const distance = (dx - px) ** 2 + (dy - py) ** 2;
      if (distance < best) { best = distance; x = px; y = py; }
    }
  }
  return best === Infinity ? { x: dx, y: dy } : { x, y };
}

// Expand the allowed camera centres from one fitted view to the hull of
// room centres. At normal zoom this is exactly the existing swipe boundary.
export function clampApartmentFrame(frame: CareView, fit: CareView, resting: CareView, stops: ApartmentStop[]): CareView {
  'worklet';
  if (frame.scale <= fit.scale) return fit;
  const t = Math.min(1, (frame.scale - fit.scale) / (resting.scale - fit.scale));
  const x = fit.x + (resting.x - fit.x) * t;
  const y = fit.y + (resting.y - fit.y) * t;
  const offset = dragApartment(stops, (frame.x - x) / t, (frame.y - y) / t);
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
