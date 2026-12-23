import { CatPlanDecoration } from "@/components/puzzle/CatPlanDecoration";
import { Feather } from "@expo/vector-icons";
import { DifficultyPicker } from "@/components/puzzle/DifficultyPicker";
import { TopicLevelPath } from "@/components/puzzle/TopicLevelPath";
import { PuzzleButton } from "@/components/puzzle/PuzzleButton";
import { PuzzleGradient, PuzzleHeaderGlow } from "@/components/puzzle/PuzzleGradient";
import { PuzzleText as Text } from "@/components/puzzle/PuzzleText";
import { PuzzleProgress } from "@/components/puzzle/PuzzleProgress";
import { AppIcon } from "@/components/ui/AppIcon";
import { BackButtonLabel } from "@/components/ui/BackButtonLabel";
import { getLearningTopics } from "@/constants/curriculum";
import {
  getNextPathLevel, getPathEntry, getPathProgress, getPathRecommendation,
  getPathResumeRecommendation, getPathResumeSteps, getTopicPaths, getTopicSelectionState,
} from "@/constants/puzzle-path";
import { PuzzleColors as GameColors, TopicPathColors } from "@/constants/puzzle-theme";
import { PuzzleFontAssets } from "@/constants/puzzle-fonts";
import { PUZZLE_DIFFICULTIES, isPuzzleDifficulty } from "@/constants/puzzles";
import { useGame } from "@/contexts/GameProvider";
import { useLocale } from "@/contexts/LocaleProvider";
import type { LearningLesson } from "@/types/curriculum";
import type { PuzzleDifficulty } from "@/types/puzzle";
import { moderateScale } from "@/utils/scale";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused, useNavigationState } from "expo-router/react-navigation";
import { useFonts } from "expo-font";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Platform, Pressable, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

