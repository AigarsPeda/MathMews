import { CatPlanDecoration } from "@/components/puzzle/CatPlanDecoration";
import { PuzzleText as Text } from "@/components/puzzle/PuzzleText";
import { PuzzleButton } from "@/components/puzzle/PuzzleButton";
import { PuzzleGradient, PuzzleHeaderGlow } from "@/components/puzzle/PuzzleGradient";
import { AppIcon } from "@/components/ui/AppIcon";
import { PuzzleCatCompanion } from "@/components/puzzle/PuzzleCatCompanion";
import { AppBottomSheet } from "@/components/ui/AppBottomSheet";
import { PuzzleColors as GameColors } from "@/constants/puzzle-theme";
import { LIFE_BUY_COST } from "@/constants/game";
import type { PetAnimationState, PetType } from "@/types/game";
import type { PuzzleCatReaction } from "@/constants/puzzle-cat-reactions";
import { moderateScale } from "@/utils/scale";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

type ResultOverlayProps = {
  visible: boolean;
  correct: boolean;
  petType: PetType;
  catSkinId?: string;
  petMood: PetAnimationState;
  catReaction?: PuzzleCatReaction;
  petName: string;
  encouragement: string;
  artwork?: ReactNode;
  challengeClock?: ReactNode;
  message: string;
  /** The animation already celebrates ordinary correct answers. */
  praiseOnly?: boolean;
  detail: string;
  summary?: string;
  decorationLessonId?: string;
  coinsEarned?: number;
  pendingCoins?: number;
  coinType?: "regular" | "sparkle";
  continueLabel?: string;
  onContinue: () => void;
  onGoHome?: () => void;
  secondaryLabel?: string;
  onBuyLife?: () => void;
  buyLifeCost?: number;
  coins?: number;
};

