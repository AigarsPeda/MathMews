import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import clips from '@/constants/household-clips.json';
import { smooth } from '@/utils/household-steps';
import type { Playback } from '@/utils/household-motion';
import { FINGER_NAMES } from '@/utils/household-fingers';

export function householdFingers(asset: FilamentAsset, m: TransformManager, suffix: string) {
  return [-1, 1].map((side) => {
    const bones = FINGER_NAMES.flatMap((name) => {
      const joint = asset.getFirstEntityByName(name + side + suffix);
      return joint ? [{ joint, rest: m.getTransform(joint).translation }] : [];
    });
    // Legacy outfits have complete Grip/Pinch morphs with no bones.
    return bones.length === FINGER_NAMES.length ? { side, bones } : undefined;
  });
}

function stretchFan(sample: number) {
  'worklet';
  const t = sample - clips.stretch[0] / 60;
  return 0.6 + 0.4 * smooth((t - 2.2) / 0.8) * smooth((4.25 - t) / 0.65);
}

// Follow the displayed arm even during an interrupted greeting. The
// ring and little fingers relax out of the palm as the hand comes up.
export function openGesture(actor: Playback['actors']['alex'], upper: Mat4, grip: number[]) {
  'worklet';
  const fade = smooth(actor.fade);
  const wave = (actor.clip === 'wave' ? fade : 0) + (actor.previousClip === 'wave' ? 1 - fade : 0);
  // Fan the fingers while the palm unrolls above the head. On an
  // interruption follow the frozen sample, not the incoming idle clock.
  const incoming = actor.clip === 'stretch' && fade ? stretchFan(actor.sample) * fade : 0;
  const outgoing = actor.previousClip === 'stretch' && fade < 1 ? stretchFan(actor.previous) * (1 - fade) : 0;
  return (wave + incoming + outgoing) * smooth((0.94 - upper.data[5]) / 0.48) * Math.max(0, 1 - 4 * (grip[0] + grip[1]));
}

// Estimated fan about each knuckle, in radians. Local +Z points toward
// the thumb on both hands. Never spread a closed or constrained hand.
const FAN = [-0.145, -0.024, 0.07, 0.19, -0.17];

export function articulateFingers(
  m: TransformManager,
  identity: Mat4,
  hand: ReturnType<typeof householdFingers>[number],
  angles: number[],
  spread = 0,
  trail = 0
) {
  'worklet';
  if (!hand) return;
  const turn = spread && trail ? Math.tanh(trail * 2) : 0;
  for (let i = 0; i < hand.bones.length; i++) {
    const { joint, rest } = hand.bones[i];
    const rotation =
      i >= 12 ? identity.rotate(angles[i], [1, 0, 0]) : identity.rotate(-hand.side * angles[i], [0, 0, 1]);
    // Knuckles follow the wrist through a reversal. The little finger
    // trails the index slightly more, the thumb stays opposable.
    const lag = i < 12 && i % 3 === 0 ? turn * (0.112 + 0.005 * i) : 0;
    // Share thumb opening across the first two joints so the base
    // of the thumb does not swing back through a bracelet.
    const fan = i === 13 ? -0.22 : i % 3 === 0 ? FAN[i / 3] + lag : 0;
    // A softening hand also narrows. Keep the thumb clear and retain
    // some space between neighbouring fingertips at maximum flexion.
    const width = i < 12 && spread && fan ? 1 - 0.65 * smooth(angles[i] / 0.13) : 1;
    const opened = spread && fan ? rotation.rotate(spread * fan * width, [1, 0, 0]) : rotation;
    m.setTransform(joint, opened.translate(rest));
  }
}