export default function PuzzlesScreen() {
  const { isReady, hasCompletedOnboarding, progress } = useGame();
  const [fontsLoaded, fontError] = useFonts(PuzzleFontAssets);
  if (!fontsLoaded && !fontError) return <View style={styles.loading}><ActivityIndicator color={GameColors.primary} /></View>;
  return <PuzzlesContent isReady={isReady} hasCompletedOnboarding={hasCompletedOnboarding} progress={progress} />;
}
const PuzzlesContent = memo(function PuzzlesContent({ isReady, hasCompletedOnboarding, progress }:
  Pick<ReturnType<typeof useGame>, "isReady" | "hasCompletedOnboarding" | "progress">) {
  const router = useRouter();
  const isFocused = useIsFocused();
  // Reset on return before painting, while keeping the outgoing trail mounted.
  const [focusEntry, setFocusEntry] = useState({ focused: isFocused, revision: 0 });
  if (focusEntry.focused !== isFocused) {
    setFocusEntry({ focused: isFocused, revision: focusEntry.revision + Number(isFocused) });
  }
  const { t } = useTranslation();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ difficulty?: string; topic?: string; lesson?: string; advanceFrom?: string }>();
  const difficulty: PuzzleDifficulty = isPuzzleDifficulty(params.difficulty ?? "") ? params.difficulty as PuzzleDifficulty : "easy";
  const previousDifficulty = useRef(difficulty);
  const reduceMotion = useReducedMotion();
  const contentOpacity = useSharedValue(1);
  const contentOffset = useSharedValue(0);
  useLayoutEffect(() => {
    const previous = previousDifficulty.current;
    previousDifficulty.current = difficulty;
    if (previous === difficulty || params.topic || reduceMotion) return;
    const direction = PUZZLE_DIFFICULTIES.indexOf(difficulty) > PUZZLE_DIFFICULTIES.indexOf(previous) ? 1 : -1;
    contentOpacity.set(0.15);
    contentOffset.set(direction * moderateScale(14));
    const timing = { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };
    contentOpacity.set(withTiming(1, timing));
    contentOffset.set(withTiming(0, timing));
  }, [difficulty, params.topic, reduceMotion, contentOpacity, contentOffset]);
  const selectionStyle = useAnimatedStyle(() => ({ opacity: contentOpacity.get(), transform: [{ translateX: contentOffset.get() }] }));
  const topics = getLearningTopics(difficulty);
  const topic = topics.find(item => item.id === params.topic);
  const lessons = topic ? getTopicPaths(difficulty, topic.id) : [];
  // A replay can finish on a fully completed trail. Keep the button and the
  // highlight on the actual next stop, even if the default would be level 1.
  const from = lessons.find(lesson => lesson.id === params.advanceFrom);
  const advance = from && getNextPathLevel(from, progress);
  const recommendation = topic ? advance ?? getPathRecommendation(difficulty, progress, topic.id)
    : getPathResumeRecommendation(difficulty, progress);
  const resumeTopic = !topic && recommendation ? topics.find(item => item.id === recommendation.lesson.topicId) : undefined;
  const resumeSteps = resumeTopic && recommendation ? getPathResumeSteps(recommendation.lesson, progress) : [];
  const resumeCount = { count: resumeSteps.filter(Boolean).length, total: resumeSteps.length };
  const recommendedProgress = topic && recommendation ? getPathProgress(recommendation.lesson, progress) : undefined;
  const recommendedPath = resumeTopic ? getTopicPaths(difficulty, resumeTopic.id) : lessons;
  const recommendedLevel = recommendedPath.findIndex(lesson => lesson.id === recommendation?.lesson.id) + 1;
  function play(lesson: LearningLesson) {
    const entry = getPathEntry(lesson, progress);
    if (!entry) return;
    if (params.advanceFrom) router.setParams({ advanceFrom: undefined });
    router.push({ pathname: "/play", params: { difficulty, lesson: lesson.id, level: entry.level.id, ...(entry.replay && { replay: "1" }) } });
  }
  const openingTopic = useRef(false);
  useEffect(() => {
    if (isFocused) openingTopic.current = false;
  }, [isFocused]);
  function openTopic(id: string) {
    if (reduceMotion) {
      router.setParams({ topic: id, lesson: undefined });
      return;
    }
    if (openingTopic.current) return;
    openingTopic.current = true;
    router.push({ pathname: "/puzzles", params: { difficulty, topic: id } });
  }
  // Direct links and returns from Continue playing can open a trail without a picker underneath.
  const hasPicker = useNavigationState(({ routes, index }) => routes[index - 1]?.name === "puzzles");
  const showPickerInPlace = !!topic && !hasPicker;
  const back = useCallback(() => {
    if (showPickerInPlace) {
      router.setParams({ topic: undefined, lesson: undefined, advanceFrom: undefined });
    } else if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router, showPickerInPlace]);
  useEffect(() => {
    if (Platform.OS !== "android" || !isFocused || !showPickerInPlace) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => subscription.remove();
  }, [isFocused, showPickerInPlace, back]);
  if (!isReady) return <View style={styles.loading}><ActivityIndicator color={GameColors.primary} /></View>;
  if (!hasCompletedOnboarding) return <Redirect href="/onboarding/name-pet" />;
  if (params.topic && !topic) return <Redirect href={{ pathname: "/puzzles", params: { difficulty } }} />;
  return <SafeAreaView style={[styles.safe, topic && styles.trailSafe]} edges={["top", "bottom"]}>
    {topic ? <PuzzleGradient colors={[TopicPathColors.header, TopicPathColors.background]} /> : <PuzzleHeaderGlow color={GameColors.playGlow} />}
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={back} style={styles.iconButton} accessibilityRole="button" accessibilityLabel={t(topic ? "puzzlePathDesign.back" : "puzzlePath.a11yBack")}>
          {topic ? <Feather name="arrow-left" color={TopicPathColors.text} size={24} /> : <BackButtonLabel style={styles.backText} />}
        </Pressable>
        {topic ? <Text style={styles.trailTitle} accessibilityRole="header">{topic.title[locale]}</Text> : null}
        {topic ? <Text style={styles.difficultyLabel}>{t(`difficulty.${difficulty}`)}</Text> : null}
      </View>
      {topic ? <TopicLevelPath key={`${difficulty}:${topic.id}`} lessons={lessons} progress={progress}
        advanceFrom={advance && from?.id}
        currentLessonId={recommendation?.lesson.id} onPlay={play} entryKey={focusEntry.revision} />
        : <Animated.ScrollView key={`${difficulty}:selection`} style={styles.scroll}
        contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.title} accessibilityRole="header">{t("puzzlePathDesign.chooseTopic")}</Text>
          <DifficultyPicker selected={difficulty} onSelect={tier => { if (tier !== difficulty) router.setParams({ difficulty: tier }); }} />
          <Animated.View style={[styles.selectionContent, selectionStyle]}>
            {recommendation && resumeTopic ? <View style={styles.resumeCard}>
              <PuzzleGradient colors={[GameColors.recommendationTop, GameColors.recommendationSurface]} />
              <View style={styles.resumeHeading}>
                <Text style={styles.resumeTitle} accessibilityRole="header">{recommendation.lesson.title[locale]}</Text>
                <Text style={styles.resumeContext}>{t("puzzlePathDesign.resumeContext", {
                  topic: resumeTopic.title[locale], number: recommendedLevel,
                })}</Text>
              </View>
              {resumeCount.count > 0 && <View style={styles.resumeDetails}>
                <View style={styles.resumeRail}>
                  <PuzzleProgress size="slim" animated={false} steps={resumeSteps}
                    label={t("puzzlePathDesign.progress", resumeCount)} />
                </View>
                <Text style={styles.resumeCount} aria-hidden>{t("puzzlePathDesign.resumeCount", resumeCount)}</Text>
              </View>}
              <PuzzleButton label={t("puzzleDesign.continue")} accessibilityHint={recommendation.lesson.title[locale]}
                onPress={() => play(recommendation.lesson)} />
            </View> : null}
            {topics.map((item, index) => {
              const status = getTopicSelectionState(difficulty, item.id, progress);
              const complete = status.state === "completed";
              const plans = item.id === "cat-plans";
              let detail: string;
              if (complete) detail = t("puzzlePathDesign.topicDone");
              else if (status.state === "new") {
                detail = t(plans ? "puzzlePathDesign.planCount" : "puzzlePathDesign.levelCount", { count: status.levelCount });
              } else if (status.count === 0) detail = t("puzzlePathDesign.topicStarted");
              else {
                detail = t(plans ? "puzzlePathDesign.planProgress" : "puzzlePathDesign.levelProgress", { count: status.count, total: status.total });
              }
              return <Pressable key={item.id} style={[styles.topic, index === topics.length - 2 && styles.lastSubject, item.id === "cat-plans" && styles.catPlans]}
                accessibilityRole="button" accessibilityLabel={item.title[locale]}
                accessibilityValue={{ text: detail }}
                accessibilityHint={t("puzzlePathDesign.viewTopicPath", { topic: item.title[locale] })}
                onPress={() => openTopic(item.id)}>
                <View style={[styles.topicIcon, { backgroundColor: topicSurfaces[index % topicSurfaces.length] }]}><AppIcon name={item.icon} size={moderateScale(34)} /></View>
                <View style={styles.topicDetails}>
                  <Text style={styles.topicTitle}>{item.title[locale]}</Text>
                  <View style={styles.topicStatus}>
                    {complete ? <View style={styles.check} aria-hidden>
                      <Feather name="check" size={moderateScale(13)} color={GameColors.card} />
                    </View> : null}
                    <Text lineBreakStrategyIOS="standard" style={[styles.topicProgress, styles.statusText, complete && styles.completedText,
                      status.state === "started" && styles.startedText]}>{detail}</Text>
                  </View>
                  {item.id === "cat-plans" ? <Text style={styles.topicProgress}>{t("catPlans.topicHint")}</Text> : null}
                </View>
                <Feather name="chevron-right" size={23} color={GameColors.textMuted} />
              </Pressable>;
            })}
          </Animated.View>
          <Pressable onPress={() => router.push("/stats")} style={styles.secondary} accessibilityRole="button"><Text style={styles.backText}>{t("stats.title")}</Text></Pressable>
      </Animated.ScrollView>}
      {topic && recommendation ? <View style={styles.pathAction}>
        {topic.id === "cat-plans" ? <CatPlanDecoration lessonId={recommendation.lesson.id} earned={progress.catPlanRewardsClaimed?.includes(recommendation.lesson.id)} /> : null}
        <PuzzleButton palette={TopicPathColors.current} label={t(recommendedProgress?.complete ? "puzzlePathDesign.replay" : "puzzlePathDesign.playLevel", { number: recommendedLevel })} onPress={() => play(recommendation.lesson)} />
      </View> : null}
    </View>
  </SafeAreaView>;
});
const topicSurfaces = ["#D5F4FF", "#E8FFC2", "#FFDCF8", "#F0D8FF", "#FFF3BF"];
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: GameColors.background },
  trailSafe: { backgroundColor: TopicPathColors.background },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: GameColors.background },
  screen: { flex: 1, paddingHorizontal: moderateScale(22), gap: moderateScale(12), paddingBottom: moderateScale(8) },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconButton: { minWidth: 48, minHeight: 48, justifyContent: "center", alignItems: "center" },
  backText: { fontSize: moderateScale(16), fontWeight: "700", color: GameColors.text },
  scroll: { flex: 1 }, content: { paddingBottom: moderateScale(20), gap: moderateScale(18) },
  title: { fontSize: moderateScale(32), fontWeight: "900", color: GameColors.text },
  trailTitle: { flex: 1, marginLeft: moderateScale(8), fontSize: moderateScale(28), fontWeight: "800", color: TopicPathColors.text },
  difficultyLabel: { flexShrink: 0, fontSize: moderateScale(14), color: TopicPathColors.textMuted, fontWeight: "700", marginLeft: moderateScale(12), textAlign: "right" },
  pathAction: { paddingTop: moderateScale(12) },
  selectionContent: { gap: moderateScale(14) },
  resumeCard: { padding: moderateScale(20), gap: moderateScale(12), borderRadius: moderateScale(24), overflow: "hidden", marginBottom: moderateScale(8), backgroundColor: GameColors.recommendationSurface },
  resumeHeading: { gap: moderateScale(4) },
  resumeTitle: { fontSize: moderateScale(23), lineHeight: moderateScale(30), fontWeight: "900", color: GameColors.text },
  resumeContext: { fontSize: moderateScale(14), lineHeight: moderateScale(20), fontWeight: "700", color: GameColors.textMuted },
  resumeDetails: { flexDirection: "row", alignItems: "center", gap: moderateScale(10) },
  resumeRail: { flex: 1, minWidth: moderateScale(80) },
  resumeCount: { flexShrink: 1, fontSize: moderateScale(14), lineHeight: moderateScale(20), fontWeight: "900", color: GameColors.secondaryDark, fontVariant: ["tabular-nums"] },
  topic: { flexDirection: "row", alignItems: "center", gap: moderateScale(14), minHeight: 84, paddingVertical: moderateScale(16), borderBottomWidth: 1, borderColor: GameColors.cardBorder },
  lastSubject: { borderBottomWidth: 0 },
  catPlans: { marginTop: moderateScale(18), paddingTop: moderateScale(24), borderTopWidth: 1, borderBottomWidth: 0 },
  topicIcon: { width: moderateScale(46), height: moderateScale(46), alignItems: "center", justifyContent: "center", borderRadius: moderateScale(13) },
  topicDetails: { flex: 1, gap: moderateScale(4) },
  topicTitle: { fontSize: moderateScale(18), fontWeight: "800", color: GameColors.text },
  topicStatus: { flexDirection: "row", alignItems: "center", gap: moderateScale(6) },
  // Give Android the full remaining row so rounding a measured label cannot clip its last word.
  statusText: { flex: 1 },
  check: { width: moderateScale(17), height: moderateScale(17), borderRadius: moderateScale(9), backgroundColor: GameColors.success, alignItems: "center", justifyContent: "center" },
  topicProgress: { flexShrink: 1, fontSize: moderateScale(13), lineHeight: moderateScale(19), fontWeight: "700", color: GameColors.textMuted },
  completedText: { color: GameColors.success, fontWeight: "900" },
  startedText: { color: GameColors.secondaryDark },
  secondary: { alignItems: "center", padding: moderateScale(14) },
});
