import { useContext, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { ProofMotion } from '@/constants/puzzle-theme';
import { PROOF_HOLD, type ProofStep } from '@/utils/operations-reveal';
import { moderateScale } from '@/utils/scale';
import { PlayProofCaption } from './PlayProofCaption';
import { canSnapshotModel, useModelPaint } from './counting/useModelPaint';
import { ProofCaption } from './kit/Focus';
import { HelpProofContext } from './kit/HelpProofContext';
import { RevealSurface } from './kit/RevealSurface';
import { useRevealBeats, type RevealBeats } from './kit/useRevealBeats';

export const proofFrameStyle = { alignSelf: 'stretch', gap: moderateScale(8) } as const;
const modelStyle = { alignSelf: 'stretch', gap: moderateScale(12), alignItems: 'center' } as const;

/** Picture help plays an operations proof slower so each beat can be read: about 4 s in all, never more than 3.5 times slower. */
const HELP_PACE_MS = 4000;

type Timing = { lead?: number; hasCanvas?: boolean; unhurried?: boolean };

export function useProof(steps: readonly ProofStep[], onSolutionShown?: () => void,
  { lead = ProofMotion.lead, hasCanvas = false, unhurried = false }: Timing = {}) {
  const help = useContext(HelpProofContext);
  const active = (unhurried && !!help) ? steps.reduce((sum, st) => sum + st.ms + (st.hold ?? PROOF_HOLD), lead) : 0;
  const slow = active ? Math.max(1, Math.min(3.5, HELP_PACE_MS / active)) : 1;
  return useRevealBeats(steps.length, {
    step: b => (steps[b]?.ms ?? ProofMotion.beat[120]) * slow,
    hold: n => (steps[n - 1]?.hold ?? PROOF_HOLD) * slow,
    awaitInitialPaint: hasCanvas && canSnapshotModel, lead, minTotal: 0, reducedSteps: true, onDone: onSolutionShown,
  });
}

/** The caption of the current committed state; the final equation replaces it on settle. */
function captionOf(beats: RevealBeats, steps: readonly ProofStep[], final: string) {
  if (beats.settled) return final;
  return steps[Math.max(0, beats.landed - 1)]?.caption ?? final;
}

/** One reveal: model, a reserved caption lane, and the shared Pause / Skip / Watch again row. */
export function ProofFrame({ beats, plan, final = plan.final, children, label, finalOnly = false }: {
  beats: RevealBeats;
  plan: { steps: readonly ProofStep[]; final: string };
  final?: string;
  children: ReactNode;
  label: string;
  finalOnly?: boolean;
}) {
  const text = finalOnly && !beats.settled ? '' : captionOf(beats, plan.steps, final);
  const [laidOut, setLaidOut] = useState(false);
  const modelRef = useModelPaint(laidOut && !beats.nativePaintPending, beats);
  return <RevealSurface beats={beats} style={proofFrameStyle}>
    <View ref={modelRef} collapsable={false} nativeID="play-proof-model" testID="play-proof-model" accessible accessibilityLabel={label} style={modelStyle}
      onLayout={({ nativeEvent: { layout } }) => setLaidOut(layout.width > 0 && layout.height > 0)}>{children}</View>
    {text ? <PlayProofCaption><View testID={beats.settled ? "play-proof-equation" : undefined} nativeID={beats.settled ? "play-proof-equation" : undefined}><ProofCaption text={text} /></View></PlayProofCaption> : null}
  </RevealSurface>;
}
