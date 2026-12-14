import { CAT_FURNITURE } from '@/constants/cat-furniture';
import { isKitchenChairDecorationId, isKitchenIslandDecorationId, isKitchenSinkDecorationId } from '@/constants/kitchen-activities';
import { isSeatingSofaDecorationId } from '@/constants/sofa-decorations';
import { catClimbArc, catJumpDuration } from '@/utils/native-cat-locomotion';
import { catFlightClear, type CatTraversalLink } from '@/utils/native-cat-traversal';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomObject, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { rotate } from '@/utils/native-room-physics';
import { surfaceOutline, type ItemSurface } from '@/utils/room-support-surface';

type Landing = { object: NativeRoomObject; point: Vec3 };

// Only named, stable supports. In particular a sink's dry strips and the
// induction island's two side panels exclude the basin and the hob.
function tops(object: NativeRoomObject): ItemSurface[] {
  const id = object.modelId, model = NATIVE_MODEL_CATALOG[id];
  if (isKitchenIslandDecorationId(id) || isKitchenSinkDecorationId(id)) return model?.supportSurfaces ?? [];
  if (isSeatingSofaDecorationId(id) || isKitchenChairDecorationId(id)) {
    if (model?.supportSurfaces?.length) return model.supportSurfaces.filter(s => s.kind === 'seat');
    const y = object.seat?.[1];
    return y ? model?.collisionBoxes?.filter(b => Math.abs(object.position[1] + b.max[1] * object.scale - y) < .01) ?? [] : [];
  }
  if (/^(table|living.*Table|kitchenBarStool|kitchenDiningTable|chairClassic|chairShell|livingDuo|livingPouf|bedroomBench)/.test(id))
    return CAT_FURNITURE[id]?.surfaces ?? [];
  return [];
}

/** Reserve the swept disc of all four pads, including a pivot on landing.
 * Work in the model's own frame so a rotated or round top keeps its shape. */
export function catLandingPoints(object: NativeRoomObject, world: NativeRoomWorld): Vec3[] {
  if (!object.solid || object.movable || object.opened || object.supportId) return [];
  const scale = world.catScale, pad = .57 * scale / object.scale;
  const points: Vec3[] = [];
  for (const top of tops(object)) {
    const dx = (top.max[0] - top.min[0]) / 2 - pad, dz = (top.max[2] - top.min[2]) / 2 - pad;
    if (dx < 0 || dz < 0) continue;
    const x = top.min[0] + pad + dx, z = top.min[2] + pad + dz;
    const polygon = surfaceOutline(top);
    const positions = [[x, z]];
    // On a polygonal round top, a disc tangent to the bounding box lies
    // slightly outside the rim. Sample inside, then test each actual edge.
    const inset = polygon.length > 4 ? .85 : 1;
    if (dx > pad * .65) positions.push([x - dx * inset, z], [x + dx * inset, z]);
    if (dz > pad * .65) positions.push([x, z - dz * inset], [x, z + dz * inset]);
    if (isKitchenIslandDecorationId(object.modelId) && dx > 0 && dz > 0)
      for (const u of [x-dx,x+dx]) for (const v of [z-dz,z+dz]) positions.push([u,v]);
    for (const [u, v] of positions) {
      if (!polygon.every(([a, b], i) => {
        const [c, d] = polygon[(i + 1) % polygon.length];
        return (c-a)*(v-b) - (d-b)*(u-a) >= pad * Math.hypot(c-a, d-b) - 1e-6;
      })) continue;
      const offset = rotate([u, top.max[1], v], object.heading);
      const p = offset.map((n, i) => object.position[i] + n * object.scale) as Vec3;
      if (Math.max(Math.abs(p[0]), Math.abs(p[2])) + scale > 2.35) continue;
      const radius = .57 * scale;
      const occupied = world.objects.some(other => (other.solid || other.collidable || other.interactionBoxes?.length)
        && [...(other.collisionBoxes?.length ? other.collisionBoxes : [other]), ...other.interactionBoxes ?? []].some(box =>
          box.max[1] > p[1] + .025 * scale && box.min[1] < p[1] + 1.55 * scale &&
          Math.hypot(Math.max(box.min[0] - p[0], p[0] - box.max[0], 0),
            Math.max(box.min[2] - p[2], p[2] - box.max[2], 0)) < radius));
      if (!occupied) points.push(p);
    }
  }
  return points;
}

