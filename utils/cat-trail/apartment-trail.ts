import { PLAN_ROOMS } from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { fitApartment, roomOffset } from '@/utils/apartment-world';
import { apartmentRoomAt } from '@/utils/home-apartment';
import { apartmentBoundary, dragApartment } from '@/utils/room-camera';
import { apartmentGroundY, ROOM_CAMERA_DISTANCE, ROOM_CAMERA_EYE, ROOM_CAMERA_TARGET, sideFrameY } from '@/utils/native-room-camera';
import { FLOOR_Y, projectWorld, ROOM_SPAN, topElevation, topVertical, unprojectFloor, vertical, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { clearOfFurniture, inRoomFloor, isFree } from '@/utils/native-room-collisions';
import { closestMarker, compactStroke, drawTrail, markerPosition, snapChairEndpoint, straightApproach, trailRoom, type Ink, type TrailResult } from '@/utils/cat-trail/drawn-trail';
import { nearestFree } from '@/utils/native-room-navigation';
import { trailLandings } from '@/utils/cat-trail/ledge';
import { createApartmentRoute, overviewStroke } from '@/utils/cat-trail/apartment-route';
import { chairPassages } from '@/utils/cat-trail/underpass';
import { furnitureCrossings, type CrossingPad } from '@/utils/cat-trail/furniture-crossing';

export type TrailDrawing = { points: Ink[]; result: TrailResult; detour?: boolean };
export type TrailWorlds = Partial<Record<HomeRoomId, NativeRoomWorld>>;
const slot = (room: HomeRoomId) => PLAN_ROOMS.find(place => place.id === room)!;

// Face the first playable stride while the player is still looking at
// the preview. Keep the actual landing heading on elevated supports.
export function trailStartHeading(drawing?: TrailDrawing) {
  const result = drawing?.result;
  if (!result || result.blocked !== undefined) return;
  const leg = result.beats[0]?.native.legs?.[0];
  if (!leg || leg.kind !== 'walk' || leg.supportId || leg.animation || leg.turnDuration) return;
  const start = leg.path[0];
  if (!start || Math.abs(start[1]-FLOOR_Y) >= .04) return;
  for (const p of leg.path) {
    const x = p[0]-start[0], z = p[2]-start[2];
    if (Math.hypot(x,z) > .01) return Math.atan2(x,z);
  }
}

// Measure against the actual stroke. A detour can stay inside the
// bounding box of an L-shaped line while missing both arms by a room.
function wideDetour(stroke: Ink[], route: Ink[], show: (p: Ink) => Ink, radius: number, previous?: Ink[]) {
  let start = 0;
  if (previous?.length) {
    // The approach can be rounded differently on extension. Skip the
    // common prefix, then locate the old flag in the new preview.
    while (start + 1 < previous.length && start + 1 < route.length &&
      route[start].x === previous[start].x && route[start].y === previous[start].y) start++;
    let nearest = Infinity;
    for (let i = start; i < route.length; i++) {
      const d = (route[i].x - stroke[0].x)**2 + (route[i].y - stroke[0].y)**2;
      if (d < nearest) { nearest = d; start = i; }
      if (nearest < .0001) break;
    }
  }
  const ink = stroke.map(show);
  const radius2 = radius * radius;
  // Neighbouring preview samples usually match the same segment.
  // Resume there, wrapping once for loops and intentional returns.
  let segment = 1;
  for (let i = start; i < route.length; i++) {
    // The projected height of a jump is not a floor diversion.
    if (route[i].surfaceY !== undefined) continue;
    const p = show(route[i]);
    const first = segment;
    do {
      const a = ink[segment - 1], b = ink[segment];
      const x = p.x - a.x, y = p.y - a.y, dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
      if ((x - t * dx) ** 2 + (y - t * dy) ** 2 <= radius2) break;
      if (++segment === ink.length) segment = 1;
      if (segment === first) return true;
    } while (true);
  }
  return false;
}

export function trailLocation(origin: HomeRoomId, point: Vec3) {
  const x = slot(origin).x + point[0], z = slot(origin).z + point[2];
  const room = apartmentRoomAt(x, z) ?? origin;
  const position: Vec3 = room === origin ? point : [x - slot(room).x, point[1], z - slot(room).z];
  return { room, position };
}

// A trail finish is valid until a real furniture edit removes the
// support or covers its floor point. Do not clamp an open corridor.
export function repairedTrailRest(position: Vec3, before: NativeRoomWorld, after: NativeRoomWorld) {
  function supported(world: NativeRoomWorld) {
    if (position[1] <= FLOOR_Y + .01)
      return clearOfFurniture(position, { ...world, radius: .4 * world.catScale });
    return world.objects.some(o => position[0] >= o.min[0] - .02 && position[0] <= o.max[0] + .02 &&
      position[2] >= o.min[2] - .02 && position[2] <= o.max[2] + .02 &&
      trailLandings(o, world).some(p => Math.abs(p[1] - position[1]) < .04));
  }
  if (before === after || supported(after) || !supported(before)) return position;
  return nearestFree([position[0], FLOOR_Y, position[2]], after);
}

// Map the drawn pixels through the same perspective lens as the floor.
// Ink stays in the starting room's space. The native camera is already
// centred on focus, so only the ink and touch transforms need this offset.
export function trailLens(room: HomeRoomId, width: number, height: number, overview: boolean, sourceWidth: number,
  focus = room, topDown = false, pan?: Ink) {
  const size = Math.min(width, height);
  const frame = overview ? fitApartment(focus, size, size, topDown) : { x: pan?.x ?? 0, y: pan?.y ?? 0, scale: 1 };
  const offset = roomOffset(room, focus, sourceWidth, topDown);
  const scale = size * frame.scale / sourceWidth;
  const zoom = size * frame.scale / width;
  const slope = topDown ? ROOM_CAMERA_DISTANCE * topElevation : ROOM_CAMERA_EYE[1] - ROOM_CAMERA_TARGET[1];
  const tilt = ROOM_SPAN * (topDown ? topVertical : vertical) / (width * zoom);
  const ground = apartmentGroundY(width, height, zoom);
  const altitude = ROOM_CAMERA_TARGET[1] + slope + ground * tilt;
  // The planner stores ink in a fixed side projection. Reproject each
  // airborne sample at its own height so an arc stays attached to its pad.
  function show(p: Ink) {
    const level = p.surfaceY ?? FLOOR_Y;
    const localY = topDown ? projectWorld(unprojectFloor(p, level, sourceWidth), sourceWidth, true).y : p.y;
    const y = frame.y + (localY + offset.y) * scale;
    const k = slope / (altitude - level - y * tilt);
    const point: Ink = { x: (frame.x + (p.x + offset.x) * scale) * k / scale, y: y * k / scale };
    if (p.surfaceY !== undefined) point.surfaceY = level;
    return point;
  }
  function read(p: Ink) {
    // Raw touches have no depth. A reprojected marker or jump already
    // knows its plane and must round-trip on that plane in either view.
    const level = p.surfaceY ?? FLOOR_Y;
    const depth = (altitude - level) / (slope + p.y * scale * tilt);
    const point = { x: p.x * depth - frame.x / scale - offset.x, y: p.y * depth - frame.y / scale - offset.y };
    const ink: Ink = topDown ? projectWorld(unprojectFloor(point, level, sourceWidth, true), sourceWidth) : point;
    if (p.surfaceY !== undefined) ink.surfaceY = level;
    return ink;
  }
  let centerRoom: HomeRoomId | undefined = focus;
  if (pan) {
    const [u,,v] = unprojectFloor({ x: -pan.x, y: -pan.y }, .9, size, topDown);
    const center = slot(focus);
    centerRoom = apartmentRoomAt(center.x + u, center.z + v);
  }
  return { width, height, size, scale, zoom, centerRoom, x: frame.x, y: topDown ? sideFrameY(frame.y, ground) : frame.y,
    room, focus, topDown, pan, show, read };
}

// Pan in the same projected plane as the gesture. Clamp the camera,
// never the line, so the player can still reach a shelf on an outer wall.
export function trailPan(base: ReturnType<typeof trailLens>) {
  const { room, focus, width, height, size, scale, topDown } = base;
  const boundary = apartmentBoundary(PLAN_ROOMS.map(({ id }) => ({
    id, ...roomOffset(focus, id, size, topDown),
  })));
  return (previous: Ink | undefined, delta: Ink) => {
    const x = previous?.x ?? 0, y = previous?.y ?? 0;
    const pan = dragApartment(boundary, x + delta.x, y + delta.y, size * .14);
    if (Math.hypot(pan.x - x, pan.y - y) < .05) return;
    const lens = trailLens(room, width, height, false, size / scale, focus, topDown, pan);
    return { lens, room: lens.centerRoom };
  };
}

export function apartmentTrail(world: NativeRoomWorld, start: Vec3, room: HomeRoomId = 'livingRoom', worlds: TrailWorlds = {}) {
  const { map, perches } = trailRoom(world, room === 'office');
  const chairs = perches.filter(p => world.objects.some(o => o.instanceId === p.id && o.modelId === 'chairShell'));
  const origin = { ...projectWorld(start, world.width), surfaceY: start[1] };
  let crossing: ReturnType<typeof createApartmentRoute> | undefined;
  const rooms = { ...worlds, [room]: world };
  const connected = Object.keys(rooms).length > 1;
  const hasPassage = connected && chairPassages(world).length > 0;
  const apartment = () => crossing ??= createApartmentRoute(rooms, room, start, { map, perches });
  const markers = (overview: boolean, focus = room) => overview ? apartment().perches :
    focus === room ? perches : apartment().perches.filter(marker => marker.room === focus);
  const inRoom = (p: Ink) => {
    return inRoomFloor(unprojectFloor(p, FLOOR_Y, world.width), world);
  };
  function solve(points: Ink[], pinnedStart = false) {
    const outside = start[1] <= FLOOR_Y + .01 && !isFree(start, world);
    const across = outside || points.some(p => !inRoom(p) && !closestMarker(p, perches, 8));
    // Keep the specialised furniture planner for local jumps and crawls.
    // The placement square must never truncate a route over open floor.
    // A saved start carries the support ID to follow furniture edits.
    // It isn't an additional requested landing on the way down.
    const pinned = pinnedStart || points.some((p,i) => i > 0 && 'id' in p);
    // Plain floor strokes don't need to build the full room traversal graph.
    // Retain the local solver for tunnels and a fresh descent from furniture.
    const local = !connected || !across && !pinned && (hasPassage || start[1] > FLOOR_Y + .01)
      ? drawTrail(world, points, true, map, start) : undefined;
    let result: TrailResult;
    const travel = local?.beats[0]?.native;
    // A room boundary can force a long slow shuffle along furniture.
    // Compare floor-only runs against the continuous apartment, with
    // the same stroke. Leave crawls, jumps and short starts alone.
    const slowFloor = travel && travel.distance > 1.5 && travel.duration > travel.distance &&
      travel.legs?.every(leg => leg.kind === 'walk' && !leg.animation && !leg.supportId);
    if (!local || (connected && (local.blocked !== undefined || local.trimmed || slowFloor))) {
      const detour = apartment().plan(points);
      // Reaching the finish takes priority over an incidental jump on a
      // partial route. Explicit furniture stops are pinned by both planners.
      const better = !detour.trimmed && detour.blocked === undefined &&
        (local?.trimmed || local?.blocked !== undefined || (travel && !detour.jumps &&
          detour.beats[0].native.duration < .85 * travel.duration));
      result = !local || better ? detour : local;
    } else result = local;
    // A local descent can snap the last floor touch away from the
    // previously resolved flag. Check the apartment path in that case.
    if (local && result === local && connected && 'id' in points[0] && travel) {
      const last = points.at(-1)!;
      const goal = unprojectFloor(last, last.surfaceY ?? FLOOR_Y, world.width);
      const end = travel.path.at(-1)!;
      if (Math.hypot(goal[0]-end[0],goal[1]-end[1],goal[2]-end[2]) > .02) {
        const other = apartment().plan(points);
        if (!other.trimmed && other.blocked === undefined) return other;
      }
    }
    return result;
  }

  // One run back to the same flag can reuse the checked approach.
  // The course owns one layout. A moved lamp or a new drawing needs a
  // new plan. Live residents are always handled by the playback actor.
  let previousReplay: { drawing: TrailDrawing; from: Vec3; playback: TrailDrawing } | undefined;
  function replay(drawing: TrailDrawing, from: Vec3): TrailDrawing | undefined {
    // A continuation can temporarily be blocked before the next undo.
    const original = drawing.result.beats[0]?.native;
    if (!original || drawing.result.blocked !== undefined) return;
    if (Math.hypot(from[0]-start[0],from[1]-start[1],from[2]-start[2]) < 1e-6) return drawing;
    const cached = previousReplay;
    if (cached?.drawing === drawing && from[0] === cached.from[0] &&
        from[1] === cached.from[1] && from[2] === cached.from[2]) return cached.playback;
    // Timing changes at the join, but the furnished graph and the
    // checked connections along the original stroke can be reused.
    const finish = original.path.at(-1)!;
    const supported = start[1] > FLOOR_Y + .01 ? original.legs : undefined;
    let points = drawing.points;
    if (!supported && !original.apartment) {
      // A room planner can snap a raw lift under a cabinet to the nearest
      // safe pad. Use that resolved flag when entering from another room.
      points = points.slice();
      points[points.length - 1] = { ...points.at(-1), ...projectWorld(finish, world.width), surfaceY: finish[1] };
    }
    const result = apartment().plan(points, from, supported);
    const end = result.beats[0]?.native.path.at(-1);
    if (!end || result.trimmed || result.blocked !== undefined ||
        Math.hypot(end[0] - finish[0], end[1] - finish[1], end[2] - finish[2]) > .02) return;
    // A rounded join may pass the authored start without landing on it.
    // Only announce a run-up where the checked path actually passes it.
    const distance = (p: Vec3) => Math.hypot(p[0]-start[0],p[1]-start[1],p[2]-start[2]);
    const travel = result.beats[0].native;
    if (distance(from) > .6 && travel.path.some(p => distance(p) < .20)) travel.trailStart = start;
    const playback = { ...drawing, result };
    previousReplay = { drawing, from: [from[0], from[1], from[2]], playback };
    return playback;
  }

  function plan(previous: TrailDrawing | undefined, stroke: Ink[], size: number, lens?: ReturnType<typeof trailLens>,
    overview = false, initial = lens, continuing = false, omit?: string | false): TrailDrawing {
    const scale = lens?.scale ?? size / world.width;
    const show = lens?.show ?? ((p: Ink) => p);
    const focus = lens?.focus ?? room;
    // Neighbouring rooms are visible before the first edge scroll too.
    const pads = markers(overview || (connected && !!lens), focus);
    const tap = stroke.length === 1;
    const first = stroke[0];
    const end = previous?.result.preview.at(-1);
    // Both endpoints are stored on the same ink plane, but the camera
    // can move a room or more during a stroke. Hit-test the old flag in
    // the frame where the player started and the new target at lift-off.
    const atStart = initial?.show ?? show;
    const down = atStart(first);
    const distance = (p: Ink) => Math.hypot(down.x - p.x, down.y - p.y) * scale;
    const catDistance = distance(atStart(origin));
    const width = initial?.width ?? size, height = initial?.height ?? size;
    const shownEnd = end && atStart(end);
    const offscreen = shownEnd && (Math.abs(shownEnd.x * scale) > width / 2 || Math.abs(shownEnd.y * scale) > height / 2);
    const flag = shownEnd && !offscreen && markerPosition(shownEnd, width, scale, false, height);
    const center = flag && { x: (flag.left + 13 - width / 2) / scale, y: (flag.top + 13 - height / 2) / scale };
    const flagDistance = Math.min(shownEnd ? distance(shownEnd) : Infinity, center ? distance(center) : Infinity);
    // On small screens the flag icon can sit over the cat. Prefer the
    // closer target so both the finish and the cat remain draggable.
    // At a closed loop the only visible handle is the flag. Round-off
    // when projecting a raised pad must not turn a drag into a new route.
    const fromCat = catDistance <= (overview ? 10 : 22) && catDistance + .5 < flagDistance;
    const fromFlag = !fromCat && flagDistance < 22;
    // A close-up in another room may not contain the flag at all. Connect
    // to the first touch there, retaining it as part of the new stroke.
    const lastRoom = previous?.result.beats[0]?.native.apartment ?? room;
    // A small scroll inside one room must not turn every later swipe
    // into an extension. Judge where the new contact actually began.
    const remote = !overview && (offscreen || (initial?.centerRoom ?? focus) !== room || lastRoom !== room);
    const extend = end && (continuing || tap || fromFlag || (!fromCat && remote));
    // The projected flag has only x/y. Preserve the selected surface and
    // stroke boundary when the next swipe starts at a previous landing.
    const lastPoint = previous?.points.at(-1);
    const anchor = extend ? { ...lastPoint, ...end } : origin;
    const prefix = extend && previous ? previous.points.slice(0, -1) : [];
    const tail = !tap && (fromFlag || (!extend && fromCat)) ? stroke.slice(1) : stroke;
    let segment: Ink[] = overview || lens?.topDown || focus !== room || !chairs.length ? [anchor, ...tail] : snapChairEndpoint([anchor, ...tail], scale, chairs, map);
    // Hit-test lift-off against the icon in display pixels. At overview
    // scale its visible radius still spans several floor samples.
    const tip = stroke[stroke.length - 1];
    const finger = show(tip);
    const overviewRadius = 5;
    const fromPad = !overview && !tap && closestMarker(atStart(first), pads.map(atStart), 18 / scale);
    let radius = overview ? overviewRadius : fromPad ? 20 : 18;
    let selected: Ink | undefined;
    for (const marker of pads) {
      const shown = show(marker);
      const d = Math.hypot(finger.x - shown.x, finger.y - shown.y) * scale;
      if (d >= radius) continue;
      // The visible top in a neighbouring room can sit over a clear
      // passage. Keep a precise target there until the camera follows.
      if (!overview && !tap && !fromPad && 'room' in marker && marker.room !== (lens?.centerRoom ?? focus)
        && d > 2) continue;
      // The visible top is wider than its arrow. Keep the smaller hit
      // area on an open aisle, where a swipe can pass behind the shelf.
      if (!overview && d > (tap ? 12 : 10) && !extend && !fromPad
        && (focus !== room ? apartment().freeInk(tip) : inRoom(tip) && isFree(unprojectFloor(tip, FLOOR_Y, world.width), world))) continue;
      if (overview && !tap && 'room' in marker && (marker.room !== room || (!inRoom(anchor) && !closestMarker(anchor, perches, .01)))) {
        // The aisle can belong to the same zone as a shelf even though
        // the shelf icon projects onto a different floor. Reserve its
        // wide hit target for approaches from within the furnished area.
        const [x, , z] = unprojectFloor(marker, FLOOR_Y, world.width);
        const zone = apartmentRoomAt(x + slot(room).x, z + slot(room).z);
        if (d > 2 || (zone !== marker.room && d > .5)) continue;
      }
      selected = marker;
      radius = d;
    }
    const inferred = new Set<CrossingPad>();
    if (connected && (selected || !tap)) {
      // A stroke between arrows is a sequence of landings. Collapse
      // only straight approaches, keeping intentional bends and joins.
      // Test in display coordinates so the same gesture works at both zooms.
      const shown = segment.map(show);
      const stops = pads.map(p => ({ p, ...show(p) }));
      const compact = [anchor];
      const visited = new Set<Ink>();
      const departure = closestMarker<Ink>(anchor, pads, .01);
      if (departure) visited.add(departure);
      // Only a real drag counts. The line connecting a remote touch to
      // the cat (or to an offscreen flag) was never drawn by the player.
      const crossings = new Map<number, CrossingPad>();
      const crossed = new Set<Ink>();
      // Separate a local sweep in the overview from a long course
      // passing over several tiny pieces of furniture.
      if (omit !== false && !tap && (!overview || !departure)) {
        const { hits, release } = furnitureCrossings(shown, segment.length === stroke.length ? 0 : 1,
          pads.filter(p => p.id !== omit && p !== departure && p !== selected &&
            (overview || !('room' in p) || p.room === focus || p.room === lens?.centerRoom || !!lens?.pan)),
          rooms, room, world.width, show, overview, scale, segment, !!lens?.topDown);
        if (release && !selected) {
          selected = release;
          inferred.add(release);
        }
        const inserts = hits.map(({ index, pad }) => {
          const i = Math.floor(index);
          const a = shown[i], b = shown[i+1], t = index % 1;
          return { i, pad, point: { x: a.x+(b.x-a.x)*t, y: a.y+(b.y-a.y)*t } };
        });
        for (const { i, pad, point } of inserts) {
          const at = i + 1 + crossings.size;
          // Measure straightness along the original swipe, not via the
          // offset arrow. Only the resulting waypoint is raised.
          shown.splice(at, 0, point);
          segment.splice(at, 0, lens?.read(point) ?? point);
          crossings.set(at, pad);
          crossed.add(pad);
        }
      }
      let last = 0, begin = 1;
      for (let i = 1; i < segment.length; i++) {
        const final = i === segment.length - 1;
        const fromTop = last > 0 || !!departure;
        // A turn may overshoot the centre before leaving the same icon.
        // Keep a single landing and start the next leg outside its rim.
        if (overview && !final && i === begin && fromTop) {
          const center = show(compact.at(-1)!);
          if (Math.hypot(shown[i].x - center.x, shown[i].y - center.y) * scale < overviewRadius) {
            begin++;
            continue;
          }
        }
        const crossing = crossings.get(i);
        const hit: Ink | undefined = final ? selected : crossing ?? closestMarker(shown[i], stops, (overview ? 3 : 18) / scale)?.p;
        if (!hit && !final) continue;
        const tolerance = overview ? 2.5 : fromTop && hit ? 17 : 9;
        let direct: boolean | undefined;
        if (crossing) {
          if (visited.has(crossing)) continue;
          inferred.add(crossing);
          // A short stroke starting just behind the object is a request
          // to climb it. Don't walk back to a synthetic floor approach.
          if (!last && !extend && segment[1] === first &&
            Math.hypot(shown[1].x-shown[i].x, shown[1].y-shown[i].y) < .20 * world.width)
            direct = straightApproach(shown.slice(1, i+1), [], tolerance / scale);
        } else if (!final && hit) {
          // Use the nearest sample of a visit, not the rim where it began.
          const target = show(hit);
          const miss = (j: number) => Math.hypot(shown[j].x - target.x, shown[j].y - target.y);
          if (miss(i) >= miss(i + 1) || miss(i) > miss(i - 1)) continue;
          // A corner aiming at a seat may be sampled either side of the
          // arrow. Passing straight under a projected shelf isn't a visit.
          const p = shown[i];
          // Measure the direction on each side of the icon. The previous
          // landing can be an entire loop away, pointing the other way.
          let k = i - 1, j = i + 1;
          const lookAhead = overview ? overviewRadius + 2 : 12;
          while (k > last && Math.hypot(shown[k].x - p.x, shown[k].y - p.y) * scale < lookAhead) k--;
          while (j + 1 < shown.length && Math.hypot(shown[j].x - p.x, shown[j].y - p.y) * scale < lookAhead) j++;
          const a = shown[k], b = shown[j];
          const dx = p.x - a.x, dy = p.y - a.y, ex = b.x - p.x, ey = b.y - p.y;
          const corner = dx * ex + dy * ey < .85 * Math.hypot(dx, dy) * Math.hypot(ex, ey);
          if (!corner) {
            if (visited.has(hit) || hit === selected || (!last && !selected) || miss(i) * scale > (overview ? 2 : 9)) continue;
            // A straight chain of landings can include an intermediate
            // arrow. A floor loop passing through that arrow cannot.
            if (overview && !selected) {
              direct = straightApproach(shown.slice(last, i + 1), [], tolerance / scale);
              if (!direct) continue;
            }
          }
          // A tall shelf can project into the next room's doorway. A
          // continuous floor stroke there is not a request to climb it.
          // Keep deliberate tap, lift and perch-to-perch connections.
          if ((!fromTop && !selected) || ('room' in hit && hit.room !== focus && miss(i)*scale > 3)) {
            const [x, , z] = unprojectFloor(hit, FLOOR_Y, world.width);
            const zone = apartmentRoomAt(x + slot(room).x, z + slot(room).z);
            if (zone !== ('room' in hit ? hit.room : room)) continue;
          }
          if (overview && 'room' in hit && hit.room !== room && miss(i) * scale > 1.5) continue;
        }
        let finish = hit ?? segment[i];
        // The finger can reach the arrow just before crossing the body.
        // Both refer to the same pad, even at different sample indices.
        const pad = compact.at(-1)!;
        if (final && !hit && lens && crossed.has(pad)) {
          // The ray through an elevated cabinet can end outside the
          // apartment. Look directly below the release, at most one
          // cabinet height, and only on the same side of the wall.
          const place = slot(room);
          const zone = (p: Ink) => {
            const [x,,z] = unprojectFloor(p, FLOOR_Y, world.width);
            return apartmentRoomAt(x + place.x, z + place.z);
          };
          // A stroke dragged off the map with the camera must keep its
          // rejected tail. Only resolve a release near the visible object.
          const offMapDrag = lens.pan && fromCat && Math.hypot(finger.x-shown[0].x, finger.y-shown[0].y) > .34 * world.width;
          if (!offMapDrag && !zone(finish) && Math.hypot(finger.x-shown[last].x, finger.y-shown[last].y) < .32 * world.width) {
            const target = 'room' in pad ? pad.room : room;
            const [x,,z] = unprojectFloor(pad, pad.surfaceY!, world.width);
            const drop = show(projectWorld([x, FLOOR_Y, z], world.width)).y - show(pad).y;
            for (let k = 1; k <= 16; k++) {
              const below = lens.read({ x: finger.x, y: finger.y + drop * k / 16 });
              if (zone(below) === target && apartment().freeInk(below)) { finish = below; break; }
            }
            // A short stroke ending entirely beyond the cutaway wall
            // can still finish on the requested top. Keep longer strokes
            // and deliberate returns for the normal route solver.
            if (finish === segment[i] && straightApproach(shown.slice(last), [], tolerance / scale)) break;
          }
        }
        if ((hit || fromTop) && (direct ?? straightApproach(shown.slice(last, i + 1), [], tolerance / scale))) {
          compact.push(finish);
        } else if (overview && lens) {
          // Filter wobble between pinned stops, keeping each landing and the lift.
          const leg = [compact.at(-1)!, ...segment.slice(begin, i), finish];
          compact.push(...overviewStroke(leg, show, scale, apartment().freeInk).slice(1));
        } else compact.push(...segment.slice(begin, i), finish);
        if (hit) visited.add(hit);
        last = i;
        begin = i + 1;
      }
      segment = compact;
    } else if (selected) segment[segment.length - 1] = selected;
    else if (overview && lens && !segment.some(p => 'id' in p)) segment = overviewStroke(segment, show, scale, apartment().freeInk);
    if (extend) segment[1] = { ...segment[1], strokeStart: true };
    const points = compactStroke([...prefix, ...segment], scale);
    const result = solve(points, !!extend && !!closestMarker(anchor, perches, .01));
    // A changed layout may leave no safe launch or exit. A guessed
    // landing must never truncate a previously playable floor stroke.
    if (inferred.size && (result.trimmed || result.blocked !== undefined)) {
      const last = points.at(-2);
      if (result.trimmed?.[0] === last && last && 'id' in last &&
        inferred.has(last as CrossingPad) && !selected && !apartment().freeInk(tip)) {
        // The pad was reached but the short exit ends in solid furniture.
        // Keep the playable prefix and show the rejected tail in the UI.
        points.pop();
        return { points, result };
      }
      // Try removing just the failed transfer before a final floor-only
      // retry. Bound the number of searches even on a scribbled stroke.
      const blocked = result.trimmed;
      if (omit === undefined) {
        if (inferred.size > 1 || points.filter(p => 'id' in p).length > 1) {
          const candidates = [...inferred];
          const failed = blocked && candidates.find(p => p === blocked[1] || p === blocked[0]);
          if (failed) candidates.unshift(...candidates.splice(candidates.indexOf(failed), 1));
          for (const pad of candidates.slice(0, 2)) {
            const retry = plan(previous, stroke, size, lens, overview, initial, continuing, pad.id);
            if (!retry.result.trimmed && retry.result.blocked === undefined) return retry;
          }
        }
        return plan(previous, stroke, size, lens, overview, initial, continuing, false);
      }
    }
    if (result.trimmed) points.length -= result.trimmed.length - 1;
    // Explain a large correction once, after release. Count only the
    // added route so an existing long trail doesn't trigger the hint.
    if (!tap && !result.trimmed && result.preview.length) {
      const length = (line: Ink[]) => {
        let total = 0;
        for (let i = 1; i < line.length; i++) total += Math.hypot(line[i].x - line[i-1].x, line[i].y - line[i-1].y);
        return total * scale;
      };
      const added = length(result.preview) - (extend && previous ? length(previous.result.preview) : 0);
      const drawn = length(stroke) + Math.hypot(first.x-anchor.x, first.y-anchor.y) * scale;
      const radius = (overview ? 32 : 90) / scale;
      if (added > Math.max(2 * drawn, drawn + (overview ? 30 : 80)) ||
        wideDetour([anchor, ...tail], result.preview, atStart, radius, extend ? previous?.result.preview : undefined))
        return { points, result, detour: true };
    }
    return { points, result };
  }
  // Keep the furnished world inside the planner. React only needs the source
  // dimensions to reproject a stroke when the camera or the room changes.
  const matches = (current: TrailWorlds) => PLAN_ROOMS.every(({ id }) => current[id] === worlds[id]);
  return { width: world.width, height: world.height, start, perches, markers, plan, solve, replay, matches,
    supportAt: (p: Vec3) => apartment().supportAt(p) };
}
