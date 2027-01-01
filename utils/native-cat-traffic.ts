import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { apartmentClearance, apartmentFlightClear } from '@/utils/apartment-route';
import { APARTMENT_DOORS, DOOR_AXES, APARTMENT_ORIGIN, apartmentOffset, translated } from '@/utils/apartment-world';
import { climbPair, forwardDrops, paceTrailLaunches, shellLandingClear } from '@/utils/cat-trail/climb';
import { trailMap, turnOnLanding } from '@/utils/cat-trail/drawn-trail';
import { chairPassages } from '@/utils/cat-trail/underpass';
import { smoothApartmentFloor } from '@/utils/cat-trail/floor-bends';
import { sofaBackSteps } from '@/utils/cat-trail/ledge';
import { catFloorFree, catFloorRouter, fridgeStepPoint, type Floor, type Scene } from '@/utils/household';
import { DOG_TROT, dogClearsLane, DOOR_ACCELERATION, DOOR_PACE, DOOR_TURN_RATE } from '@/utils/household-traffic';
import type { Playback } from '@/utils/household-motion';
import { turnDuration } from '@/utils/household-steps';
import { catTopWalkClear, type CatTraversalLink } from '@/utils/native-cat-clearance';
import { catMotionSample, catMotionTiming, catPacedPath, roundCatPath, catPathCosts, catPathPoint, catTravelProgress, catWalkExitRate, catWalkTiming, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { catLandingPoints } from '@/utils/native-cat-shortcuts';
import { catTurnDuration } from '@/utils/native-cat-turn';
import { clearLine, inRoomFloor, isFree } from '@/utils/native-room-collisions';
import { FLOOR_Y, type NativeRoomWorld, type NativeTravel, type Vec3 } from '@/utils/native-room-geometry';
import { catRouteLinks, pathLength, searchFloor } from '@/utils/native-room-navigation';

type PassageMap = { x: number; z: number; step: number; width: number; blocked: string };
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

// Send just the opening floor segment to the household. A dog can
// start stepping aside while the cat turns to face the first stride.
export function trailDeparture(travel: NativeTravel, offset: Vec3) {
  const leg = travel.legs?.[0];
  if (!leg || leg.kind !== 'walk' || leg.supportId || leg.animation || leg.path.length < 2) return;
  const start = translated(leg.path[0], offset);
  const path = [start];
  let left = 2;
  for (let i = 1; i < leg.path.length && left > 0; i++) {
    const p = path[path.length-1], q = translated(leg.path[i], offset);
    const dx = q[0]-p[0], dz = q[2]-p[2], d = Math.hypot(dx,dz);
    if (d < .001) continue;
    path.push(d <= left ? q : [p[0]+left*dx/d, p[1], p[2]+left*dz/d]);
    left -= d;
  }
  return path.length > 1 ? path : undefined;
}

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

export function arcPoint(p: Vec3, t: number, bend: CatPassage['bend']): Vec3 {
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

function passageCell(grid: PassageMap, p: Vec3) {
  'worklet';
  const col = Math.round((p[0] - grid.x) / grid.step);
  const k = Math.round((p[2] - grid.z) / grid.step) * grid.width + col;
  return col >= 0 && col < grid.width ? k : -1;
}

function clearDeparture(legs: CatMotionLeg[], grid: PassageMap, offset: Vec3 | undefined, arc: NonNullable<CatPassage['bend']>) {
  'worklet';
  // A wall finish can round into the padded boundary cell. Allow
  // leaving that one cell, never entering another or returning to it.
  const start = legs[0].path[0];
  const initial = passageCell(grid, offset ? translated(start,offset) : start);
  let leaving = true;
  for (let i=1; i*.04<arc.end; i++) {
    const t = i*.04;
    const base = catMotionSample(legs,t,true).position;
    const p = arcPoint(base,t,arc);
    const cell = passageCell(grid, offset ? translated(p,offset) : p);
    if (cell !== initial) leaving = false;
    if (grid.blocked[cell] === '0') continue;
    if (leaving && i < 4 && grid.blocked[cell] === '1') continue;
    // The final few millimetres blend back onto the checked path.
    if (distance(p,base) > .01 || cell !== passageCell(grid, offset ? translated(base,offset) : base)) return false;
  }
  return true;
}

// On a sprint reversal step into the turn on the first diagonal.
// Rejoin the planned acceleration ramp before the first full stride.
export function departureArc(legs: CatMotionLeg[], grid: PassageMap, offset: Vec3 | undefined,
  heading: number, angle: number, scale: number): CatPassage['bend'] {
  'worklet';
  if (Math.abs(angle) < Math.PI/2 || legs[0].duration < .65) return;
  const mid = heading + angle / 2;
  // Carry the lateral push until forward acceleration can take over.
  // Peaking at the midpoint of the pivot made the root nearly stall.
  const end = Math.min(.72,legs[0].duration);
  const turn = Math.abs(angle);
  const reach = 1.02 * scale * Math.min(1,(turn-Math.PI/2)/.7);
  const extra = .42 * scale * Math.max(0,6*turn/Math.PI-5);
  const x = Math.sin(mid), z = Math.cos(mid);
  const arc = { start: 0, peak: .39, end, x: reach*x, z: reach*z };
  // Give a full reversal a wider push where space permits. A narrow
  // aisle can still fit the ordinary turn if the longer step is blocked.
  if (extra > 0) {
    const wide = { ...arc, x: (reach+extra)*x, z: (reach+extra)*z };
    if (clearDeparture(legs,grid,offset,wide)) return wide;
  }
  if (clearDeparture(legs,grid,offset,arc)) return arc;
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
      if (grid.blocked[passageCell(grid,p)] !== '0' || residents.some((q) => distance(p, q) < 0.65)) {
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
  // A step along the wall comes a little closer too, but passes it by.
  const reach = .5 * distance(resident, next);
  return APARTMENT_DOORS.some(door => distance(here, door) < 2.4 &&
    (distance(resident, door) < 1 || distance(resident, door) - distance(next, door) > reach));
}

// Look through the next bend, even if the current stride points away
// from the exit. A signed door number identifies the side the cat exits
// onto. Keep that side clear for one more second past the threshold.
export function trailDoorAhead(leg: CatMotionLeg, elapsed: number, offset: Vec3) {
  'worklet';
  if (leg.kind !== 'walk' || leg.supportId || !leg.costs || !leg.trailLength) return 0;
  let previous: Vec3 | undefined;
  let cleared = 0;
  for (let i=-4; i<=15; i++) {
    const t = elapsed + i*.32;
    const progress = catTravelProgress(t,leg.duration,leg.ramp,leg.initialRate,0);
    const p = translated(catPathPoint(leg.path,progress,leg.paces,leg.costs),offset);
    if (previous) for (let k=0;k<APARTMENT_DOORS.length;k++) {
      const door=APARTMENT_DOORS[k], axis=DOOR_AXES[k];
      const a=previous[axis]-door[axis], b=p[axis]-door[axis];
      if (a*b>0 || a===b) continue;
      const side=2-axis;
      const across=previous[side]+(p[side]-previous[side])*a/(a-b);
      if (Math.abs(across-door[side]) >= .66) continue;
      const pass = Math.sign(b-a)*(k+1);
      // The hind feet are past the sill after one more stride. Keep
      // the reservation unless a second door needs a walker to move.
      if (i < 0) cleared = pass;
      else return pass;
    }
    if (t>=leg.duration) break;
    previous=p;
  }
  return cleared;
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
    for (; i < end && left > 0; i++) {
      const next = lanes[i], d = distance(last, next);
      if (left > 0 && d > .001) {
        const f = Math.min(1, left / d);
        at = [last[0] + (next[0] - last[0]) * f, next[1], last[2] + (next[2] - last[2]) * f];
      }
      left -= d;
      last = next;
    }
    i = end + 1;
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
  // Every reservation tests the same few instants on this stride. Sample
  // lazily so distant residents cost no additional path lookups.
  let start: Vec3 | undefined, t12: Vec3 | undefined, t24: Vec3 | undefined,
    t36: Vec3 | undefined, t48: Vec3 | undefined, escape: Vec3 | undefined;
  const delay = previous?.delay ?? 0;
  for (let i = 0; i < count; i++) {
    const q = residents[i];
    const d = distance(p, q);
    if (d > (trail ? 2.2 : 1.55) || distance(next, q) >= d) continue;
    // Reservations are advisory. A new lane may be drawn over a
    // departing cat at the start of the next human errand.
    if (i >= 3 && (delay > 0.46 || distance(start ??= at(0), q) < 0.86 || d < 0.67 || trail && !imminent(q, residents))) continue;
    // Match the planner's swept gap on a tangent pass. Looking only at
    // the current distance makes the cat creep beside a stationary dog.
    const gap = passGap(q, beside);
    if (distance(t48 ??= at(elapsed + .48), q) < gap || d < (trail ? gap : .78) ||
        trail && (distance(next,q) < gap || distance(t12 ??= at(elapsed + .12),q) < gap ||
          distance(t24 ??= at(elapsed + .24),q) < gap || distance(t36 ??= at(elapsed + .36),q) < gap)) {
      const braking = trail ? Math.max(.46, distance(p,next)**2 / Math.max(1e-6,12*dt*dt)) : .46;
      // Following a blocked lane at a fraction of a stride can keep the
      // moving join out of reach. Plant while there is still space for a
      // new approach. A predicted lane alone never forces this stop.
      // At the finish there is no bypass. Leave the last step available
      // for the original destination as soon as the occupant moves off.
      const boxed = trail && i < 3 && !beside && delay >= .46 && d < .82 && (previous?.speed ?? 1) < .25 &&
        distance(p, escape ??= at(elapsed + 1.25)) > 1;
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
  // Recover within a stride once a crossing opens. Cap the rise in
  // ground speed as well as the playback rate on a fast straight.
  const recovery = trail ? Math.min(4, 5.5 * dt / Math.max(.001, distance(p,next))) : 2.7;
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

// Plant for a pass behind a slow walker. Maple can trot out of the
// lane, so keep following her with the ordinary swept-distance brake.
function followingPerson(here: Vec3, ahead: Vec3, lanes: Vec3[]) {
  'worklet';
  const next = residentsAt(lanes, .55);
  const dx = ahead[0] - here[0], dz = ahead[2] - here[2];
  const threshold = .65 * Math.hypot(dx, dz);
  for (let i = 0; i < 2; i++) {
    const q = lanes[i], p = next[i];
    if (distance(here, q) >= 1.2) continue;
    const u = p[0] - q[0], v = p[2] - q[2], step = Math.hypot(u, v);
    if (step > .15 && dx*u + dz*v > threshold*step) return true;
  }
  return false;
}

// A new errand can turn a walker round while the cat creeps past, back
// over the floor it is about to use. True if their next steps end on the
// line ahead and the cat can't get through first.
function turnsAcross(at: (t: number) => Vec3, elapsed: number, lanes: Vec3[]) {
  'worklet';
  const here = at(elapsed), next = residentsAt(lanes, 1.3);
  for (let j = 0; j < 3; j++) {
    const q = lanes[j], p = next[j];
    if (distance(here, q) > 1.2 || distance(p, q) < .25) continue;
    let now = Infinity, then = Infinity, side = 0, other = 0, last = here;
    for (let lead = .1; lead < 1.3; lead += .1) {
      const step = at(elapsed + lead), x = step[0] - last[0], z = step[2] - last[2];
      const a = distance(step, q), b = distance(step, p);
      // Which side of the line they are on now, and will be on then.
      if (a < now) { now = a; side = (q[0] - step[0]) * z - (q[2] - step[2]) * x; }
      if (b < then) { then = b; other = (p[0] - step[0]) * z - (p[2] - step[2]) * x; }
      last = step;
    }
    if (then < .73 && (then < now - .1 || side * other < 0)) return !clearsWalkers(at, elapsed, lanes, 0);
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
        !(run.stepTo && flightBlocked(end, scenePoint(run.stepTo), residents, delay))) {
      // The landing itself can clear a resident by centimetres while
      // the first stride runs straight into them. Try a different drop
      // before pushing off. Never hold indefinitely for a forecast.
      if (delay >= .25 || run.animation !== 'jumpOff' || run.stepTo || hop?.kind !== 'walk' ||
          !hop.trailLength || hop.supportId || hop.animation || residents.length < 3) return;
      if (distance(end, residents[0]) > 1.3 && distance(end, residents[1]) > 1.3 && distance(end, residents[2]) > 1.3) return;
      const ahead = scenePoint(catPathPoint(hop.path,
        catTravelProgress(.55, hop.duration - (hop.turnDuration ?? 0), hop.ramp, hop.initialRate), hop.paces, hop.costs));
      if (!flightBlocked(end, ahead, residentsAt(residents, run.duration - elapsed))) return;
    }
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
    // A nearby dog can reserve a stretch of floor that will be clear
    // by the time the cat gets there. Check their positions together
    // before braking. Keep the usual priority at doors and takeoffs.
    if (trail && !run.initialRate && hop?.kind !== 'hop' && (previous?.speed ?? 1) > .6 &&
        (delayedCrossing(here, residents) || distance(here, residents[2]) < 2.6) && !nearTrailDoor(here) &&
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
          (!hop || followingPerson(here, ahead, residents)) &&
          !clearsWalkers(at, elapsed - turn, residents, 0)) {
        // Leave room to turn on a floor route. A jump approach has
        // its own brake below, with the landing and takeoff in view.
        limit = 0;
      }
    }
    // Creeping on would only bring the cat up against them. Plant while
    // there is still room to leave on the side they came from. Only when
    // setting off, below 1.8 m/s. A run needs the ordinary brake.
    if (trail && hop?.kind !== 'hop' && (previous?.speed ?? 1) < .35 && !run.passBeside &&
        distance(here, at(elapsed - turn + .1)) < .18 && turnsAcross(at, elapsed - turn, residents)) limit = 0;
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
  return { ...leg, skidTurn: undefined, turnDuration: pivot || undefined, duration: leg.duration - (leg.turnDuration ?? 0) + pivot };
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
    let grazing = false;
    for (let j = 0; j < 3; j++) {
      const gap = distance(at, residents[j]), margin = passGap(residents[j], leg.passBeside);
      if (gap < margin) return lead;
      if (gap < margin + .25) grazing = true;
    }
    // A galloping cat covers almost half a metre between forecasts.
    // Sample the intervening stride near a shoulder, where a brief
    // tangent crossing can be the last chance for a moving join.
    if (grazing && !hop && leg.cutWindows?.length && lead > .32) {
      const mid = scene(catPathPoint(leg.path, catTravelProgress(t-.07, actionDuration, leg.ramp, leg.initialRate, exit), leg.paces, costs));
      const others = residentsAt(lanes, delay+lead-.07);
      for (let j=0; j<3; j++) if (distance(mid,others[j]) < passGap(others[j],leg.passBeside)) return lead-.07;
    }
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

// The longest loop, in extra seconds, worth taking around someone who is
// walking. Easing in behind them costs about one second.
const LONGEST_LOOP = 3.5;

// Plan at a future footfall. A late reply cannot rewind the cat, and
// a sharp reversal still needs a planted pivot instead of a moving join.
export function movingDetourSearch(floor: Floor, legs: CatMotionLeg[], elapsed: number,
  offset: Vec3 | undefined, world: NativeRoomWorld) {
  // A forecast, its end and the fallback often describe identical
  // obstacles. Share failed searches too, only for this exact footfall.
  const tried = new Map<string, ReturnType<typeof joinDetour>>();
  const present = legs.reduce((total, leg) => total + leg.duration, -elapsed);
  // Only a search for someone on the move passes their lanes. The plain
  // fallbacks after it are for the same encounter. Anyone standing still
  // has to be passed, however long the way around.
  let walking = false;
  return (occupants: Vec3[], lead = .16, lanes?: Vec3[]) => {
    walking ||= !!lanes;
    const route = search(occupants, lead, lanes);
    // Shorter loops are turned down while the meeting is still a stride
    // away. Don't settle for a far longer one at the last footfall. Brake
    // and look again, as the walker opens a better line with every step.
    if (route && walking) {
      // A single arc can be reconsidered on the next stride. A chain
      // of jumps needs more room to reach a safe take-off.
      const limit = route.legs.length === 1 && route.legs[0].kind === 'walk'
        ? TRAIL_LOOKAHEAD + .35 : LONGEST_LOOP;
      if (route.join - elapsed + route.duration > present + limit) return;
    }
    return route;
  };
  function search(occupants: Vec3[], lead: number, lanes?: Vec3[]) {
    // A bend can need a lower speed than the cat has at the next footfall.
    // Then brake along the present line first and turn a stride later.
    const plan = (around: Vec3[]) => {
      const key = lead + ':' + around.join(';');
      if (!tried.has(key)) tried.set(key, joinDetour(floor, legs, elapsed, around, offset, world, lead, 0) ??
        joinDetour(floor, legs, elapsed, around, offset, world, lead, .36));
      return tried.get(key);
    };
    const route = plan(occupants);
    if (!route || !lanes) return route;
    // With lanes, refuse a pass that meets someone or that the dog would
    // step into.
    const scene = (p: Vec3) => offset ? translated(p, offset) : p;
    const meets = (steps: CatMotionLeg[]) => trailMeeting(steps, 0, lanes, scene, lead);
    const clear = (steps: CatMotionLeg[]) => meets(steps) === undefined && !drawsSidestep(steps, lanes, scene, lead);
    const open = clear(route.legs);
    // The first line that fits can lead a long way around someone who is
    // about to leave, or straight into their next steps. While there is
    // still room, compare it with a line around the end of those steps.
    // Within a stride of the walker it is quicker to ease in behind them.
    const left = legs.reduce((total, leg) => total + leg.duration, -route.join);
    if (open && route.duration <= left + .5 || (trailMeeting(legs, elapsed, lanes, scene) ?? 0) <= .8) return open ? route : undefined;
    const last = residentsAt(lanes, 3), beyond = plan(last);
    if (beyond && (!open || beyond.duration < route.duration) && clear(beyond.legs)) return beyond;
    if (open) return route;
    // Otherwise go around both the meeting and the end in one pass.
    const again = meets(route.legs);
    const both = again !== undefined && plan([...occupants, ...residentsAt(lanes, lead + again), ...last]);
    if (both && clear(both.legs)) return both;
  }
}

// Preserve both tangents through a short join, including the seam
// between an incoming braking stride and the first grid bypass.
function blendJoin(prefix: Vec3[], tail: Vec3[], clear: (a: Vec3,b: Vec3) => boolean, pinned = false) {
  const n = prefix.length-1, seam = prefix[n];
  for (const reach of [.48,.3,.18]) {
    // At a saved start, curve the approach up to the gate and match
    // the outgoing tangent there. Keep every sample after it intact.
    let i=n-1, j=0;
    while (i>1 && distance(prefix[i],seam)<reach) i--;
    if (!pinned) {
      j=1;
      while (j<tail.length-2 && distance(tail[j],seam)<reach) j++;
    }
    const a=prefix[i], b=tail[j], left=distance(a,seam), right=pinned ? left : distance(b,seam);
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
    if ((pinned || arc.some(p=>distance(p,seam)<.19)) && arc.every((p,k) => !k || clear(arc[k-1],p)))
      return prefix.slice(0,i).concat(arc,tail.slice(j+1));
  }
  return prefix.concat(tail.slice(1));
}

// A bypass can fold back across its braking stride. Join two cubics
// at the tip with a shared tangent. Check every chord before replacing
// the turn, preserving the first velocity sample and the later loops.
function roundBypass(path: Vec3[], scale: number, clear: (a: Vec3,b: Vec3) => boolean) {
  let tip = 2;
  while (tip+1 < path.length && distance(path[0],path[tip]) < 2 &&
      distance(path[0],path[tip]) <= distance(path[0],path[tip+1])) tip++;
  if (tip+1 >= path.length || distance(path[0],path[tip]) >= 2) return;
  const a = path[1], b = path[tip];
  const reach = distance(a,b);
  if (reach < .45) return;
  let end = tip+1;
  while (end < path.length && distance(b,path[end]) <= 1) end++;
  const c = path[end];
  if (end >= path.length-1 || turnBetween(bearing(a,b),bearing(b,c)) <= 2.55) return;
  if (pathLength(path.slice(1,end+1)) > reach+distance(b,c)+.2) return;
  const entry = bearing(path[0],a), exit = bearing(c,path[end+1]);
  const side = Math.sign(Math.sin(exit-entry)) || 1;
  const tangent = bearing(a,b)+side*Math.PI/2;
  const handle = Math.min(1.35*scale, .5*reach);
  const arc: Vec3[] = [a];
  const half = (from: Vec3, to: Vec3, start: number, stop: number) => {
    const length = distance(from,to);
    for(let i=1;i<=32;i++) {
      const t=i/32, u=1-t, w=t*t*(3-2*t);
      const h=3*t*u*u*(from===a ? .48*length : handle);
      const k=3*t*t*u*(from===a ? handle : .48*length);
      const p: Vec3 = [from[0]+(to[0]-from[0])*w+h*Math.sin(start)-k*Math.sin(stop), FLOOR_Y,
        from[2]+(to[2]-from[2])*w+h*Math.cos(start)-k*Math.cos(stop)];
      if(!clear(arc.at(-1)!,p)) return false;
      arc.push(p);
    }
    return true;
  };
  if (half(a,b,entry,tangent) && half(b,c,tangent,exit)) {
    path.splice(1,end,...arc);
    return arc.length;
  }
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
  // A replay join may be converted into a different room's frame.
  // Match its unchanged tail there, before conversion loses point identity.
  const deferCuts = leg.replayJoin === undefined;
  const route = catTrailDetour(floor, legs, join + braking, turn.position, occupants, offset, world.catScale, world, true,
    braking ? catMotionSample(legs, join + braking - strideSample).position : before.position, deferCuts);
  let first = route?.legs[0];
  if (!route || !first || !floorRun(first) || first.through || first.turnDuration || !first.paces) return;
  let rounded = false;
  if (braking) {
    const prefix: Vec3[] = [];
    for (let t = 0; t < braking - .001; t += .04) prefix.push(catMotionSample(legs, join + t).position);
    const seam = first.path[0];
    const room = offset && PLAN_ROOMS.find(r => distance(apartmentOffset(r.id),offset) < .001);
    const bend = turnBetween(bearing(prefix[prefix.length-1],seam),bearing(seam,first.path[1]));
    const freeJoin = first.replayJoin === undefined && route.legs.length === 1;
    const map = room && freeJoin && (bend > .5 || leg.cutWindows?.length) &&
      floorClearance(floor,world.catScale);
    const clear = (a: Vec3,b: Vec3) => !!room && !!offset && !!map &&
      map.clear([a[0]+room.x,a[1],a[2]+room.z],[b[0]+room.x,b[1],b[2]+room.z]) &&
      !flightBlocked(translated(a,offset),translated(b,offset),occupants) &&
      occupants.every(q => distance(translated(b,offset),q) >= .73);
    const path = map && offset && room && bend > .5
      ? blendJoin([...prefix,seam],first.path,clear)
      : prefix.concat(first.path);
    // Keep the conservative braking schedule across doorways. Changing
    // it after a join can put the cat back in a crossing walker's lane.
    const local = map && room && leg.cutWindows?.length && path.every(([x,,z]) =>
      x+room.x >= room.left && x+room.x <= room.left+room.width &&
      z+room.z >= room.top && z+room.z <= room.top+room.depth);
    const arc = local ? roundBypass(path,world.catScale,clear) : undefined;
    rounded = !!arc;
    const resume = local ? resumedCuts(leg,path) : undefined;
    first = { ...first, path, trailLength: pathLength(path), costs: undefined,
      replayJoin: first.replayJoin === undefined ? undefined : first.replayJoin + path.length - first.path.length,
      ...catWalkTiming(path, world.catScale, 'run', undefined, false, 'gallop', undefined, 'standing', speed,
        arc || resume?.length ? { resume, bypassArc: arc } : undefined) };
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
  // Only an accepted splice needs a skid envelope. Timing, traffic
  // sampling and the entry-speed checks above never use cutWindows.
  if (braking || deferCuts) recoverTrailCuts(leg, route.legs[0], costs, floor, world.catScale, offset, rounded);
  return { ...route, join };
}

// Only reuse the consecutive, unchanged tail, never an earlier crossing
// at the same coordinates. Keep the first stride under bypass control.
function resumedCuts(original: CatMotionLeg, path: Vec3[]) {
  if (!original.cutWindows?.length || !original.paces) return;
  const resume: number[] = [];
  const costs = original.costs ?? catPathCosts(original.path, original.paces);
  const shift = original.path.length-path.length;
  let first = path.length;
  while (first>0 && first+shift>0 && path[first-1]===original.path[first-1+shift]) first--;
  for (let i=first;i<path.length;i++) {
    const index=i+shift;
    if (costs[index]-costs[first+shift]<.45) continue;
    const t=costs[index]/costs[costs.length-1];
    if (original.cutWindows.some(([a,b])=>t>=a && t<=b)) resume[i] = original.paces[index];
  }
  return resume;
}

const apartmentOrigin = PLAN_ROOMS.find(room => room.id === APARTMENT_ORIGIN)!;

// A bypass changes the pace table, even where it rejoins the same
// stroke. Check the new line against the wider household grid and
// index the open stretches by progress, including at a self-crossing.
// This only changes the pose. Do not retime a pass around a resident.
function recoverTrailCuts(original: CatMotionLeg, run: CatMotionLeg, costs: number[], floor: Floor, scale: number, offset?: Vec3, rounded = false) {
  if (!original.cutWindows?.length || !floorRun(run) || run.through || !offset || run.passBeside) return;
  const total = costs[costs.length-1];
  if (total < 3) return;
  const windows: [number,number][] = [];
  const resumed = original.replayJoin !== undefined ? resumedCuts(original,run.path) : undefined;
  let slide: ReturnType<typeof apartmentClearance> | undefined;
  // The checked arc already matches the incoming stride. Let the hips
  // keep their momentum unless the wider clearance checks below fail.
  let start = rounded ? 0 : 1.5;
  for (let i=0;i<run.path.length;i++) {
    if (resumed?.[i] !== undefined) continue;
    const p = translated(run.path[i],offset);
    // Keep the outside hock clear on both leads. Reserve time to grip
    // again before a doorway, furniture or a narrow gap.
    if (catFloorFree(floor,p) && !APARTMENT_DOORS.some(q => distance(p,q)<.75)) {
      if (catFloorFree(floor,[p[0]-.12,p[1],p[2]]) && catFloorFree(floor,[p[0]+.12,p[1],p[2]]) &&
          catFloorFree(floor,[p[0],p[1],p[2]-.12]) && catFloorFree(floor,[p[0],p[1],p[2]+.12])) continue;
      // The grid already gives walls 36 cm of space before rounding
      // to 9 cm cells. Check a marginal flank against the actual trim
      // and furniture before cancelling the whole slide on both sides.
      if (floor.rooms) {
        slide ??= apartmentClearance(floor.rooms, scale, .26, .17);
        if (slide.free([p[0]+apartmentOrigin.x,p[1],p[2]+apartmentOrigin.z])) continue;
      }
    }
    const end = costs[Math.max(0,i-1)] - 1.5;
    if (end > start) windows.push([start/total,end/total]);
    start = costs[Math.min(i+1,costs.length-1)] + .8;
  }
  if (total > start) windows.push([start/total,1]);
  run.cutWindows = windows;
}

// JS only. Measure from the current stroke time
// so crossing an earlier part of a loop cannot send the cat back around it.
// Every perch and the finish stay as drawn. Only change takeoffs and floor
// landings after a brief wait, but validate every detour from the first try.
export function catTrailDetour(floor: Floor, legs: CatMotionLeg[], elapsed: number, position: Vec3,
  occupants: Vec3[], offset: Vec3 | undefined, scale: number, world?: NativeRoomWorld, changeJump = !!world, incoming?: Vec3, deferCuts = false) {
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
        true, incoming && local(incoming), deferCuts);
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
  return localDetour(floor, legs, elapsed, position, occupants, offset, scale, world, changeJump, incoming, deferCuts);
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
  changeJump: boolean, incoming?: Vec3, deferCuts = false) {
  const { leg, index, actionTime, actionDuration } = catMotionTiming(legs, elapsed);
  // A descent can replace the next floor run before its first step.
  // Protect the start during that jump as well as on the approach.
  const approach = legs.find((step, i) => i >= index && step.replayJoin !== undefined);
  const marker = approach?.replayJoin;
  const start = marker === undefined ? undefined : approach?.path[marker];
  let pending = !!start;
  if (start && approach === leg && marker !== undefined) {
    const costs = leg.costs ?? catPathCosts(leg.path,leg.paces);
    const exit = leg.through ? catWalkExitRate(actionDuration, leg.ramp, leg.initialRate) : 0;
    const progress = catTravelProgress(actionTime, actionDuration, leg.ramp, leg.initialRate, exit);
    pending = costs[marker] > progress * costs[costs.length-1] && distance(position,start) >= .08;
  }
  // A bypass can pass through the start and merge farther along the
  // drawing, e.g. if the first stride after the flag is occupied.
  // Validate the new part only, before a later loop crosses the flag.
  const scene = (p: Vec3) => offset ? translated(p, offset) : p;
  const keepStart = (steps: CatMotionLeg[]) => {
    if (!pending || !start || !approach || steps.includes(approach)) return true;
    for (const step of steps) {
      if (legs.includes(step)) break;
      if (!floorRun(step)) continue;
      let nearest = .08, marker = -1;
      for (let i=0; i<step.path.length; i++) {
        const d = distance(step.path[i],start);
        if (d < nearest) { nearest = d; marker = i; }
        else if (marker >= 0 && d > .08) break;
      }
      if (marker >= 0) {
        step.replayJoin = marker;
        return true;
      }
    }
    return false;
  };
  const solve = (around: Vec3[]) => {
    const plan = (pin: boolean) => detourAround(floor, legs, elapsed, position, around, offset, scale, world, changeJump, incoming, pin);
    let route = plan(pending);
    if (pending && start && (!route || !keepStart(route.legs))) {
      const flag = scene(start);
      if (around.some(p => distance(p,flag) < .73)) return;
      route = plan(false);
      if (!route || !keepStart(route.legs)) return;
    }
    const first = route?.legs[0];
    if (!deferCuts && first && leg.cutWindows?.length && first !== leg && floorRun(first)) {
      recoverTrailCuts(leg,first,catPathCosts(first.path,first.paces),floor,scale,offset);
    }
    return route;
  };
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
  // Without any route it is quicker to wait for them to move off.
  const behind = route && passBehind();
  if (behind && behind.duration + 1 < route.duration) return behind;
  const first = route?.legs[0];
  if (!first || !floorRun(first) ||
      pathLength(first.path) < 1.5 * distance(position, first.path[first.path.length - 1])) return route;
  const direct = solve(occupants.filter(kept));
  return direct && direct.duration + 1.5 < route.duration ? direct : route;

  // Nobody is on their present spot and on their next steps at once.
  // Blocking both doubles the cat back around floor that is clear by the
  // time it has turned. Aim behind the walker instead, but only along a
  // line that clears them at every moment on the way.
  function passBehind() {
    const walks = occupants.slice(0, 3).map(q => [q]);
    // The steps are listed walker by walker. Give each one to a single
    // walker, so that someone standing nearby keeps their place.
    let owner = 0;
    for (const q of occupants.slice(3)) {
      const next = walks.findIndex((steps, i) => {
        const last = steps[steps.length - 1];
        return i >= owner && distance(q, last) < .41 && distance(q, steps[0]) > distance(last, steps[0]) + .001;
      });
      if (next < 0) continue;
      owner = next;
      walks[owner].push(q);
    }
    // Someone turning or shuffling on the spot is not leaving it.
    const leaves = (steps: Vec3[]) => distance(steps[0], steps[steps.length - 1]) > .6;
    if (!walks.some(steps => leaves(steps) && distance(here, steps[0]) < 2.6)) return;
    const lanes = [...occupants.slice(0, 3), ...walks.flatMap(steps => [...steps.slice(1), [LANE_END, 0, LANE_END] as Vec3])];
    const detour = solve([...walks.flatMap(steps => leaves(steps) ? steps.slice(-1) : steps),
      ...occupants.filter((q, i) => i > 2 && kept(q, i))]);
    const step = detour?.legs[0];
    if (!detour || !step || !floorRun(step)) return;
    // The feet stay planted for the turn away from the old line.
    const old = catMotionSample(legs, elapsed + .05).position;
    const angle = distance(old, position) > .001
      ? turnBetween(bearing(position, old), bearing(step.path[0], step.path[1])) : 0;
    const turn = angle > .35 ? catTurnDuration(angle) : 0;
    // A walker often finishes a turn before the first step. Allow for
    // half a second of that as well as for leaving at once.
    for (const late of [0, .5]) for (let t = 0; t < TRAIL_LOOKAHEAD; t += .07) {
      const cat = scene(catMotionSample(detour.legs, t).position);
      // Someone brushing past the resting cat is as close on any line.
      if (residentsAt(lanes, turn + t - late).some(q => distance(cat, q) < Math.min(.73, distance(here, q) - .001))) return;
    }
    return detour;
  }
}

function detourAround(floor: Floor, legs: CatMotionLeg[], elapsed: number, position: Vec3,
  occupants: Vec3[], offset: Vec3 | undefined, scale: number, world: NativeRoomWorld | undefined,
  changeJump: boolean, incoming: Vec3 | undefined, pinStart: boolean) {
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
  // Many candidate joins share a launch and the same occupants.
  // Build the padded occupancy grid just once for that search.
  let router: ReturnType<typeof catFloorRouter> | undefined;
  let launch: Vec3 | undefined;
  const around = (origin: Vec3, goal: Vec3, span: number, after?: Vec3) => {
    const target = shift(goal);
    if (occupants.some(q => distance(target, q) < .73) || sealedDoor(origin, goal, .73)) return;
    if (!router || launch !== origin) {
      router = catFloorRouter(floor, shift(origin), occupants);
      launch = origin;
    }
    const route = router(target);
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

  const approachWalk = (path: Vec3[], resume?: number[]): CatMotionLeg => {
    const speed = incoming && distance(path[0],position) < .001 ? distance(incoming,position)/strideSample : 0;
    return { kind: 'walk', path, trailLength: pathLength(path),
      ...catWalkTiming(path, scale, 'run', undefined, false, 'gallop', undefined, 'standing', speed,
        resume?.length ? { resume } : undefined) };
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
    const outsideRoom = [origin, goal].some(p => Math.max(Math.abs(p[0]), Math.abs(p[2])) > 2.32);
    if (outsideRoom || !incoming && floor.rooms && apartment && !nearTrailDoor(shift(origin)) &&
        neighbors.slice(0,3).some(q => distance(origin,q) < .85)) {
      // The household grid fits a dog. Check narrow gaps on both sides
      // with the cat's own footprint, including furniture across doors.
      if (!floor.rooms || !apartment || sealedDoor(origin, goal, .73)) return;
      const axis = (k: 0 | 2) => Array.from({ length: Math.ceil((Math.abs(origin[k]-goal[k])+3)/.14)+1 },
        (_,i) => Math.min(origin[k],goal[k])-1.5+i*.14);
      let route = searchFloor(origin,goal,axis(0),axis(2),scale,standing,clear);
      if (route.path.length < 2 || !outsideRoom && pathLength(route.path) > span + allowance) {
        // A chair can close the short side of an aisle. Reach the far
        // side of the furniture, keeping the full .73 m swept clearance
        // without requiring a standing jump's extra launch space.
        const wide = (k: 0 | 2) => Array.from({ length: Math.ceil((Math.abs(origin[k]-goal[k])+4.4)/.12)+1 },
          (_,i) => Math.min(origin[k],goal[k])-2.2+i*.12);
        route = searchFloor(origin, goal, wide(0), wide(2), scale,
          p => neighbors.every(q => distance(p,q) >= .74) && apartment.free(global(p)), clear);
      }
      if (route.path.length > 1 && pathLength(route.path) <= span + allowance)
        return [approachWalk(roundedApproach(route.path))];
      if (outsideRoom) return;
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

  // When both sides of a loop hit the same occupant, move its whole
  // turning arc sideways. Fade the shift along the entry and exit.
  function passLoop(path: Vec3[], costs: number[], peak: number, obstacle: Vec3) {
    let end = peak;
    for (let i=peak+1;i<path.length && costs[i]-costs[peak]<4;i++) {
      if (distance(path[i],obstacle)<.85) end=i;
    }
    const length = costs[costs.length-1];
    if (costs[end]-costs[peak]<1.35 || costs[peak]<1.7 || length-costs[end]<.9) return;
    // A long straight pass never needs a loop correction. Require a
    // return towards the same point, and keep door crossings intact.
    if (distance(path[peak],path[end]) > .8*(costs[end]-costs[peak]) || !room || !apartment) return;
    let begin=peak;
    while (begin>1 && distance(path[begin],obstacle)<.95) begin--;
    const heading=bearing(path[0],path[peak]);
    const start=Math.max(.38,costs[peak]-2.1), finish=Math.min(length-.18,costs[end]+2.5);
    // Try the normals to the approach first, then room-aligned shifts.
    for(const angle of [heading-Math.PI/2, heading+Math.PI/2,heading+Math.PI,0,Math.PI,-Math.PI/2,Math.PI/2]) {
      const x=Math.sin(angle), z=Math.cos(angle);
      let amount=0;
      for(let i=begin;i<=end;i++){
        const dx=path[i][0]-obstacle[0], dz=path[i][2]-obstacle[2];
        // Intersect this sample's displacement ray with the clearance
        // circle. One common shift keeps the apex and both leads intact.
        const d=.97*.97-(dx*z-dz*x)**2;
        if(d>0) amount=Math.max(amount,Math.sqrt(d)-dx*x-dz*z);
      }
      if(amount>1.38) continue;
      const result=[path[0]];
      for(let i=1;i<path.length;i++){
        const t=Math.max(0, Math.min(1,(costs[i]-start)/(costs[peak]-start),(finish-costs[i])/(finish-costs[end])));
        const q=path[i], w=amount*t*t*(3-2*t);
        const p: Vec3 = w ? [q[0]+x*w,q[1],q[2]+z*w] : q;
        const at = global(p);
        if (at[0]<room.left || at[0]>room.left+room.width || at[2]<room.top || at[2]>room.top+room.depth ||
            !pastResidents(result[i-1],p,.82) || !apartment.clear(global(result[i-1]),at) ||
            !catFloorFree(floor,shift(p))) break;
        result.push(p);
        if(costs[i]>=finish) return result.concat(path.slice(i+1));
      }
    }
  }

  // Offset the drawn line smoothly in distance space. Reuse its timing
  // samples and return to its tangent before any planned takeoff. A final
  // run needs less floor past the resident, as the cat only has to stop.
  function passOnStride(path: Vec3[], costs: number[], peak: number, obstacle: Vec3, final: boolean) {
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
      if (span < (final ? 1 : 1.2)) return;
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
  function joinFloor(prefix: Vec3[], tail: Vec3[], pinned = false) {
    const n = prefix.length-1, seam = prefix[n];
    const raw = () => prefix.concat(tail.slice(1));
    if (n < 2 || tail.length < 3 || turnBetween(bearing(prefix[n-1],seam),bearing(seam,tail[1])) < .25) return raw();
    // A grid bypass can approach the opening from the far side of the
    // stroke. Cut out the hairpin only if the entire chord is free.
    if (!pinned && !incoming && nearTrailDoor(shift(seam)) &&
        turnBetween(bearing(prefix[n-1],seam),bearing(seam,tail[1])) > 1.55) {
      let i=n-1, j=1;
      while (i>1 && distance(prefix[i],seam)<.7) i--;
      while (j<tail.length-2 && distance(tail[j],seam)<.68) j++;
      if (clear(prefix[i],tail[j])) return prefix.slice(0,i+1).concat(tail.slice(j));
    }
    return blendJoin(prefix,tail,clear,pinned);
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
    const route = left > .1 && rejoin(origin, first, cursor, left) || rejoin(origin, first, cursor);
    // A stationary resident can cover both halves of a hairpin. Try
    // the next clear stride on this same floor run before giving up.
    if (route || incoming || legs[first+1] || !drawn && !legs[first].cutWindows?.length) return route;
    return rejoin(origin, first, cursor, 3.1);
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
      // A replacement drop can land short of a checkpoint at the
      // very first floor sample. Run to that point before moving on.
      const begin = pinStart && index !== sample.index && leg.replayJoin === 0 ? 0 : index === first ? cursor : 1;
      const checkpoint = pinStart && leg.replayJoin !== undefined && (index !== sample.index || leg.replayJoin >= begin)
        ? leg.replayJoin : undefined;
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
          const loop = !next && checkpoint===undefined && leg.cutWindows?.length && leg.paces &&
            passLoop(path,costs,peak,obstacle);
          const arc = loop || passOnStride(path,costs,peak,obstacle,!next);
          if (arc) {
            // Both offsets preserve the sample order. At the edges of a
            // sidestep the line has barely moved. Keep the original pace
            // there so the preceding door turn doesn't become a new start.
            const resume = loop ? leg.paces?.slice(cursor-1)
              : (!next || next.kind==='hop' && leg.replayJoin !== undefined) ? resumedCuts(leg,arc) ?? [] : undefined;
            if (!loop && !next && resume && leg.paces && leg.cutWindows?.length) {
              for (let j=1; j<peak && distance(path[j],arc[j])<.14; j++) {
                if (turnBetween(bearing(path[j-1],path[j]),bearing(arc[j-1],arc[j]))>.14) break;
                resume[j] = leg.paces[cursor+j-1];
              }
            }
            const run = approachWalk(arc,resume);
            if (!next || next.kind==='hop') {
              run.exitHeading=leg.exitHeading;
              run.exitTurnTime=leg.exitTurnTime;
            }
            return [run, ...legs.slice(index+1)];
          }
        }
      }
      for (let i = begin; i <= (checkpoint ?? leg.path.length - 1); i++) {
        const goal = leg.path[i];
        span += distance(at, goal);
        at = goal;
        if (span > reach && i > 1) break;
        const last = i === leg.path.length - 1;
        if (span < attempt && i !== checkpoint && !(last && !next)) continue;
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
        const pinned = checkpoint !== undefined && tail[checkpoint] - tail[i] < .8;
        const path = next?.runningPush ? prefix.concat(leg.path.slice(i+1)) : joinFloor(prefix,leg.path.slice(i),pinned);
        const resume = !next ? resumedCuts(leg,path) : undefined;
        const timing = next?.runningPush ? launchTiming(path, next, scale)
          : catWalkTiming(path, scale, 'run', undefined, !!leg.through, 'gallop', undefined, 1,
            incoming ? distance(incoming,position)/strideSample : 0, resume?.length ? { resume } : undefined);
        if (!timing) continue;
        return [{ kind: 'walk', path, trailLength: pathLength(path), drawn: drawnFrom(leg, tail, i), ...timing,
          ...(next?.runningPush || leg.through ? { through: true } : {}),
          ...(!next || next.kind === 'hop' ? { exitHeading: leg.exitHeading, exitTurnTime: leg.exitTurnTime } : {}),
        } as TrailLeg, ...legs.slice(index + 1)];
      }
      if (checkpoint !== undefined) break;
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
        const costs = catPathCosts(legs[index].path);
        const drawn = drawnFrom(legs[index], costs, i);
        const gate = legs[index].replayJoin;
        const pinned = pinStart && gate !== undefined && gate>=i && costs[gate]-costs[i]<.8;
        if (floorRun(finish)) steps[steps.length - 1] = {
          ...approachWalk(joinFloor(finish.path, tail, pinned)),
          passBeside: finish.passBeside, drawn,
        } as TrailLeg;
        else rest.unshift(approachWalk(tail));
      }
      const finish = steps[steps.length - 1], last = finish.path;
      const planned = legs[index];
      // Rejoining the same stride preserves both the shoulder lead
      // into a jump and a sliding reversal at the end of a floor run.
      if (floorRun(finish) && (planned.exitHeading !== undefined || floorRun(rest[0])) &&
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
    const solid = solidRoom(world, office);
    const exits = otherJumps(run, solid, flight, standing);
    if (room && run.supportId && !inRoomFloor(end, world) && floorRun(next)) {
      exits.push(...forwardDrops(solid, room, run.supportId, run.path[0], end,
        foot => standing(foot) && flight(run.path[0], foot), true));
    }
    exits.sort((a, b) => distance(a.to, end) - distance(b.to, end));
    for (const { leg: other } of exits) {
      const rest = resume(other.path[1], sample.index + 1, 1);
      if (!rest) continue;
      const arrival = bearing(other.path[0], other.path[1]);
      // Match the drawn drop's gather and recovery without mutating
      // the cached jump. The actor handles its initial turn separately.
      const drop = { ...other };
      paceTrailLaunches([drop], scale);
      return [drop, pivotFrom(arrival, rest[0]), ...rest.slice(1)];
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
    const waiting = actor.doorYield || actor.flagYield || (id !== 'maple' && frame.seconds === 0 && !actor.speed);
    const trot = id === 'maple' && trip.activity === 'sniff' && !actor.aside && frame.cat &&
      trip.path[actor.next] && dogClearsLane(actor.position, trip.path[actor.next], frame.cat.point, frame.cat);
    const clearing = actor.aside?.hurry && actor.next < actor.aside.next;
    const pace = trot ? DOG_TROT : clearing && actor.walk && actor.walk.length > .7 && !actor.walk.close
      ? DOOR_PACE : RESIDENT_PACE;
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
    const turning = actor.turn ? (1 - actor.turn.t) * turnDuration(actor.turn.angle) : 0;
    const acceleration = clearing ? DOOR_ACCELERATION : RESIDENT_ACCELERATION;
    lanes.push([LANE_END, turning / (clearing ? DOOR_TURN_RATE : 1) +
      slower * slower / (2 * acceleration * pace), pace]);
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
