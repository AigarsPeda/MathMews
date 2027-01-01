import { landingPulse, landingTravel, turnTravel } from '@/utils/native-cat-turn';
import { catGroundMotor, type CatGroundConditions, type CatSprint } from '@/utils/cat-ground-motor';
import { METRES_PER_RIG_UNIT } from '@/utils/cat-muscle-dynamics';
import { catFlightPoint, type CatLaunch } from '@/utils/cat-takeoff';
import { CAT_GAITS, CAT_GALLOP_SPEED, type CatGait } from '@/utils/native-cat-gaits';
import jumpProfile from '@/constants/cat-jump.json';
import type { Vec3 } from '@/utils/native-room-world';

/** Transient presentation state passed through a doorway, never persisted. */
export type CatTravelMotion = { speed: number; phase: number; gait: CatGait; tailYaw: number[]; tailPitch: number[];
  apartmentEntry?: Vec3;
  heading?: number;
  spinePose?: ReturnType<typeof import('./native-cat-spine').catSpinePose> };

/** All four paws have landed; the remaining recovery can join a first stride. */
export const CAT_LANDING_WALK_PHASE = jumpProfile.walkReady;
export const CAT_JUMP_TAKEOFF = jumpProfile.takeoff;
export const CAT_JUMP_PREPARE = .08;
export const CAT_JUMP_TOUCHDOWN = jumpProfile.touchdown;
export const CAT_JUMP_HIND_TOUCHDOWN = jumpProfile.hindTouchdown;

/** Rig scale of the cat the furniture heights were tuned for, in metres. */
const JUMP_REFERENCE_SCALE = .3304;
/** Greatest height difference for one leap, in metres. Furniture keeps its
 * real height, so a smaller cat must still reach the same seats and desks. */
export function catJumpReach(units: number, scale: number) {
  return units * Math.max(scale, JUMP_REFERENCE_SCALE);
}

/** For a climb, reserve a short descent onto the support. Solving the
 * parabola for its apex avoids an almost flat arrival on tall furniture. */
export function catClimbArc(rise: number, scale: number) {
  const clearance = .07 * scale;
  return (Math.sqrt(Math.max(0, rise) + clearance) + Math.sqrt(clearance)) ** 2 / 4;
}

/** Shift the tuck toward the apex of a direct jump. The flight clock,
 * takeoff, both touchdowns and the contact velocities stay unchanged. */
export function catJumpPosePhase(phase: number, rise: number, arc: number) {
  'worklet';
  if (phase <= CAT_JUMP_TAKEOFF || phase >= CAT_JUMP_TOUCHDOWN || arc <= 0) return phase;
  const span = CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF;
  const t = (phase - CAT_JUMP_TAKEOFF) / span;
  const apexOffset = Math.max(-.5, Math.min(.5, rise / (8 * arc)));
  // Follow part of the offset so the wrists still have time to unfold.
  return phase - span * .24 * apexOffset * 16 * t * t * (1 - t) ** 2;
}

// A near-right-angle transfer needs the shoulders to start turning sooner.
function catYawWindow(angle:number) {
  'worklet';
  return .8+.08*Math.max(0,Math.min(1,(Math.abs(angle)-1)/.4));
}

/** A planned, small landing adjustment starts after takeoff. The head leads
 * the body; ordinary jumps retain their fixed heading throughout. */
export function catJumpAim(from: Vec3, to: Vec3, progress: number, landingHeading?: number) {
  'worklet';
  const heading=Math.atan2(to[0]-from[0],to[2]-from[2]);
  const delta=landingHeading===undefined ? 0 : Math.atan2(Math.sin(landingHeading-heading),Math.cos(landingHeading-heading));
  // Spread the planned yaw across the flight so a short jump can still
  // align with a narrow seat without a last-second swivel.
  const t=Math.max(0,Math.min(1,progress)),span=catYawWindow(delta);
  const blend=Math.max(0,Math.min(1,1+(t-.94)/span));
  return { heading:heading+delta*blend*blend*(3-2*blend),headTurn:Math.max(-.12,Math.min(.12,delta*.25))*Math.sin(Math.PI*t) };
}

/** Relative effort controls the pose, independently of the safe root arc. */
export function catJumpEffort(from: Vec3, to: Vec3, scale: number, height = .35*scale) {
  'worklet';
  const distance=Math.hypot(to[0]-from[0],to[2]-from[2])/scale;
  const rise=(to[1]-from[1])/scale;
  return Math.min(1,.55+.30*Math.max(0,rise)+.08*Math.max(0,-rise)+.12*distance
    +.4*Math.max(0,height/scale-.35));
}

// 34.36 rig units/s² × 0.28548 m per unit = 9.81 m/s² at apartment
// scale. Enlarged preview rigs keep the same timing for equivalent jumps.
const flightFraction = CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF;

/** The contact clip and horizontal reach impose a minimum airtime. Match
 * the rise above the chord to that time, subject to overhead clearance. */
export function catFlightArc(from: Vec3, to: Vec3, minimum: number, scale: number) {
  const time = catJumpDuration(from, to, minimum, scale) * flightFraction;
  return Math.max(minimum, jumpProfile.gravity * scale * time * time / 8);
}

function catFlightTime(height: number, scale: number) {
  return Math.sqrt(8 * height / (jumpProfile.gravity * scale));
}

export function catJumpDuration(from: Vec3, to: Vec3, height: number, scale: number): number {
  const flight = Math.max(catFlightTime(height, scale),
    Math.hypot(to[0] - from[0], to[2] - from[2]) / (jumpProfile.horizontalSpeed * scale));
  return Math.max(jumpProfile.minDuration, Math.min(jumpProfile.maxDuration,
    flight / flightFraction));
}

export type CatMotionLeg = {
  kind: 'walk' | 'hop';
  through?: boolean;
  initialRate?: number;
  landingWalk?: boolean;
  // Time shared by the final running stride and the hindlimb push.
  runningPush?: number;
  // Same flight with horizontal impulse supplied from rest after a late rebase.
  standingLaunch?: CatLaunch;
  path: Vec3[];
  duration: number;
  arcHeight?: number;
  launch?: CatLaunch;
  ballistic?: boolean;
  flightSeconds?: number;
  // Connected landings can absorb and push on different time scales.
  gatherSeconds?: number;
  overBackrest?: boolean;
  supportId?: string;
  turnDuration?: number;
  // An open floor turn into a standing jump, with room for the rear paws.
  skidTurn?: boolean;
  trailLength?: number;
  // Sample nearest the authored start on a continuous replay approach.
  replayJoin?: number;
  // Apartment-space position of the stationary occupant at a narrow door.
  passBeside?: Vec3;
  exitHeading?: number;
  exitTurnTime?: number;
  // Seconds of impact recovery shared with the following supported stride.
  bridgeRecovery?: number;
  board?: [Vec3, Vec3];
  landingHeading?: number;
  // Signed yaw carried by the feet between forepaw contact and recovery.
  landingTurn?: number;
  // Nearby objects on the landing surface limit the tail's turning arc.
  tuckTail?: boolean;
  pairedCatch?: boolean;
  // End of one diagonal step across the support, after the flight.
  stepTo?: Vec3;
  bookcaseStep?: boolean;
  paces?: number[];
  // Progress intervals with space to swing the hips and regain grip.
  cutWindows?: [number, number][];
  // Cached only after the actor has finished rebasing the path.
  costs?: number[];
  gait?: CatGait;
  ramp?: number;
  animation?: 'hop' | 'jumpOn' | 'jumpOff' | 'sit' | 'crawl';
};

/** Shared by collision prediction and playback. Height is above the endpoint chord. */
export function catJumpPoint(from: Vec3, to: Vec3, progress: number, height: number, carryMomentum = false): Vec3 {
  'worklet';
  const t = Math.max(0, Math.min(1, progress));
  // Direct furnishing jumps carry momentum. Tight obstacle traversal keeps
  // its validated lift-first envelope, with more height before crossing a backrest.
  const travel = carryMomentum ? t : t * t * (3 - 2 * t);
  return [from[0] + (to[0] - from[0]) * travel,
    from[1] + (to[1] - from[1]) * travel + 4 * height * t * (1 - t),
    from[2] + (to[2] - from[2]) * travel];
}

