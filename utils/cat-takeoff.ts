import jump from '@/constants/cat-jump.json';
import pulses from '@/constants/cat-push.json';
import { CAT_MASS_KG, METRES_PER_RIG_UNIT } from '@/utils/cat-muscle-dynamics';
import { HIND_MUSCLES, pathLength, stepMuscle, type MuscleState } from '@/utils/cat-musculotendon';
import type { Vec3 } from '@/utils/native-room-geometry';

const G = 9.81;
const HZ = 120, STEPS = 15, PUSH = STEPS / HZ;
const AIR = jump.touchdown - jump.takeoff;
const STROKE = [.98, 1.23, 1.32, -.55];
// Effective parallel recruitment of the whole extensor groups. Calibrated
// for the apartment rig, whose individual pose actuators model small bundles.
const BUNDLES = 14;
const EXTENSION_METRES = .16;

/** Symmetric push from a preloaded crouch. No destination or flight inputs.
 * Project the signed joint torques onto the extension coordinate by virtual
 * work. The series tension already includes elastic recoil. */
export function hindPush(drive: number) {
  const states: MuscleState[] = [], forces: number[] = [];
  let impulse = 0;
  for (let i = -6; i <= STEPS; i++) {
    const t = Math.max(0, i / STEPS), ankle = Math.max(0, (t - .26) / .74);
    const q = [-.54 + STROKE[0]*t*t, -.63 + STROKE[1]*t*t,
      -.69 + STROKE[2]*ankle*ankle, .18 + STROKE[3]*ankle];
    let work = 0;
    for (let k = 0; k < HIND_MUSCLES.length; k++) {
      const m = HIND_MUSCLES[k], j = m.joint;
      const arm = m.arm * STROKE[j] + m.secondArm * (STROKE[j-1] ?? 0);
      const excitation = arm > 0 ? drive * Math.min(1, .14 + 3*t) : .035;
      const state = stepMuscle(m, states[k], pathLength(m, q[j], q[j-1]), excitation, 1/HZ);
      states[k] = state;
      work += state.force * arm;
    }
    if (i <= 0) continue;
    const force = Math.max(0, 2 * BUNDLES * work / EXTENSION_METRES);
    forces.push(force);
    impulse += force / HZ;
  }
  return { forces, impulse };
}

// The drive samples depend only on the rig. Regenerate after muscle changes
// with node scripts/check-cat-takeoff.mjs --write. Solve each flight live.
const LEVELS = pulses.length - 1;
export type CatLaunch = {
  drive: number;
  impulse: number;
  normal: number[];
  pushSeconds: number;
  flightSeconds: number;
  velocity: Vec3; // m/s
  scenePerMetre: number;
  mass: number;
};
export type CatJumpPlan = {
  launch: CatLaunch;
  duration: number;
  arcHeight: number;
  flightSeconds: number;
  ballistic: true;
};

type Options = { strength?: number; mass?: number; maxFlight?: number; tight?: boolean; running?: boolean };

/** Aim a finite push. Find the least demanding feasible airtime, recruit a
 * small reserve for clearance, then solve the descending intersection using
 * the impulse delivered by the interpolated force samples. */
export function planCatJump(from: Vec3, to: Vec3, minimum: number, scale: number,
  { strength = 1, mass = CAT_MASS_KG, maxFlight = 1.05, tight = false, running = false }: Options = {}): CatJumpPlan | undefined {
  const unit = scale / METRES_PER_RIG_UNIT;
  const dx = (to[0]-from[0])/unit, dy = (to[1]-from[1])/unit, dz = (to[2]-from[2])/unit;
  const span = Math.hypot(dx,dz);
  let time = Math.max(jump.minDuration * AIR, span / (jump.horizontalSpeed * METRES_PER_RIG_UNIT),
    Math.sqrt(8 * minimum / (unit * G)), Math.sqrt(2 * Math.abs(dy) / G));
  if (!(time <= maxFlight && unit > 0 && strength > 0 && mass > 0)
    || !Number.isFinite(time + mass + strength + maxFlight + unit)) return;
  // Required ground impulse includes weight during the final 125 ms of push.
  const vertical = (t: number) => dy/t + G*(t/2 + PUSH);
  // An aligned run-up already supplies the horizontal momentum. Solve
  // only the remaining impulse, then require a matching ground speed.
  const pushSpan = running ? 0 : span;
  const required = (t: number) => mass * Math.hypot(pushSpan/t, vertical(t));
  const rising = (t: number) => vertical(t) * (G*t*t/2 - dy) * t >= pushSpan*pushSpan;
  if (!rising(time)) {
    let high = maxFlight;
    for (let i=0; i<18; i++) {
      const mid = (time+high)/2;
      if (rising(mid)) high = mid;
      else time = mid;
    }
    time = high;
  }
  const need = required(time), capacity = pulses[LEVELS].impulse * strength;
  if (need > capacity) return;
  const aim = tight ? need : Math.min(required(maxFlight), need + .014*(capacity-need));
  let index = 1;
  while (index < LEVELS && pulses[index].impulse * strength < aim) index++;
  const low = pulses[index-1], high = pulses[index];
  const mix = (aim/strength-low.impulse)/(high.impulse-low.impulse);
  if (!(mix >= 0 && mix <= 1+1e-8)) return;
  const forces = low.forces.map((f,i) => strength*(f + mix*(high.forces[i]-f)));
  const impulse = forces.reduce((sum,f) => sum + f/HZ, 0);
  let upper = maxFlight;
  if (aim > need) {
    for (let i=0; i<32; i++) {
      const mid = (time+upper)/2;
      if (required(mid) > impulse) upper = mid;
      else time = mid;
    }
  }
  const verticalPush = vertical(time), speed = Math.hypot(pushSpan/time, verticalPush);
  const gain = impulse / (mass*speed);
  const horizontal = (running ? 1 : gain)/time;
  const velocity: Vec3 = [horizontal*dx, gain*verticalPush - G*PUSH, horizontal*dz];
  const launch = { velocity, normal: forces.map(f=>f*verticalPush/speed), mass, impulse,
    drive: (index-1+mix)/LEVELS, pushSeconds: PUSH, flightSeconds: time, scenePerMetre: unit };
  return { launch, flightSeconds: time, arcHeight: G*unit*time*time/8, ballistic: true,
    duration: Math.min(jump.maxDuration, time/AIR) };
}

export function catFlightPoint(from: Vec3, launch: CatLaunch, fraction: number): Vec3 {
  'worklet';
  const t = Math.min(1, Math.max(0, fraction)) * launch.flightSeconds;
  const v = launch.velocity, length = t * launch.scenePerMetre;
  return [from[0]+v[0]*length, from[1]+(v[1]-.5*G*t)*length, from[2]+v[2]*length];
}
