import { APARTMENT_WALL_BOUNDS, PARTITIONS, PLAN_ROOMS, RETURNS } from '@/constants/apartment-layout';
import type { HomeRoomId } from '@/constants/home-rooms';
import { apartmentClearance, apartmentFlightClear, trailDismount } from '@/utils/apartment-route';
import { planCatJump } from '@/utils/cat-takeoff';
import { apartmentRoomAt } from '@/utils/home-apartment';
import { floorRuns, turn } from '@/utils/cat-trail/floor-bends';
import { climbPair, forwardDrops, paceTrailLaunches } from '@/utils/cat-trail/climb';
import { runningTakeoff } from '@/utils/cat-trail/running-takeoff';
import { translated } from '@/utils/apartment-world';
import { rotate } from '@/utils/native-room-physics';
import { seatMount, supportsCatSeat } from '@/utils/native-room-world';
import { chairPassages, drawnPassages } from '@/utils/cat-trail/underpass';
import { catLandingPoints, catTopSteps } from '@/utils/native-cat-shortcuts';
import { paceFurnitureSteps, previewInk, trailRoom, turnOnLanding, type Ink, type TrailResult } from '@/utils/cat-trail/drawn-trail';
import { catFlightClear, catTopWalkClear, type CatTraversalLink } from '@/utils/native-cat-clearance';
import { CAT_LANDING_WALK_PHASE, catWalkTiming, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { catTurnDuration } from '@/utils/native-cat-turn';
import { FLOOR_Y, projectWorld, unprojectFloor, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { paceCatLegs, pathLength, searchFloor, type CatRoute } from '@/utils/native-room-navigation';

type Worlds = Partial<Record<HomeRoomId, NativeRoomWorld>>;
type Stop = { room: HomeRoomId; at: Vec3; support?: string };
type Touch = Stop & { index: number; ink: Ink; pinned: boolean };
const slot = (id: HomeRoomId) => PLAN_ROOMS.find(room => room.id === id)!;
const raised = (p: Vec3) => p[1] > FLOOR_Y + .01;
const raisedInk = (p: Ink) => (p.surfaceY ?? FLOOR_Y) > FLOOR_Y + .01;
const gap = (a: Ink, b: Ink) => Math.hypot(a.x - b.x, a.y - b.y);
const partitions = [...PARTITIONS, ...RETURNS];
function shift(p: Vec3, id: HomeRoomId, sign = 1): Vec3 {
  const { x, z } = slot(id);
  return [p[0] + sign * x, p[1], p[2] + sign * z];
}

// Preserve lift-offs, deliberate landings and reversals. Distance to the
// finite chord (not its infinite line) also retains a retraced excursion.
function bends<T extends { ink: Ink; pinned?: boolean }>(points: T[], tolerance: number) {
  const kept = [0];
  const pending = [points.length - 1];
  while (pending.length && kept.length <= 64) {
    const first = kept.at(-1)!, end = pending.at(-1)!;
    const a = points[first].ink, b = points[end].ink, dx = b.x - a.x, dy = b.y - a.y;
    const squared = dx * dx + dy * dy || 1;
    let best = tolerance, split = 0;
    for (let i = first + 1; i < end; i++) {
      if (points[i].pinned) { split = i; break; }
      const x = points[i].ink.x - a.x, y = points[i].ink.y - a.y;
      const t = Math.max(0, Math.min(1, (x * dx + y * dy) / squared));
      const d = Math.hypot(x - t * dx, y - t * dy);
      if (d > best) { best = d; split = i; }
    }
    if (split) pending.push(split);
    else kept.push(pending.pop()!);
  }
  return kept.slice(1).map(i => points[i]);
}

// Filter each overview stroke once in display space, before a wobble can
// become a room visit. Keep both ends and leave earlier strokes unchanged
// when the player zooms in or out to continue from the flag.
export function overviewStroke(points: Ink[], show: (p: Ink) => Ink, scale: number, valid: (p: Ink) => boolean) {
  if (points.length <= 2) return points;
  // A turn over a chair may be the only sample retained inside a room.
  // Choose its nearest usable approach before removing the other samples.
  const samples = points.filter((p, i) => !i || i === points.length - 1 || 'id' in p || valid(p))
    .map(point => ({ point, ink: show(point) }));
  const stops = bends(samples, 2.5 / scale);
  // Let the planner report its normal limit instead of silently replacing
  // the finish when a very long zigzag exhausts the bend budget.
  if (stops.at(-1) !== samples.at(-1)) return points;
  return [points[0], ...stops.map(sample => sample.point)];
}

// Only a run through the doorway needs the predictable approach timing
// used by crossing residents. A loop passing beside the jamb stays open.
function atThreshold(p: Vec3) {
  return PLAN_ROOMS.some(({door}) => {
    if (!door) return false;
    const dx = Math.abs(p[0]-door.x), dz = Math.abs(p[2]-door.z);
    return (door.vertical ? dx : dz) < .15 && (door.vertical ? dz : dx) < door.width/2;
  });
}

// Consecutive floor sections share one acceleration ramp. Brake before a
// reversal, and reserve an actual planted pivot when facing a new jump.
function pace(raw: CatMotionLeg[], scale: number, clear: (a: Vec3, b: Vec3) => boolean, roomy: (p: Vec3) => boolean, checkpoint?: Vec3) {
  const parts: CatMotionLeg[] = [];
  for (const [index,leg] of raw.entries()) {
    if (leg.kind !== 'walk' || leg.supportId || leg.animation) { parts.push(leg); continue; }
    const takeoff = raw[index+1]?.kind === 'hop';
    for (const path of floorRuns(leg.path, scale, clear, takeoff, checkpoint)) {
      parts.push({ ...leg, path, trailLength: pathLength(path) });
    }
  }
  const legs = paceCatLegs(parts, scale, 'toyPlay', false, roomy, 'run', 'gallop', atThreshold);
  paceFurnitureSteps(legs, scale);
  for (let i = 1; i < legs.length; i++) {
    const prior = legs[i - 1], leg = legs[i];
    const angle = turn(prior.path.at(-2)!, leg.path[0], leg.path[1]);
    // A seat can have just one paw-length between the safe landing and
    // the drawn stop. Carry the catch into that step and let it turn
    // toward the drop, keeping both pads available for traffic replans.
    const exit = legs[i + 1];
    if (prior.landingWalk && prior.launch && prior.animation === 'jumpOn' &&
        leg.kind === 'walk' && !leg.animation && !leg.trailLength && leg.ramp &&
        leg.supportId && leg.supportId === prior.supportId && exit?.supportId === leg.supportId &&
        exit.animation === 'jumpOff' && angle < .45 && turn(leg.path.at(-2)!, exit.path[0], exit.path[1]) > .8) {
      const length = pathLength(leg.path);
      if (length >= .5 * scale && length <= 1.3 * scale && length < 1.005 * pathLength([leg.path[0], leg.path.at(-1)!])) {
        leg.trailLength = length;
        const { velocity, scenePerMetre } = prior.launch;
        const incoming = Math.hypot(velocity[0], velocity[2]) * scenePerMetre * Math.cos(angle);
        leg.initialRate = Math.min(incoming / length, 1 / (leg.duration - leg.ramp / 2));
      }
    }
    // On a straight board a small diagonal approach can straighten in
    // the first planted stride. Preserve the flight heading and brake
    // the forward component of the landing speed before the pivot.
    if (prior.landingWalk && prior.launch && leg.supportId && leg.gait === 'trot' &&
        leg.trailLength && leg.ramp && legs[i + 1]?.kind === 'hop' && angle < Math.PI / 18 &&
        pathLength([leg.path[0], leg.path.at(-1)!]) > .995 * leg.trailLength) {
      const { velocity, scenePerMetre } = prior.launch;
      const incoming = Math.hypot(velocity[0], velocity[2]) * scenePerMetre * Math.cos(angle);
      // Peak acceleration of a cubic velocity ramp is 1.5 v / ramp.
      // Limit braking to 4.5 m/s² and the ramp to 45% of this stride.
      const maxRamp = .45, braking = 4.5 / 1.5;
      const speed = Math.min(incoming, 3.5 * scale, Math.sqrt(leg.trailLength * maxRamp * braking / (1 - maxRamp / 2)));
      const ramp = speed / braking;
      const duration = leg.trailLength / speed + ramp / 2;
      if (duration < leg.duration) {
        leg.initialRate = speed / leg.trailLength;
        leg.ramp = ramp;
        leg.duration = duration;
      }
    }
    if (angle < (leg.kind === 'hop' ? .05 : Math.PI / 4)) continue;
    let residual = angle;
    // On the last supported stride look into the departure and turn the
    // shoulders first. A full retrace still needs a deliberate pivot.
    const align = leg.kind === 'hop' && angle >= .52 && angle <= .76;
    const carried = prior.supportId && prior.initialRate && leg.animation === 'jumpOff';
    // Let the shoulders lead through the braking stride. Reserve a tenth
    // of a second for the catch and the last part for a planted pivot.
    const stride = prior.duration - (prior.turnDuration ?? 0);
    const turnTime = carried ? Math.min(.66, stride - .16) : .46;
    const carry = Math.min(1.85, 3.25 * .88 * turnTime);
    if (prior.kind === 'walk' && prior.trailLength && !prior.animation &&
        (carried ? turnTime >= .45 : stride > turnTime + .30) && (align || angle > .8 && angle < 3.02)) {
      const [a,b] = leg.path, prev = prior.path.at(-2)!;
      const bearing = Math.atan2(a[0]-prev[0], a[2]-prev[2]);
      const delta = Math.atan2(b[0]-a[0], b[2]-a[2]) - bearing;
      // When the supported stride can take the whole angle, finish
      // turning on the move and go straight into the hind-leg push.
      const aligned = align || (carried && angle <= carry);
      const lead = aligned ? angle : Math.min(angle - .42, carried ? carry : prior.supportId && !prior.initialRate ? .54 : .76);
      prior.exitHeading = bearing + Math.sign(Math.sin(delta)) * lead;
      prior.exitTurnTime = turnTime;
      if (aligned) continue;
      residual -= lead;
    }
    // At a dead end the hind paws scuff around the forefeet. This
    // sliding half-turn needs less time than three planted steps.
    const skid = residual > 2.45 && prior.trailLength && prior.trailLength > 3*scale && leg.trailLength &&
      !prior.supportId && !leg.supportId && !prior.animation && !leg.animation;
    // Let the outside hind paw slide around the planted wrists before
    // gathering for a jump. Check the sweep on both sides of the launch.
    if (leg.animation === 'jumpOn' && !leg.runningPush && residual > .72 && prior.kind === 'walk' &&
        !prior.supportId && !prior.animation && prior.trailLength && prior.trailLength > 5*scale) {
      const [x,y,z] = leg.path[0];
      const reach = .65*scale;
      leg.skidTurn = !atThreshold(leg.path[0]) && roomy(leg.path[0]) &&
        roomy([x-reach,y,z]) && roomy([x+reach,y,z]) && roomy([x,y,z-reach]) && roomy([x,y,z+reach]);
    }
    leg.turnDuration = catTurnDuration(residual) * (leg.skidTurn ? .53 : skid ? .62 : 1);
    leg.duration += leg.turnDuration;
    if (prior.landingWalk) {
      prior.landingWalk = false;
      const pivot = prior.turnDuration ?? 0;
      prior.duration = pivot + (prior.duration - pivot) / CAT_LANDING_WALK_PHASE;
    }
  }
  return legs;
}

export function createApartmentRoute(worlds: Worlds, origin: HomeRoomId, start: Vec3,
  existing?: ReturnType<typeof trailRoom>) {
  const source = worlds[origin];
  const width = source?.width ?? 0, scale = source?.catScale ?? 0;
  const local = (p: Vec3) => shift(p, origin, -1);
  const { free, clear, corners, gridSamples } = apartmentClearance(worlds, scale, .003);
  const shoulder = apartmentClearance(worlds, scale, .08 * scale);
  // Keep the checked centreline. Require a clear shoulder-width strip
  // on the other side before allowing a faster gait along a wall.
  function roomy(p: Vec3) {
    return shoulder.free(p) || shoulder.besideWall(p, q => shoulder.free(q) && clear(p, q));
  }
  let columns: number[] | undefined, rows: number[] | undefined;
  let dense: ReturnType<typeof gridSamples> | undefined;
  const routes = new Map<string, CatRoute>();
  const maps = new Map<HomeRoomId, ReturnType<typeof trailRoom>['map']>();
  // Absorb a drop into the first short step on an open, aligned run.
  // Leave the flight and its landing marker where the player drew them.
  function runOut(drop: CatMotionLeg, run: CatMotionLeg, next?: CatMotionLeg) {
    if (drop.animation !== 'jumpOff' || !drop.landingWalk || drop.stepTo || drop.landingTurn ||
        !drop.flightSeconds || drop.gatherSeconds === undefined || raised(drop.path[1]) ||
        run.kind !== 'walk' || run.gait !== 'run' || run.turnDuration || run.supportId ||
        run.animation || run.through || !run.trailLength || run.trailLength < 6 * scale) return;
    const recovery = drop.duration - (drop.turnDuration ?? 0) - drop.gatherSeconds - drop.flightSeconds;
    if (recovery < .2 || recovery > .36) return;
    const [from, foot] = drop.path;
    // At a doorway keep both feet available to yield to someone
    // entering the run-up from the other side of the partition.
    if (PLAN_ROOMS.some(({ door }) => door && Math.hypot(door.x-foot[0], door.z-foot[2]) < 2.4)) return;
    let i = 1;
    while (i < run.path.length - 1 && pathLength([foot, run.path[i]]) < .4 * scale) i++;
    if (i >= run.path.length - 1) return;
    const step = run.path[i];
    const stride = pathLength([foot, step]);
    if (stride > .55 * scale || pathLength(run.path.slice(0, i + 1)) > stride * 1.005 ||
        turn(from, foot, step) > .58 || turn(foot, step, run.path[i + 1]) > .12 ||
        !clear(foot, step) || !roomy(step)) return;
    const path = run.path.slice(i);
    const timing = catWalkTiming(path, scale, 'run', roomy, false, 'gallop', undefined,
      next?.kind === 'hop' ? 'standing' : 1, stride / recovery,
      run.cutWindows?.length ? { start: 'landing', drift: !path.some(atThreshold), end: next?.kind === 'walk' ? 'pivot' : undefined } : undefined);
    if (!timing.initialRate || timing.duration >= run.duration) return;
    drop.stepTo = step;
    Object.assign(run, timing, { path, trailLength: pathLength(path) });
  }

  // The climb solver works in the support's local room. Keep every drawn
  // bend and check the new run-up and flight against the apartment too.
  function linkStride(run: CatMotionLeg, hop: CatMotionLeg) {
    if (run.kind !== 'walk' || run.supportId || run.animation || run.exitTurnTime ||
        hop.kind !== 'hop' || hop.turnDuration || !hop.supportId || hop.animation !== 'jumpOn') return;
    const room = PLAN_ROOMS.find(r => hop.supportId!.startsWith(r.id + ':'))?.id ?? origin;
    const world = maps.get(room)?.world;
    if (!world || run.path.some(p => apartmentRoomAt(p[0], p[2]) !== room)) return;
    const relative = (p: Vec3) => shift(p, room, -1);
    const stride = { ...run, path: run.path.map(relative) };
    const climb = { ...hop, path: hop.path.map(relative),
      supportId: room === origin ? hop.supportId : hop.supportId.slice(room.length + 1) };
    if (!runningTakeoff(stride, climb, world)) return;
    const path = stride.path.map(p => shift(p, room));
    const takeoff = path.at(-1)!;
    if (!apartmentFlightClear(takeoff, hop.path[1], scale) || path.some((p,i) => i && !clear(path[i-1], p))) return;
    Object.assign(run, stride, { path });
    Object.assign(hop, climb, { path: [takeoff, hop.path[1]], supportId: hop.supportId });
  }
  const markers = PLAN_ROOMS.flatMap(({ id, x, z }) => {
    const world = worlds[id];
    if (!world) return [];
    const prepared = id === origin ? existing : undefined;
    const { map, perches } = prepared ?? trailRoom(world, id === 'office');
    maps.set(id, map);
    const offset = projectWorld([x - slot(origin).x, .9, z - slot(origin).z], width);
    return perches.map(p => ({
      room: id, id: p.id, at: shift(p.at, id),
      screen: { x: offset.x + p.x * width / world.width, y: offset.y + p.y * width / world.width },
    }));
  });

  // The renderer stays in its original coordinate frame across a replay.
  // The actual cat and the first drawn point can both be in other rooms.
  function stopAt(position: Vec3): Stop {
    const at = shift(position, origin);
    const marker = raised(at) ? markers.find(m => pathLength([m.at,at]) < .001) : undefined;
    const zone = apartmentRoomAt(at[0],at[2]);
    const room = marker?.room ?? (zone && worlds[zone] ? zone : origin);
    if (!raised(at) || marker) return { at, room, support: marker?.id };
    const world = maps.get(room)?.world;
    const local = shift(at, room, -1);
    const object = world?.objects.find(o => supportsCatSeat(o,local,world) ||
      o.min[0] <= local[0] && local[0] <= o.max[0] && o.min[2] <= local[2] && local[2] <= o.max[2] &&
      catLandingPoints(o, world).some(p => pathLength([p, local]) < .001));
    return { at, room, support: object?.instanceId };
  }

  // A shared seat may be off-centre or have no drawing arrow. Check both
  // directions so a trail can return to the same seat on its next lap.
  function seatLinks(links: CatTraversalLink[], {at, room, support}: Stop, arriving: boolean) {
    if (links.some(l => pathLength([arriving ? l.to : l.from, at]) < 1e-6)) return;
    const world = maps.get(room)!.world, position = shift(at, room, -1);
    const supportId = support && room !== origin ? room + ':' + support : support;
    const pad = markers.find(m => m.room === room && m.id === support);
    if (pad && Math.abs(pad.at[1] - at[1]) < .04 * scale && catTopWalkClear(position, shift(pad.at, room, -1), world)) {
      const [from, to] = arriving ? [pad.at, at] : [at, pad.at];
      links.push({ from, to, leg: { kind: 'walk', path: [from, to], supportId, duration: 0 } });
      return;
    }
    const drop = trailDismount(position, world, room);
    if (drop.blocked) return;
    const foot = shift(drop.path[1], room);
    if (!free(foot)) return;
    if (arriving) {
      if (!supportId) return;
      const up = seatMount(drop.path[1], position, world) ?? climbPair(world, drop.path[1], position, supportId)?.[0].leg;
      if (up) links.push({ from: foot, to: at, leg: { ...up, kind: 'hop', animation: 'jumpOn', supportId, path: [foot, at] } });
    } else {
      links.push({ from: at, to: foot, leg: { ...drop, kind: 'hop', animation: 'jumpOff', supportId, path: [at, foot] } });
    }
  }

  // The cottage's low side beams can clear the body cylinder while
  // clipping the ears or tail on a deep leap. Use the open gable for
  // a direct approach. Short side hops onto the rim remain available.
  function openApproach(room: HomeRoomId, id: string | undefined, foot: Vec3) {
    const bed = maps.get(room)!.world.objects.find(o => o.instanceId === id);
    if (bed?.modelId !== 'kidsCottageBed') return true;
    const x = foot[0] - bed.position[0], z = foot[2] - bed.position[2];
    const cos = Math.cos(bed.heading), sin = Math.sin(bed.heading);
    return x * sin + z * cos > Math.abs(x * cos - z * sin);
  }

  // Keep the expensive per-room climb graph lazy. The apartment search
  // chooses the takeoff directly from the actual approach, never via home.
  const climbs = new Map<HomeRoomId, CatTraversalLink[]>();
  const rimHops = new Set<CatTraversalLink>();
  function linksFor(room: HomeRoomId) {
    const prior = climbs.get(room);
    if (prior) return prior;
    const links: CatTraversalLink[] = maps.get(room)!().links.flatMap(link => {
      const from = shift(link.from, room), to = shift(link.to, room);
      if ((!raised(from) && !free(from)) || (!raised(to) && !free(to)) ||
        !apartmentFlightClear(from, to, scale)) return [];
      const id = link.leg.supportId;
      const supportId = id && room !== origin ? room + ':' + id : id;
      const edge = { from, to, leg: { ...link.leg, path: [from, to], supportId } };
      if (link.leg.kind === 'hop' && (!raised(from) || !raised(to)) &&
          !openApproach(room, id, raised(from) ? link.to : link.from)) {
        if (Math.hypot(from[0] - to[0], from[2] - to[2]) > 3 * scale) return [];
        rimHops.add(edge);
      }
      return [edge];
    });
    climbs.set(room, links);
    return links;
  }

  // The torso sweep can clear a tall island while the muzzle and wrists
  // still catch its lip. Only retreat along the final, solver-added line,
  // never past a drawn bend. Keep the existing gather and landing clock.
  const islandApproaches = new WeakMap<Vec3, HomeRoomId>();
  function islandTakeoff(run: CatMotionLeg, hop: CatMotionLeg) {
    if (hop.animation !== 'jumpOn' || hop.turnDuration || !hop.gatherSeconds || !hop.flightSeconds || !hop.arcHeight ||
        run.gait !== 'run' || run.supportId || run.animation || run.through) return;
    const [foot, top] = hop.path;
    const room = islandApproaches.get(foot);
    if (!room) return;
    // Leave room for the head to rise between the stools before the
    // forepaws reach the counter. Use an already checked floor sample.
    let j = run.path.length - 1;
    while (j > 0 && Math.hypot(run.path[j][0] - top[0], run.path[j][2] - top[2]) < 4.2 * scale) j--;
    const from = run.path[j];
    if (!j || j === run.path.length - 1 || pathLength(run.path.slice(j)) > 1.5 * scale ||
        turn(run.path[j - 1], from, top) > .52 || !apartmentFlightClear(from, top, scale)) return;
    const jump = planCatJump(from, top, hop.arcHeight, scale, { tight: true });
    if (!jump || Math.abs(jump.flightSeconds - hop.flightSeconds) > 1e-6 ||
        !catFlightClear(shift(from, room, -1), shift(top, room, -1), jump.arcHeight, maps.get(room)!.world, true)) return;
    const path = run.path.slice(0, j + 1);
    const timing = catWalkTiming(path, scale, 'run', roomy, false, 'gallop', undefined, 'standing');
    if (timing.duration > run.duration - (run.turnDuration ?? 0)) return;
    Object.assign(run, { path, trailLength: pathLength(path), paces: timing.paces, ramp: timing.ramp, cutWindows: undefined,
      exitHeading: Math.atan2(top[0] - from[0], top[2] - from[2]) });
    Object.assign(hop, jump, { path: [from, top], duration: hop.duration });
  }

  // An arrow names a checked landing, not a series of floor targets
  // behind the furniture. Try a clear approach before building the grid.
  function approach(a: Stop, b: Stop, descending = false, directOnly = false): CatRoute | undefined {
    if (a.room !== b.room || !b.support || (raised(a.at) && !a.support)) return;
    const world = maps.get(b.room)!.world;
    const eligible = (id: string) => world.objects.some(o => o.instanceId === id &&
      o.wallAxis === undefined && o.modelId !== 'chairShell');
    if (!eligible(b.support) || (a.support && (!eligible(a.support) || a.support === b.support))) return;
    const name = (id: string) => b.room === origin ? id : b.room + ':' + id;
    const jump = (from: Vec3, to: Vec3, id: string, back?: string) => {
      if (!apartmentFlightClear(from, to, scale)) return;
      if (!raised(from) && !openApproach(b.room, id, shift(from, b.room, -1))) return;
      // Honour a floor approach beyond the furniture frame. A landing
      // shared by two jumps still needs room for a local traffic replan.
      const floorApproach = !descending && !a.support && from === a.at;
      const pair = climbPair(world, shift(from, b.room, -1), shift(to, b.room, -1), name(id), back && name(back),
        floorApproach ? slot(b.room) : undefined);
      if (pair) return descending ? { ...pair[1].leg, path: [to, from] } : { ...pair[0].leg, path: [from, to] };
    };
    const from = a.at, to = b.at;
    const dx = from[0] - to[0], dz = from[2] - to[2], span = Math.hypot(dx, dz);
    if (span < .5 * scale) return;
    const direct = jump(from, to, b.support, a.support);
    if (direct) return { path: direct.path, legs: [direct] };
    if (directOnly) return;
    if (a.support) {
      // Move to the lip of the seat before jumping. A long centre-to-centre
      // distance does not require dropping to the floor between two tops.
      const pads = (at: Vec3, id: string) => [at, ...catTopSteps(world.objects.find(o => o.instanceId === id)!,
        shift(at, b.room, -1), world).map(p => shift(p, b.room))];
      const starts = pads(from, a.support), ends = pads(to, b.support);
      const pairs = starts.flatMap(x => ends.map(y => ({ x, y, cost: pathLength([from, x]) + pathLength([y, to]) })));
      for (const { x, y } of pairs.sort((p, q) => p.cost - q.cost)) {
        if (x === from && y === to) continue;
        const hop = jump(x, y, b.support, a.support);
        if (!hop) continue;
        const legs: CatMotionLeg[] = [hop];
        if (x !== from) legs.unshift({ kind: 'walk', path: [from, x], duration: 0, supportId: name(a.support) });
        if (y !== to) legs.push({ kind: 'walk', path: [y, to], duration: 0, supportId: name(b.support) });
        return { path: [from, ...legs.map(leg => leg.path[1])], legs };
      }
      if (span > 12.7 * scale) return;
    }
    // A lamp or armrest can block the flight even when both tops are
    // reachable. Look for one shared floor contact, with both arcs checked.
    const distances = a.support ? [.5, .25, .75] : [3, 4, 5, 6].map(n => n * scale / span);
    for (const t of distances) {
      if (t >= 1) continue;
      for (const side of [0, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3]) {
        const offset = side * scale / span;
        const foot: Vec3 = [to[0] + t * dx - offset * dz, FLOOR_Y, to[2] + t * dz + offset * dx];
        if (!free(foot) || (!a.support && !clear(from, foot))) continue;
        const first: CatMotionLeg | undefined = a.support ? jump(from, foot, a.support)
          : { kind: 'walk', path: descending ? [foot, from] : [from, foot], duration: 0 };
        if (!first) continue;
        const last = jump(foot, to, b.support);
        if (last && !descending && !a.support && pathLength([from, foot]) > 3 * scale &&
            world.objects.some(o => o.instanceId === b.support && o.modelId === 'kitchenModernIslandSage')) {
          islandApproaches.set(foot, b.room);
        }
        if (last) return descending ? { path: [to, foot, from], legs: [last, first] }
          : { path: [from, foot, to], legs: [first, last] };
      }
    }
  }

  // The furniture graph only samples the placement square. A pad on
  // its edge can have every exit pointing back into the room, even
  // when there is an open aisle on the way to the next drawn stop.
  function addForwardDrops(links: CatTraversalLink[], a: Stop, goal: Vec3) {
    const from = a.at;
    if (!a.support || links.some(link => !raised(link.to) && pathLength([link.from, from]) < 1e-6 &&
        turn(from, link.to, goal) < Math.PI / 4)) return;
    const world = maps.get(a.room)!.world, room = slot(a.room);
    const drops = forwardDrops(world, room, a.support, shift(from, a.room, -1), shift(goal, a.room, -1), foot => {
      const to = shift(foot, a.room);
      return free(to) && apartmentFlightClear(from, to, scale);
    });
    const supportId = a.room === origin ? a.support : a.room + ':' + a.support;
    for (const drop of drops) {
      const to = shift(drop.to, a.room);
      links.push({ from, to, leg: { ...drop.leg, path: [from, to], supportId } });
    }
  }

  const tunnels = new Map<HomeRoomId, ReturnType<typeof chairPassages>>();
  function passagesIn(room: HomeRoomId) {
    let passages = tunnels.get(room);
    if (!passages) {
      passages = chairPassages(maps.get(room)!.world);
      tunnels.set(room, passages);
    }
    return passages;
  }

  // Match a whole stroke in its own room before blocked samples disappear.
  // An imprecise swipe still needs the two exact ends of the checked crawl.
  // Never infer a crawl from the automatic approach or across a pen lift.
  function pinPassages(points: Ink[]) {
    const crossings = new Map<number, { last: number; room: HomeRoomId; from: Vec3; to: Vec3 }>();
    let first = 0;
    while (first < points.length - 1) {
      const p = points[first];
      if (raisedInk(p)) { first++; continue; }
      const at = shift(unprojectFloor(p,FLOOR_Y,width),origin);
      const room = apartmentRoomAt(at[0],at[2]);
      if (!room || !maps.has(room) || !passagesIn(room).length) { first++; continue; }
      const world = maps.get(room)!.world;
      const samples = [{...projectWorld(shift(at,room,-1),world.width), index:first}];
      let end = first;
      while (end+1 < points.length) {
        const q = points[end+1];
        if (q.strokeStart || raisedInk(q)) break;
        const floor = shift(unprojectFloor(q,FLOOR_Y,width),origin);
        if (apartmentRoomAt(floor[0],floor[2]) !== room) break;
        const a = samples.at(-1)!, b = projectWorld(shift(floor,room,-1),world.width);
        const steps = Math.min(128,Math.max(1,Math.ceil(gap(a,b)/7)));
        for (let j=1; j<=steps; j++) samples.push({
          x:a.x+(b.x-a.x)*j/steps, y:a.y+(b.y-a.y)*j/steps, index:end+j/steps,
        });
        end++;
      }
      for (const [i,{last,pass}] of drawnPassages(samples,passagesIn(room),world)) {
        const entry = Math.max(first+1,Math.ceil(samples[i].index));
        crossings.set(entry,{last:Math.min(end-1,Math.floor(samples[last].index)),room,from:pass.from,to:pass.to});
      }
      first = end+1;
    }
    return crossings;
  }

  function search(a: Stop, b: Stop): CatRoute {
    const from = a.at, to = b.at;
    const up = raised(to), down = raised(from);
    if (a.room === b.room) {
      const world = maps.get(a.room)!.world;
      const localFrom = shift(from, a.room, -1), localTo = shift(to, b.room, -1);
      const supportId = (id: string) => a.room === origin ? id : a.room + ':' + id;
      if (a.support && a.support === b.support && up && down) {
        const object = world.objects.find(o => o.instanceId === a.support);
        if (object && catTopSteps(object, localFrom, world).some(p => pathLength([p, localTo]) < .001))
          return { path: [from, to], legs: [{ kind: 'walk', path: [from, to], duration: 0, supportId: supportId(a.support) }] };
      }
      if (!up && !down && pathLength([from, to]) > scale) {
        const pass = passagesIn(a.room).find(p => pathLength([p.from, localFrom]) < .001 && pathLength([p.to, localTo]) < .001);
        if (pass) return { path: [from, to], legs: [{ ...pass.leg, path: [from, to], supportId: supportId(pass.leg.supportId!) }] };
      }
    }
    if (!up && !down && clear(from, to)) return { path: [from, to] };
    const quick = up ? approach(a, b) : down && approach(b, a, true);
    if (quick) return quick;
    const allLinks = down ? linksFor(a.room).slice() : [];
    if (down) {
      // A replay can depart from another seat. Its connector belongs
      // to this search, never to the cached room graph.
      seatLinks(allLinks, a, false);
      addForwardDrops(allLinks, a, to);
    }
    if (up && (!down || a.room !== b.room)) allLinks.push(...linksFor(b.room));
    if (up) seatLinks(allLinks, b, true);
    const links = rimHops.size ? allLinks.filter(link => !rimHops.has(link)) : allLinks;
    const goals = up ? [to] : undefined;
    // Most cells in the full apartment grid are empty space. Search the
    // corners near the stroke and the two doors first. Exact floor anchors
    // avoid snapping a takeoff to the wrong side of a narrow obstacle.
    const anchors = [from, to];
    // Both office and kids' doors are west of the kitchen return. A
    // path between them still has to get around its eastern tip.
    for (const [, , x, z] of RETURNS) {
      if ((from[2] - z) * (to[2] - z) < 0) anchors.push([x, FLOOR_Y, z]);
    }
    for (const id of [a.room, b.room]) {
      const door = slot(id).door;
      if (door) anchors.push([door.x, FLOOR_Y, door.z]);
    }
    for (const link of links) {
      if (!raised(link.from)) anchors.push(link.from);
      if (!raised(link.to)) anchors.push(link.to);
    }
    function axis(k: 0 | 2, base: number[]) {
      const values = anchors.map(p => p[k]);
      const low = Math.min(...values) - 2, high = Math.max(...values) + 2;
      return [...new Set(values.concat(base.filter(v => v >= low && v <= high)))].sort((a, b) => a - b);
    }
    const xs = axis(0, columns ??= corners(0)), zs = axis(2, rows ??= corners(2));
    if (xs.length * zs.length < 5000) {
      const result = searchFloor(from, to, xs, zs, scale, free, clear, links, goals, down);
      if (result.path.length > 1) return result;
    }
    // A round footprint or two rotated chairs can leave an opening between
    // bounds. Use the same fine gap samples as ordinary apartment travel.
    dense ??= gridSamples();
    if (links.length < allLinks.length) {
      const front = searchFloor(from, to, dense.columns, dense.rows, scale, free, clear, links, goals, down);
      if (front.path.length > 1) return front;
    }
    return searchFloor(from, to, dense.columns, dense.rows, scale, free, clear, allLinks, goals, down);
  }

  // The graph samples the rim and the centre separately. At a drawn
  // stop, try the actual floor contact against the requested pad before
  // walking in from the rim or retracing those steps to leave. Work on
  // one span at a time so this can never bypass a touch or a stroke join.
  function directLanding(legs: CatMotionLeg[], stop: Stop, descending: boolean) {
    if (!stop.support || legs.length < 2) return;
    const index = descending ? 0 : legs.length - 2;
    const step = legs[index + (descending ? 0 : 1)], hop = legs[index + (descending ? 1 : 0)];
    if (step.kind !== 'walk' || step.animation || !step.supportId || step.supportId !== hop.supportId ||
        hop.animation !== (descending ? 'jumpOff' : 'jumpOn') || hop.overBackrest) return;
    const foot = hop.path[descending ? 1 : 0];
    if (raised(foot)) return;
    const direct = approach({ at: foot, room: stop.room }, stop, descending, true)?.legs;
    if (direct) legs.splice(index, 2, direct[0]);
  }

  // The graph can send the cat past a pad to a takeoff on its far
  // side. Back up along only the final solver-added floor segment.
  // Never cross a drawn bend or reuse the flight from the old takeoff.
  function earlierTakeoff(legs: CatMotionLeg[], stop: Stop) {
    const run = legs.at(-2), hop = legs.at(-1);
    if (!stop.support || run?.kind !== 'walk' || run.supportId || run.animation ||
        hop?.animation !== 'jumpOn' || hop.overBackrest || pathLength([hop.path[1], stop.at]) > .001) return false;
    const prev = run.path.at(-2), foot = run.path.at(-1)!;
    if (!prev) return false;
    const angle = turn(prev, foot, stop.at);
    if (angle <= Math.PI / 2) return false;
    const length = pathLength([prev, foot]);
    const retreat = Math.min(length - scale, 2.2 * scale);
    if (retreat < scale) return false;
    for (const fraction of [1, .65]) {
      const t = fraction * retreat / length;
      const from: Vec3 = [foot[0] + (prev[0]-foot[0])*t, FLOOR_Y, foot[2] + (prev[2]-foot[2])*t];
      if (turn(prev, from, stop.at) > angle - .25 ||
          apartmentRoomAt(from[0], from[2]) !== stop.room || !free(from) || !clear(prev, from)) continue;
      const direct = approach({ at: from, room: stop.room }, stop, false, true)?.legs?.[0];
      if (!direct || direct.supportId !== hop.supportId) continue;
      legs[legs.length - 2] = { ...run, path: [...run.path.slice(0, -1), from] };
      legs[legs.length - 1] = direct;
      return true;
    }
    return false;
  }

  // The shortest grid crossing hugs a jamb and turns twice in one
  // stride. Widen only the generated approach, leaving both touches
  // in place. The curved path is clearance-checked again by floorRuns.
  function centreDoorways(path: Vec3[]) {
    for (let i=1; i+2<path.length; i++) {
      const a=path[i-1], b=path[i], c=path[i+1], d=path[i+2];
      if (pathLength([b,c])>1 || Math.min(pathLength([a,b]),pathLength([c,d]))<1.2) continue;
      for (const {door} of PLAN_ROOMS) {
        if (!door) continue;
        const axis = door.vertical ? 0 : 2;
        const centre: Vec3 = [door.x,FLOOR_Y,door.z];
        if ((b[axis]-centre[axis])*(c[axis]-centre[axis])>=0 ||
            Math.max(pathLength([b,centre]),pathLength([c,centre]))>door.width/2) continue;
        const span = Math.sign(c[axis]-b[axis])*2*scale;
        const entry: Vec3 = [...centre], exit: Vec3 = [...centre];
        entry[axis]-=span;
        exit[axis]+=span;
        if (clear(a,entry) && clear(entry,exit) && clear(exit,d)) {
          path[i]=entry;
          path[i+1]=exit;
        }
        break;
      }
    }
  }

  function connect(a: Stop, b: Stop): CatRoute {
    const key = a.at.join() + ':' + b.at.join();
    const cached = routes.get(key);
    if (cached) return cached;
    const route = search(a, b);
    if (!a.support && !b.support && a.room !== b.room) {
      if (!route.legs) centreDoorways(route.path);
      else if (route.legs.length === 1 && route.legs[0].kind === 'walk' && !route.legs[0].animation)
        centreDoorways(route.legs[0].path);
    }
    if (route.legs) {
      const count = route.legs.length;
      directLanding(route.legs, a, true);
      directLanding(route.legs, b, false);
      if (earlierTakeoff(route.legs, b) || route.legs.length !== count)
        route.path = route.legs.flatMap((leg, i) => leg.path.slice(i ? 1 : 0));
    }
    if (routes.size >= 192) routes.delete(routes.keys().next().value!);
    routes.set(key, route);
    return route;
  }

  // Ease a straight braking run onto the tangent of the wall. Keep
  // both the flag and the approach fixed. A crowded or already bent
  // approach retains its original steps and turns the head in place.
  function roundWallFinish(leg: CatMotionLeg, along: 0 | 2, sign: number, checkpoint?: Vec3) {
    const path = leg.path, end = path.at(-1)!;
    const span = 3.4 * scale;
    // Keep the approach to a nearby replay checkpoint and a straight
    // through a shoulder-width gap on the original line.
    if (checkpoint && pathLength([checkpoint,end]) <= span) return;
    if (!leg.cutWindows && !path.every(roomy)) return;
    const tail: Vec3[] = [end];
    let length = 0;
    for (let i=path.length-2; i>0; i--) {
      const p = path[i];
      length += pathLength([p,path[i+1]]);
      const d = pathLength([p,end]);
      if (length > d*1.001) return;
      if (d >= span) {
        if (tail.length < 8 || !clear(p,tail.at(-1)!)) return;
        path.splice(i+1,tail.length,...tail.reverse());
        leg.trailLength = pathLength(path);
        return true;
      }
      const blend = (1-d/span)**3;
      const at: Vec3 = [p[0]+(end[0]-p[0])*blend,p[1],p[2]+(end[2]-p[2])*blend];
      at[along] -= sign*d*blend;
      if (!free(at) || !clear(at,tail.at(-1)!)) return;
      tail.push(at);
    }
  }

  // The floor marker checks the torso. At a wall the muzzle can still
  // reach the plaster. Turn along it during braking, without moving the
  // marker or adding a pivot after the last stride.
  function faceAlongWall(leg: CatMotionLeg, checkpoint?: Vec3) {
    if (leg.kind !== 'walk' || leg.supportId || leg.animation || !leg.trailLength ||
        leg.duration - (leg.turnDuration ?? 0) < .72 || leg.exitHeading !== undefined) return;
    const end = leg.path.at(-1)!, prior = leg.path.at(-2)!;
    const yaw = Math.atan2(end[0]-prior[0], end[2]-prior[2]);
    const reach = 1.15 * scale;
    const noseX = end[0] + reach * Math.sin(yaw), noseZ = end[2] + reach * Math.cos(yaw);
    for (const [left, top, right, bottom] of APARTMENT_WALL_BOUNDS) {
      if (noseX < left-.12 || noseX > right+.12 || noseZ < top-.12 || noseZ > bottom+.12) continue;
      const along = right-left > bottom-top ? 0 : 2;
      const axis = along === 0 ? 2 : 0;
      const sign = end[along] < prior[along] - 1e-6 ? -1 : 1;
      const front: Vec3 = [...end], back: Vec3 = [...end];
      front[along] += sign * reach;
      back[along] -= sign * reach;
      if (Math.abs(end[axis]-prior[axis]) < 1e-5 || !clear(end,front) || !clear(end,back)) continue;
      const heading = Math.atan2(front[0]-end[0],front[2]-end[2]);
      const turn = Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw));
      if (Math.abs(turn) < .2) continue;
      const curved = Math.abs(turn) > 1.1 && roundWallFinish(leg,along,sign,checkpoint);
      leg.exitHeading = heading;
      // Start steering during the braking stride so the shoulders
      // can clear the trim at 3.65 rad/s before the wrists plant.
      leg.exitTurnTime = Math.min(curved ? .43 : .46, leg.duration - (leg.turnDuration ?? 0) - .32);
      return;
    }
  }

  // Within the jamb clearance the finger cannot identify a valid floor
  // on either side. Stay on the approach side, including at a corner.
  function wallLanding(point: Vec3, prior: Vec3) {
    const at: Vec3 = [...point];
    const margin = .55 * scale + .093;
    for (const [x, z, endX, endZ] of partitions) {
      const axis = x === endX ? 0 : 2, along = axis === 0 ? 2 : 0;
      const wall = axis === 0 ? x : z, low = axis === 0 ? z : x, high = axis === 0 ? endZ : endX;
      if (Math.abs(at[axis] - wall) > margin || at[along] < low || at[along] > high) continue;
      const side = Math.sign(prior[axis] - wall);
      if (side) {
        // Only a release inside the forbidden strip needs a new marker.
        // Leave room for whiskers beside the trim. Keep existing legal
        // flags, including those loaded from older drawings, unchanged.
        at[axis] = wall + side * (margin + .01);
        const beside: Vec3 = [...at];
        beside[axis] += side * .24 * scale;
        if (clear(at,beside)) at[axis] = beside[axis];
      }
    }
    return at;
  }

  function landing(marker: typeof markers[number]): Stop | undefined {
    const { room, id } = marker;
    return { room, at: marker.at, support: id };
  }

  function floor(point: Vec3, finish: boolean, prior: Vec3): Stop | undefined {
    const at = finish ? wallLanding(point, prior) : point;
    const room = apartmentRoomAt(at[0], at[2]);
    if (!room || !worlds[room]) return;
    if (free(at)) return { at, room };
    // The last touch can overlap the rim of a pillow or a plant. Settle
    // beside it without crossing a partition or changing the target room.
    if (finish) for (let ring = 1; ring <= 6; ring++) {
      const radius = ring * .3 * scale;
      for (let i = 0; i < 16; i++) {
        const angle = Math.PI * i / 8;
        const p: Vec3 = [at[0] + radius * Math.cos(angle), FLOOR_Y, at[2] + radius * Math.sin(angle)];
        if (apartmentRoomAt(p[0], p[2]) === room && free(p)) return { at: p, room };
      }
    }
    // A broad bed can cover every nearby floor sample in the overview.
    // Only at lift-off, offer that object's checked landing instead of
    // discarding the stroke. Never attract a pass under a shelf.
    if (!finish) return;
    const p = shift(at, room, -1);
    for (const o of worlds[room].objects) {
      if (!o.solid || o.wallAxis !== undefined || p[0] < o.min[0] || p[0] > o.max[0] ||
          p[2] < o.min[2] || p[2] > o.max[2]) continue;
      const marker = markers.find(m => m.room === room && m.id === o.instanceId);
      if (marker) return landing(marker);
    }
  }

  // A shaky stroke along a partition can graze its other side and send
  // the cat through a distant door twice. Slide only shallow excursions
  // along that wall. Never move an explicit join, landing or destination.
  function slideGrazes(stops: Touch[]) {
    // At a room change the new stroke may start just inside the old
    // room, pointing into the jamb. Keep the saved end and let the door
    // search join it to the far side instead of running up to the wall
    // and reversing. Taps, continuous bends and landings stay explicit.
    for (let i = 1; i < stops.length - 1; i++) {
      const a = stops[i - 1], b = stops[i], c = stops[i + 1];
      if (!b.ink.strokeStart || b.pinned || !a.pinned || a.support || c.support ||
          a.room !== b.room || b.room === c.room || pathLength([a.at, b.at]) > 2.5 * scale) continue;
      const door = slot(b.room).door ?? slot(c.room).door;
      if (!door || Math.hypot(a.at[0] - door.x, a.at[2] - door.z) > door.width ||
          turn(a.at, b.at, [door.x, FLOOR_Y, door.z]) < 2 || clear(b.at, c.at)) continue;
      stops.splice(i, 1);
    }
    for (const [x, z, endX, endZ] of partitions) {
      const axis = x === endX ? 0 : 2, along = axis === 0 ? 2 : 0;
      const wall = axis === 0 ? x : z, low = axis === 0 ? z : x, high = axis === 0 ? endZ : endX;
      for (let i = 1; i < stops.length - 1; i++) {
        const side = Math.sign(stops[i - 1].at[axis] - wall);
        if (!side || (stops[i].at[axis] - wall) * side >= 0) continue;
        let j = i;
        while (j < stops.length && (stops[j].at[axis] - wall) * side < 0) {
          const { pinned, at } = stops[j];
          if (pinned || Math.abs(at[axis] - wall) > 2 * scale || at[along] < low || at[along] > high) break;
          j++;
        }
        if (j === i || j === stops.length || (stops[j].at[axis] - wall) * side <= 0 ||
          clear(stops[i - 1].at, stops[i].at) || clear(stops[j - 1].at, stops[j].at)) continue;
        // A grazing point beside a door may slide right into the jamb.
        // If the original neighbours can see each other, use that chord.
        if (clear(stops[i - 1].at, stops[j].at)) {
          stops.splice(i, j - i);
          i--;
          continue;
        }
        for (let k = i; k < j; k++) {
          const at: Vec3 = [...stops[k].at];
          at[axis] = wall + side * (.55 * scale + .14);
          const room = apartmentRoomAt(at[0], at[2]);
          if (room && worlds[room] && free(at)) stops[k] = { ...stops[k], at, room };
          else {
            // The nearest point may be inside the perpendicular jamb.
            // Let the door search join the two retained floor samples.
            stops.splice(k, 1);
            k--;
            j--;
          }
        }
      }
    }
  }

  function plan(points: Ink[], approachFrom?: Vec3, supportedRun?: CatMotionLeg[]): TrailResult {
    const departure = approachFrom ?? start;
    const initial = stopAt(departure);
    // If a loop runs slightly past the start, the cat's body is still
    // over it. Don't backtrack a few centimetres and pivot twice.
    const gapToStart = pathLength([start, departure]);
    const onLoop = approachFrom && gapToStart <= 1.65 * scale && points.length >= 5 &&
      pathLength([departure, unprojectFloor(points.at(-1)!, FLOOR_Y, width)]) < .02 &&
      points.some(p => pathLength([start, unprojectFloor(p, FLOOR_Y, width)]) > 3 * scale);
    const overlap = approachFrom && !raised(start) && !raised(departure) &&
      (gapToStart <= .85 * scale || onLoop) && clear(initial.at, shift(start, origin)) &&
      // On a very short straight the return trip is the entire approach.
      points.some(p => pathLength([start,unprojectFloor(p,p.surfaceY ?? FLOOR_Y,width)]) > 1.7 * scale);
    const join = !overlap && approachFrom ? start : undefined;
    const fail: TrailResult = { beats: [], blocked: 0, fault: points.at(-1), preview: [], jumps: 0 };
    if (!source || points.length < 2 || !departure.every(Number.isFinite) || (!raised(departure) && !free(initial.at))) return fail;
    const touches: Touch[] = [{ ...initial, index: 0, ink: join ? projectWorld(departure, width) : points[0], pinned: true }];
    // Pin the start before simplification, then time the whole path once.
    // The approach and first drawn stride share a pace table and tangent.
    if (join) {
      const first = stopAt(join);
      if (raised(join) ? !first.support : !free(first.at)) return fail;
      touches.push({ ...first, index: 0, ink: points[0], pinned: true });
    }
    let distance = 0;
    const unit = width / 360;
    const limit = Math.min(points.length, 1024);
    const crossings = !supportedRun && pinPassages(points.length > limit ? points.slice(0, limit) : points);
    let covered = -1;
    for (let i = 0; !supportedRun && i < limit; i++) {
      const p = points[i];
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return fail;
      if (!i) continue;
      distance += gap(points[i - 1], p);
      if (distance > 3600 * unit) break;
      if (i <= covered) continue;
      const crossing = crossings && crossings.get(i);
      if (crossing) {
        const { room, from, to, last } = crossing;
        for (const point of [from,to]) {
          const at = shift(point,room);
          touches.push({at, room, index:i, ink:projectWorld(local(at),width), pinned:true});
        }
        covered = last;
        if (i <= covered) continue;
      }
      const finish = i === points.length - 1 || !!points[i + 1]?.strokeStart;
      if (p.surfaceY !== undefined && p.surfaceY > FLOOR_Y + .01) {
        const stop = stopAt(unprojectFloor(p, p.surfaceY, width));
        if (!stop.support) return fail;
        touches.push({ ...stop, ink: p, index: i, pinned: true });
        continue;
      }
      const ground = shift(unprojectFloor(p, FLOOR_Y, width), origin);
      // When the lap has crossed its own start, the first few samples
      // are behind the cat. Never discard a lift, a jump or a crawl.
      if (overlap && onLoop && touches.length === 1 && !finish && !p.strokeStart && !('id' in p) &&
          pathLength([ground, shift(start, origin)]) < gapToStart && clear(initial.at, ground)) continue;
      const zone = apartmentRoomAt(ground[0], ground[2]);
      // The gesture planner already picked the lift-off in screen pixels.
      // A second wide hit test here would override its aisle decision.
      let best = finish ? .01 : 2 * unit;
      let surface: Stop | undefined;
      for (const marker of markers) {
        const d = gap(p, marker.screen);
        if (d >= best) continue;
        // A high shelf may project over a different room's passage.
        // Keep explicit taps/joins, never intercept a stroke through it.
        if (marker.room !== zone && ((!finish && !('id' in p)) || d > .01)) continue;
        const pad = landing(marker);
        if (pad) { surface = pad; best = d; }
      }
      // Remove invalid touches before simplification, so a bend clipped
      // by the outline keeps both its approach and its return direction.
      const prior = touches.at(-1)!;
      const target = surface ?? floor(ground, finish, prior.at);
      if (!target) continue;
      if (surface && pathLength([prior.at, surface.at]) < 1e-6) {
        prior.index = i;
        prior.ink = p;
        continue;
      }
      touches.push({ ...target, ink: p, index: i, pinned: finish || !!surface });
    }
    if (touches.length < 2) return fail;
    let at = initial, reached = 0, length = 0;
    const raw: CatMotionLeg[] = [];
    // The approach must not spend one of the drawing's 64 bends.
    const stops = supportedRun ? touches : join ? [touches[0], touches[1], ...bends(touches.slice(1), 3 * unit)]
      : [touches[0], ...bends(touches, 3 * unit)];
    slideGrazes(stops);
    for (const target of stops.slice(1)) {
      if (pathLength([at.at, target.at]) < 1e-6) { reached = target.index; continue; }
      const route = connect(at, target);
      if (route.path.length < 2) {
        if (target.pinned) break;
        continue;
      }
      // Doorways can double the floor distance of a short overview
      // stroke. Leave room for a full apartment loop with several tops,
      // while keeping the input and final playback time bounded.
      if (join && target === touches[1]) {
        if (pathLength(route.path) > 40) break;
      } else if ((length += pathLength(route.path)) > 120) break;
      for (const leg of route.legs ?? [{ kind: 'walk' as const, path: route.path, duration: 0 }]) {
        const prior = raw.at(-1);
        if (leg.kind === 'walk' && !leg.animation && prior?.kind === 'walk' && !prior.animation &&
          prior.supportId === leg.supportId) prior.path.push(...leg.path.slice(1));
        else raw.push({ ...leg, path: leg.path.slice(), duration: leg.duration - (leg.turnDuration ?? 0), turnDuration: undefined });
      }
      at = target;
      reached = target.index;
    }
    if (!raw.length) return fail;
    const legs = pace(raw, scale, clear, roomy, join && !raised(join) ? touches[1].at : undefined);
    for (let i = 1; i < legs.length; i++) linkStride(legs[i-1], legs[i]);
    paceTrailLaunches(legs, scale);
    // Reserve room to rise past the counter before runOut shortens
    // the same run and gives it the speed of the preceding landing.
    // Otherwise the standing-start comparison can reject a safe retreat.
    for (let i = 1; i < legs.length; i++) islandTakeoff(legs[i-1], legs[i]);
    for (let i = 1; i < legs.length; i++) {
      const landing = legs[i-1];
      turnOnLanding(landing, legs[i]);
      runOut(landing, legs[i], legs[i + 1]);
      // The tail sweeps farther than the feet on a reversal. Check the
      // actual objects on this top in its own room once, before playback.
      if (landing.animation === 'jumpOn' && landing.supportId && Math.abs(landing.landingTurn ?? 0) > 2) {
        const room = PLAN_ROOMS.find(r => landing.supportId!.startsWith(r.id + ':'))?.id ?? origin;
        const support = room === origin ? landing.supportId : landing.supportId.slice(room.length + 1);
        const [x,y,z] = shift(landing.path[1], room, -1);
        if (worlds[room]?.objects.some(o => o.supportId === support && o.max[1] > y + .55 * scale &&
          Math.hypot(Math.max(o.min[0]-x,0,x-o.max[0]), Math.max(o.min[2]-z,0,z-o.max[2])) < 1.8 * scale))
          landing.tuckTail = true;
      }
    }
    if (!supportedRun?.length) faceAlongWall(legs.at(-1)!, join && shift(join,origin));
    for (const leg of legs) {
      if (leg.supportId && leg.kind === 'walk' && !leg.animation && leg.exitTurnTime) {
        const room = PLAN_ROOMS.find(r => leg.supportId!.startsWith(r.id + ':'))?.id ?? origin;
        const id = room === origin ? leg.supportId : leg.supportId.slice(room.length + 1);
        const board = worlds[room]?.objects.find(o => o.instanceId === id);
        if (board && Math.abs(leg.path[0][1] - board.max[1]) < .01 &&
            Math.min(board.max[0] - board.min[0], board.max[2] - board.min[2]) < 2.5 * scale) {
          leg.board = [local(shift(board.min, room)), local(shift(board.max, room))];
        }
      }
      leg.path = leg.path.map(local);
      if (leg.stepTo) leg.stepTo = local(leg.stepTo);
    }
    if (supportedRun?.length) {
      // Preserve the exact dismount and room-specific underpasses. At a
      // raised start there is no shared floor stride to retime. Blend the
      // new landing with the first step without mutating the saved run.
      const last = legs.at(-1)!;
      const first = { ...supportedRun[0] };
      const angle = last.path.length > 1 && first.path.length > 1
        ? turn(last.path.at(-2)!, first.path[0], first.path[1]) : 0;
      if (angle > .05) {
        first.turnDuration = catTurnDuration(angle);
        first.duration += first.turnDuration;
        turnOnLanding(last, first);
      }
      legs.push(first, ...supportedRun.slice(1));
      at = stopAt(legs.at(-1)!.stepTo ?? legs.at(-1)!.path.at(-1)!);
      reached = points.length - 1;
    }
    legs[0].path[0] = departure;
    if (join && !raised(join)) {
      // Traffic may replace part of the approach. A self-crossing must
      // not let the bypass skip the start and jump to the return leg.
      for (const leg of legs) {
        if (leg.kind !== 'walk' || leg.supportId || leg.animation) continue;
        let closest = .22;
        for (let i=0; i<leg.path.length; i++) {
          const p = leg.path[i], gap = Math.hypot(p[0]-join[0],p[2]-join[2]);
          if (gap < closest) { closest = gap; leg.replayJoin = i; }
          if (leg.replayJoin !== undefined && gap > .3) break;
        }
        if (leg.replayJoin !== undefined) break;
      }
    }
    const path = legs.length === 1 && !legs[0].stepTo ? legs[0].path
      : legs.flatMap((leg, i) => leg.path.slice(i ? 1 : 0).concat(leg.stepTo ? [leg.stepTo] : []));
    const duration = legs.reduce((time, leg) => time + leg.duration, 0);
    if (!Number.isFinite(duration) || duration <= 0 || duration > (join ? 140 : 100)) return fail;
    const native = { path, legs, duration, distance: pathLength(path), gait: 'run' as const, jump: false,
      awaitCompletion: true, apartment: at.room, apartmentEntry: shift(at.at, at.room, -1) };
    const preview = previewInk(legs, width);
    return { beats: [{ stop: 0, target: 'drawn', mood: 'idle', animation: 'walk', position: preview.at(-1)!,
      native, durationMs: duration * 1000, moveMs: duration * 1000 }], preview,
      blocked: undefined, fault: undefined, jumps: legs.filter(leg => leg.kind === 'hop').length,
      trimmed: reached < points.length - 1 ? points.slice(reached) : undefined };
  }
  function freeInk(p: Ink) {
    return free(shift(unprojectFloor(p, FLOOR_Y, width), origin));
  }
  function supportAt(position: Vec3) {
    const { room, support, at } = stopAt(position);
    if (!support) return;
    const world = maps.get(room)!.world, object = world.objects.find(o => o.instanceId === support);
    if (!object) return;
    const local = shift(at, room, -1);
    const marker = markers.find(m => m.room === room && m.id === support);
    if (marker && pathLength([marker.at, at]) < .001) return { room, id: support };
    if (object.seat && pathLength([object.seat, local]) < .001) return { room, id: support, seat: true as const };
    return { room, id: support, step: rotate(translated(local, object.position, -1), -object.heading) };
  }
  return { plan, freeInk, supportAt, perches: markers.map(({ id, room, screen, at }) => ({
    ...screen, room, surfaceY: at[1], id: room === origin ? id : room + ':' + id,
  })) };
}
