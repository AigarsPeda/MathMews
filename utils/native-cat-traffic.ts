import { fridgeStepPoint, type Scene } from '@/utils/household';
import type { Playback } from '@/utils/household-motion';
import type { Vec3 } from '@/utils/native-room-geometry';

export type PassageMap = { x: number; z: number; step: number; width: number; blocked: string };
export type CatPassage = {
  check: number;
  speed: number;
  delay: number;
  bend?: { start: number; peak: number; end: number; x: number; z: number };
};

function around(p: Vec3, t: number, bend: CatPassage['bend']): Vec3 {
  'worklet';
  if (!bend || t <= bend.start || t >= bend.end) return p;
  const u = t < bend.peak ? (t - bend.start) / (bend.peak - bend.start) : (bend.end - t) / (bend.end - bend.peak);
  const w = u * u * (3 - 2 * u);
  return [p[0] + bend.x * w, p[1], p[2] + bend.z * w];
}

function distance(p: Vec3, q: Vec3) {
  'worklet';
  return Math.hypot(p[0] - q[0], p[2] - q[2]);
}

// A local arc rejoins the same path with zero lateral speed. Keep both
// endpoints and leave the original trajectory intact on a blocked turn.
function bypass(sample: (time: number) => Vec3, start: number, end: number, residents: Vec3[], grid: PassageMap) {
  'worklet';
  let peak = start,
    gap = 0.73,
    obstacle: Vec3 | undefined;
  const points: Vec3[] = [];
  const span = Math.min(end - start, 3.2);
  if (span <= 0) return;
  const n = Math.ceil(span / 0.055);
  for (let i = 0; i <= n; i++) {
    const t = start + (span * i) / n;
    const p = sample(t);
    points.push(p);
    for (const q of residents) {
      const d = distance(p, q);
      if (d < gap) {
        obstacle = q;
        gap = d;
        peak = t;
      }
    }
  }
  if (!obstacle || peak - start < 0.27 || peak - start > 1.85 || end - peak < 0.35) return;
  const mid = sample(peak);
  const a = sample(peak - 0.22),
    b = sample(peak + 0.22);
  const length = distance(a, b);
  if (length < 0.04) return;
  const x = (b[2] - a[2]) / length,
    z = (a[0] - b[0]) / length;
  const side = (mid[0] - obstacle[0]) * x + (mid[2] - obstacle[2]) * z;
  const first = side < 0 ? -1 : 1;
  for (const sign of [first, -first]) {
    const amount = 0.84 * sign - side;
    const bend = { start, peak, end: Math.min(end, peak + 1.32), x: x * amount, z: z * amount };
    let safe = true;
    for (let i = 1; i <= n; i++) {
      const t = start + (span * i) / n;
      if (t >= bend.end) break;
      const p = around(points[i], t, bend);
      const col = Math.round((p[0] - grid.x) / grid.step);
      const k = Math.round((p[2] - grid.z) / grid.step) * grid.width + col;
      if (col < 0 || col >= grid.width || grid.blocked[k] !== '0' || residents.some((q) => distance(p, q) < 0.65)) {
        safe = false;
        break;
      }
    }
    if (safe) return bend;
  }
}

// Only retard the travel clock. Paws, breathing and turns still use real
// time. A walker already passing behind the cat must not hold it still.
export function catPassage(
  previous: CatPassage | undefined,
  sample: (time: number) => Vec3,
  elapsed: number,
  duration: number,
  dt: number,
  residents: Vec3[],
  grid: PassageMap
) {
  'worklet';
  let bend = previous?.bend,
    check = Math.max(0, (previous?.check ?? 0) - dt);
  if (bend && elapsed >= bend.end) bend = undefined;
  const p = around(sample(elapsed), elapsed, bend);
  if (!check && !bend) {
    if (residents.some((q) => distance(p, q) < 2.4)) bend = bypass(sample, elapsed, duration, residents, grid);
    check = 0.18;
  }
  const at = (t: number) => around(sample(Math.min(duration, t)), t, bend);
  let speed = Math.min(1, (previous?.speed ?? 1) + dt * 2.7);
  const next = at(elapsed + dt);
  const delay = previous?.delay ?? 0;
  for (let i = 0; i < residents.length; i++) {
    const q = residents[i];
    const d = distance(p, q);
    if (d > 1.55 || distance(next, q) >= d) continue;
    // Reservations are advisory. A new lane may be drawn over a
    // departing cat at the start of the next human errand.
    if (i >= 3 && (delay > 0.46 || distance(sample(0), q) < 0.86 || d < 0.67)) continue;
    if (distance(at(elapsed + 0.48), q) < 0.73 || d < 0.78) speed = Math.min(speed, Math.max(0, (d - 0.695) / 0.46));
  }
  if (speed < 0.04) speed = 0;
  const t = Math.min(duration, elapsed + dt * speed);
  return {
    state: { check, speed, bend, delay: speed < 0.25 ? delay + dt : Math.max(0, delay - dt * 0.3) },
    elapsed: t,
    position: at(t),
    ahead: at(t + 0.1),
    gaze: at(t + 0.35),
  };
}

// Reserve the next few steps too. A cat approaching a narrow passage
// should wait on its own side, not in the middle of the doorway.
export function residentLanes(scene: Scene, frame: Playback, points: Vec3[]) {
  'worklet';
  const lanes = [...points];
  for (const id of ['alex', 'mia', 'maple'] as const) {
    const actor = frame.actors[id],
      trip = scene.trips[id];
    let last = actor.position,
      remaining = 2.3;
    for (let i = actor.next; i < trip.path.length && remaining > 0; i++) {
      const end = trip.path[i],
        d = distance(last, end);
      if (d < 0.001) continue;
      for (let j = Math.min(0.4, d); j <= d + 0.001 && j <= remaining; j += 0.4) {
        lanes.push([last[0] + ((end[0] - last[0]) * j) / d, last[1], last[2] + ((end[2] - last[2]) * j) / d]);
      }
      remaining -= d;
      last = end;
    }
    if (!actor.elapsed && remaining > 0) lanes.push(last);
    if (id !== 'maple') {
      if (trip.errand?.spot || trip.sit || trip.errand?.night) lanes.push(trip.goal);
      const reach = fridgeStepPoint(trip);
      if (reach) lanes.push(reach);
      if (trip.sit && trip.support) lanes.push(trip.support);
      if (trip.errand?.nextJob?.spot) lanes.push(trip.errand.nextJob.spot.goal);
    }
  }
  return lanes;
}
