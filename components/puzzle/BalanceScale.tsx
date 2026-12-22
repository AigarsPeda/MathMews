import { finishes } from '@/components/puzzle/art/finishes';
import { LandSpring, Motion, PuzzleColors, Quantity } from '@/constants/puzzle-theme';
import { moderateScale } from '@/utils/scale';
import { Canvas, LinearGradient, vec, Path, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { ProofWindow } from './everyday/ProofWindow';
import { PawMark } from './kit/PawMark';
import { useProofViewport } from './PlayProofCaption';

/** Largest tilt for a resolved inequality, in degrees. */
export const BALANCE_MAX_TILT = 8;
const MIN_TILT = 2.5;

/** Beam angle for two loads: level when equal, otherwise toward the heavier side, growing with the difference. */
export function balanceTilt(left: number, right: number) {
  if (left === right) return 0;
  const share = Math.abs(left - right) / Math.max(Math.abs(left), Math.abs(right), 1);
  return Math.sign(right - left) * Math.min(BALANCE_MAX_TILT, MIN_TILT + (BALANCE_MAX_TILT - MIN_TILT) * share);
}

const GAP = moderateScale(20);
const BEAM = moderateScale(14);
const JOINT = moderateScale(22);
const FOOT_W = moderateScale(74);
const BASE_W = moderateScale(108);
const BASE_H = moderateScale(12);
const { teal, violet } = Quantity;

export type PanAction = { label: string; active: boolean; enabled: boolean; onPress: () => void };
type ArmLayout = { proofFocus?: number; inset: number; postHeight: number; minimumLoad: number; trayHeight: number };

/** A straight rim for the blocks to sit on, with a shallow bowl beneath it. */
function Pan({ width, height, active }: { width: number; height: number; active?: boolean }) {
  const rim = height * .32;
  const bowl = useMemo(() => {
    const p = Skia.Path.Make();
    p.moveTo(rim, rim / 2);
    p.cubicTo(width * .12, height, width * .32, height, width / 2, height);
    p.cubicTo(width * .68, height, width * .88, height, width - rim, rim / 2);
    p.close();
    return p;
  }, [width, height, rim]);
  return <View style={{ width, height }} pointerEvents="none">
    <Canvas style={StyleSheet.absoluteFill}>
      <Path path={bowl} color={active ? PuzzleColors.selectedStrong : teal.fill}>
        {!active && <LinearGradient start={vec(0, 0)} end={vec(width, 0)} colors={[teal.edge, teal.light, teal.fill, teal.edge]} />}
      </Path>
    </Canvas>
    <View style={{ height: rim, borderRadius: rim / 2, backgroundColor: active ? PuzzleColors.primary : teal.edge }} />
  </View>;
}

function Arm({ children, side, tilt, reach, bump, action, layout, width }: {
  children: ReactNode; side: -1 | 1; tilt?: SharedValue<number>; reach: number;
  bump?: unknown; action?: PanAction; layout: ArmLayout; width: number;
}) {
  const { proofFocus, inset, postHeight, minimumLoad, trayHeight } = layout;
  const reduce = useReducedMotion();
  const dip = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduce || bump == null) return;
    dip.set(withSequence(withTiming(moderateScale(4), { duration: Motion.tap }), withSpring(0, LandSpring)));
  }, [bump, reduce, dip]);
  // The posts trace the same arc as the pins, while the loads stay upright.
  const ride = useAnimatedStyle(() => {
    const angle = (tilt?.value ?? 0) * Math.PI / 180;
    return { transform: [{ translateX: side * reach * (Math.cos(angle) - 1) }, { translateY: side * reach * Math.sin(angle) + dip.value }] };
  });
  return <Animated.View style={[styles.arm, { width }, ride]}>
    <View style={[styles.load, { minHeight: minimumLoad }]}>
      <ProofWindow playing={proofFocus !== undefined} inset={inset} focus={proofFocus}>{children}</ProofWindow>
    </View>
    <View style={[styles.post, { height: postHeight + BEAM / 2 + trayHeight / 2 }]} />
    <Pan width={width} height={trayHeight} active={action?.active && action.enabled} />
    <View style={{ height: postHeight + BEAM / 2 }} />
    {action && <Pressable testID={side === -1 ? "balance-left-pan" : "balance-right-pan"} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={action.label}
      disabled={!action.enabled} accessibilityState={{ disabled: !action.enabled }} onPress={action.onPress} />}
  </Animated.View>;
}

