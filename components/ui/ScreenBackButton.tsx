import { BackButtonLabel } from "@/components/ui/BackButtonLabel";
import { GameColors } from "@/constants/game";
import { triggerHaptic } from "@/utils/haptics";
import { moderateScale } from "@/utils/scale";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";

export function ScreenBackButton({ fallback }: { fallback?: "/" | "/puzzles" }) {
  const router = useRouter();
  const { t } = useTranslation();

  function goBack() {
    triggerHaptic();
    if (fallback && !router.canGoBack()) router.replace(fallback);
    else router.back();
  }

  return (
    <Pressable onPress={goBack} style={styles.button} accessibilityRole="button" accessibilityLabel={t("common.back")}>
      <BackButtonLabel style={styles.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: moderateScale(48),
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  text: {
    fontSize: moderateScale(16),
    fontWeight: "700",
    color: GameColors.text,
  },
});
