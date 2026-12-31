import { CAT_MASS_KG, METRES_PER_RIG_UNIT } from '@/utils/cat-muscle-dynamics';
import { FORE_MUSCLES, HIND_MUSCLES, pathLength, stepMuscle, type MuscleState } from '@/utils/cat-musculotendon';
import { CAT_GAITS, CAT_GALLOP_SPEED, catGallopReach, catGallopStroke, type CatGait } from '@/utils/native-cat-gaits';

const G = 9.81;
export const PAW_GRIP = .65;
const ACTIVE = .65;
// Radian excursions along the loaded portion of one paw's stroke.
const HIND = [.56,.36,.33,-.18], FORE = [.45,.42,.25,-.16];

/** One stance, SI units. The foreleg absorbs work early, then the hind
 * extensors shorten through late stance. Project both signed moment arms
 * onto the stance displacement. The tendon is already in series. */
export function catStancePulse(gait: CatGait, speed: number, rear: boolean, drive: number) {
  if (!(speed > 0) || !Number.isFinite(speed)) throw new RangeError('A moving stance requires positive speed');
  const muscles = rear ? HIND_MUSCLES : FORE_MUSCLES, stroke = rear ? HIND : FORE;
  const spec = CAT_GAITS[gait];
  const strokeLength = gait === 'run' ? catGallopStroke(catGallopReach(speed / METRES_PER_RIG_UNIT)) : spec.stride;
  const distance = strokeLength * METRES_PER_RIG_UNIT * spec.stance;
  const duration = distance / speed;
  const samples = Math.ceil(120 * duration), dt = duration / samples;
  const states: MuscleState[] = [];
  let peak = 0, impulse = 0;
  for (let i=0; i<samples; i++) {
    const t = (i+.5)/samples;
    const u = rear ? Math.max(0, (t-1+ACTIVE)/ACTIVE) : Math.min(1, t/ACTIVE);
    const activation = Math.sin(Math.PI*u);
    const q = stroke.map(angle=>angle*(rear ? 1 : -1)*(u-.5));
    let work = 0;
    for (let k=0; k<muscles.length; k++) {
      const m = muscles[k], j = m.joint;
      const arm = m.arm*stroke[j] + m.secondArm*(stroke[j-1] ?? 0);
      const excitation = arm > 0 ? drive*activation : .025;
      const state = stepMuscle(m,states[k],pathLength(m,q[j],q[j-1]),excitation,dt);
      states[k] = state;
      work += state.force*arm;
    }
    const force = Math.max(0,work) * activation**.25 / (distance*ACTIVE);
    peak = Math.max(peak,force);
    impulse += force*dt;
  }
  return { peak, impulse, duration };
}

// `gallop` is the open-floor sprint of the apartment run trail.
export type CatSprint = boolean | 'gallop';
export type CatGroundConditions = { mass?: number; strength?: number; grip?: number };

// Reference cycles stay on JS. Never solve a muscle equilibrium in the
// navigation sampler or for every candidate edge of a room search.
function measure(gait: CatGait, sprint: CatSprint) {
  const speed = sprint === 'gallop' ? CAT_GALLOP_SPEED : sprint ? 2.25 : CAT_GAITS[gait].speed*METRES_PER_RIG_UNIT;
  const drive = sprint ? 1 : gait === 'run' ? .85 : gait === 'trot' ? .68 : .45;
  const rear = catStancePulse(gait,speed,true,drive);
  const push = catStancePulse(gait,speed,true,1);
  const catchPaw = catStancePulse(gait,speed,false,1);
  return { speed, rear, push, catchPaw };
}
const GALLOP_LOSS = .012;
const cycles = new Map<string,ReturnType<typeof measure>>();

/** Propulsive impulse must replace momentum lost over a stride. The loss
 * fractions are rig estimates calibrated at the reference cadence. The
 * preferred cadence is a ceiling. Short paths need not reach that speed. */
