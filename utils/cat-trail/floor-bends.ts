import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';

export function turn(a: Vec3, b: Vec3, c: Vec3) {
  const angle = Math.atan2(c[0] - b[0], c[2] - b[2]) - Math.atan2(b[0] - a[0], b[2] - a[2]);
  return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
}

// Let neighbouring turns share a tangent over the open floor. A blocked
// chord keeps the original corner so a bend cannot cut through a jamb.
function soften(path: Vec3[], radius: number, clear: (a: Vec3, b: Vec3) => boolean) {
  const result = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const b = path[i];
    // The local climb graph can already supply a densely rounded run-up.
    // Don't multiply those samples on every pass of a long route.
    if (Math.hypot(path[i - 1][0] - path[i + 1][0], path[i - 1][2] - path[i + 1][2]) < .018) {
      result.push(b);
      continue;
    }
    function toward(p: Vec3, fraction: number): Vec3 {
      const t = fraction * Math.min(.25, radius / Math.hypot(p[0] - b[0], p[2] - b[2]));
      return [b[0] + (p[0] - b[0]) * t, FLOOR_Y, b[2] + (p[2] - b[2]) * t];
    }
    // At a jamb the full chord often clips the wall by a few centimetres.
    // Try a tighter arc before accepting a square corner and a near-stop.
    let rounded = false;
    for (const fraction of [1, .5, .25]) {
      const entry = toward(path[i - 1], fraction), exit = toward(path[i + 1], fraction);
      if (!clear(entry, exit)) continue;
      result.push(entry, exit);
      rounded = true;
      break;
    }
    if (!rounded) result.push(b);
  }
  result.push(path.at(-1)!);
  return result;
}

function nearDoor(p: Vec3) {
  return PLAN_ROOMS.some(({door}) => door && Math.hypot(p[0]-door.x,p[2]-door.z) < door.width);
}

// Keep the approach straight through a shared threshold. Beyond it
// the cat can loop back if both tangents fit clear of the doorway.
function turnSpace(p: Vec3, a: Vec3, c: Vec3) {
  let room = Infinity, shiftX = 0, shiftZ = 0;
  for (const {door} of PLAN_ROOMS) {
    if (!door) continue;
    const dx = Math.abs(p[0] - door.x), dz = Math.abs(p[2] - door.z);
    if ((door.vertical ? dz : dx) > door.width / 2 + .3) continue;
    // Reserve the running arc plus the swept coat and tail at full
    // yaw. Near a post keep the original straight approach.
    const across = (q: Vec3) => Math.abs(door.vertical ? q[2]-door.z : q[0]-door.x);
    const straight = (door.vertical ? dx : dz) - .30;
    const centred = Math.max(across(a), across(p), across(c)) + .21 + .36 < door.width/2;
    // For a straight retrace just through the opening, put the circle
    // between the posts. The drawn point can lie on its side instead
    // of at its farthest point. Keep oblique or shallow entries compact.
    const axis = door.vertical ? 2 : 0;
    const shift = (door.vertical ? door.z : door.x) - p[axis];
    const cross = (q: Vec3) => door.vertical ? (q[0]-door.x)*(p[0]-door.x) < 0
      : (q[2]-door.z)*(p[2]-door.z) < 0;
    const align = !centred && straight > .08 && straight < .30 && Math.abs(shift) < .18 &&
      Math.abs(a[axis]-p[axis]) < .01 && Math.abs(c[axis]-p[axis]) < .01 &&
      cross(a) && cross(c) && Math.min(Math.hypot(a[0]-p[0],a[2]-p[2]),Math.hypot(c[0]-p[0],c[2]-p[2])) > 1.5;
    const available = align ? .86 : centred ? Math.max(straight,.70) : straight;
    if (available < room) {
      room = available;
      shiftX = align && axis === 0 ? shift : 0;
      shiftZ = align && axis === 2 ? shift : 0;
    }
  }
  return { room, shiftX, shiftZ };
}

// A placed arc: its first point, circle centre and signed radius.
type Bend = { start: number; x: number; z: number; turning: number; entry: number;
  draw: (entry: number, exit: number) => Vec3[] };

