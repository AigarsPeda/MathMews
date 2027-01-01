import { catJourneyGait, type CatGait } from '@/utils/native-cat-gaits';
import type { CatSprint } from '@/utils/cat-ground-motor';
import { steerCatPath, roundCatPath, catPacedPath, catWalkTiming, CAT_LANDING_WALK_PHASE, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { catTurnDuration } from '@/utils/native-cat-turn';
import { buildCatTraversalLinks, catCrawlLinks, type CatTraversalLink } from '@/utils/native-cat-traversal';
import { type Vec3, FLOOR_Y, type NativeRoomWorld, type NativeRoomObject, type CatBrushPass, type NativeTravel } from '@/utils/native-room-geometry';
import { isFree, clearLine } from '@/utils/native-room-collisions';

export function findCatCrawlPass(world: NativeRoomWorld, turn: number) {
  const links=catCrawlLinks(world,point=>isFree(point,world));
  return links[turn%links.length];
}

/** A cheek/shoulder pass along sturdy furniture, with clear space at both ends. */
export function findCatBrushPass(world: NativeRoomWorld, turn: number): CatBrushPass | undefined {
  const scale=world.catScale, compact={...world,radius:Math.min(world.radius,.40*scale)};
  const candidates:CatBrushPass[]=[];
  for(const object of world.objects) {
    if(!object.solid || object.opened || object.movable || object.min[1]>FLOOR_Y+.2*scale
      || object.max[1]<FLOOR_Y+scale || !/^(sofa|bedroomWardrobe|bedroomDresser|bookcase|cupboard|kitchenIsland|kitchenCounter|kitchenFridge|bedroomChest)/.test(object.modelId))continue;
    const neighbors={...world,objects:world.objects.filter(other=>other!==object)};
    for(const axis of [0,2])for(const side of [-1,1]) {
      const along=axis===0?2:0,from:Vec3=[0,FLOOR_Y,0],to:Vec3=[0,FLOOR_Y,0];
      from[axis]=to[axis]=(side<0?object.min[axis]:object.max[axis])+side*(.48*scale+.02);
      from[along]=object.min[along]-1.2*scale;to[along]=object.max[along]+1.2*scale;
      if(!isFree(from,world)||!isFree(to,world)||!clearLine(from,to,compact)||!clearLine(from,to,neighbors))continue;
      const heading=Math.atan2(to[0]-from[0],to[2]-from[2]);
      const toward=axis===0?-side*Math.cos(heading):side*Math.sin(heading);
      candidates.push({from,to,side:toward,instanceId:object.instanceId});
    }
  }
  return candidates[turn%candidates.length];
}

/** Share one floor occupancy scan across all approach repairs in a layout build.
 * This cache belongs to the build, so live physics/mutable previews cannot leave
 * stale obstacles in a later navigation query. */
export function createFloorSearch(world: NativeRoomWorld) {
  let freeFloor: Vec3[] | undefined;
  // Spawn repair must use exactly the same doors, feeders and footprints as routing.
  const free = (x: number, z: number) => isFree([x, FLOOR_Y, z], world);
  return (point: Vec3): Vec3 => {
    if (free(point[0], point[2])) return point;
    if (!freeFloor) {
      freeFloor = [];
      for (let x = -2.2; x <= 2.2; x += .1) for (let z = -2.2; z <= 2.2; z += .1)
        if (free(x, z)) freeFloor.push([x, FLOOR_Y, z]);
    }
    let best: Vec3 | undefined, distance = Infinity;
    for (const candidate of freeFloor) {
      const dx = candidate[0] - point[0], dz = candidate[2] - point[2];
      const squared = dx * dx + dz * dz;
      if (squared < distance) { distance = squared; best = candidate; }
    }
    if (best) return [...best];
    // An overfilled legacy room can still support the cat above its furniture.
    const top = world.objects.filter(o => o.solid && point[0] > o.min[0] - world.radius && point[0] < o.max[0] + world.radius && point[2] > o.min[2] - world.radius && point[2] < o.max[2] + world.radius).reduce((y, o) => Math.max(y, o.max[1]), FLOOR_Y);
    return [point[0], top + .01, point[2]];
  };
}
export function nearestFree(point: Vec3, world: NativeRoomWorld): Vec3 {
  return createFloorSearch(world)(point);
}

/** The two open front edges match the left/right room controls. */
export function nativeRoomEdge(world: NativeRoomWorld, side: -1 | 1): Vec3 {
  const edge = 2.35 - world.radius;
  return nearestFree(side === 1 ? [edge, FLOOR_Y, 1] : [1, FLOOR_Y, edge], world);
}
/** Walk into a revised floor command or standing departure when a curve fits.
 * Runs once on the JS thread; drawing uses only these validated samples. */
export function movingCatRoute(travel: NativeTravel | undefined, position: Vec3, heading: number, speed: number, world?: NativeRoomWorld, fromRest = false, fromLanding = false) {
  if(!world || !travel || travel.jump || travel.legs?.length || travel.bed || travel.bathroom || travel.blocked
    || travel.elapsed || travel.path.length<2 || Math.abs(position[1]-FLOOR_Y)>.04 || !fromRest&&speed<.5*world.catScale)return undefined;
  // Shared-value arrays can expose indices without Array prototype methods.
  // Materialize the route before passing it to the JS-side steering helpers.
  const source: Vec3[] = [];
  for(let i=0;i<travel.path.length;i++)source.push([travel.path[i][0],travel.path[i][1],travel.path[i][2]]);
  // A tiny reposition should not become a wide detour. Contact passes keep
  // their authored approach; ordinary standing departures can begin walking.
  if(fromRest && (pathLength(source)<(fromLanding?1.5:2.5)*world.catScale || travel.brushSide!==undefined))return undefined;
  // The landing's remaining support feet need one short forward step before
  // the shoulders turn across them. Starting curvature immediately can pull
  // those planted paws beyond leg reach during impact recovery.
  const start:Vec3=fromLanding ? [position[0]+Math.sin(heading)*.6*world.catScale,position[1],position[2]+Math.cos(heading)*.6*world.catScale] : position;
  if(fromLanding && !clearLine(position,start,world))return undefined;
  let continuation=source;
  if(fromLanding) {
    // Paced samples behind the forward recovery step are not new waypoints.
    // Join a point ahead; the curve still validates every replacement chord.
    const ahead=source.findIndex(point=>(point[0]-start[0])*Math.sin(heading)+(point[2]-start[2])*Math.cos(heading)>.10*world.catScale);
    continuation=[start,...source.slice(ahead<0?source.length-1:Math.max(1,ahead))];
  }
  const curve=steerCatPath(continuation,start,heading,world.catScale,(a,b)=>clearLine(a,b,world),true);
  if(!curve)return undefined;
  if(fromLanding)curve.unshift(position);
  const path=catPacedPath(curve,world.catScale);
  const roomyWorld={...world,radius:world.radius+.16*world.catScale};
  const timing=catWalkTiming(path,world.catScale,travel.gait??'walk',p=>isFree(p,roomyWorld),travel.through,
    false,undefined,travel.prepareJump ? 'standing' : undefined);
  return {path,...timing,startSpeed:fromRest?0:speed};
}

/** Navigation runs when a command/layout changes, never on the render thread. */
export function findRoomPath(start: Vec3, target: Vec3, world: NativeRoomWorld): Vec3[] {
  return searchRoomRoute(start, target, world).path;
}

export type CatRoute = { path: Vec3[]; legs?: CatMotionLeg[] };
/** Use the same stride handoff for a local errand and an apartment crossing. */
export function paceCatLegs(legs: CatMotionLeg[], scale: number, intent: string, through: boolean,
  roomy?: (point: Vec3) => boolean, gait?: CatGait, sprint: CatSprint = false, nearDoor?: (point: Vec3) => boolean) {
  return legs.map((leg, index) => {
    if (leg.kind === 'walk' && !leg.animation) {
      const path = catPacedPath(leg.path, scale, !!sprint && !leg.supportId);
      const pace = leg.supportId ? 'walk' : gait ?? catJourneyGait(intent, pathLength(path), scale);
      // A stationary jump needs a walking approach to plant both hind feet.
      // linkRunningTakeoffs can replace it with a matched, continuous launch.
      // Protect the catch without disabling every later bend on a
      // long floor exit. Keep the planted timing for the next jump.
      const landing = sprint === 'gallop' && legs[index-1]?.kind === 'hop';
      const jump = legs[index + 1]?.kind === 'hop' || (landing && pathLength(path) < 10 * scale)
        ? 'standing' : undefined;
      // The trail planner splits consecutive floor runs at a reversal.
      const departure = legs[index+1];
      const jumpApproach = jump && departure?.animation === 'jumpOn' && leg.trailLength &&
        leg.trailLength > 7 * scale && !leg.supportId;
      // Only a separate turn before lift-off gives the wrists time to
      // brake from a faster cut. Keep linked jumps on their solved clock.
      const before = path.at(-2), from = path.at(-1)!;
      const pivotLaunch = !!(jumpApproach && !landing && before &&
        Math.cos(Math.atan2(from[0]-before[0],from[2]-before[2]) -
          Math.atan2(departure.path[1][0]-from[0],departure.path[1][2]-from[2])) < Math.cos(.8));
      const bounds = sprint === 'gallop' && (!jump || jumpApproach) ? {
        drift: !!leg.trailLength && !leg.supportId && (!jump || pivotLaunch) && !(jump && nearDoor && path.some(nearDoor)),
        nearDoor,
        start: landing ? 'landing' : legs[index-1]?.kind === 'walk' && !legs[index-1].animation ? 'pivot' : undefined,
        end: jumpApproach ? 'jump' : legs[index+1]?.kind === 'walk' && !legs[index+1].animation ? 'pivot' : undefined,
      } as const : undefined;
      return { ...leg, path, ...catWalkTiming(path, scale, pace, roomy,
        through && index === legs.length - 1, !leg.supportId && sprint, undefined, jump, 0, bounds) };
    }
    const next = legs[index + 1];
    if (leg.kind !== 'hop' || next?.kind !== 'walk' || next.animation) return leg;
    const turn = leg.turnDuration ?? 0;
    return { ...leg, landingWalk: true, duration: turn + (leg.duration - turn) * CAT_LANDING_WALK_PHASE };
  });
}

export function catRouteLinks(world: NativeRoomWorld) {
  const free = (point: Vec3) => isFree(point, world);
  return buildCatTraversalLinks(world, free);
}

/** A* over floor cells and directed furniture connections. Costs include jump recovery. */
export function findCatRoomRoute(start: Vec3, target: Vec3, world: NativeRoomWorld): CatRoute {
  if (clearLine(start, target, world)) return { path: [start, target] };
  // Prefer a stable floor approach while a door is swinging. Keep the
  // same traversal fallback for a target cut off by an obstacle course.
  if (world.fridgeDoorClearance) {
    const floor = searchRoomRoute(start, target, world);
    if (floor.path.length > 1) return floor;
  }
  return searchRoomRoute(start, target, world, catRouteLinks(world));
}

/** Only an actual support node can complete a climb. Projecting it to the
 * nearest free floor cell would let a cat walk straight through a cabinet. */
export function climbToWorktop(start: Vec3, object: NativeRoomObject, world: NativeRoomWorld) {
  const free = (point: Vec3) => isFree(point, world);
  if (!free(start) || object.opened) return;
  const links = buildCatTraversalLinks(world, free, object);
  const reachable = [...new Set(links.filter(link => link.leg.supportId === object.instanceId && link.leg.kind === 'hop' && link.to[1] > FLOOR_Y).map(link => link.to))];
  if (!reachable.length) return;
  const route = searchRoomRoute(start, reachable[0], world, links, reachable);
  return route.legs ? route : undefined;
}

export function searchRoomRoute(start: Vec3, target: Vec3, world: NativeRoomWorld, links: CatTraversalLink[] = [], goals?: Vec3[], fromSupport = false): CatRoute {
  const end = goals ? target : nearestFree(target, world);
  if (!fromSupport && !isFree(start, world))
    start = nearestFree(start, world);
  if (!fromSupport && !goals && clearLine(start, end, world))
    return { path: [start, end] };
  // Include the usable floor edges: a narrow passage next to a furnishing can
  // lie entirely between the regular grid's last column and the room boundary.
  const limit = 2.32 - Math.min(world.radius, .5 * world.catScale) - .001;
  const coordinates = [-limit, ...Array.from({ length: 45 }, (_, i) => -2.2 + i * .1)
    .filter(v => Math.abs(v) < limit), limit];
  return searchFloor(start, end, coordinates, coordinates, world.catScale,
    p => isFree(p, world), (a, b) => clearLine(a, b, world), links, goals, fromSupport);
}

export function searchFloor(start: Vec3, end: Vec3, columns: number[], rows: number[], scale: number,
  availableAt: (p: Vec3) => boolean, clear: (a: Vec3, b: Vec3) => boolean, links: CatTraversalLink[] = [], goals?: Vec3[], fromSupport = false,
  shapeApproach?: (path: Vec3[]) => Vec3[]): CatRoute {
  const count = columns.length;
  const points: Vec3[] = Array.from({ length: count * rows.length }, (_, i) =>
    [columns[i % count], FLOOR_Y, rows[Math.floor(i / count)]]);
  const point = (i: number) => points[i];
  // Check only the cells A* visits. A full apartment has thousands of
  // floor samples but a jump usually needs only a few nearby connections.
  const available: boolean[] = [];
  const free = (id: number) => available[id] ??= availableAt(points[id]);
  const connection = (p: Vec3) => {
    const distance = (id: number) => (p[0] - points[id][0]) ** 2 + (p[2] - points[id][2]) ** 2;
    let closest: number | undefined, best = .2 ** 2;
    for (let z = 0; z < rows.length; z++) {
      if (Math.abs(rows[z] - p[2]) > .2) continue;
      for (let x = 0; x < count; x++) {
        const id = z * count + x, d = distance(id);
        if (d < best && free(id)) { closest = id; best = d; }
      }
    }
    if (closest !== undefined && clear(p, points[closest])) return closest;
    // The nearest grid point can lie behind a thin obstacle in a tight
    // passage. Keep the exact, visible connection in that case as well.
    return Array.from({ length: count * rows.length }, (_, id) => ({ id, distance: distance(id) }))
      .sort((a, b) => a.distance - b.distance).find(node => free(node.id) && clear(p, points[node.id]))?.id;
  };
  const extra = new Map<number, { to: number; leg?: CatMotionLeg; cost: number }[]>();
  const addEdge = (from: number, to: number, leg?: CatMotionLeg) => {
    const distance = pathLength([points[from], points[to]]);
    const cost = leg ? Math.max(distance, leg.duration * 1.8 * scale + .08 * scale) : distance;
    const outgoing = extra.get(from);
    if (outgoing) outgoing.push({ to, leg, cost });
    else extra.set(from, [{ to, leg, cost }]);
  };
  const anchors = new Map<string, number>();
  const anchor = (p: Vec3) => {
    const key = p.map(v => v.toFixed(6)).join(':');
    const existing = anchors.get(key);
    if (existing !== undefined) return existing;
    const id = points.length;
    points.push(p); anchors.set(key, id);
    if (Math.abs(p[1] - FLOOR_Y) < .01) {
      const floor = connection(p);
      if (floor !== undefined) { addEdge(id, floor); addEdge(floor, id); }
    }
    return id;
  };
  for (const link of links) addEdge(anchor(link.from), anchor(link.to), link.leg);
  // A continuation from a tabletop must leave via a validated support
  // edge. Never connect that elevated start directly to a floor cell.
  const first = fromSupport ? anchor(start) : connection(start), last = goals ? undefined : connection(end);
  if (first === undefined || !goals && last === undefined) return { path: [start] };
  const finish = goals && new Set(goals.map(anchor));
  // Include the final chord from the grid to the actual destination so
  // equal grid routes favor a natural arrival angle at the interaction.
  const targets = goals ?? [end];
  const heuristic = (p: Vec3) => {
    let best = Infinity;
    for (const q of targets) best = Math.min(best, Math.hypot(p[0] - q[0], p[2] - q[2]));
    return best;
  };
  // A min-heap avoids sorting the entire frontier at every visited floor tile.
  type Node = { id: number; cost: number; estimate: number; order: number };
  const open: Node[] = [];
  let order = 0;
  const before = (a: Node, b: Node) => a.estimate < b.estimate || a.estimate === b.estimate && a.order < b.order;
  const push = (id: number, cost: number) => {
    const node = { id, cost, estimate: cost + heuristic(points[id]), order: order++ };
    let i = open.length;
    open.push(node);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!before(node, open[parent])) break;
      open[i] = open[parent]; i = parent;
    }
    open[i] = node;
  };
  const pop = () => {
    const first = open[0], tail = open.pop()!;
    if (open.length) {
      let i = 0;
      while (i * 2 + 1 < open.length) {
        let child = i * 2 + 1;
        if (child + 1 < open.length && before(open[child + 1], open[child])) child++;
        if (!before(open[child], tail)) break;
        open[i] = open[child]; i = child;
      }
      open[i] = tail;
    }
    return first;
  };
  const parents = new Map<number, number>(), actions = new Map<number, CatMotionLeg>(), costs = new Map([[first, 0]]), closed = new Set<number>();
  push(first, 0);
  while (open.length) {
    const node = pop(), current = node.id;
    if (closed.has(current) || node.cost !== costs.get(current)) continue;
    if (current === last || finish?.has(current)) {
      const ids = [current];
      let i = current;
      while (i !== first) {
        i = parents.get(i)!;
        ids.unshift(i);
      }
      const legs: CatMotionLeg[] = [];
      const traversing = ids.some(id => actions.has(id));
      let floorPath = [start, point(first)];
      const flush = () => {
        const smooth = [floorPath[0]];
        let from = 0;
        while (from < floorPath.length - 1) {
          let to = floorPath.length - 1;
          while (to > from + 1 && !clear(floorPath[from], floorPath[to])) to--;
          smooth.push(floorPath[to]); from = to;
        }
        const path = !traversing ? smooth : shapeApproach ? shapeApproach(smooth) : roundCatPath(smooth, .6 * scale, clear);
        const distance = pathLength(path);
        if (distance > 1e-6) legs.push({ kind: 'walk', path, ...catWalkTiming(path, scale) });
      };
      for (let j = 1; j < ids.length; j++) {
        const leg = actions.get(ids[j]);
        if (leg) { flush(); legs.push(leg); floorPath = [point(ids[j])]; }
        else floorPath.push(point(ids[j]));
      }
      if (!goals) floorPath.push(end);
      flush();
      for (let j = 1; j < legs.length; j++) {
        const leg = legs[j], before = legs[j - 1].path;
        if (leg.kind !== 'hop' || before.length < 2) continue;
        const a = before[before.length - 2], b = before[before.length - 1], c = leg.path[leg.path.length - 1];
        const heading = Math.atan2(b[0] - a[0], b[2] - a[2]);
        const desired = Math.atan2(c[0] - b[0], c[2] - b[2]);
        const turn = Math.abs(Math.atan2(Math.sin(desired - heading), Math.cos(desired - heading)));
        if (turn > .5) {
          const turnDuration = catTurnDuration(turn);
          legs[j] = { ...leg, turnDuration, duration: leg.duration + turnDuration };
        }
      }
      const path = legs.flatMap((leg, index) => index ? leg.path.slice(1) : leg.path);
      // When already at an alternate approach, the empty walk still ends
      // there. The first proposed goal may be across an impassable barrier.
      return { path: path.length ? path : [start, goals ? point(current) : end],
        legs: fromSupport || legs.some(leg => leg.kind === 'hop' || leg.animation === 'crawl') ? legs : undefined };
    }
    closed.add(current);
    const visit = (next: number, edgeCost: number, leg?: CatMotionLeg) => {
      if (closed.has(next)) return;
      const cost = node.cost + edgeCost;
      if (cost < (costs.get(next) ?? Infinity)) {
        // A crawl and a hop can share endpoints. Keep the actual winning action.
        if (leg) actions.set(next, leg); else actions.delete(next);
        parents.set(next, current); costs.set(next, cost); push(next, cost);
      }
    };
    for (const edge of extra.get(current) ?? []) visit(edge.to, edge.cost, edge.leg);
    if (current >= count * rows.length) continue;
    for (const dx of [-1, 0, 1])
      for (const dz of [-1, 0, 1]) {
        if (!dx && !dz)
          continue;
        const x = current % count + dx, z = Math.floor(current / count) + dz;
        if (x < 0 || x >= count || z < 0 || z >= rows.length)
          continue;
        const next = x + z * count;
        if (closed.has(next) || !free(next)) continue;
        const distance = Math.hypot(points[current][0] - points[next][0], points[current][2] - points[next][2]);
        // A sweep against all nearby furniture is the expensive part. Only
        // perform it when this edge could improve the route to the cell.
        if (node.cost + distance < (costs.get(next) ?? Infinity) && clear(point(current), point(next))) {
          visit(next, distance);
        }
      }
  }
  // An unreachable target never causes a direct walk through an obstacle.
  return { path: [start] };
}
export function pathLength(path: Vec3[]): number {
  return path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1], p[2] - path[i][2]), 0);
}
