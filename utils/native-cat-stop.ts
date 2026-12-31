import type { Vec3 } from '@/utils/native-room-world';

/** One paw of a sprinting stop. `to` is set while it is in the air. */
export type StopPaw = { pad: Vec3; from: Vec3; pace: Vec3; to?: Vec3; since: number; lands: number; height: number; rise: number };
/** The planned place and direction of the cat at one moment of the stop. */
export type StopRoot = { position: Vec3; sin: number; cos: number };

// Rig units along and across the cat, fore pair then hind pair. The wrists
// brace ahead of the chest; the hind feet land under the belly.
const HOME = [.40, -.43], WIDTH = [.195, .175], REACH = [.57, .40], TRAIL = [.33, .47];
/** Every paw is down this many seconds before the cat comes to rest. */
const SETTLE = .05;

function planted(pad: Vec3, left: number): StopPaw {
  'worklet';
  return { pad, from: pad, pace: [0,0,0], since: left, lands: left, height: 0, rise: 0 };
}

const alongCat = (pad: Vec3, at: StopRoot) => {
  'worklet';
  return (pad[0]-at.position[0])*at.sin+(pad[2]-at.position[2])*at.cos;
};
const apart = (a: StopRoot, b: StopRoot) => {
  'worklet';
  return Math.hypot(b.position[0]-a.position[0],b.position[2]-a.position[2]);
};

function swingStopPaw(i: number, from: Vec3, pace: Vec3, rise: number, left: number, lands: number, scale: number, root: (left: number) => StopRoot): StopPaw {
  'worklet';
  const at = root(lands), pair = i>>1, lead = i%2 ? 1 : -1;
  // One paw of each pair reaches a little farther. The last landing is
  // measured from the resting place, so the cat arrives square.
  const end = root(0), rest = apart(at,end);
  const ahead = scale*HOME[pair]+Math.min(scale*(REACH[pair]+.05*lead), rest+scale*((pair ? 0 : .04)+.04*lead));
  // Carry the first hind step outside the braking wrist. The following
  // steps come back under the hips as the remaining distance shrinks.
  const outside = pair ? .175*Math.min(1,rest/(.42*scale)) : 0;
  const side = scale*(WIDTH[pair]+outside)*lead;
  const land = ahead - (pair ? .43*scale*Math.min(1,rest/(.7*scale)) : 0);
  const to: Vec3 = [at.position[0]+at.sin*land+at.cos*side,from[1],at.position[2]+at.cos*land-at.sin*side];
  // When the remaining distance fits under the body, finish the step
  // in the idle stance instead of shuffling the feet again at rest.
  // The bracing wrists can reach their final spots farther out than
  // the hind paws, which still have to come around them.
  const settleReach = pair ? .42 : .90;
  if (rest < settleReach*scale) {
    const t = Math.min(1,(settleReach-rest/scale)/.21);
    const square = t*t*(3-2*t);
    const along = scale*HOME[pair], across = .215*scale*lead;
    to[0] += square*(end.position[0]+end.sin*along+end.cos*across-to[0]);
    to[2] += square*(end.position[2]+end.cos*along-end.sin*across-to[2]);
  }
  const travel = Math.hypot(to[0]-from[0],to[2]-from[2]);
  return { pad: from, from, pace, to, since: left, lands, height: Math.max(.082*scale,Math.min(.147*scale,.13*travel)), rise };
}

/** Begin from the visible gallop. Paws on the floor keep their place. The
 * hind pair is already swinging, so it lands first and takes the weight. */
export function startCatStop(pads: Vec3[], paces: Vec3[], ground: number, left: number, scale: number, root: (left: number) => StopRoot): StopPaw[] {
  'worklet';
  return pads.map((pad,i) => {
    const from: Vec3 = [pad[0],ground,pad[2]], rise = Math.max(0,pad[1]-ground);
    if (rise < .005*scale) return planted(from, left);
    // The rear legs are already partway through recovery. Land the
    // first pad before the loaded wrist reaches full extension.
    const remaining = (i > 1 ? .07 : .13) + (i % 2 ? .015 : 0);
    return swingStopPaw(i,from,[paces[i][0],0,paces[i][2]],rise,left,left-remaining,scale,root);
  });
}

