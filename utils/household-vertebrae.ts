/** 25 spinal joints for one resident, L5–S1 up to C0–C1. Sources, estimates and
 * limits are in docs/art/household-vertebrae.md.
 *
 * The clip fixes the total rotation from pelvis to chest and from chest to
 * skull. Within those totals every joint finds its own angle from its disc,
 * nine ligament bands, regional muscle paths and the weight above it. Axes match
 * utils/household-ligaments.ts: flexion, turn, side bend towards side -1. */
import { MUSCLES as anatomy } from '@/utils/household-anatomy';
import type { Vec3 } from '@/utils/native-room-geometry';

const DEGREE = Math.PI / 180;
/** Joints 0–16 join the pelvis to the chest, 17–24 the chest to the skull. */
export const TRUNK_JOINTS = 17;

// [joint, flexion, extension, turn, side bend]: one-sided range in degrees.
const ranges: [string, number, number, number, number][] = [
  ['L5-S1', 9, 5, 1.2, 3],
  ['L4-L5', 9, 4, 1.4, 5],
  ['L3-L4', 8, 3, 1.5, 5],
  ['L2-L3', 7, 3, 1.3, 5],
  ['L1-L2', 6, 3, 1.1, 4.5],
  ['T12-L1', 6, 4, 1.5, 4.2],
  ['T11-T12', 5, 3.5, 2, 4.2],
  ['T10-T11', 4, 3, 3, 4.1],
  ['T9-T10', 3, 2, 3.5, 4],
  ['T8-T9', 2.5, 2, 4.5, 4.2],
  ['T7-T8', 2.5, 2, 5, 4.5],
  ['T6-T7', 2.5, 2, 5, 4.6],
  ['T5-T6', 2, 1.7, 5, 4.8],
  ['T4-T5', 2, 1.5, 5, 5],
  ['T3-T4', 2, 1.5, 5, 5.3],
  ['T2-T3', 2, 1.5, 5, 5.6],
  ['T1-T2', 2, 1.5, 5, 6],
  ['C7-T1', 5, 3, 1.6, 2.2],
  ['C6-C7', 8, 6, 2.3, 4.2],
  ['C5-C6', 10, 8, 4.6, 3.1],
  ['C4-C5', 9, 8, 5.3, 5.4],
  ['C3-C4', 7, 7, 4, 5.9],
  ['C2-C3', 5, 4, 3.1, 2.7],
  ['C1-C2', 6, 6, 38.5, 5.4],
  ['C0-C1', 7, 10, 2.4, 3.6],
];
export const VERTEBRAL_JOINTS = ranges.map(([id]) => id);
const COUNT = ranges.length;

/** Bands of each joint, in the order of `tensions`. */
export const VERTEBRAL_LIGAMENTS = [
  'posterior-tip', // supraspinous, or nuchal in the neck
  'interspinous',
  'flavum',
  'posterior-longitudinal',
  'anterior-longitudinal',
  'intertransverse.-1',
  'intertransverse.1',
  'rotary-capsule.-1', // facet capsule, with the alar band above C2
  'rotary-capsule.1',
];
const BANDS = VERTEBRAL_LIGAMENTS.length;
// Regional lines of action, sampled where their moment crosses a level.
// These share fatigue with the whole-body paths, not a second motor pool.
function musclesAt(j: number) {
  const abdomen = ['rectus abdominis', 'external oblique', 'internal oblique'];
  if (j < 5) return ['multifidus lumbar', 'longissimus thoracis', 'iliocostalis lumborum', ...abdomen];
  if (j < TRUNK_JOINTS) return ['multifidus thoracic', 'semispinalis thoracis', 'iliocostalis thoracis', ...abdomen];
  if (j < 23)
    return [
      'multifidus cervical',
      'semispinalis cervicis',
      'splenius cervicis',
      'longus colli',
      'anterior scalene',
      'sternocleidomastoid clavicular',
    ];
  return [
    'rectus capitis posterior major',
    'semispinalis capitis',
    'splenius capitis',
    'rectus capitis anterior',
    'longus capitis',
    'sternocleidomastoid sternal',
  ];
}
export const VERTEBRAL_MUSCLES = ranges.map((_, j) => musclesAt(j).flatMap((name) => [name + '.-1', name + '.1']));
const MUSCLES = VERTEBRAL_MUSCLES[0].length;

