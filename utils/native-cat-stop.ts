import type { Vec3 } from '@/utils/native-room-world';

/** One paw of a sprinting stop. `to` is set while it is in the air. */
export type StopPaw = { pad: Vec3; from: Vec3; pace: Vec3; to?: Vec3; since: number; lands: number; height: number; rise: number; slid?: number; lastPosition?: Vec3 };
/** The planned place and direction of the cat at one moment of the stop. */
export type StopRoot = { position: Vec3; sin: number; cos: number };

// Rig units along and across the cat, fore pair then hind pair. The wrists
// brace ahead of the chest; the hind feet land under the belly.
const HOME = [.40, -.43], WIDTH = [.195, .175], REACH = [.57, .40], TRAIL = [.33, .47];
/** Every paw is down this many seconds before the cat comes to rest. */
const SETTLE = .05;
// Tuck each hind foot while the chest still has forward momentum.
// A late recovery behind two planted wrists reads as a new launch.
const REAR_SLIDE = .60;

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
  // On a crosswise stop the next hind swing may be the last one.
  // Aim for the final stance before both wrists need the support.
  const cross = (at.position[0]-end.position[0])*end.cos - (at.position[2]-end.position[2])*end.sin;
  const settleReach = !pair ? .90 : Math.abs(cross) > .20*rest ? .98 : .42;
  if (rest < settleReach*scale) {
    const t = Math.min(1,(settleReach-rest/scale)/.21);
    const square = t*t*(3-2*t);
    const along = scale*HOME[pair], across = .215*scale*lead;
    to[0] += square*(end.position[0]+end.sin*along+end.cos*across-to[0]);
    to[2] += square*(end.position[2]+end.cos*along-end.sin*across-to[2]);
  }
  // A wrist swinging out of the gallop can aim past the centreline
  // before the chest follows the bend. Brace on the approach side,
  // then let the next step turn with the shoulders.
  if (!pair && rest > scale) {
    const start = root(left);
    const span = lead*((to[0]-at.position[0])*start.cos - (to[2]-at.position[2])*start.sin);
    const widen = lead*Math.max(0, Math.min(.20*scale, .16*scale-span));
    to[0] += widen*start.cos;
    to[2] -= widen*start.sin;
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

function handoffTime(paw: StopPaw) {
  'worklet';
  const swing = paw.since - paw.lands;
  return paw.rise ? Math.min(.015, .2 * swing) : Math.min(.01, .1 * swing);
}

/** Footfalls that carry a gallop to rest. A planted paw holds its mark
 * except for the rear slide after a drift. A swing follows one arc to a landing
 * chosen when it left. The hind and fore pairs trade the weight, so the
 * last strides stay low instead of hanging between two gaits. `root` gives
 * the planned cat a number of seconds before the stop. Updates `paws` and
 * returns the pads. */
export function stepCatStop(paws: StopPaw[], left: number, scale: number, root: (left: number) => StopRoot, slide = false, wallTurn = false): Vec3[] {
  'worklet';
  // Land first, so a paw arriving now can already carry the other pair.
  for (let i = 0; i < 4; i++) if (paws[i].to && left <= paws[i].lands) {
    paws[i] = planted(paws[i].to!, left);
  }
  const now = root(left), end = root(0), rest = apart(now,end);
  if (slide) for (let i = 2; i < 4; i++) {
    const paw = paws[i];
    if (paw.to) continue;
    // Let a hind pad already under the pelvis slide through the
    // last short braking stride instead of taking another tiny step.
    const spent = paw.slid ?? 0, reach = (paw.since < .5 ? REAR_SLIDE : .25)*scale;
    // Keep the actual last support position. Replaying a previous time
    // on a revised route can move the hip under an already planted pad.
    const previous = paw.lastPosition ?? now.position;
    const moved = Math.hypot(previous[0]-now.position[0],previous[2]-now.position[2]);
    // Braking across a wall finishes mostly sideways. A push along
    // the nose alone can leave a pad on the wrong side of the pelvis.
    // Carry a short, loaded slide into the stance while the root moves.
    const dx = end.position[0]-previous[0], dz = end.position[2]-previous[2];
    if (paw.since < .5 && rest < .52*scale && Math.abs(dx*end.cos-dz*end.sin) > .20*(rest+moved)) {
      const along = scale*HOME[1], across = .215*scale*(i%2 ? 1 : -1);
      const x = end.position[0]+end.sin*along+end.cos*across-paw.pad[0];
      const z = end.position[2]+end.cos*along-end.sin*across-paw.pad[2];
      const distance = Math.hypot(x,z);
      if (spent+distance <= reach) {
        const part = moved / Math.max(1e-6,rest+moved);
        paws[i] = { ...paw, lastPosition:now.position, slid:spent+distance*part,
          pad:[paw.pad[0]+part*x,paw.pad[1],paw.pad[2]+part*z] };
        continue;
      }
    }
    const short = scale*HOME[1]-alongCat(paw.pad,end);
    const step = short <= 0 || paw.since >= .62 ? 0 : spent+short <= reach ? short*moved/Math.max(1e-6,rest+moved)
      : Math.min(reach-spent, .6*moved*(1-(spent/reach)**2));
    paws[i] = { ...paw, lastPosition: now.position, slid: spent+step, pad: [paw.pad[0]+now.sin*step,paw.pad[1],paw.pad[2]+now.cos*step] };
  }
  // On a slow frame both wrists may need to move at once. Give the
  // crossing paw the first available step, whichever foot that is.
  const turning = wallTurn && slide && left < .48;
  const halfWidth = .5*WIDTH[0]*scale;
  const right = paws[1].pad;
  const rightFirst = turning && !paws[1].to &&
    (right[0]-now.position[0])*now.cos - (right[2]-now.position[2])*now.sin < halfWidth;
  for (let order = 0; order < 4; order++) {
    const i = rightFirst && order < 2 ? 1-order : order;
    const paw = paws[i], pair = i>>1, other = pair ? 0 : 2, mate = i%2 ? i-1 : i+1;
    if (paw.to || left < SETTLE+.09) continue;
    const offset = alongCat(paw.pad,now)-scale*HOME[pair];
    // A turn into the final stance can carry the hip sideways past
    // a planted pad without changing its fore/aft reach. Step across
    // before the limb extends, even when the paw can still slide forward.
    const side = (paw.pad[0]-now.position[0])*now.cos - (paw.pad[2]-now.position[2])*now.sin;
    const across = Math.abs(side - (i%2 ? 1 : -1)*scale*WIDTH[pair]);
    // When braking across the final heading the inside foot can be
    // ahead of its target. Check the sideways miss at rest as well,
    // before the last opportunity for a small closing step.
    const endSide = (paw.pad[0]-end.position[0])*end.cos - (paw.pad[2]-end.position[2])*end.sin;
    const offMark = Math.abs(endSide - (i%2 ? 1 : -1)*.215*scale);
    // As the chest turns into a wall stop, free the outside wrist before
    // both forefeet end up on the same side of the spine. The inside
    // wrist can carry the load until its mate lands on the new heading.
    const crossed = turning && !pair && side * (i%2 ? 1 : -1) < halfWidth;
    const lateral = crossed || across > .36*scale || (pair && left < .29 && offMark > .14*scale);
    if (!lateral && slide && pair && paw.since < .5 && rest > 0) {
      const remaining = scale*HOME[1]-alongCat(paw.pad,end);
      if (remaining > 0 && remaining+(paw.slid ?? 0) <= REAR_SLIDE*scale && remaining <= 1.4*rest) continue;
    }
    // Close a short forepaw step while the body is still braking.
    // Otherwise the wrist has to lift again during the blend into idle.
    const tolerance = pair ? (paw.slid ? .05 : .175) : .075;
    const squaring = offset-rest < -tolerance*scale && left < (pair ? .30 : .34);
    if (!lateral && offset > -TRAIL[pair]*scale && !squaring) continue;
    // Two paws at most are up at once, and never a whole pair without the
    // other on the floor. A leg at the end of its reach has to let go.
    let flying = 0;
    for (const p of paws) if (p.to) flying++;
    // At the first wrist contact the other three pads can still be
    // recovering from the gallop. Keep that wrist until one lands.
    if (flying === 3 && !paws.some(p => p.to && left-p.lands <= handoffTime(p))) continue;
    const carried = !paws[other].to || !paws[other+1].to;
    if ((flying > 1 || !carried) && across < .55*scale && offset > -(TRAIL[pair]+.19)*scale) continue;
    // Left and right leave one after the other, never as one hop.
    // At the end of a slide the wrists make a short adjustment under
    // load. Stagger it so the chest doesn't float over two raised toes.
    const closing = wallTurn && slide && !pair && left < .34;
    if (paws[mate].to && paws[mate].since-left < (closing ? .065 : .025)) continue;
    const speed = apart(now,root(Math.max(0,left-.02)))/.02;
    // On a sideways wall stop the wrists have to move again as the
    // chest swings round. Land the last hind pair in time to carry
    // that turn before the front legs fold underneath the chest.
    const brace = wallTurn && slide && pair && left < .50 && left > .34;
    let air = closing || brace ? .105 : Math.max(.105,Math.min(.15,.176-.024*speed));
    // Be down before the pair that carries the cat has to leave.
    // The paw needs at least 92 ms in the air. Only the last few
    // 10 ms samples can extend that swing. Stop once a supporting
    // paw can carry it for the full interval.
    let support = .092;
    for (const k of [other,other+1]) if (!paws[k].to) {
      const limit = scale*(HOME[k>>1]-TRAIL[k>>1]);
      if (alongCat(paws[k].pad,now) <= limit) continue;
      let t = .09;
      while (t < air && alongCat(paws[k].pad,root(left-t)) > limit) t += .01;
      support = Math.max(support,t);
      if (support >= air) break;
    }
    air = Math.min(air,support);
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
    if (left - paw.lands <= handoffTime(paw)) {
      paws[first] = planted(paw.to!, left);
    }
  }
  return paws.map((paw,i) => {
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
    // Swing around the loaded wrist on a sideways stop. Taper at
    // both ends so the correction never moves a planted pad.
    if (wallTurn && slide && i < 2) {
      const lead = i ? 1 : -1;
      const side = lead*((pad[0]-now.position[0])*now.cos - (pad[2]-now.position[2])*now.sin);
      const bow = lead * lift * Math.max(0, Math.min(.22*scale, .18*scale-side));
      pad[0] += bow*now.cos;
      pad[2] -= bow*now.sin;
    }
    // The first hind swing from gallop lasts only 70–85 ms. Keep
    // the toes up until the horizontal reach ends on dry ground.
    const clearance = !slide && paw.since-paw.lands < .10 ? .52 : .60;
    pad[1] = paw.from[1]+paw.rise*(1-ease)+Math.max(0,paw.height-clearance*paw.rise)*lift*(1+.25*(1-lift));
    return pad;
  });
}
