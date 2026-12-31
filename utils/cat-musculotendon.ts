/** SI units. Contractile and passive fibres in parallel, in series with an
 * elastic tendon. Parameters are game estimates, see docs/art/cat-motion-study.md. */
export type Muscle = {
  name: string;
  maxForce: number;
  optimal: number;
  slack: number;
  pennation: number;
  maxSpeed: number;
  joint: number;
  arm: number;
  secondArm: number;
};

export type MuscleState = {
  fatigue: number;
  activation: number;
  fibre: number;
  velocity: number;
  strain: number;
  force: number;
  energy: number;
  power: number;
};

function muscle(name: string, joint: number, force: number, fibreMm: number, tendonMm: number,
  angle: number, speed: number, armMm: number, secondMm = 0): Muscle {
  return { name, joint, maxForce: force, optimal: fibreMm / 1000, slack: tendonMm / 1000,
    pennation: angle * Math.PI / 180, maxSpeed: speed, arm: armMm / 1000, secondArm: secondMm / 1000 };
}

// Coordinates in a limb are proximal rotation, elbow/knee extension,
// wrist/hock extension and digit opening. A second arm crosses the preceding joint.
export const FORE_MUSCLES = [
  muscle('deltoid', 0, 40, 43, 26, 12, 10, 10),
  muscle('pectoralis', 0, 53, 56, 23, 9, 10, -12),
  muscle('triceps', 1, 84, 55, 39, 13, 10, 12, -3),
  muscle('biceps', 1, 49, 47, 42, 9, 10, -9, 3),
  muscle('wristExtensor', 2, 32, 34, 65, 10, 11, 6),
  muscle('wristFlexor', 2, 41, 39, 60, 14, 11, -7),
  muscle('digitExtensor', 3, 14, 28, 91, 8, 12, 3, 2),
  muscle('digitFlexor', 3, 27, 35, 101, 12, 11, -4, -3),
];
export const HIND_MUSCLES = [
  muscle('gluteal', 0, 86, 58, 31, 16, 11, 14),
  muscle('iliopsoas', 0, 46, 61, 30, 8, 11, -10),
  muscle('quadriceps', 1, 106, 52, 48, 16, 11, 12),
  muscle('hamstrings', 1, 76, 65, 49, 10, 11, -10, 11),
  muscle('gastrocnemius', 2, 73, 40, 84, 18, 11, 11, -5),
  muscle('tibialis', 2, 31, 38, 63, 10, 11, -7),
  muscle('digitExtensor', 3, 15, 32, 93, 8, 11, 3, -2),
  muscle('digitFlexor', 3, 28, 37, 106, 13, 11, -4, 3),
  muscle('soleus', 2, 29, 41, 64, 10, 5, 10),
  muscle('plantaris', 2, 39, 43, 90, 14, 10, 9, -4),
];
export const AXIAL_MUSCLES = [
  muscle('longissimus', 0, 72, 81, 32, 9, 10, 18),
  muscle('abdominal', 0, 49, 88, 34, 5, 10, -22),
];

