import type { Person } from '@/utils/household-day';

/** Reduced frontal-plane model of the first step, SI units. Two opposed
 * hip muscle groups move the centre of pressure. An inverted pendulum
 * integrates the resulting ground force into the body shift on screen.
 * Sources, estimates and limits: docs/art/household-balance.md. */
const G = 9.81;
const HZ = 480;
const SAMPLE_HZ = 60;
const SECONDS = 0.9;
// First-order excitation to activation, Millard et al. 2013 defaults.
const RISE = 0.01;
const FALL = 0.04;
const ARM = 0.055;
const FIBRE = 0.08;
const MAX_SPEED = 10;
const TONE = 0.04;
// The heel can come up once almost all the weight is on the other foot.
const UNLOADED = 0.06;
// The apartment walk starts within a sixth of a second. Real walkers
// take 0.3-0.5 s, so the push towards the free foot is compressed too.
const PUSH_TIME = 0.085;
const LATEST = 0.21;
// On one foot the pressure rolls towards the inner edge of the shoe,
// letting the body fall towards the next footprint. Rig estimate.
const INNER = 0.03;
const ROLL = 0.06;

export type BalanceConditions = { mass?: number; strength?: number };

// torque: one hip's peak abduction torque. half: half the standing width
// of the rig. sway, land, rate: the walk this first step has to join.
const BODIES = {
  alex: { mass: 76, height: 1, torque: 140, half: 0.097, sway: 0.021, land: 0.455, rate: 0.661 },
  mia: { mass: 61, height: 0.89, torque: 86, half: 0.08, sway: 0.021, land: 0.42, rate: 0.718 },
};

export type FirstStep = {
  release: number;
  shift: number[];
  pressure: number[];
  load: number[];
  push: number[];
  catching: number[];
};

function activate(activation: number, excitation: number, dt: number) {
  const scale = 0.5 + 1.5 * activation;
  const tau = excitation > activation ? RISE * scale : FALL / scale;
  return excitation + (activation - excitation) * Math.exp(-dt / tau);
}

/** Hill-type force of one group, with a rigid tendon. */
export function hipForce(max: number, activation: number, stretch: number, velocity: number) {
  const length = Math.exp(-((stretch / FIBRE) ** 2) / 0.45);
  const v = Math.max(-1, Math.min(1, velocity / (FIBRE * MAX_SPEED)));
  const speed = v < 0 ? (1 + v) / (1 - v / 0.25) : 1 + (0.4 * v) / (v + 0.12);
  const passive = stretch > 0 ? 0.05 * (stretch / FIBRE) ** 2 : 0;
  return max * (activation * length * speed + passive);
}

/** Positive shift and pressure point towards the first supporting foot.
 * The motor command is planned for the healthy body, then executed by the
 * muscles supplied in `conditions`. A weak hip is not told that it is weak. */
