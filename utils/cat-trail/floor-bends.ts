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

// A tangent arc keeps the radius nearly constant through an open bend.
// Bound both the distance from the drawn vertex and the room used on
// each straight, so adjacent arcs cannot consume each other's run-ups.
function openBends(path: Vec3[], scale: number, clear: (a: Vec3, b: Vec3) => boolean) {
  const result = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i-1], b = path[i], c = path[i+1];
    const left = Math.hypot(b[0]-a[0], b[2]-a[2]), right = Math.hypot(c[0]-b[0], c[2]-b[2]);
    const angle = turn(a,b,c);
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
    const outside = Math.min(margin, Math.max(0, angle-1.5)*.16);
    const resultStart = result.length;
    // At a convex obstacle the inside of the corner can be unavailable.
    // Keep the arc outside both chords, checking the approach and exit too.
    const candidates = [[0, inset*cosine/(1-cosine)]];
    if (outside > 0) candidates.unshift([outside, (inset*cosine+outside)/(1-cosine)]);
    candidates.push([margin, Math.min(.75*margin/(1-cosine), available+margin)]);
    for (const [shift, desired] of candidates) {
      if (shift && desired-shift > available) continue;
      const radius = Math.min(3*scale, available+shift, desired);
      // A near reversal needs enough width for the shoulders and
      // room to bank. Retain the corner for a pivot if the arc won't fit.
      if (angle >= 2.62 && radius < .4 * scale) continue;
      const arc: Vec3[] = [];
      for (let j=0; j<=count; j++) {
        const t = angle*j/count, along = radius*Math.sin(t)-(radius-shift)*tangent;
        const side = sign*(radius*(1-Math.cos(t))-shift);
        arc.push([b[0]+dx*along-dz*side, FLOOR_Y, b[2]+dz*along+dx*side]);
      }
      if (!arc.every((p,j) => clear(j ? arc[j-1] : result.at(-1)!,p)) || !clear(arc[count],c)) continue;
      result.push(...arc);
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
  return subdivideBends(openBends(path, scale, clear), scale, clear);
}

// Split after testing arcs, so only a real reversal gets a stop.
export function floorRuns(path: Vec3[], scale: number, clear: (a: Vec3, b: Vec3) => boolean) {
  const rounded = openBends(path, scale, clear);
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