/** Lift-first hops ease the chord but the vertical parabola still starts
 * and stops at speed. Round only the torso's two velocity corners with
 * constant acceleration, leaving the swept path and paw clocks intact. */
export function catLiftFirstCarry(phase: number, height: number, scale: number) {
  'worklet';
  const slope = 4 * height / (scale * flightFraction);
  if (slope <= 0) return 0;
  const offset = Math.min(Math.abs(phase-CAT_JUMP_TAKEOFF), Math.abs(phase-CAT_JUMP_TOUCHDOWN));
  // Peak displacement is slope * width / 4. Limit it to the leg's reach.
  const width = Math.min(.06, .18 * 4 / slope);
  const t = Math.max(0, 1-offset/width);
  return slope * width * t*t / 4;
}

/** Integrate smooth velocity ramps, preserving exact arrival and carried speed. */
export function catTravelProgress(elapsed: number, duration: number, acceleration = .18, initialRate = 0, finalRate = 0): number {
  'worklet';
  if (duration <= 0 || elapsed >= duration) return 1;
  // A through-stride has no braking phase. Allow the full force-limited
  // launch ramp so a short run cannot speed up by clipping it at 22%.
  // A landing carried at cruise needs only the braking half of a stride.
  const carried = initialRate > 0 && Math.abs(initialRate * (duration - acceleration / 2) - 1) < 1e-6;
  const t = Math.max(0, elapsed), ramp = Math.min(acceleration, duration * (finalRate>0 || carried ? .45 : .22));
  if (ramp <= 0) return t / duration;
  // Cubic velocity has zero acceleration at each ramp boundary. Its integral
  // still covers half the ramp, so doorway rates and route durations agree.
  const first=Math.max(0,Math.min(.9/Math.max(.001,ramp),initialRate));
  const last=Math.max(0,Math.min(.9/Math.max(.001,ramp),finalRate));
  const cruise=(1-(first+last)*ramp/2)/(duration-ramp);
  if(t<ramp) {
    const u=t/ramp;
    return first*t+(cruise-first)*ramp*(u*u*u-.5*u*u*u*u);
  }
  if(t>duration-ramp) {
    const remaining=duration-t;
    const u=remaining/ramp;
    return 1-last*remaining-(cruise-last)*ramp*(u*u*u-.5*u*u*u*u);
  }
  return first*ramp/2+cruise*(t-ramp/2);
}

/** Terminal progress rate that carries cruise speed across a doorway. */
export function catWalkExitRate(duration: number, acceleration = .18, initialRate = 0) {
  'worklet';
  const ramp=Math.min(acceleration,duration*.45);
  const first=Math.max(0,Math.min(.9/Math.max(.001,ramp),initialRate));
  return (1-first*ramp/2)/Math.max(.001,duration-ramp/2);
}

// Accumulate the pace-weighted distances once when accepting a route. The
// paws, heading and gaze sample different times on that same curve.
export function catPathCosts(path: readonly Vec3[], paces?: readonly number[]) {
  'worklet';
  const costs = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    costs.push(costs[i - 1] + length * ((paces?.[i - 1] ?? 1) + (paces?.[i] ?? 1)) / 2);
  }
  return costs;
}

export function catPathPoint(path: readonly Vec3[], progress: number, paces?: readonly number[],
  cachedCosts?: readonly number[]): Vec3 {
  'worklet';
  const costs = cachedCosts?.length === path.length ? cachedCosts : catPathCosts(path, paces);
  const last = path.length - 1;
  const distance = Math.max(0, Math.min(1, progress)) * costs[last];
  // First segment ending strictly beyond the sample. This also skips
  // duplicate points at a doorway or at a freshly rebased start.
  let lo = 1, hi = last + 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (costs[mid] <= distance) lo = mid + 1;
    else hi = mid;
  }
  if (lo > last) {
    const end = path[last];
    return [end[0], end[1], end[2]];
  }
  const a = path[lo - 1], b = path[lo];
  const first = paces?.[lo - 1] ?? 1, next = paces?.[lo] ?? 1;
  // Invert the integral of linearly interpolated time-per-meter weights.
  const weighted = (distance - costs[lo - 1]) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const t = 2 * weighted / (first + Math.sqrt(Math.max(0, first * first + 2 * (next - first) * weighted)));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Start a revised floor route at the rendered pose, trimming already-passed samples. */
export function catPathFromPosition(path: readonly Vec3[], position: Vec3, paces?: readonly number[]) {
  'worklet';
  // A replay can start a rounding error away from its own finish.
  // Never project an unstarted lap onto its last or crossing segment.
  const atStart = path.length > 1 && Math.hypot(path[0][0]-position[0], path[0][1]-position[1],
    path[0][2]-position[2]) < 1e-6;
  let segment = atStart ? 1 : 0, nearest = Infinity, segmentProgress = 0;
  for (let i = 1; !atStart && i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const dx = b[0] - a[0], dz = b[2] - a[2], squared = dx * dx + dz * dz;
    const t = squared ? Math.max(0, Math.min(1, ((position[0] - a[0]) * dx + (position[2] - a[2]) * dz) / squared)) : 0;
    const distance = Math.hypot(position[0] - a[0] - dx * t, position[2] - a[2] - dz * t);
    if (distance < nearest) { nearest = distance; segment = i; segmentProgress = t; }
  }
  const result: Vec3[] = [[position[0], position[1], position[2]]];
  const firstPace = paces?.[Math.max(0, segment - 1)] ?? 1, lastPace = paces?.[segment] ?? 1;
  const weights = [firstPace + (lastPace - firstPace) * segmentProgress];
  for (let i = Math.max(1, segment); i < path.length; i++) {
    result.push(path[i]); weights.push(paces?.[i] ?? 1);
  }
  let before = 0, after = 0;
  for (let i = 1; i < path.length; i++) before += Math.hypot(...path[i].map((v, k) => v - path[i - 1][k])) * ((paces?.[i - 1] ?? 1) + (paces?.[i] ?? 1)) / 2;
  for (let i = 1; i < result.length; i++) after += Math.hypot(...result[i].map((v, k) => v - result[i - 1][k])) * (weights[i - 1] + weights[i]) / 2;
  return { path: result, paces: weights, fraction: before > .001 ? after / before : 1 };
}

function bends(a: Vec3, b: Vec3, c: Vec3) {
  const x=b[0]-a[0], z=b[2]-a[2], u=c[0]-b[0], w=c[2]-b[2];
  return Math.abs(Math.atan2(x*w-z*u,x*u+z*w)) > .01;
}

/** Sample long straights too, so clearance and approach speed can vary locally. */
export function catPacedPath(path: Vec3[], scale: number, sprint = false): Vec3[] {
  if (!path.length) return path;
  const result = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], length = Math.hypot(...b.map((v,k)=>v-a[k]));
    const step = sprint ? Math.max(.035,.14*scale) : Math.max(.08,.5*scale), count = Math.max(1, Math.ceil(length/step));
    // Pace varies fastest beside a slow bend. Coarse samples there overstate
    // the braking time, by an amount that depends on how the ink was sampled.
    const fine = Math.max(1, Math.ceil(length/count/(.05*scale)));
    const early = sprint && i > 1 && bends(path[i-2],a,b), late = sprint && i < path.length-1 && bends(a,b,path[i+1]);
    for (let j = 1; j <= count; j++) {
      const parts = early && j === 1 || late && j === count ? fine : 1;
      for (let n = 1; n <= parts; n++) result.push(a.map((v,k)=>v+(b[k]-v)*(j-1+n/parts)/count) as Vec3);
    }
  }
  return result;
}

