import { CUTAWAYS, PLAN_ROOMS, type ApartmentFloor } from '@/constants/apartment-layout';
import { projectWorld } from '@/utils/native-room-geometry';
import { APARTMENT_ZOOM } from '@/utils/room-camera';

// Wall axes are the normals of the left (X) and back (Z) walls.
export function hasApartmentWall(onlyWall: 0 | 2 | undefined, axis: 0 | 2) {
  'worklet';
  return onlyWall === undefined || onlyWall === axis;
}

function ease(start: number, end: number, t: number) {
  'worklet';
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

// Use the same projected centres as dragApartment. Distances are in viewport
// widths so either preloaded scene shows the same cut at the snap point.
export function cutawayStops(origin: ApartmentFloor) {
  const stops = PLAN_ROOMS.map(({ id, x, z }) => ({
    id, ...projectWorld([origin.x - x, .9, origin.z - z], APARTMENT_ZOOM),
  }));
  return CUTAWAYS.map(cut => {
    const target = stops.find(stop => stop.id === cut.target)!;
    // Keep each cut inside its own half of the distance to every neighbor.
    // A diagonal swipe past a room must not pull down an unrelated wall.
    const radius = .45 * Math.min(...stops.filter(stop => stop !== target)
      .map(stop => Math.hypot(target.x - stop.x, target.y - stop.y)));
    return { ...cut, x: target.x, y: target.y, radius };
  });
}

export function cutawayProgress(distance: number, radius: number, reduceMotion: boolean) {
  'worklet';
  const t = distance / radius;
  return reduceMotion ? (t < .5 ? 0 : 1) : ease(.18, 1, t);
}

export function wallHeight(progress: number, axis: 0 | 2) {
  'worklet';
  return .025 + .975 * (axis === 2 ? ease(0, .66, progress) : ease(.09, .75, progress));
}

export function mountedScale(progress: number, axis: 0 | 2, height: number) {
  'worklet';
  const start = (axis === 2 ? .18 : .27) + .42 * Math.min(1, Math.max(0, height / 2.74));
  return Math.max(.001, ease(start, start + .29, progress));
}

export function corniceScale(progress: number) {
  'worklet';
  return Math.max(.001, ease(.74, 1, progress));
}
