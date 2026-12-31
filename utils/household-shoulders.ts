/** Clavicle and scapula of one side, balanced by individual muscles and
 * tension-only ligaments. Sources, estimates and limits are in
 * docs/art/household-shoulders.md. The live solver drives the shirt skin and
 * the sleeve socket. The static solve initializes the first pose. */
import { contract, fibrePassive, lengthFactor, generalRates, type MuscleGroup } from '@/utils/household-muscle';
import { smooth } from '@/utils/household-steps';
import type { Vec3 } from '@/utils/native-room-geometry';

// Mirrored axes, in radians from the authored rest pose. Clavicle on the
// sternum: protraction, elevation, backward axial roll. Scapula on the thorax:
// upward rotation, posterior tilt, internal rotation.
export const GIRDLE_AXES = ['protraction', 'elevation', 'roll', 'upward', 'tilt', 'internal'] as const;
const AXES = 6;

/** Peak force (N), then the moment arm (mm) on each axis. Positive arms
 * shorten the muscle as the angle grows. */
type Muscle = [id: string, force: number, ...arms: number[]];
const muscles: Muscle[] = [
  ['serratus anterior superior', 240, 34, 6, 0, 8, 6, 14],
  ['serratus anterior inferior', 540, 38, -4, 0, 46, 24, -10],
  ['trapezius superior', 390, -16, 38, 0, 24, 0, -4],
  ['trapezius middle', 340, -40, 8, 0, 12, 0, -18],
  ['trapezius inferior', 430, -22, -18, 0, 34, 22, -10],
  ['rhomboid major', 280, -34, 14, 0, -28, 0, -10],
  ['rhomboid minor', 155, -30, 16, 0, -18, 0, -8],
  ['levator scapulae', 265, -10, 30, 0, -24, -6, 0],
  ['pectoralis minor', 285, 26, -22, 0, -20, -28, 16],
  ['subclavius', 90, 8, -14, 0, 0, 0, 0],
  ['sternocleidomastoid clavicular', 182, 4, 12, 0, 0, 0, 0],
];
/** Stiffness (N/mm), slack (mm), ceiling (N), then the arm on each axis.
 * Here a positive arm lengthens the band as the angle grows. */
type Ligament = [id: string, stiffness: number, slack: number, ceiling: number, ...arms: number[]];
const ligaments: Ligament[] = [
  ['costoclavicular anterior', 60, 4, 400, -8, 18, 6, 0, 0, 0],
  ['costoclavicular posterior', 60, 4, 400, 14, 16, 0, 0, 0, 0],
  ['sternoclavicular anterior', 40, 3, 250, -12, 0, 0, 0, 0, 0],
  ['sternoclavicular posterior', 60, 4, 350, 13, 0, 0, 0, 0, 0],
  ['interclavicular', 30, 1, 200, 0, -12, 0, 0, 0, 0],
  ['acromioclavicular superior', 34, 3, 250, -6, 4, 3, -5, 0, 7],
  ['acromioclavicular inferior', 25, 3, 200, 0, -5, 0, 6, 0, 0],
  // Upward rotation pulls the conoid tight. It then rolls the clavicle.
  ['conoid', 70, 2, 350, 0, -8, -16, 15, 0, 0],
  ['trapezoid', 83, 3, 400, -12, -4, -5, 6, 0, 12],
];
export const GIRDLE_MUSCLES = muscles.map((row) => row[0]);
export const GIRDLE_LIGAMENTS = ligaments.map((row) => row[0]);
const pulls = muscles.map((row) => row.slice(1) as number[]);
const bands = ligaments.map((row) => row.slice(1) as number[]);
// Shortening command, in mm, that recruits a whole muscle.
const RECRUIT = 5;
// Skin, fascia and joint surfaces, Nm per radian.
const TISSUE = [1.5, 1.5, 0.35, 1.5, 1.5, 1.5];
const SWEEPS = 16;

export type Girdle = { angles: number[]; muscles: number[]; ligaments: number[]; residual: number };

/** Balance the girdle for commanded angles and external moments (Nm). Muscles
 * only pull. A zero command and load returns the authored pose exactly. */
