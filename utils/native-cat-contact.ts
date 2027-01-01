import { APARTMENT_WALL_BOUNDS, PLAN_ROOMS } from '@/constants/apartment-layout';
import { isPlayablePlant } from '@/constants/plant-play';
import { SOFA_DECORATION_IDS } from '@/constants/sofa-decorations';
import { FLOOR_Y, NATIVE_MODEL_CATALOG, type CollisionBox, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';

/** Angle is the total extra bend, shared by the first three joints. Axis is world-space. */
export type TailContact = { angle: number; axis: Vec3; blocked: boolean };
type TailBody = { pelvis: Vec3; chest: Vec3; radius: number };
const REST: TailContact = { angle: 0, axis: [0, 1, 0], blocked: false };
const origin = PLAN_ROOMS.find(room => room.id === 'diningRoom')!;
const shell = APARTMENT_WALL_BOUNDS.map(([x,z,right,bottom]) =>
  [x-origin.x-.115,z-origin.z-.115,right-origin.x+.115,bottom-origin.z+.115]);
const MAX_BEND = 125 * Math.PI / 180;

// Keep a sliding pad on the cat's side of a wall. Shorten only the
// component normal to the wall so the paw can still skid along it.
export function wallSafePaw(paw: Vec3, root: Vec3, offset: Vec3, radius: number): Vec3 {
  'worklet';
  const cx = root[0]+offset[0], cz = root[2]+offset[2];
  let x = paw[0]+offset[0], z = paw[2]+offset[2];
  for (let i=0; i<shell.length; i++) {
    const box = shell[i];
    if (x <= box[0]-radius || x >= box[2]+radius || z <= box[1]-radius || z >= box[3]+radius) continue;
    const dx = cx < box[0] ? box[0]-radius-x : cx > box[2] ? box[2]+radius-x : 0;
    const dz = cz < box[1] ? box[1]-radius-z : cz > box[3] ? box[3]+radius-z : 0;
    if (dx && (!dz || Math.abs(dx) < Math.abs(dz))) x += dx;
    else z += dz;
  }
  return x === paw[0]+offset[0] && z === paw[2]+offset[2] ? paw : [x-offset[0],paw[1],z-offset[2]];
}

// A sprint can turn the hips through a right angle before reactive
// contact has time to curl the tip. Trade the part of the sweep aimed
// into the wall for lift, keeping the component parallel to the wall.
export function steerTailAtWall(goal: Vec3, base: Vec3, offset: Vec3, scale: number) {
  'worklet';
  const x = base[0]+offset[0], z = base[2]+offset[2];
  const reach = 1.45*scale;
  for (let i=0; i<shell.length; i++) {
    const box = shell[i];
    const dx = Math.max(box[0],Math.min(x,box[2]))-x;
    const dz = Math.max(box[1],Math.min(z,box[3]))-z;
    const d = Math.hypot(dx,dz);
    if (d >= reach+.45*scale || d < .001) continue;
    const inward = (goal[0]*dx+goal[2]*dz)/d;
    const excess = inward - (d-.45*scale)/reach;
    if (excess <= 0) continue;
    goal[0] -= excess*dx/d;
    goal[2] -= excess*dz/d;
    goal[1] += excess;
  }
}

// Capture only the dimensions needed for sofa contact in the worklet.
const sofaHalfExtents = Object.fromEntries(SOFA_DECORATION_IDS.map(id => [
  id, NATIVE_MODEL_CATALOG[id].collisionBoxes?.map(({ min, max }) => [
    (max[0] - min[0]) / 2, (max[2] - min[2]) / 2,
  ]),
]));
type TailBox = CollisionBox & {
  oriented?: { cx: number; cz: number; cos: number; sin: number; halfX: number; halfZ: number };
};

/** Root <= 35 degrees, middle joints <= 45 degrees each. */
export function tailJointAngle(angle: number, joint: number): number {
  'worklet';
  return Math.max(0, Math.min(MAX_BEND, angle)) * (joint === 0 ? .28 : joint < 3 ? .36 : 0);
}

function rotateTailPoint(point: Vec3, anchor: Vec3, angle: number, axis: Vec3): Vec3 {
  'worklet';
  const x = point[0] - anchor[0], y = point[1] - anchor[1], z = point[2] - anchor[2];
  const c = Math.cos(angle), s = Math.sin(angle), dot = axis[0] * x + axis[1] * y + axis[2] * z;
  return [
    anchor[0] + x * c + (axis[1] * z - axis[2] * y) * s + axis[0] * dot * (1 - c),
    anchor[1] + y * c + (axis[2] * x - axis[0] * z) * s + axis[1] * dot * (1 - c),
    anchor[2] + z * c + (axis[0] * y - axis[1] * x) * s + axis[2] * dot * (1 - c),
  ];
}

/** Forward kinematics matching the actor's successive world-axis rotations. */
export function bendTailPoints(points: Vec3[], contact: TailContact): Vec3[] {
  'worklet';
  const bent = points.map(p => [...p] as Vec3);
  for (let joint = 0; joint < Math.min(3, points.length - 1); joint++) {
    const angle = tailJointAngle(contact.angle, joint);
    for (let i = joint + 1; i < points.length; i++) {
      bent[i] = rotateTailPoint(bent[i], bent[joint], angle, contact.axis);
    }
  }
  return bent;
}

function bodyDistance(point: Vec3, body: TailBody): number {
  'worklet';
  const x = point[0] - body.pelvis[0], y = point[1] - body.pelvis[1], z = point[2] - body.pelvis[2];
  const dx = body.chest[0] - body.pelvis[0], dy = body.chest[1] - body.pelvis[1], dz = body.chest[2] - body.pelvis[2];
  const t = Math.max(0, Math.min(1, (dx*x + dy*y + dz*z) / Math.max(1e-8, dx*dx + dy*dy + dz*dz)));
  return Math.hypot(x - dx*t, y - dy*t, z - dz*t);
}

function boxDistance(point: Vec3, box: TailBox): number {
  'worklet';
  const frame = box.oriented;
  let x, z;
  if (frame) {
    const dx = point[0] - frame.cx, dz = point[2] - frame.cz;
    x = Math.abs(dx * frame.cos - dz * frame.sin) - frame.halfX;
    z = Math.abs(dx * frame.sin + dz * frame.cos) - frame.halfZ;
  } else {
    x = Math.max(box.min[0] - point[0], point[0] - box.max[0]);
    z = Math.max(box.min[2] - point[2], point[2] - box.max[2]);
  }
  const y = Math.max(box.min[1] - point[1], point[1] - box.max[1]);
  // Negative inside, positive outside. Avoid temporary arrays per sample.
  if (x <= 0 && y <= 0 && z <= 0) return Math.max(x, y, z);
  return Math.hypot(Math.max(0,x), Math.max(0,y), Math.max(0,z));
}

function evaluate(points: Vec3[], boxes: TailBox[], radius: number, contact: TailContact, body?: TailBody, roomEdge = true): { depth: number; safe: boolean; lift: number } {
  'worklet';
  const bent = contact.angle === 0 ? points : bendTailPoints(points, contact);
  let depth = 0, count = 0, safe = true;
  for (let i = 1; i < bent.length; i++) {
    const a = bent[i - 1], b = bent[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const samples = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / (radius * .5)));
    for (let j = 1; j <= samples; j++) {
      const t = j / samples;
      const p: Vec3 = [a[0] + dx*t, a[1] + dy*t, a[2] + dz*t];
      depth += Math.max(0, FLOOR_Y + radius - p[1]);
      // Start folding the free end before the wall. The rate-limited bend
      // needs about one tail radius of travel during a fast push-off.
      // Keep the attachment at its physical radius so it cannot pin early.
      const wallRadius = radius * (1 + Math.min(1, (i - 1 + t) / 3));
      if (roomEdge) depth += Math.max(0, Math.abs(p[0]) + wallRadius - 2.35) + Math.max(0, Math.abs(p[2]) + wallRadius - 2.35);
      for (const box of boxes) {
        // Nearly every sample misses most of a sofa's separate meshes.
        if (p[0] < box.min[0]-radius || p[0] > box.max[0]+radius ||
            p[1] < box.min[1]-radius || p[1] > box.max[1]+radius ||
            p[2] < box.min[2]-radius || p[2] > box.max[2]+radius) continue;
        depth += Math.max(0, radius - boxDistance(p, box));
      }
      if (body && contact.angle !== 0) {
        const authored = points[i - 1].map((v, k) => v + (points[i][k] - v) * t) as Vec3;
        // The first segment starts inside the rump and is bounded by the root
        // limit. Exposed samples must stay outside; any authored overlap farther
        // down the chain may not grow when the tail bends.
        const authoredDistance = bodyDistance(authored, body), surface = body.radius + radius;
        if (i > 1 || authoredDistance >= surface) {
          const clearance = Math.min(surface, authoredDistance);
          if (bodyDistance(p, body) < clearance - 1e-6) safe = false;
        }
      }
      count++;
    }
  }
  return { depth: depth / Math.max(1, count), safe, lift: bent[bent.length - 1][1] - points[points.length - 1][1] };
}

