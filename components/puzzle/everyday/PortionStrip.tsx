import { finishes } from '@/components/puzzle/art/finishes';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { DiagramIcon } from '../kit/DiagramIcon';
import { PuzzleText } from '../PuzzleText';
import { useProofViewport } from '../PlayProofCaption';
import { Ink, Quantity, Shape } from '@/constants/puzzle-theme';
import type { PortionVessel } from '@/utils/puzzle-capacity';
import { PaintedModel } from './PaintedModel';
import type { RevealBeats } from '../kit/useRevealBeats';

const water = Quantity.teal;
const tankHeight = 88;
const rowHeight = tankHeight + 12;

/** Before Check, show only the given volume and the capacity of one vessel.
 * The number of groups and any remainder belong to the worked solution. */
export function PortionGivens({ available, cups, label, vessel, relation }: {
  available: number; cups: number; label: string; vessel: PortionVessel; relation: string;
}) {
  const size = Math.min(60, Math.floor(available / Math.max(1, cups)));
  // The scene already pads this group. Keep the label gaps when a long prompt and keypad share the screen.
  const compact = (useProofViewport()?.availableModelHeight ?? Infinity) < 240;
  return <View style={[styles.source, { width: available }, compact && { paddingVertical: 0 }]} testID="play-entry-model" nativeID="play-entry-model"
    accessible accessibilityRole="image" accessibilityLabel={`${label}, ${relation}`}>
    {cups > 0 ? <View style={styles.cups}>
      {Array.from({ length: cups }, (_, i) => <DiagramIcon key={i} name="cup" size={size} />)}
    </View> : <View style={styles.jug}>
      <View style={styles.jugHandle} />
      <View style={styles.jugBody} />
    </View>}
    <PuzzleText style={styles.amount}>{label}</PuzzleText>
    <View style={[styles.relation, compact && { marginTop: Shape.space.group }]} testID="jug-one-vessel">
      {vessel === 'bowl' ? <View style={styles.sampleBowl}><View style={styles.bowlLip} /></View>
        : vessel === 'glass' ? <View style={styles.sampleGlass} />
        : <DiagramIcon name={vessel} size={48} />}
      <PuzzleText style={styles.rate}>{relation}</PuzzleText>
    </View>
  </View>;
}

function BowlPortion({ index, width, amount, unit, showCups, progress }: {
  index: number; width: number; amount: number; unit: number; showCups: boolean; progress: SharedValue<number>;
}) {
  const reveal = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, progress.value - index)) }));
  const size = Math.min(40, Math.floor((width - 4) / unit));
  const widthOfBowl = Math.min(62, width - 8);
  return <View style={[styles.group, { width }]} testID={`jug-tick-portion-${index}`}>
    {showCups && <View style={[styles.cups, { height: size }]}>
      {Array.from({ length: amount }, (_, i) => <DiagramIcon name="cup" key={i} size={size} />)}
    </View>}
    <Animated.View style={[styles.sampleBowl, styles.bowlTrack, { width: widthOfBowl, height: widthOfBowl / 2 }, reveal]}>
      <View style={[styles.bowlContents, { height: `${100 * amount / unit}%` }]} />
      <View style={[styles.bowlLip, amount < unit && styles.emptyLip]} />
    </Animated.View>
  </View>;
}

function Portion({ i, fraction, width, progress, vessel, pulse }: {
  i: number; fraction: number; width: number; progress: SharedValue<number>; vessel: PortionVessel; pulse: SharedValue<number>;
}) {
  const cup = vessel === 'cup';
  const handle = cup ? Math.round(width * .22) : 0;
  const bodyWidth = width - handle - 4;
  const bodyHeight = vessel === 'bottle' ? tankHeight : Math.min(tankHeight, bodyWidth * (cup ? 1 : 1.4));
  const top = (rowHeight - bodyHeight) / 2;
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: fraction > 0 && fraction < 1 ? pulse.value : 1 }] }));
  const shape = useAnimatedStyle(() => {
    const cut = Math.max(0, Math.min(1, progress.value - i));
    return {
      width: width - cut * (handle + 4), left: cut * 2, borderRadius: cut * 10,
      height: tankHeight + cut * (bodyHeight - tankHeight), top: 6 + cut * (top - 6),
      backgroundColor: fraction === 1 ? water.fill : cut > 0 ? Shape.empty : water.soft,
    };
  });
  const liquid = useAnimatedStyle(() => {
    const cut = Math.max(0, Math.min(1, progress.value - i));
    const breadth = fraction + (1 - fraction) * cut;
    return { width: `${100 * breadth}%`, height: `${breadth ? 100 * fraction / breadth : 0}%` } as const;
  });
  const reveal = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, progress.value - i)) }));
  return <Animated.View testID={`jug-tick-portion-${i}`} style={[{ width, height: rowHeight }, motion]}>
    {cup && <Animated.View style={[styles.handle, { top: top + bodyHeight * .2, width: handle * 2, height: bodyHeight * .6 }, reveal]} />}
    <Animated.View style={[styles.cell, fraction === 1 && styles.full, shape]}>
      {fraction > 0 && fraction < 1 && <Animated.View style={[styles.water, liquid]} />}
      {fraction === 1 && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, finishes.bottle, reveal]} />}
    </Animated.View>
    <Animated.View style={[vessel === 'bottle' ? styles.neck : [styles.cupLip, { top, width: bodyWidth }], reveal]} />
  </Animated.View>;
}