/** Footfalls that carry a gallop to rest. A paw on the floor stays exactly
 * where it landed; one in the air follows a single lifted arc to a landing
 * chosen when it left. The hind and fore pairs trade the weight, so the
 * last strides stay low instead of hanging between two gaits. `root` gives
 * the planned cat a number of seconds before the stop. Updates `paws` and
 * returns the pads. */
export function stepCatStop(paws: StopPaw[], left: number, scale: number, root: (left: number) => StopRoot): Vec3[] {
  'worklet';
  // Land first, so a paw arriving now can already carry the other pair.
  for (let i = 0; i < 4; i++) if (paws[i].to && left <= paws[i].lands) {
    paws[i] = planted(paws[i].to!, left);
  }
  const now = root(left), rest = apart(now,root(0));
  for (let i = 0; i < 4; i++) {
    const paw = paws[i], pair = i>>1, other = pair ? 0 : 2, mate = i%2 ? i-1 : i+1;
    if (paw.to || left < SETTLE+.09) continue;
    const offset = alongCat(paw.pad,now)-scale*HOME[pair];
    // Close a short forepaw step while the body is still braking.
    // Otherwise the wrist has to lift again during the blend into idle.
    const squaring = offset-rest < -(pair ? .175 : .075)*scale && left < (pair ? .30 : .34);
    if (offset > -TRAIL[pair]*scale && !squaring) continue;
    // Two paws at most are up at once, and never a whole pair without the
    // other on the floor. A leg at the end of its reach has to let go.
    let flying = 0;
    for (const p of paws) if (p.to) flying++;
    const carried = !paws[other].to || !paws[other+1].to;
    if ((flying > 1 || !carried) && offset > -(TRAIL[pair]+.19)*scale) continue;
    // Left and right leave one after the other, never as one hop.
    if (paws[mate].to && paws[mate].since-left < .025) continue;
    const speed = apart(now,root(Math.max(0,left-.02)))/.02;
    let air = Math.max(.105,Math.min(.15,.176-.024*speed));
    // Be down before the pair that carries the cat has to leave.
    let support = left;
    for (const k of [other,other+1]) if (!paws[k].to) {
      let t = left;
      while (t > left-air && alongCat(paws[k].pad,root(t)) > scale*(HOME[k>>1]-TRAIL[k>>1])) t -= .01;
      support = Math.min(support,t);
    }
    air = Math.max(.092,Math.min(air,left-support));
    paws[i] = swingStopPaw(i,paw.pad,[0,0,0],0,left,Math.max(SETTLE,left-air),scale,root);
  }
  // At a low frame rate the last supporting leg can run out of reach
  // just before the next paw lands. Transfer weight on this frame if
  // the incoming toes are close to their mark. The first swing from
  // gallop starts in midair and can absorb up to 15 ms of frame jitter.
  if (paws.every(p => p.to)) {
    let first = 0;
    for (let i = 1; i < 4; i++) if (paws[i].lands > paws[first].lands) first = i;
    const paw = paws[first];
    const swing = paw.since - paw.lands;
    const handoff = paw.rise ? Math.min(.015, .2 * swing) : Math.min(.01, .1 * swing);
    if (left - paw.lands <= handoff) {
      paws[first] = planted(paw.to!, left);
    }
  }
  return paws.map(paw => {
    if (!paw.to) return paw.pad;
    const time = paw.since-left, u = Math.max(0,Math.min(1,time/Math.max(1e-6,paw.since-paw.lands)));
    // Finish the horizontal reach before lowering the pad, even on
    // the shorter first swing inherited from the gallop.
    // A steady middle keeps the fast early steps from flicking forward.
    const reached = Math.min(1,u/.92), end = Math.min(reached,1-reached);
    const part = end < .25 ? end*end/.375 : (end-.125)/.75, ease = reached < .5 ? part : 1-part;
    const pad = paw.from.map((v,k) => (v+paw.pace[k]*time)*(1-ease)+paw.to![k]*ease) as Vec3;
    // Clear the floor early enough for the wider step to pass the wrist.
    const lift = Math.sin(Math.PI*u);
    pad[1] = paw.from[1]+paw.rise*(1-ease)+Math.max(0,paw.height-.6*paw.rise)*lift*(1+.25*(1-lift));
    return pad;
  });
}
