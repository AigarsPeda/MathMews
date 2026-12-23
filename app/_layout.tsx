import "@/lib/init-splash-screen";
import "@/lib/init-error-reporting";
import "@/lib/init-game-asset-prefetch";
import { useEffect, useState } from "react";
import { addEventListener, clearInitialURL } from "expo-linking";
import { RecoveryBoundary } from "@/components/recovery/RecoveryBoundary";
import { AppRecoveryScreen } from "@/components/recovery/AppRecoveryScreen";
import { reportAppError } from "@/lib/app-diagnostics";
import type { ErrorBoundaryProps } from "expo-router";
import { SplashGate } from "@/components/branding/SplashGate";
import { ExpoUIHost } from "@/components/ui/ExpoUIHost";
import { AuthProvider } from "@/contexts/AuthProvider";
import { GameProvider } from "@/contexts/GameProvider";
import { WalletSyncNotice } from "@/components/economy/WalletSyncNotice";
import { StoreCatalogSync } from "@/components/store/StoreCatalogSync";
import { IAPProvider } from "@/contexts/IAPProvider";
import { LocaleProvider } from "@/contexts/LocaleProvider";
import { PetDisplayProvider } from "@/pet-display/PetDisplayProvider";
import { GameColors } from "@/constants/game";
import "@/i18n";
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
} from "expo-router";
import { Dimensions, Platform, View, useColorScheme } from "react-native";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import "react-native-reanimated";

// The scene may start React before UIKit reports safe-area measurements.
// Render the loading screen immediately; native measurements update afterward.
const INITIAL_SAFE_AREA = initialWindowMetrics ?? {
  frame: { x: 0, y: 0, width: Dimensions.get("window").width, height: Dimensions.get("window").height },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};

const GAME_LIGHT_THEME = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: GameColors.background } };
const GAME_DARK_THEME = { ...DarkTheme, colors: { ...DarkTheme.colors, background: GameColors.background } };

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [catalogLoaded, setCatalogLoaded] = useState<boolean | null>(null);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    // Router has consumed the launch link. Do not replay it on a JS reload.
    clearInitialURL();
    const subscription = addEventListener("url", clearInitialURL);
    return () => subscription.remove();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: GameColors.background }}>
      <SafeAreaProvider initialMetrics={INITIAL_SAFE_AREA}>
      <LocaleProvider>
        <AuthProvider>
        <StoreCatalogSync onInitialSync={setCatalogLoaded} />
        <GameProvider>
          <RecoveryBoundary scope="app-screen" fallback={(_, retry) => <AppRecoveryScreen retry={retry}/>}><SplashGate catalogLoaded={catalogLoaded}>
            <IAPProvider>
            <PetDisplayProvider>
              <ExpoUIHost>
                <ThemeProvider
                  value={colorScheme === "dark" ? GAME_DARK_THEME : GAME_LIGHT_THEME}
                >
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: GameColors.background },
                      // iOS's default push ignores animationDuration. simple_push
                      // keeps a native horizontal transition with a shorter duration.
                      animation: Platform.OS === "ios" ? "simple_push" : "slide_from_right",
                      animationDuration: 220,
                      gestureEnabled: true,
                      gestureDirection: "horizontal",
                      statusBarStyle: colorScheme === "dark" ? "light" : "dark",
                    }}
                  >
                    {/* Both entry screens have a light safe area even in dark mode. */}
                    <Stack.Screen name="index" options={{ headerShown: false, statusBarStyle: "dark" }} />
                    <Stack.Screen
                      name="puzzles"
                      options={{ headerShown: false, statusBarStyle: "dark", contentStyle: { backgroundColor: "#FFFFFF" } }}
                    />
                    <Stack.Screen name="puzzle-layout-qa" options={{ fullScreenGestureEnabled: false }} />
                    <Stack.Screen name="play" options={{ fullScreenGestureEnabled: false, headerShown: false, statusBarStyle: "dark", contentStyle: { backgroundColor: "#FFFFFF" }, animationTypeForReplace: "push", animationDuration: 160 }} />
                    <Stack.Screen name="stats" options={{ headerShown: false }} />
                    <Stack.Screen name="achievements" options={{ headerShown: false }} />
                    <Stack.Screen
                      name="settings"
                      options={{ headerShown: false }}
                    />
                    <Stack.Screen name="store" options={{ headerShown: false, animationDuration: 220 }} />
                    <Stack.Screen
                      name="onboarding/name-pet"
                      options={{ headerShown: false, statusBarStyle: "dark" }}
                    />
                  </Stack>
                  <WalletSyncNotice />
                </ThemeProvider>
              </ExpoUIHost>
            </PetDisplayProvider>
            </IAPProvider>
          </SplashGate></RecoveryBoundary>
        </GameProvider>
        </AuthProvider>
    </LocaleProvider>
      </SafeAreaProvider>
    </View>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { reportAppError('app-root', error); }, [error]);
  return <AppRecoveryScreen retry={retry}/>;
}
