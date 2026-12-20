import { GameColors } from "@/constants/game";
import { AppIcon } from "@/components/ui/AppIcon";
import { moderateScale } from "@/utils/scale";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";

type PetSpeechBubbleProps = {
  message: string;
  centered?: boolean;
  puzzle?: boolean;
};

export function PetSpeechBubble({ message, centered, puzzle }: PetSpeechBubbleProps) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      style={styles.wrap}
      entering={reduceMotion ? undefined : FadeIn.duration(140)}
      exiting={reduceMotion ? undefined : FadeOut.duration(180)}
      accessibilityRole={puzzle ? undefined : "text"}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.bubble, puzzle && styles.invite]}>
        {puzzle && <AppIcon name="puzzles" size={moderateScale(22)} />}
        <Text style={[styles.text, puzzle && styles.action]}>{message}</Text>
        {puzzle && <AppIcon name="chevron-right" size={moderateScale(14)} />}
      </View>
      <View style={[styles.tail, centered && styles.centerTail]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    maxWidth: moderateScale(170),
  },
  bubble: {
    backgroundColor: GameColors.background,
    borderRadius: moderateScale(14),
    paddingVertical: moderateScale(5),
    paddingHorizontal: moderateScale(9),
    borderWidth: 1,
    borderColor: GameColors.cardBorder,
  },
  text: {
    fontSize: moderateScale(13),
    fontWeight: "600",
    color: GameColors.text,
    textAlign: "center",
    lineHeight: moderateScale(18),
  },
  invite: { flexDirection: "row", alignItems: "center", gap: moderateScale(6), minHeight: 44 },
  action: { color: GameColors.primaryDark, fontWeight: "700", flexShrink: 1 },
  centerTail: { alignSelf: "center", marginLeft: 0 },
  tail: {
    width: moderateScale(10),
    height: moderateScale(10),
    backgroundColor: GameColors.background,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: GameColors.cardBorder,
    transform: [{ rotate: "45deg" }],
    marginTop: moderateScale(-6),
    alignSelf: "flex-start",
    marginLeft: moderateScale(18),
  },
});
