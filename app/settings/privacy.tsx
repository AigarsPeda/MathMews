import { IconText as Text } from "@/components/ui/IconText";
import { ScreenBackButton } from "@/components/ui/ScreenBackButton";
import { PrivacyPolicyView } from "@/components/settings/PrivacyPolicyView";
import { GameColors } from "@/constants/game";
import { useLocale } from "@/contexts/LocaleProvider";
import { getPrivacyPolicyContent } from "@/legal/privacy-policy-content";
import { moderateScale } from "@/utils/scale";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function PrivacyScreen() {
  const { locale } = useLocale();
  const content = getPrivacyPolicyContent(locale);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.screen}
        showsVerticalScrollIndicator={false}
      >
        <ScreenBackButton />

        <Text style={styles.title}>{content.screenTitle}</Text>
        <Text style={styles.subtitle}>{content.screenHint}</Text>

        <PrivacyPolicyView />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: GameColors.background,
  },
  scroll: {
    flex: 1,
  },
  screen: {
    paddingHorizontal: moderateScale(16),
    paddingTop: moderateScale(4),
    paddingBottom: moderateScale(24),
    gap: moderateScale(8),
  },
  title: {
    fontSize: moderateScale(28),
    fontWeight: "800",
    color: GameColors.text,
  },
  subtitle: {
    fontSize: moderateScale(14),
    fontWeight: "500",
    color: GameColors.textMuted,
    lineHeight: moderateScale(20),
    marginBottom: moderateScale(8),
  },
});