/** One balance for play, explanations and picture help. Positive tilt lowers the right pan. */
export function BalanceScale({ left, right, tilt, accessibilityLabel, leftBump, rightBump, leftAction, rightAction, proofFocus, rightWidth, gap = GAP, loadHeight }: {
  left: ReactNode; right: ReactNode; tilt?: SharedValue<number>; accessibilityLabel?: string;
  /** Change these to bounce a tray when something is put on it. */
  leftBump?: unknown; rightBump?: unknown; leftAction?: PanAction; rightAction?: PanAction; proofFocus?: number;
  gap?: number;
  rightWidth?: number;
  /** Keep both trays at this height above the beam while loads come and go (picture help). */
  loadHeight?: number;
}) {
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width - moderateScale(64));
  const viewport = useProofViewport();
  // A translated prompt can leave less room for the stand even before Check.
  const height = viewport?.availableModelHeight ?? Infinity;
  // Stationary trays need less headroom than a tilting beam. Use the spare
  // space above the weights before shortening the stand.
  const compact = height < moderateScale(proofFocus === undefined ? 184 : 240);
  const footHeight = moderateScale(compact ? 20 : 48);
  const postHeight = moderateScale(compact ? 12 : 22);
  const trayHeight = moderateScale(compact ? 18 : 28);
  const pivot = moderateScale(compact ? 28 : 38);
  const available = Math.max(0, width - gap);
  const rightPan = Math.min(available, rightWidth ?? available / 2);
  const leftPan = available - rightPan;
  const rightReach = (width - rightPan) / 2;
  const leftReach = (width - leftPan) / 2;
  const top = proofFocus !== undefined && tilt ? Math.ceil(Math.max(rightReach, leftReach) * Math.sin(BALANCE_MAX_TILT * Math.PI / 180)) : moderateScale(8);
  const inset = top + moderateScale(4) + trayHeight + postHeight + footHeight + BASE_H;
  const minimumLoad = loadHeight ?? Math.max(0, Math.min(moderateScale(96), height - inset));
  const armLayout = { proofFocus, inset, postHeight, minimumLoad, trayHeight };
  const beamStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt?.value ?? 0}deg` }] }));
  const foot = useMemo(() => {
    const p = Skia.Path.Make();
    const w = FOOT_W, h = footHeight;
    p.moveTo(w * .34, 0);
    p.lineTo(w * .66, 0);
    p.cubicTo(w * .7, h * .5, w * .9, h * .67, w, h);
    p.lineTo(0, h);
    p.cubicTo(w * .1, h * .67, w * .3, h * .5, w * .34, 0);
    p.close();
    return p;
  }, [footHeight]);
  return <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={[styles.scale, { paddingTop: top }]}
    onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <View style={[styles.arms, { gap }]}>
      <Arm side={-1} width={leftPan} tilt={tilt} reach={leftReach} layout={armLayout} action={leftAction} bump={leftBump}>{left}</Arm>
      <Arm side={1} width={rightPan} tilt={tilt} reach={rightReach} layout={armLayout} action={rightAction} bump={rightBump}>{right}</Arm>
    </View>
    <View style={[styles.stand, { height: footHeight + BASE_H }]} pointerEvents="none">
      <Canvas style={[styles.foot, { height: footHeight }]}>
        <Path path={foot} color={teal.fill}>
          <LinearGradient start={vec(0, 0)} end={vec(0, footHeight)} colors={[teal.edge, teal.fill, teal.light, teal.fill]} />
        </Path>
      </Canvas>
      <View style={styles.base} />
      {/* Rotate about the centre of the stand even when one tray needs more room. */}
      <Animated.View style={[styles.axle, beamStyle]}>
        <View style={[styles.beam, finishes.piece, { left: leftPan / 2, right: rightPan / 2 }]}>
          <View style={[styles.joint, { left: -JOINT / 2 }]} />
          <View style={[styles.joint, { right: -JOINT / 2 }]} />
        </View>
      </Animated.View>
      <View style={[styles.pivot, finishes.piece, { width: pivot, height: pivot, top: (BEAM - pivot) / 2, borderRadius: pivot / 2 }]}>
        <PawMark size={pivot * .68} color={PuzzleColors.background} />
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  scale: { alignSelf: 'stretch', marginHorizontal: 8, paddingBottom: moderateScale(4) },
  arms: { flexDirection: 'row', alignItems: 'stretch' },
  arm: { alignItems: 'center', justifyContent: 'flex-end' },
  load: { width: '100%', flexGrow: 1, alignItems: 'center', justifyContent: 'flex-end' },
  post: { position: 'absolute', bottom: 0, width: moderateScale(12), backgroundColor: teal.edge },
  stand: { marginTop: -BEAM / 2, alignItems: 'center' },
  foot: { position: 'absolute', top: BEAM / 2, width: FOOT_W },
  base: { position: 'absolute', bottom: 0, width: BASE_W, height: BASE_H, borderRadius: BASE_H / 2, backgroundColor: teal.edge },
  axle: { position: 'absolute', top: 0, width: '100%', height: BEAM },
  beam: { position: 'absolute', height: BEAM, backgroundColor: teal.fill, justifyContent: 'center' },
  joint: { position: 'absolute', width: JOINT, height: JOINT, borderRadius: JOINT / 2, backgroundColor: teal.fill },
  pivot: { position: 'absolute', backgroundColor: violet.fill, alignItems: 'center', justifyContent: 'center' },
});
