import { PuzzleColors } from "@/constants/puzzle-theme";
import { moderateScale } from "@/utils/scale";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

const RAIL = moderateScale(12);
const SLIM_RAIL = moderateScale(8);
const timing = (duration: number) => ({ duration, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });

export function PuzzleProgress({ steps, label, total = steps.length, size = "regular", animated = true }: {
  steps: readonly boolean[]; label: string; total?: number; size?: "regular" | "slim"; animated?: boolean;
}) {
  const completed = Math.min(total, steps.filter(Boolean).length);
  const progress = total > 0 ? completed / total : 0;
  const slim = size === "slim";
  // The resume card already knows its fraction. Paint it before onLayout and
  // avoid a transient full bar while Android attaches the animated transform.
  const snapshot = slim && !animated;
  const [width, setWidth] = useState(0);
  const fill = useSharedValue(progress);
  useEffect(() => {
    if (!animated) { fill.set(progress); return; }
    fill.set(withTiming(progress, timing(420)));
  }, [progress, fill, animated]);
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: fill.get() * width - width }] }));
  return <View style={slim ? styles.slimFrame : styles.frame} accessible accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityValue={{ min: 0, max: total, now: completed }} onLayout={snapshot ? undefined : event => setWidth(event.nativeEvent.layout.width)}>
    <View pointerEvents="none" style={[styles.rail, slim && styles.slimRail]}>
      {snapshot ? <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        : width > 0 ? <Animated.View style={[styles.fill, { width }, fillStyle]} /> : null}
      {(snapshot || width > 0) && total > 1 ? Array.from({ length: total - 1 }, (_, index) =>
        <View key={index} style={[styles.tick, slim && styles.slimTick, { left: `${100 * (index + 1) / total}%`, marginLeft: -1 }]} />) : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  frame: { height: moderateScale(24), justifyContent: "center" },
  slimFrame: { height: SLIM_RAIL, justifyContent: "center" },
  rail: { height: RAIL, borderRadius: RAIL / 2, backgroundColor: PuzzleColors.progressRail, overflow: "hidden" },
  slimRail: { height: SLIM_RAIL, borderRadius: SLIM_RAIL / 2 },
  fill: { position: "absolute", top: 0, bottom: 0, left: 0, borderRadius: RAIL / 2, backgroundColor: PuzzleColors.progress },
  tick: { position: "absolute", top: moderateScale(3), bottom: moderateScale(3), width: 2, borderRadius: 1, backgroundColor: PuzzleColors.progressTick },
  slimTick: { top: moderateScale(2), bottom: moderateScale(2) },
});
