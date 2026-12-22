import type { Scene } from './catalog';

// Remounting the Android system image can leave the artwork blank on replay.
export function usesFramePlayer(scene: Scene, platform: string) {
  return platform === 'android' || (platform === 'ios' && !!scene.framePlayback);
}

// Retain fractional refresh time across frames. After a long stall advance only
// to the next image, without rushing through the gesture to catch up.
export function advancePlayback(elapsed: number, delta: number, boundary: number) {
  'worklet';
  return Math.min(elapsed + delta, boundary + (delta > 50 ? 0 : 16));
}