export function balanceGirdle(command: number[], load: number[]): Girdle {
  'worklet';
  const q = command.slice();
  q[2] = 0;
  const short: number[] = [];
  const long: number[] = [];
  for (let i = 0; i < pulls.length; i++) short.push(0);
  for (const b of bands) {
    let sum = -b[1];
    for (let j = 0; j < AXES; j++) sum += b[3 + j] * q[j];
    long.push(sum);
  }
  let residual = 0;
  // Each axis in turn takes a Newton step on the convex energy. The last
  // sweep only measures what is left.
  for (let sweep = 0; sweep <= SWEEPS; sweep++) {
    residual = 0;
    for (let j = 0; j < AXES; j++) {
      let moment = load[j] - TISSUE[j] * q[j];
      let slope = TISSUE[j];
      for (let i = 0; i < pulls.length; i++) {
        const arm = pulls[i][1 + j] / 1000;
        if (!arm || short[i] <= 0) continue;
        const drive = short[i] / RECRUIT;
        moment += arm * pulls[i][0] * Math.min(1, drive);
        if (drive < 1) slope += (arm * arm * 1000 * pulls[i][0]) / RECRUIT;
      }
      for (let i = 0; i < bands.length; i++) {
        const b = bands[i];
        const arm = b[3 + j] / 1000;
        if (!arm || long[i] <= 0) continue;
        const force = b[0] * long[i];
        moment -= arm * Math.min(b[2], force);
        if (force < b[2]) slope += arm * arm * 1000 * b[0];
      }
      residual = Math.max(residual, Math.abs(moment));
      if (sweep === SWEEPS) continue;
      const step = Math.max(-0.12, Math.min(0.12, moment / slope));
      q[j] += step;
      for (let i = 0; i < pulls.length; i++) short[i] -= pulls[i][1 + j] * step;
      for (let i = 0; i < bands.length; i++) long[i] += bands[i][3 + j] * step;
    }
  }
  // Shortfalls become tensions in place.
  for (let i = 0; i < pulls.length; i++) short[i] = pulls[i][0] * Math.max(0, Math.min(1, short[i] / RECRUIT));
  for (let i = 0; i < bands.length; i++) long[i] = Math.max(0, Math.min(bands[i][2], bands[i][0] * long[i]));
  return { angles: q, muscles: short, ligaments: long, residual };
}

/** Angles wanted for a wrist at `out, up, forward` from the shoulder, in arm
 * lengths. Out is away from the body on either side. */
export function girdleCommand(out: number, up: number, forward: number): number[] {
  'worklet';
  // A target past arm's length asks for no more than a full reach.
  const length = Math.hypot(out, up, forward);
  const reach = Math.min(1, length);
  const fit = 1 / Math.max(1, length);
  out *= fit;
  up *= fit;
  forward *= fit;
  // Angle from the hanging arm. The scapula joins after the first 30 degrees.
  const raise = Math.atan2(Math.hypot(out, forward), -up) / Math.PI;
  // A hand folded at the face has no reach to add. Moving the joint closer
  // would push the elbow past its flexion limit.
  const open = smooth((reach - 0.34) / 0.4);
  const rise = smooth((raise - 0.17) / 0.75) * open;
  const front = smooth((forward - 0.26) / 0.66) * open;
  const across = smooth((-out - 0.02) / 0.4) * smooth((forward - 0.1) / 0.4) * open;
  const protraction = 0.27 * front + 0.12 * across * (1 - 0.7 * front) - 0.24 * rise * (1 - front);
  return [protraction, 0.19 * rise, 0, 0.87 * rise, 0.4 * rise, 0.45 * protraction];
}

function spin(x: number, y: number, z: number, yaw: number, lift: number, tilt: number): Vec3 {
  'worklet';
  const b = y * Math.cos(tilt) + z * Math.sin(tilt),
    c = z * Math.cos(tilt) - y * Math.sin(tilt);
  const a = x * Math.cos(lift) - b * Math.sin(lift),
    v = x * Math.sin(lift) + b * Math.cos(lift);
  return [a * Math.cos(yaw) - c * Math.sin(yaw), v, a * Math.sin(yaw) + c * Math.cos(yaw)];
}

/** Displacement of the shoulder joint in Chest units. `half` is the rest
 * distance of the pivot from the midline, which scales the bones. */
export function girdleOffset(angles: number[], side: number, half: number): Vec3 {
  'worklet';
  const s = half / 46;
  // Sternal joint to the acromial joint, then down to the shoulder joint.
  const clavicle = spin(35, 5, -11, angles[0], angles[1], 0);
  const scapula = spin(4, -9, 3, angles[5], angles[3], angles[4]);
  return [
    side * s * (clavicle[0] + scapula[0] - 39),
    s * (clavicle[1] + scapula[1] + 4),
    s * (clavicle[2] + scapula[2] + 8),
  ];
}

