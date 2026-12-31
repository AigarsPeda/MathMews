import specs from '@/constants/cat-gaits.json';
import type { Vec3 } from '@/utils/native-room-world';

export type CatGait = keyof typeof specs;
export const CAT_GAITS = specs;

/** Cats change from trot to gallop near 2.5 m/s and were filmed galloping at
 * 3.5 m/s (Wisleder 1990) and 4.0 m/s (Smith 1993). Use a measured speed as
 * the ceiling on clear floor. It is not a claim about a cat's maximum. */
export const CAT_GALLOP_SPEED = 3.5;

// The authored run has every paw off the floor in this part of the cycle.
const FLIGHT = specs.run.offsets[1] + specs.run.stance;
const LANDING = specs.run.offsets[2];

/** The run clip is calibrated at 1.98 m/s. Above that speed lengthen
 * the stride during the transition into the extended sprint.
 * The split is rig tuning, not measured feline joint excursions. */
export function catGallopReach(speed: number) {
  'worklet';
  return Math.max(0, Math.min(1.32, (speed - 6.92) * .247));
}

export function catGallopStroke(reach: number) {
  'worklet';
  // Carry the extra travel through the push and catch. The clip has
  // 38% flight even before acceleration. At speed spend a little more
  // of the same stride on support and gather the legs more quickly.
  return specs.run.stride + reach * (.70 + .38 * reach);
}

/** Travel within one cycle. The same slope applies to all four stances.
 * Redistribute travel smoothly inside the unsupported interval. */
function gallopTravel(u: number, reach: number) {
  'worklet';
  const t = Math.max(0, Math.min(1, (u - FLIGHT) / (LANDING - FLIGHT)));
  const stroke = catGallopStroke(reach);
  return stroke * u + (specs.run.stride + reach - stroke) * t * t * (3 - 2 * t);
}

/** On clear floor, time the reaching stride by distance. The hind pair
 * pushes through collection and releases before the first wrist lands.
 * Timing is fitted to the rig using Muybridge's running cat as reference. */
export function catSprintPhase(phase: number, reach: number) {
  'worklet';
  return gallopTravel(phase - Math.floor(phase), reach) / (specs.run.stride + reach);
}

// Rotatory gallop, left hind, right hind, right fore, left fore.
export const CAT_SPRINT = { offsets: [.32, .195, .53, .605], stance: .30 };

export function catSprintPaw(phase: number, paw: number, reach: number) {
  'worklet';
  const rear = paw >= 2;
  const offset = CAT_SPRINT.offsets[paw];
  const step = (phase - offset + 1) % 1;
  const stance = CAT_SPRINT.stance;
  const t = Math.max(0, (step - stance) / (1 - stance));
  // Match ground speed at both ends of the swing. The toes trail
  // immediately after push-off and reach ahead before the catch.
  // Blend cubic (60%) and quintic (40%) easing to start recovery
  // earlier without changing landing speed or ground contact.
  // Let the hinds trail the hips in suspension. This offset and
  // its derivative vanish at both ends of the swing.
  const trail = rear ? 1.16*t*t*(1-t)*(1-t) : 0;
  const advance = t*t*(1.8 + t*(2.8 + t*(-6 + 2.4*t))) - trail;
  // Reach past the muzzle before the wrist folds under the shoulder.
  // Peak two thirds of the way through recovery. Position and velocity
  // both return to the ground stroke before the pad takes weight.
  const sweep = rear ? 0 : t*t*(1-t);
  const forward = (rear ? -.42 : .42) + (specs.run.stride + reach) * (stance/2 - step + advance)
    + 9.9 * reach * sweep*sweep;
  const height = 4*t*(1-t) * (rear ? .24 : .22);
  return { forward, height };
}

/** Advance by distance in rig units. Solve only the curved, aerial part. */
export function catGallopPhase(phase: number, distance: number, reach: number) {
  'worklet';
  if (!reach) return phase + distance / specs.run.stride;
  const start = Math.floor(phase);
  const total = gallopTravel(phase - start, reach) + distance;
  const stride = specs.run.stride + reach;
  const cycles = Math.floor(total / stride);
  const target = total - cycles * stride;
  const stroke = catGallopStroke(reach);
  if (target <= FLIGHT * stroke) return start + cycles + target / stroke;
  if (target >= stride - (1 - LANDING) * stroke) return start + cycles + 1 - (stride - target) / stroke;
  let low = FLIGHT, high = LANDING;
  for (let i = 0; i < 25; i++) {
    const middle = (low + high) / 2;
    if (gallopTravel(middle, reach) < target) low = middle;
    else high = middle;
  }
  return start + cycles + (low + high) / 2;
}

export function catGallopAirborne(phase: number) {
  'worklet';
  const u = phase - Math.floor(phase);
  return u > FLIGHT && u < LANDING;
}

// Extend the touchdown and follow-through symmetrically. The procedural
// offset cancels the extra root travel exactly while the paw bears weight.
export function catGallopPaw(phase: number, paw: number, reach: number) {
  'worklet';
  const { offsets, stance, stride } = specs.run;
  const step = ((phase - offsets[paw]) % 1 + 1) % 1;
  const t = Math.max(0, (step - stance) / (1 - stance));
  // Centre the longer hind stroke under the pelvis. Reaching too far
  // forward makes the hock miss the ground and triggers a second lift.
  const hind = paw >= 2 ? .09 * reach : 0;
  return (catGallopStroke(reach) - stride) * (stance / 2 - step + t * t * (3 - 2 * t)) - hind;
}

