import { Ink, Motion, Quantity, Shape } from '@/constants/puzzle-theme';
import { equationText, type EquationState } from '@/utils/bridge-models';
import { moderateScale } from '@/utils/scale';
import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { BalanceScale, balanceTilt } from './BalanceScale';
import { UnknownWell } from './kit/PuzzleKit';
import { PuzzleText as Text } from './PuzzleText';

const GAP = Shape.space.loose;
const PAN_GAP = moderateScale(22);
const PLUS = moderateScale(18);

/** Keep the surviving blocks centred as the same number lifts off each pan. */
function Units({ count, take, size, progress }: {
  count: number; take: number; size: number; progress?: SharedValue<number>;
}) {
  const shift = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress?.value ?? 0) * take * (size + GAP) / 2 }],
  }));
  const lift = useLift(progress);
  return <View style={styles.row}>
    {Array.from({ length: count }, (_, i) =>
      <Animated.View key={i} style={[styles.unit, { width: size, height: size, borderRadius: Shape.tile(size) }, i >= count - take ? lift : shift]}>
        <Text maxFontSizeMultiplier={1.3} style={[styles.digit, { fontSize: Math.min(24, size * .56) }]}>1</Text>
      </Animated.View>)}
  </View>;
}

function useLift(progress?: SharedValue<number>) {
  return useAnimatedStyle(() => {
    const p = progress?.value ?? 0;
    return { opacity: 1 - p, transform: [{ translateY: -14 * p }] };
  });
}

/** The first addition equations have one unknown and at most ten countable units. */
export function AdditionBalance({ equation, value, answerProps, checked, progress, solved = false }: {
  equation: EquationState; value?: string; checked?: boolean; progress?: SharedValue<number>; solved?: boolean;
  answerProps?: ComponentProps<typeof UnknownWell>['labelProps'];
}) {
  const { width: screen, fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(screen - moderateScale(44));
  const { b, c } = equation;
  const tilt = useSharedValue(0);
  const target = checked && value ? balanceTilt(Number(value) + b, c) : 0;
  useEffect(() => { tilt.set(withTiming(target, { duration: Motion.settle })); }, [target, tilt]);
  const room = (width - 16 - PAN_GAP) / 2;
  const columns = c <= 4 ? c : Math.ceil(c / 2);
  // Size the two pans together from the original equation. Removing units never grows the ones left.
  const size = Math.max(20, Math.floor(Math.min(moderateScale(44), (room - PLUS) / (b + 1) - GAP, (room + GAP) / columns - GAP)));
  const remaining = c - b;
  const bottom = Math.min(columns, remaining);
  const leaving = useLift(progress);
  const centre = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress?.value ?? 0) * (PLUS + GAP + b * (size + GAP)) / 2 }],
  }));
  const unitRow = (count: number, kept: number) => <Units count={solved ? kept : count} take={solved ? 0 : count - kept} size={size} progress={progress} />;
  const current = solved ? { a: 1, b: 0, c: remaining } : equation;
  const symbol = moderateScale(38) * Math.min(1.6, Math.max(1, fontScale));
  return <View style={styles.model} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <View testID={solved ? 'play-proof-equation' : 'bridge-equation'} nativeID={solved ? 'play-proof-equation' : undefined}
      accessible accessibilityLabel={equationText(current, '□')} accessibilityLiveRegion="polite" style={styles.equation}>
      <UnknownWell style={{ minWidth: symbol, minHeight: symbol }} labelProps={{ maxFontSizeMultiplier: 1.6 }} />
      <Text maxFontSizeMultiplier={2} style={styles.formula}>{equationText(current, '').trim()}</Text>
    </View>
    <BalanceScale gap={PAN_GAP} tilt={tilt} loadHeight={Math.max(moderateScale(76), 2 * size + GAP)}
      left={<View style={[styles.row, styles.left]}>
        <Animated.View style={centre}>
          <UnknownWell label={solved ? String(remaining) : value} size={size < 32 ? 'sm' : 'md'}
            style={[styles.box, { minWidth: size, maxWidth: room, height: size }, solved && styles.solved]}
            labelProps={{ ...answerProps, numberOfLines: 1, adjustsFontSizeToFit: true, maxFontSizeMultiplier: 1.4 }} />
        </Animated.View>
        {!solved && <View style={styles.row}>
          <Animated.View style={leaving}><Text maxFontSizeMultiplier={1.2} style={styles.plus}>+</Text></Animated.View>
          <Units count={b} take={b} size={size} progress={progress} />
        </View>}
      </View>}
      right={<View style={styles.stack}>
        {c > columns && (!solved || remaining > columns) && unitRow(c - columns, remaining - bottom)}
        {unitRow(columns, bottom)}
      </View>} />
  </View>;
}

const styles = StyleSheet.create({
  model: { alignSelf: 'stretch', gap: moderateScale(8) },
  equation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: moderateScale(10) },
  formula: { color: Ink.text, fontSize: moderateScale(28), fontWeight: '800', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: GAP },
  // Keep the entire draft visible on the pan, even if the addend needs the second row.
  left: { width: '100%', flexWrap: 'wrap' },
  stack: { alignItems: 'center', gap: GAP },
  unit: { alignItems: 'center', justifyContent: 'center', backgroundColor: Quantity.amber.fill },
  digit: { color: Ink.text, fontWeight: '800' },
  plus: { width: PLUS, color: Ink.text, textAlign: 'center', fontWeight: '800', fontSize: moderateScale(21) },
  box: { minHeight: 0, paddingHorizontal: 2, borderRadius: Shape.tile(44) },
  solved: { backgroundColor: Quantity.violet.light, borderColor: Quantity.violet.edge },
});