// Numbers only, so the worklet copies no names to the UI runtime.
// Joint: [disc stiffness ×3 (Nm/rad), mass above (kg), its lever (m),
// back force per side (N), front force per side (N)].
const joints: number[][] = [];
// Band: [slack (mm), toe (mm), stiffness (N/mm), ceiling (N), arm ×3 (mm/rad)].
const bands: number[][] = [];
ranges.forEach(([, flexion, extension, turn, side], i) => {
  const neck = i >= TRUNK_JOINTS;
  const lumbar = i < 5;
  // Moment that carries the joint to the end of its range.
  const moment = neck ? 1.5 : 7.5;
  const secant = (degrees: number) => moment / (degrees * DEGREE);
  const low = 1 - i / 4;
  const measured = lumbar
    ? [120 - 28 * low, 527 + 86 * low, 92 - 23 * low]
    : [secant((flexion + extension) / 2), secant(turn), secant(side)];
  const up = neck ? (i - TRUNK_JOINTS) / (COUNT - 1 - TRUNK_JOINTS) : i / (TRUNK_JOINTS - 1);
  // The disc supplies part of the measured stiffness and the bands the rest.
  joints.push([
    ...measured.map((k) => 0.6 * k),
    neck ? 6.5 - 2 * up : 41 - 25 * up,
    neck ? 0.12 - 0.09 * up : 0.28 - 0.14 * up,
    neck ? 260 - 80 * up : 1300 - 600 * up,
    neck ? 110 - 30 * up : 600 - 300 * up,
  ]);
  const size = neck ? 0.6 : 1;
  const band = (axis: number, arm: number, degrees: number, share: number, ceiling: number, flex = 0) => {
    const length = Math.abs(arm) * size * degrees * DEGREE;
    const toe = 0.4 * length;
    const arms = [flex * size, 0, 0];
    arms[axis] = arm * size;
    const end = lumbar ? measured[axis] * degrees * DEGREE : moment;
    // Quadratic toe: half of stiffness × toe is the tension at end range.
    const stiffness = (2000 * share * end) / (toe * Math.abs(arm) * size);
    bands.push([length - toe, toe, stiffness, ceiling * (neck ? 0.4 : 1), ...arms]);
  };
  band(0, 50, flexion, 0.13, 350);
  band(0, 35, flexion, 0.11, 250);
  band(0, 18, flexion, 0.1, 300);
  band(0, 8, flexion, 0.06, 300);
  band(0, -20, extension, 0.4, 450);
  for (const s of [-1, 1]) band(2, -35 * s, side, 0.4, 250, 2);
  for (const s of [-1, 1]) band(1, 20 * s, turn, 0.4, 350, 1);
});

// Fit the three moment commands once. Mirrored arms separate flexion
// from turn and side bend. The latter need a coupled 2x2 inverse because
// e.g. obliques can turn AND bend. Tonic co-contraction adds zero moment.
const paths = VERTEBRAL_MUSCLES.map((names, j) => {
  const offset = j < TRUNK_JOINTS ? 0 : 3;
  const lines = names.map((name) => {
    const index = anatomy.findIndex((m) => m.id === name);
    const m = anatomy[index];
    const arm = (a: number) => m.arms[m.axes.indexOf(offset + a)] ?? 0;
    return { index, x: arm(0), y: arm(1), z: arm(2), force: m.force };
  });
  const capacity = [0, 0];
  for (const m of lines) capacity[Number(m.x > 0)] += m.force;
  let xx = 0,
    yy = 0,
    yz = 0,
    zz = 0;
  const torque = [0, 0];
  for (const m of lines) {
    const group = Number(m.x > 0);
    m.force *= (2 * joints[j][5 + group]) / capacity[group];
    torque[group] += m.force * Math.abs(m.x);
    xx += m.force * m.x * m.x;
    yy += m.force * m.y * m.y;
    yz += m.force * m.y * m.z;
    zz += m.force * m.z * m.z;
  }
  const det = yy * zz - yz * yz;
  return lines.map(({ index, force, x, y, z }, i) => [
    index,
    force,
    x,
    y,
    z,
    (-0.9 * x) / xx,
    (-0.9 * (zz * y - yz * z)) / det,
    (-0.9 * (yy * z - yz * y)) / det,
    torque[0] / torque[Number(x > 0)],
    0.032 + 0.005 * Math.floor(i / 2),
  ]);
});

