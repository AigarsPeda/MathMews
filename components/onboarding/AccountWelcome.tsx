import { ParentGateSheet } from "@/components/economy/ParentGateSheet";
import { AppleContinueButton } from "@/components/ui/AppleContinueButton";
import { PuzzleColors as C } from "@/constants/puzzle-theme";
import { APP_LOCALES, type AppLocale } from "@/types/locale";
import { triggerHaptic } from "@/utils/haptics";
import { moderateScale } from "@/utils/scale";
import { Image } from "expo-image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Props = {
  locale: AppLocale;
  onSelectLocale: (locale: AppLocale) => void;
  error: string | null;
  onApple: () => void;
  onGuest: () => void;
};

export function AccountWelcome({ locale, onSelectLocale, error, onApple, onGuest }: Props) {
  const { t } = useTranslation();
  const [checkingParent, setCheckingParent] = useState(false);
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.76, height * 0.36, 340);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
          {checkingParent ? (
            <ParentGateSheet visible embedded onClose={() => setCheckingParent(false)}
              onPass={() => { setCheckingParent(false); onApple(); }} />
          ) : (
            <>
              <View style={styles.languages}>
                {APP_LOCALES.map(code => (
                  <Pressable key={code} accessibilityRole="button"
                    accessibilityState={{ selected: code === locale }}
                    onPress={() => onSelectLocale(code)} style={styles.language}>
                    <Text style={[styles.languageText, code === locale && styles.selected]}>
                      {t(`locale.${code}`)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.hero}>
                <Text accessibilityRole="header" accessibilityLabel="Math Mews" style={styles.brand}>
                  Math <Text style={styles.berry}>Mews</Text>
                </Text>
                <Image source={require("@/assets/3d/cat-preview.png")} contentFit="contain"
                  style={{ width: size, height: size }} accessible={false} />
                <Text style={styles.heading}>{t("onboarding.welcome.title")}</Text>
                <Text style={styles.body}>{t("onboarding.welcome.hint")}</Text>
              </View>
              <View style={styles.actions}>
                {error ? <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text> : null}
                <AppleContinueButton onPress={() => setCheckingParent(true)} />
                <Pressable accessibilityRole="button" onPress={() => { triggerHaptic(); onGuest(); }}
                  style={({ pressed }) => [styles.guest, pressed && styles.pressed]}>
                  <Text style={styles.guestText}>{t("onboarding.welcome.guest")}</Text>
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1, backgroundColor: C.background,
    experimental_backgroundImage: `linear-gradient(180deg, ${C.headerGlow} 0%, #FBFEFD 59%, #FFFFFF 80%)`,
  },
  flex: { flex: 1 },
  screen: {
    flexGrow: 1, justifyContent: "center", width: "100%", maxWidth: 500, alignSelf: "center",
    paddingHorizontal: moderateScale(24), paddingVertical: moderateScale(16),
  },
  languages: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap" },
  language: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center" },
  languageText: { fontFamily: "MewsNunito700", fontSize: 15, color: C.textMuted },
  selected: { color: C.primaryDark, fontFamily: "MewsNunito900", textDecorationLine: "underline" },
  hero: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 24 },
  brand: { fontFamily: "MewsNunito900", color: C.text, fontSize: 44, letterSpacing: -1.2, textAlign: "center" },
  berry: { color: C.primary },
  heading: { fontFamily: "MewsNunito900", color: C.text, fontSize: 26, textAlign: "center", marginTop: 16 },
  body: { fontFamily: "MewsNunito700", color: C.textMuted, fontSize: 16, lineHeight: 23, textAlign: "center", marginTop: 6 },
  actions: { gap: moderateScale(12), paddingBottom: moderateScale(12) },
  guest: {
    minHeight: moderateScale(54), borderWidth: 2, borderRadius: moderateScale(15),
    borderColor: C.primary, justifyContent: "center", padding: 10,
  },
  pressed: { backgroundColor: C.selectedSurface },
  guestText: { color: C.primaryDark, fontFamily: "MewsNunito900", fontSize: 18, textAlign: "center" },
  error: { color: C.incorrect, fontSize: 15, lineHeight: 21, textAlign: "center" },
});
