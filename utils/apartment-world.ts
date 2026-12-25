import { APARTMENT_ZOOM, apartmentFrame, type CareView } from '@/utils/room-camera';
import { isFree } from '@/utils/native-room-collisions';
import { OUTLINE, PLAN_ROOMS } from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { projectWorld, type NativeTravel, type NativeRoomWorld, type NativeRoomObject, type Vec3 } from '@/utils/native-room-geometry';

// All renderers share this immutable origin. Moving the cat must never move
// the shell, weather, cutaway planes, lights or mounted furniture.
export const APARTMENT_ORIGIN: HomeRoomId = 'diningRoom';
const anchor = PLAN_ROOMS.find(room => room.id === APARTMENT_ORIGIN)!;

// Project both the slab and the highest wall trim. The live lens is local to
// the selected room until ApartmentViewport translates it to the common origin.
export function fitApartment(id: HomeRoomId, width: number, height: number) {
  const room = PLAN_ROOMS.find(r => r.id === id)!;
  const corners = OUTLINE.flatMap(([x, z]) => [-.3, 3].map(y =>
    projectWorld([x - room.x, y, z - room.z], width)));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  // Leave space for wall thickness and perspective at the near corners.
  const scale = .9 * Math.min(width / (right - left), height / (bottom - top));
  return { x: -(left + right) * scale / 2, y: -(top + bottom) * scale / 2, scale };
}

export function apartmentOffset(id: HomeRoomId): Vec3 {
  const room = PLAN_ROOMS.find(r => r.id === id)!;
  return [room.x - anchor.x, 0, room.z - anchor.z];
}

export function translated(p: Vec3, offset: Vec3, sign = 1): Vec3 {
  'worklet';
  return [p[0] + sign * offset[0], p[1], p[2] + sign * offset[2]];
}

// The activity scheduler and the cat rig work in local space. Only the
// moving props they drive need projecting into the apartment.
export function apartmentMotion(travel?: NativeTravel, offset?: Vec3): NativeTravel | undefined {
  if (!travel || !offset) return travel;
  const move = (point: Vec3) => translated(point, offset);
  const roll = travel.sofaBallRoll, chair = travel.rockingChair;
  return { ...travel, objectPath: travel.objectPath?.map(move),
    sofaBallRoll: roll && { ...roll, start: move(roll.start), edge: move(roll.edge), end: move(roll.end) },
    rockingChair: chair && { ...chair, pivot: move(chair.pivot), seat: move(chair.seat) } };
}

export function followJourney(from: HomeRoomId, travel: NativeTravel) {
  if (!travel.apartment || travel.path.length < 2) return;
  const origin = apartmentOffset(from), destination = apartmentOffset(travel.apartment);
  return { origin, destination, start: translated(travel.path[0], origin), end: translated(travel.path.at(-1)!, origin) };
}

// Interpolate the framing around the moving cat. At both ends the camera
// coincides exactly with the corresponding room stop, even on a curved route.
export function journeyFrame(route: NonNullable<ReturnType<typeof followJourney>>, position: Vec3,
  frame: { x: number; y: number; scale: number }, width: number) {
  'worklet';
  const { start, end, origin, destination } = route;
  const a = Math.hypot(position[0] - start[0], position[2] - start[2]);
  const b = Math.hypot(position[0] - end[0], position[2] - end[2]);
  const t = a / Math.max(.001, a + b);
  const x = start[0] - position[0] + (end[0] - start[0] - destination[0] + origin[0]) * t;
  const z = start[2] - position[2] + (end[2] - start[2] - destination[2] + origin[2]) * t;
  const pan = projectWorld([x, .9, z], width * frame.scale);
  return { x: frame.x + pan.x, y: frame.y + pan.y, scale: frame.scale };
}

type Frame = { x: number; y: number; scale: number };
export type ArrivalFrame = { from: Frame; to: Frame };

// The JS scheduler and the UI camera publish on different threads. Hold the
// last rendered arrival until the lens has actually left the departure stop.
export function apartmentFrameAt(lens: Frame, width: number, position: Vec3,
  route?: ReturnType<typeof followJourney>, held?: ArrivalFrame): { frame: Frame; held?: ArrivalFrame } {
  'worklet';
  if (route) {
    const source = projectWorld([-route.origin[0], .9, -route.origin[2]], width * lens.scale);
    // A drag or a new focus can arrive before the journey is retired.
    if (Math.abs(source.x - lens.x) < .5 && Math.abs(source.y - lens.y) <= width * .04) {
      const frame = journeyFrame(route, position, lens, width);
      const arrived = Math.hypot(position[0] - route.end[0], position[2] - route.end[2]) < .2;
      return { frame, held: arrived ? { from: lens, to: frame } : undefined };
    }
  }
  if (held && lens.scale === held.from.scale && Math.hypot(lens.x - held.from.x, lens.y - held.from.y) < .5)
    return { frame: held.to, held };
  return { frame: lens };
}