export function simulateFirstStep(id: Person, conditions: BalanceConditions = {}): FirstStep {
  const body = BODIES[id];
  const mass = conditions.mass ?? body.mass;
  const strength = conditions.strength ?? 1;
  if (!(mass > 0) || !(strength >= 0) || !Number.isFinite(mass + strength))
    throw new RangeError('Balance needs a positive mass and a non-negative strength');
  const { half, height } = body;
  const omega2 = G / height;
  // The abductors of one hip and the adductors of the other act together.
  // Count the pair as 1.5 times one hip, below the sum of two maxima.
  const planned = (1.5 * body.torque) / ARM;
  const max = planned * strength;
  const dt = 1 / HZ;
  let y = 0,
    v = 0,
    push = TONE,
    catching = TONE,
    release = LATEST;
  let lifted = false;
  const result: FirstStep = { release, shift: [], pressure: [], load: [], push: [], catching: [] };
  for (let i = 0; i <= SECONDS * HZ; i++) {
    const t = i * dt;
    const landed = t >= body.land;
    // Gait sway to follow after landing. It crosses the middle on contact.
    const angle = 2 * Math.PI * body.rate * (t - body.land);
    let aim: number;
    if (!lifted) aim = t < PUSH_TIME ? -0.92 * half : 1.12 * half;
    else if (!landed) aim = half;
    else {
      const w = 2 * Math.PI * body.rate;
      const target = -body.sway * Math.sin(angle);
      const speed = -body.sway * w * Math.cos(angle);
      const wanted = -w * w * target + 90 * (target - y) + 17 * (speed - v);
      aim = y - wanted / omega2;
    }
    const drive = (aim * body.mass * G) / (planned * ARM);
    push = activate(push, Math.max(TONE, Math.min(1, TONE - drive)), dt);
    catching = activate(catching, Math.max(TONE, Math.min(1, TONE + drive)), dt);
    // Lean lengthens one group while it shortens the other.
    const stretch = (ARM * y) / height;
    const rate = (ARM * v) / height;
    const pushForce = hipForce(max, push, stretch, rate);
    const catchForce = hipForce(max, catching, -stretch, -rate);
    const moment = ARM * (catchForce - pushForce);
    // Pressure cannot leave the shoes. On one foot it stays under that shoe.
    const inner = half - INNER * (1 - Math.exp(-(t - release) / ROLL));
    const pressure = lifted && !landed ? inner : Math.max(-half, Math.min(half, moment / (mass * G)));
    // Once the foot lifts, pressure can travel within the support
    // shoe without transferring any load back to the airborne foot.
    const load = lifted && !landed ? 0 : (half - pressure) / (2 * half);
    if (!lifted && t > PUSH_TIME && (load < UNLOADED || t >= LATEST)) {
      lifted = true;
      release = t;
    }
    if (i % (HZ / SAMPLE_HZ) === 0) {
      result.shift.push(y);
      result.pressure.push(pressure);
      result.load.push(load);
      result.push.push(pushForce);
      result.catching.push(catchForce);
    }
    v += omega2 * (y - pressure) * dt;
    y += v * dt;
  }
  return { ...result, release };
}

// Solve once on JS when the module loads. Filament only reads the table,
// so frame rate, pauses and repeated trips cannot accumulate an error.
export const FIRST_STEPS = { alex: simulateFirstStep('alex'), mia: simulateFirstStep('mia') };

// The hips carry more of a sideways shift than the trunk above them.
// Readability estimate for the room camera, not a measured ratio.
const PELVIS = 1.25;

/** Peak pelvis shift in metres while stepping from foot to foot, `seconds`
 * per pair of steps. Steady sway of the same pendulum as the pressure
 * alternates between the shoes. A slow step has time to load the leg, a
 * quick one does not. */
export function steppingSway(id: Person, seconds: number) {
  'worklet';
  const { half, height } = BODIES[id];
  const omega2 = G / height;
  const rate = (2 * Math.PI) / seconds;
  return (PELVIS * (4 / Math.PI) * half * omega2) / (omega2 + rate * rate);
}

export function firstStepRelease(id: Person) {
  'worklet';
  return FIRST_STEPS[id].release;
}

/** Pelvis shift in metres, towards the first supporting foot. */
export function firstStepShift(id: Person, seconds: number) {
  'worklet';
  const { shift } = FIRST_STEPS[id];
  const at = Math.max(0, Math.min(shift.length - 1, seconds * 60));
  const i = Math.min(shift.length - 2, Math.floor(at));
  // Cubic through neighbours keeps the velocity continuous between samples.
  const a = shift[i],
    b = shift[i + 1];
  const before = i ? shift[i - 1] : a;
  const after = i + 2 < shift.length ? shift[i + 2] : b;
  const u = at - i;
  const m = (b - before) / 2,
    n = (after - a) / 2;
  return PELVIS * (a + u * (m + u * (3 * (b - a) - 2 * m - n + u * (2 * (a - b) + m + n))));
}
