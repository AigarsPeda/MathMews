import { PuzzleText as Text } from "@/components/puzzle/PuzzleText";
import { PuzzleGradient } from "@/components/puzzle/PuzzleGradient";
import { getPathProgress, isPathAvailable } from "@/constants/puzzle-path";
import { useLocale } from "@/contexts/LocaleProvider";
import { Quantity, TopicPathColors } from "@/constants/puzzle-theme";
import type { LearningLesson } from "@/types/curriculum";
import type { Progress } from "@/types/game";
import { getTopicPathConnection, getTopicPathLayout, getTopicPathCallout } from "@/utils/topic-path-layout";
import { getTopicPathMotion } from "@/utils/topic-path-motion";
import { Canvas, Path, Skia } from "@shopify/react-native-skia";
import { Feather } from "@expo/vector-icons";
import { useAnimationActivity } from "@/hooks/use-animation-activity";
import Animated, { cancelAnimation, Easing, interpolate, ReduceMotion, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { moderateScale } from "@/utils/scale";

type TopicLevelPathProps = {
  entryKey: number;
  advanceFrom?: string;
  onArrive?: () => void;
  lessons: LearningLesson[]; progress: Progress; currentLessonId?: string; onPlay: (lesson: LearningLesson) => void;
};

export function TopicLevelPath(props: TopicLevelPathProps) {
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [arrived, setArrived] = useState<string>();
  const { entryKey, advanceFrom, onArrive } = props;
  const crossing = `${entryKey}:${advanceFrom}`;
  const finishAdvance = useCallback(() => {
    setArrived(crossing);
    onArrive?.();
  }, [crossing, onArrive]);
  return <View style={styles.viewport} onLayout={({ nativeEvent: { layout } }) => {
    setViewport(previous => previous.width === layout.width && previous.height === layout.height
      ? previous : { width: layout.width, height: layout.height });
  }}>
    {viewport.width > 0 && viewport.height > 0 ? <MeasuredTopicLevelPath {...props}
      advanceFrom={arrived === crossing ? undefined : advanceFrom} onArrive={finishAdvance}
      key={`${viewport.width}:${viewport.height}:${props.currentLessonId}:${crossing}`}
      width={Math.min(viewport.width, 460)} height={viewport.height} /> : null}
  </View>;
}

function MeasuredTopicLevelPath({ lessons, progress, currentLessonId, onPlay, width, height: viewportSize, advanceFrom, onArrive }: TopicLevelPathProps & {
  width: number; height: number;
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { active, reduceMotion } = useAnimationActivity();
  const initiallyReduced = useReducedMotion();
  const currentIndex = lessons.findIndex(lesson => lesson.id === currentLessonId);
  const topicId = lessons[0]?.topicId;
  const { points, height, finish, connections } = useMemo(() => {
    const layout = getTopicPathLayout(width, lessons.length, currentIndex, topicId);
    const destinations = [...layout.points.slice(1), ...(layout.finish ? [layout.finish] : [])];
    const connections = destinations.map((point, index) => {
      const source = layout.points[index];
      const height = point.y - source.y + 8;
      return { top: source.y - 4, height, path: Skia.Path.MakeFromSVGString(getTopicPathConnection(width,
        { x: source.x, y: 4 }, { x: point.x, y: height - 4 }, topicId))! };
    });
    return { ...layout, connections };
  }, [width, lessons.length, currentIndex, topicId]);
  const paddingBottom = moderateScale(20);
  const currentPoint = points[currentIndex];
  const initialOffset = currentPoint ? Math.max(0, Math.min(currentPoint.y - viewportSize * 0.45,
    height + paddingBottom - viewportSize)) : 0;
  const previous = points[currentIndex - 1];
  const connection = connections[currentIndex - 1];
  const connectionTop = connection?.top;
  const canAdvance = !!advanceFrom && currentIndex > 0 && lessons[currentIndex - 1].id === advanceFrom
    && getPathProgress(lessons[currentIndex - 1], progress).complete && isPathAvailable(lessons[currentIndex], progress)
    && !reduceMotion && !initiallyReduced;
  const motion = useMemo(() => {
    if (!canAdvance) return;
    const contour = Skia.ContourMeasureIter(connection.path, false, 2).next();
    return contour && getTopicPathMotion(contour);
  }, [canAdvance, connection]);
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!advanceFrom || !active || !onArrive) return;
    if (!motion) { onArrive(); return; }
    // Let the returning screen settle before launch, then hold the landing.
    const end = motion.duration + 240;
    clock.set(withDelay(180, withTiming(end, { duration: end, easing: Easing.linear, reduceMotion: ReduceMotion.System },
      finished => { if (finished) scheduleOnRN(onArrive); })));
    return () => cancelAnimation(clock);
  }, [advanceFrom, active, motion, clock, onArrive]);
  const position = useDerivedValue(() => {
    if (!motion) return null;
    const time = Math.min(clock.get(), motion.duration);
    return {
      x: interpolate(time, motion.times, motion.x),
      y: connectionTop + interpolate(time, motion.times, motion.y),
      distance: interpolate(time, motion.times, motion.distances),
    };
  });
  // Keep the native offset at its final value. Only shift the artwork while
  // travelling, following vertical progress so the map holds still on straights.
  const follow = useAnimatedStyle(() => {
    const point = position.get();
    if (!point) return { transform: [{ translateY: 0 }] };
    const startOffset = Math.max(0, previous.y - viewportSize * 0.24);
    const remaining = (currentPoint.y - point.y) / (currentPoint.y - previous.y);
    return { transform: [{ translateY: Math.max(0, initialOffset - startOffset) * remaining }] };
  });
  const travel = useAnimatedStyle(() => {
    const point = position.get();
    if (!motion || !point) return { transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    // Contract to fit the 20-point outside rail, including the halo.
    const edge = Math.min(point.distance, motion.length - point.distance);
    const scale = interpolate(edge, [0, 12, 54], [1, 0.92, 0.31], "clamp");
    return { transform: [{ translateX: point.x - currentPoint.x }, { translateY: point.y - currentPoint.y }, { scale }] };
  });
  const oldNumber = useAnimatedStyle(() => ({
    opacity: interpolate(position.get()?.distance ?? 0, [0, 24], [1, 0], "clamp"),
  }));
  const newNumber = useAnimatedStyle(() => ({
    opacity: motion ? interpolate(clock.get(), [motion.duration - 140, motion.duration - 20], [0, 1], "clamp") : 1,
  }));
  const caption = useAnimatedStyle(() => ({
    opacity: motion ? interpolate(clock.get(), [motion.duration - 50, motion.duration + 110], [0, 1], "clamp") : 1,
  }));
  const scrollOffset = useSharedValue(initialOffset);
  const viewportHeight = useSharedValue(viewportSize);
  const onScroll = useAnimatedScrollHandler(event => scrollOffset.set(event.contentOffset.y));
  // Mount with final content bounds and offset together, without a post-paint scroll.
  return <Animated.ScrollView style={styles.viewport} contentContainerStyle={{ paddingBottom }}
    scrollEnabled={!motion}
    contentOffset={{ x: 0, y: initialOffset }} onScroll={onScroll} scrollEventThrottle={16}
    showsVerticalScrollIndicator={false}>
    <Animated.View style={[styles.container, { width, height }, follow]}>
      {/* Keep drawing surfaces short, including when narrow layouts make the trail taller. */}
      {connections.map((connection, index) => <Canvas key={`${lessons[index].id}:${width}`} pointerEvents="none"
        accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", top: connection.top, width, height: connection.height }}>
        <Path path={connection.path} style="stroke" strokeWidth={4}
          color={getPathProgress(lessons[index], progress).complete ? TopicPathColors.completedConnection : TopicPathColors.connection} strokeCap="round" />
      </Canvas>)}
      {currentIndex >= 0 ? <Animated.View pointerEvents="none" style={caption}>
        <View style={[styles.startTag, { left: points[currentIndex].x - 68, top: points[currentIndex].y - points[currentIndex].radius - 36 }]}>
          <Text style={styles.startText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9} maxFontSizeMultiplier={1.2}>{t(getPathProgress(lessons[currentIndex], progress).complete ? "puzzlePathDesign.replay"
            : getPathProgress(lessons[currentIndex], progress).solved > 0 ? "puzzlePathDesign.continueHere" : "puzzlePathDesign.startHere")}</Text>
          <Feather name="corner-right-down" size={17} color={TopicPathColors.calloutText} />
        </View>
        <View style={[styles.lessonCallout, getTopicPathCallout(width, points[currentIndex])]}>
          <Text style={styles.lessonTitle} numberOfLines={4} maxFontSizeMultiplier={1.4}>{lessons[currentIndex].title[locale]}</Text>
        </View>
      </Animated.View> : null}
      {finish ? <View accessible accessibilityRole="text" testID="topic-trail-finish"
        accessibilityLabel={t(lessons.every(lesson => getPathProgress(lesson, progress).complete)
          ? "puzzlePathDesign.topicComplete" : "puzzlePathDesign.finishLine")}
        style={[styles.finish, { left: finish.x - 100, top: finish.y + 12 }]}>
        <Text style={styles.finishLabel} numberOfLines={2} maxFontSizeMultiplier={1.3}>{t(lessons.every(lesson => getPathProgress(lesson, progress).complete)
          ? "puzzlePathDesign.topicComplete" : "puzzlePathDesign.finishLine")}</Text>
      </View> : null}
      {lessons.map((lesson, index) => {
        const count = getPathProgress(lesson, progress);
        const state = count.complete ? "completed" : isPathAvailable(lesson, progress) ? "current" : "locked";
        const isCurrent = index === currentIndex;
        const palette = isCurrent ? TopicPathColors.current : state === "locked" ? TopicPathColors.locked : TopicPathColors.completed;
        const point = points[index];
        const face = <>
          {isCurrent ? <CurrentLevelHalo point={point} scrollOffset={scrollOffset} viewportHeight={viewportHeight}
            active={active && !motion} reduceMotion={reduceMotion} /> : null}
          <View pointerEvents="none" style={[styles.face, { backgroundColor: palette.face }]}>
            {/* Replace the native paint surface when an unlock changes its palette or size. */}
            <PuzzleGradient key={`${palette.top}:${point.diameter}`} colors={[palette.top, palette.face]} />
            {state === "locked" ? <View style={styles.lock} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Feather name="lock" size={13} color={palette.text} />
            </View> : null}
            {isCurrent && motion ? <Animated.View style={[styles.departingNumber, oldNumber]}>
              <Text style={[styles.number, styles.currentNumber, { color: palette.text }]}>{index}</Text>
            </Animated.View> : null}
            <Animated.View style={isCurrent ? newNumber : undefined}>
              <Text style={[styles.number, isCurrent && styles.currentNumber, { color: palette.text }]}>{index + 1}</Text>
            </Animated.View>
          </View>
          {state === "completed" ? <CompletedBadge reveal={isCurrent ? newNumber : undefined} /> : null}
        </>;
        return <Pressable key={lesson.id} disabled={state === "locked"} onPress={() => onPlay(lesson)}
          accessibilityRole="button" accessibilityState={{ disabled: state === "locked", selected: isCurrent }}
          accessibilityLabel={t("puzzlePathDesign.level", { number: index + 1 })}
          accessibilityHint={`${lesson.title[locale]}. ${t(`puzzlePathDesign.level_${state}`)}`}
          accessibilityValue={{ text: t("puzzlePathDesign.progress", { count: count.solved, total: count.total }) }}
          style={({ pressed }) => [isCurrent ? styles.currentSlot : styles.node, { width: point.diameter, height: point.diameter,
            left: point.x - point.diameter / 2, top: point.y - point.diameter / 2,
            backgroundColor: isCurrent ? undefined : palette.edge }, pressed && styles.pressed]}>
          {isCurrent && motion ? <View style={[styles.node, styles.destination]}>
            <View style={[styles.face, { backgroundColor: TopicPathColors.completed.face }]}>
              <PuzzleGradient colors={[TopicPathColors.completed.top, TopicPathColors.completed.face]} />
              <Text style={[styles.number, { color: TopicPathColors.completed.text }]}>{index + 1}</Text>
            </View>
            {state === "completed" ? <CompletedBadge /> : null}
          </View> : null}
          {isCurrent ? <Animated.View pointerEvents="none" style={[styles.node, StyleSheet.absoluteFill, { backgroundColor: palette.edge }, travel]}>
            {face}
          </Animated.View> : face}
        </Pressable>;
      })}
    </Animated.View>
  </Animated.ScrollView>;
}
function CompletedBadge({ reveal }: { reveal?: ReturnType<typeof useAnimatedStyle<{ opacity: number }>> }) {
  return <Animated.View style={[styles.completedBadge, reveal]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Feather name="check" size={18} color="#FFFFFF" />
  </Animated.View>;
}

function CurrentLevelHalo({ point, scrollOffset, viewportHeight, active, reduceMotion }: {
  point: ReturnType<typeof getTopicPathLayout>["points"][number];
  scrollOffset: SharedValue<number>; viewportHeight: SharedValue<number>; active: boolean; reduceMotion: boolean;
}) {
  const breath = useSharedValue(0);
  useAnimatedReaction(() => {
    const top = scrollOffset.get();
    const height = viewportHeight.get();
    return active && !reduceMotion && height > 0
      && point.y + point.radius >= top && point.y - point.radius <= top + height;
  }, (visible, previouslyVisible) => {
    if (visible === previouslyVisible) return;
    cancelAnimation(breath);
    breath.set(0);
    if (visible) breath.set(withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
      -1, true, undefined, ReduceMotion.System,
    ));
  }, [active, reduceMotion, point.y, point.radius]);
  useEffect(() => () => cancelAnimation(breath), [breath]);
  const pulse = useAnimatedStyle(() => ({
    opacity: active && !reduceMotion ? 0.12 + breath.get() * 0.28 : 0,
    transform: [{ scale: 0.94 + breath.get() * 0.06 }],
  }));
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <View style={styles.ring} />
    <Animated.View style={[styles.ring, styles.pulseRing, pulse]} />
    <View style={styles.haloCenter} />
  </View>;
}
const TILE_RADIUS = 25;

