import { PLAN_ROOMS } from '@/constants/apartment-layout';
import gaits from '@/constants/household-gaits.json';
import type { HomeRoomId } from '@/constants/home-rooms';
import { APARTMENT_ORIGIN } from '@/utils/apartment-world';
import type { Group, Scene } from '@/utils/household';
import type { Person } from '@/utils/household-day';
import type { Playback } from '@/utils/household-motion';
import type { RoomViewport } from '@/utils/native-room-camera';
import { projectWorld, type Vec3 } from '@/utils/native-room-geometry';

export function residentCrownHeight(id: Person) {
  'worklet';
  const fit = gaits.head[id];
  return (fit.eyes + fit.crownAboveEyes) * gaits.unit;
}

// One clock for the entire apartment. Only the visible stage advances it,
// in real seconds, regardless of the speed of the in-game day.
export type Reply = 'correct' | 'retry';
export type PuzzleClock = {
  remaining: number;
  count: number;
  last?: Person;
  complete?: boolean;
  reply?: { kind: Reply; expires: number };
};
export const FIRST_INVITATION = 45;
const INVITATION_INTERVAL = 240;
export const INVITATION_DURATION = 5;
export type Invitation = { id: Person; key: string; elapsed: number; reply?: Reply };

// A reaction belongs to the resident whose bubble was tapped. Drop it
// if they don't appear soon, even if the room was hidden or paused.
export function resumeInvitations(clock: { value: PuzzleClock }, complete: boolean, correct?: boolean) {
  const prior = clock.value;
  if (correct === undefined && !!prior.complete === complete) return;
  const reply: PuzzleClock['reply'] =
    prior.last && correct !== undefined
      ? { kind: correct ? 'correct' : 'retry', expires: Date.now() + 12000 }
      : undefined;
  clock.value = { ...prior, complete, reply };
}

// Opening the puzzle list from the regular home button also starts a
// quiet interval. Returning from a puzzle shouldn't trigger a new prompt.
export function deferInvitation(clock: { value: PuzzleClock }, speaker?: Person) {
  'worklet';
  const { count, last } = clock.value;
  clock.value = { remaining: INVITATION_INTERVAL, count: count + (speaker ? 1 : 0), last: speaker ?? last };
}

const origin = PLAN_ROOMS.find((r) => r.id === APARTMENT_ORIGIN)!;
const rooms = PLAN_ROOMS.map(({ id, left, top, width, depth }) => ({
  id,
  x: left - origin.x,
  z: top - origin.z,
  width,
  depth,
}));

function inView(id: Person, p: Vec3, view: RoomViewport & { room?: HomeRoomId }) {
  'worklet';
  if (!view.width || !view.height) return false;
  // Two neighbouring rooms can project onto the same part of the screen.
  const room = view.room && rooms.find((r) => r.id === view.room);
  if (room && (p[0] < room.x || p[0] > room.x + room.width || p[2] < room.z || p[2] > room.z + room.depth))
    return false;
  // The culling bounds include actors just outside the image. Require
  // the speaker's head and room for the bubble inside the actual view.
  const head = projectWorld([p[0], p[1] + residentCrownHeight(id), p[2]], view.width * view.scale);
  const x = view.x + head.x;
  const y = view.y + head.y + view.height / 2;
  return Math.abs(x) < view.width * 0.39 && y > 64 && y < view.height * 0.82;
}

export function advanceInvitation(
  current: Invitation | undefined,
  shared: { value: PuzzleClock } | undefined,
  scene: Scene,
  frame: Playback,
  points: Group<Vec3>,
  view: (RoomViewport & { room?: HomeRoomId }) | undefined,
  seconds: number
): Invitation | undefined {
  'worklet';
  if (!shared || !view) return;
  // Don't cover a player-directed activity with a puzzle prompt while
  // the first resident waits for the other to reach the furniture.
  if (scene.pendingCommand || scene.trips.alex.errand?.task || scene.trips.mia.errand?.task) return;
  const clock = shared.value;
  const reply = clock.reply;
  const bedtime = scene.night || scene.trips.alex.errand?.night || scene.trips.mia.errand?.night;
  if (reply && (bedtime || Date.now() > reply.expires)) {
    shared.value = { ...clock, reply: undefined };
    return;
  }
  if (bedtime || (clock.complete && !reply && !current?.reply)) return;
  const dt = Math.min(0.067, Math.max(0, seconds));
  if (!reply && clock.remaining > 0) {
    shared.value = { ...clock, remaining: Math.max(0, clock.remaining - dt) };
    if (!current && clock.remaining > dt) return;
  }
  if (scene.topic) return;
  if (!reply && current) {
    const elapsed = current.elapsed + dt;
    if (elapsed < INVITATION_DURATION && inView(current.id, points[current.id], view)) return { ...current, elapsed };
    return;
  }
  if (frame.request) return;
  const first = clock.last === 'alex' ? 'mia' : 'alex';
  for (const id of [first, first === 'alex' ? 'mia' : 'alex'] as const) {
    if (reply && id !== clock.last) continue;
    const trip = scene.trips[id];
    const actor = frame.actors[id];
    if (actor.walk || actor.turn || actor.fridge || actor.brace || actor.focus.warning || actor.fade < 1) continue;
    const clip = actor.clip;
    const quiet =
      (clip === 'idle' || clip === 'wait' || clip === 'look') &&
      !(trip.activity === 'take' ? actor.done : trip.carrying && !(trip.activity === 'put' && actor.done));
    const seated = (clip === 'book' || clip === 'rest') && actor.seated === 1;
    if (!quiet && !seated && clip !== 'work' && clip !== 'sketch' && clip !== 'read') continue;
    if (!inView(id, points[id], view)) continue;
    if (reply) {
      shared.value = { ...clock, reply: undefined };
      return { id, key: reply.kind + '.' + id, elapsed: 0, reply: reply.kind };
    }
    const variant = clock.count % 3;
    deferInvitation(shared, id);
    return { id, key: 'puzzle' + variant + '.' + id, elapsed: 0 };
  }
}