export function ResultOverlay({
  visible,
  correct,
  petType,
  catSkinId,
  petMood,
  catReaction,
  petName,
  encouragement,
  artwork,
  challengeClock,
  message,
  praiseOnly,
  detail,
  summary,
  decorationLessonId,
  coinsEarned = 0,
  pendingCoins = 0,
  coinType = "regular",
  continueLabel,
  onContinue,
  onGoHome,
  secondaryLabel,
  onBuyLife,
  buyLifeCost = LIFE_BUY_COST,
  coins = 0,
}: ResultOverlayProps) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const actionHandled = useRef(false);
  const pendingAction = useRef<"continue" | "home" | null>(null);
  const [closing, setClosing] = useState(false);
  const [bodyHeight, setBodyHeight] = useState(0);
  const [actionsHeight, setActionsHeight] = useState(0);
  if (!visible && closing) setClosing(false);
  useEffect(() => {
    if (visible) {
      actionHandled.current = false;
      pendingAction.current = null;
    }
  }, [visible]);
  const continueOnce = () => {
    if (actionHandled.current) return;
    actionHandled.current = true;
    pendingAction.current = "continue";
    setClosing(true);
  };
  const goHomeOnce = () => {
    if (actionHandled.current) return;
    actionHandled.current = true;
    pendingAction.current = "home";
    setClosing(true);
  };
  const handleDismissComplete = () => {
    // A swipe may finish before iOS sends its presentation-change event.
    const action = pendingAction.current ?? (!actionHandled.current && visible ? "continue" : null);
    actionHandled.current = true;
    pendingAction.current = null;
    if (action === "home") onGoHome?.();
    else if (action === "continue") onContinue();
  };

  const pending = correct && pendingCoins > 0;
  const measuredHeight = bodyHeight && actionsHeight ? bodyHeight + actionsHeight : undefined;
  const planReward = !!decorationLessonId && !!onGoHome;
  return (
    <AppBottomSheet backgroundColor={GameColors.background} visible={visible && !closing} onClose={continueOnce}
      onDismissComplete={handleDismissComplete} expanded preferredContentHeight={artwork ? measuredHeight : undefined}>
      {/* A live Dynamic Type change can leave the presented sheet's text at its previous bounds. */}
      {contentHeight => <View key={fontScale} style={[styles.screen, contentHeight !== undefined && { height: contentHeight, flex: 0 }]}>
        <PuzzleHeaderGlow color={GameColors.rewardGlow} />
        <ScrollView style={styles.body} nestedScrollEnabled={Platform.OS === "android"} contentContainerStyle={styles.card}
          onContentSizeChange={(_, height) => setBodyHeight(height)}>
          {artwork}
          {!artwork && !decorationLessonId && <PuzzleCatCompanion key={`${visible}-${petMood}-${catReaction}-${encouragement}`} petType={petType}
            catSkinId={catSkinId} mood={petMood} reaction={catReaction} petName={petName} message={encouragement} portraitSize={180} />}

          {praiseOnly ? (
            <View accessible accessibilityRole="header" accessibilityLabel={`${message} ${detail}`} style={styles.solution}>
              <AppIcon name="check" size={moderateScale(24)} />
              <Text style={[styles.detail, styles.answer]}>{detail}</Text>
            </View>
          ) : <>
            <Text accessibilityRole="header" accessibilityLabel={summary ? `${message} ${summary}` : undefined}
              style={summary ? styles.summary : [styles.title, correct ? styles.titleSuccess : styles.titleHint]}>
              {summary || message}
            </Text>
            <Text style={styles.detail}>{detail}</Text>
          </>}

          {correct && (coinsEarned > 0 || decorationLessonId) && (
            <View
              style={[
                styles.coinRow,
                planReward && styles.planReward,
                coinType === "sparkle" && styles.sparkleCoinRow,
              ]}
            >
              <PuzzleGradient colors={[GameColors.rewardSurface, "#FFE393"]} />
              {decorationLessonId && <CatPlanDecoration lessonId={decorationLessonId} earned compact />}
              {coinsEarned > 0 && <>
                <AppIcon name={coinType === "sparkle" ? "sparkle" : "coin"} size={moderateScale(28)} />
                <Text style={[styles.coinText, coinType === "sparkle" && styles.sparkleCoinText]}
                  accessibilityLabel={decorationLessonId ? t("play.coinsEarned", { count: coinsEarned }) : undefined}>
                  +{coinsEarned}{!decorationLessonId && ` ${t(coinType === "sparkle" ? "play.sparkleCoinsLabel" : "play.coinsLabel")}`}
                </Text>
              </>}
            </View>
          )}

        </ScrollView>
        <View style={[styles.actions, planReward && styles.planActions]} onLayout={event => setActionsHeight(event.nativeEvent.layout.height)}>
          {pending ? <View style={styles.pendingReward}>
            <AppIcon name="coin" size={moderateScale(24)} />
            <Text style={styles.coinText}>{t("timedChallenge.pendingCoins", { count: pendingCoins })}</Text>
            {challengeClock}
          </View> : challengeClock}
          <PuzzleButton
            style={planReward ? styles.planButton : undefined}
            label={continueLabel ?? (correct ? t("play.nextPuzzle") : t("play.tryAgain"))}
            onPress={continueOnce}
            disabled={closing}
            accessibilityRole="button"
            accessibilityLabel={
              continueLabel ??
              (correct ? t("play.a11yNext") : t("play.a11yTryAgain"))
            }
          />

          {onGoHome && (
            <Pressable
              style={[styles.secondaryButton, planReward && styles.planButton]}
              onPress={goHomeOnce}
              disabled={closing}
              accessibilityRole="button"
              accessibilityLabel={secondaryLabel ?? t("play.a11yHome")}
            >
              <Text style={styles.secondaryButtonText}>
                {secondaryLabel ?? t("play.backToHome")}
              </Text>
            </Pressable>
          )}

          {!correct && onBuyLife && coins >= buyLifeCost ? (
            <Pressable
              style={styles.buyLifeButton}
              onPress={onBuyLife}
              accessibilityRole="button"
              accessibilityLabel={t("lives.a11yBuy", { cost: buyLifeCost })}
            >
              <Text style={styles.buyLifeButtonText}>
                {t("lives.buyLife", { cost: buyLifeCost })}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>}
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  pendingReward: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: moderateScale(8),
    paddingHorizontal: moderateScale(12),
    paddingVertical: moderateScale(3),
    borderRadius: moderateScale(16),
    backgroundColor: GameColors.rewardSurface,
  },
  screen: { flex: 1, width: "100%", backgroundColor: GameColors.background },
  body: { flex: 1, minHeight: 0 },
  card: {
    width: "100%",
    paddingTop: moderateScale(20),
    paddingHorizontal: moderateScale(20),
    paddingBottom: moderateScale(6),
    alignItems: "center",
    gap: moderateScale(8),
  },
  title: {
    fontSize: moderateScale(22),
    fontWeight: "800",
    textAlign: "center",
  },
  titleSuccess: {
    color: GameColors.text,
  },
  titleHint: {
    color: "#99501A",
  },
  solution: { flexDirection: "row", alignItems: "center", gap: moderateScale(6) },
  answer: { flexShrink: 1, fontWeight: "700" },
  detail: {
    fontSize: moderateScale(16),
    fontWeight: "500",
    color: GameColors.text,
    textAlign: "center",
    lineHeight: moderateScale(24),
  },
  summary: { fontSize: moderateScale(16), lineHeight: moderateScale(22), fontWeight: "800", textAlign: "center", color: GameColors.text },
  planReward: { paddingVertical: moderateScale(6) },
  planActions: { flexDirection: "row-reverse", alignItems: "stretch" },
  planButton: { flex: 1, width: undefined },
  coinRow: {
    width: "100%",
    overflow: "hidden",
    justifyContent: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: moderateScale(6),
    backgroundColor: GameColors.rewardSurface,
    borderRadius: moderateScale(16),
    paddingVertical: moderateScale(10),
    paddingHorizontal: moderateScale(12),
  },
  sparkleCoinRow: {
    backgroundColor: "#F3EEFF",
  },
  coinText: {
    flexShrink: 1,
    textAlign: "center",
    fontSize: moderateScale(16),
    fontWeight: "700",
    color: GameColors.coinText,
  },
  sparkleCoinText: {
    color: "#6B4FCF",
  },
  actions: {
    flexShrink: 0,
    width: "100%",
    gap: moderateScale(10),
    paddingHorizontal: moderateScale(20),
    paddingTop: moderateScale(6),
    backgroundColor: GameColors.background,
  },
  secondaryButton: {
    width: "100%",
    minHeight: moderateScale(48),
    borderRadius: moderateScale(16),
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: moderateScale(12),
  },
  secondaryButtonText: {
    textAlign: "center",
    fontSize: moderateScale(16),
    fontWeight: "700",
    color: GameColors.primary,
  },
  buyLifeButton: {
    width: "100%",
    minHeight: moderateScale(48),
    borderRadius: moderateScale(16),
    borderBottomWidth: 3,
    borderColor: GameColors.primary,
    backgroundColor: GameColors.selectedSurface,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: moderateScale(12),
  },
  buyLifeButtonText: {
    fontSize: moderateScale(16),
    fontWeight: "800",
    color: GameColors.primary,
  },
});