// Pace is linear between vertices; bound its steepest acceleration, which
// occurs at the faster endpoint: |a| = speed² * |dp/ds| / pace³.
function limitPace(speed: number, fast: number, slow: number, distance: number, acceleration: number) {
  'worklet';
  if (fast >= slow) return fast;
  if (distance < 1e-8) return slow;
  if (speed*speed*(slow-fast) <= acceleration*distance*fast*fast*fast) return fast;
  let low=fast, high=slow;
  for(let iteration=0;iteration<16;iteration++) {
    const pace=(low+high)/2;
    if(speed*speed*(slow-pace)>acceleration*distance*pace*pace*pace)low=pace;
    else high=pace;
  }
  return high;
}

/** Restore the planted first stride after trimming a running approach. Keep
 * all slower clearance limits and the planned speed at the launch point. */
export function catDelayedApproach(path: Vec3[], paces: number[], scale: number, speed: number,
  entryPace: number, ramp: number, running: boolean) {
  'worklet';
  const distances=catPathCosts(path), last=path.length-1, length=distances[last];
  if (running) {
    // The original cubic ramp already fits the motor. Reuse its peak
    // acceleration with the planner's forward traction reserve.
    const drive=.82*1.5*speed/(entryPace*ramp);
    const weights=[Math.max(paces[0],entryPace)];
    for (let i=1;i<=last;i++) {
      const limit=distances[i-1]<.90*CAT_GAITS.walk.stride*scale ? Math.max(entryPace,paces[i]) : paces[i];
      weights.push(limitPace(speed,limit,weights[i-1],distances[i]-distances[i-1],drive));
    }
    if (weights[last]===paces[last]) {
      return { through:true, gait:'run' as const, paces:weights, trailLength:length,
        ramp, duration:catPathCosts(path,weights)[last]/speed+ramp/2 };
    }
  }
  // The checked first step is also safe on the way to a stationary
  // gather. Respect tighter bends and leave the last short step at walk.
  let slowest=entryPace;
  for (let i=0;i<=last;i++) slowest=Math.max(slowest,paces[i]);
  const gait: CatGait=length>=1.8*scale ? 'trot' : 'walk';
  const cruise=Math.min(CAT_GAITS[gait].speed*scale,speed/slowest);
  const time=length/cruise;
  const stopRamp=CAT_GAITS[gait].ramp;
  return { through:false, gait, paces:undefined, trailLength:length, ramp:stopRamp,
    duration:Math.max(.18,time+stopRamp,Math.sqrt(stopRamp*time/(.22*.78))) };
}

/** Speed this far before a stop. Brake evenly, then let go over the last
 * `release` seconds. The timing ramp `u` is divided out, because playback
 * multiplies it back in. */
function stopSpeed(left: number, force: number, release: number, ramp: number) {
  const corner = force*release*release/6;
  if (left < 1e-6) return force*ramp*ramp/(6*release);
  const time = left < corner ? Math.cbrt(6*release*left/force)
    : release/2 + Math.sqrt(release*release/4 + 2*(left-corner)/force);
  const u = Math.min(1,time/ramp);
  return (left < corner ? force*time*time/(2*release) : force*(time-release/2)) / (u*u*(3-2*u));
}