export type VertebralInput = {
  /** Chest relative to the pelvis, rad. */
  trunk: Vec3;
  /** Skull relative to the chest, rad. */
  neck: Vec3;
  /** Forward and side lean of the trunk from vertical, rad. */
  lean: [number, number];
  /** Downward force in both hands, N. */
  hands?: number;
  /** Extra moment on each joint, Nm: three axes per joint. */
  moments?: number[];
  /** Muscle strength per joint. 1 is healthy, 0 is no support. */
  strength?: number[];
  /** Optional per-path force fractions, joint first, then muscle or band. */
  muscleScale?: number[];
  /** Whole-body fatigue in household-anatomy order. */
  fatigue?: number[];
  bandScale?: number[];
};
export type VertebralState = {
  /** Joint angles, rad: three axes per joint. */
  angles: number[];
  /** Muscle activation 0–1: in VERTEBRAL_MUSCLES order. */
  activation: number[];
  /** Weight and extra moments on each joint, Nm: three axes per joint. */
  loads: number[];
  /** Muscle moment on each joint, Nm: three axes per joint. */
  support: number[];
  /** Moments that hold the trunk ends, then the neck ends, in the clip's pose, Nm. */
  reaction: number[];
};

/** Passive response of one joint. `stiffness` is the slope on each axis below
 * the band ceilings. */
export function vertebralResponse(
  joint: number,
  x: number,
  y: number,
  z: number,
  small: boolean,
  bandScale?: number[]
) {
  'worklet';
  const disc = joints[joint];
  const scale = small ? 0.74 : 1;
  const angles = [x, y, z];
  const moments = [0, 0, 0];
  const stiffness = [0, 0, 0];
  const tensions: number[] = [];
  for (let a = 0; a < 3; a++) {
    moments[a] = -scale * disc[a] * angles[a];
    stiffness[a] = scale * disc[a];
  }
  for (let i = joint * BANDS; i < (joint + 1) * BANDS; i++) {
    const b = bands[i];
    const stretch = b[4] * x + b[5] * y + b[6] * z - b[0];
    if (stretch <= 0) {
      tensions.push(0);
      continue;
    }
    const toe = stretch < b[1];
    const pull = b[2] * (toe ? (stretch * stretch) / (2 * b[1]) : stretch - b[1] / 2);
    // Keep the slope past the ceiling. A zero there makes the solver bounce.
    const slope = b[2] * (toe ? stretch / b[1] : 1);
    const factor = scale * Math.min(1, Math.max(0, bandScale?.[i] ?? 1));
    const tension = factor * Math.min(b[3], pull);
    tensions.push(tension);
    for (let a = 0; a < 3; a++) {
      moments[a] -= (tension * b[4 + a]) / 1000;
      stiffness[a] += (factor * slope * b[4 + a] * b[4 + a]) / 1000;
    }
  }
  return { moments, stiffness, tensions };
}

/** Advance every joint. Without a previous state or elapsed time the joints
 * settle at once, so the result depends only on the pose. */
