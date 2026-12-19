import clips from '@/constants/household-clips.json';

// Standalone, prop-free beats for either adult. No dependency on an
// apartment, inventory or world clock. Times use the exported 60 Hz track.
const reactions = {
  correct: 'jump',
  retry: 'wave',
  explain: 'talk',
  notice: 'look',
} as const;
export type HouseholdReaction = keyof typeof reactions;

export function reactionPose(cue: HouseholdReaction, seconds: number, reduceMotion = false) {
  'worklet';
  const [first, last] = clips[reactions[cue]];
  const duration = (last - first) / 60;
  const elapsed = Math.max(0, seconds);
  return {
    sample: reduceMotion ? 0 : first / 60 + Math.min(elapsed, duration),
    done: reduceMotion || elapsed >= duration,
  };
}
