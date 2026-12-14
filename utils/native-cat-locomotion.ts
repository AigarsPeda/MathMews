import { CAT_GAITS, type CatGait } from '@/utils/native-cat-gaits';
import jumpProfile from '@/constants/cat-jump.json';
import type { Vec3 } from '@/utils/native-room-world';

/** Transient presentation state passed through a doorway, never persisted. */
export type CatTravelMotion = { speed: number; phase: number; gait: CatGait; tailYaw: number[]; tailPitch: number[];
  apartmentEntry?: Vec3;
  spinePose?: ReturnType<typeof import('./native-cat-spine').catSpinePose> };

/** All four paws have landed; the remaining recovery can join a first stride. */
export const CAT_LANDING_WALK_PHASE = jumpProfile.walkReady;
export const CAT_JUMP_TAKEOFF = jumpProfile.takeoff;
export const CAT_JUMP_PREPARE = .08;
export const CAT_JUMP_TOUCHDOWN = jumpProfile.touchdown;
export const CAT_JUMP_HIND_TOUCHDOWN = jumpProfile.hindTouchdown;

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

/** A planned, small landing adjustment starts after takeoff. The head leads
 * the body; ordinary jumps retain their fixed heading throughout. */
export function catJumpAim(from: Vec3, to: Vec3, progress: number, landingHeading?: number) {
  'worklet';
  const heading=Math.atan2(to[0]-from[0],to[2]-from[2]);
  const delta=landingHeading===undefined ? 0 : Math.atan2(Math.sin(landingHeading-heading),Math.cos(landingHeading-heading));
  // Spread the planned yaw across the flight so a short jump can still
  // align with a narrow seat without a last-second swivel.
  const t=Math.max(0,Math.min(1,progress)),blend=Math.max(0,Math.min(1,(t-.14)/.80));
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

/** Scale the flight clock with the validated arc, rather than floating through
 * every jump for the same time. Units are relative to the cat's own size. */
export function catJumpDuration(from: Vec3, to: Vec3, height: number, scale: number): number {
  const flight = Math.max(Math.sqrt(8 * height / (jumpProfile.gravity * scale)),
    Math.hypot(to[0] - from[0], to[2] - from[2]) / (jumpProfile.horizontalSpeed * scale));
  return Math.max(jumpProfile.minDuration, Math.min(jumpProfile.maxDuration,
    flight / (CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF) * (catJumpEffort(from,to,scale,height)<.8 ? .9 : 1)));
}

export type CatMotionLeg = {
  kind: 'walk' | 'hop';
  through?: boolean;
  initialRate?: number;
  landingWalk?: boolean;
  path: Vec3[];
  duration: number;
  arcHeight?: number;
  supportId?: string;
  turnDuration?: number;
  paces?: number[];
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

/** Integrate smooth velocity ramps, preserving exact arrival and carried speed. */
export function catTravelProgress(elapsed: number, duration: number, acceleration = .18, initialRate = 0, finalRate = 0): number {
  'worklet';
  if (duration <= 0 || elapsed >= duration) return 1;
  const t = Math.max(0, elapsed), ramp = Math.min(acceleration, duration * .22);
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
  const ramp=Math.min(acceleration,duration*.22);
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
  let segment = 0, nearest = Infinity, segmentProgress = 0;
  for (let i = 1; i < path.length; i++) {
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

/** Sample long straights too, so clearance and approach speed can vary locally. */
export function catPacedPath(path: Vec3[], scale: number): Vec3[] {
  if (!path.length) return path;
  const result = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], count = Math.max(1, Math.ceil(Math.hypot(...b.map((v,k)=>v-a[k])) / Math.max(.08,.5*scale)));
    for (let j = 1; j <= count; j++) result.push(a.map((v,k)=>v+(b[k]-v)*j/count) as Vec3);
  }
  return result;
}

/** A tighter curve needs more time. Cache these weights when the route changes. */
export function catWalkTiming(path: Vec3[], scale: number, gait: CatGait = 'walk', clearance?: (point: Vec3) => boolean, through = false) {
  const speed = CAT_GAITS[gait].speed * scale, ramp = CAT_GAITS[gait].ramp;
  const paces = path.map(point => clearance && !clearance(point) ? speed / (1.8 * scale) : 1);
  if (gait !== 'walk' && paces.length) {
    const distances=[0];
    for(let i=1;i<path.length;i++)distances.push(distances[i-1]+Math.hypot(...path[i].map((v,k)=>v-path[i-1][k]))/scale);
    const total=distances[distances.length-1];
    for(let i=0;i<path.length;i++) {
      // Finish the first walking step before asking for a faster footfall
      // pattern, and recover a walking approach before the final stop.
      const t=Math.max(0,Math.min(1,(Math.min(distances[i],through?Infinity:total-distances[i])-.8)/1.25));
      const limit=(1.8+(CAT_GAITS[gait].speed-1.8)*t*t*(3-2*t))*scale;
      paces[i]=Math.max(paces[i],speed/limit);
    }
  }
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], b = path[i], c = path[i + 1];
    const before = Math.hypot(b[0]-a[0], b[2]-a[2]), after = Math.hypot(c[0]-b[0], c[2]-b[2]);
    if (before < .001 || after < .001) continue;
    const cosine = ((b[0]-a[0])*(c[0]-b[0])+(b[2]-a[2])*(c[2]-b[2])) / (before*after);
    const curvature = Math.acos(Math.max(-1,Math.min(1,cosine))) / Math.max(.02, (before+after)/2);
    const pace = Math.max(1, Math.min(5, speed / Math.min(Math.sqrt(1.8*scale/Math.max(.001,curvature)), 1.8/Math.max(.001,curvature))));
    paces[i] = Math.max(paces[i],pace); paces[i+1] = Math.max(paces[i+1],pace);
  }
  // Carry each local speed restriction backward for braking and forward for
  // acceleration. A short corner sample must not absorb an entire run's speed.
  // Pace is linear between vertices; bound its steepest acceleration, which
  // occurs at the faster endpoint: |a| = speed² * |dp/ds| / pace³.
  const limitPace = (fast: number, slow: number, distance: number, acceleration: number) => {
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
  };
  for(let i=path.length-2;i>=0;i--) {
    const distance=Math.hypot(...path[i+1].map((v,k)=>v-path[i][k]));
    paces[i]=limitPace(paces[i],paces[i+1],distance,6*scale);
  }
  for(let i=1;i<path.length;i++) {
    const distance=Math.hypot(...path[i].map((v,k)=>v-path[i-1][k]));
    paces[i]=limitPace(paces[i],paces[i-1],distance,5*scale);
  }
  let distance = 0;
  for (let i = 1; i < path.length; i++) distance += Math.hypot(...path[i].map((v,k)=>v-path[i-1][k])) * (paces[i-1]+paces[i]) / 2;
  return { paces, gait, ramp, duration: Math.max(.18, distance/speed+ramp) };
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

export function catMotionSample(legs: readonly CatMotionLeg[], elapsed: number) {
  'worklet';
  let remaining = Math.max(0, elapsed), index = 0;
  for (; index < legs.length - 1 && remaining >= legs[index].duration; index++) remaining -= legs[index].duration;
  const leg = legs[index];
  const turning = remaining < (leg.turnDuration ?? 0);
  const actionDuration = (leg.duration - (leg.turnDuration ?? 0)) / (leg.landingWalk ? CAT_LANDING_WALK_PHASE : 1);
  const actionProgress = Math.max(0, Math.min(1, (remaining - (leg.turnDuration ?? 0)) / actionDuration));
  const flight = Math.max(0, Math.min(1, (actionProgress - CAT_JUMP_TAKEOFF) / (CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF)));
  const costs = leg.kind === 'hop' ? undefined : catPathCosts(leg.path, leg.paces);
  const position = turning ? [...leg.path[0]] as Vec3 : leg.kind === 'hop'
    ? catJumpPoint(leg.path[0], leg.path[leg.path.length - 1], flight, leg.arcHeight ?? .35)
    : catPathPoint(leg.path, catTravelProgress(remaining, leg.duration, leg.ramp, leg.initialRate??0, leg.through?catWalkExitRate(leg.duration,leg.ramp,leg.initialRate):0), leg.paces, costs);
  const ahead = leg.kind === 'hop' ? leg.path[leg.path.length - 1]
    : catPathPoint(leg.path, catTravelProgress(remaining + .10, leg.duration, leg.ramp, leg.initialRate??0, leg.through?catWalkExitRate(leg.duration,leg.ramp,leg.initialRate):0), leg.paces, costs);
  const gaze = leg.kind === 'hop' ? ahead
    : catPathPoint(leg.path, catTravelProgress(remaining + .35, leg.duration, leg.ramp, leg.initialRate??0, leg.through?catWalkExitRate(leg.duration,leg.ramp,leg.initialRate):0), leg.paces, costs);
  return { position, ahead, gaze, kind: turning ? 'turn' as const : leg.kind, progress: turning ? remaining / leg.turnDuration! : actionProgress, index, animation: leg.animation, gait: leg.gait, actionDuration,
    heading: leg.kind === 'hop' ? Math.atan2(leg.path[leg.path.length-1][0]-leg.path[0][0],leg.path[leg.path.length-1][2]-leg.path[0][2]) : undefined };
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
