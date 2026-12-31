/** One degree of freedom driven by two opposing Hill muscle-tendon groups and
 * restrained by tension-only ligaments. Sources, derivations and limits are in
 * docs/art/household-muscle.md. Lengths are in optimal fibre lengths, tensions
 * in maximum isometric force and speeds in optimal fibre lengths per second. */

export type MuscleGroup = {
  /** Active share of the motor units, 0..1. Fatigued + active never exceeds 1. */
  activation: number;
  /** Fatigued share of the motor units. The remaining share is resting. */
  fatigued: number;
  fibre: number;
  speed: number;
  tension: number;
};
export type MusclePair = {
  /** False until the first step has fitted the fibres to the joint angle. */
  ready: boolean;
  flexor: MuscleGroup;
  extensor: MuscleGroup;
  /** Net muscle + ligament torque, Nm. */
  torque: number;
  /** Ligament torque alone, Nm. Negative near the upper limit. */
  passive: number;
  /** The more tired of the two groups, 0..1. */
  fatigue: number;
  /** Tendon tension of the group pulling towards positive angles, N. */
  positive: number;
  /** Tendon tension of the opposing group, N. */
  negative: number;
};

const STEP = 1 / 120;
const MAX_ACTIVE_TIME = 0.1;
const MAX_SPEED = 10;
const TENDON = 1.5;
const TENDON_STRAIN = 0.049;
const TONE = 0.015;
const DAMPING = 0.1;
// Looft et al. (2018), table 4. F, R (per second), rest multiplier.
export type FatigueRates = [number, number, number];
export const generalRates: FatigueRates = [0.00970, 0.00091, 15];
export const kneeRates: FatigueRates = [0.01500, 0.00149, 15];
export const ankleRates: FatigueRates = [0.00589, 0.00058, 15];
export const elbowRates: FatigueRates = [0.00912, 0.00094, 15];
export const gripRates: FatigueRates = [0.00980, 0.00064, 30];

/** Quadratic toe, then a straight line. 1 at 4.9 % strain, never pushes. */
export function tendonTension(strain: number) {
  'worklet';
  const x = strain / TENDON_STRAIN;
  if (x <= 0) return 0;
  return x < 0.6 ? x * x / 0.84 : (1.2 * x - 0.36) / 0.84;
}

/** Hill hyperbola while shortening (negative speed), 1.4 ceiling while lengthening. */
export function velocityFactor(speed: number) {
  'worklet';
  const w = speed / MAX_SPEED;
  if (w <= -1) return 0;
  return w < 0 ? (1 + w) / (1 - 4 * w) : 1 + 0.4 * w / (w + 0.08);
}

export function lengthFactor(fibre: number) {
  'worklet';
  return Math.exp(-(fibre - 1) * (fibre - 1) / 0.45);
}

export function fibrePassive(fibre: number) {
  'worklet';
  const x = Math.max(0, fibre - 1.25);
  return 0.7 * x * x;
}

/** Signed ligament torque. Each side is slack until the joint nears its limit. */
export function ligamentTorque(q: number, velocity: number, min: number, max: number, strength: number) {
  'worklet';
  const margin = Math.min(0.15, 0.1 * (max - min));
  const upper = q - max + margin;
  const lower = min + margin - q;
  const stretch = Math.max(upper, lower);
  if (stretch <= 0) return 0;
  const side = upper > lower ? 1 : -1;
  const elastic = 0.08 * (Math.exp(Math.min(8, 12 * stretch)) - 1) / (Math.exp(12 * margin) - 1);
  const viscous = Math.max(0, Math.min(2, 1 + 0.1 * side * velocity));
  return -side * strength * Math.min(3, elastic * viscous);
}

/** Advance the three motor-unit compartments. Changes only the given local copy. */
function tire(group: MuscleGroup, seconds: number, rates: FatigueRates) {
  'worklet';
  const rest = Math.max(0, Math.min(1, (0.08 - group.activation) / 0.05));
  const recovery = rates[1] * (1 + (rates[2] - 1) * rest);
  const gain = rates[0] * group.activation;
  // Exact for a constant activation, so a minute's pause can pass in one step.
  const level = gain / recovery;
  group.fatigued = Math.max(0, Math.min(1, level + (group.fatigued - level) * Math.exp(-seconds * recovery)));
  group.activation = Math.min(group.activation, 1 - group.fatigued);
}

/** Advance one local group copy. `length` is its force-length
 * factor and `path` the whole muscle-tendon length. */
