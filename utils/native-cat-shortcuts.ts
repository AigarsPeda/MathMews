import { CAT_FURNITURE } from '@/constants/cat-furniture';
import navigation from '@/constants/cat-navigation.json';
import { planCatJump } from '@/utils/cat-takeoff';
import { catClimbArc, catJumpReach } from '@/utils/native-cat-locomotion';
import { catFlightClear, catTopWalkClear, type CatTraversalLink } from '@/utils/native-cat-clearance';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { rotate } from '@/utils/native-room-physics';
import { surfaceOutline, type ItemSurface } from '@/utils/room-support-surface';

type Landing = { object: NativeRoomObject; point: Vec3; top: ItemSurface };
const overrides = navigation as Record<string, ItemSurface[]>;

/** Share the editor's load-bearing surfaces. Mesh overrides include dedicated
 * cat platforms and explicit empty lists for heat sources. Never infer a
 * landing from the overall bounds of a model (e.g. a basin or a plant). */
export function catTops(object: NativeRoomObject): ItemSurface[] {
  if (!object.solid || object.movable || object.opened || object.fridgeOpen || object.supportId || object.wallAxis !== undefined) return [];
  const id = object.modelId;
  const surfaces = overrides[id] ?? NATIVE_MODEL_CATALOG[id]?.supportSurfaces ?? [];
  return surfaces.filter(top => top.kind !== 'book').map(top => {
    // Some placement boards are rectangular approximations. Prefer the
    // measured rim of the same board when available.
    const rim = CAT_FURNITURE[id]?.surfaces.find(s => s.max.every((v, i) =>
      Math.abs(v - top.max[i]) < .001 && Math.abs(s.min[i] - top.min[i]) < .001));
    return rim ? { ...top, footprint: rim.footprint } : top;
  });
}

/** Reserve a disc around all four pads, including a pivot on landing.
 * Work in the model's own frame so a rotated or round top keeps its shape. */
function landings(object: NativeRoomObject, world: NativeRoomWorld): Landing[] {
  if (!(object.scale > 0) || !object.position) return [];
  const scale = world.catScale, pad = .57 * scale / object.scale;
  const points: Landing[] = [];
  for (const top of catTops(object)) {
    const dx = (top.max[0] - top.min[0]) / 2 - pad, dz = (top.max[2] - top.min[2]) / 2 - pad;
    const y = object.position[1] + top.max[1] * object.scale;
    if (dx < 0 || dz < 0 || y + 1.55 * scale > 2.65 || y < FLOOR_Y + .05 * scale) continue;
    const x = top.min[0] + pad + dx, z = top.min[2] + pad + dz;
    const polygon = surfaceOutline(top);
    // A disc tangent to a round top's bounds can poke outside its rim.
    const inset = polygon.length > 4 ? .85 : 1;
    const offsets = (distance: number) => distance > .65 * pad ? [0, -distance * inset, distance * inset] : [0];
    const xs = offsets(dx), zs = offsets(dz);
    for (const du of xs) for (const dv of zs) {
      const u = x + du, v = z + dv;
      if (!polygon.every(([a, b], i) => {
        const [c, d] = polygon[(i + 1) % polygon.length];
        return (c-a)*(v-b) - (d-b)*(u-a) >= pad * Math.hypot(c-a, d-b) - 1e-6;
      })) continue;
      const offset = rotate([u, top.max[1], v], object.heading);
      const point = offset.map((n, i) => object.position[i] + n * object.scale) as Vec3;
      if (Math.max(Math.abs(point[0]), Math.abs(point[2])) + scale > 2.35) continue;
      if (catTopWalkClear(point, point, world)) points.push({ object, point, top });
    }
  }
  // A loose lamp can yield during the jump. Prefer a clear place to
  // stand beside it, keeping the other pads for transfers and small tops.
  const lamps = world.trailLandingObstacles?.filter(o => o.supportId === object.instanceId);
  if (lamps?.length && points.length > 1) {
    const occupied = { ...world, objects: lamps };
    const free = points.filter(({ point }) => catTopWalkClear(point, point, occupied));
    if (free.length) return [...free, ...points.filter(p => !free.includes(p))];
  }
  return points;
}

export function catLandingPoints(object: NativeRoomObject, world: NativeRoomWorld) {
  return landings(object, world).map(landing => landing.point);
}

// A support can have several disjoint boards at the same elevation.
// Only shift takeoff or touchdown within the original convex top.
export function catTopSteps(object: NativeRoomObject, at: Vec3, world: NativeRoomWorld): Vec3[] {
  const pads = landings(object, world);
  const base = pads.find(p => Math.hypot(...p.point.map((v, i) => v - at[i])) < 1e-5);
  return base ? pads.filter(p => p !== base && p.top === base.top && catTopWalkClear(at, p.point, world))
    .map(p => p.point) : [];
}

/** Additional edges for the same A* search as walking. Only build on a
 * blocked line or an explicit climb, never while rendering. */