/** A tighter curve needs more time. Cache these weights when the route changes. */
export function catWalkTiming(path: Vec3[], scale: number, gait: CatGait = 'walk', clearance?: (point: Vec3) => boolean, through = false,
  sprint: CatSprint = false, conditions?: CatGroundConditions, launchFraction: number | 'standing' = 1, incomingSpeed = 0,
  bounds?: { start?: 'landing' | 'pivot'; end?: 'pivot' | 'jump'; drift?: boolean; nearDoor?: (p: Vec3) => boolean; resume?: number[]; bypassArc?: number }) {
  // A drawn run pushes from rest using the force ramp. A running jump
  // can request a lower cruise speed to match its horizontal velocity.
  const burst = sprint && gait === 'run';
  // Only a floor leg that ends at rest may gallop. A running takeoff keeps
  // the speed range its launch and clearance were solved for.
  const gallop = burst && sprint === 'gallop' && !through;
  const motor = catGroundMotor(gait,gallop ? 'gallop' : burst,conditions);
  const bend = gallop ? catGroundMotor(gait,true,conditions) : motor;
  const unit = scale / METRES_PER_RIG_UNIT;
  const walk = catGroundMotor('walk',false,conditions).cruise * unit;
  const speed = gallop ? Math.min(CAT_GALLOP_SPEED, CAT_GALLOP_SPEED*unit) : burst ? Math.min(2.25, 7.9*scale) : CAT_GAITS[gait].speed * scale;
  const cruise = Math.min(speed,motor.cruise*unit);
  const quickStep=sprint && gait==='trot';
  // Segment i ends at path[i]. The overlapping turn windows reuse
  // horizontal distances. Drive, braking and timing use the full stride.
  const horizontal = [0], stride = [0];
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i-1], b = path[i];
    const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
    horizontal[i] = Math.hypot(dx, dz);
    stride[i] = dy === 0 ? horizontal[i] : Math.hypot(dx, dy, dz);
    length += horizontal[i];
  }
  const end=path[path.length-1];
  // A long aligned run-up can use the same initial drive as an open
  // sprint. The end speed is still constrained by the jump solver.
  const openRun=burst && length>=(through ? 3 : 1)*scale &&
    Math.hypot(end[0]-path[0][0],end[2]-path[0][2])>(through ? .98 : .8)*length;
  // On an ordinary clear errand a full walking stride at both ends can
  // consume the entire trip. Build a brisk first step on an open line.
  const brisk=gait!=='walk' && launchFraction!=='standing' && !sprint && length>=1.8*scale &&
    Math.hypot(end[0]-path[0][0],end[2]-path[0][2])>.94*length;
  const approach = Math.min(openRun ? (through ? .74 : .85)*unit : quickStep ? .65*unit
    : brisk ? (gait==='trot' ? .74 : .80)*unit : walk,cruise);
  // Clearance here tests an extra shoulder margin around an already
  // walkable path. Keep a brisk stride along a straight furniture edge.
  // Never exceed the required launch velocity, even at the last sample.
  const briskCorner = !sprint && gait !== 'walk';
  const space = clearance && path.map(point => clearance(point));
  const corridor = briskCorner && space && !space.includes(true);
  // A narrow straight needs no lateral push. Keep the centreline sprint
  // and reserve shoulder space for turns below. Retain the checked speeds
  // for takeoffs, landing steps and mid-stride traffic diversions.
  const rolling = gallop && incomingSpeed > .05;
  const approachJump = bounds?.end === 'jump';
  const canSlide = gallop && space && (!rolling || bounds?.start === 'landing') && (launchFraction !== 'standing' || approachJump);
  const canBank = canSlide && (!approachJump || bounds.drift);
  const tightSpeed = canBank ? cruise : openRun && through ? 1.25*unit : corridor ? walk : briskCorner ? Math.max(walk, .70*unit) : approach;
  const target = launchFraction==='standing' ? cruise : cruise*launchFraction;
  const paces = path.map((_,i) => speed / (space && !space[i] ? Math.min(tightSpeed,target) : target));
  // A reroute can start mid-stride. Feed the actual speed into the
  // same forward and backward force limits as the rest of the run.
  let firstDrive = 0, lastDrive = path.length-1, floorBurst = false;
  if (gait !== 'walk' && paces.length) {
    const distances=[0];
    for(let i=1;i<path.length;i++)distances.push(distances[i-1]+stride[i]/scale);
    const total=distances[distances.length-1];
    // At a dead end the cat must plant and turn back through the same
    // gap. Keep two strides available to collect or straighten out.
    if (canBank && bounds) for (let i=0;i<path.length;i++) {
      if (!space[i] && ((bounds.start && distances[i]<7) || (bounds.end && total-distances[i]<7)))
        paces[i]=Math.max(paces[i],speed/approach);
    }
    // Hold the initial pace until the cubic ramp has covered v*t/2.
    // Otherwise the ramp and the next interval can both demand the full
    // paw force at once, particularly on a low-grip floor.
    const forceLimit=Math.min(motor.propel,motor.brake)*unit;
    // On an apartment gallop, finish the smooth push at a brisk walking pace
    // (about 7 cm at normal grip). Use the motor directly from there.
    // A bend elsewhere on the route should not delay this first stride.
    const entrySpeed = Math.min(.57*unit,cruise);
    const pushDistance = .5*entrySpeed*Math.max(.22,1.5*entrySpeed/forceLimit)/scale;
    // Coarse waypoint paths cannot resolve a push this short. Keep their
    // original ramp instead of holding a low pace over an entire segment.
    floorBurst = gallop && length >= 3*scale && total <= (path.length-1)*pushDistance;
    const rampDistance=floorBurst ? pushDistance : .5*approach*Math.max(.22,1.5*approach/forceLimit)/scale;
    if (floorBurst) {
      paces[0]=Math.max(paces[0],speed/(rolling ? incomingSpeed : entrySpeed));
      paces[lastDrive]=Math.max(paces[lastDrive],speed/entrySpeed);
      // Share the slowest pace across each whole ramp, even when a
      // clearance or curvature limit falls inside its last segment.
      while (!rolling && firstDrive < path.length-1 && distances[firstDrive] < rampDistance) firstDrive++;
      while (lastDrive > 0 && total-distances[lastDrive] < rampDistance) lastDrive--;
    } else for(let i=0;i<path.length;i++) {
      // A sprint pushes on the first step. The force passes below still
      // limit acceleration, and the final approach must fit the landing.
      // On an aligned jump approach let the lead wrist start its
      // recovery, then build the second push over one rig unit.
      const entry=openRun && through ? distances[i]-Math.max(.88,rampDistance+.14)
        : openRun ? (distances[i]-rampDistance-.14)/.88
        : brisk ? (distances[i]-rampDistance-.17)/.95
        : burst && through ? (distances[i]-.72)/1.25
        : quickStep ? (distances[i]-.25)/.75 : (distances[i]-.8)/1.25;
      const exit=through ? 1 : openRun || brisk ? (total-distances[i]-rampDistance-.14)/.92 : quickStep ? (total-distances[i]-.25)/.75 : (total-distances[i]-.8)/1.25;
      const t=Math.max(0,Math.min(1,entry,exit));
      const limit=approach+(cruise-approach)*t*t*(3-2*t);
      paces[i]=Math.max(paces[i],speed/limit);
    }
  }
  // Coarse reroutes also start from the actual incoming stride.
  if (rolling) paces[0] = Math.max(paces[0], speed / incomingSpeed);
  // Reserve traction for turning the body while pushing or braking.
  const lateral = gallop ? Math.min(3.6, .6*motor.traction, .75*bend.propel)*unit
    : burst ? Math.min(1.8,.40*motor.traction,.45*bend.propel)*unit
    : Math.min(briskCorner ? 1.2*unit : 1.8*scale, .5*motor.traction*unit, .25*motor.propel*unit);
  const sweepLimit = Math.min(3.8, .65*motor.traction, .85*bend.propel)*unit;
  const cutLimit = Math.min(.76*motor.traction,4.75)*unit;
  const canCoast = canBank && !space.includes(false);
  // Reserve the extra push for a clear exit. A retraced path needs
  // a planted stop and may share its braking lane with a resident.
  const clearExit = canCoast && !bounds?.end;
  // Arcade cornering assist on the player's clear floor runs. The
  // forequarters steer while the rear pair is sliding. Keep ordinary
  // traction on gaps, reversals, launches and traffic diversions.
  const driftRun = canBank && bounds?.drift && bounds.end!=='pivot' && bounds.start!=='pivot';
  // Leave two strides around a pinch point. A landing or doorway
  // earlier on the same line must not slow a later open corner.
  let nextGap = 0, gapAt = 0, clearFrom = 0;
  const turnRate = briskCorner ? 2.8 : 1.8;
  const turning = path.map(() => false);
  let runIn = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], b = path[i], c = path[i + 1];
    const before = horizontal[i], after = horizontal[i+1];
    runIn += before;
    if (before < .001 || after < .001) continue;
    const cosine = ((b[0]-a[0])*(c[0]-b[0])+(b[2]-a[2])*(c[2]-b[2])) / (before*after);
    const angle = Math.acos(Math.max(-1,Math.min(1,cosine)));
    const curvature = angle / Math.max(.02, (before+after)/2);
    turning[i] = curvature*scale > .05;
    let pace = Math.max(1, Math.min(5, speed / Math.min(Math.sqrt(lateral/Math.max(.001,curvature)), turnRate/Math.max(.001,curvature))));
    if(burst) {
      // Read the bend over a shoulder-length window. Eight tiny segments
      // rounding one vertex must not each command a full braking stride.
      let left=i-1,right=i+1,incoming=before,outgoing=after;
      const span=.68*scale;
      while(left>0 && incoming<span) incoming+=horizontal[left--];
      while(right<path.length-1 && outgoing<span) outgoing+=horizontal[++right];
      const start=path[left],end=path[right];
      const delta=Math.atan2(end[0]-b[0],end[2]-b[2])-Math.atan2(b[0]-start[0],b[2]-start[2]);
      let bend=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))/((incoming+outgoing)*.5);
      // On an open arc lean into the turn. Retain the lower budget for
      // hairpins, a running takeoff and places with little paw clearance.
      const confined = canBank && (!space[left] || !space[i] || !space[right]);
      const sweep = canBank && !confined && bend*scale < .72
        ? Math.min(1, (.72-bend*scale)/.36) : 0;
      // Freehand arcs have short, uneven chords. Read a full stride on
      // gentle, open bends so a single chord cannot trigger a surge.
      // Keep local grip and yaw limits below, including through S bends.
      if (sweep && space && bend*scale > .06 && bend*scale < .25 && angle < .11) {
        let l=left,r=right,u=incoming,v=outgoing;
        const halfStride=1.65*scale;
        while (l>0 && u<halfStride && space[l-1]) u+=horizontal[l--];
        while (r<path.length-1 && v<halfStride && space[r+1]) v+=horizontal[++r];
        const turn=Math.atan2(path[r][0]-b[0],path[r][2]-b[2])-Math.atan2(b[0]-path[l][0],b[2]-path[l][2]);
        const average=Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))/((u+v)*.5);
        // On a reversal the two sides can cancel out. Fade back to
        // the local speed when the wider arc stops matching the turn.
        const weight=Math.min(1,Math.max(0,(average/bend-.75)*10));
        bend+=weight*Math.max(-.10*bend, Math.min(.20*bend,average-bend));
      }
      // On a clear cut, use more of the available grip to change heading.
      // Build up over the first two strides. A short approach from
      // rest needs that grip for the push off and the next footfall.
      const cut = canBank && !confined
        ? Math.max(0,Math.min(1,(runIn/scale-5.3)/.4,(bend*scale-.19)/.16)) : 0;
      // Blend from the sweep budget. Scaling the whole cut budget from
      // zero made the cat brake even as the available radius increased.
      const arcBudget = lateral + sweep*(sweepLimit-lateral);
      const budget = confined ? Math.min(lateral, 1.35*unit)
        : clearExit ? arcBudget + cut*(cutLimit-arcBudget) : Math.max(arcBudget, cut*cutLimit);
      // Pacing subdivides each chord with collinear samples. A shallow
      // change of direction is spread over the chord, not the last 1 cm.
      // Stop at the next turn or a quarter rig unit, whichever comes first.
      let localBend = curvature;
      if (sweep && angle > .001 && angle < .11) {
        let l=i-1,r=i+1,u=before,v=after;
        const reach=.25*scale;
        while (l>left && u<reach && !bends(path[l-1],path[l],b)) {
          l--;
          u=Math.hypot(path[l][0]-b[0],path[l][2]-b[2]);
        }
        while (r<right && v<reach && !bends(b,path[r],path[r+1])) {
          r++;
          v=Math.hypot(path[r][0]-b[0],path[r][2]-b[2]);
        }
        localBend=angle / Math.max(.02,(Math.min(reach,u)+Math.min(reach,v))*.5);
      }
      // Retain a separate local grip limit for the tightest part of a turn.
      // Keep at least 20% of traction in reserve for propulsion and braking.
      // Gather before a tight turn beside furniture. A straight through
      // the same gap keeps its sprint.
      const gather = confined && !space[i] && bend*scale > .18;
      if (driftRun && (!canCoast || bounds.nearDoor)) {
        while (nextGap<path.length && gapAt<runIn+6*scale) {
          gapAt+=horizontal[nextGap];
          if (!space[nextGap] || bounds.nearDoor?.(path[nextGap])) clearFrom=gapAt+6*scale;
          nextGap++;
        }
      }
      // On a very small open radius the hind paws can scrub sideways
      // while the front pair steer. A checked bypass can use this extra
      // steering from its first stride, only up to the end of the arc.
      const hairpin = Math.max(0, Math.min(1, (bend*scale-.85)/.55));
      const assist = bounds?.bypassArc && i<bounds.bypassArc ? 1+.95*hairpin : driftRun && !confined && runIn>=clearFrom && (!approachJump || length-runIn>5*scale)
        ? 1+(.44+.92*hairpin)*Math.max(0,Math.min(1,(runIn/scale-3.5)/1.2,(bend*scale-.17)/.15)) : 1;
      pace=Math.max(gather ? speed/approach : 1,speed*Math.sqrt(bend/budget)/assist,speed*bend/((3.55+.4*cut)*assist),
        speed*Math.sqrt(localBend/(.8*motor.traction*unit))/assist,speed*localBend/((2.85+.9*cut)*assist));
    }
    // On the unchanged tail of a diversion the original bend was already
    // checked for shoulder clearance. Reapply its pace before the force
    // passes so a slower bypass still accelerates into it continuously.
    pace = bounds?.resume?.[i] ?? pace;
    paces[i] = Math.max(paces[i],pace);
    // A long exit straight must not inherit the apex speed. The forward
    // force pass below already limits acceleration away from the turn.
    if (!burst || after < .08*scale) paces[i+1] = Math.max(paces[i+1],pace);
  }
  // Straight floor can use the full gallop drive. Next to a bend the paws
  // also turn the body, so keep the smaller forces checked for cornering.
  const local = (i: number) => turning[i] || turning[i+1] ? bend : motor;
  const open = floorBurst ? paces.slice() : [];
  // At full gallop start loading the wrists before the bend. As the
  // pace drops from cruise, progressively allow full braking force.
  // Applying this in the backward pass retains every clearance limit.
  const brakeInto = (i: number, pace: number, next: number, distance: number, effort: number) => {
    const easing = canBank && next > 1 && next < 1.12 && (space[i] || !turning[i]) ? .32+.68*(next-1)/.12 : 1;
    return limitPace(speed,pace,next,distance,local(i).brake*unit*effort*easing);
  };
  // Carry each local speed restriction backward for braking and forward for
  // acceleration. A short corner sample must not absorb an entire run's speed.
  for(let i=path.length-2;i>=0;i--)
    paces[i]=brakeInto(i,paces[i],paces[i+1],i<firstDrive || i>=lastDrive ? 0 : stride[i+1],burst ? .98 : .42);
  // Only coast on clear runs. A tight passage may require a quick push.
  let remaining = length, sprinted = false, roundedBend = false;
  for(let i=1;i<path.length;i++) {
    const distance=i<=firstDrive || i>lastDrive ? 0 : stride[i];
    let drive=local(i-1).propel*unit*(burst ? .82 : .40);
    if (canCoast) {
      remaining -= horizontal[i];
      const v = speed / paces[i-1];
      if (v >= .9*cruise) sprinted = true;
      if (sprinted && turning[i-1]) roundedBend = true;
      // On a short exit, ease off the last push before the forepaws
      // have to brake. Allow half a stride to coast, then blend back
      // to full drive over two strides of additional clear floor.
      if (roundedBend && v > 2.3*unit && paces[i] < paces[i-1]) {
        const coast = remaining/v - v/(2*motor.brake*unit);
        drive *= Math.min(1, Math.max(0, (coast-.12)/.5));
      }
    }
    paces[i]=limitPace(speed,paces[i],paces[i-1],distance,drive);
  }
  let distance = 0;
  for (let i = 1; i < path.length; i++) distance += stride[i] * (paces[i-1]+paces[i]) / 2;
  // The cubic velocity ramp peaks at 1.5 times its mean acceleration.
  // Very short approaches cap ramp time at 22% of the clip. Solve for
  // enough total time even when neither end reaches cruising speed.
  const enter = rolling ? 0 : 1.5*speed/(paces[0]*motor.propel*unit);
  const exit = through ? 0 : 1.5*speed/(paces[paces.length-1]*motor.brake*unit);
  const forceTime = path.length ? Math.max(enter,exit) : 0;
  const ramp = Math.max(burst ? .22 : quickStep ? .18 : CAT_GAITS[gait].ramp,forceTime);
  const travel = distance/speed;
  // The held pace meets the smooth ramp at a constant speed. The cat would
  // brake, coast and brake again. Brake once instead, starting a little
  // earlier and pressing less, so that it still arrives at the same time.
  if (floorBurst && travel+ramp >= ramp/.22) {
    const last = path.length-1, release = .25*ramp;
    let top = last;
    while (top > firstDrive && paces[top-1] <= paces[top]) top--;
    while (top < last && paces[top+1] === paces[top]) top++;
    // Bends and narrow gaps inside the approach keep their own limits.
    const limits: number[] = [];
    for (let i=top; i<last; i++) limits[i] = Math.max(open[i],limits[i-1] ?? paces[top]);
    const stop = (effort: number) => {
      const force = .7*effort*motor.brake*unit;
      const reach = force*(release*release/6 + (ramp*ramp-ramp*release)/2);
      const revised: number[] = [];
      revised[last] = speed/stopSpeed(0,force,release,ramp);
      let left = 0, added = 0, from = last;
      while (from > firstDrive) {
        const i = --from, limit = limits[i] ?? paces[i];
        left += stride[i+1];
        revised[i] = left <= reach ? Math.max(limit,speed/stopSpeed(left,force,release,ramp))
          : brakeInto(i,limit,revised[i+1],stride[i+1],effort);
        added += stride[i+1]*(revised[i]+revised[i+1]-paces[i]-paces[i+1])/2;
        if (i < top && revised[i] === paces[i]) break;
      }
      return { revised, from, added };
    };
    let low = .4, high = .98, best = stop(high);
    // On a slippery floor there is no time to give back. Keep that stop.
    if (best.added < 0 && stop(low).added > 0) {
      for (let k=0; k<14; k++) {
        const effort = (low+high)/2, trial = stop(effort);
        if (trial.added > 0) low = effort;
        else { high = effort; best = trial; }
      }
      for (let i=best.from; i<=last; i++) paces[i] = best.revised[i];
    }
  }
  // A running takeoff removes the final half-ramp. On a slippery
  // surface reserve enough time for the full initial push even then.
  const minimum = through && openRun ? ramp/.45 + ramp/2
    : Math.min(Math.sqrt(forceTime*travel/(.22*.78)),ramp/.22);
  const duration = Math.max(.18,travel+ramp,minimum);
  // At a standing sprint start the clock ramp eases off just before
  // the ground motor takes over. Share the push across that seam. The
  // two samples on either side exchange equal amounts of travel time,
  // so the travel clock and braking distance stay unchanged. Short
  // turns below gallop speed need the original, slower gait handoff.
  if (floorBurst && !rolling && firstDrive === 2 && lastDrive >= 6 && duration >= ramp/.22 &&
      (!turning.includes(true) || paces.some(pace => speed/pace > 3*unit)) &&
      paces[0] === paces[1] && paces[1] === paces[2] && paces[2] > paces[3] &&
      paces[3] > paces[4] && paces[4] > paces[5]) {
    const change = paces[2]-paces[3];
    const saved = change*(.48*(stride[2]+stride[3])+.11*(stride[3]+stride[4]));
    const delay = saved/(3*stride[1]+stride[2]);
    const start = [paces[0]+2*delay, paces[1]+delay, paces[2]-.48*change, paces[3]-.11*change];
    // Bound the sum of the clock and pace accelerations. Keep the
    // original ramp on slippery, tightly sampled or obstructed starts.
    const fits = start.every((pace,i) => {
      if (!i) return true;
      // After 80% of the ramp its integrated speed exceeds .3072
      // ramp units and the derivative 6u(1-u) has fallen to .96.
      const late = i===2 && stride[1]*(start[0]+start[1])/2 >= .308*ramp*speed;
      const clock = i <= 2 ? (late ? .96 : 1.5)*speed/(ramp*pace) : 0;
      const drive = speed*speed*(start[i-1]-pace)/(stride[i]*pace**3);
      return pace >= open[i] && clock+drive <= local(i-1).propel*unit;
    });
    if (fits) for (let i=0; i<start.length; i++) paces[i]=start[i];
  }
  // A doorway earlier on the same stroke must not disable later cuts.
  // Store ranges on the pace-weighted path so crossings stay unambiguous.
  let cutWindows: CatMotionLeg['cutWindows'];
  // A checked landing can flow straight into a run. Recompute its
  // windows on the shortened path, keeping the catch clear. A traffic
  // diversion also starts in motion but has no checked landing.
  if (canSlide && turning.includes(true) && distance > 0) {
    cutWindows = [];
    if (canCoast && !rolling && !approachJump) cutWindows.push([0,1]);
    else {
      // Allow the hind feet to leave the gap before turning and leave
      // time to catch the slide before the next obstacle.
      const costs = catPathCosts(path,paces);
      const total = costs[costs.length-1];
      let start = rolling ? .45*speed : 0;
      for (let i=0;i<space.length;i++) {
        // A standing launch needs a planted final stride. Earlier bends
        // on this same approach can still carry a slide.
        if (space[i] && !(approachJump && i===space.length-1)) continue;
        const end = costs[Math.max(0,i-1)] - .45*speed;
        if (end > start) cutWindows.push([start/total,end/total]);
        start = Math.max(start, costs[Math.min(i+1,space.length-1)] + .2*speed);
      }
      if (start < total) cutWindows.push([start/total,1]);
    }
  }
  // At cruise from frame one, only the terminal half-ramp costs time.
  if (rolling && travel > ramp/.22)
    return { paces, gait, ramp, duration: travel + ramp/2, initialRate: 1/travel, cutWindows };
  return { paces, gait, ramp, duration, cutWindows };
}