// Smooth toe region with stiffness d(F/F0)/d(strain) = 2 + 60 F/F0.
// Above 28/60 F0 the tangent is 30, matching the high-load cat soleus slope.
const TOE_END = Math.log(15) / 60;
const TOE_FORCE = 28 / 60;
// Create the solver inside the drawing runtime. The nested functions
// share one closure, avoiding native worklet calls in the equilibrium
// loop and across the 120 Hz substeps of a chain.
export function createMuscleSolver() {
  'worklet';
  // Fraction of unavailable active fibres. A sustained high recruitment costs
  // more than low-level antigravity tone. Integrate the two pools analytically.
  function muscleFatigue(m: Muscle, old: number, recruitment: number, dt: number) {
    const effort = Math.max(0, Math.min(1, (recruitment - .12) / .88));
    const susceptibility = m.name === 'soleus' ? .19 : m.name === 'gastrocnemius' ? 1.4 : 1;
    const use = .072 * susceptibility * effort * effort;
    const recover = .11 * (1 - effort) ** 2 + .009;
    return old + (use / (use + recover) - old) * -Math.expm1(-(use + recover) * dt);
  }

  function tendonForce(strain: number) {
    if (strain <= 0) return 0;
    if (strain < TOE_END) return Math.expm1(60 * strain) / 30;
    return TOE_FORCE + 30 * (strain - TOE_END);
  }

  /** Positive velocity means lengthening. Force includes passive tension and
   * small parallel damping so that a deactivated fibre can relax under load. */
  function fibreForce(length: number, velocity: number, activation: number) {
    const width = (length - 1) / .46;
    const active = activation * Math.exp(-width * width);
    const speed = velocity < 0 ? Math.max(0, 1 + velocity) / (1 - 4 * velocity)
      : 1 + .55 * velocity / (.16 + velocity);
    const passive = 3.3 * Math.max(0, length - 1) ** 2;
    return Math.max(0, active * speed + passive + .065 * velocity);
  }

  function tendonEnergy(m: Muscle, strain: number) {
    if (strain <= 0) return 0;
    const toe = Math.min(strain, TOE_END), linear = strain - toe;
    const area = (Math.expm1(60 * toe) / 60 - toe) / 30 + TOE_FORCE * linear + 15 * linear * linear;
    return area * m.slack * m.maxForce;
  }

  /** Shortening per radian equals the signed moment arm. */
  function pathLength(m: Muscle, q: number, preceding = 0) {
    return m.slack + m.optimal * Math.cos(m.pennation) - m.arm * q - m.secondArm * preceding;
  }

  /** Implicit equilibrium over one substep. Search along the line of pull, so
   * tendon and fibre projections always sum to the geometric path length. */
  function stepMuscle(m: Muscle, prior: MuscleState | undefined, path: number,
    excitation: number, dt: number, exertion?: number): MuscleState {
    if (prior && dt <= 0) return prior;
    const drive = Math.max(0, Math.min(1, excitation));
    const activation = prior ? drive + (prior.activation - drive) *
      Math.exp(-dt / (drive > prior.activation ? .015 : .050)) : drive;
    // Isolated planner strokes use a fresh muscle. Playback retains capacity
    // across commands. Fatigue never weakens the passive fibre or tendon.
    const fatigue = exertion === undefined ? 0 : muscleFatigue(m, prior?.fatigue ?? 0, activation * exertion, dt);
    const active = activation * (1 - fatigue);
    // The inputs may be host objects in the render worklet. Snapshot the
    // constants once per muscle, outside the equilibrium iterations.
    const { optimal, pennation, maxSpeed, slack } = m;
    const previousLength = prior?.fibre;
    const thickness = optimal * Math.sin(pennation);
    const lengthRate = prior ? 1 / (dt * optimal * maxSpeed) : 0;
    const available = Math.max(0, path - slack);
    // When both sides are slack a deactivated fibre retains its last length.
    const projected = previousLength !== undefined ? Math.sqrt(Math.max(0, previousLength ** 2 - thickness ** 2)) : optimal * Math.cos(pennation);
    let lo = 0, hi = Math.max(available, Math.min(path, projected));
    let fibre = 0, strain = 0, force = 0, velocity = 0;
    for (let i = 0; i < 18; i++) {
      const x = (lo + hi) * .5;
      fibre = Math.sqrt(x * x + thickness * thickness);
      strain = Math.max(0, (available - x) / slack);
      velocity = previousLength !== undefined ? (fibre - previousLength) * lengthRate : 0;
      force = tendonForce(strain);
      const residual = force - fibreForce(fibre / optimal, velocity, active) * x / fibre;
      if (residual > 0) lo = x;
      else hi = x;
    }
    const energy = tendonEnergy(m, strain);
    return { activation, fatigue, fibre, velocity: velocity * m.optimal * m.maxSpeed, strain,
      force: force * m.maxForce, energy, power: prior ? (prior.energy - energy) / dt : 0 };
  }
  return { stepMuscle, pathLength, tendonForce, fibreForce, tendonEnergy, muscleFatigue };
}

// The planner runs in ordinary JS and can reuse the same solver.
export const { stepMuscle, pathLength, tendonForce, fibreForce, tendonEnergy, muscleFatigue } = createMuscleSolver();