// A tangent arc keeps the radius nearly constant through an open bend.
// Bound both the distance from the drawn vertex and the room used on
// each straight, so adjacent arcs cannot consume each other's run-ups.
function openBends(path: Vec3[], scale: number, clear: (a: Vec3, b: Vec3) => boolean, sprint: boolean, checkpoint?: Vec3) {
  const result = [path[0]];
  let last: Bend | undefined;
  for (let i = 1; i < path.length - 1; i++) {
    const previous = last;
    last = undefined;
    const a = path[i-1], b = path[i], c = path[i+1];
    const left = Math.hypot(b[0]-a[0], b[2]-a[2]), right = Math.hypot(c[0]-b[0], c[2]-b[2]);
    const angle = turn(a,b,c);
    // On a retrace the usual inside tangent collapses to zero. Split
    // the two tracks around the bisector and meet at the drawn tip.
    // Keep both tangencies local so we never widen a distant doorway.
    const lane = sprint && angle >= 2.90 ? turnSpace(b,a,c) : undefined;
    if (lane && lane.room >= 2*scale && Math.min(left,right) >= 3*scale) {
      const {room: space, shiftX, shiftZ} = lane;
      // Limit the split between an outgoing stroke and its retrace.
      // A wide arc here turns a single pencil line into an extra loop.
      const byDoor = nearDoor(b);
      const inner = i > 1 && i < path.length-2;
      const widest = byDoor ? Math.min(.21,.8*scale) : inner ? Math.min(.19,.7*scale) : Math.min(.24,.92*scale);
      // A dash that starts or ends at rest has no neighbouring arc to
      // leave room for. Use the spare floor there, but only as much as
      // a short retrace needs to turn as wide as a long one.
      const spare = Math.min((i === 1 ? .6 : .44)*left, (i === path.length-2 ? .6 : .44)*right);
      const reach = Math.min(Math.max(.44*Math.min(left,right), Math.min(spare,widest/.28)), 3.6*scale, space);
      const x = (b[0]-a[0])/left + (b[0]-c[0])/right;
      const z = (b[2]-a[2])/left + (b[2]-c[2])/right;
      const length = Math.hypot(x,z), dx = x/length, dz = z/length;
      const side = Math.sign(dx*(c[2]-b[2])-dz*(c[0]-b[0])) || 1;
      // The trailing foot swings past the centre line on a tight turn.
      // Reserve space for the trim and the extended hind leg even if a
      // later detour reverses the lead. Keep doors and replay gates fixed.
      let tipX = b[0]+shiftX, tipZ = b[2]+shiftZ;
      if (inner && !byDoor && (!checkpoint || Math.hypot(b[0]-checkpoint[0],b[2]-checkpoint[2]) > .001)) {
        const room = PLAN_ROOMS.find(r => b[0]>r.left && b[0]<r.left+r.width && b[2]>r.top && b[2]<r.top+r.depth);
        if (room) {
          const margin = Math.min(.47,.12+1.25*scale);
          tipX = Math.max(room.left+margin, Math.min(tipX,room.left+room.width-margin));
          tipZ = Math.max(room.top+margin, Math.min(tipZ,room.top+room.depth-margin));
        }
      }
      const point = (u: number,v: number): Vec3 => [tipX+u*dx-side*v*dz,FLOOR_Y,tipZ+u*dz+side*v*dx];
      const back = reach*Math.sin(angle/2), width = reach*Math.cos(angle/2);
      const wide = Math.min(widest,back*.30);
      const compact = Math.min(.18,.68*scale,back*.28);
      const start = result.length;
      for (const radius of wide > compact ? [wide,compact] : [wide]) {
        // Advance the shifted circle by its sagitta to retain the tip.
        const shift = Math.hypot(shiftX,shiftZ);
        if (shift >= radius) continue;
        const lead = shift ? radius-Math.sqrt(radius*radius-shift*shift) : 0;
        const sweep = Math.atan2(width,radius-back-lead)-Math.acos(radius/Math.hypot(width,radius-back-lead));
        const steps = Math.ceil(sweep/.1);
        const arc = [point(-back,-width)];
        // Bound the smoothing pass on the incoming and outgoing straights.
        // Otherwise the first subdivision reaches back through the door.
        const guard = byDoor ? Math.min(.09, (Math.min(left,right)-reach)/2) : 0;
        if (guard > 0) arc.unshift(point(-back-guard*Math.sin(angle/2),-width-guard*Math.cos(angle/2)));
        for (let j=-steps;j<=steps;j++) {
          const t = sweep*j/steps;
          arc.push(point(radius*(Math.cos(t)-1)+lead,radius*Math.sin(t)));
        }
        arc.push(point(-back,width));
        if (guard > 0) arc.push(point(-back-guard*Math.sin(angle/2),width+guard*Math.cos(angle/2)));
        if (arc.every((p,j)=>clear(j ? arc[j-1] : result.at(-1)!,p)) && clear(arc.at(-1)!,c)) {
          result.push(...arc);
          break;
        }
      }
      if (result.length > start) continue;
    }
    if (angle < .35 || angle >= 2.90 || Math.min(left,right) < 3*scale) {
      result.push(b);
      continue;
    }
    const tangent = Math.tan(angle/2), cosine = Math.cos(angle/2);
    const inset = Math.min(.185,.72*scale);
    const available = .44*Math.min(left,right)/tangent;
    const dx = (b[0]-a[0])/left, dz = (b[2]-a[2])/left;
    const sign = Math.sign(dx*(c[2]-b[2])-dz*(c[0]-b[0]));
    const count = Math.ceil(angle/.09);
    // On a tight bend the cat can set up slightly outside the line.
    // Keep the apex at the same distance from the drawn vertex. At a
    // wall or a short approach fall back to the unshifted tangent.
    const margin = Math.min(.085, .32*scale);
    // Start the outside approach gradually before a right angle so the
    // cat carries a wider arc without cutting farther inside the vertex.
    // Both tangent lines move. Preserve the approach into a door even
    // when the apex itself is out in the room.
    const flowing = sprint && !nearDoor(a) && !nearDoor(b) && !nearDoor(c);
    const outside = flowing ? Math.min(.11, .42*scale, Math.max(0,angle-1.25)*.325)
      : Math.min(margin, Math.max(0,angle-1.5)*.5, Math.max(0,angle-1.1)*.075);
    const resultStart = result.length;
    // At a convex obstacle the inside of the corner can be unavailable.
    // Keep the arc outside both chords, checking the approach and exit too.
    const candidates = [[0, inset*cosine/(1-cosine)]];
    // Give up only as much of the outside line as the floor requires.
    if (outside > 0) for (const part of flowing ? [.25,.5,.75,1] : [1])
      candidates.unshift([part*outside, (inset*cosine+part*outside)/(1-cosine)]);
    // Two opposite bends share the straight between them. Their common
    // tangent crosses its middle, so each circle has to clear that point.
    const opposite = (p: Vec3, q: Vec3, r: Vec3) => turn(p,q,r) >= .35 &&
      sign*((q[0]-p[0])*(r[2]-q[2])-(q[2]-p[2])*(r[0]-q[0])) < 0;
    const crossings: number[] = [];
    if (i > 1 && opposite(path[i-2],a,b)) crossings.push(left);
    if (i+2 < path.length && opposite(b,c,path[i+2])) crossings.push(right);
    candidates.push([margin, Math.min(.75*margin/(1-cosine), available+margin)]);
    // A near retrace can carry the same radius as a full reversal.
    // Put the tip on the ink, then check both tangents and the entire
    // arc. Retain the compact alternatives beside walls and doorways.
    const retrace = (angle: number, entry: number, exit: number) =>
      angle >= 2.62 && angle < 2.90 && Math.min(entry,exit) >= 4*scale;
    if (flowing && retrace(angle,left,right)) {
      const radius = Math.min(.19,.7*scale);
      candidates.unshift([radius*(1-cosine),radius]);
    }
    // Reserve room on the shared straight for an opposite hairpin.
    // Overlapping circles have no common inside tangent. Without it
    // both arcs end in a kink that almost stops a sprint.
    const next = path[i+2];
    const setup = flowing && next && !nearDoor(next) && opposite(b,c,next)
      && retrace(turn(b,c,next),right,Math.hypot(next[0]-c[0],next[2]-c[2]));
    if (setup) candidates.unshift([0,Math.min(.44*right,inset*cosine/(1-cosine))]);
    // A replay must visit the drawn start in stride. Shift the circle
    // out by its sagitta so its apex passes through that checkpoint.
    // Keep the normal clearance tests and tighter fallback at a wall.
    if (checkpoint && sprint && Math.hypot(b[0]-checkpoint[0],b[2]-checkpoint[2]) < .001) {
      const radius = Math.min(1.25*scale, .18/(1-cosine), available/cosine);
      // Near a wall a centred arc may brush the trim. Keep the
      // checkpoint as close as possible by easing the arc inward.
      for (const inset of [.10,.06,.03,0])
        if (radius*(1-cosine) > inset) candidates.unshift([radius*(1-cosine)-inset, radius]);
    }
    for (const candidate of candidates) {
      const [shift, desired] = candidate;
      if (shift && desired-shift > available) continue;
      const radius = Math.min(3*scale, available+shift, desired);
      if (flowing && shift && candidate !== candidates.at(-1) && crossings.some(length => {
        const x = length/2-(radius-shift)*tangent;
        return x <= 0 || x*x < shift*(2*radius-shift)+(.5*scale)**2;
      })) continue;
      // A near reversal needs enough width for the shoulders and
      // room to bank. Retain the corner for a pivot if the arc won't fit.
      if (angle >= 2.62 && radius < .4 * scale) continue;
      // Shifting a circle outwards moves its tangent points too. Extend
      // the arc to meet each straight without a second braking corner.
      const extra = (length: number) => {
        if (!shift || !flowing) return 0;
        const x = length - (radius-shift)*tangent, y = radius-shift;
        return Math.atan2(x,y)-Math.acos(Math.min(1,radius/Math.hypot(x,y)));
      };
      const draw = (entry: number, exit: number) => Array.from({length: count+1}, (_,j): Vec3 => {
        const t = (angle+entry+exit)*j/count-entry, along = radius*Math.sin(t)-(radius-shift)*tangent;
        const side = sign*(radius*(1-Math.cos(t))-shift);
        return [b[0]+dx*along-dz*side, FLOOR_Y, b[2]+dz*along+dx*side];
      });
      const fits = (from: Vec3, arc: Vec3[]) => arc.every((p,j) => clear(j ? arc[j-1] : from,p)) && clear(arc[arc.length-1],c);
      const entry = extra(left), exit = extra(right), arc = draw(entry,exit);
      if (!fits(result.at(-1)!,arc)) continue;
      const back = (radius-shift)*tangent, across = sign*(radius-shift);
      const bend: Bend = { start: result.length, x: b[0]-dx*back-dz*across, z: b[2]-dz*back+dx*across,
        turning: sign*radius, entry, draw };
      result.push(...arc);
      if (flowing) last = bend;
      // Both arcs aim at the drawn corners, so their ends do not line up
      // across a short straight. That kink stops the cat between two bends.
      // Run along the tangent common to both circles instead.
      if (!flowing || !previous) break;
      const x = bend.x-previous.x, z = bend.z-previous.z;
      const separation = Math.hypot(x,z);
      if (separation <= Math.abs(previous.turning-bend.turning)) break;
      const swing = Math.asin((previous.turning-bend.turning)/separation) + Math.atan2(dx*z-dz*x,dx*x+dz*z);
      if (!(Math.abs(swing) < .8)) break;
      const joined = [...previous.draw(previous.entry,Math.sign(previous.turning)*swing), ...draw(-sign*swing,exit)];
      if (!fits(result[previous.start-1],joined)) break;
      result.splice(previous.start,result.length,...joined);
      bend.start = previous.start+joined.length-count-1;
      bend.entry = -sign*swing;
      break;
    }
    if (result.length === resultStart) result.push(b);
  }
  result.push(path.at(-1)!);
  return result;
}

