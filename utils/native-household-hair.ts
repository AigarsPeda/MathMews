import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import { angleDelta } from '@/utils/household-steps';

export function householdHair(asset: FilamentAsset, manager: TransformManager, suffix: string) {
  const tips = asset.getFirstEntityByName('HairTips' + suffix);
  const head = asset.getFirstEntityByName('Head' + suffix);
  return head && tips && { head, tips, rest: manager.getTransform(tips).translation };
}

type Rig = NonNullable<ReturnType<typeof householdHair>>;
export type HairState = { yaw: number; pitch: number; speed: number; lag: number; sway: number };

// Integrate the lag of a damped follower driven by constant angular speed
// over this frame. Using angular increments avoids a spike across ±pi.
function follow(previous: number, change: number, dt: number, tau: number) {
  'worklet';
  const keep = Math.exp(-dt / tau);
  return previous * keep - change * (tau / dt) * (1 - keep);
}

export function settleHair(
  manager: TransformManager,
  identity: Mat4,
  rig: Rig,
  previous: HairState | undefined,
  seconds: number,
  speed: number,
  small: boolean,
  reduced: boolean
): HairState | undefined {
  'worklet';
  if (reduced) {
    manager.setTransform(rig.tips, identity.translate(rig.rest));
    return undefined;
  }
  const m = manager.getWorldTransform(rig.head).data;
  const yaw = Math.atan2(m[8], m[10]);
  const pitch = Math.atan2(-m[9], Math.hypot(m[8], m[10]));
  let lag = 0,
    sway = 0;
  if (previous && seconds >= 0 && seconds <= 0.1) {
    const tau = small ? 0.094 : 0.056;
    const turn = angleDelta(yaw - previous.yaw);
    const bend = pitch - previous.pitch;
    // A cut, teleport or near-vertical head invalidates the old bearing.
    if (Math.abs(turn) < 0.7 && Math.abs(bend) < 0.5 && Math.abs(pitch) < 1.32) {
      lag = seconds ? follow(previous.lag, 0.34 * turn, seconds, tau) : previous.lag;
      sway = seconds
        ? follow(previous.sway, 0.29 * bend - 0.095 * (speed - previous.speed), seconds, tau)
        : previous.sway;
      lag = Math.max(-0.104, Math.min(0.104, lag));
      sway = Math.max(-0.09, Math.min(0.09, sway));
    }
  }
  manager.setTransform(rig.tips, identity.rotate(lag, [0, 1, 0]).rotate(sway, [1, 0, 0]).translate(rig.rest));
  return { yaw, pitch, speed, lag, sway };
}
