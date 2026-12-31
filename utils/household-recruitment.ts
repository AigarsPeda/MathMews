import { FINGER_BASE, FINGER_LIMITS } from '@/utils/household-fingers';
import { MUSCLES, SIDE_AXES, TRUNK_AXES } from '@/utils/household-anatomy';
import {
  ankleRates,
  contract,
  elbowRates,
  fibrePassive,
  generalRates,
  gripRates,
  kneeRates,
  lengthFactor,
  velocityFactor,
  type FatigueRates,
  type MuscleGroup,
} from '@/utils/household-muscle';

const count = TRUNK_AXES + 2 * SIDE_AXES;
// Neutral operating posture, radians. Short fibres reach their end range
// sooner. Softly flatten the excursion and its derivative together.
const limb = [-0.48, 0, 0.12, 0.85, 0.11, 0, 0, -0.48, 0, 0.45, 1.05, 0, 0, 0, ...FINGER_LIMITS.map(() => 0.25)];
const neutral = [0.14, 0, 0, 0, 0, 0, ...limb, ...limb];

function ratesFor(axes: number[]): FatigueRates {
  const local = axes.map((i) => (i < TRUNK_AXES ? -1 : (i - TRUNK_AXES) % SIDE_AXES));
  if (local.some((j) => j >= FINGER_BASE)) return gripRates;
  if (local.includes(10)) return elbowRates;
  if (local.includes(4)) return ankleRates;
  if (local.includes(3)) return kneeRates;
  return generalRates;
}

// Compute static data once. Only numerical path parameters cross the worklet boundary.
// Force scaling reconciles the very different strength calibrations of the donor models.
const paths = MUSCLES.map((m) => {
  const first = m.axes[0];
  const region = first < TRUNK_AXES ? -1 : (first - TRUNK_AXES) % SIDE_AXES;
  const scale = region < 0 ? 1 : region <= 6 ? 0.55 : region >= 11 ? 1.35 : 1;
  return {
    joints: m.axes,
    arms: m.arms,
    optimal: m.fibre,
    tendon: m.tendon / m.fibre,
    peak: m.force * scale,
    rates: ratesFor(m.axes),
    region,
  };
});

export type Recruitment = {
  // Parallel arrays avoid allocating hundreds of nested worklet host objects.
  activation: number[];
  fatigue: number[];
  fibre: number[];
  speed: number[];
  tension: number[];
  torque: number[];
  legFatigue: number;
  armFatigue: number;
};

