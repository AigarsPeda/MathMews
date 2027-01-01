import { APARTMENT_ZOOM, apartmentBoundary, apartmentFrame, clampApartmentFrame, type ApartmentStop, type CareView } from '@/utils/room-camera';
import { isFree } from '@/utils/native-room-collisions';
import { APARTMENT_WALL_BOUNDS, CUTAWAYS, FURNISHED, KIDS_CABINET, NORTH, OUTLINE, PARTITIONS, PLAN_ROOMS, RETURNS, WEST } from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { elevation, FLOOR_Y, projectWorld, ROOM_SPAN, topElevation, type NativeTravel, type NativeRoomWorld, type NativeRoomObject, type Vec3 } from '@/utils/native-room-geometry';

// All renderers share this immutable origin. Moving the cat must never move
// the shell, weather, cutaway planes, lights or mounted furniture.
export const APARTMENT_ORIGIN: HomeRoomId = 'diningRoom';
const anchor = PLAN_ROOMS.find(room => room.id === APARTMENT_ORIGIN)!;
// Keep each 23 cm wide span separate so doorways stay open.
const wallSpan = ([x, z, endX, endZ]: number[]) => [
  Math.min(x, endX) - anchor.x - .115, Math.min(z, endZ) - anchor.z - .115,
  Math.max(x, endX) - anchor.x + .115, Math.max(z, endZ) - anchor.z + .115, 1.216,
];
// The exterior panels retract, leaving the 33 cm wide cap at 29 cm.
// Only edges facing the +X,+Z camera can hide a passing cat.
const trailPanel = CUTAWAYS.find(cut => cut.target === 'trail');
const recess = PLAN_ROOMS.find(room => room.id === trailPanel?.room);
const sills = (chasing: boolean) => OUTLINE.flatMap(([x,z],i) => {
  const [u,v] = OUTLINE[(i+1)%OUTLINE.length];
  if (v <= z && u >= x) return [];
  // The adjoining cap folds down with the partitions. The bronze strip
  // underneath it stays fixed and is slightly taller than the folded cap.
  const lowered = chasing && u === recess?.left && v === recess.top;
  return [Math.min(x,u)-anchor.x-.165, Math.min(z,v)-anchor.z-.165,
    Math.max(x,u)-anchor.x+.165, Math.max(z,v)-anchor.z+.165, lowered ? .087 : .29];
});
// Playback lowers the panels, so the stepped returns stand at full height
// at the inside corners. Match the risers built in scripts/3d/apartment.py.
const steps = CUTAWAYS.flatMap(({ target, room, side, ...cut }) => {
  if ('exterior' in cut) return [];
  const a = PLAN_ROOMS.find(({ id }) => id === room)!, b = PLAN_ROOMS.find(({ id }) => id === target)!;
  const x = a.x - FURNISHED / 2, z = a.z - FURNISHED / 2;
  const overhang = Math.max(0, Math.abs(x - b.left - z + b.top) - FURNISHED);
  let start = 0;
  return [[.34, 2.797], [.72, 2.257], [1.1, 1.737]].flatMap(([distance, top]) => {
    const from = start, to = start = distance + overhang;
    const [left, back, right, front] = side === 'W' ? [-.118, from, .118, to] : [from, -.118, to, .118];
    return [x+left-anchor.x, z+back-anchor.z, x+right-anchor.x, z+front-anchor.z, top];
  });
});
// The door linings are 14 cm higher and slightly deeper than the walls.
const posts = PLAN_ROOMS.flatMap(({ door }) => door ? [-.593, .593].flatMap(offset => {
  const x = door.x - anchor.x + (door.vertical ? 0 : offset), z = door.z - anchor.z + (door.vertical ? offset : 0);
  const [u, v] = door.vertical ? [.135, .058] : [.058, .135];
  return [x-u, z-v, x+u, z+v, 1.355];
}) : []);
// The fitted cabinet shares the retractable shell mesh. Its footprint
// still blocks the route even when the camera can see over the top.
const partitions = PARTITIONS.flatMap(wallSpan).concat(steps, posts,
  KIDS_CABINET[0]-anchor.x, KIDS_CABINET[1]-anchor.z, KIDS_CABINET[2]-anchor.x, KIDS_CABINET[3]-anchor.z, .832);