// Avoid ending a journey hidden behind an island or a high sofa. Test the
// sightline from the cat's chest towards the fixed isometric camera.
export function visibleHome(world: NativeRoomWorld): NativeRoomWorld {
  const { home, catScale, objects } = world;
  const visible = ([x, y, z]: Vec3) => !objects.some(o => {
    if (!o.solid) return false;
    const d = Math.max(0, o.min[0] - x, o.min[2] - z);
    return d < Math.min(o.max[0] - x, o.max[2] - z) && o.max[1] > y + .85 * catScale + d * .7625;
  });
  if (visible(home)) return world;
  for (let r = .15; r <= 5; r += .15) {
    for (let i = 0; i < 32; i++) {
      const a = Math.PI * (.25 + i / 16);
      const p: Vec3 = [home[0] + r * Math.cos(a), home[1], home[2] + r * Math.sin(a)];
      if (isFree(p, world) && visible(p)) return { ...world, home: p, homeAnchor: world.homeAnchor ?? home };
    }
  }
  return world;
}

export type ApartmentTarget = { room: HomeRoomId; id: string };
export type ApartmentObjects = {
  offset: Vec3;
  objects: NativeRoomObject[];
  targets: Map<string, ApartmentTarget>;
};

export function roomOffset(origin: HomeRoomId, target: HomeRoomId, width: number) {
  const a = PLAN_ROOMS.find(r => r.id === origin)!;
  const b = PLAN_ROOMS.find(r => r.id === target)!;
  return projectWorld([a.x - b.x, .9, a.z - b.z], width);
}

// A pan at a wider zoom need not snap, and a shop tap may beat the
// end of a snap animation. Read the actual lens once, at the user's tap.
export function decorationFocus(room: HomeRoomId, frame: CareView, width: number, height: number) {
  if (!width || !height || frame.scale > APARTMENT_ZOOM + .001
      || frame.scale <= fitApartment(room, width, height).scale + .001) return room;
  const resting = apartmentFrame(width, height);
  const x = frame.x, y = frame.y - resting.y * frame.scale / resting.scale;
  let distance = Math.hypot(x, y), result = room;
  for (const { id } of PLAN_ROOMS) {
    const stop = roomOffset(room, id, width * frame.scale);
    const delta = Math.hypot(x - stop.x, y - stop.y);
    if (delta < distance) { distance = delta; result = id; }
  }
  return result;
}

// Do not re-install furniture worklets in the other five rooms when the
// cat crosses a threshold. A new placement creates a new local object.
const projected = new WeakMap<NativeRoomObject, Map<string, NativeRoomObject>>();

// Retain the activity owner's local IDs. Qualify all other IDs, including
// repeated fixtures and toys, so picking resolves the correct room.
export function apartmentObjects(rooms: Partial<Record<HomeRoomId, NativeRoomWorld>>, origin: HomeRoomId): ApartmentObjects {
  const targets = new Map<string, ApartmentTarget>();
  const objects = PLAN_ROOMS.flatMap(room => {
    const offset = apartmentOffset(room.id);
    const move = (p: Vec3) => translated(p, offset);
    const box = (b: { min: Vec3; max: Vec3 }) => ({ ...b, min: move(b.min), max: move(b.max) });
    return (rooms[room.id]?.objects ?? []).map(object => {
      const id = object.instanceId;
      const instanceId = room.id === origin ? id : room.id + ':' + id;
      targets.set(instanceId, { room: room.id, id });
      const local = room.id === origin;
      const key = room.id + (local ? ':local' : ':remote');
      let variants = projected.get(object);
      const cached = variants?.get(key);
      if (cached) return cached;
      const result = {
        ...object, ...box(object), instanceId, position: move(object.position), apartmentTarget: targets.get(instanceId),
        seat: object.seat && move(object.seat),
        supportId: local ? object.supportId : object.supportId && room.id + ':' + object.supportId,
        leaves: object.leaves?.map(move), collisionBoxes: object.collisionBoxes?.map(box),
        interactionBoxes: object.interactionBoxes?.map(box),
        ...(local ? {} : { movable: false, collidable: false }),
      };
      if (!variants) projected.set(object, variants = new Map());
      variants.set(key, result);
      return result;
    });
  });
  targets.set('cat', { room: origin, id: 'cat' });
  return { objects, targets, offset: apartmentOffset(origin) };
}
