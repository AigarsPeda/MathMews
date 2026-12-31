import type { RoomCommandKind } from '@/constants/room-commands';
import type { RoomLayerItem } from '@/types/game';
import type { Beat } from '@/utils/cat-trail/drawn-trail';
import { buildRoomActivity, type RoomActivityOptions } from '@/utils/room-activities';
import { isLooseRoomToy, catScreenPoint, planLandingWalk, prepareNativeStep, updateNativeObjectPosition, type NativeRoomWorld } from '@/utils/native-room-world';

export type Stop = { id: string; kind: RoomCommandKind; item: RoomLayerItem };
export const MAX_STOPS = 6;

export function movableStop(stop: Stop) {
  const { item } = stop;
  return item.kind !== 'bed' && isLooseRoomToy(item.kind === 'toy' ? 'toy-' + item.toyId : item.decorationId);
}

export type { Beat };

// Plan the complete route before starting. Visit the next object directly
// from the previous landing, with a single return home at the end.
export function planTrail(room: RoomActivityOptions & { nativeWorld: NativeRoomWorld }, stops: Stop[]) {
  const beats: Beat[] = [];
  let world = room.nativeWorld;
  let at = world.home;
  for (const [index, stop] of stops.entries()) {
    if (index >= MAX_STOPS || (movableStop(stop) && stops.findIndex(s => s.id === stop.id) !== index))
      return { beats, blocked: index };
    const plan = buildRoomActivity({ ...room, nativeWorld: world }, 0, stop.kind, stop.id);
    if (!plan || plan.targetInstanceId !== stop.id) return { beats, blocked: index };
    for (const [i, raw] of plan.steps.entries()) {
      if (raw.returnHome && index < stops.length - 1) continue;
      const step = raw.hold ? { ...raw, hold: false, durationMs: raw.animation === 'sit' && index < stops.length - 1 ? 850 : 1550 } : raw;
      const prepared = prepareNativeStep(plan, step, catScreenPoint(at, world), world, at[1]);
      const { native } = prepared;
      if (native.blocked || !native.path.length) return { beats, blocked: index };
      plan.steps[i] = prepared;
      const previous = beats.at(-1);
      if (previous?.native.jump && step.animation?.startsWith('walk')) {
        // Look and turn toward the next stop before landing. Keep the
        // four-paw contact check used by ordinary apartment commands.
        previous.native = planLandingWalk({ ...previous.native, walkAfterLanding: true }, native, world, previous.targetInstanceId ?? previous.target);
        previous.durationMs = previous.moveMs = previous.native.duration * 1000;
      }
      at = native.path[native.path.length - 1];
      beats.push({ ...prepared, stop: index, target: stop.id,
        native: { ...native, awaitCompletion: true } });
      // The sofa supports the cat, but the ball receives the paw hit.
      // Plan the chase from the predicted floor position. Playback
      // releases the ball only on actual contact with a moving paw.
      const roll = step.sofaBallRoll;
      if (roll) {
        const moved = updateNativeObjectPosition(world, roll.ballId, roll.end);
        world = { ...moved, objects: moved.objects.map(item => item.instanceId === roll.ballId
          ? { ...item, movable: true, supportId: undefined } : item) };
      }
    }
  }
  return { beats, blocked: undefined };
}
