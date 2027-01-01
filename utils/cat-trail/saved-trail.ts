import { HOME_ROOM_IDS, type HomeRoomId } from '@/constants/home-rooms';
import { apartmentOffset, translated } from '@/utils/apartment-world';
import { rotate } from '@/utils/native-room-physics';
import { catLandingPoints } from '@/utils/native-cat-shortcuts';
import { supportsCatSeat } from '@/utils/native-room-world';
import { FLOOR_Y, projectWorld, unprojectFloor, type Vec3 } from '@/utils/native-room-geometry';
import type { apartmentTrail, TrailDrawing, TrailWorlds } from '@/utils/cat-trail/apartment-trail';
import { trailRoom, type Ink } from '@/utils/cat-trail/drawn-trail';

// Save authored points in metres relative to the apartment. A run's
// approach, traffic detours and rendered camera coordinates are transient.
type Point = { at: Vec3; join?: true; pad?: { room: HomeRoomId; id: string; seat?: true; step?: Vec3 } };
export type SavedTrailRoute = { version: 1; points: Point[] };
type Course = ReturnType<typeof apartmentTrail>;

function isPoint(value: unknown): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && value.every(n => Number.isFinite(n) && Math.abs(n) < 50);
}

export function isSavedTrailRoute(value: unknown): value is SavedTrailRoute {
  const route = value as SavedTrailRoute | undefined;
  return route?.version === 1 && Array.isArray(route.points) && route.points.length >= 2 &&
    route.points.length <= 1024 && route.points.every(p =>
      isPoint(p?.at) &&
      (p.join === undefined || p.join === true) && (p.pad === undefined ? Math.abs(p.at[1]-FLOOR_Y) <= .01 :
        HOME_ROOM_IDS.includes(p.pad?.room) && typeof p.pad.id === 'string' && p.pad.id.length > 0 && p.pad.id.length <= 256 &&
        (p.pad.seat === undefined || p.pad.seat === true) && (p.pad.step === undefined || isPoint(p.pad.step))));
}

export function saveTrailRoute(course: Course, room: HomeRoomId, drawing: TrailDrawing): SavedTrailRoute {
  const offset = apartmentOffset(room);
  const finish = drawing.result.beats[0].native.path.at(-1)!;
  const points = drawing.points.map((p, i): Point => {
    // At lift-off the planner can resolve a floor touch to the top of a
    // cabinet. Save the actual landing, even if the raw touch had no ID.
    const end = i === drawing.points.length - 1;
    const at = !i ? course.start : end ? finish : unprojectFloor(p, p.surfaceY ?? FLOOR_Y, course.width);
    const point: Point = { at: translated(at, offset) };
    if (p.strokeStart) point.join = true;
    if (at[1] > FLOOR_Y + .01) point.pad = course.supportAt(at);
    return point;
  });
  return { version: 1, points };
}

export function readTrailRoute(rooms: TrailWorlds, room: HomeRoomId, route: SavedTrailRoute) {
  const width = rooms[room]?.width;
  if (!width || !isSavedTrailRoute(route)) return;
  const offset = apartmentOffset(room);
  const points: Ink[] = [];
  for (const { at, pad, join } of route.points) {
    let target = at;
    if (pad) {
      // The lamp may have moved since the editor opened. Use exactly
      // the same room snapshot as the new route, including fallen props.
      const world = rooms[pad.room];
      if (!world) return;
      const { map, perches } = trailRoom(world, pad.room === 'office');
      const object = map.world.objects.find(o => o.instanceId === pad.id);
      if (!object) return;
      let landing = pad.seat ? object.seat : perches.find(m => m.id === pad.id)?.at;
      if (pad.step) {
        const step = translated(rotate(pad.step, object.heading), object.position);
        landing = supportsCatSeat(object,step,map.world) ? step : catLandingPoints(object, map.world).find(p =>
          Math.hypot(p[0]-step[0],p[1]-step[1],p[2]-step[2]) < .001);
      }
      if (!landing) return;
      target = translated(landing, apartmentOffset(pad.room));
    } else if (Math.abs(at[1] - FLOOR_Y) > .01) return;
    const local = translated(target, offset, -1);
    points.push({ ...projectWorld(local, width), surfaceY: local[1],
      ...(pad && { id: pad.room === room ? pad.id : pad.room + ':' + pad.id, room: pad.room }),
      ...(join && { strokeStart: true }) });
  }
  const position = (p: Ink) => unprojectFloor(p, p.surfaceY ?? FLOOR_Y, width);
  return { points, start: position(points[0]), finish: position(points.at(-1)!) };
}
