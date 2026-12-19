import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import gaits from '@/constants/household-gaits.json';
import type { handTargets } from '@/utils/household-props';
import { smooth, turnFeet } from '@/utils/household-steps';
import { plantHouseholdFeet, type householdLegs } from '@/utils/native-household-legs';
import type { Vec3 } from '@/utils/native-room-geometry';

export function householdArms(asset: FilamentAsset, manager: TransformManager, suffix: string) {
  const chest = asset.getFirstEntityByName('Chest' + suffix);
  const head = asset.getFirstEntityByName('Head' + suffix);
  const arms = [-1, 1].flatMap((side) => {
    const shoulder = asset.getFirstEntityByName('Sleeve' + side + suffix);
    const elbow = asset.getFirstEntityByName('Forearm' + side + suffix);
    const palm = asset.getFirstEntityByName((side === 1 ? 'Cup' : 'Palm-1') + suffix);
    if (!shoulder || !elbow || !palm) return [];
    const upper = manager.getTransform(elbow).translation;
    const lower = manager.getTransform(palm).translation;
    return [{ shoulder, elbow, palm, side, upper, lower, a: Math.hypot(...upper), b: Math.hypot(...lower) }];
  });
  const stance = turnFeet(suffix ? 'mia' : 'alex', { angle: 0, start: 0, t: 0 });
  return chest && head && arms.length === 2
    ? {
        chest,
        head,
        arms,
        stance,
        palmOffset: suffix ? gaits.brace.mia : gaits.brace.alex,
        squatScale: suffix ? 0.61 : 0.76,
      }
    : undefined;
}