const fixedBase = RETURNS.flatMap(wallSpan);
export const APARTMENT_LOW_WALLS = partitions.concat(fixedBase, sills(false));
// At an inside corner the trim of a neighbouring room can cross the
// sightline. The chase panel folds down with its sill about the floor.
const facadeBounds = (chasing: boolean) => OUTLINE.flatMap(([x,z],i) => {
  const [u,v] = OUTLINE[(i+1)%OUTLINE.length];
  if (!(u > x && z > NORTH || v < z && x > WEST)) return [];
  const cut = CUTAWAYS.find(cut => cut.exterior && PLAN_ROOMS.some(room =>
    room.id === cut.room && room.x-FURNISHED/2 === x && room.z-FURNISHED/2 === z));
  if (cut && cut.target !== 'trail') return [];
  if (cut && chasing) return [x-anchor.x-.165, v-anchor.z-.165, u-anchor.x+.165, z-anchor.z+.165,
    FLOOR_Y + (2.823 - FLOOR_Y) * .025];
  // A fixed left panel can continue along the partition beyond
  // the exterior corner. Match the span used by useApartmentWalls.
  const panel = v < z && PLAN_ROOMS.find(room => room.x-FURNISHED/2 === x &&
    room.z-FURNISHED/2 === v && room.onlyWall !== 2);
  const end = panel ? Math.max(z, v + panel.wallSpans.left) : z;
  return [x-anchor.x-.158, v-anchor.z-.158, u-anchor.x+.158, end-anchor.z+.158, 2.823];
});
export const APARTMENT_CAMERA_WALLS = APARTMENT_LOW_WALLS.concat(facadeBounds(false));
// Only the visual shell retracts. Navigation and dust keep the full footprint.
// Keep the edge readable, but below the sightline to a resting pad
// 9 cm behind the partition at the ordinary side angle.
export const TRAIL_WALL_SCALE = .055;
export const TRAIL_CAMERA_WALLS = partitions.map((v, i) =>
  i % 5 === 4 ? FLOOR_Y + (v - FLOOR_Y) * TRAIL_WALL_SCALE : v).concat(fixedBase, sills(true), facadeBounds(true));
// The cutaway also leaves an opaque lip along the exterior outline.
export const APARTMENT_DUST_WALLS = APARTMENT_WALL_BOUNDS.flatMap(wallSpan);
// Door centres in the same scene coordinates as the household and the cat.
export const APARTMENT_DOORS: Vec3[] = PLAN_ROOMS.flatMap(({ door }) => door
  ? [[door.x - anchor.x, 0, door.z - anchor.z] as Vec3] : []);

// Index of the normal in the same order as APARTMENT_DOORS.
export const DOOR_AXES = PLAN_ROOMS.flatMap(({ door }) => door ? [door.vertical ? 0 : 2] : []);

// Project both the slab and the highest wall trim. The live lens is local to
// the selected room until ApartmentViewport translates it to the common origin.
export function fitApartment(id: HomeRoomId, width: number, height: number, topDown = false) {
  const room = PLAN_ROOMS.find(r => r.id === id)!;
  const corners = OUTLINE.flatMap(([x, z]) => [-.3, 3].map(y =>
    projectWorld([x - room.x, y, z - room.z], width, topDown)));
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  // Leave space for wall thickness and perspective at the near corners.
  const scale = .9 * Math.min(width / (right - left), height / (bottom - top));
  return { x: -(left + right) * scale / 2, y: -(top + bottom) * scale / 2, scale };
}

