import type { CatLaunch } from '@/utils/cat-takeoff';
import jump from '@/constants/cat-jump.json';
import { createMuscleSolver, type Muscle, type MuscleState } from '@/utils/cat-musculotendon';

export const CAT_MASS_KG = 4;
export const METRES_PER_RIG_UNIT = .28548;
const G = 9.81;
export type Flight = { phase: number; duration: number; arc: number; rise: number;
  launch?: CatLaunch; sinceTakeoff?: number; takeoffTime?: number; pushWindow?: number; landingWalk?: boolean; landingTurn?: number; staggeredCatch?: boolean; crawlPush?: boolean };
export type ChainState = {
  pose: number[];
  reaction: number[];
  weight: number;
  units: MuscleState[];
  torque: number[];
  displacement: number[];
  rate: number[];
};

function clamp(value: number, limit: number) {
  'worklet';
  return Math.max(-limit, Math.min(limit, value));
}

/** Replay the planned vertical reaction and absorb the resulting impact.
 * Legacy clip previews without a motor plan use a symmetric pulse. */
export function supportForces(contacts: number[], flight?: Flight, mass?: number) {
  'worklet';
  mass = flight?.launch?.mass ?? mass ?? CAT_MASS_KG;
  let normal = mass * G;
  let front = .56;
  if (flight) {
    const { phase, duration, arc, rise } = flight;
    const airborne = Math.max(.08, duration * (jump.touchdown - jump.takeoff));
    if (phase > jump.takeoff && phase < jump.touchdown) return [0,0,0,0];
    const push = phase <= jump.takeoff;
    const span = push ? jump.takeoff : 1 - jump.touchdown;
    const u = Math.max(0, Math.min(1, (push ? phase : phase - jump.touchdown) / span));
    const launch = flight.launch;
    if (launch) {
      const start = flight.takeoffTime ?? duration*jump.takeoff;
      const elapsed = flight.sinceTakeoff ?? phase*duration-start;
      if (push) {
        // An approach may already have played the first part of the crouch.
        // Fit the vertical pulse into the remaining contact, preserving net impulse.
        const window = Math.min(launch.pushSeconds, flight.pushWindow ?? launch.pushSeconds);
        const t = 1 + elapsed/window;
        if (t >= 0) {
          normal = launch.normal[Math.min(launch.normal.length-1, Math.floor(t*launch.normal.length))];
          if (window < launch.pushSeconds) {
            const vy = launch.velocity[1];
            normal *= (vy/window + G) / (vy/launch.pushSeconds + G);
          }
        }
      } else {
        const end = flight.landingWalk ? duration*jump.walkReady : duration;
        const recovery = Math.max(.05, end-start-launch.flightSeconds);
        const t = Math.max(0, Math.min(1, (elapsed-launch.flightSeconds)/recovery));
        const speed = Math.max(0, G*launch.flightSeconds-launch.velocity[1]);
        normal += mass * Math.PI * speed * Math.sin(Math.PI*t)/(2*recovery);
      }
    } else {
      const speed = Math.max(0, 4 * arc + (push ? rise : -rise)) / airborne;
      normal += mass * Math.PI * speed * Math.sin(Math.PI * u) / (2 * Math.max(.05, duration * span));
    }
    // Transfer to the hinds before launch. The forelimbs catch the fall.
    // On wide landings the wrists exchange places after the hind pads
    // arrive. Transfer weight during that first step so the planted
    // forepaw does not keep absorbing the whole impact.
    const transfer=Math.abs(flight.landingTurn??0)>.85 ? .055 : 1-jump.hindTouchdown;
    front = push ? .56 * Math.max(0, 1 - u * jump.takeoff / jump.foreLift)
      : 1 - .44 * Math.min(1, Math.max(0, (phase - jump.hindTouchdown) / transfer));
  }
  // Keep the bracing wrist loaded while one hind is still swinging.
  // A staggered catch loads only the lead wrist until its partner lands.
  if(flight?.crawlPush) {
    const hind=(contacts[2]+contacts[3])/2;
    front=Math.max(front,.94*(1-hind));
  } else if(flight && !((flight.landingTurn || flight.staggeredCatch) && flight.phase>=jump.touchdown)) {
    contacts=[1,1,1,1];
  }
  // The newly planted wrist ramps up over 32 ms. Preserve total
  // vertical impulse while the lead wrist carries a little more load.
  let partner=1;
  if(flight?.staggeredCatch && flight.launch && flight.phase>=jump.touchdown) {
    const elapsed=(flight.sinceTakeoff??0)-flight.launch.flightSeconds;
    const t=Math.max(0,Math.min(1,(elapsed-.035)/.032));
    partner=t*t*(3-2*t)*(.82+.18*Math.max(0,Math.min(1,(elapsed-.105)/.07)));
  }
  const weights = contacts.map((contact, i) => (i < 2 ? front : 1 - front) * contact * (i===1 ? partner : 1));
  const sum = weights[0]+weights[1]+weights[2]+weights[3];
  return weights.map(w => sum > 1e-6 ? normal * w / sum : 0);
}

