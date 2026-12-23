import { PuzzleGradient } from "@/components/puzzle/PuzzleGradient";
import { TopicLevelPath } from "@/components/puzzle/TopicLevelPath";
import { getTopicPaths } from "@/constants/puzzle-path";
import { TopicPathColors } from "@/constants/puzzle-theme";
import type { LearningLesson } from "@/types/curriculum";
import type { Progress } from "@/types/game";
import { moderateScale } from "@/utils/scale";
import { useCallback, useLayoutEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, useWindowDimensions } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

/** Prepare the next level offscreen, then slide it over the trail after landing or skipping. */
export function TopicLevelTransition({ from, progress, onFinish, children }: {
  from?: LearningLesson; progress: Progress; onFinish: () => void; children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const slide = useSharedValue(0);
  const [sliding, setSliding] = useState(false);
  const showLevel = useCallback(() => setSliding(true), []);
  const finish = useCallback(() => {
    onFinish();
    setSliding(false);
  }, [onFinish]);
  useLayoutEffect(() => {
    if (!sliding) {
      slide.set(0);
      return;
    }
    slide.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System },
      finished => { if (finished) scheduleOnRN(finish); }));
  }, [slide, sliding, finish]);
  // Match the native stack's horizontal push without adding a completed level to Back history.
  const crossing = !!from;
  const trailStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -0.3 * width * slide.get() }] }));
  const playStyle = useAnimatedStyle(() => ({ transform: [{ translateX: crossing ? width * (1 - slide.get()) : 0 }] }));
  return <>
    {from && <Animated.View style={[styles.overlay, trailStyle]}>
      <LevelCrossing from={from} progress={progress} onFinish={showLevel} />
    </Animated.View>}
    <Animated.View style={[styles.play, crossing && !sliding && styles.preparing, playStyle]} pointerEvents={crossing ? "none" : "auto"}
      accessibilityElementsHidden={crossing} importantForAccessibility={crossing ? "no-hide-descendants" : "auto"}>
      {children}
    </Animated.View>
  </>;
}

function LevelCrossing({ from, progress, onFinish }: {
  from: LearningLesson; progress: Progress; onFinish: () => void;
}) {
  const { t } = useTranslation();
  const lessons = getTopicPaths(from.difficulty, from.topicId);
  const next = lessons[lessons.findIndex(lesson => lesson.id === from.id) + 1];
  return <>
    <PuzzleGradient colors={[TopicPathColors.header, TopicPathColors.background]} />
    <Pressable testID="topic-level-transition" style={StyleSheet.absoluteFill} onPress={onFinish} accessibilityRole="button"
      accessibilityLabel={t("puzzlePathDesign.nextLevel")}>
      <SafeAreaView pointerEvents="none" style={styles.path} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <TopicLevelPath lessons={lessons} progress={progress} currentLessonId={next?.id}
          advanceFrom={from.id} entryKey={0} onArrive={onFinish} onPlay={onFinish} />
      </SafeAreaView>
    </Pressable>
  </>;
}

const styles = StyleSheet.create({
  play: { flex: 1 },
  preparing: { opacity: 0 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: TopicPathColors.background },
  path: { flex: 1, paddingHorizontal: moderateScale(22) },
});
