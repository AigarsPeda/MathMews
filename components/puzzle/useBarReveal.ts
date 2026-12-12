import type { barChartPlan } from '@/utils/puzzle-bars';
import { useAnimatedStyle, useDerivedValue } from "react-native-reanimated";
import { useRevealBeats } from "./kit/useRevealBeats";

export function useBarReveal(count: number, onSolutionShown?: () => void) {
  const solving = !!onSolutionShown;
  const beats = useRevealBeats(solving ? count : 0, {
    awaitInitialPaint: solving,
    onDone: onSolutionShown,
    reducedSteps: true,
    minTotal: 0,
    lead: 70,
    step: () => Math.min(850, 2600 / Math.max(1, count)),
    hold: (n) => (n === count ? 160 : 65),
  });
  const { landed, reduced } = beats;
  const clock = beats.position;
  const position = useDerivedValue(() => (reduced ? landed : clock.value));
  const settled = solving && beats.settled;
  const progress = useDerivedValue(() =>
    Math.max(0, Math.min(1, position.value - count + 1)),
  );
  return { beats, landed, position, settled, progress };
}

export function useBarGuides(
  { landed, position }: ReturnType<typeof useBarReveal>,
  { names, solving, sequential, read, count, most, low, max, help, gap }: ReturnType<typeof barChartPlan>,
  { plotLeft, axisWidth, plotWidth, plotHeight, labelHeight, readIndex }: {
    plotLeft: number; axisWidth: number; plotWidth: number; plotHeight: number; labelHeight: number;
    readIndex: number | null;
  },
) {
  const distance = plotLeft - axisWidth + (((readIndex ?? 0) + 0.5) / names.length) * plotWidth;
  const start = sequential ? landed : read ? 1 : 0;
  const traceRead = useAnimatedStyle(() => {
    const fraction = solving ? Math.min(1, Math.max(0, position.value - start)) : 1;
    const width = distance * fraction;
    return { width, left: axisWidth + distance - width };
  });
  const extremeGuide = useAnimatedStyle(() => {
    const fraction = Math.max(
      0,
      Math.min(1, position.value / Math.max(1, count)),
    );
    const initial = most ? plotHeight : 0;
    return {
      bottom:
        labelHeight -
        7 +
        initial +
        ((plotHeight * low) / max - initial) * fraction,
    };
  });
  // The highlighted gap grows up from the low bar (no fade, so it is never a see-through blend).
  const gapInset = help ? 0 : 4;
  const gapHeight = Math.max(0, (gap / max) * plotHeight - gapInset);
  const remainder = useAnimatedStyle(() => ({
    height:
      gapHeight * Math.max(0, Math.min(1, position.value - (help ? 2 : 1))),
  }));
  return { traceRead, extremeGuide, gapInset, remainder };
}