// Subdivide only while the neighbouring segments can still be rounded.
export function smoothApartmentFloor(path: Vec3[], scale: number, clear: (a: Vec3, b: Vec3) => boolean) {
  if (path.length <= 2) return path;
  // Traffic diversions have already been checked against moving actors.
  return subdivideBends(openBends(path, scale, clear, false), scale, clear);
}

// Split after testing arcs, so only a real reversal gets a stop.
export function floorRuns(path: Vec3[], scale: number, clear: (a: Vec3, b: Vec3) => boolean, takeoff: boolean, checkpoint?: Vec3) {
  // A turn back through a door shares its lane with oncoming residents.
  // Keep the compact entry and exit on those strokes.
  const doorReturn = path.some((p,i) => i>0 && i+1<path.length && turn(path[i-1],p,path[i+1]) >= 2.90 && turnSpace(p,path[i-1],path[i+1]).room<2*scale);
  const rounded = openBends(path, scale, clear, !takeoff && !doorReturn, checkpoint);
  const runs: Vec3[][] = [];
  let from = 0;
  for (let i = 1; i < rounded.length; i++) {
    if (rounded[i + 1] && turn(rounded[i - 1], rounded[i], rounded[i + 1]) < 2.62) continue;
    runs.push(subdivideBends(rounded.slice(from, i + 1), scale, clear));
    from = i;
  }
  return runs;
}

function subdivideBends(result: Vec3[], scale: number, clear: (a: Vec3, b: Vec3) => boolean) {
  for (let pass = 0; pass < 5; pass++) result = soften(result, .75 * scale, clear);
  return result;
}
