import { IconText as Text } from "@/components/ui/IconText";
import { ScreenBackButton } from "@/components/ui/ScreenBackButton";
import { LicenseList } from "@/components/settings/LicenseList";
import { GameColors } from "@/constants/game";
import { moderateScale } from "@/utils/scale";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function LicensesScreen() {
  const { t } = useTranslation();

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.screen}>
        <ScreenBackButton />

        <Text style={styles.title}>{t("settings.licenses")}</Text>
        <Text style={styles.subtitle}>{t("settings.licensesHint")}</Text>

        <LicenseList style={styles.list} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: GameColors.background,
  },
  screen: {
    flex: 1,
    paddingHorizontal: moderateScale(16),
    paddingTop: moderateScale(4),
    paddingBottom: moderateScale(16),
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
    marginBottom: moderateScale(4),
  },
  list: {
    flex: 1,
  },
});
