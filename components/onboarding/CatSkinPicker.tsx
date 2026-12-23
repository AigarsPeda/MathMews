import { triggerHaptic } from "@/utils/haptics";
import { AppIcon } from "@/components/ui/AppIcon";
import { PetDisplay } from "@/pet-display/components/PetDisplay";
import { GameColors } from "@/constants/game";
import {
  CAT_SKIN_IDS,
  CAT_SKIN_PREVIEWS,
  type CatSkinId,
} from "@/constants/cat-skins";
import { StartupVisualContext, useStartupVisualReady } from "@/contexts/StartupVisualContext";
import { moderateScale } from "@/utils/scale";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

type CatSkinPickerProps = {
  value: CatSkinId;
  onChange: (skinId: CatSkinId) => void;
};

// Register each preview before layout. Load its portrait and live model together
// so the first screen can open on a drawn frame even on a slow renderer.
function CoatPreview({ skinId }: { skinId: CatSkinId }) {
  const [playing, setPlaying] = useState(false);
  const showModel = useCallback(() => setPlaying(true), []);
  useStartupVisualReady(playing);
  const size = moderateScale(64);
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {/* This preview already holds the cover, so don't count its nested surface twice. */}
      <StartupVisualContext.Provider value={null}>
        <PetDisplay petType="cat" catSkinId={skinId} mood="idle" width={size}
          loop transparentBackground onModelReady={showModel} />
      </StartupVisualContext.Provider>
      {!playing && <Image source={CAT_SKIN_PREVIEWS[skinId]} resizeMode="contain" fadeDuration={0}
        accessible={false} style={[StyleSheet.absoluteFill, { width: size, height: size }]} />}
    </View>
  );
}

export function CatSkinPicker({ value, onChange }: CatSkinPickerProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{t("onboarding.catColor")}</Text>
      <View style={styles.options}>
        {CAT_SKIN_IDS.map((skinId) => {
          const selected = value === skinId;
          return (
            <Pressable
              key={skinId}
              onPress={() => {
                if (skinId === value) return;
                triggerHaptic();
                onChange(skinId);
              }}
              style={[styles.option, selected && styles.optionSelected]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={t(`onboarding.catSkin.${skinId}`)}
            >
              <View style={styles.preview}>
                <CoatPreview skinId={skinId} />
              </View>
              <View style={styles.optionFooter}>
                <Text
                  style={[
                    styles.optionText,
                    selected && styles.optionTextSelected,
                  ]}
                >
                  {t(`onboarding.catSkin.${skinId}`)}
                </Text>
                {selected ? <AppIcon name="check" size={moderateScale(12) * 1.2} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: moderateScale(6),
  },
  label: {
    fontSize: moderateScale(16),
    fontWeight: "700",
    color: GameColors.text,
  },
  options: {
    flexDirection: "row",
    gap: moderateScale(8),
  },
  option: {
    flex: 1,
    minHeight: moderateScale(96),
    borderRadius: moderateScale(14),
    borderWidth: 2,
    borderColor: GameColors.cardBorder,
    backgroundColor: GameColors.card,
    alignItems: "stretch",
    paddingVertical: moderateScale(8),
    paddingHorizontal: moderateScale(6),
    gap: moderateScale(4),
  },
  optionSelected: {
    borderColor: GameColors.primary,
    backgroundColor: "#FFF8F5",
  },
  preview: {
    flex: 1,
    minHeight: moderateScale(64),
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  optionFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: moderateScale(4),
  },
  optionText: {
    fontSize: moderateScale(12),
    fontWeight: "700",
    color: GameColors.text,
    textAlign: "center",
  },
  optionTextSelected: {
    color: GameColors.primary,
  },
});