// Project the desired moments onto nonnegative muscle forces. Use a single
// drive for each path so a hamstring cannot pull at the hip without also
// flexing the knee. Resolve competing goals using the remaining error across
// all axes. The resulting drive goes through the actual tendon solver below.
export function recruitMuscles(
  old: Recruitment | undefined,
  angles: number[],
  velocity: number[],
  demand: number[],
  small: boolean,
  dt: number,
  strength: number,
  drive: number,
  muscleScale?: number[]
): Recruitment {
  'worklet';
  const priorFatigue = old?.fatigue,
    priorSpeed = old?.speed,
    priorActivation = old?.activation,
    priorFibre = old?.fibre;
  const torque = Array<number>(count).fill(0);
  const available = Array<number>(count * 2).fill(0);
  const rest = Array<number>(count).fill(0);
  const limit = Array<number>(paths.length);
  const length: number[] = [],
    stretch: number[] = [],
    leverage: number[] = [],
    gain: number[] = [];
  const commands = Array<number>(paths.length).fill(0);
  const power = Math.max(0, strength) * (small ? 0.73 : 1);
  const size = small ? 0.89 : 1;
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    let x = 0,
      speed = 0;
    for (let k = 0; k < path.joints.length; k++) {
      const j = path.joints[k];
      x += path.arms[k] * (angles[j] - neutral[j]);
      speed += path.arms[k] * velocity[j];
    }
    const excursion = Math.tanh(x / (0.6 * path.optimal));
    const gradient = 1 - excursion * excursion;
    const v = (-speed * gradient) / path.optimal;
    const len = 1 - 0.6 * excursion;
    length.push(len);
    stretch.push(v);
    leverage.push(gradient);
    limit[i] = 1 - (priorFatigue?.[i] ?? 0);
    const factor = Math.min(1, Math.max(0, muscleScale?.[i] ?? 1));
    const capacity = path.peak * power * gradient * factor;
    const active = capacity * lengthFactor(len) * velocityFactor(v);
    gain.push(active);
    const passive = capacity * fibrePassive(len) + active * 0.012;
    for (let k = 0; k < path.joints.length; k++) {
      const j = path.joints[k],
        arm = path.arms[k];
      available[2 * j + (arm < 0 ? 1 : 0)] += Math.abs(arm) * active * limit[i];
      rest[j] += arm * passive;
    }
  }
  const error = Array<number>(count);
  for (let pass = 0; pass < 4; pass++) {
    for (let j = 0; j < count; j++) {
      const residual = demand[j] - rest[j] - torque[j];
      error[j] = residual / Math.max(1, available[2 * j + (residual < 0 ? 1 : 0)]);
      torque[j] = 0;
    }
    for (let i = 0; i < paths.length; i++) {
      const { joints, arms } = paths[i];
      let total = 0,
        delta = 0;
      for (let k = 0; k < joints.length; k++) {
        delta += arms[k] * error[joints[k]];
        total += Math.abs(arms[k]);
      }
      const command = Math.max(0, Math.min(limit[i], commands[i] + (0.72 * delta) / total));
      commands[i] = command;
      for (let k = 0; k < joints.length; k++) torque[joints[k]] += arms[k] * gain[i] * command;
    }
  }
  torque.fill(0);
  const activation: number[] = [],
    fatigue: number[] = [],
    fibre: number[] = [],
    speed: number[] = [],
    tension: number[] = [];
  let legFatigue = 0,
    armFatigue = 0;
  const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6));
  const h = dt / steps;
  // This object never escapes the solver. Store numeric results only.
  const unit: MuscleGroup = { activation: 0, fatigued: 0, fibre: 1, speed: 0, tension: 0 };
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i],
      tendon = path.tendon;
    const command = drive * (0.012 + commands[i]);
    unit.activation = priorActivation?.[i] ?? command;
    unit.fatigued = priorFatigue?.[i] ?? 0;
    unit.speed = priorSpeed?.[i] ?? 0;
    const initialStress = command * lengthFactor(length[i]) + fibrePassive(length[i]);
    const strain =
      0.049 * (initialStress < 3 / 7 ? Math.sqrt(0.84 * initialStress) : (0.84 * initialStress + 0.36) / 1.2);
    unit.fibre = priorFibre?.[i] ?? Math.max(0.35, length[i] - strain * tendon);
    unit.tension = initialStress;
    for (let n = 1; n <= steps && h > 0; n++) {
      const current = length[i] - stretch[i] * h * (steps - n);
      contract(unit, command, lengthFactor(unit.fibre), current + tendon, h, path.rates, tendon);
    }
    const factor = Math.min(1, Math.max(0, muscleScale?.[i] ?? 1));
    const force = (unit.tension * path.peak * power * factor) / size;
    activation.push(unit.activation);
    fatigue.push(unit.fatigued);
    fibre.push(unit.fibre);
    speed.push(unit.speed);
    tension.push(force);
    for (let k = 0; k < path.joints.length; k++) torque[path.joints[k]] += path.arms[k] * leverage[i] * force * size;
    if (path.region >= 0 && path.region <= 6) legFatigue = Math.max(legFatigue, unit.fatigued);
    if (path.region > 6) armFatigue = Math.max(armFatigue, unit.fatigued);
  }
  return { activation, fatigue, fibre, speed, tension, torque, legFatigue, armFatigue };
}
