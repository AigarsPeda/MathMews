import { fingerAngles } from '@/utils/household-fingers';
import type { Entity, TransformManager } from 'react-native-filament';
import gaits from '@/constants/household-gaits.json';
import type { Trip } from '@/utils/household';
import type { Playback } from '@/utils/household-motion';
import type { handTargets } from '@/utils/household-props';
import { SIDE_AXES, TRUNK_AXES, type BodySample, type ResidentDynamics } from '@/utils/household-dynamics';
import { baseWalkSpeed, smooth } from '@/utils/household-steps';
import { fingerWeights } from '@/utils/native-household-gestures';
import type { householdArms } from '@/utils/native-household-arms';
import type { householdLegs } from '@/utils/native-household-legs';
import type { Vec3 } from '@/utils/native-room-geometry';

type Arms = NonNullable<ReturnType<typeof householdArms>>;
type Legs = NonNullable<ReturnType<typeof householdLegs>>;
type Actor = Playback['actors']['alex'];
type Targets = ReturnType<typeof handTargets>;

// Estimated lifted mass, in kg. Only include the share borne by the hands.
const kilograms: Record<string, number> = {
  Mug: 0.41,
  Phone: 0.18,
  Ball: 0.16,
  Can: 1.25,
  PlateA: 0.52,
  PlateB: 0.52,
  Bowl: 1.1,
  Paper: 0.02,
  Book: 0.45,
  Sketchpad: 0.37,
  Laptop: 1.55,
  Broom: 0.58,
  Loose: 0.9, // Between a cup and a ceramic lamp.
};

export function handLoads(actor: Actor, trip: Trip, targets: Targets): number[] {
  'worklet';
  const key = trip.errand?.item;
  if (trip.activity === 'throw' && actor.clip === 'throw') {
    // When the animation owns the throw there is no hand IK target.
    const holding = 1 - smooth((actor.elapsed - 1.14) / 0.19) + smooth((actor.elapsed - 5.29) / 0.32);
    return [0, kilograms.Ball * holding];
  }
  if (!key || !targets || actor.fridge?.hand) return [0, 0];
  const a = targets.leftWeight,
    b = targets.weight;
  if (trip.activity === 'eat' || trip.activity === 'cook' || trip.activity === 'sketch' || trip.activity === 'work') {
    if (!actor.walking && actor.elapsed > 0) return [0, b * (trip.activity === 'work' ? 0 : 0.04)];
  }
  if ('mugGrip' in targets && targets.mugGrip) {
    const grip = targets.mugGrip;
    const sum = Math.max(1, grip[0] + grip[1]);
    return [(kilograms.Mug * grip[0]) / sum, (kilograms.Mug * grip[1]) / sum];
  }
  const mass = ((kilograms[key] ?? 0) * Math.max(a, b)) / Math.max(1e-6, a + b);
  return [a * mass, b * mass];
}

// Local rotation vector. Unlike three Euler angles this stays continuous
// through the 90° shoulder and hip bends in a stretch or a seated pose.
function rotation(m: number[]): Vec3 {
  'worklet';
  const x = m[6] - m[9],
    y = m[8] - m[2],
    z = m[1] - m[4];
  const s = Math.hypot(x, y, z);
  const a = s < 1e-7 ? 0.5 : Math.atan2(s, m[0] + m[5] + m[10] - 1) / s;
  return [x * a, y * a, z * a];
}

// Horizontal lever arms in the resident's frame. The root has already
// been placed in the world. Subtracting the origin cancels any floor rise.
function relative(m: TransformManager, joint: Entity, origin: Vec3, cos: number, sin: number): Vec3 {
  'worklet';
  const p = m.getWorldTransform(joint).translation;
  const x = p[0] - origin[0],
    z = p[2] - origin[2];
  return [x * cos - z * sin, p[1] - origin[1], x * sin + z * cos];
}