export function contract(group: MuscleGroup, excitation: number, length: number, path: number, h: number, rates: FatigueRates, tendon = 1.5) {
  'worklet';
  const drive = Math.max(0, Math.min(1 - group.fatigued, excitation));
  const pace = 0.5 + 1.5 * group.activation;
  const tau = drive > group.activation ? 0.01 * pace : 0.04 / pace;
  group.activation += (drive - group.activation) * h / (tau + h);
  tire(group, h, rates);

  // Fibre and tendon carry the same tension at the end of the step. The
  // residual rises with speed, so a bracketed Newton search cannot diverge.
  const active = group.activation * length;
  const room = path - tendon - group.fibre;
  let low = -2 * MAX_SPEED;
  let high = Math.max(0, room / h);
  let v = Math.max(low, Math.min(high, group.speed));
  for (let i = 0; i < 12; i++) {
    const strain = (room - h * v) / tendon;
    const x = strain / TENDON_STRAIN;
    const over = Math.max(0, group.fibre + h * v - 1.25);
    const w = v / MAX_SPEED;
    const residual = active * velocityFactor(v) + DAMPING * w + 0.7 * over * over - tendonTension(strain);
    if (Math.abs(residual) < 1e-6) break;
    if (residual > 0) high = v;
    else low = v;
    const hill = w <= -1 ? 0 : w < 0 ? -5 / ((1 - 4 * w) * (1 - 4 * w)) : 0.032 / ((w + 0.08) * (w + 0.08));
    const slope = active * Math.abs(hill) / MAX_SPEED + DAMPING / MAX_SPEED + 1.4 * over * h
      + (x <= 0 ? 0 : x < 0.6 ? 2 * x : 1.2) / 0.84 * h / (tendon * TENDON_STRAIN);
    const next = v - residual / slope;
    v = next > low && next < high ? next : (low + high) / 2;
  }
  const fibre = Math.max(0.35, Math.min(1.9, group.fibre + h * v));
  group.speed = (fibre - group.fibre) / h;
  group.fibre = fibre;
  group.tension = Math.min(1.8, tendonTension((path - fibre) / tendon - 1));
}

export function freshPair(): MusclePair {
  'worklet';
  return {
    ready: false,
    flexor: { activation: 0, fatigued: 0, fibre: 1, speed: 0, tension: 0 },
    extensor: { activation: 0, fatigued: 0, fibre: 1, speed: 0, tension: 0 },
    torque: 0, passive: 0, fatigue: 0, positive: 0, negative: 0,
  };
}

/** Advance one joint axis. Angles are in rad, demand and strength in Nm, arm in
 * m. Time beyond 0.1 s, such as a paused app, passes as rest. */
export function stepPair(state: MusclePair, q: number, velocity: number, demand: number, dt: number,
  min: number, max: number, strength: number, arm: number, region?: FatigueRates,
  ligamentStrength = strength, drive = 1): MusclePair {
  'worklet';
  const rates = region ?? generalRates;
  const low = Number.isFinite(min) ? min : -1;
  const high = Math.max(low + 0.01, Number.isFinite(max) ? max : 1);
  const power = Number.isFinite(strength) ? Math.max(0, strength) : 0;
  const lever = Number.isFinite(arm) ? Math.max(0.001, Math.abs(arm)) : 0.03;
  const rate = Number.isFinite(velocity) ? Math.max(-40, Math.min(40, velocity)) : 0;
  const middle = (low + high) / 2;
  const angle = Number.isFinite(q) ? Math.max(low - 0.5, Math.min(high + 0.5, q)) : middle;
  const wanted = Number.isFinite(demand) && power > 0 ? Math.max(-2, Math.min(2, demand / power)) : 0;
  const seconds = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  // Radians that shorten a fibre by its optimal length.
  const gear = Math.max(1, Math.min(3.2, (high - low) / 1.1));

  const a = state.flexor, b = state.extensor;
  const flexor: MuscleGroup = { activation: a.activation, fatigued: a.fatigued, fibre: a.fibre, speed: a.speed, tension: a.tension };
  const extensor: MuscleGroup = { activation: b.activation, fatigued: b.fatigued, fibre: b.fibre, speed: b.speed, tension: b.tension };
  const duration = Math.min(MAX_ACTIVE_TIME, seconds);
  const count = Math.ceil(duration / STEP - 1e-6);
  const h = count > 0 ? duration / count : 0;
  const start = (angle - rate * duration - middle) / gear;
  if (!state.ready) {
    flexor.fibre = Math.max(0.35, Math.min(1.9, 1 - start));
    extensor.fibre = Math.max(0.35, Math.min(1.9, 1 + start));
  }
  const stretch = rate / gear;
  for (let i = 1; i <= count; i++) {
    const turn = start + stretch * h * i;
    const fl = lengthFactor(flexor.fibre), el = lengthFactor(extensor.fibre);
    // Active torque still needed after resting tone and stretched fibres.
    const needed = wanted + fibrePassive(extensor.fibre) + TONE * el - fibrePassive(flexor.fibre) - TONE * fl;
    const up = TONE + Math.max(0, needed) / (fl * Math.max(0.15, velocityFactor(-stretch)));
    const down = TONE + Math.max(0, -needed) / (el * Math.max(0.15, velocityFactor(stretch)));
    contract(flexor, up * drive, fl, 1 + TENDON - turn, h, rates);
    contract(extensor, down * drive, el, 1 + TENDON + turn, h, rates);
  }
  if (seconds > duration) {
    flexor.activation = Math.min(flexor.activation, TONE);
    extensor.activation = Math.min(extensor.activation, TONE);
    tire(flexor, seconds - duration, rates);
    tire(extensor, seconds - duration, rates);
  }
  const passive = ligamentTorque(angle, rate, low, high, Number.isFinite(ligamentStrength) ? Math.max(0, ligamentStrength) : 0);
  return {
    ready: true, flexor, extensor, passive,
    torque: (flexor.tension - extensor.tension) * power + passive,
    fatigue: Math.max(flexor.fatigued, extensor.fatigued),
    positive: flexor.tension * power / lever,
    negative: extensor.tension * power / lever,
  };
}