/** Additional edges for the same A* search as walking. Only build on a
 * blocked line or an explicit climb, never while rendering. */
export function catShortcuts(world: NativeRoomWorld, free: (point: Vec3) => boolean, goal?: NativeRoomObject) {
  const links: CatTraversalLink[] = [], scale = world.catScale;
  const supports: Landing[] = [];
  const connect = (a: Vec3, b: Vec3, id: string, backId = id, sofa = false) => {
    const span = Math.hypot(a[0] - b[0], a[2] - b[2]), rise = Math.abs(b[1] - a[1]);
    if (span < .5 * scale || span > 5.55 * scale || rise > 2.4 * scale) return;
    // Both directions use the same symmetric, lift-first trajectory.
    const minimum = Math.max(.4 * scale, catClimbArc(rise, scale));
    const arcs = [minimum, 1.05 * scale, 1.45 * scale, 1.85 * scale, 2.2 * scale];
    // Allow a higher arc over a backrest only when there is headroom.
    if (sofa) arcs.push(2.8 * scale, 3.3 * scale, 3.9 * scale);
    for (const height of arcs) {
      if (height + (a[1] + b[1]) / 2 + 1.55 * scale > 2.65) break;
      if (height < minimum || !catFlightClear(a, b, height, world)) continue;
      const duration = catJumpDuration(a, b, height, scale);
      const add = (from: Vec3, to: Vec3, supportId: string) => {
        const animation = to[1] === from[1] ? 'hop' : to[1] > from[1] ? 'jumpOn' : 'jumpOff';
        links.push({ from, to, leg: { kind: 'hop', path: [from, to], arcHeight: height, duration, supportId, animation } });
      };
      add(a, b, id);
      add(b, a, backId);
      return;
    }
  };
  const margin = world.radius + .12 * scale;
  for (const object of world.objects) {
    if (!object.solid || object.movable || object.opened || object.supportId) continue;
    const { min, max, modelId, instanceId } = object;
    if (min[1] <= FLOOR_Y + .05 && max[1] - FLOOR_Y > .65 * scale && max[1] - FLOOR_Y <= 1.6 * scale
      && /^(booksPile|sofaPillow|living.*Table|japaneseTable|table|livingPouf|livingDuo|bedroomBench)/.test(modelId)) {
      for (const axis of [0, 2]) {
        const a: Vec3 = [(min[0]+max[0])/2, FLOOR_Y, (min[2]+max[2])/2], b: Vec3 = [...a];
        a[axis] = min[axis] - margin;
        b[axis] = max[axis] + margin;
        if (free(a) && free(b)) connect(a, b, instanceId);
      }
    }
    if (object === goal || isKitchenSinkDecorationId(modelId) || !goal && isKitchenIslandDecorationId(modelId)) continue;
    for (const point of catLandingPoints(object, world)) {
      if (point[1] - FLOOR_Y <= 2.4 * scale) {
        for (const axis of [0, 2]) for (const sign of [-1, 1]) {
          const foot: Vec3 = [point[0], FLOOR_Y, point[2]];
          foot[axis] = sign < 0 ? min[axis] - margin : max[axis] + margin;
          if (free(foot)) connect(foot, point, instanceId, instanceId, isSeatingSofaDecorationId(modelId));
        }
      }
      supports.push({ object, point });
    }
  }
  if (goal) for (const point of catLandingPoints(goal, world)) supports.push({ point, object: goal });
  for (let i = 0; i < supports.length; i++) {
    const a = supports[i];
    for (let j = i + 1; j < supports.length; j++) {
      const b = supports[j];
      if (a.object === b.object) continue;
      connect(a.point, b.point, b.object.instanceId, a.object.instanceId);
    }
  }
  return links;
}