// Small, damped deviations around the authored pose. The first three
// coordinates share the one degree of freedom left by the fixed paw.
function compliantStep(displacement: number[], rate: number[], i: number, torque: number,
  inertia: number, stiffness: number, limit: number, dt: number) {
  'worklet';
  const damping = 1.65 * Math.sqrt(inertia * stiffness);
  const v = (inertia * rate[i] + dt * (torque - stiffness * displacement[i])) /
    (inertia + dt * (damping + dt * stiffness));
  const next = clamp(displacement[i] + dt * v, limit);
  rate[i] = Math.abs(next) >= limit ? 0 : v;
  displacement[i] = next;
}

/** Advance one limb or half of the back. The measured pose includes all
 * contact corrections. Interpolate the inputs at most 1/120 s apart. */
export function stepChain(specs: Muscle[], previous: ChainState | undefined, pose: number[],
  reaction: number[], weight: number, projection: number[], seconds: number,
  exertion = 1, reflex = 0, motor?: number[]): ChainState {
  'worklet';
  if (previous && seconds <= 0) return previous;
  const duration = Math.min(1/15, Math.max(0, seconds));
  const count = Math.max(1, Math.ceil(duration * 120));
  const dt = duration / count;
  const axial = pose.length === 1;
  const old = previous?.pose ?? pose;
  const rate = previous ? previous.rate.map(v=>v) : [0,0];
  const displacement = previous ? previous.displacement.map(v=>v) : [0,0];
  const units: MuscleState[] = [];
  const { pathLength, stepMuscle } = createMuscleSolver();
  // Each property on a shared spec can cross the JSI boundary. Read
  // once per frame, then keep the inner loop in the drawing runtime.
  const muscles = specs.map(m => ({ name: m.name, joint: m.joint, maxForce: m.maxForce, optimal: m.optimal,
    slack: m.slack, pennation: m.pennation, maxSpeed: m.maxSpeed, arm: m.arm, secondArm: m.secondArm }));
  const torque = pose.map(()=>0);
  const motion = pose.map((q,j)=>clamp((q-old[j]) / Math.max(duration,.001), 12));
  const angles = pose.map(()=>0), loads = pose.map(()=>0);
  for (let step=1;step<=count;step++) {
    const t = step/count;
    for (let j=0;j<pose.length;j++) {
      const ext = previous ? previous.reaction[j] : reaction[j];
      loads[j] = ext + (reaction[j]-ext)*t;
      torque[j] = loads[j];
      const delta = j===3 ? displacement[1] : projection[j]*displacement[0];
      angles[j] = old[j] + (pose[j]-old[j])*t + delta;
    }
    for (let i=0;i<muscles.length;i++) {
      const m = muscles[i], j=m.joint;
      const path = pathLength(m, angles[j], m.secondArm ? angles[j-1] : 0);
      // Feed-forward support plus reciprocal recruitment in swing. The
      // smaller ankle extensors share a common motor drive with gastrocnemius.
      const capacity = m.maxForce * Math.abs(m.arm);
      const share = m.name==='soleus' || m.name==='plantaris' ? .19 : m.name==='gastrocnemius' ? .62 : 1;
      const load = Math.max(0, -Math.sign(m.arm)*loads[j]*share/capacity);
      const shortening = (motion[j]*m.arm + (m.secondArm ? motion[j-1]*m.secondArm : 0))/m.optimal;
      const drive = .025 + .04 * Math.min(1, weight/12) + .93*load + .13*Math.max(0,shortening)
        + (motor ? motor[i] : Math.max(0, Math.sign(m.arm)*reflex));
      const state = stepMuscle(m, step===1 ? previous?.units[i] : units[i], path, drive, dt, exertion);
      units[i] = state;
      torque[j] += state.force * m.arm;
      if (m.secondArm) torque[j-1] += state.force * m.secondArm;
    }
    if (axial) {
      compliantStep(displacement,rate,0,torque[0],.004,14,.075,dt);
    } else {
      const moment = torque[0]*projection[0]+torque[1]*projection[1]+torque[2]*projection[2];
      compliantStep(displacement,rate,0,moment,.0016,7,.085,dt);
      compliantStep(displacement,rate,1,torque[3],.00012,.7,.13,dt);
    }
  }
  return { pose, reaction, weight, units, torque, displacement, rate };
}