export function catGroundMotor(gait: CatGait, sprint: CatSprint = false, conditions?: CatGroundConditions) {
  const mass = conditions?.mass ?? CAT_MASS_KG, strength = conditions?.strength ?? 1;
  const grip = conditions?.grip ?? PAW_GRIP;
  if (!(mass>0 && strength>0 && grip>0 && Number.isFinite(mass+strength+grip)))
    throw new RangeError('A grounded stride requires positive mass, strength and grip');
  const burst = sprint && gait==='run';
  const gallop = burst && sprint === 'gallop';
  const key = gallop ? 'gallop' : burst ? 'burst' : gait;
  let cycle = cycles.get(key);
  if (!cycle) {
    cycle = measure(gait,gallop ? 'gallop' : burst);
    cycles.set(key,cycle);
  }
  const { speed, rear, push, catchPaw } = cycle;
  const loss = burst ? .028 : gait === 'run' ? .117 : gait === 'trot' ? .297 : .68;
  const traction = grip*G;
  const impulse = Math.min(2*strength*rear.impulse, mass*traction*rear.duration*ACTIVE);
  const cruise = Math.min(speed,impulse/(mass*loss));
  if (gallop) {
    // Joint speed limits the reference pulse at 3.5 m/s. In a gallop both
    // limb pairs and the extending back share the stroke. The loss and the
    // 25.6 N push and 19.2 N stop are tuning, kept inside the paws' grip.
    const drive = Math.min(2*strength*(rear.impulse+catchPaw.impulse), mass*traction*rear.duration*ACTIVE);
    return { cruise: Math.min(speed,drive/(mass*GALLOP_LOSS)), propel: Math.min(traction,25.6*strength/mass),
      brake: Math.min(.75*traction,19.2*strength/mass), traction, impulse: drive };
  }
  // During a burst both limb pairs help drive the trunk. At the stop the
  // forelegs absorb the first load while the hind legs brace.
  const propel = Math.min(traction, 2*strength*(push.peak+(burst ? catchPaw.peak : 0))/mass);
  const brake = Math.min(traction, strength*(2*catchPaw.peak+push.peak)/mass);
  return { cruise, propel, brake, traction, impulse };
}

export type GroundMotion = { speed: number; acceleration: number; turnRate: number };

/** Split the contact force over planted paws. At steady speed the rear
 * pair pushes against forelimb braking. Limit their opposing force to the
 * grip remaining after the requested acceleration and centripetal load. */
export function catGroundReactions(contacts: number[], motion: GroundMotion) {
  'worklet';
  const weight = CAT_MASS_KG * G;
  const lateral = motion.speed * motion.turnRate;
  const magnitude = Math.hypot(motion.acceleration,lateral);
  const fraction = Math.min(1, PAW_GRIP*G / Math.max(1e-8,magnitude));
  const forward = fraction*motion.acceleration/G, side = fraction*lateral/G;
  // The compressed trunk shifts weight backward on launch and outward
  // on a bend. Smooth contact weights come from measured pad clearance.
  const frontShare = .56 - .4*forward;
  const leftShare = .5 + .4*side;
  const loads = contacts.map((c,i)=>c*(i<2 ? frontShare : 1-frontShare)*(i%2===0 ? leftShare : 1-leftShare));
  const fore = loads[0]+loads[1], hind = loads[2]+loads[3], total = fore+hind;
  const spare = Math.max(0,Math.sqrt(Math.max(0,PAW_GRIP*PAW_GRIP-side*side))-Math.abs(forward));
  const counter = Math.min(spare,.26*Math.min(1,motion.speed/.51));
  return loads.map((load,i)=>{
    const normal = total > 1e-6 ? weight*load/total : 0;
    const bias = i<2 ? -Math.min(1,hind/Math.max(fore,1e-9)) : Math.min(1,fore/Math.max(hind,1e-9));
    return { normal, forward: normal*(forward+counter*bias), side: normal*side };
  });
}
