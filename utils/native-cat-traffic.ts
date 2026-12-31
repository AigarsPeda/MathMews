import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { apartmentClearance, apartmentFlightClear } from '@/utils/apartment-route';
import { APARTMENT_DOORS, apartmentOffset, translated } from '@/utils/apartment-world';
import { climbPair, paceTrailLaunches, shellLandingClear } from '@/utils/cat-trail/climb';
import { trailMap, turnOnLanding } from '@/utils/cat-trail/drawn-trail';
import { chairPassages } from '@/utils/cat-trail/underpass';
import { smoothApartmentFloor } from '@/utils/cat-trail/floor-bends';
import { sofaBackSteps } from '@/utils/cat-trail/ledge';
import { catFloorFree, catFloorRoute, fridgeStepPoint, type Floor, type Scene } from '@/utils/household';
import type { Playback } from '@/utils/household-motion';
import { turnDuration } from '@/utils/household-steps';
import { catTopWalkClear, type CatTraversalLink } from '@/utils/native-cat-clearance';
import { catMotionSample, catMotionTiming, catPacedPath, roundCatPath, catPathCosts, catPathPoint, catTravelProgress, catWalkExitRate, catWalkTiming, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { catLandingPoints } from '@/utils/native-cat-shortcuts';
import { catTurnDuration } from '@/utils/native-cat-turn';
import { clearLine, isFree } from '@/utils/native-room-collisions';
import { FLOOR_Y, type NativeRoomWorld, type NativeTravel, type Vec3 } from '@/utils/native-room-geometry';
import { catRouteLinks, pathLength, searchFloor } from '@/utils/native-room-navigation';

export type PassageMap = { x: number; z: number; step: number; width: number; blocked: string };
export type CatPassage = {
  check: number;
  speed: number;
  delay: number;
  // Seconds in the current stop. Unlike delay it starts again once the cat
  // is really moving, so several short waits never add up to a refusal.
  held?: number;
  bend?: { start: number; peak: number; end: number; x: number; z: number };
};

// Longer than the ten seconds after which residents treat a waiting cat as
// settled and plan around it, so a mutual wait resolves before the trail ends.
export const TRAIL_PATIENCE = 15;
// Look through a planted turn and the following approach to takeoff.
export const TRAIL_LOOKAHEAD = 2.15;

// Keep a sitter from booking the same support. A linked run onto a seat
// has no separate preparation or jump step.
export function catReservedLanding(travel?: NativeTravel) {
  if (!travel?.awaitCompletion || travel.blocked) return;
  // A trail can continue past a shared cushion. Book that first
  // landing before a walker commits to sitting down during the jump.
  const perch = travel.apartment && travel.legs?.find(leg =>
    leg.kind === 'hop' && leg.path[1][1] > FLOOR_Y + .1);
  return travel.prepareJump?.target ?? (perch ? perch.path[1] : undefined) ??
    (travel.jump || travel.legs?.at(-1)?.runningPush ? travel.path.at(-1) : undefined);
}

function arcPoint(p: Vec3, t: number, bend: CatPassage['bend']): Vec3 {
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
      const p = arcPoint(points[i], t, bend);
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

// Only the next one or two steps are imminent. A long reservation
// across the room must not bring the cat to a stop before a walker arrives.
function imminent(q: Vec3, lanes: Vec3[]) {
  'worklet';
  for (let j = 0; j < 3; j++) if (distance(q, lanes[j]) < .9) return true;
  return false;
}

// Only a previously swept door pass can use the narrower gap. A step
// by that resident invalidates it, even before a new route is ready.
const DOOR_PASS_GAP = .615;

// Only wait for an oncoming step that uses the opening. A resident
// already inside and heading away leaves the side aisle free for a turn.
export function enteringTrailDoor(here: Vec3, resident: Vec3, next: Vec3) {
  return APARTMENT_DOORS.some(door => distance(here, door) < 2.4 &&
    (distance(resident, door) < 1 || distance(next, door) < distance(resident, door)));
}

export function nearTrailDoor(p: Vec3) {
  'worklet';
  return APARTMENT_DOORS.some(door => distance(p,door) < 2.4);
}

// Filament captures helpers when the calling worklet is created. Keep
// residentsAt above both doorwayPace and trailMeeting.
// Residents walk their reserved steps at about this pace, in m/s. People
// are a little slower once underway, which leaves some room ahead of them.
const RESIDENT_PACE = .95;
const RESIDENT_ACCELERATION = 2.4;
// Ends one walker's steps in residentLanes. Out of reach of every check.
// The rest is not a place, but the seconds that walker loses first and
// the pace after that, or another LANE_END for the usual pace.
const LANE_END = 1e6;

// Only the points after the last lane separator are actual destinations.
// A reader can still be several steps from the cushion when the cat
// chooses a run-up. Keep the standing place and seat clear together.
export function landingReservations(lanes: Vec3[], goal: Vec3) {
  // Shared worklet arrays may expose indexed access only.
  let end = lanes.length - 1;
  while (end >= 3 && lanes[end][0] !== LANE_END) end--;
  const places: Vec3[] = [];
  if (end >= 3) for (let i = end + 1; i < lanes.length; i++) {
    if (distance(lanes[i], goal) < 1.4) places.push(lanes[i]);
  }
  return places;
}

// Where each resident will be in a moment if they keep walking.
export function residentsAt(lanes: Vec3[], seconds: number) {
  'worklet';
  const result: Vec3[] = [];
  let i = 3;
  for (let j = 0; j < 3; j++) {
    let at = lanes[j], last = at, end = i;
    while (end < lanes.length && lanes[end][0] !== LANE_END) end++;
    const [, lost, pace] = lanes[end] ?? [LANE_END, 0, LANE_END];
    let left = Math.max(0, seconds - lost) * (pace < LANE_END ? pace : RESIDENT_PACE);
    for (; i < lanes.length && lanes[i][0] !== LANE_END; i++) {
      const next = lanes[i], d = distance(last, next);
      if (left > 0 && d > .001) {
        const f = Math.min(1, left / d);
        at = [last[0] + (next[0] - last[0]) * f, next[1], last[2] + (next[2] - last[2]) * f];
      }
      left -= d;
      last = next;
    }
    i++;
    result.push(at);
  }
  return result;
}

// Two bodies aimed through the same jamb can seal it from opposite
// sides. Keep room for the incoming stride before entering the opening.
// Release as soon as the walker passes, turns away or stops reserving it.
function doorwayPace(here: Vec3, ahead: Vec3, lanes: Vec3[]) {
  'worklet';
  if (!nearTrailDoor(here)) return 1;
  const future = residentsAt(lanes,1.3);
  let pace = 1;
  for (let i=0; i<3; i++) {
    const q = future[i], actor = lanes[i];
    const d = distance(here,actor), len = distance(actor,q);
    if (d > 4.5 || len < .47 || distance(ahead,actor) >= d) continue;
    // Once both are clear of the opening, return control to the normal
    // passing planner. A doorway behind the walker needs no reservation.
    if (!APARTMENT_DOORS.some(g => distance(here,g) < 2.4 && distance(g,actor) < 2.4 &&
        (here[0]-g[0])*(actor[0]-g[0]) + (here[2]-g[2])*(actor[2]-g[2]) < 0)) continue;
    const x = (q[0]-actor[0])/len, z = (q[2]-actor[2])/len;
    const along = (here[0]-actor[0])*x + (here[2]-actor[2])*z;
    if (along <= .1) continue;
    const side = Math.abs((here[0]-actor[0])*z - (here[2]-actor[2])*x);
    const next = Math.abs((ahead[0]-actor[0])*z - (ahead[2]-actor[2])*x);
    if (next <= side || side < .74) pace = Math.min(pace,Math.max(.1,(side-.72)/.72));
  }
  return pace;
}

function passGap(q: Vec3, beside?: Vec3) {
  'worklet';
  return beside && distance(q, beside) < .003 ? DOOR_PASS_GAP - .008 : .73;
}

function passagePace(previous: CatPassage | undefined, at: (t: number) => Vec3,
  elapsed: number, dt: number, residents: Vec3[], limit = 1, trail = false, beside?: Vec3, count = residents.length) {
  'worklet';
  let speed = limit;
  const p = at(elapsed);
  const next = at(elapsed + dt);
  const delay = previous?.delay ?? 0;
  for (let i = 0; i < count; i++) {
    const q = residents[i];
    const d = distance(p, q);
    if (d > (trail ? 2.2 : 1.55) || distance(next, q) >= d) continue;
    // Reservations are advisory. A new lane may be drawn over a
    // departing cat at the start of the next human errand.
    if (i >= 3 && (delay > 0.46 || distance(at(0), q) < 0.86 || d < 0.67 || trail && !imminent(q, residents))) continue;
    // Match the planner's swept gap on a tangent pass. Looking only at
    // the current distance makes the cat creep beside a stationary dog.
    const gap = passGap(q, beside);
    if (distance(at(elapsed + .48), q) < gap || d < (trail ? gap : .78) ||
        trail && (distance(next,q) < gap || distance(at(elapsed + .12),q) < gap ||
          distance(at(elapsed + .24),q) < gap || distance(at(elapsed + .36),q) < gap)) {
      const braking = trail ? Math.max(.46, distance(p,next)**2 / Math.max(1e-6,12*dt*dt)) : .46;
      // Following a blocked lane at a fraction of a stride can keep the
      // moving join out of reach. Plant while there is still space for a
      // new approach. A predicted lane alone never forces this stop.
      // At the finish there is no bypass. Leave the last step available
      // for the original destination as soon as the occupant moves off.
      const boxed = trail && i < 3 && !beside && delay >= .46 && d < .82 && (previous?.speed ?? 1) < .25 &&
        distance(p, at(elapsed + 1.25)) > 1;
      speed = boxed ? 0 : Math.min(speed, Math.max(0, (d - .695) / braking));
    }
  }
  if (trail && speed < (previous?.speed ?? 1)) {
    // Limit braking in metres per second, including when a predicted
    // crossing suddenly enters the next stride. Never spend the final
    // clearance margin to smooth an emergency stop.
    const velocity = distance(p,next)/Math.max(.001,dt);
    const eased = Math.max(speed,(previous?.speed ?? 1)-dt*6/Math.max(.5,velocity));
    const candidate = at(elapsed+dt*eased);
    let safe = true;
    for (let i=0; i<Math.min(3,residents.length); i++) {
      const gap = distance(candidate,residents[i]);
      if (gap < .68 && gap < distance(p,residents[i])) { safe=false; break; }
    }
    if (safe) speed=eased;
  }
  // Snap a braking target to rest before applying the recovery ramp.
  // At 120 FPS the first released step is itself smaller than 0.04.
  const recovery = trail ? Math.min(2.7, 5 * dt / Math.max(.001, distance(p,next))) : 2.7;
  speed = speed < 0.04 ? 0 : Math.min(speed, (previous?.speed ?? 1) + dt * recovery);
  const held = previous?.held ?? 0;
  return { speed, delay: speed < 0.25 ? delay + dt : Math.max(0, delay - dt * 0.3),
    held: speed === 0 ? held + dt : speed < 0.25 ? held : 0 };
}

// Sweep a jump against people and the dog, plus the next steps of anyone
// close to it. Someone sharing a sofa may sit nearer to a raised landing
// than a walker may stand to the floor end. Leaving a neighbour is fine.
export function flightBlocked(from: Vec3, to: Vec3, residents: Vec3[], delay?: number) {
  'worklet';
  const dx = to[0] - from[0], dz = to[2] - from[2];
  const a = from[1] > FLOOR_Y + 0.1 ? 1 : 0, b = to[1] > FLOOR_Y + 0.1 ? 1 : 0;
  // Reservations are advisory here too. Their owner may be waiting for us.
  const count = delay === undefined || delay < 1.2 ? residents.length : Math.min(3, residents.length);
  for (let i = 0; i < count; i++) {
    const q = residents[i];
    const x = q[0] - from[0], z = q[2] - from[2];
    const t = Math.max(0, Math.min(1, (x * dx + z * dz) / Math.max(1e-8, dx * dx + dz * dz)));
    const d = Math.hypot(x - dx * t, z - dz * t);
    if (d >= 0.73 - 0.23 * (a + (b - a) * t) || d > Math.hypot(x, z) - 0.02) continue;
    if (delay === undefined || i < 3 || imminent(q, residents)) return true;
  }
  return false;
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
  const p = arcPoint(sample(elapsed), elapsed, bend);
  if (!check && !bend) {
    if (residents.some((q) => distance(p, q) < 2.4)) bend = bypass(sample, elapsed, duration, residents, grid);
    check = 0.18;
  }
  const at = (t: number) => arcPoint(sample(Math.min(duration, t)), t, bend);
  const state = passagePace(previous, at, elapsed, dt, residents);
  const t = Math.min(duration, elapsed + dt * state.speed);
  return {
    state: { ...state, check, bend },
    elapsed: t,
    position: at(t),
    ahead: at(t + 0.1),
    gaze: at(t + 0.35),
  };
}

// A reserved step says where a walker is going, not when they get there.
// Compare the cat at full stride with every resident at the same moment.
function clearsWalkers(at: (t: number) => Vec3, elapsed: number, lanes: Vec3[], spare: number, beside?: Vec3) {
  'worklet';
  for (let lead = .14; lead < 1.3; lead += .14) {
    const p = at(elapsed + lead), next = residentsAt(lanes, lead);
    for (let j = 0; j < 3; j++) {
      // The spare covers an uncertain pace. Someone who is still turning
      // or standing at that moment only needs the ordinary clearance.
      const margin = distance(next[j], lanes[j]) > .001 ? spare : 0;
      if (distance(p, next[j]) < passGap(next[j], beside) + margin) return false;
    }
  }
  return true;
}

// A resident turning in place can reserve the far side of the aisle
// a full second before taking the first step. Only consider a nearby
// person with an actual step in the forecast.
function delayedCrossing(here: Vec3, lanes: Vec3[]) {
  'worklet';
  let owner = 0, first = 3;
  for (let i=3; i<lanes.length && owner<2; i++) {
    if (lanes[i][0] !== LANE_END) continue;
    if (i>first && lanes[i][1]>.6 && distance(here,lanes[owner])<2.6) return true;
    first = i+1;
    owner++;
  }
  return false;
}

// On a continuing run, make room to overtake a slower resident travelling
// the same way. Keep rolling if the resident is already crossing out.
function followingResident(here: Vec3, ahead: Vec3, lanes: Vec3[]) {
  'worklet';
  const next = residentsAt(lanes, .55);
  const dx = ahead[0] - here[0], dz = ahead[2] - here[2];
  const threshold = .65 * Math.hypot(dx, dz);
  for (let i = 0; i < 3; i++) {
    const q = lanes[i], p = next[i];
    if (distance(here, q) >= 1.2) continue;
    const u = p[0] - q[0], v = p[2] - q[2], step = Math.hypot(u, v);
    if (step > .15 && dx*u + dz*v > threshold*step) return true;
  }
  return false;
}

// Keep the checked tangent and landing. Only the floor clock may yield,
// and only until the first frame of the shared hind-leg push.
export function catRunPassage(previous: CatPassage | undefined, legs: CatMotionLeg[], elapsed: number,
  dt: number, residents: Vec3[], scenePoint: (p: Vec3) => Vec3, position?: Vec3, trail = false): CatPassage | undefined {
  'worklet';
  let i = 0;
  while (i < legs.length && elapsed >= legs[i].duration) elapsed -= legs[i++].duration;
  const run = legs[i], hop = legs[i + 1];
  if (trail && run?.kind === 'walk' && run.supportId && (!run.animation || run.animation === 'crawl')) {
    // A landing can be clear while the next step along the same shelf
    // leads into a sitter. Hold on the support until that step opens.
    const delay = previous?.delay ?? 0;
    if (run.animation === 'crawl' && elapsed - (run.turnDuration ?? 0) > .07) return;
    if (elapsed < (run.turnDuration ?? 0) || !flightBlocked(scenePoint(position ?? run.path[0]),
        scenePoint(run.path[run.path.length - 1]), residents, delay)) return;
    return { check: 0, speed: 0, delay: delay + dt, held: (previous?.held ?? 0) + dt };
  }
  if (trail && run?.kind === 'hop') {
    // The paws are still planted in the first frames of the gather. Hold
    // there, also on a sofa, and release at full rate into the same flight.
    const gather = elapsed - (run.turnDuration ?? 0);
    const delay = previous?.delay ?? 0;
    if (run.runningPush || gather > .07) return;
    const end = scenePoint(run.path[run.path.length - 1]);
    if (!flightBlocked(scenePoint(run.path[0]), end, residents, delay) &&
        !(run.stepTo && flightBlocked(end, scenePoint(run.stepTo), residents, delay))) return;
    return { check: 0, speed: 0, delay: delay + dt, held: (previous?.held ?? 0) + dt };
  }
  if (run?.kind !== 'walk' || run.supportId || run.animation) return;
  const push = hop?.kind === 'hop' ? hop.runningPush : undefined;
  if (!run.trailLength && !(run.gait === 'run' && push)) return;
  const untilPush = run.duration - (push ?? 0) - elapsed;
  const turn = run.turnDuration ?? 0;
  if (untilPush <= 0 || elapsed < turn) return;
  // Skip sampling the run when all occupied and reserved lanes are far away.
  if (position && !push && (!previous || previous.speed === 1 && !previous.delay)) {
    const here = scenePoint(position);
    let near = false;
    for (let j = 0; j < residents.length; j++) {
      if (distance(here, residents[j]) < 2.6) { near = true; break; }
    }
    if (!near) return;
  }
  const duration = run.duration - turn;
  const costs = run.costs ?? catPathCosts(run.path, run.paces);
  // Match catMotionSample's braking ramp on floor trails. Using the
  // through-stride rate here puts traffic behind the cat on long runs.
  const exit = run.through ? catWalkExitRate(duration, run.ramp, run.initialRate) : 0;
  const at = (t: number) => scenePoint(catPathPoint(run.path,
    catTravelProgress(t, duration, run.ramp, run.initialRate, exit), run.paces, costs));
  let limit = trail && residents.length > 3 && !push
    ? doorwayPace(at(elapsed-turn), at(elapsed-turn+.36), residents) : 1;
  // Braking always checks the residents' bodies. Only their reserved
  // steps can be left out.
  // Filament shares indexed lanes without Array methods. Bound the
  // scan instead of copying the three live positions on each frame.
  let occupiedCount = residents.length;
  if (!push && residents.length > 3 && (previous?.delay ?? 0) < 1.2) {
    const here = at(elapsed - turn), ahead = at(elapsed - turn + .55);
    // A moving floor detour already has a checked entry speed and
    // tangent. Braking on it can put the cat back in the walker's way.
    // Keep normal right of way near a takeoff and from rest.
    if (trail && !run.initialRate && hop?.kind !== 'hop' && (previous?.speed ?? 1) > .6 &&
        delayedCrossing(here, residents) && !nearTrailDoor(here) &&
        clearsWalkers(at, elapsed-turn, residents, .04, run.passBeside)) {
      // Cross before the first step only if the entire pass is clear.
      // Still sweep the three current bodies every frame.
      occupiedCount = 3;
    }
    if (trail && run.initialRate && (!hop || untilPush > 1.6)) {
      const pace = previous?.speed ?? 1;
      if (pace > .95 && clearsWalkers(at, elapsed - turn, residents, .04, run.passBeside)) {
        occupiedCount = 3;
      } else if (hop?.kind !== 'hop' && pace < .35 && !run.passBeside && !nearTrailDoor(here) &&
          distance(here, at(elapsed - turn + 1.25)) > 1 &&
          (distance(here, residents[0]) < 1.2 || distance(here, residents[1]) < 1.2 || distance(here, residents[2]) < 1.2) &&
          (!hop || followingResident(here, ahead, residents)) &&
          !clearsWalkers(at, elapsed - turn, residents, 0)) {
        // Leave room to turn on a floor route. A jump approach has
        // its own brake below, with the landing and takeoff in view.
        limit = 0;
      }
    }
    // Slow down for a crossing. Leave a moving join available unless
    // the next takeoff itself will be occupied.
    for (let j = 3; j < occupiedCount; j++) {
      const d = distance(here, residents[j]);
      if (d > .86 && distance(ahead, residents[j]) < .7 && (!trail || imminent(residents[j], residents)))
        limit = Math.min(limit, Math.max(trail ? .28 : 0, (d - 1) / 1.1));
    }
    // Plant early enough to turn into a different run-up. Expire this
    // forecast if the walker changes course or never takes that step.
    const pace = previous?.speed ?? 1;
    if (trail && hop?.kind === 'hop' && untilPush < 1.6 && pace < .95 && (previous?.delay ?? 0) < .95) {
      const start = scenePoint(hop.path[0]);
      // Easing off for a stride and running on can still meet the walker
      // at the takeoff. Until the cat has nearly stopped, look only as far
      // ahead as it needs to get there: the time to regain its pace and the
      // planted start of the gather included.
      const slow = pace < .45, clearance = slow ? .75 : .73;
      const ahead = slow ? 1.3 : untilPush + (1 - pace) ** 2 / 4 + .07;
      if (residentsAt(residents, ahead).some(q => distance(q, start) < clearance)) limit = 0;
    }
  }
  if (push && untilPush < .6) {
    // The final stride and flight share a straight bearing. Check the
    // whole corridor against occupants, leaving room to regain speed.
    const start = at(duration - push), end = scenePoint(hop.path[1]);
    if (trail && (flightBlocked(start, end, residents, previous?.delay ?? 0) ||
        hop.stepTo && flightBlocked(end, scenePoint(hop.stepTo), residents, previous?.delay ?? 0))) limit = Math.max(0, (untilPush - .22) / .38);
    const dx = end[0] - start[0], dz = end[2] - start[2];
    for (let j = 0; !trail && j < Math.min(3, residents.length); j++) {
      const x = residents[j][0] - start[0], z = residents[j][2] - start[2];
      const t = Math.max(0, Math.min(1, (x * dx + z * dz) / Math.max(1e-8, dx * dx + dz * dz)));
      if (Math.hypot(x - dx * t, z - dz * t) < .73) limit = Math.max(0, (untilPush - .22) / .38);
    }
  }
  return { check: 0, ...passagePace(previous, at, elapsed - turn, dt, residents, limit, trail, run.passBeside, occupiedCount) };
}

// Metres at the end of a floor leg that still follow the drawn stroke.
// Everything before it only led around a resident. Measured from the end,
// so it stays correct as the cat runs on or another detour replaces the start.
type TrailLeg = CatMotionLeg & { drawn?: number };
const floorRun = (leg?: CatMotionLeg) => leg?.kind === 'walk' && !!leg.trailLength && !leg.supportId && !leg.animation;
const bearing = (a: Vec3, b: Vec3) => Math.atan2(b[0] - a[0], b[2] - a[2]);

// Fit the replacement approach to the launch speed of the planned jump.
// Undefined if the cat can no longer reach that speed on this path.
function launchTiming(path: Vec3[], hop: CatMotionLeg, scale: number) {
  if (!hop.launch) return;
  const { velocity, scenePerMetre } = hop.launch;
  const speed = Math.hypot(velocity[0], velocity[2]) * scenePerMetre;
  const target = speed / Math.min(2.25, 7.9 * scale);
  if (target > 1 || pathLength(path) < 3 * scale) return;
  const timing = catWalkTiming(path, scale, 'run', undefined, true, true, undefined, target);
  const duration = timing.duration - timing.ramp / 2;
  const costs = catPathCosts(path, timing.paces);
  const exit = catWalkExitRate(duration, timing.ramp) * costs[costs.length - 1] / timing.paces[timing.paces.length - 1];
  if (Math.abs(speed / exit - 1) < .006) return { ...timing, duration };
}

const turnBetween = (from: number, to: number) => Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

// A common grid lets two flights share a new contact, or connect through
// a checked walk. Keep all feasible links until the floor search ranks them.
const coordinates = Array.from({ length: 25 }, (_, i) => (i - 12) * .18);
// Only geometry and the launch impulse are stable. A new scene loses the
// cache, and each retry still sweeps the flight against the live occupants.
const jumpGrids = new WeakMap<NativeRoomWorld, Map<string, (CatTraversalLink[] | null)[]>>();
function otherJumps(hop: CatMotionLeg, world: NativeRoomWorld,
  open: (from: Vec3, to: Vec3) => boolean, standing: (p: Vec3) => boolean) {
  const a = hop.path[0], b = hop.path[hop.path.length - 1], scale = world.catScale;
  const climb = b[1] > a[1], top = climb ? b : a;
  const support = world.objects.find(o => o.instanceId === hop.supportId);
  const links: CatTraversalLink[] = [];
  if (!support || Math.min(a[1], b[1]) > FLOOR_Y + .01 || top[1] <= FLOOR_Y + .01) return links;
  let grids = jumpGrids.get(world);
  if (!grids) jumpGrids.set(world, grids = new Map());
  const key = support.instanceId + ':' + top.join(',');
  let grid = grids.get(key);
  if (!grid) {
    if (grids.size >= 4) grids.clear();
    grids.set(key, grid = []);
  }
  let cell = -1;
  for (const x of coordinates) for (const z of coordinates) {
    cell++;
    // A cached geometric failure cannot become a landing when people move.
    // Every viable arc still needs the live standing and flight checks.
    if (grid[cell] === null) continue;
    const spot: Vec3 = [x, FLOOR_Y, z];
    if (distance(top, spot) > 6.35 * scale || !standing(spot) ||
        !(climb ? open(spot, top) : open(top, spot)) ||
        climb && !shellLandingClear(support, top, scale, spot)) continue;
    if (grid[cell] === undefined) grid[cell] = climbPair(world, spot, top, support.instanceId) ?? null;
    const pair = grid[cell];
    if (pair) links.push(pair[climb ? 0 : 1]);
  }
  return links;
}

// Turn on the planted feet when a leg no longer leaves along the bearing
// the cat arrives on. A linked jump gets the same pivot from rest.
function pivotFrom(heading: number, leg: CatMotionLeg): CatMotionLeg {
  const angle = turnBetween(heading, bearing(leg.path[0], leg.path[leg.kind === 'hop' ? leg.path.length - 1 : 1]));
  const pivot = angle > (leg.kind === 'hop' ? .05 : Math.PI / 4) ? catTurnDuration(angle) : 0;
  return { ...leg, turnDuration: pivot || undefined, duration: leg.duration - (leg.turnDuration ?? 0) + pivot };
}

// Seconds until the trail meets a resident, or undefined. Compare both at
// the same moment, so a dog walking up to a takeoff counts before it gets
// there and one about to leave the line does not. The worklet only samples
// the next stride or two. Searches stay off the render thread.
export function trailMeeting(legs: CatMotionLeg[], elapsed: number, lanes: Vec3[], scene: (p: Vec3) => Vec3, delay = 0, horizon = TRAIL_LOOKAHEAD) {
  'worklet';
  let step = catMotionTiming(legs, elapsed);
  // Look past the catch while the jump is committed. A resident a stride
  // beyond the pad can otherwise force a stop and a full reversal before
  // the JS planner even receives its first floor sample.
  if (step.leg.animation === 'jumpOff' && step.leg.duration - step.remaining <= .65 && legs[step.index + 1]?.trailLength) {
    const until = step.leg.duration - step.remaining + .001;
    delay += until;
    horizon = Math.min(horizon, 1.15);
    step = catMotionTiming(legs, elapsed + until);
  }
  const { leg, turning, actionTime, actionDuration, index } = step;
  const hop = legs[index + 1];
  if (turning || leg.kind !== 'walk' || !leg.trailLength || leg.animation || leg.supportId ||
      actionDuration - actionTime < .32 + (hop?.runningPush ?? 0)) return;
  const left = actionDuration - actionTime;
  const takeoff = hop?.kind === 'hop' && left < TRAIL_LOOKAHEAD &&
    flightBlocked(scene(hop.path[0]), scene(hop.path[1]), residentsAt(lanes, delay + left), 1.2);
  const exit = leg.through ? catWalkExitRate(actionDuration, leg.ramp, leg.initialRate) : 0;
  const costs = leg.costs ?? catPathCosts(leg.path, leg.paces);
  for (let lead = .32; lead < horizon; lead += .14) {
    const t = actionTime + lead;
    const at = scene(catPathPoint(leg.path, catTravelProgress(t, actionDuration, leg.ramp, leg.initialRate, exit), leg.paces, costs));
    const residents = residentsAt(lanes, delay + lead);
    for (let j = 0; j < 3; j++) if (distance(at, residents[j]) < passGap(residents[j], leg.passBeside)) return lead;
    if (t >= actionDuration) break;
  }
  return takeoff ? left : undefined;
}

export function trailConflict(legs: CatMotionLeg[], elapsed: number, lanes: Vec3[], scene: (p: Vec3) => Vec3, lead = .16) {
  'worklet';
  // A slow solver may need another attempt before the last safe
  // footfall. Keep the usual range when its result fits in one stride.
  return trailMeeting(legs, elapsed, lanes, scene, 0, TRAIL_LOOKAHEAD + Math.max(0, lead - .16) * 2) !== undefined;
}

// The dog reads the cat's course as a straight line and steps aside if it
// comes this close. See `headOn` in household-motion.
const DOG_SIDESTEP = .76;

// True if the route runs straight at the dog before it bends away. She then
// leaves the line in her forecast, often into the gap the cat is aiming for.
function drawsSidestep(legs: CatMotionLeg[], lanes: Vec3[], scene: (p: Vec3) => Vec3, delay: number) {
  const step = .06;
  let cat = scene(catMotionSample(legs, 0).position), dog = residentsAt(lanes, delay)[2];
  for (let t = step; t < TRAIL_LOOKAHEAD; t += step) {
    const sample = catMotionSample(legs, t);
    if (!floorRun(legs[sample.index])) break;
    const nextCat = scene(sample.position), nextDog = residentsAt(lanes, delay + t)[2];
    const vx = (nextCat[0] - cat[0]) / step, vz = (nextCat[2] - cat[2]) / step;
    const ux = (nextDog[0] - dog[0]) / step, uz = (nextDog[2] - dog[2]) / step;
    const x = dog[0] - cat[0], z = dog[2] - cat[2], pace = Math.hypot(ux, uz);
    if (pace > .3 && Math.hypot(x, z) < 3.7 && ux * vx + uz * vz < -1.5 * pace) {
      const rx = ux - vx, rz = uz - vz;
      const meet = Math.max(0, Math.min(1.5, -(x * rx + z * rz) / (rx * rx + rz * rz)));
      if (Math.hypot(x + rx * meet, z + rz * meet) < DOG_SIDESTEP) return true;
    }
    cat = nextCat;
    dog = nextDog;
  }
  return false;
}

const strideSample = .02;
// Ignore speculative steps close to a stationary cat. The swept
// collision check still uses the residents' actual positions.
const STEP_TAKEN = .65;

// A resident can move during the search. Accept a moving floor join
// only if the new position still clears the entire next approach.
export function clearsMovedResident(run: CatMotionLeg, q: Vec3) {
  'worklet';
  if (run.kind !== 'walk' || run.animation || run.supportId || !run.trailLength) return false;
  for (let i=1; i<run.path.length; i++) {
    const a=run.path[i-1], b=run.path[i], dx=b[0]-a[0], dz=b[2]-a[2];
    const x=q[0]-a[0], z=q[2]-a[2];
    const t=Math.max(0, Math.min(1, (x*dx+z*dz)/Math.max(1e-8, dx*dx+dz*dz)));
    if (Math.hypot(x-dx*t,z-dz*t)<.73) return false;
  }
  return true;
}

// Plan at a future footfall. A late reply cannot rewind the cat, and
// a sharp reversal still needs a planted pivot instead of a moving join.
export function movingDetour(floor: Floor, legs: CatMotionLeg[], elapsed: number, occupants: Vec3[],
  offset: Vec3 | undefined, world: NativeRoomWorld, lead = .16, lanes?: Vec3[]) {
  // A bend can need a lower speed than the cat has at the next footfall.
  // Then brake along the present line first and turn a stride later.
  const route = joinDetour(floor, legs, elapsed, occupants, offset, world, lead, 0) ??
    joinDetour(floor, legs, elapsed, occupants, offset, world, lead, .36);
  // With lanes, refuse a pass that the dog would step into.
  if (route && lanes && drawsSidestep(route.legs, lanes, p => offset ? translated(p, offset) : p, lead)) return;
  return route;
}

function joinDetour(floor: Floor, legs: CatMotionLeg[], elapsed: number, occupants: Vec3[],
  offset: Vec3 | undefined, world: NativeRoomWorld, lead: number, braking: number) {
  const { leg: current, remaining } = catMotionTiming(legs, elapsed);
  // Rejoin only after both velocity samples lie on the floor. Never
  // change the flight, its landing point or the turn over planted paws.
  const join = elapsed + (current.animation === 'jumpOff'
    ? Math.max(lead, current.duration - remaining + .10) : lead);
  const before = catMotionSample(legs, join - strideSample), at = catMotionSample(legs, join);
  const leg = legs[at.index], push = legs[at.index+1]?.runningPush ?? 0;
  if (at.index !== before.index || !floorRun(leg) || at.actionDuration - at.actionTime <= push) return;
  const speed = distance(before.position, at.position) / strideSample;
  const turn = catMotionSample(legs, join + braking);
  if (braking) {
    if (speed < 1 || turn.index !== at.index || turn.actionDuration - turn.actionTime <= push) return;
    // Someone in a doorway steps aside for the cat. Swinging wide around
    // them would only bring it back to the same opening later.
    for (let t = 0; t < TRAIL_LOOKAHEAD; t += .14) {
      const p = catMotionSample(legs, join + t).position, here = offset ? translated(p, offset) : p;
      if (nearTrailDoor(here) && occupants.some(q => distance(here, q) < .73)) return;
    }
  }
  const route = catTrailDetour(floor, legs, join + braking, turn.position, occupants, offset, world.catScale, world, true,
    braking ? catMotionSample(legs, join + braking - strideSample).position : before.position);
  let first = route?.legs[0];
  if (!route || !first || !floorRun(first) || first.through || first.turnDuration || !first.paces) return;
  if (braking) {
    const path: Vec3[] = [];
    for (let t = 0; t < braking - .001; t += .04) path.push(catMotionSample(legs, join + t).position);
    path.push(...first.path);
    first = { ...first, path, trailLength: pathLength(path), costs: undefined,
      ...catWalkTiming(path, world.catScale, 'run', undefined, false, 'gallop', undefined, 'standing', speed) };
    if (!first.paces) return;
    route.path = path.concat(route.path.slice(route.legs[0].path.length));
    route.duration += first.duration - route.legs[0].duration;
  }
  const angle = turnBetween(bearing(before.position, at.position), bearing(first.path[0], first.path[1]));
  if (angle > .35 || speed * angle > .8) return;
  if (!first.initialRate) return;
  const costs = catPathCosts(first.path, first.paces);
  // A tight bend can propagate a lower speed back to the join. Keep
  // braking on the original line until the new arc is within reach.
  const entry = first.initialRate * costs[costs.length-1] / first.paces[0];
  if (Math.abs(speed - entry) > .18) return;
  route.legs[0] = { ...first, costs };
  // Between submission and the next render the old route can advance
  // past the join. Reject a splice that would snap sideways or brake
  // too hard even if the two instantaneous speeds match.
  for (const dt of [1/30, 1/60]) {
    const next = catMotionSample(route.legs, dt).position;
    const after = distance(at.position, next) / dt;
    const prior = catMotionSample(legs, join-dt).position;
    if (Math.abs(after-distance(prior,at.position)/dt) > 6.4*dt) return;
  }
  return { ...route, join };
}

// JS only. Measure from the current stroke time
// so crossing an earlier part of a loop cannot send the cat back around it.
// Every perch and the finish stay as drawn. Only change takeoffs and floor
// landings after a brief wait, but validate every detour from the first try.
export function catTrailDetour(floor: Floor, legs: CatMotionLeg[], elapsed: number, position: Vec3,
  occupants: Vec3[], offset: Vec3 | undefined, scale: number, world?: NativeRoomWorld, changeJump = !!world, incoming?: Vec3) {
  if (!legs.length) return;
  // The route stays relative to its starting room, but each climb graph
  // (including its takeoff grid and furniture IDs) belongs to its own room.
  if (offset && floor.rooms && world && changeJump) {
    const { index, leg } = catMotionTiming(legs, elapsed);
    const support = leg.supportId ?? legs[index + 1]?.supportId;
    const room = support && PLAN_ROOMS.find(r => support.startsWith(r.id + ':'));
    const remote = room && floor.rooms[room.id];
    if (room && remote) {
      const base = apartmentOffset(room.id), delta = translated(base, offset, -1);
      const local = (p: Vec3) => translated(p, delta, -1);
      const original = (p: Vec3) => translated(p, delta);
      const prefix = room.id + ':';
      const convert = (step: CatMotionLeg, move: (p: Vec3) => Vec3, supportId?: string): CatMotionLeg =>
        ({ ...step, supportId, path: step.path.map(move), stepTo: step.stepTo && move(step.stepTo) });
      const relative = legs.map(step => convert(step, local,
        step.supportId?.startsWith(prefix) ? step.supportId.slice(prefix.length) : step.supportId));
      const detour = localDetour(floor, relative, elapsed, local(position), occupants, base, scale, remote,
        true, incoming && local(incoming));
      if (!detour) return;
      // Preserve the untouched tail verbatim, including local IDs that may
      // also exist in the remote room and small differences from rounding.
      const saved = new Map(relative.map((step, i) => [step.path, legs[i]]));
      return replacement(detour.legs.map(step => {
        const prior = saved.get(step.path);
        return prior ? { ...step, path: prior.path, stepTo: prior.stepTo, supportId: prior.supportId }
          : convert(step, original, step.supportId && prefix + step.supportId);
      }));
    }
  }
  return localDetour(floor, legs, elapsed, position, occupants, offset, scale, world, changeJump, incoming);
}

// A furniture edit builds a new household floor. Reuse fixed wall and
// furniture bounds within that layout, but always check fresh residents.
const solidRooms = new WeakMap<NativeRoomWorld, NativeRoomWorld>();
const offices = new WeakMap<NativeRoomWorld, NativeRoomWorld>();
function solidRoom(world: NativeRoomWorld, office: boolean) {
  const cache = office ? offices : solidRooms;
  let solid = cache.get(world);
  if (!solid) {
    solid = trailMap(world, office).world;
    cache.set(world, solid);
  }
  return solid;
}

const floorClearances = new WeakMap<Floor, { scale: number; map: ReturnType<typeof apartmentClearance> }>();
function floorClearance(floor: Floor, scale: number) {
  if (!floor.rooms) return;
  const prior = floorClearances.get(floor);
  if (prior?.scale === scale) return prior.map;
  const map = apartmentClearance(floor.rooms, scale, .003);
  floorClearances.set(floor, { scale, map });
  return map;
}

// From rest on open floor. The first three occupants are the residents
// themselves, the others steps and seats they have reserved. Nobody can take
// a step the waiting cat already stands on. If the others force a long loop,
// prefer a much shorter way past the actual bodies. The swept brake still
// yields to anyone who steps in.
function localDetour(floor: Floor, legs: CatMotionLeg[], elapsed: number, position: Vec3,
  occupants: Vec3[], offset: Vec3 | undefined, scale: number, world: NativeRoomWorld | undefined,
  changeJump: boolean, incoming?: Vec3) {
  const solve = (around: Vec3[]) =>
    detourAround(floor, legs, elapsed, position, around, offset, scale, world, changeJump, incoming);
  const scene = (p: Vec3) => offset ? translated(p, offset) : p;
  const { leg, index, actionTime, actionDuration } = catMotionTiming(legs, elapsed);
  const hop = legs[index + 1]?.kind === 'hop' ? legs[index + 1] : undefined;
  const here = scene(position);
  // A doorway is single file, and a takeoff may be on someone's way to the
  // same sofa. There the reservations decide who goes first.
  if (incoming || occupants.length <= 3 || !floorRun(leg) || nearTrailDoor(here) ||
      hop && actionDuration - actionTime < 3) return solve(occupants);
  // Never plan onto a seat that is already spoken for.
  const landing = hop && scene(hop.path[hop.path.length - 1]);
  const kept = (q: Vec3, i: number) => i < 3 || !!landing && distance(q, landing) < 1.4;
  const route = solve(occupants.filter((q, i) => kept(q, i) || distance(q, here) >= STEP_TAKEN));
  const first = route?.legs[0];
  if (!first || !floorRun(first) ||
      pathLength(first.path) < 1.5 * distance(position, first.path[first.path.length - 1])) return route;
  const direct = solve(occupants.filter(kept));
  return direct && direct.duration + 1.5 < route.duration ? direct : route;
}

function detourAround(floor: Floor, legs: CatMotionLeg[], elapsed: number, position: Vec3,
  occupants: Vec3[], offset: Vec3 | undefined, scale: number, world: NativeRoomWorld | undefined,
  changeJump: boolean, incoming?: Vec3) {
  const sample = catMotionSample(legs, elapsed);
  const run = legs[sample.index];
  const crouched = run.kind === 'hop' && !run.runningPush && sample.actionTime <= .07;
  const entering = run.animation === 'crawl' && sample.actionTime <= .07;
  if ((!crouched && !entering && !floorRun(run)) || distance(sample.position, position) > .02) return;
  const shift = (p: Vec3): Vec3 => offset ? translated(p, offset) : p;
  const office = !!offset && distance(apartmentOffset('office'), offset) < .001;
  // These are already filtered planning obstacles. Unlike the live lanes
  // they include destinations beyond the next stride.
  const open = (from: Vec3, to: Vec3) => !flightBlocked(shift(from), shift(to), occupants);
  // A seated resident can block the chord between the seat and the
  // shelf even when both ends are clear. Get above and behind them,
  // with a real landing and a supported turn between the two flights.
  const target = run.path[run.path.length - 1];
  if (world && changeJump && crouched && run.supportId && !run.stepTo &&
      position[1] > FLOOR_Y + .01 && target[1] > FLOOR_Y + .01 && !open(position, target)) {
    const solid = solidRoom(world, office);
    const steps = viaBackrest(solid, position, target, run.supportId, legs.slice(sample.index + 1));
    if (steps) return replacement(steps);
  }

  function viaBackrest(solid: NativeRoomWorld, seat: Vec3, target: Vec3, shelf: string, tail: CatMotionLeg[]) {
    const steps = sofaBackSteps(solid, seat, target)
      .filter(({ at }) => occupants.every(q => distance(shift(at), q) >= .5));
    const arrivals = steps.filter(({ at }) => open(seat, at));
    const exits = steps.filter(({ at }) => open(at, target));
    // Try one foothold first. A deeper sitter may require a short
    // supported stride along the same cushion before the second jump.
    for (const walk of [false, true]) for (const entry of arrivals) for (const exit of exits) {
      if ((entry !== exit) !== walk || walk && (entry.board !== exit.board ||
          !open(entry.at, exit.at) || !catTopWalkClear(entry.at, exit.at, solid))) continue;
      const up = climbPair(solid, seat, entry.at, entry.id)?.[0].leg;
      const across = climbPair(solid, exit.at, target, shelf, entry.id)?.[0].leg;
      if (!up || !across) continue;
      const detour = [up];
      let heading = bearing(seat, entry.at);
      if (walk) {
        const path = [entry.at, exit.at];
        detour.push(pivotFrom(heading, { kind: 'walk', path, supportId: entry.id,
          ...catWalkTiming(path, scale, 'walk') }));
        heading = bearing(entry.at, exit.at);
      }
      detour.push(pivotFrom(heading, across));
      const rest = tail.slice();
      if (rest.length) rest[0] = pivotFrom(bearing(exit.at, target), rest[0]);
      return detour.concat(rest);
    }
  }
  const allowance = changeJump ? 4.5 : 2.5;
  // The household grid uses a round coffee table and different body sizes.
  // Check the actual cat footprint and walls even on a short grid bypass.
  const room = offset && PLAN_ROOMS.find(r => distance(apartmentOffset(r.id), offset) < .001);
  const global = (p: Vec3): Vec3 => room ? [p[0] + room.x, p[1], p[2] + room.z] : p;
  const apartment = room && world && (floorClearance(floor, scale) ?? apartmentClearance({ [room.id]: world }, scale, .003));
  // At a full stop the cat is already inside the normal buffer. Its
  // first step must point out of it, even after path smoothing.
  const neighbors = occupants.map(p => offset ? translated(p, offset, -1) : p);
  const pastResidents = (a: Vec3, b: Vec3, margin: number, beside?: Vec3) => neighbors.every(q => {
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const x = q[0] - a[0], z = q[2] - a[2];
    const t = Math.min(1, (x * dx + z * dz) / Math.max(1e-8, dx * dx + dz * dz));
    return t <= 0 || Math.hypot(x - dx * t, z - dz * t) >= (q === beside ? DOOR_PASS_GAP : margin);
  });
  const clear = (a: Vec3, b: Vec3) => pastResidents(a, b, .73) &&
    (apartment ? apartment.clear(global(a), global(b)) : !world || clearLine(a, b, world));
  const standing = (p: Vec3) => neighbors.every(q => distance(p, q) >= .81) &&
    (apartment ? apartment.free(global(p)) : !!world && isFree(p, world));
  const flight = (a: Vec3, b: Vec3) => pastResidents(a, b, Math.max(a[1], b[1]) > FLOOR_Y + .1 ? .5 : .65) && open(a, b) && (!apartment || apartmentFlightClear(global(a), global(b), scale));

  // Each enclosed room has one doorway. If a single resident covers both
  // jambs, their clearance disc covers every crossing, even before wall
  // padding. A departure inside the buffer may move away from the resident,
  // so only rule it out when crossing would have to bring them closer.
  function sealedDoor(origin: Vec3, goal: Vec3, gap: number) {
    if (!apartment) return false;
    const a = global(origin), b = global(goal);
    return PLAN_ROOMS.some(({ door, left, top, width, depth }) => {
      if (!door) return false;
      const inside = (p: Vec3) => p[0] >= left && p[0] <= left + width && p[2] >= top && p[2] <= top + depth;
      if (inside(a) === inside(b)) return false;
      return neighbors.some(q => {
        const p = global(q), dx = Math.abs(p[0] - door.x), dz = Math.abs(p[2] - door.z);
        const farthest = door.vertical ? Math.hypot(dx, dz + door.width / 2) : Math.hypot(dx + door.width / 2, dz);
        return farthest < gap && farthest < distance(origin, q);
      });
    });
  }

  // Undefined unless the way there is open and is not a tour of the home.
  const around = (origin: Vec3, goal: Vec3, span: number, after?: Vec3) => {
    const target = shift(goal);
    if (occupants.some(q => distance(target, q) < .73) || sealedDoor(origin, goal, .73)) return;
    const route = catFloorRoute(floor, shift(origin), target, occupants);
    if (!route) return;
    const raw = route.map(p => offset ? translated(p, offset, -1) : p);
    raw[0] = origin;
    raw[raw.length - 1] = goal;
    if (raw.some((p, i) => i && !clear(raw[i - 1], p))) return;
    if (pathLength(raw) > span + allowance) return;
    // A legal grid route can approach the stroke from the wrong side.
    // Rejoin a little farther on instead of folding back at the seam.
    if (after && raw.length > 1 && turnBetween(bearing(raw[raw.length-2], goal), bearing(goal,after)) > 1.6) return;
    return roundedApproach(raw, 1.5 * scale);
  };

  function roundedApproach(raw: Vec3[], radius?: number) {
    const origin = raw[0];
    if (incoming && distance(origin, position) < .001) {
      // Curve away from the original tangent over the first stride.
      // Insert it only if both chords fit the same collision envelope.
      const speed = distance(incoming, origin) / strideSample;
      const lead = Math.min(.38, distance(origin, raw[1]) * .35, speed * .14);
      if (lead > .04) {
        const f = lead / (speed * strideSample);
        const ahead: Vec3 = [origin[0]+(origin[0]-incoming[0])*f, FLOOR_Y, origin[2]+(origin[2]-incoming[2])*f];
        if (clear(origin, ahead) && clear(ahead, raw[1])) raw.splice(1, 0, ahead);
      }
    }
    return catPacedPath(radius ? roundCatPath(raw, radius, clear) : smoothApartmentFloor(raw, scale, clear), scale, true);
  }

  const approachWalk = (path: Vec3[]): CatMotionLeg => {
    const speed = incoming && distance(path[0],position) < .001 ? distance(incoming,position)/strideSample : 0;
    return { kind: 'walk', path, trailLength: pathLength(path),
      ...catWalkTiming(path, scale, 'run', undefined, false, 'gallop', undefined, 'standing', speed) };
  };

  // Plant the feet for a jump from rest, then pivot towards it if needed.
  const jumpFrom = (path: Vec3[], hop: CatMotionLeg, rest: CatMotionLeg[]): TrailLeg[] => [
    { ...approachWalk(path), drawn: 0 },
    pivotFrom(bearing(path[path.length - 2], path[path.length - 1]), hop), ...rest];

  // The following leg must be able to start from an ordinary landing on
  // another bearing. A crawl or a stepped landing depends on the old one.
  const free = (hop: CatMotionLeg, next?: CatMotionLeg) => !hop.stepTo && (!next ||
    next.animation !== 'crawl' && !next.runningPush && !next.bridgeRecovery && distance(next.path[0], hop.path[1]) < .001);

  // Solve the whole approach at once. A nearby landing may be on the
  // wrong side of a table, or leave no way up to the next support.
  function approach(origin: Vec3, index: number, span: number, down?: CatMotionLeg) {
    const hop = legs[index], next = legs[index + 1];
    if (!world || !changeJump || !free(hop, next)) return;
    const solid = solidRoom(world, office);
    const occupied = (p: Vec3) => neighbors.some(q => distance(p, q) < .5);
    // A cushion used en route can change. A drawn finish cannot.
    const taken = occupied(hop.path[1]);
    if (taken || next?.kind === 'hop' && !next.stepTo && next.path[1][1] > FLOOR_Y + .01 &&
        !open(hop.path[1], next.path[1])) {
      const sofa = solid.objects.find(o => o.instanceId === hop.supportId);
      if (!sofa || next?.kind !== 'hop' || next.stepTo || !next.supportId || next.path[1][1] <= FLOOR_Y + .01) return;
      for (const seat of catLandingPoints(sofa, solid)) {
        if (occupied(seat)) continue;
        const onward = viaBackrest(solid, seat, next.path[1], next.supportId, legs.slice(index + 2));
        if (!onward) continue;
        const path = reachSeat({ ...hop, path: [hop.path[0], seat] }, solid, origin, span, down);
        if (!path) continue;
        const [from, to] = path.at(-1)!.path;
        return [...path, pivotFrom(bearing(from, to), onward[0]), ...onward.slice(1)];
      }
      if (taken) return;
    }
    const path = reachSeat(hop, solid, origin, span, down);
    if (!path || !next) return path;
    const landing = path.at(-1)!;
    const [from, to] = landing.path;
    const step = pivotFrom(bearing(from, to), next);
    turnOnLanding(landing, step);
    return [...path, step, ...legs.slice(index + 2)];
  }

  function reachSeat(hop: CatMotionLeg, solid: NativeRoomWorld, origin: Vec3, span: number, down?: CatMotionLeg) {
    const links = otherJumps(hop, solid, flight, standing);
    if (!links.length) return;
    if (down) {
      const exits = otherJumps(down, solid, flight, standing);
      if (!exits.length) return;
      links.push(...exits);
    }
    const goal = hop.path[1];
    // Round the grid corners once, before sampling for speed. Smoothing
    // an already rounded path makes each tiny arc a new braking point.
    const shape = (path: Vec3[]) => !incoming && !crouched && pathLength(path) > 1.2 * distance(path[0], path.at(-1)!)
      ? smoothApartmentFloor(path, scale, clear) : roundCatPath(path, .6 * scale, clear);
    let route = searchFloor(origin, goal, coordinates, coordinates, scale, standing, clear, links, [goal], !!down, shape);
    if (!route.legs && apartment && floor.rooms) {
      // The resident can cut the takeoff off from this side of the
      // room. Use the open aisle beyond the room's edge to reach a
      // different launch. Keep the same validated jump links.
      const axis = (k: 0 | 2) => {
        const low = Math.min(-3.3,origin[k]-.6), high = Math.max(3.3,origin[k]+.6);
        return Array.from({length:Math.ceil((high-low)/.14)+1},(_,i) => low+i*.14);
      };
      route = searchFloor(origin, goal, axis(0), axis(2), scale,
        p => neighbors.every(q => distance(p,q) >= .74) && apartment.free(global(p)), clear, links, [goal], !!down, shape);
    }
    if (!route.legs) return;
    const result: CatMotionLeg[] = [];
    let heading: number | undefined;
    for (let leg of route.legs) {
      if (leg.kind === 'walk') {
        const length = pathLength(leg.path);
        if (length > span + allowance) return;
        leg = { ...approachWalk(catPacedPath(leg.path, scale, true)), drawn: 0 } as TrailLeg;
      }
      result.push(heading === undefined ? { ...leg } : pivotFrom(heading, leg));
      heading = bearing(leg.path[leg.path.length - 2], leg.path[leg.path.length - 1]);
    }
    paceTrailLaunches(result, scale);
    return result;
  }

  function climb(origin: Vec3, index: number, span: number): CatMotionLeg[] | undefined {
    const hop = legs[index], rest = legs.slice(index + 1);
    const from = hop.path[0];
    // Someone is standing on the run-up. Reach the same takeoff from another
    // side and make the same checked flight from rest.
    if ((!hop.runningPush || hop.standingLaunch) && open(from, hop.path[hop.path.length - 1])) {
      const path = distance(origin, from) > .02 ? around(origin, from, span) : undefined;
      if (path && path.length > 1) return jumpFrom(path, { ...hop, duration: hop.duration + (hop.runningPush ?? 0),
        ...(hop.runningPush ? { launch: hop.standingLaunch, runningPush: undefined } : {}) }, rest);
    }
    return approach(origin, index, span);
  }

  // The dog grid can seal a door even when a cat fits next to the
  // jamb. Only after braking, try the gap at the actual door corners.
  // Keep the normal clearance to other residents and all wall padding.
  function doorPass(origin: Vec3, goal: Vec3, span: number) {
    if (incoming || !room || !apartment || span > 3.2 || sealedDoor(origin, goal, DOOR_PASS_GAP)) return;
    const beside = neighbors.slice(0,3).find(q => distance(origin, q) < 1 &&
      PLAN_ROOMS.some(({ door }) => door && Math.hypot(global(q)[0]-door.x,global(q)[2]-door.z) < 1.15));
    if (!beside) return;
    const axis = (k: 0 | 2) => {
      // Anchor samples to the stationary obstacle. Shifting the start by
      // one frame must not make a narrow passage disappear between cells.
      const lo = Math.min(-24, Math.floor((Math.min(origin[k], goal[k])-beside[k])/.04));
      const hi = Math.max(24, Math.ceil((Math.max(origin[k], goal[k])-beside[k])/.04));
      return Array.from({ length: hi-lo+1 }, (_,i) => beside[k] + (lo+i)*.04);
    };
    const fits = (a: Vec3, b: Vec3) => pastResidents(a,b,.73,beside) && apartment!.clear(global(a),global(b));
    // A 1.22 m doorway can leave just 62 cm between a shoulder and
    // the opposite padded jamb. Keep at least 25 mm beyond the resident
    // collision radius, even along chords between the grid samples.
    const route = searchFloor(origin,goal,axis(0),axis(2),scale,
      p => neighbors.every(q => distance(p,q) >= (q === beside ? DOOR_PASS_GAP : .74)) && apartment.free(global(p)), fits);
    if (route.path.length < 2 || pathLength(route.path) > span + allowance) return;
    const path = catPacedPath(smoothApartmentFloor(route.path,scale,fits),scale,true);
    if (path.some((p,i) => i && !fits(path[i-1],p))) return;
    return [{ ...approachWalk(path), passBeside: shift(beside) }];
  }

  // If a resident seals the floor corridor, allow a checked crawl or
  // a pair of jumps across furniture. Rejoin before the next drawn stop.
  function crossFurniture(origin: Vec3, goal: Vec3, span: number) {
    if (!world || !changeJump || !standing(goal)) return;
    if ([origin, goal].some(p => Math.max(Math.abs(p[0]), Math.abs(p[2])) > 2.32)) {
      // The household grid fits a dog. Check narrow gaps on both sides
      // with the cat's own footprint, including furniture across doors.
      if (!floor.rooms || !apartment || sealedDoor(origin, goal, .73)) return;
      const axis = (k: 0 | 2) => Array.from({ length: Math.ceil((Math.abs(origin[k]-goal[k])+3)/.14)+1 },
        (_,i) => Math.min(origin[k],goal[k])-1.5+i*.14);
      let route = searchFloor(origin,goal,axis(0),axis(2),scale,standing,clear);
      if (route.path.length < 2) {
        // A chair can close the short side of an aisle. Reach the far
        // side of the furniture, keeping the full .73 m swept clearance
        // without requiring a standing jump's extra launch space.
        const wide = (k: 0 | 2) => Array.from({ length: Math.ceil((Math.abs(origin[k]-goal[k])+4.4)/.12)+1 },
          (_,i) => Math.min(origin[k],goal[k])-2.2+i*.12);
        route = searchFloor(origin, goal, wide(0), wide(2), scale,
          p => neighbors.every(q => distance(p,q) >= .74) && apartment.free(global(p)), clear);
      }
      if (route.path.length < 2 || pathLength(route.path) > span + allowance) return;
      return [approachWalk(roundedApproach(route.path))];
    }
    const solid = solidRoom(world, office);
    // Use the same head, tail and whisker clearance as a drawn underpass.
    const moves = catRouteLinks(solid).filter(link => link.leg.kind === 'hop');
    moves.push(...chairPassages(solid));
    const links = moves.filter(({ from, to }) => flight(from, to) &&
      [from, to].every(p => p[1] > FLOOR_Y + .01 ? neighbors.every(q => distance(p, q) >= .65) : standing(p)));
    if (!links.length) return;
    const route = searchFloor(origin, goal, coordinates, coordinates, scale, standing, clear, links);
    if (route.path.length < 2 || pathLength(route.path) > span + allowance) return;
    if (!route.legs) return [approachWalk(roundedApproach(route.path, .9 * scale))];
    const result: CatMotionLeg[] = [];
    for (const leg of route.legs) {
      const previous = result.at(-1)?.path;
      const step = leg.kind === 'walk' && !leg.animation ? approachWalk(catPacedPath(leg.path, scale, true)) : leg;
      result.push(previous ? pivotFrom(bearing(previous[previous.length-2], previous[previous.length-1]), step) : step);
    }
    return result;
  }

  // Offset the drawn line smoothly in distance space. Reuse its timing
  // samples and return to its tangent before any planned takeoff.
  function passOnStride(path: Vec3[], costs: number[], peak: number, obstacle: Vec3) {
    const mid = path[peak], before = path[peak-1], after = path[peak+1];
    if (!before || !after || costs[peak] < 1.25) return;
    const length = distance(before, after);
    if (length < .001) return;
    const x = (after[2]-before[2])/length, z = (before[0]-after[0])/length;
    const side = (mid[0]-obstacle[0])*x + (mid[2]-obstacle[2])*z;
    const first = side < 0 ? -1 : 1;
    const room = costs[costs.length-1]-costs[peak];
    for (const width of [4, 3, 2.5, 1.5]) for (const sign of [first,-first]) {
      const span = Math.min(width,room);
      if (span < 1.2) return;
      const amount = sign*.85-side;
      const bend = { start: Math.max(0,costs[peak]-width), peak: costs[peak],
        end: costs[peak]+span, x: x*amount, z: z*amount };
      const result = [path[0]];
      for (let i=1; i<path.length; i++) {
        const p = arcPoint(path[i],costs[i],bend);
        // The household grid is wider than the cat at a door. The
        // untouched prefix has already been checked by the trail planner.
        if (costs[i] > bend.start && (!clear(result[i-1],p) || !catFloorFree(floor,shift(p)))) break;
        result.push(p);
        if (costs[i] >= bend.end) return result.concat(path.slice(i+1));
      }
    }
  }

  // When the tip of an out-and-back is occupied, round just that tip.
  // A shortest path to the outgoing leg can erase metres of the stroke.
  function roundReturn(path: Vec3[], costs: number[], next: CatMotionLeg) {
    const tip = next.path[0], end = costs[costs.length-1];
    if (!neighbors.some(q => distance(tip,q) < .73)) return;
    const exit = catPathCosts(next.path);
    for (let cut = 1.25; cut <= 2.5; cut += .2) {
      const i = costs.findIndex(d => d >= end-cut), j = exit.findIndex(d => d >= cut);
      if (i < 2 || j < 1 || j >= next.path.length - 1) return;
      const a = path[i], b = next.path[j];
      if (distance(a,b) < 1.5*scale) continue;
      const curve = path.slice(0, i+1);
      for (let k=1; k<48; k++) {
        const t=k/48, u=1-t;
        curve.push([u*u*a[0]+2*u*t*tip[0]+t*t*b[0], FLOOR_Y, u*u*a[2]+2*u*t*tip[2]+t*t*b[2]]);
      }
      curve.push(b);
      if (curve.some((p,k) => k && !clear(curve[k-1],p))) continue;
      return approachWalk(curve.concat(next.path.slice(j+1)));
    }
  }

  // The grid can reach a safe point on the stroke at a different
  // bearing. Match both tangents before retiming, or a centimetre-long
  // seam can demand almost a full stop. Never shorten a takeoff.
  function joinFloor(prefix: Vec3[], tail: Vec3[]) {
    const n = prefix.length-1, seam = prefix[n];
    const raw = () => prefix.concat(tail.slice(1));
    if (n < 2 || tail.length < 3 || turnBetween(bearing(prefix[n-1],seam),bearing(seam,tail[1])) < .25) return raw();
    // A grid bypass can approach the opening from the far side of the
    // stroke. Cut out the hairpin only if the entire chord is free.
    if (!incoming && nearTrailDoor(shift(seam)) &&
        turnBetween(bearing(prefix[n-1],seam),bearing(seam,tail[1])) > 1.55) {
      let i=n-1, j=1;
      while (i>1 && distance(prefix[i],seam)<.7) i--;
      while (j<tail.length-2 && distance(tail[j],seam)<.68) j++;
      if (clear(prefix[i],tail[j])) return prefix.slice(0,i+1).concat(tail.slice(j));
    }
    for (const reach of [.48,.3,.18]) {
      let i=n-1, j=1;
      while (i>1 && distance(prefix[i],seam)<reach) i--;
      while (j<tail.length-2 && distance(tail[j],seam)<reach) j++;
      const a=prefix[i], b=tail[j], left=distance(a,seam), right=distance(b,seam);
      if (Math.min(left,right)<reach*.7 || distance(a,b)<reach) continue;
      const incoming=bearing(prefix[i-1],a), outgoing=bearing(b,tail[j+1]);
      const arc: Vec3[] = [a];
      for (let k=1; k<24; k++) {
        const t=k/24, u=1-t, w=t*t*(3-2*t);
        const x=1.8*t*u*u*left, y=1.8*t*t*u*right;
        arc.push([a[0]+(b[0]-a[0])*w+Math.sin(incoming)*x-Math.sin(outgoing)*y, FLOOR_Y,
          a[2]+(b[2]-a[2])*w+Math.cos(incoming)*x-Math.cos(outgoing)*y]);
      }
      arc.push(b);
      if (arc.every((p,k) => !k || clear(arc[k-1],p)) && arc.some(p=>distance(p,seam)<.19))
        return prefix.slice(0,i).concat(arc,tail.slice(j+1));
    }
    return raw();
  }

  const drawnFrom = (leg: TrailLeg, costs: number[], i: number) =>
    Math.min(leg.drawn ?? Infinity, costs[costs.length - 1] - costs[i]);

  // Continue over the floor from here, joining the drawn trail again as
  // soon as possible or at the next jump.
  function resume(origin: Vec3, first: number, cursor: number): CatMotionLeg[] | undefined {
    // A second detour must not lead back onto the first one. The residents
    // it went around have moved, so head straight for the drawn stroke.
    const { drawn, path } = legs[first] as TrailLeg;
    const left = drawn !== undefined && floorRun(legs[first]) ? pathLength(path.slice(cursor-1)) - drawn : 0;
    return left > .1 && rejoin(origin, first, cursor, left) || rejoin(origin, first, cursor);
  }

  function rejoin(origin: Vec3, first: number, cursor: number, skip = 0): CatMotionLeg[] | undefined {
    const reach = (incoming ? 8 : 3.1) + skip;
    let span = 0, attempt = Math.max(1.8, skip), at = origin;
    let crossing: { goal: Vec3; span: number; index: number; i: number } | undefined;
    // A pivot between two floor runs is no reason to give up on the second.
    for (let index = first; index < legs.length && span <= reach; index++) {
      const leg = legs[index], next = legs[index + 1];
      if (leg.kind === 'hop') {
        const via = climb(origin, index, span + distance(at, leg.path[0]));
        if (via) return via;
        break;
      }
      if (!floorRun(leg)) break;
      const tail = catPathCosts(leg.path);
      if (incoming && index === first && origin === position) {
        const path = [origin, ...leg.path.slice(cursor)];
        const costs = catPathCosts(path);
        let peak = 0, nearest = .73, obstacle: Vec3 | undefined;
        for (let j=1; j<path.length && costs[j]<reach; j++) {
          if (peak && costs[j]-costs[peak] > .8) break;
          for (const q of neighbors) {
            const d = distance(path[j],q);
            if (d < nearest) { nearest=d; peak=j; obstacle=q; }
          }
        }
        if (!obstacle || next?.runningPush) {
          if (next?.kind === 'hop' && !open(next.path[0],next.path[1]))
            return climb(origin,index+1,costs[costs.length-1]);
          return;
        }
        attempt = Math.max(skip, costs[peak]+.8);
        if (!skip && next?.turnDuration && floorRun(next) && !next.through && !legs[index+2]?.runningPush) {
          const rounded = roundReturn(path,costs,next);
          if (rounded) return [rounded, ...legs.slice(index+2)];
        }
        if (!skip && !leg.through) {
          const arc = passOnStride(path,costs,peak,obstacle);
          if (arc) return [approachWalk(arc), ...legs.slice(index+1)];
        }
      }
      for (let i = index === first ? cursor : 1; i < leg.path.length; i++) {
        const goal = leg.path[i];
        span += distance(at, goal);
        at = goal;
        if (span > reach && i > 1) break;
        const last = i === leg.path.length - 1;
        if (span < attempt && !(last && !next)) continue;
        // Keep the last segment of the original alignment, and two strides
        // of straight run-up in front of a running jump.
        if (next && (last || next.runningPush && tail[tail.length - 1] - tail[i] < 2 * scale)) break;
        attempt = span + .45;
        // Do not rejoin just before the same obstruction. Measure along
        // the stroke, independent of how densely the phone sampled it.
        let blocked = false;
        for (let j = i + 1; j < leg.path.length && tail[j-1] - tail[i] < .65; j++) {
          if (!pastResidents(leg.path[j-1], leg.path[j], .73)) { blocked = true; break; }
        }
        if (blocked) continue;
        const prefix = around(origin, goal, span, leg.path[i+1]);
        if (!prefix) {
          // A moving join looks up to eight metres ahead. Keep the first
          // clear rejoin before a follow-up leg. From rest or on a final
          // run a longer bypass leaves more room for braking.
          if ((!incoming || !next || !crossing) && !leg.through && !next?.runningPush && standing(goal))
            crossing = { goal, span, index, i };
          continue;
        }
        const path = next?.runningPush ? prefix.concat(leg.path.slice(i+1)) : joinFloor(prefix,leg.path.slice(i));
        const timing = next?.runningPush ? launchTiming(path, next, scale)
          : catWalkTiming(path, scale, 'run', undefined, !!leg.through, 'gallop', undefined, 1,
            incoming ? distance(incoming,position)/strideSample : 0);
        if (!timing) continue;
        return [{ kind: 'walk', path, trailLength: pathLength(path), drawn: drawnFrom(leg, tail, i), ...timing,
          ...(next?.runningPush || leg.through ? { through: true } : {}),
          ...(next?.kind === 'hop' ? { exitHeading: leg.exitHeading, exitTurnTime: leg.exitTurnTime } : {}),
        } as TrailLeg, ...legs.slice(index + 1)];
      }
    }
    if (crossing) {
      const { goal, span, index, i } = crossing;
      const steps = crossFurniture(origin, goal, span) ?? doorPass(origin, goal, span);
      if (!steps?.length) return;
      const tail = legs[index].path.slice(i);
      // Do not commit a moving join that would have to double back at
      // the door. From rest joinFloor can safely shorten that corner.
      const entry = steps.at(-1)!.path;
      if (incoming && tail.length>1 && entry.length>1 && nearTrailDoor(shift(goal)) &&
          turnBetween(bearing(entry[entry.length-2],goal),bearing(goal,tail[1])) > 1.55) return;
      const rest = legs.slice(index + 1);
      if (tail.length > 1) {
        const finish = steps.at(-1)!;
        const drawn = drawnFrom(legs[index], catPathCosts(legs[index].path), i);
        if (floorRun(finish)) steps[steps.length - 1] = {
          ...approachWalk(joinFloor(finish.path, tail)), passBeside: finish.passBeside, drawn,
        } as TrailLeg;
        else rest.unshift(approachWalk(tail));
      }
      const finish = steps[steps.length - 1], last = finish.path;
      const planned = legs[index];
      // When the bypass rejoins the same final stride, retain the
      // anticipatory turn into the jump and its residual pivot together.
      if (floorRun(finish) && planned.exitHeading !== undefined &&
          last.at(-2) === planned.path.at(-2) && last.at(-1) === planned.path.at(-1) &&
          finish.duration > .76) {
        finish.exitHeading = planned.exitHeading;
        finish.exitTurnTime = planned.exitTurnTime;
      } else if (rest.length) rest[0] = pivotFrom(bearing(last[last.length-2], last[last.length-1]), rest[0]);
      return steps.concat(rest);
    }
  }

  // Still on the sofa with someone standing where the paws should land.
  // Get down on another side and continue from there.
  function descend(): CatMotionLeg[] | undefined {
    const end = run.path[run.path.length - 1], next = legs[sample.index + 1];
    if (!world || !changeJump || !next) return;
    // On a linked floor landing the first step belongs to the old
    // catch. Replace both together while the paws are still on top.
    // Keep a drawn finish or a transfer across a support pinned.
    const runOut = run.animation === 'jumpOff' && run.landingWalk && run.stepTo &&
      floorRun(next) && distance(run.stepTo, next.path[0]) < .001;
    if (!runOut && !free(run, next)) return;
    if (next.kind === 'hop') return approach(position, sample.index + 1, 0, run);
    const exits = otherJumps(run, solidRoom(world, office), flight, standing);
    exits.sort((a, b) => distance(a.to, end) - distance(b.to, end));
    for (const { leg: other } of exits) {
      const rest = resume(other.path[1], sample.index + 1, 1);
      if (!rest) continue;
      const arrival = bearing(other.path[0], other.path[1]);
      // The actor turns towards the first leg of any new route by itself.
      return [other, pivotFrom(arrival, rest[0]), ...rest.slice(1)];
    }
  }

  let remaining: CatMotionLeg[] | undefined;
  if (entering) {
    // At the entrance the cat can still go over or around the table.
    // Once under it, preserve the checked, low head and tail trajectory.
    const exit = run.path[run.path.length-1];
    const steps = crossFurniture(position,exit,distance(position,exit));
    if (!steps?.length) return;
    const tail = legs.slice(sample.index+1);
    const last = steps[steps.length-1].path;
    if (tail.length) tail[0] = pivotFrom(bearing(last[last.length-2],last[last.length-1]),tail[0]);
    return replacement(steps.concat(tail));
  }
  if (crouched) remaining = position[1] > FLOOR_Y + .01 ? descend() : climb(position, sample.index, 0);
  else {
    const costs = run.costs ?? catPathCosts(run.path, run.paces);
    const ending = run.through ? catWalkExitRate(sample.actionDuration, run.ramp, run.initialRate) : 0;
    const progress = catTravelProgress(sample.actionTime, sample.actionDuration, run.ramp, run.initialRate, ending);
    const cursor = costs.findIndex(cost => cost > progress * costs[costs.length - 1]);
    if (cursor > 0) remaining = resume(position, sample.index, cursor);
  }
  if (remaining) return replacement(remaining);
}

function replacement(remaining: CatMotionLeg[]) {
  return { legs: remaining, path: remaining.flatMap((leg, k) => leg.path.slice(k ? 1 : 0).concat(leg.stepTo ? [leg.stepTo] : [])),
    duration: remaining.reduce((total, leg) => total + leg.duration, 0) };
}

// The dog trots to stay ahead of a cat running up behind her, and to get
// through a doorway. See `followed` in household-motion.
const DOG_TROT = 1.45;
function dogTrots(scene: Scene, frame: Playback) {
  'worklet';
  const dog = frame.actors.maple, trip = scene.trips.maple, to = trip.path[dog.next], cat = frame.cat;
  if (!to || !cat || trip.activity !== 'sniff' || dog.aside) return false;
  const dx = to[0] - dog.position[0], dz = to[2] - dog.position[2], left = Math.hypot(dx, dz);
  const x = dog.position[0] - cat.point[0], z = dog.position[2] - cat.point[2], ahead = x * dx + z * dz;
  return ahead > -.55 * left && Math.hypot(x, z) < 2.8 && (
    (ahead > .5 * left && Math.abs(x * dz - z * dx) < .8 * left && cat.vx * dx + cat.vz * dz > 1.45 * left) ||
    APARTMENT_DOORS.some(door => distance(door, to) < 1.25));
}

// Reserve the next few steps too. A cat approaching a narrow passage
// should wait on its own side, not in the middle of the doorway.
// List the steps walker by walker for residentsAt. Places to stand or
// sit are not steps and go last.
export function residentLanes(scene: Scene, frame: Playback, points: Vec3[]) {
  'worklet';
  const lanes = [...points], places: Vec3[] = [];
  for (const id of ['alex', 'mia', 'maple'] as const) {
    const actor = frame.actors[id],
      trip = scene.trips[id];
    // Keep the body and seat reserved while the walker gives way, but
    // don't project a walking velocity through a stationary person's lane.
    const waiting = actor.doorYield || (id !== 'maple' && frame.seconds === 0 && !actor.speed);
    const pace = id === 'maple' && dogTrots(scene, frame) ? DOG_TROT : RESIDENT_PACE;
    // A faster walker needs steps further ahead for the same forecast.
    let last = actor.position,
      remaining = waiting ? 0 : 2.3 * pace / RESIDENT_PACE;
    // The return from a yielding spot starts only once the cat is past.
    const endOfWalk = actor.aside ? Math.min(actor.aside.next, trip.path.length) : trip.path.length;
    for (let i = actor.next; i < endOfWalk && remaining > 0; i++) {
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
    // Feet stay on the spot until a turn is finished, and the first steps
    // are slow. Counting that time as walking puts a person in the cat's
    // way about a second before they get there. Nobody has set off in the
    // first frame of an errand, so there is no start to time yet.
    const slower = frame.seconds ? Math.max(0, pace - actor.speed) : 0;
    lanes.push([LANE_END, (actor.turn ? (1 - actor.turn.t) * turnDuration(actor.turn.angle) : 0) +
      slower * slower / (2 * RESIDENT_ACCELERATION * pace), pace]);
    if (id !== 'maple') {
      if (trip.errand?.spot || trip.sit || trip.errand?.night) places.push(trip.goal);
      const reach = fridgeStepPoint(trip);
      if (reach) places.push(reach);
      if (trip.sit && trip.support) places.push(trip.support);
      if (trip.errand?.nextJob?.spot) places.push(trip.errand.nextJob.spot.goal);
    }
  }
  for (let i = 0; i < places.length; i++) lanes.push(places[i]);
  return lanes;
}