export function stepVertebrae(
  previous: VertebralState | undefined,
  input: VertebralInput,
  small: boolean,
  seconds: number
): VertebralState {
  'worklet';
  const old =
    previous && previous.angles.length === 3 * COUNT && previous.activation.length === COUNT * MUSCLES && seconds > 0
      ? previous
      : undefined;
  const oldAngles = old?.angles,
    oldActivation = old?.activation;
  const dt = Math.min(0.1, seconds);
  const scale = small ? 0.74 : 1;
  const angles: number[] = [];
  const activation: number[] = [];
  const loads: number[] = [];
  const support: number[] = [];
  const active: number[] = [];
  for (let j = 0; j < COUNT; j++) {
    const row = joints[j];
    const neck = j >= TRUNK_JOINTS;
    const weight = scale * row[3] * 9.81 * row[4];
    const carried = neck ? 0 : 0.3 * (input.hands ?? 0);
    const load = [
      weight * Math.sin(input.lean[0] + (neck ? input.neck[0] : 0)) + carried,
      0,
      weight * Math.sin(input.lean[1] + (neck ? input.neck[2] : 0)),
    ];
    for (let a = 0; a < 3; a++) {
      load[a] += input.moments?.[3 * j + a] ?? 0;
      loads.push(load[a]);
    }
    const strength = Math.max(0, Math.min(1, input.strength?.[j] ?? 1));
    const sum = [0, 0, 0];
    const lines = paths[j];
    const start = j * MUSCLES;
    let brace = 0;
    for (let i = 0; i < MUSCLES; i++) {
      const m = lines[i];
      const drive = m[5] * load[0] + m[6] * load[1] + m[7] * load[2];
      activation.push(drive);
      brace = Math.max(brace, -drive / m[8]);
    }
    const stiffness = [0, 0, 0];
    for (let i = 0; i < MUSCLES; i++) {
      const m = lines[i];
      const k = start + i;
      const goal = Math.max(0, Math.min(1, 0.02 * m[8] + (brace * m[8] + activation[k]) / scale));
      const from = oldActivation ? oldActivation[k] : goal;
      const level = old ? from + (goal - from) * (1 - Math.exp(-dt / (goal > from ? m[9] : 1.65 * m[9]))) : goal;
      activation[k] = level;
      const factor = Math.min(1, Math.max(0, input.muscleScale?.[k] ?? 1));
      const available = 1 - Math.min(1, Math.max(0, input.fatigue?.[m[0]] ?? 0));
      const tension = factor * available * strength * level * scale * m[1];
      for (let a = 0; a < 3; a++) {
        const arm = m[2 + a];
        sum[a] += tension * arm;
        stiffness[a] += tension * arm * arm;
      }
    }
    for (let a = 0; a < 3; a++) {
      support.push(sum[a]);
      active.push((10 * stiffness[a]) / (neck ? 0.1 : 0.2));
      angles.push(oldAngles ? oldAngles[3 * j + a] : 0);
    }
  }

  const reaction = [0, 0, 0, 0, 0, 0];
  // A running state is already close, so two passes follow it.
  const passes = old ? 2 : 12;
  for (let pass = 0; pass < passes; pass++) {
    const push: number[] = [];
    const give: number[] = [];
    const missing = [...input.trunk, ...input.neck];
    const total = [0, 0, 0, 0, 0, 0];
    for (let j = 0; j < COUNT; j++) {
      const k = 3 * j;
      const passive = vertebralResponse(j, angles[k], angles[k + 1], angles[k + 2], small, input.bandScale);
      for (let a = 0; a < 3; a++) {
        const q = angles[k + a];
        // Discs and ligaments creep with an 80 ms time constant.
        const drag = old ? (0.08 * scale * joints[j][a]) / dt : 0;
        const slope = 1 / (passive.stiffness[a] + active[k + a] + drag);
        const moment =
          loads[k + a] +
          support[k + a] +
          passive.moments[a] -
          active[k + a] * q -
          (oldAngles ? drag * (q - oldAngles[k + a]) : 0);
        push.push(moment);
        give.push(slope);
        const end = (j < TRUNK_JOINTS ? 0 : 3) + a;
        missing[end] -= q + moment * slope;
        total[end] += slope;
      }
    }
    for (let e = 0; e < 6; e++) reaction[e] = missing[e] / total[e];
    for (let i = 0; i < angles.length; i++) {
      angles[i] += (push[i] + reaction[(i < 3 * TRUNK_JOINTS ? 0 : 3) + (i % 3)]) * give[i];
    }
  }
  return { angles, activation, loads, support, reaction };
}

/** Rotation accumulated over joints `from` up to, but excluding, `to`. */
export function vertebralSpan(angles: number[], from: number, to: number): Vec3 {
  'worklet';
  const sum: Vec3 = [0, 0, 0];
  for (let j = from; j < to; j++) for (let a = 0; a < 3; a++) sum[a] += angles[3 * j + a];
  return sum;
}