/** Round only corners whose entire curve still clears the collision envelope. */
export function roundCatPath(path: Vec3[], radius: number, clear: (from: Vec3, to: Vec3) => boolean): Vec3[] {
  if (path.length < 3) return path;
  const result = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], b = path[i], c = path[i + 1];
    const before = Math.hypot(...b.map((v, k) => v - a[k])), after = Math.hypot(...c.map((v, k) => v - b[k]));
    const cut = Math.min(radius, before * .3, after * .3);
    if (cut < .01) { result.push(b); continue; }
    const entry = b.map((v, k) => v + (a[k] - v) * cut / before) as Vec3;
    const exit = b.map((v, k) => v + (c[k] - v) * cut / after) as Vec3;
    const curve = [entry];
    for (let j = 1; j <= 8; j++) {
      const t = j / 8;
      curve.push(b.map((v, k) => (1 - t) ** 2 * entry[k] + 2 * (1 - t) * t * v + t * t * exit[k]) as Vec3);
    }
    if (clear(result[result.length - 1], entry) && curve.every((p, j) => !j || clear(curve[j - 1], p)) && clear(exit, c))
      result.push(...curve);
    else result.push(b);
  }
  result.push(path[path.length - 1]);
  return result;
}

/** A tall back can need more airtime than half the capped clip. Borrow
 * time from preparation and recovery. Match the flight slope at each
 * contact so the torso's momentum correction still cancels the root stop. */