const styles = StyleSheet.create({
  viewport: { flex: 1 },
  container: { width: "100%", maxWidth: 460, alignSelf: "center" },
  currentSlot: { position: "absolute", zIndex: 1 },
  destination: { top: 8, right: 8, bottom: 8, left: 8, backgroundColor: TopicPathColors.completed.edge },
  departingNumber: { position: "absolute" },
  node: { position: "absolute", borderRadius: TILE_RADIUS, paddingBottom: 5,
    shadowColor: "#665C50", shadowOpacity: 0.17, shadowRadius: 9, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  face: { flex: 1, borderRadius: TILE_RADIUS, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", top: -10, right: -10, bottom: -10, left: -10, borderRadius: TILE_RADIUS + 10, backgroundColor: Quantity.berry.soft },
  pulseRing: { backgroundColor: Quantity.berry.light },
  haloCenter: { ...StyleSheet.absoluteFill, borderRadius: TILE_RADIUS, backgroundColor: TopicPathColors.current.edge },
  startTag: { position: "absolute", minHeight: 28, width: 136, flexDirection: "row", gap: 5,
    justifyContent: "center", alignItems: "center", paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 14, backgroundColor: TopicPathColors.calloutSurface },
  startText: { fontSize: 14, fontWeight: "800", color: TopicPathColors.calloutText, flexShrink: 1 },
  lessonCallout: { position: "absolute", justifyContent: "center" },
  lessonTitle: { fontSize: 17, lineHeight: 22, fontWeight: "900", color: TopicPathColors.text },
  completedBadge: { position: "absolute", top: -7, right: -5, width: 28, height: 28, borderRadius: 14,
    alignItems: "center", justifyContent: "center", backgroundColor: TopicPathColors.check },
  finish: { position: "absolute", width: 200, alignItems: "center", gap: 4 },
  finishLabel: { fontSize: 15, lineHeight: 20, fontWeight: "700", color: TopicPathColors.textMuted, textAlign: "center" },
  lock: { position: "absolute", right: 8, top: 8 },
  number: { fontSize: 34, fontWeight: "800" },
  currentNumber: { fontSize: 40 },
  pressed: { transform: [{ translateY: 2 }], opacity: 0.9 },
});
