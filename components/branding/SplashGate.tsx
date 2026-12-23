import { LoadingScreen } from "@/components/branding/LoadingScreen";
import { PuzzleFontAssets } from "@/constants/puzzle-fonts";
import { getPuzzlesByDifficulty, PUZZLE_DIFFICULTIES } from "@/constants/puzzles";
import { useAuth } from "@/contexts/AuthProvider";
import { useGame } from "@/contexts/GameProvider";
import { useLocale } from "@/contexts/LocaleProvider";
import { StartupVisualContext } from "@/contexts/StartupVisualContext";
import { reportAppError } from "@/lib/app-diagnostics";
import { getGameAssetLoadingSnapshot, subscribeGameAssetLoading } from "@/lib/init-game-asset-prefetch";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { type ReactNode, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Platform, StatusBar, StyleSheet, View } from "react-native";

const DATA_MAX_WAIT_MS = 12_000;
const VISUAL_STALL_MS = 25_000;

// Use the same memoized localized sets as the game. Yield between difficulties
// so a large catalog doesn't monopolize the JS thread during startup.
function useStartupPuzzles(enabled: boolean) {
  const { locale, isReady } = useLocale();
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled || !isReady) return;
    let index = 0;
    function prepare() {
      try {
        getPuzzlesByDifficulty(locale, PUZZLE_DIFFICULTIES[index]);
        setLoaded(++index);
        if (index < PUZZLE_DIFFICULTIES.length) frame = requestAnimationFrame(prepare);
      } catch (error) {
        reportAppError("startup-puzzles", error);
        setFailed(true);
      }
    }
    let frame = requestAnimationFrame(prepare);
    return () => cancelAnimationFrame(frame);
  }, [enabled, isReady, locale]);
  return { fraction: loaded / PUZZLE_DIFFICULTIES.length, failed };
}