function highJumpPhase(time: number, duration: number, flight: number, landingWalk: boolean, launch: number) {
  'worklet';
  const elapsed = time - launch;
  const rate = flightFraction / flight;
  if (elapsed >= 0 && elapsed <= flight) return CAT_JUMP_TAKEOFF + elapsed * rate;
  const end = landingWalk ? CAT_LANDING_WALK_PHASE : 1;
  const before = elapsed < 0;
  const span = before ? launch : end * duration - launch - flight;
  const distance = before ? CAT_JUMP_TAKEOFF : end - CAT_JUMP_TOUCHDOWN;
  const t = Math.max(0, Math.min(1, (before ? -elapsed : elapsed-flight) / span));
  const offset = rate * span * t + (distance - rate * span) * t*t*(3-2*t);
  return before ? CAT_JUMP_TAKEOFF - offset : CAT_JUMP_TOUCHDOWN + offset;
}

export function catHopPoint(leg: CatMotionLeg, flight: number) {
  'worklet';
  return leg.launch ? catFlightPoint(leg.path[0], leg.launch, flight)
    : catJumpPoint(leg.path[0], leg.path[leg.path.length - 1], flight, leg.arcHeight ?? .35, leg.ballistic);
}

// Shift the peak toward the catch while keeping zero angular speed at
// impact and at the push. The walk continues the same clock as the hop.
export function tableTurnProgress(t:number) {
  'worklet';
  return t*t*(3-2*t+1.5*(1-t)*(1-t));
}

// The fatigue clock needs only timing. Sampling the pose here as well
// would look up the same stretch of a long stroke twice per frame.
export function catMotionTiming(legs: readonly CatMotionLeg[], elapsed: number) {
  'worklet';
  let remaining = Math.max(0, elapsed), index = 0;
  for (; index < legs.length - 1 && remaining >= legs[index].duration; index++) remaining -= legs[index].duration;
  const leg = legs[index];
  const turning = remaining < (leg.turnDuration ?? 0);
  const actionDuration = (leg.duration + (leg.runningPush ?? 0) - (leg.turnDuration ?? 0)) / (leg.landingWalk ? CAT_LANDING_WALK_PHASE : 1);
  const actionTime = remaining + (leg.runningPush ?? 0) - (leg.turnDuration ?? 0);
  return { index, leg, remaining, turning, actionDuration, actionTime };
}

const WALL_PLANT_SECONDS = .29;