export function senseBody(
  m: TransformManager,
  arms: Arms,
  legs: Legs,
  actor: Actor,
  trip: Trip,
  targets: Targets,
  fingers?: number[][]
): BodySample {
  'worklet';
  const mass = arms.mia ? 61 : 76;
  const origin = m.getWorldTransform(arms.chest).translation;
  const c = Math.cos(actor.heading),
    s = Math.sin(actor.heading);
  const skull = relative(m, arms.head, origin, c, s);
  const trunk = rotation(m.getTransform(arms.chest).data);
  const neck = rotation(m.getTransform(arms.head).data);
  // In bed the pelvis and spine rotate together. Measure spinal flexion
  // relative to the supported torso, not to the vertical room axis.
  const upright = 1 - smooth((-trunk[0] - 0.55) / 0.8);
  const angles = [trunk[0] * upright, trunk[1], trunk[2], ...neck];
  const g = 9.81 * upright;
  const load = handLoads(actor, trip, targets);
  const contact = [1, 1];
  for (let i = 0; i < 2; i++) {
    const foot = actor.feet?.[i];
    if (foot) contact[i] = 1 - smooth(foot.airborne !== undefined ? foot.airborne * 8 : foot.lift / 1.5);
    else if (actor.clip === 'jump' || actor.clip === 'run')
      contact[i] =
        1 - smooth((m.getWorldTransform(legs.legs[i].shoe).translation[1] - actor.position[1] - 0.07) / 0.03);
  }
  const total = Math.max(1, contact[0] + contact[1]);
  const support = contact.map((x) => (x / total) * (1 - 0.93 * actor.seated) * (1 - 0.22 * actor.brace) * upright);
  // Vertical gravity produces +X and -Z moments. Muscles counter them.
  const headWeight = mass * 0.067 * g;
  const headZ = 0.078 * Math.sin(neck[0] + trunk[0]);
  const headX = -0.078 * Math.sin(neck[2] + trunk[2]);
  const upper = (0.433 * 0.46 + 0.067) * mass * g;
  const moments = [
    -upper * skull[2] - headWeight * headZ,
    0,
    upper * skull[0] + headWeight * headX,
    -headWeight * headZ,
    0,
    headWeight * headX,
  ];
  for (let i = 0; i < 2; i++) {
    const { hip, knee, shoe } = legs.legs[i];
    const { shoulder, elbow, palm, side, a, b } = arms.arms[i];
    const h = relative(m, hip, origin, c, s),
      k = relative(m, knee, origin, c, s);
    const f = relative(m, shoe, origin, c, s),
      u = relative(m, shoulder, origin, c, s);
    const e = relative(m, elbow, origin, c, s),
      p = relative(m, palm, origin, c, s);
    const thigh = rotation(m.getTransform(hip).data);
    const ankle = rotation(m.getTransform(shoe).data);
    const sleeve = rotation(m.getTransform(shoulder).data);
    const wrist = rotation(m.getTransform(palm).data);
    const reach2 = (p[0] - u[0]) ** 2 + (p[1] - u[1]) ** 2 + (p[2] - u[2]) ** 2;
    const bend = Math.acos(Math.max(-1, Math.min(1, (reach2 / gaits.unit ** 2 - a * a - b * b) / (2 * a * b))));
    const digits =
      fingers?.[i] ??
      fingerAngles(
        fingerWeights(actor, trip, targets, i === 1),
        undefined,
        0,
        actor.clip === 'work' && trip.desk ? actor.elapsed : undefined,
        side
      );
    angles.push(
      thigh[0],
      side * thigh[1],
      side * thigh[2],
      rotation(m.getTransform(knee).data)[0],
      ankle[0],
      side * ankle[1],
      side * ankle[2],
      sleeve[0],
      side * sleeve[1],
      side * sleeve[2],
      bend,
      wrist[0],
      side * wrist[1],
      side * wrist[2],
      ...digits
    );

    const ground = support[i] * (mass + load[0] + load[1]) * 9.81;
    const toe = 0.025 + 0.1 * Math.sin(actor.feet?.[i]?.roll ?? 0);
    const standing = 1 - actor.seated;
    const thighN = 0.136 * mass * g * standing,
      shankN = 0.049 * mass * g * standing;
    const footN = 0.015 * mass * g * standing;
    const kneeX = ground * (f[2] + toe - k[2]) - (0.44 * shankN + footN) * (f[2] - k[2]) - footN * 0.045;
    const hipX = kneeX + (ground - 0.44 * thighN - shankN - footN) * (k[2] - h[2]);
    const hipZ =
      (0.44 * thighN + shankN + footN - ground) * (k[0] - h[0]) + (0.44 * shankN + footN - ground) * (f[0] - k[0]);
    moments.push(
      hipX,
      0,
      side * hipZ,
      kneeX,
      ground * toe - 0.045 * footN,
      0,
      -side * 0.012 * ground * Math.sin(ankle[2])
    );

    const armN = mass * 0.028 * g,
      foreN = mass * 0.016 * g;
    const handN = (mass * 0.006 + load[i] - actor.brace * 0.11 * mass) * g;
    const foreLever = 0.43 * foreN + handN;
    const upperLever = 0.45 * armN + foreN + handN;
    const sx = -upperLever * (e[2] - u[2]) - foreLever * (p[2] - e[2]);
    const sz = upperLever * (e[0] - u[0]) + foreLever * (p[0] - e[0]);
    moments[0] += sx - (armN + foreN + handN) * u[2];
    moments[2] += sz + (armN + foreN + handN) * u[0];
    // d(height of grip)/d(elbow flexion) in the actual bend plane.
    const lever = ((p[1] - e[1]) * Math.cos(bend) - ((e[1] - u[1]) * b) / a) / Math.max(0.08, Math.sin(bend));
    moments.push(
      sx,
      0,
      side * sz,
      foreLever * lever,
      -0.16 * handN * (p[2] - e[2]),
      0,
      side * 0.16 * handN * (p[0] - e[0])
    );
    // Share the opposing load by digit and joint leverage. No torque on
    // a fully released finger. The thumb counters the other four digits.
    const effort = 0.38 + g * load[i] * 0.065;
    for (let k = 0; k < digits.length; k++) {
      const share = k >= 12 ? 0.45 : [0.26, 0.31, 0.25, 0.18][Math.floor(k / 3)];
      moments.push(effort * share * [1, 0.62, 0.31][k % 3] * Math.min(1, digits[k] / 0.55));
    }
  }
  return { angles, moments, upright, support };
}

