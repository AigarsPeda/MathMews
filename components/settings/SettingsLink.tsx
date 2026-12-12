import { triggerHaptic } from "@/utils/haptics";
import { GameColors } from "@/constants/game";
import { moderateScale } from "@/utils/scale";
import { AppIcon } from "@/components/ui/AppIcon";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

export function SettingsLink({ destination }: { destination: "privacy" | "licenses" }) {
  const router = useRouter();
  const { t } = useTranslation();

  const handlePress = useCallback(() => {
    triggerHaptic();
    router.push(`/settings/${destination}` as const);
  }, [router, destination]);

  return (
    <Pressable
      onPress={handlePress}
      style={styles.section}
      accessibilityRole="button"
      accessibilityLabel={t(`settings.${destination}`)}
    >
      <View style={styles.textWrap}>
        <Text style={styles.sectionTitle}>{t(`settings.${destination}`)}</Text>
        <Text style={styles.sectionHint}>{t(`settings.${destination}Hint`)}</Text>
      </View>
      <AppIcon name="chevron-right" size={moderateScale(24)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: moderateScale(12),
    backgroundColor: GameColors.card,
    borderRadius: moderateScale(16),
    borderWidth: 2,
    borderColor: GameColors.cardBorder,
    padding: moderateScale(16),
  },
  textWrap: {
    flex: 1,
    gap: moderateScale(4),
  },
  sectionTitle: {
    fontSize: moderateScale(18),
    fontWeight: "800",
    color: GameColors.text,
  },
  sectionHint: {
    fontSize: moderateScale(14),
    fontWeight: "500",
    color: GameColors.textMuted,
    lineHeight: moderateScale(20),
  },
});