/** Solve one side for a wrist vector from the shoulder, in Chest units. */
export function shoulderGirdle(wrist: Vec3, side: number, span: number, half: number, small: boolean) {
  'worklet';
  const out = (side * wrist[0]) / span,
    up = wrist[1] / span,
    forward = wrist[2] / span;
  // The raised arm hangs from the scapula and turns it downwards. An arm
  // hanging near the side is already balanced in the authored pose.
  const weight = (small ? 61 : 76) * 0.05 * 9.81;
  const lever = 0.45 * span * 0.00335 * Math.max(0, Math.min(1, Math.hypot(out, forward)) - 0.2);
  const state = balanceGirdle(girdleCommand(out, up, forward), [0, 0, 0, -0.45 * weight * lever, 0, 0]);
  return { ...state, offset: girdleOffset(state.angles, side, half) };
}

/** One side between frames. Arrays follow GIRDLE_AXES, GIRDLE_MUSCLES and
 * GIRDLE_LIGAMENTS. Plain numbers only, so it can live in a shared value. */
export type GirdleState = {
  /** Radians from the authored rest pose. */
  angles: number[];
  /** Tired share of each muscle, 0–1. */
  fatigue: number[];
  /** Active share of each muscle, 0–1. */
  activation: number[];
  /** Tendon tension, N. */
  muscles: number[];
  /** Ligament tension, N. */
  ligaments: number[];
  /** Fibre length and speed, in optimal fibre lengths (per second). */
  fibre: number[];
  speed: number[];
  /** Fixed-step remainder (seconds) and last controller inputs. */
  remainder: number;
  command: number[];
  load: number[];
  /** Hand load above the modelled single-arm capacity, kg. */
  overload: number;
  /** Displacement of the shoulder joint, Chest units. */
  offset: Vec3;
};

// Optimal fibre and tendon length (mm) in GIRDLE_MUSCLES order. Estimates.
const FIBRES = [100, 150, 130, 110, 140, 130, 110, 150, 120, 50, 150];
const TENDONS = [20, 30, 30, 40, 40, 20, 20, 30, 40, 20, 40];
// Prop loads in this game are at most 1.55 kg per hand.
const MAX_HAND_KG = 2;
// Viscous resistance on each axis, Nm s per radian.
const DAMP = [5, 4, 0.3, 5, 3, 2.8];
// Capsule and bone contact end the motion here, whatever the load.
const LOWEST = [-0.45, -0.25, -0.15, -0.35, -0.45, -0.4];
const HIGHEST = [0.45, 0.4, 0.8, 1.1, 0.65, 0.4];
const TICK = 1 / 120;
const LONGEST = 0.1;
// Share of its commanded shortening that a fully tired muscle gives up.
const YIELD = 0.8;
const GRAVITY = 9.81;
const UNIT_METRES = 0.00335;

/** Advance one side by `seconds`. `wrist` is the vector from the resting
 * shoulder in Chest units, as in `shoulderGirdle`, and `kg` the mass held by
 * this hand. A supported arm lets the muscles go and returns to the authored
 * pose. The first call starts settled. Zero seconds changes nothing. Time
 * beyond 0.1 s, such as a paused app, counts as rest for the muscles. */