function yieldJoint(m: TransformManager, joint: Entity, x: number, y: number, z: number) {
  'worklet';
  const size = Math.hypot(x, y, z);
  if (size < 0.00001) return;
  const base = m.getTransform(joint),
    p = base.translation;
  m.setTransform(
    joint,
    base
      .translate([-p[0], -p[1], -p[2]])
      .rotate(size, [x / size, y / size, z / size])
      .translate(p)
  );
}

// The planted feet constrain six leg joints together. Apply their compliance
// to the pelvis before the two-link solve, never directly to a planted shoe.
export function yieldPelvis(m: TransformManager, legs: Legs, actor: Actor, body: ResidentDynamics) {
  'worklet';
  if (!actor.feet || actor.seated || !(actor.walk || actor.turn)) return;
  const weight = smooth(actor.fade) * (actor.turn ? Math.sin(Math.PI * actor.turn.t) : smooth(actor.speed / 0.35));
  if (!weight) return;
  const d = body.offset;
  const left = TRUNK_AXES,
    right = left + SIDE_AXES;
  const roll = d[left + 2] - d[right + 2] + 0.3 * (d[left + 6] - d[right + 6]);
  const scale = weight / gaits.unit;
  m.setTransform(legs.body, m.getTransform(legs.body).translate([0.017 * roll * scale, -body.drop * scale, 0]));
}

// Apply the preceding muscle response to the new animation, never to the
// previous frame's corrected matrices. Then let clearance and IK take priority.
export function yieldUpperBody(
  m: TransformManager,
  arms: Arms,
  actor: Actor,
  targets: Targets,
  body: ResidentDynamics
) {
  'worklet';
  if (actor.brace || actor.seated || actor.fridge) return;
  const clip = actor.clip;
  const weight = smooth(actor.fade);
  if (targets) {
    // When the deltoids tire, meet a high shelf further forward with
    // the trunk. Leave all face, bed and precision tool contacts alone.
    if ((clip === 'shelf' && 'shelf' in targets) || clip === 'carry') {
      const lean =
        (body.lean + (clip === 'carry' ? 0.24 * body.offset[0] : 0)) *
        weight *
        Math.max(targets.leftWeight, targets.weight);
      yieldJoint(m, arms.chest, lean, 0, 0);
      yieldJoint(m, arms.head, -0.75 * lean, 0, 0);
    }
    return;
  }
  if (
    !(
      clip === 'walk' ||
      clip === 'turn' ||
      clip === 'look' ||
      clip === 'wait' ||
      clip === 'idle' ||
      clip === 'stretch' ||
      clip === 'wave' ||
      clip === 'run' ||
      clip === 'jump' ||
      clip === 'talk'
    )
  )
    return;
  // The sleeve pivot includes forward travel baked into the walk. Reset
  // part of it as the shoulder settles, then let the arm swing from that
  // pivot. Fade through short approaches, braking and corner entry.
  const walk = clip === 'walk' && actor.walk;
  const stride = walk
    ? weight *
      smooth(walk.distance / 0.42) *
      smooth((walk.length - walk.distance) / 0.48) *
      smooth(actor.speed / 0.54) *
      (1 - smooth(Math.abs(actor.bend)))
    : 0;
  const slow = walk ? smooth((1 - actor.speed / baseWalkSpeed(walk.id)) / 0.18) : 0;
  const d = body.offset;
  const bend = weight * (body.lean + 0.38 * d[0]);
  yieldJoint(m, arms.chest, bend, weight * 0.42 * d[1], weight * 0.42 * d[2]);
  yieldJoint(m, arms.head, -0.68 * bend + weight * 0.46 * d[3], weight * 0.46 * d[4], weight * 0.46 * d[5]);
  for (let i = 0; i < 2; i++) {
    const { shoulder, elbow, palm, side } = arms.arms[i];
    const j = TRUNK_AXES + SIDE_AXES * i;
    if (stride) {
      const length = arms.arms[i].b;
      m.setTransform(shoulder, m.getTransform(shoulder).translate([0, 0, -length * stride * (0.117 - 0.041 * slow)]));
      yieldJoint(m, shoulder, -stride * ((0.042 - 0.005 * side) * (1 - slow) + 0.014 * side * slow), 0, 0);
      yieldJoint(m, elbow, stride * (0.008 - 0.051 * slow), 0, 0);
    }
    const gain = weight * 0.58;
    yieldJoint(m, shoulder, gain * d[j + 7], gain * side * d[j + 8], gain * side * d[j + 9]);
    // Follow the authored plane of flexion, including a sideways wave.
    const axis = rotation(m.getTransform(elbow).data);
    const scale = (gain * d[j + 10]) / Math.max(0.1, Math.hypot(axis[0], axis[2]));
    yieldJoint(m, elbow, axis[0] * scale, 0, axis[2] * scale);
    yieldJoint(m, palm, gain * d[j + 11], gain * side * d[j + 12], gain * side * d[j + 13]);
  }
}