export function catShortcuts(world: NativeRoomWorld, free: (point: Vec3) => boolean, goal?: NativeRoomObject) {
  const links: CatTraversalLink[] = [], scale = world.catScale;
  const supports: Landing[] = [];
  const reach = 5.55 * scale, step = catJumpReach(2.4, scale);
  const connect = (a: Vec3, b: Vec3, id: string, backId = id, backrest = false) => {
    const span = Math.hypot(a[0] - b[0], a[2] - b[2]), rise = Math.abs(b[1] - a[1]);
    if (span < .5 * scale || span > reach || rise > step) return;
    // Require a way back. Uphill and downhill pushes have different loads.
    const pair = (start: Vec3, end: Vec3, height: number, overBackrest = false) => {
      const up = planCatJump(start, end, height, scale);
      if (!up || !catFlightClear(start, end, up.arcHeight, world, true)) return false;
      const down = planCatJump(end, start, height, scale);
      if (!down || !catFlightClear(end, start, down.arcHeight, world, true)) return false;
      for (const [from,to,supportId,flight] of [[start,end,id,up],[end,start,backId,down]] as const) {
        const animation = to[1] === from[1] ? 'hop' : to[1] > from[1] ? 'jumpOn' : 'jumpOff';
        links.push({ from, to, leg: { kind: 'hop', path: [from,to], ...flight, supportId, animation, overBackrest } });
      }
      return true;
    };
    const minimum = Math.max(.4 * scale, catClimbArc(rise, scale));
    const arcs = [minimum, .7 * scale, 1.05 * scale, 1.45 * scale, 1.85 * scale, 2.2 * scale, 2.55 * scale];
    for (const height of arcs) {
      if (height + (a[1] + b[1]) / 2 + 1.55 * scale > 2.65) break;
      if (height >= minimum && pair(a, b, height)) return;
    }
    // A wide, low obstacle can need more space on both sides to clear
    // its near edges at constant horizontal speed.
    if (a[1] === FLOOR_Y && b[1] === FLOOR_Y && span < reach) {
      const extra = Math.min(.55*scale, (reach-span)/2);
      const x = (b[0]-a[0])*extra/span, z = (b[2]-a[2])*extra/span;
      const start: Vec3 = [a[0]-x, FLOOR_Y, a[2]-z], end: Vec3 = [b[0]+x, FLOOR_Y, b[2]+z];
      if (free(start) && free(end)) {
        for (const height of arcs) if (height >= minimum && pair(start, end, height)) return;
      }
    }
    if (!backrest) return;
    // Tall backs need room behind the landing for the trailing hindquarters
    // and curled tail. A deeper landing and an earlier launch also let the
    // entire crossing use a constant horizontal velocity in either direction.
    const dx = (a[0]-b[0])/span, dz = (a[2]-b[2])/span;
    if (!catTopWalkClear(b, [b[0]+dx*.5*scale,b[1],b[2]+dz*.5*scale], world)) return;
    for (const height of [2.8 * scale, 3.3 * scale, 3.6 * scale, 3.9 * scale, catJumpReach(3.9, scale)]) {
      if (height + (a[1] + b[1]) / 2 + 1.55 * scale > 2.65) break;
      for (const extra of [.65, .85, 1]) {
        if (span + extra * scale > reach) continue;
        const start: Vec3 = [a[0]+dx*extra*scale, a[1], a[2]+dz*extra*scale];
        if (free(start) && pair(start, b, height, true)) return;
      }
    }
  };
  const margin = world.radius + .12 * scale;
  for (const object of world.objects) {
    if (!object.solid || object.movable || object.opened || object.supportId || object.fridgeOpen) continue;
    const { min, max, instanceId } = object;
    if (min[1] <= FLOOR_Y + .05 && max[1] - FLOOR_Y <= 1.6 * scale) {
      for (const axis of [0, 2]) {
        if (max[axis] - min[axis] + 2 * margin > reach) continue;
        const along = 2 - axis;
        const lanes = max[along] - min[along] > 4 * scale ? [.5, .25, .75] : [.5];
        for (const fraction of lanes) {
          const a: Vec3 = [0, FLOOR_Y, 0], b: Vec3 = [...a];
          a[along] = b[along] = min[along] + fraction * (max[along] - min[along]);
          a[axis] = min[axis] - margin;
          b[axis] = max[axis] + margin;
          // Adjacent low pieces may have no landing between them. Extend
          // to the next patch of free floor within one jump's reach.
          while (b[axis] - a[axis] <= reach && !free(a)) a[axis] -= .25 * scale;
          while (b[axis] - a[axis] <= reach && !free(b)) b[axis] += .25 * scale;
          if (b[axis] - a[axis] <= reach) connect(a, b, instanceId);
        }
      }
    }
    const pads = landings(object, world);
    // The path between inset points on one convex top is supported.
    // Separate boards on the same piece can enclose a sink or a hob.
    if (object !== goal) for (let i = 0; i < pads.length; i++) {
      const { point: a, top } = pads[i];
      for (let j = 0; j < i; j++) {
        const { point: b } = pads[j];
        if (pads[j].top !== top || !catTopWalkClear(a, b, world)) continue;
        const duration = Math.hypot(a[0] - b[0], a[2] - b[2]) / (1.8 * scale);
        const walk = (from: Vec3, to: Vec3) => links.push({ from, to, leg: {
          kind: 'walk', path: [from, to], duration, supportId: instanceId,
        } });
        walk(a, b);
        walk(b, a);
      }
    }
    for (const landing of pads) {
      const { point, top } = landing;
      if (point[1] - FLOOR_Y <= step) {
        for (const axis of [0, 2]) for (const sign of [-1, 1]) {
          const foot: Vec3 = [point[0], FLOOR_Y, point[2]];
          foot[axis] = sign < 0 ? min[axis] - margin : max[axis] + margin;
          if (Math.abs(foot[axis] - point[axis]) <= reach && free(foot))
            connect(foot, point, instanceId, instanceId, top.kind === 'seat' && max[1] > point[1] + scale);
        }
      }
      supports.push(landing);
    }
  }
  // Sorting along X bounds the pairs examined for a row of obstacles.
  supports.sort((a, b) => a.point[0] - b.point[0]);
  for (let i = 0; i < supports.length; i++) {
    const a = supports[i];
    for (let j = i + 1; j < supports.length; j++) {
      const b = supports[j];
      if (b.point[0] - a.point[0] > reach) break;
      if (a.object !== b.object) connect(a.point, b.point, b.object.instanceId, a.object.instanceId);
    }
  }
  return links;
}