// Braking probes only need the root position and facing. Skip the
// extra stride samples for gaze, skid and lean on those lookaheads.
export function catMotionSample(legs: readonly CatMotionLeg[], elapsed: number, rootOnly = false) {
  'worklet';
  const { index, leg, remaining, turning, actionDuration, actionTime } = catMotionTiming(legs, elapsed);
  const longFlight = leg.flightSeconds && (leg.gatherSeconds!==undefined || leg.flightSeconds > actionDuration * flightFraction + 1e-6) ? leg.flightSeconds : 0;
  const takeoffTime = leg.gatherSeconds ?? (longFlight ? (actionDuration - longFlight) * (leg.landingWalk ? .34 : .40)
    : actionDuration * CAT_JUMP_TAKEOFF);
  const actionProgress = longFlight
    ? highJumpPhase(actionTime, actionDuration, longFlight, !!leg.landingWalk, takeoffTime)
    : Math.max(0, Math.min(1, actionTime / actionDuration));
  const flight = Math.max(0, Math.min(1, (actionProgress - CAT_JUMP_TAKEOFF) / (CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF)));
  const costs = leg.kind === 'hop' ? undefined : leg.costs ?? catPathCosts(leg.path, leg.paces);
  // A short, straight supported stride can carry a running landing
  // directly into the next launch. Keep the legs' path, but turn the
  // shoulders once across the stride instead of lining up three times.
  const entry=legs[index-1], departure=legs[index+1];
  const bridge=!leg.bridgeRecovery && leg.kind==='walk' && leg.supportId && leg.trailLength && !turning &&
    !leg.animation && !leg.turnDuration && entry?.runningPush && entry.landingWalk &&
    entry.landingHeading!==undefined && entry.landingTurn && departure?.kind==='hop' &&
    !departure.turnDuration && leg.exitHeading!==undefined && actionDuration>.55 &&
    actionDuration<1.1 && Math.hypot(leg.path[0][0]-leg.path[leg.path.length-1][0],
      leg.path[0][2]-leg.path[leg.path.length-1][2])>.995*leg.trailLength;
  const entryRate=leg.initialRate ?? (bridge ? .60/actionDuration : 0);
  const exitRate = leg.through ? catWalkExitRate(actionDuration,leg.ramp,entryRate) : 0;
  const walkPoint = (lead: number) => catPathPoint(leg.path,
    catTravelProgress(actionTime + lead, actionDuration, leg.ramp, entryRate, exitRate), leg.paces, costs);
  const progress = turning || leg.kind === 'hop' ? 0
    : catTravelProgress(actionTime, actionDuration, leg.ramp, entryRate, exitRate);
  const position = turning ? [...leg.path[0]] as Vec3 : leg.kind === 'hop'
    ? catHopPoint(leg, flight)
    : catPathPoint(leg.path,progress,leg.paces,costs);
  let openSprint = false;
  if (!rootOnly && !turning && leg.cutWindows) for (let i=0;i<leg.cutWindows.length;i++) {
    const window = leg.cutWindows[i];
    if (progress > window[1]) continue;
    openSprint = progress >= window[0];
    break;
  }
  let ahead: Vec3, gaze: Vec3, nextStride: number | undefined;
  let trailBend:number|undefined, bridgeHeading:number|undefined, steer=0, bank=0, cutAngle=0, linkedBend=false;
  if (rootOnly && leg.trailLength && leg.kind==='walk' && !turning && leg.exitHeading!==undefined &&
      leg.exitTurnTime && !leg.supportId && !departure && !leg.bridgeRecovery && actionDuration-actionTime<=WALL_PLANT_SECONDS) {
    // At wrist plant the wall tangent already has full weight.
    ahead = gaze = [position[0]+Math.sin(leg.exitHeading),position[1],position[2]+Math.cos(leg.exitHeading)];
  } else if(leg.trailLength && leg.kind==='walk' && !turning) {
    // Follow the signed tangent at the current route time, even at a
    // self-intersection. Look through the bend before the hips follow.
    const back=walkPoint(-.13), front=walkPoint(.26);
    const dx=front[0]-back[0],dz=front[2]-back[2];
    // Estimate curvature over the current stride at this point in time.
    // Nearest-vertex lookup can borrow a different pass at a crossing.
    const a=position[0]-back[0],b=position[2]-back[2];
    const c=front[0]-position[0],d=front[2]-position[2];
    const span=Math.hypot(a,b)*Math.hypot(c,d)*Math.hypot(dx,dz);
    trailBend=span>1e-8 ? 2*Math.abs(a*d-b*c)/span : 0;
    // On a hairpin the accelerating exit can outweigh the entry in a
    // chord. Average the two directions by time instead of distance.
    let heading=Math.atan2(dx,dz);
    if (span>1e-8) {
      const turn=Math.atan2(b*c-a*d,a*c+b*d);
      heading=Math.atan2(a,b)+turn*(2/3);
      // Aim ahead with the forequarters and bank into the predicted
      // lateral acceleration. Use signed curvature and fade at low speed.
      const speed=(Math.hypot(a,b)+Math.hypot(c,d))/.39;
      steer=Math.max(-.55,Math.min(.55,turn));
      // Compare entry and exit tangents across a stride. The steering
      // signal alone saturates well before the tightest hairpins.
      if (openSprint && Math.abs(turn)>.03 && (trailBend>.6 || speed>2)) {
        const entry=walkPoint(-.55), exit=walkPoint(.61);
        const ux=back[0]-entry[0], uz=back[2]-entry[2];
        const vx=exit[0]-front[0], vz=exit[2]-front[2];
        if (ux*ux+uz*uz>.0001 && vx*vx+vz*vz>.0001) {
          // On a retrace the chord from back to front can reverse
          // while both legs still turn the same way. Unwrap the end
          // tangent using the two separate halves of the stride.
          const sign=Math.sign(turn);
          const sweep=sign*Math.atan2(uz*vx-ux*vz,ux*vx+uz*vz);
          cutAngle=Math.max(0,sweep);
          if (sweep < -Math.PI/2) {
            const entryTurn=Math.atan2(uz*a-ux*b,ux*a+uz*b);
            const exitTurn=Math.atan2(d*vx-c*vz,c*vx+d*vz);
            if (sign*(entryTurn+turn+exitTurn)>Math.PI) cutAngle=Math.PI;
          }
          // A small loop drawn at apartment scale can have a short,
          // nearly straight chord in its middle. Check that the approach
          // and departure both turn the same way before carrying a skid.
          linkedBend=cutAngle>.75 && sign*(uz*a-ux*b)>.10*(ux*a+uz*b)
            && sign*(d*vx-c*vz)>.10*(c*vx+d*vz);
        }
      }
      const lean = .25 + .09*Math.max(0, Math.min(1, (speed-1.25)/.45));
      bank=Math.sign(turn)*Math.min(lean,Math.atan2(speed*speed*trailBend,9.81));
    }
    const remaining=actionDuration-actionTime;
    if(leg.bridgeRecovery && entry?.landingHeading!==undefined) {
      const start=entry.landingHeading;
      const angle=leg.exitHeading!-start;
      const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
      const t=(leg.bridgeRecovery+actionTime)/(leg.bridgeRecovery+actionDuration);
      heading=start+turn*tableTurnProgress(t);
      bridgeHeading=heading;
      steer=Math.max(-.55,Math.min(.55,turn*(1-t)));
    } else if(bridge) {
      const start=entry.landingHeading!+entry.landingTurn!;
      const angle=leg.exitHeading!-start;
      const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
      const t=Math.max(0,Math.min(1,actionTime/(actionDuration-.14)));
      // Already turning at impact. Ease out before the rear paws push.
      heading=start+turn*(1-(1-t)*(1-t));
      steer=Math.max(-.55,Math.min(.55,turn*(1-t)));
    } else if(leg.exitHeading!==undefined) {
      const carried = leg.supportId && leg.initialRate && departure?.animation === 'jumpOff';
      // A wall finish needs the nose clear before the wrists plant.
      const plant = carried ? .05 : !departure && !leg.supportId && leg.exitTurnTime ? WALL_PLANT_SECONDS : .12;
      const u=Math.max(0,Math.min(1,1-(remaining-plant)/(leg.exitTurnTime??.40)));
      const delta=leg.exitHeading-heading;
      heading+=Math.atan2(Math.sin(delta),Math.cos(delta))*(carried ? turnTravel(u) : u*u*(3-2*u));
    }
    ahead = Math.hypot(dx,dz)>1e-6 || leg.exitHeading!==undefined
      ? [position[0]+Math.sin(heading),position[1],position[2]+Math.cos(heading)] : walkPoint(.10);
    gaze=rootOnly || (leg.exitHeading!==undefined && remaining<.4) ? ahead : walkPoint(.48);
    // Reuse the two route samples that already guide the nose and eyes.
    // Their chord gives the camera advance warning even at a crossing.
    if (openSprint && gaze !== ahead && Math.hypot(gaze[0]-front[0],gaze[2]-front[2]) > .12)
      nextStride = Math.atan2(gaze[0]-front[0],gaze[2]-front[2]);
  } else {
    ahead = leg.kind === 'hop' ? leg.path[leg.path.length - 1] : turning ? leg.path[1] : walkPoint(.10);
    gaze = rootOnly || leg.kind === 'hop' || turning ? ahead : walkPoint(.35);
  }
  const aim=leg.kind==='hop' ? catJumpAim(leg.path[0],leg.path[leg.path.length-1],flight,leg.landingHeading) : undefined;
  let contactPhase=0, contactTravel=0, stepTravel=0;
  if(aim && leg.landingTurn) {
    // The flight solver owns the chord and airtime. The head can look
    // through the landing, but the feet supply the change of direction.
    const impact=takeoffTime+(longFlight || actionDuration*flightFraction);
    const recovery=actionDuration*(leg.landingWalk ? CAT_LANDING_WALK_PHASE : 1)-impact;
    contactPhase=Math.max(0,Math.min(1,(actionTime-impact)/recovery));
    const vertical=leg.launch ? Math.max(0,9.81*leg.launch.flightSeconds-leg.launch.velocity[1]) : 0;
    if(departure?.bridgeRecovery) {
      // Normalize just the catch for the diagonal paw exchange.
      const join=departure.bridgeRecovery/(departure.bridgeRecovery+departure.duration);
      contactTravel=tableTurnProgress(contactPhase*join)/tableTurnProgress(join);
    } else contactTravel=landingTravel(contactPhase,landingPulse(vertical,recovery,leg.pairedCatch));
    const yaw=contactTravel;
    aim.heading+=leg.landingTurn*yaw;
    if(leg.stepTo && actionTime>=impact) {
      const t=Math.max(0,Math.min(1,(contactPhase-.14)/.79));
      stepTravel=t*t*(3-2*t);
      for(let k=0;k<3;k++)position[k]=leg.path[1][k]*(1-stepTravel)+leg.stepTo[k]*stepTravel;
    }
    const look=leg.stepTo ? Math.max(0,Math.min(1,(flight-.32)/.54)) : Math.max(0,(flight-.56)/.44);
    const lead=leg.stepTo ? Math.max(-1.15,Math.min(1.15,leg.landingTurn*.97))
      : Math.max(-.32,Math.min(.32,leg.landingTurn*.45));
    aim.headTurn+=lead*look*look*(3-2*look)*(1-yaw);
  } else if(aim && leg.stepTo && leg.animation==='jumpOff' && (!leg.supportId || leg.landingWalk) && longFlight) {
    // Keep flight on its original chord. A terminal catch brakes to
    // rest. A linked one finishes at the next run's entry velocity
    // (unit slope), on the earlier walk-ready frame.
    const impact=takeoffTime+longFlight;
    if(actionTime>=impact) {
      const end=leg.landingWalk ? actionDuration*CAT_LANDING_WALK_PHASE : actionDuration;
      contactPhase=Math.min(1,(actionTime-impact)/(end-impact));
      stepTravel=leg.landingWalk ? contactPhase*(1+1.5*(1-contactPhase)**2) : 1-(1-contactPhase)**5;
      for(let k=0;k<3;k++)position[k]=leg.path[1][k]*(1-stepTravel)+leg.stepTo[k]*stepTravel;
    }
  }
  return { position, ahead, gaze, contactPhase, contactTravel, stepTravel, trailBend, steer, bank, actionTime, takeoffTime, kind: turning ? 'turn' as const : leg.kind, progress: turning ? remaining / leg.turnDuration! : actionProgress, index, animation: leg.animation, gait: leg.gait, actionDuration,
    openSprint, cutAngle, linkedBend, nextStride, heading: aim?.heading ?? bridgeHeading, headTurn:aim?.headTurn };
}

