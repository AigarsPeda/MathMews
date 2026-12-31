import { FINGER_LIMITS } from '@/utils/household-fingers';
import { SIDE_AXES, TRUNK_AXES } from '@/utils/household-anatomy';
import { recruitMuscles, type Recruitment } from '@/utils/household-recruitment';
import { ligamentResponse } from '@/utils/household-ligaments';

export { SIDE_AXES, TRUNK_AXES };
// SI units. Each row describes one local axis of the motor controller.
// [lower and upper angles (degrees), isometric Nm, inertia kg m²].
// These are game calibration values. See docs/art/household-anatomy.md.
const axial = [
  [-32, 75, 210, 6.2],
  [-55, 55, 105, 1.6],
  [-42, 42, 145, 6.2], // back
  [-55, 55, 28, 0.075],
  [-70, 70, 17, 0.042],
  [-40, 40, 24, 0.075], // neck
];
const lateral = [
  [-130, 35, 180, 2.1],
  [-50, 50, 75, 0.22],
  [-35, 56, 140, 2.1], // hip
  [-4, 150, 195, 0.34], // knee
  [-28, 55, 135, 0.027],
  [-32, 32, 34, 0.024],
  [-30, 36, 42, 0.018], // ankle
  [-168, 60, 75, 0.49],
  [-90, 90, 40, 0.07],
  [-42, 175, 70, 0.49], // shoulder
  [-3, 152, 62, 0.095], // elbow
  [-38, 38, 13, 0.006],
  [-90, 90, 15, 0.005],
  [-78, 78, 17, 0.006], // wrist and pronation
  ...FINGER_LIMITS.map(([lo, hi, strength], i) => [lo, hi, strength, [0.00009, 0.00003, 0.000007][i % 3]]),
];
const axes = [...axial, ...lateral, ...lateral];

export type BodySample = {
  angles: number[];
  // Muscle moments needed to counter gravity and external forces.
  moments: number[];
  // Fraction of upright load. Reclining on a mattress unloads the back.
  upright: number;
  support: number[];
};

export type ResidentDynamics = {
  muscles: Recruitment;
  ligaments: ReturnType<typeof ligamentResponse>;
  angles: number[];
  speed: number[];
  offset: number[];
  rate: number[];
  pace: number;
  drop: number;
  lean: number;
};

function bound(x: number, upper: number) {
  'worklet';
  return Math.max(-upper, Math.min(upper, x));
}

// Kinematics supply the motor goal. The difference between the required and
// delivered torque drives a compliant joint. Implicit spring and damper keep
// small joints stable even when a render frame takes 1/15 s.
export function stepBody(
  previous: ResidentDynamics | undefined,
  pose: BodySample,
  small: boolean,
  seconds: number,
  strengthScale = 1,
  // Optional 0..1 force fractions, indexed by MUSCLES and LIGAMENTS.
  individual?: { muscleScale?: number[]; bandScale?: number[] }
): ResidentDynamics {
  'worklet';
  const dt = Math.min(0.067, Math.max(0, seconds));
  if (previous && !dt) return previous;
  const speed: number[] = [],
    offset: number[] = [],
    rate: number[] = [];
  const { angles, moments, upright } = pose;
  const prevAngles = previous?.angles,
    prevSpeed = previous?.speed,
    prevOffset = previous?.offset,
    prevRate = previous?.rate;
  const slope = 1 - Math.exp(-dt / 0.052);
  const external: number[] = [],
    demand: number[] = [],
    velocity: number[] = [];
  for (let i = 0; i < axes.length; i++) {
    const row = axes[i];
    const capacity = row[2] * (small ? 0.73 : 1);
    const v = prevAngles && dt ? bound((angles[i] - prevAngles[i]) / dt, 18) : 0;
    velocity.push(v);
    const last = prevSpeed?.[i] ?? 0;
    const filtered = last + (v - last) * slope;
    speed.push(filtered);
    const inertia = row[3] * (small ? 0.64 : 1);
    const load = moments[i] + upright * bound(dt ? (inertia * (filtered - last)) / dt : 0, 0.68 * capacity);
    external.push(load);
    const x = prevOffset?.[i] ?? 0,
      dx = prevRate?.[i] ?? 0;
    demand.push(load - upright * capacity * (1.4 * x + 0.045 * dx));
  }
  const ligaments = ligamentResponse(angles, velocity, small, individual?.bandScale);
  const muscles = recruitMuscles(
    previous?.muscles,
    angles,
    velocity,
    demand,
    small,
    dt,
    strengthScale,
    upright,
    individual?.muscleScale
  );
  let flexion = 0;
  for (let i = 0; i < axes.length; i++) {
    const row = axes[i];
    const sideAxis = i < TRUNK_AXES ? -1 : (i - TRUNK_AXES) % SIDE_AXES;
    const min = (row[0] * Math.PI) / 180,
      max = (row[1] * Math.PI) / 180;
    const capacity = row[2] * (small ? (sideAxis === 2 ? 86 / 140 : 0.73) : 1);
    const inertia = row[3] * (small ? 0.64 : 1);
    const x = prevOffset?.[i] ?? 0,
      dx = prevRate?.[i] ?? 0;
    const k = capacity * 6;
    const damping = 2.1 * Math.sqrt(k * inertia) + 0.14 * capacity;
    const residual = upright * (muscles.torque[i] + ligaments.moments[i] - external[i]);
    const next = (inertia * dx + dt * (residual - k * x)) / (inertia + dt * (damping + dt * k));
    // The animation and IK already carry the large excursions. Only yield
    // inside the available range. Don't snap a stylised pose to a ROM limit.
    const delta = bound(next, 0.76) * dt;
    const angle = bound(
      Math.max(Math.min(0, min - angles[i]), Math.min(Math.max(0, max - angles[i]), x + delta)),
      0.085
    );
    offset.push(angle);
    rate.push(dt ? bound((angle - x) / dt, 0.76) : 0);
    if (sideAxis >= 0 && sideAxis <= 6) {
      const load = pose.support[i < TRUNK_AXES + SIDE_AXES ? 0 : 1];
      if (sideAxis === 3) flexion += load * angle;
      if (sideAxis === 0 || sideAxis === 4) flexion -= 0.45 * load * angle;
    }
  }
  // Persistent, local fatigue affects even a fully constrained chain.
  // Pacing is shared by the path integrator and collision prediction.
  const blend = 1 - Math.exp(-dt / 0.16);
  const oldPace = previous?.pace ?? 1,
    oldDrop = previous?.drop ?? 0,
    oldLean = previous?.lean ?? 0;
  const { legFatigue: legs, armFatigue: arms } = muscles;
  const pace = 1 - 0.24 * legs;
  const drop = upright * bound(0.043 * flexion + 0.009 * legs, 0.012);
  const lean = upright * (0.068 * arms + 0.046 * legs);
  return {
    muscles,
    ligaments,
    angles,
    speed,
    offset,
    rate,
    pace: oldPace + blend * (pace - oldPace),
    drop: oldDrop + blend * (drop - oldDrop),
    lean: oldLean + blend * (lean - oldLean),
  };
}
