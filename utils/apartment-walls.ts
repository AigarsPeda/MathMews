import { CUTAWAYS, FURNISHED, PANEL_CUTAWAYS, PLAN_ROOMS, type ApartmentFloor } from '@/constants/apartment-layout';
import { FLOOR_Y, projectWorld, unprojectFloor } from '@/utils/native-room-geometry';
import { APARTMENT_ZOOM } from '@/utils/room-camera';

// Wall axes are the normals of the left (X) and back (Z) walls.
export function hasApartmentWall(onlyWall: 0 | 2 | undefined, axis: 0 | 2) {
  'worklet';
  return onlyWall === undefined || onlyWall === axis;
}

// A floor hit behind the current room can be a tap on its wallpaper.
// Trace the sightline towards the camera up to the top of each wall.
export function behindRoomWall(room: typeof PLAN_ROOMS[number], x: number, z: number) {
  const reach = unprojectFloor(projectWorld([0, FLOOR_Y, 0], 1), 2.82, 1)[0];
  const left = x + FURNISHED / 2, back = z + FURNISHED / 2;
  return (hasApartmentWall(room.onlyWall, 2) && back < 0 && back >= -reach && left - back >= 0 && left - back <= room.wallSpans.back)
    || (hasApartmentWall(room.onlyWall, 0) && left < 0 && left >= -reach && back - left >= 0 && back - left <= room.wallSpans.left);
}

function ease(start: number, end: number, t: number) {
  'worklet';
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

// Use the same projected centres as dragApartment, in viewport widths.
export function cutawayStops(origin: ApartmentFloor, includeTrail = false) {
  const stops = PLAN_ROOMS.map(({ id, x, z }) => ({
    id, ...projectWorld([origin.x - x, .9, origin.z - z], APARTMENT_ZOOM),
  }));
  // Only the primary cuts own a stepped return or facade in the shell.
  const walls = [
    ...CUTAWAYS.filter(cut => includeTrail || cut.target !== 'trail')
      .map(cut => ({ ...cut, mesh: 'Cut-' + cut.target, alsoFrom: undefined })),
    ...PANEL_CUTAWAYS.map(cut => ({ ...cut, mesh: undefined, exterior: false })),
  ];
  return walls.map(cut => {
    // The recess facade moves only with the trail lens, never on a room swipe.
    if (cut.target === 'trail') return { ...cut, x: 0, y: 0, radius: 0, span: undefined };
    const target = stops.find(stop => stop.id === cut.target)!;
    // Keep each cut inside its own half of the distance to every neighbor.
    // A diagonal swipe past a room must not pull down an unrelated wall.
    const radius = .45 * Math.min(...stops.filter(stop => stop !== target)
      .map(stop => Math.hypot(target.x - stop.x, target.y - stop.y)));
    const end = stops.find(stop => stop.id === cut.alsoFrom);
    const span = end ? { id: end.id, x: end.x - target.x, y: end.y - target.y } : undefined;
    return { ...cut, x: target.x, y: target.y, radius, span };
  });
}

// Each panel, its trim and mounted items use a single animation.
export function cutawayForWall<T extends { room: string; side: string }>(
  cuts: readonly T[], room: ApartmentFloor['id'] | undefined, side: 'N' | 'E' | 'S' | 'W',
) {
  return cuts.find(cut => cut.room === room && cut.side === side);
}

export function cutawayProgress(distance: number, radius: number, reduceMotion: boolean) {
  'worklet';
  const t = distance / radius;
  return reduceMotion ? (t < .5 ? 0 : 1) : ease(.18, 1, t);
}

// Keep a shared wall down along the swipe between its two views. A diagonal
// passing through the dining area from another room must not trigger it.
export function wallProgressAt(cut: ReturnType<typeof cutawayStops>[number], x: number, y: number,
  focus: ApartmentFloor['id'] | undefined, reduceMotion: boolean, browsing = true) {
  'worklet';
  const span = cut.span;
  const lowered = focus === cut.target || (span && focus === span.id);
  if (!browsing) return lowered ? 0 : 1;
  let dx = x - cut.x, dy = y - cut.y;
  if (span && lowered) {
    const t = Math.max(0, Math.min(1, (dx * span.x + dy * span.y) / (span.x * span.x + span.y * span.y)));
    dx -= t * span.x;
    dy -= t * span.y;
  }
  const distance = Math.hypot(dx, dy);
  // Browsing can now stop between centres. Keep the selected room visible
  // during a short pan, then lift its wall near the halfway point.
  if (lowered) {
    const t = distance / cut.radius;
    return reduceMotion ? (t < 1 ? 0 : 1) : ease(.8, 1.2, t);
  }
  return cutawayProgress(distance, cut.radius, reduceMotion);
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
