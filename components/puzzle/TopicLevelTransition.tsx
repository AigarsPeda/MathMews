import { PuzzleGradient } from "@/components/puzzle/PuzzleGradient";
import { TopicLevelPath } from "@/components/puzzle/TopicLevelPath";
import { getTopicPaths } from "@/constants/puzzle-path";
import { TopicPathColors } from "@/constants/puzzle-theme";
import type { LearningLesson } from "@/types/curriculum";
import type { Progress } from "@/types/game";
import { moderateScale } from "@/utils/scale";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

/** Brief, skippable view of the same trail when continuing directly into play. */
export function TopicLevelTransition({ from, progress, onFinish }: {
  from: LearningLesson; progress: Progress; onFinish: () => void;
}) {
  const { t } = useTranslation();
  const lessons = getTopicPaths(from.difficulty, from.topicId);
  const next = lessons[lessons.findIndex(lesson => lesson.id === from.id) + 1];
  return <Animated.View style={styles.overlay} exiting={FadeOut.duration(140)}>
    <PuzzleGradient colors={[TopicPathColors.header, TopicPathColors.background]} />
    <Pressable testID="topic-level-transition" style={StyleSheet.absoluteFill} onPress={onFinish} accessibilityRole="button"
      accessibilityLabel={t("puzzlePathDesign.nextLevel")}>
      <SafeAreaView pointerEvents="none" style={styles.path} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <TopicLevelPath lessons={lessons} progress={progress} currentLessonId={next?.id}
          advanceFrom={from.id} entryKey={0} onArrive={onFinish} onPlay={onFinish} />
      </SafeAreaView>
    </Pressable>
  </Animated.View>;
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: TopicPathColors.background },
  path: { flex: 1, paddingHorizontal: moderateScale(22) },
});