/** A tangent-continuous departure or handoff. Every new chord
 * must clear the same body envelope as navigation, including the route join. */
export function steerCatPath(path: Vec3[], position: Vec3, heading: number, scale: number,
  clear: (from: Vec3, to: Vec3) => boolean, allowReversal = false): Vec3[] | undefined {
  const route=catPathFromPosition(path,position).path;
  let total=0;
  for(let i=1;i<route.length;i++)total+=Math.hypot(...route[i].map((v,k)=>v-route[i-1][k]));
  if(total<1.5*scale)return undefined;
  const first=route.find(p=>Math.hypot(p[0]-position[0],p[2]-position[2])>.03*scale);
  if(!first)return undefined;
  const delta=Math.atan2(Math.sin(Math.atan2(first[0]-position[0],first[2]-position[2])-heading),
    Math.cos(Math.atan2(first[0]-position[0],first[2]-position[2])-heading));
  const reversing=Math.abs(delta)>Math.PI*.57;
  if(reversing && (!allowReversal || total<3.5*scale))return undefined;
  const cut=Math.min(total*.65,(1.2+Math.abs(delta)*.65)*scale);
  let left=cut,index=1;
  for(;index<route.length;index++) {
    const length=Math.hypot(...route[index].map((v,k)=>v-route[index-1][k]));
    if(length>=left&&length>1e-6)break;
    left-=length;
  }
  if(index>=route.length)return undefined;
  const a=route[index-1],b=route[index],length=Math.hypot(...b.map((v,k)=>v-a[k]));
  const end=a.map((v,k)=>v+(b[k]-v)*left/length) as Vec3;
  const lead=Math.min(.7*scale,cut*.45);
  const control:Vec3=[position[0]+Math.sin(heading)*lead,position[1],position[2]+Math.cos(heading)*lead];
  const incoming=end.map((v,k)=>v-(b[k]-a[k])*lead/length) as Vec3;
  if(reversing) {
    // A single cubic folds back on itself for a destination directly behind.
    // Two joined curves make a walking U-turn, with a shared sideways tangent.
    // Try the other side if furniture blocks the preferred shoulder.
    for(const sign of [Math.sign(delta),-Math.sign(delta)]) {
      const side:Vec3=[Math.cos(heading)*sign,0,-Math.sin(heading)*sign];
      const middle:Vec3=[position[0]+side[0]*scale+Math.sin(heading)*.8*scale,position[1],
        position[2]+side[2]*scale+Math.cos(heading)*.8*scale];
      const before=middle.map((v,k)=>v-side[k]*lead) as Vec3;
      const after=middle.map((v,k)=>v+side[k]*lead) as Vec3;
      const result=[position];
      let valid=true;
      for(let i=1;i<=48;i++) {
        const second=i>24,t=(second?i-24:i)/24,u=1-t;
        const p0=second?middle:position,p1=second?after:control,p2=second?incoming:before,p3=second?end:middle;
        const point=p0.map((v,k)=>u*u*u*v+3*u*u*t*p1[k]+3*u*t*t*p2[k]+t*t*t*p3[k]) as Vec3;
        if(!clear(result[result.length-1],point)){valid=false;break;}
        result.push(point);
      }
      if(!valid || !clear(end,b))continue;
      for(let i=index;i<route.length;i++)result.push(route[i]);
      return result;
    }
    return undefined;
  }
  const result=[position];
  for(let i=1;i<=24;i++) {
    const t=i/24,u=1-t;
    const point=position.map((v,k)=>u*u*u*v+3*u*u*t*control[k]+3*u*t*t*incoming[k]+t*t*t*end[k]) as Vec3;
    if(!clear(result[result.length-1],point))return undefined;
    result.push(point);
  }
  if(!clear(end,b))return undefined;
  for(let i=index;i<route.length;i++)result.push(route[i]);
  return result;
}

/** A support paw must not stay behind while its shoulder sweeps around a tight
 * curve. Shorten the local stride before the corner, preserving walk cadence. */
export function catCurveStride(path: readonly Vec3[], position: Vec3, scale: number) {
  'worklet';
  let nearest=0,best=Infinity;
  for(let i=0;i<path.length;i++) {
    const distance=Math.hypot(path[i][0]-position[0],path[i][2]-position[2]);
    if(distance<best){best=distance;nearest=i;}
  }
  let curvature=0;
  for(let i=Math.max(1,nearest-1);i<Math.min(path.length-1,nearest+4);i++) {
    if(Math.hypot(path[i][0]-position[0],path[i][2]-position[2])>.65*scale)continue;
    const a=path[i-1],b=path[i],c=path[i+1];
    const before=Math.hypot(b[0]-a[0],b[2]-a[2]),after=Math.hypot(c[0]-b[0],c[2]-b[2]);
    if(before<1e-5||after<1e-5)continue;
    const angle=Math.acos(Math.max(-1,Math.min(1,((b[0]-a[0])*(c[0]-b[0])+(b[2]-a[2])*(c[2]-b[2]))/(before*after))));
    curvature=Math.max(curvature,angle*scale/((before+after)/2));
  }
  return Math.max(.48, CAT_GAITS.walk.stride / Math.max(1, curvature * 1.8));
}
