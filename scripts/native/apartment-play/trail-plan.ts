import { clampRoomCamera } from '@/utils/room-camera';
import { catScreenPoint, projectWorld, type NativeRoomWorld } from '@/utils/native-room-world';
import { MAX_STOPS, movableStop, type Beat, type Stop } from '@/scripts/native/apartment-play/trail-route';

export { moveFurniture } from '@/scripts/native/apartment-play/trail-edit';
export { MAX_STOPS, movableStop, planTrail, type Beat } from '@/scripts/native/apartment-play/trail-route';

// Undo can remove an instance that is still in the saved sequence.
export function trailStops(ids: string[], available: Stop[]) {
  const stops: Stop[] = [];
  for (const id of ids) {
    const stop = available.find(item => item.id === id);
    if (!stop || (movableStop(stop) && stops.includes(stop))) continue;
    stops.push(stop);
    if (stops.length === MAX_STOPS) break;
  }
  return stops;
}

// Frame the whole movement, including the ball's exit, so the lens can
// ease between stops without tracking each paw or chasing the head bob.
export function trailFrame(world: NativeRoomWorld, beat?: Beat) {
  if (!beat?.native.path.length) return { x: 0, y: 0, scale: 1 };
  const points = beat.native.path.map(p => catScreenPoint(p, world));
  if (beat.native.sofaBallRoll) points.push(projectWorld(beat.native.sofaBallRoll.end, world.width));
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  const dx = Math.max(...xs) - x, dy = Math.max(...ys) - y;
  const scale = Math.max(1, Math.min(1.75, world.width / (Math.max(dx, dy) + .32 * world.width)));
  return clampRoomCamera(-(x + dx / 2) * scale, -(y + dy / 2) * scale, scale, world.width, world.width);
}
