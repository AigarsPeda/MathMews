import type { Person } from '@/utils/household-day';
import { smooth } from '@/utils/household-steps';

// Measured in each actor's own scene clock (sofaClock for seated dialogue).
export const lines = {
  standing: { alex: [0.3, 3.82], mia: [4.1, 7.7] },
  seated: { alex: [2.28, 3.97], mia: [4.1, 5.86] },
} as const;

// Speakers briefly avert their gaze as they find the words, then look back
// before handing over the turn. The listener's brow leads the answering smile.
export function conversationBeat(id: Person, seated: boolean, t: number, peerTime: number) {
  'worklet';
  const timing = seated ? lines.seated : lines.standing;
  const [start, end] = timing[id];
  const [otherStart, otherEnd] = timing[id === 'alex' ? 'mia' : 'alex'];
  const contact = seated
    ? smooth((t - (id === 'alex' ? 1.94 : 2.04)) / 0.18) * smooth(((id === 'alex' ? 6.54 : 6.27) - t) / 0.36)
    : smooth(t / 0.2) * smooth((8 - t) / 0.29);
  const age = t - start;
  const thinking = smooth((age + 0.12) / 0.19) * smooth((0.54 - age) / 0.36);
  const reply = peerTime - (otherStart + (otherEnd - otherStart) * (id === 'alex' ? 0.38 : 0.57));
  const brow = smooth(reply / 0.14) * smooth((0.61 - reply) / 0.36);
  const smile = smooth((reply - 0.13) / 0.31) * smooth((1.1 - reply) / 0.5);
  return {
    contact,
    aside: (id === 'alex' ? -0.115 : 0.1) * thinking,
    down: 0.078 * thinking,
    brow: brow * contact,
    smile: smile * contact,
    ease: id === 'alex' ? 0.075 : 0.035,
    age,
    remaining: end - t,
  };
}

export type ConversationBeat = ReturnType<typeof conversationBeat>;

// Retiming the entire planted pose also retimes the counter-motion in the
// legs. Both residents still arrive at the shared hug on the same frame.
export function conversationSample(id: Person, time: number, wave?: boolean) {
  'worklet';
  if (wave || time <= 0 || time >= 8) return time;
  const middle = smooth(time / 1.65) * smooth((8 - time) / 1.65);
  // Let Alex finish lowering his hand before Mia lifts hers to answer.
  const handoff = 0.26 * smooth((time - 2.85) / 0.95) * smooth((5.47 - time) / 1.24);
  return (
    time + middle * (id === 'mia' ? 0.39 + 0.11 * Math.sin(1.7 * time) - handoff : -0.28 + 0.07 * Math.cos(1.1 * time))
  );
}

// Two seconds from the lap to the standing mark. Alex leans forward
// longer, Mia pushes off early. Both join the walk at normal speed.
export function sofaRise(id: Person, age: number) {
  'worklet';
  return age + (id === 'mia' ? 0.13 : -0.16) * smooth(age / 0.82) * smooth((2 - age) / 1.18);
}

// The seat solver and the baked animation need the very same time.
// Alex backs in first and settles slowly. Mia checks her step before
// lowering herself, so she doesn't catch up to him during the descent.
export function sofaSample(id: Person, time: number) {
  'worklet';
  const descent = smooth(time / 0.76) * smooth((1.7 - time) / 0.94);
  const settle = (id === 'alex' ? 0.18 : -0.105) * descent;
  return time + settle - (id === 'alex' ? 0.63 : 1.21) * smooth((time - 2) / 3.8);
}