// Only the checked answer partitions the water. Entry always uses PortionGivens.
export function PortionStrip({ amount, unit, count, progress, available, vessel, label, beats, ready, landed, showCups = false }: {
  amount: number; unit: number; count: number; progress: SharedValue<number>; available: number; vessel: PortionVessel;
  label: string; beats: RevealBeats; ready: boolean; landed: boolean; showCups?: boolean;
}) {
  const bottle = vessel === 'bottle';
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = landed && bottle && !reduced ? withSequence(withTiming(1.1, { duration: 150 }), withTiming(1, { duration: 190 })) : 1;
    return () => cancelAnimation(pulse);
  }, [landed, bottle, reduced, pulse]);
  const tankLip = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - progress.value) }));
  const total = Math.max(1, count);
  const bowls = vessel === 'bowl';
  const minWidth = bowls ? (showCups ? 68 : 46) : 26;
  const columns = Math.min(total, Math.max(1, Math.floor(available / minWidth)));
  const width = Math.min(bowls ? (showCups ? 108 : 80) : 52, available / columns);
  const modelWidth = columns * width;
  const rows = Math.ceil(total / columns);
  return <PaintedModel testID="play-proof-model" nativeID="play-proof-model" ready={ready} beats={beats} accessible accessibilityRole="image" accessibilityLabel={label}
    style={{ width: modelWidth, height: rows * rowHeight }}>
    <View pointerEvents="none" style={styles.rows}>
      {Array.from({ length: total }, (_, i) => bowls
        ? <BowlPortion key={i} index={i} width={width} unit={unit} showCups={showCups} progress={progress}
            amount={Math.min(unit, Math.max(0, amount - i * unit))} />
        : <Portion key={i} i={i} vessel={vessel} width={width}
            fraction={Math.min(1, Math.max(0, amount / unit - i))} progress={progress} pulse={pulse} />)}
    </View>
    {!bowls && <Animated.View pointerEvents="none" style={[styles.tankLip, { width: modelWidth }, tankLip]} />}
  </PaintedModel>;
}
const styles = StyleSheet.create({
  source: { alignItems: 'center', paddingVertical: 8, gap: 6 },
  cups: { flexDirection: 'row', justifyContent: 'center' },
  group: { height: rowHeight, alignItems: 'center', justifyContent: 'center', gap: 6 },
  bowlTrack: { backgroundColor: Shape.empty, overflow: 'hidden' },
  bowlContents: { position: 'absolute', bottom: 0, width: '100%', backgroundColor: Quantity.amber.fill },
  emptyLip: { backgroundColor: Ink.trayEdge },
  jug: { width: 82, height: 74 },
  jugHandle: { position: 'absolute', top: 10, right: 0, width: 36, height: 43, borderWidth: 7, borderRadius: 16, borderColor: water.edge },
  jugBody: { width: 65, height: 74, borderRadius: 5, borderBottomLeftRadius: 14, borderBottomRightRadius: 14,
    borderBottomWidth: 5, borderColor: water.edge, borderTopWidth: 9, borderTopColor: water.light, backgroundColor: water.fill },
  amount: { fontSize: 21, fontWeight: '800', color: Ink.text },
  relation: { marginTop: 16, maxWidth: '100%', flexDirection: 'row', gap: 12, alignItems: 'center',
    paddingHorizontal: 16, minHeight: 68, paddingVertical: 8, backgroundColor: Ink.tray, borderRadius: 16 },
  sampleBowl: { width: 54, height: 29, backgroundColor: Quantity.amber.fill, borderRadius: 4, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  sampleGlass: { width: 32, height: 40, backgroundColor: water.light, borderTopColor: water.edge, borderTopWidth: 4,
    borderRadius: 3, borderBottomLeftRadius: 9, borderBottomRightRadius: 9 },
  rate: { flexShrink: 1, fontSize: 18, fontWeight: '800', color: Ink.text },
  rows: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 13, overflow: 'hidden' },
  cell: { overflow: 'hidden' },
  full: { backgroundColor: water.fill, borderBottomWidth: 4, borderColor: water.edge },
  water: { position: 'absolute', bottom: 0, backgroundColor: water.fill, borderBottomWidth: 4, borderColor: water.edge },
  neck: { position: 'absolute', top: 1, left: '30%', width: '40%', height: 9, backgroundColor: water.edge, borderRadius: 4 },
  tankLip: { position: 'absolute', top: 4, height: 6, borderRadius: 3, backgroundColor: water.edge },
  cupLip: { position: 'absolute', height: 4, left: 2, borderRadius: 3, backgroundColor: water.edge },
  handle: { position: 'absolute', right: 2, borderWidth: 4, borderColor: water.edge, borderRadius: 8 },
  bowlLip: { height: 5, borderRadius: 3, backgroundColor: Quantity.amber.edge },
});
