import { planCatJump } from '@/utils/cat-takeoff';
import { catFlightClear } from '@/utils/native-cat-clearance';
import { CAT_JUMP_TAKEOFF, CAT_LANDING_WALK_PHASE, catClimbArc, catPacedPath, catPathCosts, catWalkExitRate, catWalkTiming, roundCatPath, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { clearLine, isFree } from '@/utils/native-room-collisions';
import { FLOOR_Y, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';

const length = (path: Vec3[]) => path.reduce((sum, p, i) =>
  i ? sum + Math.hypot(...p.map((v, k) => v - path[i - 1][k])) : 0, 0);

type TakeoffOptions = {
  /** Floor line towards the landing, when it differs from the walked route. */
  travel?: Vec3[];
  /** How far before the end of that line to leave the floor, in rig units. */
  retreats?: number[];
  /** Extra clearance for the launch point and the solved flight. */
  clear?: (from: Vec3, arcHeight: number) => boolean;
};

/** Gather on the last running stride instead of stopping before a low climb.
 * Updates both legs and returns true. High climbs, reversals and cramped
 * approaches are left untouched, with their stationary takeoff. */
export function runningTakeoff(run: CatMotionLeg, hop: CatMotionLeg, world: NativeRoomWorld,
  { travel = run.path, retreats = [1.32, 1, .65, .3, 0], clear }: TakeoffOptions = {}): boolean {
  const scale = world.catScale;
  if (!run.trailLength || run.supportId || run.gait !== 'run' || run.animation || run.trailLength < 4 * scale ||
      hop.kind !== 'hop' || hop.turnDuration || !hop.launch || !hop.arcHeight || hop.overBackrest) return false;
  const [foot, top] = hop.path;
  const rise = top[1] - foot[1];
  if (Math.abs(foot[1] - FLOOR_Y) > .001 || rise <= 0 || rise > 2.10 * scale) return false;
  const roomy = { ...world, radius: world.radius + .16 * scale };
  // Move takeoff back along the existing straight to carry more speed.
  // Never skip a bend, cut through furniture or change the landing.
  for (const retreat of retreats) {
    let left = retreat * scale, j = travel.length - 1;
    while (j > 0 && left > 0) {
      const d = length([travel[j - 1], travel[j]]);
      if (left < d) break;
      left -= d;
      j--;
    }
    if (!j) continue;
    const a = travel[j - 1], b = travel[j];
    const t = left / Math.max(1e-8, length([a, b]));
    const candidate = b.map((v, k) => v + (a[k] - v) * t) as Vec3;
    // Give the last part of the stride and the flight the same tangent.
    // Stay on the planned line and recheck both swept volumes.
    let anchor = j - 1;
    while (anchor > 0 && length([travel[anchor], candidate]) < 2 * scale) anchor--;
    const start = travel[anchor], yaw = Math.atan2(top[0] - start[0], top[2] - start[2]);
    const span = Math.hypot(top[0] - candidate[0], top[2] - candidate[2]);
    const from: Vec3 = [top[0] - Math.sin(yaw) * span, FLOOR_Y, top[2] - Math.cos(yaw) * span];
    const onLine = (p: Vec3) => Math.abs((p[0] - start[0]) * Math.cos(yaw) - (p[2] - start[2]) * Math.sin(yaw)) <= .17 * scale;
    if (!onLine(candidate) || travel.slice(anchor + 1, j).some(p => !onLine(p)) || !clearLine(start, from, world)) continue;
    if (travel.slice(anchor + 1).some((q, i) => {
      const p = travel[anchor + i];
      return Math.cos(Math.atan2(q[0] - p[0], q[2] - p[2]) - yaw) <= .94;
    })) continue;
    const jump = planCatJump(from, top, hop.arcHeight, scale, { running: true, tight: true });
    if (!jump || !(clear?.(from, jump.arcHeight) ?? true) || !catFlightClear(from, top, jump.arcHeight, world, true)) continue;
    const speed = Math.hypot(jump.launch.velocity[0], jump.launch.velocity[2]) * jump.launch.scenePerMetre;
    const path = catPacedPath([...travel.slice(0, anchor + 1), from], scale, true);
    const target = speed / Math.min(2.25, 7.9 * scale);
    if (target > 1 || target < .45 || length(path) < 3 * scale) continue;
    const timing = catWalkTiming(path, scale, 'run', p => isFree(p, roomy), true, true, undefined, target);
    // Reject a run-up too short to accelerate or too narrow to take off.
    // A force-limited approach can take longer than cruise plus ramp.
    // Check the velocity actually reached on the retimed ground leg.
    const cost = catPathCosts(path, timing.paces).at(-1)!;
    const duration = timing.duration - timing.ramp / 2;
    const exitSpeed = catWalkExitRate(duration, timing.ramp) * cost / timing.paces.at(-1)!;
    if (Math.abs(speed / exitSpeed - 1) > .006) continue;
    // A late start can leave too little runway. Prepare the impulse for
    // the same checked flight from rest while still on the planning thread.
    const standing = planCatJump(from, top, jump.arcHeight, scale, {
      tight: true, maxFlight: jump.flightSeconds + 1e-9,
    });
    if (!standing || Math.abs(standing.flightSeconds - jump.flightSeconds) > 1e-8) continue;
    // catWalkTiming normally includes a half ramp at each end.
    Object.assign(run, timing, { path, trailLength: length(path), through: true, exitHeading: yaw,
      duration: duration + (run.turnDuration ?? 0) });
    const runningPush = jump.duration * CAT_JUMP_TAKEOFF;
    Object.assign(hop, jump, { path: [from, top], runningPush, standingLaunch: standing.launch,
      duration: jump.duration * (hop.landingWalk ? CAT_LANDING_WALK_PHASE : 1) - runningPush });
    return true;
  }
  return false;
}

/** Join running floor legs to the climbs that follow them on a planned route. */
export function linkRunningTakeoffs(legs: CatMotionLeg[], world: NativeRoomWorld): CatMotionLeg[] {
  const result = [...legs];
  for (let i = 1; i < result.length; i++) {
    const run = { ...result[i - 1] }, hop = { ...result[i] };
    if (run.kind !== 'walk' || run.gait !== 'run' || hop.kind !== 'hop') continue;
    run.trailLength ??= length(run.path);
    if (!runningTakeoff(run, hop, world)) continue;
    result[i - 1] = run;
    result[i] = hop;
  }
  return result;
}

/** Run straight up onto a low seat. Search outward from the direct bearing,
 * allowing one gentle bend, so the cat never circles to a standing spot.
 * Undefined keeps the ordinary approach and its separate jump. */
export function planRunningApproach(start: Vec3, seat: Vec3, world: NativeRoomWorld, supportId: string,
  clear: (from: Vec3, arcHeight: number) => boolean): CatMotionLeg[] | undefined {
  const scale = world.catScale, rise = seat[1] - FLOOR_Y;
  if (Math.abs(start[1] - FLOOR_Y) > .01 || rise <= .05 * scale || rise > 2.10 * scale) return;
  const direct = Math.atan2(seat[0] - start[0], seat[2] - start[2]);
  const lane = (a: Vec3, b: Vec3) => clearLine(a, b, world);
  for (let step = 0; step < 19; step++) {
    const yaw = direct + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * Math.PI / 18;
    const behind = (distance: number): Vec3 => [seat[0] - Math.sin(yaw) * distance, FLOOR_Y, seat[2] - Math.cos(yaw) * distance];
    for (const span of [3.3, 3.15, 3, 2.7, 2.4]) {
      const from = behind(span * scale), lead = behind((span + 2.7) * scale);
      const line = step ? [start, lead, from] : [start, from];
      if (length(line) < 4 * scale || step && length([start, lead]) < scale) continue;
      if (line.some((p, i) => i && !lane(line[i - 1], p))) continue;
      const path = roundCatPath(line, .6 * scale, lane);
      const base = catClimbArc(rise, scale);
      for (const arcHeight of [base, .7 * scale, scale]) {
        if (arcHeight < base) continue;
        const jump = planCatJump(from, seat, arcHeight, scale, { running: true, tight: true });
        if (!jump) continue;
        const run: CatMotionLeg = { kind: 'walk', path, duration: 0, gait: 'run', trailLength: length(path) };
        const hop: CatMotionLeg = { kind: 'hop', animation: 'jumpOn', supportId, path: [from, seat], ...jump };
        if (runningTakeoff(run, hop, world, { retreats: [0], clear })) return [run, hop];
      }
    }
  }
}