type Rig = NonNullable<ReturnType<typeof householdArms>>;
type Targets = NonNullable<ReturnType<typeof handTargets>>;
function difference(a: Vec3, b: Vec3): Vec3 {
  'worklet';
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function direction(m: number[], [x, y, z]: Vec3): Vec3 {
  'worklet';
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}
function inverse(m: number[], [x, y, z]: Vec3): Vec3 {
  'worklet';
  return [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z];
}
function swing([x, y, z]: Vec3, [u, v, w]: Vec3, weight: number) {
  'worklet';
  const a = y * w - z * v,
    b = z * u - x * w,
    c = x * v - y * u;
  const r = Math.hypot(a, b, c);
  const axis: Vec3 = r > 1e-6 ? [a / r, b / r, c / r] : [1, 0, 0];
  return { axis, angle: weight * Math.atan2(r, x * u + y * v + z * w) };
}

// Solve in chest space. Rotate each animated segment onto the two sides
// of the elbow triangle, cancelling the parent rotation in the child so
// the authored orientation of the hand survives the reach.
function reach(
  manager: TransformManager,
  arm: Rig['arms'][number],
  shoulder: Mat4,
  goal: Vec3,
  weight: number,
  clearance = 0
) {
  'worklet';
  if (!weight) return;
  const { side, upper, lower, a, b } = arm;
  const delta = difference(goal, shoulder.translation);
  const distance = Math.max(0.001, Math.hypot(...delta));
  const [x, y, z] = delta;
  const length = Math.max(Math.abs(a - b) + 0.01, Math.min(distance, a + b - 0.01));
  const along = (a * a - b * b + length * length) / (2 * length);
  // Project the outward, downward elbow guide onto the swing plane.
  // A low elbow can pass through a basin or a tall drawer front.
  // Lift the guide outwards on approach, then relax it near the face.
  const up = -1 + 0.62 * clearance;
  const back = -0.18 + 0.08 * clearance;
  const dot = (side * 0.8 * x + up * y + back * z) / (distance * distance);
  const u = side * 0.8 - dot * x,
    v = up - dot * y,
    w = back - dot * z;
  const h = Math.sqrt(Math.max(0, a * a - along * along)) / Math.max(1e-6, Math.hypot(u, v, w));
  const joint: Vec3 = [(x * along) / distance + h * u, (y * along) / distance + h * v, (z * along) / distance + h * w];
  const end: Vec3 = [(x * length) / distance, (y * length) / distance, (z * length) / distance];
  const elbow = manager.getTransform(arm.elbow);
  const palm = manager.getTransform(arm.palm);
  const s = shoulder.data,
    e = elbow.data;
  const first = swing(direction(s, upper), joint, weight);
  const second = swing(direction(e, lower), inverse(s, difference(end, joint)), weight);
  const pivot = shoulder.translation;
  manager.setTransform(
    arm.shoulder,
    shoulder.translate([-pivot[0], -pivot[1], -pivot[2]]).rotate(first.angle, first.axis).translate(pivot)
  );
  manager.setTransform(
    arm.elbow,
    elbow
      .translate([-upper[0], -upper[1], -upper[2]])
      .rotate(second.angle, second.axis)
      .rotate(-first.angle, inverse(s, first.axis))
      .translate(upper)
  );
  manager.setTransform(
    arm.palm,
    palm.translate([-lower[0], -lower[1], -lower[2]]).rotate(-second.angle, inverse(e, second.axis)).translate(lower)
  );
}

// Unlike furniture, the glasses and cuffs move with the torso. Target
// the temple in head space, and the opposite sleeve in chest space.
export function adjustClothing(
  manager: TransformManager,
  rig: Rig,
  mia: boolean,
  action: 'glasses' | 'cuff' | 'hands',
  time: number,
  weight: number
) {
  'worklet';
  const [left, right] = rig.arms;
  if (action === 'glasses') {
    const head = manager.getTransform(rig.head);
    const nudge = Math.sin(Math.PI * smooth((time - 0.98) / 0.83));
    const offset = direction(head.data, [42, 23 + 5 * nudge, 39 - 2 * nudge]);
    const [x, y, z] = head.translation;
    reach(manager, right, manager.getTransform(right.shoulder), [x + offset[0], y + offset[1], z + offset[2]], weight);
    return;
  }
  const cuff = action === 'cuff';
  const slide = 0.5 - 0.5 * Math.cos(5.3 * time);
  const height = (mia ? 75 : 89) + (cuff ? 7 : 3) * Math.sin(time * 1.76);
  const depth = mia ? 79 : 92;
  const x = cuff ? 6 : 5 * Math.sin(time * 1.57);
  const a: Vec3 = [x - 10, height, depth];
  const b: Vec3 = cuff
    ? [x - 24 - 9 * slide, height + 18, depth - 5 - 8 * slide]
    : [x + 10, height + 5 * Math.sin(6 * time), depth + 6];
  reach(manager, left, manager.getTransform(left.shoulder), a, weight);
  reach(manager, right, manager.getTransform(right.shoulder), b, weight * smooth((time - 0.16) / 0.86));
}

function flattenPalm(manager: TransformManager, arm: Rig['arms'][number], chest: Mat4, weight: number) {
  'worklet';
  const shoulder = manager.getTransform(arm.shoulder);
  const elbow = manager.getTransform(arm.elbow);
  const palm = manager.getTransform(arm.palm);
  const fingers = inverse(elbow.data, inverse(shoulder.data, inverse(chest.data, [0, -0.05, 1])));
  const turn = swing(direction(palm.data, [0, -1, 0]), fingers, weight);
  const p = palm.translation;
  manager.setTransform(arm.palm, palm.translate([-p[0], -p[1], -p[2]]).rotate(turn.angle, turn.axis).translate(p));
}

export function reachHouseholdProps(
  manager: TransformManager,
  identity: Mat4,
  rig: Rig,
  legs: NonNullable<ReturnType<typeof householdLegs>>,
  targets: Targets,
  origin: Vec3,
  heading: number
) {
  'worklet';
  const { weight, leftWeight, squat } = targets;
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const local = (point: Vec3): Vec3 => {
    'worklet';
    const [x, y, z] = difference(point, origin);
    return [(c * x - s * z) / gaits.unit, y / gaits.unit, (s * x + c * z) / gaits.unit];
  };
  const goals = [local(targets.left), local(targets.right)];
  let hip = manager.getTransform(legs.body).translation;
  // Deep shelves need a little more knee flexion than the standard squat.
  // Change the pelvis before solving the arms and replant both feet.
  const shift = 'shift' in targets ? targets.shift : undefined;
  if (squat || shift) {
    const drop = squat * rig.squatScale;
    hip = [
      hip[0] + (shift?.[0] ?? 0) / gaits.unit,
      hip[1] - drop / gaits.unit,
      hip[2] - 13 * squat + (shift?.[1] ?? 0) / gaits.unit,
    ];
    manager.setTransform(legs.body, identity.translate(hip));
    plantHouseholdFeet(manager, identity, legs, rig.stance);
    hip = manager.getTransform(legs.body).translation;
  }
  const chest = manager.getTransform(rig.chest);
  const shoulders = rig.arms.map((arm) => manager.getTransform(arm.shoulder));
  const relative = goals.map((goal) => difference(difference(goal, hip), chest.translation));
  // The shoulder travels on an arc about the waist. Find the smallest
  // extra chest pitch that brings both targets into the arms' reach.
  // Keep the torso inclined while the hands clear a drawer. Solving
  // only for arm length would straighten the back between both reaches.
  let pitch = 'lean' in targets ? (targets.lean ?? 0) : 0;
  if (!('lying' in targets))
    for (let i = 0; i < 2; i++) {
      const [x, y, z] = relative[i];
      const [px, py, pz] = direction(chest.data, shoulders[i].translation);
      const radius = Math.hypot(py, pz),
        distance = Math.hypot(y, z);
      const span = rig.arms[i].a + rig.arms[i].b - 3;
      const cosine =
        (radius * radius + distance * distance + (x - px) ** 2 - span * span) / Math.max(1, 2 * radius * distance);
      const lean = Math.atan2(z, y) - Math.atan2(pz, py) - Math.acos(Math.max(-1, Math.min(1, cosine)));
      pitch = Math.max(pitch, lean * (i ? weight : leftWeight));
    }
  const axis: Vec3 = [1, 0, 0];
  // Keep the head outside a low shelf. Allow a little more lean after
  // the hands have drawn the item clear of the board.
  const limit = squat && !shift ? (0.28 + 0.12 * Math.max(0, 1 - 2.25 * squat)) * weight : 1.28;
  pitch = Math.min(pitch, limit, Math.max(0, 1.28 - Math.atan2(chest.data[6], chest.data[5])));
  let torso = chest;
  if (pitch > 0) {
    const p = chest.translation;
    torso = chest.translate([-p[0], -p[1], -p[2]]).rotate(pitch, axis).translate(p);
    manager.setTransform(rig.chest, torso);
    const head = manager.getTransform(rig.head),
      neck = head.translation;
    manager.setTransform(
      rig.head,
      head
        .translate([-neck[0], -neck[1], -neck[2]])
        .rotate(-0.75 * pitch, axis)
        .translate(neck)
    );
  }
  for (let i = 0; i < 2; i++) {
    reach(
      manager,
      rig.arms[i],
      shoulders[i],
      inverse(torso.data, relative[i]),
      i ? weight : leftWeight,
      'clearance' in targets ? targets.clearance : 0
    );
    if ('bracing' in targets && targets.bracing) flattenPalm(manager, rig.arms[i], torso, weight);
  }
}

export function climbPosture(manager: TransformManager, rig: Rig, weight: number) {
  'worklet';
  // The ordinary sitting clip leans forward. For the push keep the
  // shoulders above the palms, then ease back into the authored pose.
  const source = manager.getTransform(rig.chest);
  const pivot = source.translation;
  const pitch = Math.atan2(source.data[6], source.data[5]);
  const chest = source
    .translate([-pivot[0], -pivot[1], -pivot[2]])
    .rotate(-Math.max(0, pitch - 0.055) * weight, [1, 0, 0])
    .translate(pivot);
  manager.setTransform(rig.chest, chest);
}

// Press down at a fixed point on the cushion, even as the hips move
// backwards. With a book the right arm keeps its grip throughout.
export function braceOnSeat(
  manager: TransformManager,
  rig: Rig,
  legs: NonNullable<ReturnType<typeof householdLegs>>,
  origin: Vec3,
  heading: number,
  support: Vec3,
  inset: number,
  weight: number,
  book: boolean
) {
  'worklet';
  const [x, y, z] = difference(support, origin);
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const hip = manager.getTransform(legs.body).translation;
  const chest = manager.getTransform(rig.chest);
  for (const arm of rig.arms) {
    if (book && arm.side === 1) continue;
    const target: Vec3 = [
      (c * x - s * z + arm.side * rig.palmOffset) / gaits.unit,
      (y + gaits.brace.height) / gaits.unit,
      (s * x + c * z + inset - gaits.brace.setback) / gaits.unit,
    ];
    // Carry the hand around the hip and over the edge before lowering it.
    const start = manager.getTransform(arm.shoulder);
    const forearm = manager.getTransform(arm.elbow);
    const delta = direction(start.data, arm.upper);
    const wrist = direction(start.data, direction(forearm.data, arm.lower));
    const arc = 4 * weight * (1 - weight);
    const goal = inverse(chest.data, difference(difference(target, hip), chest.translation));
    for (let i = 0; i < 3; i++)
      goal[i] = goal[i] * weight + (start.translation[i] + delta[i] + wrist[i]) * (1 - weight);
    goal[0] += arm.side * 19 * arc;
    goal[1] += 24 * arc;
    goal[2] += 21 * arc;
    reach(manager, arm, start, goal, Math.min(1, weight * 2));
    flattenPalm(manager, arm, chest, weight);
  }
}
