import digits from '@/constants/household-fingers.json';

// The same ordering drives glTF skinning, muscle levers and passive bands.
export const FINGER_BASE = 14;
export const FINGER_LIMITS = digits.flatMap((d) => d.limits);
export const FINGER_NAMES = digits.flatMap((d) => d.joints.map((j) => d.digit + j));
const power = digits.flatMap((d) => d.grip.map((x) => (x * Math.PI) / 180));
const precision = digits.flatMap((d) => d.pinch.map((x) => (x * Math.PI) / 180));

// Increment from the relaxed, already curved mesh. One angle per phalanx.
// At a firm grasp the authored contact wins over compliant displacement.
export function fingerAngles(
  weights: number[],
  offset?: number[],
  start = 0,
  typingTime?: number,
  side = 1,
  reachCurl = 0,
  waveTrail = 0
): number[] {
  'worklet';
  const grip = weights[0],
    pinch = weights[1];
  const load = grip + pinch;
  const free = Math.max(0, 1 - load * 2);
  // Lead with the knuckles and let the tips finish closing. Fade the
  // timing offset to zero before the lightest book and cloth contacts.
  // Keep the keyboard strokes and the walk's muscle-driven curl intact.
  const loose = offset || typingTime !== undefined ? 0 : Math.max(0, 1 - grip / 0.33 - pinch / 0.46);
  const sequence = loose * loose;
  // A residual prop weight decays for several frames after an interruption.
  // Bring the gesture back continuously, including on the last blended frame.
  const gesture = reachCurl * free * free;
  // Same cycle and handedness as the keyboard wrist target in handTargets.
  // Alternate index and middle at successive low points. The weight vanishes
  // as the hand leaves the desk, including a transition into another clip.
  const phase = typingTime === undefined ? 0 : 15 * typingTime + side;
  const stroke = typingTime === undefined ? 0 : pinch * (0.5 - 0.5 * Math.sin(phase)) ** 2;
  const index = 0.5 - 0.5 * Math.cos((phase + Math.PI / 2) * 0.5);
  const out: number[] = [];
  // On the return swing the outer fingers keep curling as the index
  // starts to open. Use the same joint angles for skin and muscle load.
  const turn = waveTrail && reachCurl ? 0.32 * Math.tanh(2 * waveTrail) : 0;
  for (let i = 0; i < power.length; i++) {
    // Keep the thumb clear of the cuff. A prop owns the grip entirely.
    // The little finger starts closing first. Leave the index extended
    // until the other fingers have begun to soften.
    const digit = Math.floor(i / 3);
    const curl = gesture && i < 12
      ? Math.max(0, gesture - 0.024 * (3 - digit)) * (1 - turn * (digit - 1))
      : 0;
    const lead = i < 12 ? (1 - (i % 3)) * sequence : 0;
    const goal = power[i] * (grip * (1 + 0.8 * lead) + curl) + precision[i] * pinch * (1 + 0.6 * lead);
    const tap = i < 6 ? stroke * (i < 3 ? index : 1 - index) * [0.34, 0.28, 0.14][i % 3] : 0;
    out.push(Math.max(0, goal + tap + free * (offset?.[start + i] ?? 0)));
  }
  return out;
}