function keepOutsideBody(points: Vec3[], radius: number, contact: TailContact, body?: TailBody): TailContact {
  'worklet';
  if (!body || evaluate(points, [], radius, contact, body).safe) return contact;
  // Animation can move the torso into yesterday's correction. Retreat to the
  // safe portion of this bend, including while relaxing a pinned attachment.
  let low = 0, high = contact.angle;
  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2;
    if (evaluate(points, [], radius, { ...contact, angle: mid }, body).safe) low = mid; else high = mid;
  }
  return { ...contact, angle: low };
}

/** Contact constraints run after animation, including Reduce Motion. */
export function resolveTailContact(points: Vec3[], world: NativeRoomWorld, previous: TailContact, delta: number, body?: TailBody, offset?: Vec3): TailContact {
  'worklet';
  if (points.length < 2) return REST;
  const radius = .105 * world.catScale + .006;
  // Arc length, not authored root-to-tip distance: a curling chain can reach
  // outside its original bounding sphere.
  let reach = radius;
  for (let i = 1; i < points.length; i++) reach += Math.hypot(...points[i].map((v, k) => v - points[i - 1][k]));
  const boxes: TailBox[] = [];
  // The apartment is continuous across the editor's five-metre squares.
  // Keep the actual wall spans in reach, along with floor and prop contact.
  if (offset) {
    const x = points[0][0] + offset[0], z = points[0][2] + offset[2];
    for (const [left, top, right, bottom] of shell) {
      if (x + reach < left || x - reach > right || z + reach < top || z - reach > bottom) continue;
      boxes.push({ min: [left-offset[0], FLOOR_Y, top-offset[2]], max: [right-offset[0], 3, bottom-offset[2]] });
    }
  }
  for (const object of world.objects) {
    if (!(object.collidable ?? object.solid) || object.movable) continue;
    // Plant collision boxes describe the pot/trunk. The whole bounds include
    // soft leaves; without finer geometry they must not deflect the tail.
    if (isPlayablePlant(object.modelId) && !object.collisionBoxes?.length) continue;
    if (boxDistance(points[0], object) > reach) continue;
    // A turn next to a backrest can try many tail bends in a single frame.
    // Read the shared bounds once, before sampling those bends.
    const parts = object.collisionBoxes?.length ? object.collisionBoxes : [object];
    const extents = sofaHalfExtents[object.modelId];
    const cos = extents ? Math.cos(object.heading) : 1, sin = extents ? Math.sin(object.heading) : 0;
    const rotated = extents?.length === parts.length && Math.abs(sin * cos) > 1e-6;
    const scale = rotated ? object.scale : 1;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i], min = part.min, max = part.max;
      const bounds: TailBox = { min: [min[0], min[1], min[2]], max: [max[0], max[1], max[2]] };
      // A rotated pillow and its world bounds share a center. Test in its
      // own axes so the empty corners of the bounds cannot pin the tail.
      if (rotated) bounds.oriented = {
        cx: (bounds.min[0] + bounds.max[0]) / 2, cz: (bounds.min[2] + bounds.max[2]) / 2, cos, sin,
        halfX: extents[i][0] * scale, halfZ: extents[i][1] * scale,
      };
      if (boxDistance(points[0], bounds) <= reach + .008) boxes.push(bounds);
    }
  }
  const prior = { ...previous, angle: Math.max(0, Math.min(MAX_BEND, previous.angle)) };
  const dt = Math.max(0, delta);
  const anchor = points[0];
  const pinned = anchor[1] < FLOOR_Y + radius || !offset && (Math.abs(anchor[0]) + radius > 2.35 || Math.abs(anchor[2]) + radius > 2.35)
    || boxes.some(box => boxDistance(anchor, box) < radius);
  if (pinned) {
    const relaxed = keepOutsideBody(points, radius, { ...prior, angle: prior.angle * Math.exp(-dt * 12), blocked: true }, body);
    return relaxed.angle < .001 ? { ...REST, blocked: true } : relaxed;
  }
  const rest = evaluate(points, boxes, radius, REST, body, !offset);
  if (prior.angle === 0 && rest.depth < 1e-8) return REST;
  const relaxed = { ...prior, angle: prior.angle * Math.exp(-dt * 4), blocked: false };
  const releasing = evaluate(points, boxes, radius + .008, relaxed, body, !offset);
  if (releasing.depth < 1e-8 && releasing.safe) return relaxed.angle < .001 ? REST : relaxed;
  const current = prior.angle === 0 ? rest : evaluate(points, boxes, radius, prior, body, !offset);
  if (current.depth < 1e-8 && current.safe) return { ...prior, blocked: false };

  let target = REST, bestScore = rest.depth, bestDepth = rest.depth;
  // Slight preferences for a smaller bend, lifting, and continuity. Furniture
  // overlap dominates these costs; self-intersection is disallowed outright.
  const score = (candidate: TailContact, result: ReturnType<typeof evaluate>) => {
    'worklet';
    const change = Math.hypot(...candidate.axis.map((v, k) => v * candidate.angle - prior.axis[k] * prior.angle));
    return result.depth + world.catScale * (.0015 * candidate.angle + .001 * change)
      + Math.max(0, -result.lift) * .012;
  };
  const axes: Vec3[] = [prior.axis, [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0],
    [Math.SQRT1_2, 0, Math.SQRT1_2], [-Math.SQRT1_2, 0, -Math.SQRT1_2],
    [Math.SQRT1_2, 0, -Math.SQRT1_2], [-Math.SQRT1_2, 0, Math.SQRT1_2]];
  if (current.safe) {
    const value = score(prior, current);
    if (value < bestScore) { target = prior; bestScore = value; bestDepth = current.depth; }
  }
  for (const axis of axes) {
    let low = 0;
    for (let degrees = 5; degrees <= 125; degrees += 10) {
      let candidate: TailContact = { angle: degrees * Math.PI / 180, axis, blocked: false };
      let result = evaluate(points, boxes, radius, candidate, body, !offset);
      // Do not cross a forbidden body pose to reach a nominally clear endpoint.
      if (!result.safe) break;
      if (result.depth < 1e-8) {
        let high = candidate.angle;
        for (let i = 0; i < 6; i++) {
          const mid = (low + high) / 2;
          const refined = evaluate(points, boxes, radius, { ...candidate, angle: mid }, body, !offset);
          if (refined.depth < 1e-8 && refined.safe) high = mid; else low = mid;
        }
        candidate = { ...candidate, angle: high };
        result = evaluate(points, boxes, radius, candidate, body, !offset);
      }
      const value = score(candidate, result);
      const clears = result.depth < 1e-8, bestClears = bestDepth < 1e-8;
      if (clears && !bestClears || clears === bestClears && value < bestScore) {
        target = candidate; bestScore = value; bestDepth = result.depth;
      }
      if (result.depth < 1e-8) break;
      low = candidate.angle;
    }
  }
  // Smooth the rotation vector, including direction changes. No single-frame
  // switch of axis or full-strength engagement. Exponential response is time-based.
  const from = prior.axis.map(v => v * prior.angle);
  const difference = target.axis.map((v, k) => v * target.angle - from[k]);
  const distance = Math.hypot(...difference);
  const blend = Math.min(distance < 1e-5 ? 1 : 1 - Math.exp(-dt * 8), 2.4 * dt / Math.max(1e-8, distance));
  const vector = from.map((v, k) => v + difference[k] * blend);
  const angle = Math.hypot(...vector);
  const next = keepOutsideBody(points, radius, {
    angle, axis: angle > 1e-8 ? vector.map(v => v / angle) as Vec3 : prior.axis, blocked: false,
  }, body);
  const blocked = evaluate(points, boxes, radius, target, body, !offset).depth > 1e-8;
  return next.angle < .001 && target.angle === 0 ? { ...REST, blocked } : { ...next, blocked };
}

/** World rotation axes expressed in the tail parent's coordinate system. */
export function tailParentAxis(axis: Vec3, parent: readonly number[]): Vec3 {
  'worklet';
  const local = [0, 1, 2].map(i => {
    const start = i * 4;
    const scale = Math.hypot(parent[start], parent[start + 1], parent[start + 2]);
    return (parent[start] * axis[0] + parent[start + 1] * axis[1] + parent[start + 2] * axis[2]) / Math.max(1e-8, scale);
  });
  const length = Math.hypot(...local);
  return local.map(v => v / Math.max(1e-8, length)) as Vec3;
}
