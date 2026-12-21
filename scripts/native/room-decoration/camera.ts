import { bounds, clamp, modular, type Item, type Position } from '@/scripts/native/room-decoration/furniture';

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Camera = { yaw: number; pitch: number; zoom: number; pan: Point };
export const home: Camera = { yaw: .60, pitch: .62, zoom: 1, pan: { x: 0, y: 0 } };
export const overhead: Camera = { ...home, yaw: 0, pitch: Math.PI / 2 };

export function frame(size: Size, camera: Camera) {
  const { yaw, pitch, zoom, pan } = camera;
  const top = pitch === Math.PI / 2;
  const { width, height } = size;
  const scale = Math.min(width / (top ? 5.55 : 7.55), height / (top ? 5.55 : 7)) * zoom;
  return { c: Math.cos(yaw), s: Math.sin(yaw), v: Math.cos(pitch), u: Math.sin(pitch),
    scale, width, height, x: width / 2 + pan.x, y: height / 2 + pan.y + (top ? 0 : .92 * scale) };
}
export type Frame = ReturnType<typeof frame>;

// The selection outline, the finger ray and Filament share the same orthographic basis.
export function project(f: Frame, x: number, z: number, height = 0): Point {
  return { x: f.x + f.scale * (f.c * x - f.s * z),
    y: f.y + f.scale * (f.u * (f.s * x + f.c * z) - f.v * height) };
}
export function floor(f: Frame, point: Point): Position {
  const right = (point.x - f.x) / f.scale, forward = (point.y - f.y) / (f.scale * f.u);
  return { x: right * f.c + forward * f.s, z: -right * f.s + forward * f.c };
}

// Pan only when an addition would be clipped. Keep the chosen angle and zoom.
export function reveal(camera: Camera, size: Size, item: Item): Camera {
  const f = frame(size, camera);
  const { dx, dz, h } = bounds(item);
  const p = project(f, item.x, item.z, h / 2);
  const marginX = (Math.abs(f.c) * dx + Math.abs(f.s) * dz) * f.scale + 6;
  const marginY = ((Math.abs(f.s) * dx + Math.abs(f.c) * dz) * f.u + f.v * h / 2) * f.scale + 6;
  if (p.x >= marginX && p.x <= size.width - marginX && p.y >= marginY && p.y <= size.height - marginY) return camera;
  return { ...camera, pan: { x: camera.pan.x + size.width / 2 - p.x, y: camera.pan.y + size.height / 2 - p.y } };
}

function intersection(items: Item[], f: Frame, point: Point) {
  const origin = floor(f, point);
  const vx = f.s * f.v / f.u, vz = f.c * f.v / f.u;
  let hit: Item | undefined, nearest = -Infinity;
  for (const item of items) {
    const { dx, dz, h } = bounds(item);
    // Walk the ray from the floor towards the viewer. Keep the highest intersection.
    let low = 0, high = h;
    for (const [offset, radius, slope] of [[item.x - origin.x, dx, vx], [item.z - origin.z, dz, vz]]) {
      if (Math.abs(slope) < 1e-6) {
        if (Math.abs(offset) > radius) high = -1;
      } else {
        const a = (offset - radius) / slope, b = (offset + radius) / slope;
        low = Math.max(low, Math.min(a, b));
        high = Math.min(high, Math.max(a, b));
      }
    }
    if (high >= low && high > nearest) {
      nearest = high;
      hit = item;
    }
  }
  if (hit) return { hit, x: origin.x + nearest * vx, z: origin.z + nearest * vz };
}

export function pick(items: Item[], f: Frame, point: Point) {
  return intersection(items, f, point)?.hit;
}

export function dragTarget(items: Item[], f: Frame, moving: Item, start: Point, finger: Point): Position {
  // A fridge handle can be well above the countertop. Aim at the surface under
  // the finger, while preserving the original grab offset in open space.
  if (modular(moving.kind)) {
    const contact = intersection(items, f, finger);
    if (contact && contact.hit.id !== moving.id && modular(contact.hit.kind)) {
      return contact.hit.turn % 2 ? { x: contact.hit.x, z: contact.z } : { x: contact.x, z: contact.hit.z };
    }
  }
  const a = floor(f, start), b = floor(f, finger);
  return { x: moving.x + b.x - a.x, z: moving.z + b.z - a.z };
}

export function pinch(a: Point, b: Point) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
}
export function zoomCamera(camera: Camera, size: Size, from: ReturnType<typeof pinch>, to: ReturnType<typeof pinch>) {
  const zoom = clamp(camera.zoom * to.distance / from.distance, .8, 3.5);
  const offset = (center: number, pan: number, start: number, end: number) =>
    clamp(end - center - (start - center - pan) * zoom / camera.zoom, -center * zoom, center * zoom);
  return { ...camera, zoom, pan: {
    x: offset(size.width / 2, camera.pan.x, from.x, to.x),
    y: offset(size.height / 2, camera.pan.y, from.y, to.y),
  } };
}