// The run clip already lifts the trunk about 4 mm. Add the remaining
// ballistic rise in metres during the one unsupported interval only.
export function catGallopLift(phase: number, reach: number, speed: number) {
  'worklet';
  const u = phase - Math.floor(phase);
  if (u <= FLIGHT || u >= LANDING || speed <= 0) return 0;
  const start = gallopTravel(FLIGHT, reach);
  const span = gallopTravel(LANDING, reach) - start;
  const t = (gallopTravel(u, reach) - start) / span;
  const duration = Math.min(.13, span / speed);
  return Math.max(0, 9.81 * duration * duration / 8 - .004) * 4 * t * (1 - t);
}

/** A lively destination justifies speed only when the journey has room for it. */
export function catJourneyGait(kind: string, distance: number, scale: number): CatGait {
  const lengths = distance / Math.max(.001, scale);
  if (lengths < 2 || /Sleep|Snuggle|Nap|returnHome/.test(kind)) return 'walk';
  if (lengths >= 3.25 && ['mouseChase', 'featherChase', 'ballToss', 'yarnRoll', 'toyPlay'].includes(kind)) return 'run';
  // A long open stretch can carry a burst even on an ordinary errand.
  // Local pacing still brakes for furniture, corners and the destination.
  if (lengths >= 6.5 || lengths >= 5 && ['bowlEat', 'roomTravel', 'doorTravel'].includes(kind)) return 'run';
  return 'trot';
}

/** Hysteresis keeps acceleration and braking from flickering between clips. */
export function catSpeedGait(speed: number, previous: CatGait, maximum: CatGait): CatGait {
  'worklet';
  if (maximum === 'walk') return 'walk';
  if (maximum === 'run' && speed > (previous === 'run' ? 3.25 : 3.85)) return 'run';
  return speed > (previous === 'walk' ? 2.25 : 1.95) ? 'trot' : 'walk';
}

/** Match the incoming stride to the pads already on the floor. Walk, trot and
 * run give each leg a different phase, even at the same point in a cycle. */
export function matchCatGaitPhase(gait: CatGait, previousPhase: number, paws: { forward: number; grounded: boolean }[]) {
  'worklet';
  const spec = CAT_GAITS[gait];
  const spread = spec.spread;
  let best = previousPhase, lowest = Infinity;
  for (let frame = 0; frame < 24; frame++) {
    const phase = previousPhase + frame / 24;
    let error = 0;
    for (let i = 0; i < paws.length; i++) {
      const step = ((phase - spec.offsets[i]) % 1 + 1) % 1;
      const swing = Math.max(0, (step - spec.stance) / (1 - spec.stance));
      const advance = swing ** 3 * (10 - 15 * swing + 6 * swing * swing);
      // Mirror the airborne mitten separation in cat_gaits.paw_swing.
      const forward = spec.stride * (spec.stance / 2 - step + advance)
        + (i < 2 ? 1 : -1) * (spread + .045 * 64 * swing ** 3 * (1 - swing) ** 3);
      const lift = 16 * swing * swing * (1 - swing) ** 2;
      error += (forward - paws[i].forward) ** 2 * (paws[i].grounded ? 3 : 1)
        + (paws[i].grounded ? .055 * lift : 0);
    }
    if (error < lowest) { lowest = error; best = phase; }
  }
  return best;
}

/** Keep a low authored paw planted through blends; release once its swing lifts.
 * Coordinates are above the room support, so rugs and platforms can lift the
 * complete pose afterward without accumulating height in the saved contact. */
export function catGaitContact(animated: Vec3, anchor: Vec3 | undefined, ground: number, scale: number): Vec3 | undefined {
  'worklet';
  // Release at the beginning of the authored lift. A 0.008-unit dead band
  // held the paw into its acceleration and then released it with a jerk.
  if (animated[1] > ground + .0015 * scale) return undefined;
  if (anchor) return anchor;
  return animated[1] <= ground + .001 * scale ? [animated[0], ground, animated[2]] : undefined;
}

/** A short adjustment step reconciles different footfall patterns while speeding
 * up. Lift before advancing the paw instead of dragging an overextended foot. */
export function catGaitSwing(from: Vec3, to: Vec3, elapsed: number, scale: number, release?: { offset: Vec3; duration: number }, clearance?: number, carried = false): Vec3 {
  'worklet';
  const t = Math.max(0,Math.min(1,elapsed/(release?.duration??.14))), blend=t*t*(3-2*t);
  // A naturally lifting paw already has an authored arc and ankle roll. Carry
  // its contact discrepancy into that swing without adding a second hop.
  if(release)return to.map((value,index)=>value+release.offset[index]*(1-blend)) as Vec3;
  const lift=Math.min(.065,.03+.16*Math.hypot(to[0]-from[0],to[2]-from[2])/scale);
  const hop=Math.sin(Math.PI*t)**2;
  return [from[0]+(to[0]-from[0])*blend,
    from[1]+(to[1]-from[1])*blend+lift*scale*(clearance === undefined ? hop : carried ? Math.max(hop,blend*clearance) : blend*clearance),
    from[2]+(to[2]-from[2])*blend];
}

/** Spread the walk's concentrated quintic swing slightly across its airborne
 * interval. End position and stance velocity are unchanged, including the
 * second swing after a launch. The correction is zero throughout support. */
export function catWalkSwingOffset(phase: number, paw: number) {
  'worklet';
  const gait=((phase-CAT_GAITS.walk.offsets[paw])%1+1)%1;
  const { stance, stride } = CAT_GAITS.walk;
  if (gait <= stance) return 0;
  const t=(gait-stance)/(1-stance),quintic=t*t*t*(10-15*t+6*t*t),cubic=t*t*(3-2*t);
  return stride*.4*(cubic-quintic);
}