export function stepGirdle(
  previous: GirdleState | undefined,
  wrist: Vec3,
  side: number,
  span: number,
  half: number,
  small: boolean,
  seconds: number,
  kg: number,
  supported: boolean
): GirdleState {
  'worklet';
  const time = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  if (previous && time === 0) return previous;
  const mass = supported || !Number.isFinite(kg) ? 0 : Math.max(0, kg);
  const overload = Math.max(0, mass - MAX_HAND_KG);
  let command = [0, 0, 0, 0, 0, 0];
  const load = [0, 0, 0, 0, 0, 0];
  if (!supported) {
    const out = (side * wrist[0]) / span,
      up = wrist[1] / span,
      forward = wrist[2] / span;
    command = girdleCommand(out, up, forward);
    const held = Math.min(mass, MAX_HAND_KG) * GRAVITY;
    const weight = (small ? 61 : 76) * 0.05 * GRAVITY;
    // The arm acts at its centre of mass, a held object at the hand.
    const lever = span * UNIT_METRES * Math.max(0, Math.min(1, Math.hypot(out, forward)) - 0.2);
    load[3] = -0.45 * lever * (0.45 * weight + held);
    // A held object also hangs from the outer end of the clavicle.
    load[1] = -held * 0.85 * half * UNIT_METRES;
  }

  const angles: number[] = [],
    fatigue: number[] = [],
    activation: number[] = [],
    tension: number[] = [],
    ligament: number[] = [],
    fibre: number[] = [],
    speed: number[] = [];
  if (previous) {
    for (let j = 0; j < AXES; j++) angles.push(previous.angles[j]);
    for (let i = 0; i < pulls.length; i++) {
      fatigue.push(previous.fatigue[i]);
      activation.push(previous.activation[i]);
      tension.push(previous.muscles[i]);
      fibre.push(previous.fibre[i]);
      speed.push(previous.speed[i]);
    }
  } else {
    // Fit activation, fibres and tendons to the balanced pose.
    const start = balanceGirdle(command, load);
    for (let j = 0; j < AXES; j++) angles.push(Math.max(LOWEST[j], Math.min(HIGHEST[j], start.angles[j])));
    for (let i = 0; i < pulls.length; i++) {
      const row = pulls[i];
      const stress = start.muscles[i] / row[0];
      let length = 1;
      for (let j = 0; j < AXES; j++) length -= (row[1 + j] * angles[j]) / FIBRES[i];
      // Inverse of tendonTension.
      const strain = 0.049 * (stress < 3 / 7 ? Math.sqrt(0.84 * stress) : (0.84 * stress + 0.36) / 1.2);
      const rest = length - (strain * TENDONS[i]) / FIBRES[i];
      fatigue.push(0);
      activation.push(Math.max(0, Math.min(1, (stress - fibrePassive(rest)) / lengthFactor(rest))));
      tension.push(start.muscles[i]);
      fibre.push(rest);
      speed.push(0);
    }
  }

  // Carry fractional ticks instead of adding a whole substep for tiny
  // clock jitter. Interpolate the drive, never the muscle state itself.
  const active = Math.min(LONGEST, time);
  const accumulated = active + (previous?.remainder ?? 0);
  const steps = Math.max(0, Math.round(accumulated / TICK));
  const remainder = accumulated - steps * TICK;
  const unit: MuscleGroup = { activation: 0, fatigued: 0, fibre: 1, speed: 0, tension: 0 };
  const stiff: number[] = [],
    pull: number[] = [],
    long: number[] = [];
  const drive: number[] = [],
    external: number[] = [],
    from: number[] = [];
  for (let n = 0; n < steps; n++) {
    const fraction = Math.min(1, ((n + 1) * TICK - (previous?.remainder ?? 0)) / active);
    for (let j = 0; j < AXES; j++) {
      from[j] = angles[j];
      external[j] = load[j] + ((previous?.load[j] ?? load[j]) - load[j]) * (1 - fraction);
      if (supported) angles[j] *= Math.exp(-TICK / 0.115);
    }
    for (let i = 0; i < pulls.length; i++) {
      let wanted = 0,
        done = 0;
      for (let j = 0; j < AXES; j++) {
        const arm = pulls[i][1 + j];
        wanted += arm * (command[j] + ((previous?.command[j] ?? command[j]) - command[j]) * (1 - fraction));
        done += arm * from[j];
      }
      const goal = wanted - YIELD * fatigue[i] * Math.max(0, wanted);
      const effort = Math.max(0, (goal - done) / RECRUIT - fibrePassive(fibre[i])) / lengthFactor(fibre[i]);
      drive[i] = supported ? 0 : Math.min(1, effort) * (1 - fatigue[i]);
    }
    // Solve the tendon and the six angles together. Re-evaluate each trial
    // from the SAME history. Only the last evaluation advances fatigue.
    let settled = supported;
    for (let pass = 0; pass <= 4; pass++) {
      const commit = settled || pass === 4;
      for (let i = 0; i < pulls.length; i++) {
        const row = pulls[i];
        let done = 0;
        for (let j = 0; j < AXES; j++) done += row[1 + j] * angles[j];
        const factor = lengthFactor(fibre[i]);
        unit.activation = activation[i];
        unit.fatigued = fatigue[i];
        unit.fibre = fibre[i];
        unit.speed = speed[i];
        const tendon = TENDONS[i] / FIBRES[i];
        // No shoulder cohort in Looft et al. Use pooled rates as for the trunk.
        contract(unit, drive[i], factor, 1 + tendon - done / FIBRES[i], TICK, generalRates, tendon);
        if (commit) {
          activation[i] = unit.activation;
          fatigue[i] = unit.fatigued;
          fibre[i] = unit.fibre;
          speed[i] = unit.speed;
          tension[i] = unit.tension * row[0];
          continue;
        }
        // Incremental stiffness is the series combination of tendon and
        // moving fibre, not the much larger tendon stiffness alone.
        pull[i] = unit.tension * row[0];
        const kT = (unit.tension < 3 / 7 ? 2 * Math.sqrt(unit.tension / 0.84) : 1.2 / 0.84) / (0.049 * TENDONS[i]);
        const w = unit.speed / 10;
        const hill = w <= -1 ? 0 : w < 0 ? 5 / (1 - 4 * w) ** 2 : 0.032 / (w + 0.08) ** 2;
        const kF =
          ((unit.activation * factor * hill + 0.1) / (10 * TICK) + 1.4 * Math.max(0, unit.fibre - 1.25)) / FIBRES[i];
        stiff[i] = (row[0] * kT * kF) / (kT + kF);
      }
      if (commit) break;
      for (let i = 0; i < bands.length; i++) {
        let sum = -bands[i][1];
        for (let j = 0; j < AXES; j++) sum += bands[i][3 + j] * angles[j];
        long[i] = sum;
      }
      let largest = 0;
      for (let sweep = 0; sweep < 3; sweep++)
        for (let j = 0; j < AXES; j++) {
          const drag = DAMP[j] / TICK;
          let moment = external[j] - TISSUE[j] * angles[j] - drag * (angles[j] - from[j]);
          let slope = TISSUE[j] + drag;
          for (let i = 0; i < pulls.length; i++) {
            const arm = pulls[i][1 + j] / 1000;
            if (!arm || pull[i] <= 0) continue;
            moment += arm * pull[i];
            slope += arm * arm * 1000 * stiff[i];
          }
          for (let i = 0; i < bands.length; i++) {
            const band = bands[i],
              arm = band[3 + j] / 1000;
            if (!arm || long[i] <= 0) continue;
            const force = band[0] * long[i];
            moment -= arm * Math.min(band[2], force);
            if (force < band[2]) slope += arm * arm * 1000 * band[0];
          }
          const angle = Math.max(LOWEST[j], Math.min(HIGHEST[j], angles[j] + moment / slope));
          const step = angle - angles[j];
          largest = Math.max(largest, Math.abs(step));
          angles[j] = angle;
          for (let i = 0; i < pulls.length; i++) pull[i] -= pulls[i][1 + j] * step * stiff[i];
          for (let i = 0; i < bands.length; i++) long[i] += bands[i][3 + j] * step;
        }
      settled = largest < 1e-6;
    }
  }
  if (time > active) {
    // Suspended time counts as rest. Refit the series lengths at the
    // returning pose so no stale fibre pulls on the first frame back.
    const pause = time - active;
    const recovery = Math.exp(-pause * generalRates[1] * generalRates[2]);
    const release = Math.exp(-pause / 0.08);
    for (let j = 0; j < AXES; j++) angles[j] *= Math.exp(-pause / 0.115);
    for (let i = 0; i < pulls.length; i++) {
      fatigue[i] *= recovery;
      activation[i] *= release;
      speed[i] = 0;
      let length = 1;
      for (let j = 0; j < AXES; j++) length -= (pulls[i][1 + j] * angles[j]) / FIBRES[i];
      const stress = activation[i] * lengthFactor(length) + fibrePassive(length);
      tension[i] = stress * pulls[i][0];
      const strain = 0.049 * (stress < 3 / 7 ? Math.sqrt(0.84 * stress) : (0.84 * stress + 0.36) / 1.2);
      fibre[i] = length - (strain * TENDONS[i]) / FIBRES[i];
    }
  }
  for (const b of bands) {
    let sum = -b[1];
    for (let j = 0; j < AXES; j++) sum += b[3 + j] * angles[j];
    ligament.push(Math.max(0, Math.min(b[2], b[0] * sum)));
  }
  return {
    angles,
    fatigue,
    activation,
    command,
    load,
    remainder,
    overload,
    muscles: tension,
    ligaments: ligament,
    fibre,
    speed,
    offset: girdleOffset(angles, side, half),
  };
}
