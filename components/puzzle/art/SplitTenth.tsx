import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { PuzzleText as Text } from '@/components/puzzle/PuzzleText';
import type { DecimalMatProps } from '@/components/puzzle/place-value/DecimalPlaceMat';
import { Ink, Quantity, Radius } from '@/constants/puzzle-theme';
import { decimalLabel, decimalTotal, type DecimalUnit } from '@/utils/decimal-models';

const places = ['ones', 'tenths', 'hundredths'] as const;
const gap = 4;
const padding = 10;
const rowGap = 8;

// The task and the solution replay both supply cubic ease-out progress.
function elapsed(progress: SharedValue<number>) {
  'worklet';
  return 1 - Math.cbrt(1 - Math.min(1, progress.get()));
}

function Part({ index, size, distance, progress }: {
  index: number; size: number; distance: number; progress: SharedValue<number>;
}) {
  const motion = useAnimatedStyle(() => {
    const time = elapsed(progress);
    const open = Math.min(1, time / .3);
    const fall = Math.max(0, Math.min(1, (time - .2 - index * .025) / .52));
    const travel = fall * fall * (3 - 2 * fall);
    return {
      transform: [{ translateY: -distance * (1 - travel) }],
      width: size + (index === 9 ? 0 : gap * (1 - open)),
      borderRadius: 4 * open,
      backgroundColor: travel > .5 ? Quantity.violet.fill : Quantity.teal.fill,
      borderBottomColor: travel > .5 ? Quantity.violet.edge : Quantity.teal.edge,
    };
  });
  return <Animated.View style={[styles.block, styles.part, { left: index * (size + gap), height: size }, motion]} />;
}

/** One rod is exactly as wide as ten loose squares. Reserve its source and
 * destination throughout the exchange so every other place stays aligned. */
export function SplitTenth({ state, viewport, preview, exchange, trace }: DecimalMatProps) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const field = viewport?.innerWidth || width - 48;
  const total = decimalLabel(decimalTotal(state), 2, i18n.language);
  const moved = state.hundredths >= 10;
  const rows = state.tenths + Number(moved);
  const size = Math.max(8, Math.min(20, Math.floor((field * .62 - 2 * padding - 9 * gap) / 10)));
  const pitch = size + gap;
  const barWidth = 10 * pitch - gap;
  const active = exchange && !exchange.disabled;
  const progress = preview?.progress;
  const remainder = useAnimatedStyle(() => {
    const shift = progress ? Math.min(1, elapsed(progress) / .38) : Number(moved);
    return { transform: [{ translateY: pitch * shift }] };
  });

  function row(unit: DecimalUnit) {
    const rods = unit === 'tenths';
    const tiles = unit === 'hundredths';
    const target = rods && active;
    const count = state[unit];
    const label = t(`decimalModels.${unit}`);
    const summary = t('decimalModels.unitCount', { unit: label, count });
    const height = rods ? rows * pitch - gap : Math.max(50, 2 * pitch - gap);
    const pieces = tiles ? count % 10 : rods && progress ? count - 1 : count;
    const blockSize = unit === 'ones' ? 50 : size;
    const content = <>
      <View style={styles.label}>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{label}</Text>
        <Text style={styles.count} maxFontSizeMultiplier={1.3}>{count}</Text>
        {target && <View style={styles.tap}>
          <MaterialCommunityIcons name="gesture-tap" size={18} color={Quantity.teal.onFill} />
          <Text style={styles.action} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.3}>{t('puzzleVisuals.tapBar')}</Text>
        </View>}
      </View>
      <View pointerEvents="none" style={{ width: barWidth, height }}>
        <Animated.View style={[rods ? styles.stack : styles.line, tiles && remainder]}>
          {Array.from({ length: pieces }, (_, i) => <View key={i} style={[styles.block,
            rods ? styles.rod : tiles ? styles.square : styles.whole,
            { width: rods ? barWidth : blockSize, height: blockSize },
            trace?.unit === unit && trace.index === i + (tiles && moved ? 10 : 0) && styles.whole]} />)}
        </Animated.View>
        {tiles && (moved || progress) && Array.from({ length: 10 }, (_, i) => progress
          ? <Part key={i} index={i} size={size} distance={size + 2 * padding + rowGap} progress={progress} />
          : <View key={i} style={[styles.block, styles.square, styles.part, { width: size, height: size, left: i * pitch }]} />)}
      </View>
    </>;
    const style = [styles.row, rods && styles.tenths, tiles && styles.hundredths];
    return target ? <Pressable key={unit} testID="decimal-exchange" accessibilityRole="button"
      accessibilityLabel={summary} accessibilityHint={exchange.label} onPress={exchange.onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}>{content}</Pressable>
      : <View key={unit} testID={`decimal-column-${unit}`} accessible accessibilityRole="image"
        accessibilityLabel={summary} accessibilityLiveRegion="polite" style={style}>{content}</View>;
  }
  return <View style={styles.board}>
    <Text style={styles.total} maxFontSizeMultiplier={1.4}>{t('decimalModels.total', { value: total })}</Text>
    {places.map(row)}
  </View>;
}

const styles = StyleSheet.create({
  board: { alignSelf: 'stretch', gap: rowGap },
  total: { color: Ink.text, fontSize: 22, fontWeight: '900', textAlign: 'center', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', padding, gap: 8, backgroundColor: Ink.tray, borderRadius: Radius.tray },
  tenths: { backgroundColor: Quantity.teal.soft },
  hundredths: { backgroundColor: Quantity.violet.soft },
  pressed: { opacity: .8 },
  label: { flex: 1, alignItems: 'center' },
  name: { color: Ink.text, fontWeight: '800', fontSize: 16 },
  count: { color: Ink.text, fontWeight: '900', fontSize: 22 },
  stack: { gap },
  line: { flexDirection: 'row', gap },
  block: { borderRadius: 4, borderBottomWidth: 2 },
  rod: { backgroundColor: Quantity.teal.fill, borderBottomColor: Quantity.teal.edge },
  whole: { backgroundColor: Quantity.amber.fill, borderBottomColor: Quantity.amber.edge, borderRadius: 9 },
  square: { backgroundColor: Quantity.violet.fill, borderBottomColor: Quantity.violet.edge },
  part: { position: 'absolute', top: 0 },
  tap: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  action: { color: Quantity.teal.onFill, fontSize: 14, fontWeight: '800', flexShrink: 1 },
});
