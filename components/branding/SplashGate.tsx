import { PuzzleColors } from "@/constants/puzzle-theme";
import { AnimatedSplashCat, SplashBackdrop } from "@/components/branding/AnimatedSplashCat";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { GameColors } from "@/constants/game";
import { useAuth } from "@/contexts/AuthProvider";
import { useGame } from "@/contexts/GameProvider";
import { StartupVisualContext } from "@/contexts/StartupVisualContext";
import { getGameAssetLoadingSnapshot, subscribeGameAssetLoading } from "@/lib/init-game-asset-prefetch";
import Constants from "expo-constants";
import * as SplashScreen from "expo-splash-screen";
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Image, StyleSheet, View } from "react-native";

const MIN_SPLASH_MS = 1_200;
const DATA_MAX_WAIT_MS = 12_000;
// A home can prepare seven scenes at once. Keep the cover until their first
// frames are painted, with an independent fallback if a renderer stalls.
const VISUAL_STALL_MS = 25_000;
const APP_NAME = Constants.expoConfig?.name ?? "Math Mews";

export function SplashGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { isReady, cloudRestoreCheckComplete } = useGame();
  const { isAuthReady } = useAuth();
  const assets = useSyncExternalStore(subscribeGameAssetLoading, getGameAssetLoadingSnapshot, getGameAssetLoadingSnapshot);
  const [showOverlay, setShowOverlay] = useState(true);
  const [mountGame, setMountGame] = useState(false);
  const [gameLaidOut, setGameLaidOut] = useState(false);
  const [pendingVisuals, setPendingVisuals] = useState(0);
  const [totalVisuals, setTotalVisuals] = useState(0);
  const [visualWaitElapsed, setVisualWaitElapsed] = useState(false);
  const [brandingReady, setBrandingReady] = useState(false);
  const [logoReady, setLogoReady] = useState(false);
  const [catReady, setCatReady] = useState(false);
  const [layoutReady, setLayoutReady] = useState(false);
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const [dataWaitElapsed, setDataWaitElapsed] = useState(false);
  const nativeSplashHiddenRef = useRef(false);
  const handleBrandingReady = useCallback(() => {
    setBrandingReady(true);
    setCatReady(true);
  }, []);

  useEffect(() => {
    const minimum = setTimeout(() => setMinimumElapsed(true), MIN_SPLASH_MS);
    const deadline = setTimeout(() => setDataWaitElapsed(true), DATA_MAX_WAIT_MS);
    return () => { clearTimeout(minimum); clearTimeout(deadline); };
  }, []);

  const dataComplete = isAuthReady && cloudRestoreCheckComplete;
  const canOpen = logoReady && catReady && layoutReady && isReady && assets.mayContinue && (dataComplete || dataWaitElapsed) && minimumElapsed;
  useEffect(() => {
    if (!canOpen || mountGame) return;
    // Mount beneath the opaque loading screen before revealing gameplay.
    const timer = setTimeout(() => setMountGame(true), 250);
    return () => clearTimeout(timer);
  }, [canOpen, mountGame]);

  const handleGameLayout = useCallback(() => setGameLaidOut(true), []);
  const holdVisual = useCallback(() => {
    setTotalVisuals(count => count + 1);
    setPendingVisuals(count => count + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setPendingVisuals(count => count - 1);
    };
  }, []);

  useEffect(() => {
    if (!mountGame || !showOverlay || !pendingVisuals) return;
    const deadline = setTimeout(() => setVisualWaitElapsed(true), VISUAL_STALL_MS);
    return () => clearTimeout(deadline);
  }, [mountGame, showOverlay, pendingVisuals]);

  useEffect(() => {
    if (!logoReady || !catReady || !layoutReady || nativeSplashHiddenRef.current) return;
    // Image decode and layout can arrive before Fabric has painted. Keep the
    // native cover through a drawing turn of the full opaque React screen.
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        nativeSplashHiddenRef.current = true;
        SplashScreen.hideAsync().catch(() => {});
      });
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); };
  }, [catReady, layoutReady, logoReady]);

  useEffect(() => {
    if (!mountGame || !gameLaidOut || !showOverlay || (pendingVisuals > 0 && !visualWaitElapsed)) return;
    // Retain the loading cover while the navigator's initial native layout
    // paints. The parent stays mounted during both startup handoffs.
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setShowOverlay(false));
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); };
  }, [gameLaidOut, mountGame, pendingVisuals, showOverlay, visualWaitElapsed]);

  const readyAssets = assets.completed - assets.failed;
  const assetFraction = assets.total > 0 ? readyAssets / assets.total : 0;
  // Downloading is only part of startup. Native scenes must also upload their
  // models and paint before the cover can reveal the game. Timeouts earn no credit.
  const visualFraction = mountGame && gameLaidOut && totalVisuals > 0
    ? (totalVisuals - pendingVisuals) / totalVisuals : 0;
  const progress = .5 * assetFraction + .1 * Number(isReady) + .075 * Number(isAuthReady)
    + .075 * Number(cloudRestoreCheckComplete) + .2 * visualFraction + .05 * Number(!showOverlay);

  return (
    <View style={styles.gate} onLayout={() => setLayoutReady(true)}>
      {mountGame ? (
        <View style={styles.game} onLayout={handleGameLayout} accessibilityElementsHidden={showOverlay}
          importantForAccessibility={showOverlay ? "no-hide-descendants" : "auto"} pointerEvents={showOverlay ? "none" : "auto"}>
          <StartupVisualContext.Provider value={showOverlay ? holdVisual : null}>{children}</StartupVisualContext.Provider>
        </View>
      ) : null}
      {showOverlay ? (
        <View style={styles.overlay} accessibilityViewIsModal>
          <SplashBackdrop>
            <View style={styles.content} accessible accessibilityRole="header" accessibilityLabel={APP_NAME}>
              <Image source={require("@/assets/images/splash-brand.png")} style={styles.brandingImage} resizeMode="contain" onLoad={() => setLogoReady(true)} />
              <View style={styles.cat}>
                <AnimatedSplashCat size={192} playing={brandingReady} onReady={handleBrandingReady} />
                {!brandingReady ? <Image source={require("@/assets/3d/cat-splash.png")} style={styles.portrait} resizeMode="contain" onLoad={() => setCatReady(true)} /> : null}
              </View>
            </View>
            <View style={styles.loading}>
              <ProgressBar progress={progress} style={styles.progressBar} fillColor={PuzzleColors.primary} trackColor={GameColors.cardBorder} accessibilityLabel={t("loading.label")} />
            </View>
          </SplashBackdrop>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gate: { flex: 1, backgroundColor: GameColors.background },
  game: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: GameColors.background, zIndex: 1 },
  content: { width: 240, height: 240, overflow: "hidden" },
  // Image supplies its asset's intrinsic dimensions before applying styles.
  // Absolute-fill offsets alone do not override the 640 px source size.
  brandingImage: { ...StyleSheet.absoluteFill, width: 240, height: 240 },
  portrait: { ...StyleSheet.absoluteFill, width: 192, height: 192 },
  cat: { position: "absolute", left: 24, top: 0, width: 192, height: 192, overflow: "hidden", backgroundColor: GameColors.background },
  loading: { position: "absolute", top: "50%", marginTop: 152, width: 240 },
  progressBar: { height: 8, borderRadius: 4 },
});