// A fitted overview stays fitted. At intermediate zoom preserve the room
// under the lens, limiting the pan only at the new edge of the floor plan.
export function switchApartmentView(id: HomeRoomId, frame: CareView, width: number, height: number,
  topDown: boolean, fit: CareView, stops: ApartmentStop[]) {
  const resting = apartmentFrame(width, height);
  if (frame.scale > resting.scale + .001) return frame;
  if (frame.scale <= fitApartment(id, width, height, !topDown).scale + .001) return fit;
  const ground = resting.y * frame.scale / resting.scale;
  const ratio = topDown ? topElevation / elevation : elevation / topElevation;
  const y = ground + (frame.y - ground) * ratio;
  return clampApartmentFrame({ ...frame, y }, fit, resting, apartmentBoundary(stops));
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

// Keep the paws readable without breathing in and out on each landing.
// The drawing lens and the room's normal zoom stay independent.
export const TRAIL_ZOOM = 1.5;
// On repeated floor turns, keep the paws and the skid readable at phone
// size. Hold one magnification until the player returns to drawing.
// In landscape, keep the same vertical room for the tail as on a
// portrait phone. A loop can reverse before the camera catches up.
function loopZoom(width: number, height: number) {
  'worklet';
  // Keep 1.2 m for the full pose plus up to .28 m of tracking lag
  // inside 49% of the shorter viewport dimension on either side.
  return Math.max(TRAIL_ZOOM, 2.45 * Math.min(1, height / width));
}

function chaseFrame(x: number, z: number, width: number, height: number, zoom: number): Frame {
  'worklet';
  const pan = projectWorld([-x, .9, -z], width * zoom);
  const ground = apartmentFrame(width, height).y * zoom / APARTMENT_ZOOM;
  return { x: pan.x, y: pan.y + ground, scale: zoom };
}

// The running duration bounds the zoom on a short stroke. Only this number
// crosses to the render thread, even for a route with thousands of points.
export type TrailCameraPhase = number | 'finished' | 'drawing';
export type TrailCamera = {
  frame: Frame;
  drawing: Frame;
  exit?: { from: Frame; target?: Frame; elapsed: number; ease: number };
  width: number; height: number;
  x: number; z: number;
  sampleX: number; sampleZ: number;
  strideX: number; strideZ: number;
  bend?: number;
  leadX?: number; leadZ?: number;
  awayStride?: number;
  departure?: number;
  closeLoop?: boolean;
  progress: number;
  finished: boolean;
};

// Keep the entry angle on an interrupted zoom. Closing then lowers the
// camera from precisely that pose, even if the room lens arrives late.
export function trailCameraLift(trail?: TrailCamera) {
  'worklet';
  if (!trail) return 0;
  const t = trail.progress;
  return t * t * (3 - 2 * t) * (1 - (trail.exit?.ease ?? 0));
}

function sameFrame(a: Frame, b: Frame) {
  'worklet';
  return a.x === b.x && a.y === b.y && a.scale === b.scale;
}

function blendFrame(from: Frame, to: Frame, t: number): Frame {
  'worklet';
  return {
    x: (1 - t) * from.x + t * to.x,
    y: (1 - t) * from.y + t * to.y,
    scale: (1 - t) * from.scale + t * to.scale,
  };
}

// Follow the floor under the cat, independently of jump height, doorways and
// route endpoints. Only the brief push in uses the drawing lens.
export function trailCameraAt(prior: TrailCamera | undefined, phase: TrailCameraPhase | undefined,
  lens: Frame, position: Vec3, width: number, height: number, seconds: number, reduceMotion: boolean, closeLoop = false): TrailCamera | undefined {
  'worklet';
  if (phase === 'drawing') return;
  const dt = Math.min(1 / 15, Math.max(0, seconds));
  if (phase === undefined) {
    if (!prior || reduceMotion || prior.width !== width || prior.height !== height) return;
    const exit = prior.exit;
    // Once the room lens arrives, a pan or pinch takes over immediately.
    if (exit?.target && !sameFrame(exit.target, lens)) return;
    const from = exit?.from ?? prior.frame;
    const elapsed = (exit?.elapsed ?? 0) + dt;
    // React can retire the trail before the UI thread publishes the room.
    // Never start pulling back toward the old drawing overview in that gap.
    if (!exit?.target && sameFrame(prior.drawing, lens) && (!exit || elapsed <= .05))
      return { ...prior, exit: { from, elapsed, ease: 0 } };
    const time = exit && !exit.target ? elapsed - Math.min(.05, exit.elapsed) : elapsed;
    // Match the room's pitch transition so the pan and tilt settle together.
    const duration = .15;
    if (time >= duration - 1e-9) return;
    const t = time / duration;
    const ease = t * t * (3 - 2 * t);
    return { ...prior, frame: blendFrame(from, lens, ease), exit: { from, target: lens, elapsed: time, ease } };
  }
  // Fast Refresh can leave a retained flag camera from an older
  // worklet. Never pass a stale or non-finite centre on to Filament.
  if (prior && (prior.exit || !Number.isFinite(prior.strideX) || !Number.isFinite(prior.strideZ) ||
      !Number.isFinite(prior.x) || !Number.isFinite(prior.z))) prior = undefined;
  const finished = phase === 'finished';
  // A replay or a switch to the overhead lens can change the requested
  // magnification after the push-in. Begin at the last displayed scale.
  const goal = closeLoop && !reduceMotion ? loopZoom(width, height) : TRAIL_ZOOM;
  const zoom = prior?.progress === 1 && !reduceMotion
    ? Math.max(prior.frame.scale-dt, Math.min(prior.frame.scale+dt, goal)) : goal;
  // The actor can return to idle while the result is still showing. Hold
  // the last rendered view, including the small amount of trailing space.
  // Reduced motion can publish the final position and completion together.
  if (finished && prior && (prior.finished || !reduceMotion)) {
    if (prior.width === width && prior.height === height)
      return prior.finished ? prior : { ...prior, finished };
    const frame = chaseFrame(prior.x+(prior.leadX ?? 0), prior.z+(prior.leadZ ?? 0), width, height, prior.frame.scale);
    return { ...prior, width, height, frame, finished };
  }
  // Replay starts at the flag. Keep the tracking lens through the
  // connector to the start, even when the drawing was an overview.
  const previous = prior;
  const sampleX = position[0], sampleZ = position[2];
  let x = sampleX, z = sampleZ, strideX = x, strideZ = z;
  let awayStride = 0, departure = 0;
  let bend = 0, leadX = 0, leadZ = 0;
  if (previous && !reduceMotion) {
    // Keep an independent stride estimate for the obstruction rays.
    // A speed-limited pan can still be catching up after a reversal.
    const time = dt / .095;
    const decay = Math.exp(-time);
    const lag = time > 0 ? (1 - decay) / time : 1;
    strideX += decay * (previous.strideX - previous.sampleX) - lag * (sampleX - previous.sampleX);
    strideZ += decay * (previous.strideZ - previous.sampleZ) - lag * (sampleZ - previous.sampleZ);

    // On repeated floor loops compare the new step with the smoothed
    // stride. This gives the side camera warning before a crossing.
    if (closeLoop || previous.leadX || previous.leadZ) {
      const vx = previous.sampleX-previous.strideX, vz = previous.sampleZ-previous.strideZ;
      const mx = sampleX-previous.sampleX, mz = sampleZ-previous.sampleZ;
      const angle = Math.atan2(vz*mx-vx*mz, Math.max(.00001,vx*mx+vz*mz));
      const priorBend = previous.bend ?? 0;
      bend = priorBend + (angle-priorBend)*(1-Math.exp(-dt/.055));
      // Leave space in front of the runner without changing the pursuit
      // used for obstacle checks. Ease the offset away as the cat stops.
      const weight = 1-Math.exp(-dt/.085);
      // Let the cat move away from the flag before looking ahead.
      // Measure the first stride in metres so waiting for a clear lane
      // cannot consume it. Keep the obstruction rays on the real stride.
      departure = closeLoop ? Math.max(0, (previous.finished ? .95 : previous.departure ?? 0) - Math.hypot(mx,mz)) : 0;
      const hold = Math.min(1,departure/.70);
      const amount = closeLoop ? (1 - 1.8*hold*hold*(3-2*hold)) *
        Math.min(1.05,.34/Math.max(.001,Math.hypot(sampleX-strideX,sampleZ-strideZ))) : 0;
      leadX = (previous.leadX ?? 0)*(1-weight) + (sampleX-strideX)*amount*weight;
      leadZ = (previous.leadZ ?? 0)*(1-weight) + (sampleZ-strideZ)*amount*weight;
    }

    // On a sustained stride away from the viewer the tail can hide
    // all four feet. Open the view gently, ignoring brief reversals
    // and slow foot adjustments. Keep the floor axes fixed.
    const dxAway = strideX - sampleX, dzAway = strideZ - sampleZ;
    const distance = Math.hypot(dxAway, dzAway);
    const away = (dxAway + dzAway) * Math.SQRT1_2 / Math.max(.001, distance);
    const weightAway = Math.max(0, Math.min(1, (away-.67)/.14, (distance-.14)/.07));
    const from = previous.awayStride ?? 0;
    awayStride = from + (weightAway-from) * (1-Math.exp(-dt/.42));

    // Cap world travel at the normal lens’s 42% screen pan. Allow
    // catch-up on long straights once the cat is a body length ahead.
    // Subdivide the changing limit for consistent low-FPS reversals.
    const count = Math.max(1, Math.ceil(dt * 120 - 1e-6)), step = dt / count;
    const t = step / .045, weight = 1 - Math.exp(-t);
    const lead = t > 0 ? 1 - weight / t : 0;
    const dx = (sampleX - previous.sampleX) / count, dz = (sampleZ - previous.sampleZ) / count;
    x = previous.x;
    z = previous.z;
    for (let i=0; i<count; i++) {
      const gapX = previous.sampleX + i*dx - x, gapZ = previous.sampleZ + i*dz - z;
      const panX = gapX*weight + dx*lead, panZ = gapZ*weight + dz*lead;
      const length = Math.hypot(panX-panZ, (panX+panZ)*elevation)*Math.SQRT1_2;
      const catchUp = Math.max(0, Math.hypot(gapX,gapZ)-.265)*32;
      const limit = (.419*ROOM_SPAN/TRAIL_ZOOM + catchUp)*step;
      const fraction = length > limit ? limit/length : 1;
      x += panX*fraction;
      z += panZ*fraction;
    }
  }
  const progress = reduceMotion || finished ? 1
    : Math.min(1, (previous?.progress ?? 0) + dt / Math.max(.15, Math.min(.45, phase * .9)));
  const t = progress * progress * (3 - 2 * progress);
  // Ease the relative magnification. Starting at the apartment overview,
  // a linear change in scale spends most of the zoom on the first frames.
  // Use the same fraction for the projected pan to keep the cat in view.
  const ratio = zoom / lens.scale;
  const blend = t > 0 && t < 1 && ratio > 1.01 ? (ratio ** t - 1) / (ratio - 1) : t;
  const frame = blendFrame(lens, chaseFrame(x+leadX, z+leadZ, width, height, zoom), blend);
  return { frame, drawing: lens, width, height, x, z, sampleX, sampleZ, strideX, strideZ, bend, leadX, leadZ, awayStride, departure, progress, finished, closeLoop: closeLoop && !reduceMotion };
}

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

export function roomOffset(origin: HomeRoomId, target: HomeRoomId, width: number, topDown = false) {
  const a = PLAN_ROOMS.find(r => r.id === origin)!;
  const b = PLAN_ROOMS.find(r => r.id === target)!;
  return projectWorld([a.x - b.x, .9, a.z - b.z], width, topDown);
}

// A pan at a wider zoom need not snap, and a shop tap may beat the
// end of a snap animation. Read the actual lens once, at the user's tap.
export function decorationFocus(room: HomeRoomId, frame: CareView, width: number, height: number, topDown = false) {
  if (!width || !height || frame.scale > APARTMENT_ZOOM + .001
      || frame.scale <= fitApartment(room, width, height, topDown).scale + .001) return room;
  const resting = apartmentFrame(width, height);
  const x = frame.x, y = frame.y - resting.y * frame.scale / resting.scale;
  let distance = Math.hypot(x, y), result = room;
  for (const { id } of PLAN_ROOMS) {
    const stop = roomOffset(room, id, width * frame.scale, topDown);
    const delta = Math.hypot(x - stop.x, y - stop.y);
    if (delta < distance) { distance = delta; result = id; }
  }
  return result;
}

// Do not re-install furniture worklets in the other five rooms when the
// cat crosses a threshold. A new placement creates a new local object.
const projected = new WeakMap<NativeRoomObject, Map<string, NativeRoomObject>>();

// A household grid and its room colliders describe the same placement.
// Keep the original local collision shapes on JS, outside the render payload.
const layouts = new WeakMap<NativeRoomObject[], Partial<Record<HomeRoomId, NativeRoomWorld>>>();
export function apartmentRoomsFor(objects: NativeRoomObject[]) {
  return layouts.get(objects);
}

// Changing the cat's room rekeys pick targets and movable props, but
// leaves every collider in place. Only use this view for geometry that
// doesn't depend on the local IDs or on which room owns the physics.
const geometry = new WeakMap<Partial<Record<HomeRoomId, NativeRoomWorld>>, NativeRoomObject[]>();
export function apartmentGeometry(objects: NativeRoomObject[]) {
  const rooms = layouts.get(objects);
  if (!rooms) return objects;
  const previous = geometry.get(rooms);
  if (previous) return previous;
  geometry.set(rooms, objects);
  return objects;
}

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
  layouts.set(objects, rooms);
  targets.set('cat', { room: origin, id: 'cat' });
  return { objects, targets, offset: apartmentOffset(origin) };
}