export function SplashGate({ children, catalogLoaded }: { children: ReactNode; catalogLoaded: boolean | null }) {
  const { isReady, cloudRestoreCheckComplete, hasCompletedOnboarding, isWalletReady } = useGame();
  const { isAuthReady, userId } = useAuth();
  const assets = useSyncExternalStore(subscribeGameAssetLoading, getGameAssetLoadingSnapshot, getGameAssetLoadingSnapshot);
  const [fontsLoaded, fontError] = useFonts(PuzzleFontAssets);
  const [showOverlay, setShowOverlay] = useState(true);
  const [nativeHidden, setNativeHidden] = useState(false);
  const [mountGame, setMountGame] = useState(false);
  const [gameLaidOut, setGameLaidOut] = useState(false);
  const [pendingVisuals, setPendingVisuals] = useState(0);
  const [totalVisuals, setTotalVisuals] = useState(0);
  const [visualWaitElapsed, setVisualWaitElapsed] = useState(false);
  const [artReady, setArtReady] = useState(false);
  const [layoutReady, setLayoutReady] = useState(false);
  const [dataWaitElapsed, setDataWaitElapsed] = useState(false);
  const [paintedVisuals, setPaintedVisuals] = useState<number | null>(null);
  const handleArtReady = useCallback(() => setArtReady(true), []);
  const puzzles = useStartupPuzzles(showOverlay && nativeHidden);

  useEffect(() => {
    if (!showOverlay) return;
    const deadline = setTimeout(() => setDataWaitElapsed(true), DATA_MAX_WAIT_MS);
    return () => clearTimeout(deadline);
  }, [showOverlay]);

  // Keep the OS cover until a drawing turn of the opaque React replacement.
  // The mint background is ready before the animation and bar appear.
  useEffect(() => {
    if (nativeHidden || !layoutReady || (!artReady && !dataWaitElapsed)) return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      // Android can otherwise switch to white icons on mint between the
      // system splash and the first native-stack screen.
      if (Platform.OS === "android") StatusBar.setBarStyle("dark-content");
      secondFrame = requestAnimationFrame(() => {
        SplashScreen.hideAsync().catch(() => {});
        setNativeHidden(true);
      });
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); };
  }, [artReady, dataWaitElapsed, layoutReady, nativeHidden]);

  const dataComplete = isAuthReady && cloudRestoreCheckComplete;
  const balanceReady = !hasCompletedOnboarding || !userId || isWalletReady;
  const puzzlesComplete = puzzles.fraction === 1 && fontsLoaded;
  const puzzlesSettled = (puzzles.fraction === 1 || puzzles.failed) && (fontsLoaded || !!fontError);
  // Start the room as soon as the save is known, in parallel with remaining assets.
  const canMount = nativeHidden && isReady && (dataComplete || dataWaitElapsed);
  if (canMount && !mountGame) setMountGame(true);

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

  const canReveal = mountGame && gameLaidOut && assets.mayContinue
    && ((balanceReady && puzzlesSettled && catalogLoaded !== null) || dataWaitElapsed)
    && (pendingVisuals === 0 || visualWaitElapsed);
  useEffect(() => {
    if (!showOverlay || !canReveal) return;
    // The navigator must paint before we can report 100%. Cancel the handoff
    // if another scene registers while the first frame is being drawn.
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setPaintedVisuals(totalVisuals));
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); };
  }, [canReveal, showOverlay, totalVisuals]);
  const painted = paintedVisuals === totalVisuals;
  useEffect(() => {
    if (!painted || !canReveal || !showOverlay) return;
    const frame = requestAnimationFrame(() => setShowOverlay(false));
    return () => cancelAnimationFrame(frame);
  }, [painted, canReveal, showOverlay]);

  // Weights describe work, never elapsed time. Only successful loads earn credit.
  const assetFraction = assets.total > 0 ? Math.max(0, assets.completed - assets.failed) / assets.total
    : Number(assets.finished && !assets.failed);
  const sceneFraction = gameLaidOut && totalVisuals ? (totalVisuals - pendingVisuals) / totalVisuals : 0;
  const complete = painted && canReveal && !pendingVisuals && assetFraction === 1 && assets.finished
    && isReady && dataComplete && balanceReady && puzzlesComplete && catalogLoaded === true;
  const earned = 40 * assetFraction + 10 * Number(isReady) + 3 * Number(isAuthReady) + 2 * Number(catalogLoaded)
    + 3 * Number(cloudRestoreCheckComplete) + 2 * Number(dataComplete && balanceReady)
    + 5 * Number(fontsLoaded) + 10 * puzzles.fraction
    + 5 * Number(gameLaidOut) + 15 * sceneFraction;
  // Nested rooms may register after an earlier portrait has already painted.
  const [peak, setPeak] = useState(0);
  const percent = complete ? 100 : Math.max(peak, Math.floor(earned));
  if (showOverlay && !complete && percent > peak) setPeak(percent);
  const phase = complete ? "ready" : nativeHidden && !puzzlesSettled ? "puzzles"
    : mountGame && (!gameLaidOut || pendingVisuals > 0 || assets.finished) ? "room" : "preparing";

  return (
    <View style={styles.gate} onLayout={() => setLayoutReady(true)}>
      {/* Keep the same native parent when touch and accessibility are enabled.
          Flattening this view would detach every Android Filament texture. */}
      {mountGame ? (
        <View collapsable={false} style={styles.game} onLayout={() => setGameLaidOut(true)} accessibilityElementsHidden={showOverlay}
          importantForAccessibility={showOverlay ? "no-hide-descendants" : "auto"} pointerEvents={showOverlay ? "none" : "auto"}>
          <StartupVisualContext.Provider value={showOverlay ? holdVisual : null}>{children}</StartupVisualContext.Provider>
        </View>
      ) : null}
      {showOverlay && <LoadingScreen percent={percent} phase={phase} fontsLoaded={fontsLoaded}
        visible={nativeHidden} onReady={handleArtReady} />}
    </View>
  );
}

const styles = StyleSheet.create({
  gate: { flex: 1, backgroundColor: "#EDFAF5" },
  game: { flex: 1 },
});
