import { FramePlayer } from "@/components/puzzle/result-scenes/FramePlayer";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { PuzzleColors as C } from "@/constants/puzzle-theme";
import { Image } from "expo-image";
import { memo, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, useReducedMotion, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const group = require("./media/paslepes-still.webp");
const idle = require("./media/paslepes-idle.webp");
const introTimes = Array.from({ length: 145 }, (_, i) => i * 1000 / 30);

const idleTimes = Array.from({ length: 91 }, (_, i) => i * 1000 / 15);

// Change decoders on a single canvas. Android can otherwise present an empty
// frame when swapping between a Skia surface and a native animated image.
const Intro = memo(function Intro({ size, visible, onStart }: { size: number; visible: boolean; onStart: () => void }) {
  const reduced = useReducedMotion();
  const clock = useSharedValue(0);
  const [cycle, setCycle] = useState(0);
  const [loopFailed, setLoopFailed] = useState(false);
  const advance = useCallback(() => setCycle(previous => previous + 1), []);
  const skipIntro = useCallback(() => setCycle(1), []);
  const usePoster = useCallback(() => setLoopFailed(true), []);
  const still = reduced || loopFailed;

  return (
    <View style={{ width: size, height: size * 516 / 720 }}>
      {!still && <FramePlayer source={cycle ? idle : require("./media/paslepes.webp")}
        style={StyleSheet.absoluteFill} times={cycle ? idleTimes : introTimes} clock={clock}
        playing={visible} replayKey={cycle} onFirstFrame={onStart} onEnd={advance}
        onError={cycle ? usePoster : skipIntro} />}
      {visible && still && <Image source={group} style={StyleSheet.absoluteFill}
        contentFit="contain" cachePolicy="disk" transition={0} accessible={false}
        autoplay={false} onDisplay={onStart} onError={onStart} />}
    </View>
  );
});

type Props = {
  percent: number;
  phase: "preparing" | "puzzles" | "room" | "ready";
  fontsLoaded: boolean;
  visible: boolean;
  onReady: () => void;
};

export function LoadingScreen({ percent, phase, fontsLoaded, visible, onReady }: Props) {
  const { t } = useTranslation();
  const [started, setStarted] = useState(false);
  const showBrand = useCallback(() => setStarted(true), []);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Keep the 390 × 844 composition on short phones and tablets.
  const scale = Math.min(1.25, (width - insets.left - insets.right) / 390,
    (height - insets.top - insets.bottom) / 530);
  const label = t(`loading.${phase}`);
  const black = fontsLoaded ? styles.black : styles.systemBlack;

  return (
    <View style={styles.overlay} onLayout={onReady} accessibilityViewIsModal>
      {started && <Animated.View entering={FadeIn.duration(400)} style={styles.backdrop} />}
      <View style={{ alignItems: "center", paddingBottom: 76 * scale }}>
        <View style={{ height: 62 * scale }}>
          {started && <Animated.View entering={FadeIn.duration(400)}>
            <Text style={[black, styles.title, { fontSize: 49.5 * scale, lineHeight: 62 * scale, letterSpacing: -1.5 * scale }]}
              allowFontScaling={false} accessibilityRole="header" accessibilityLabel="Math Mews">
              Math <Text style={styles.berry}>Mews</Text>
            </Text>
          </Animated.View>}
        </View>
        <Intro size={360 * scale} visible={visible} onStart={showBrand} />
        {/* Reserve the space so the cat stays put when the bar fades in. */}
        <View style={{ width: 305 * scale, height: 14 * scale, marginTop: 36 * scale }}>
          {started && <Animated.View entering={FadeIn.duration(400)}>
            <ProgressBar progress={percent / 100} height={14 * scale} fillColor={C.primary}
              trackColor={C.progressTrack} accessibilityLabel={t("loading.label") + ". " + label} />
          </Animated.View>}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill, zIndex: 1, alignItems: "center", justifyContent: "center",
    backgroundColor: "#EDFAF5",
  },
  backdrop: {
    ...StyleSheet.absoluteFill, backgroundColor: C.background,
    experimental_backgroundImage: `linear-gradient(180deg, ${C.headerGlow} 0%, #FBFEFD 59%, #FFFFFF 80%)`,
  },
  title: { color: C.text, includeFontPadding: false },
  black: { fontFamily: "MewsNunito900" },
  systemBlack: { fontWeight: "900" },
  berry: { color: C.primary },
});
