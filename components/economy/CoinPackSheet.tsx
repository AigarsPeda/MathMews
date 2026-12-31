import { triggerHaptic } from "@/utils/haptics";
import { ParentGateSheet } from "@/components/economy/ParentGateSheet";
import { AppIcon } from "@/components/ui/AppIcon";
import { AppBottomSheet } from "@/components/ui/AppBottomSheet";
import { AppleContinueButton } from "@/components/ui/AppleContinueButton";
import type { CoinPackProductId } from "@/constants/iap-products";
import { GameColors } from "@/constants/game";
import { RestoreMenuContent } from "@/components/economy/RestoreMenuContent";
import { useIAP } from "@/contexts/IAPProvider";
import { useAuth } from "@/contexts/AuthProvider";
import { useGameActions } from "@/contexts/GameProvider";
import { moderateScale } from "@/utils/scale";
import * as Haptics from "expo-haptics";
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

type CoinPackSheetProps = {
  visible: boolean;
  onClose: () => void;
};

export function CoinPackSheet({ visible, onClose }: CoinPackSheetProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { platformRestoreProvider, isPlatformAuthAvailable, isAuthReady, isAccountChanging, userId, protectProgress } = useAuth();
  const { syncToCloud } = useGameActions();
  const {
    isReady,
    isSupported,
    requiresAccountLink,
    coinPackCatalog,
    purchaseCoinPack,
    refreshOfferings,
  } = useIAP();
  // Store availability can recover while this sheet is open. It must never
  // count as a successful parent check.
  const [view, setView] = useState<"parent" | "coins" | "restore">("parent");
  const [purchasingId, setPurchasingId] = useState<CoinPackProductId | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<"error" | "info" | null>(
    null,
  );
  const [linking, setLinking] = useState(false);

  const displayItems = coinPackCatalog;

  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible); setStatusMessage(null); setStatusKind(null);
    if (visible) setView("parent");
    if (!visible) setPurchasingId(null);
  }
  useEffect(() => { if (visible) void refreshOfferings(); }, [refreshOfferings, visible]);
  useEffect(() => {
    if (!visible) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') setView('parent');
    });
    return () => subscription.remove();
  }, [visible]);

  const handlePurchase = useCallback(
    async (productId: CoinPackProductId) => {
      if (purchasingId) return;

      setStatusMessage(null);
      setStatusKind(null);
      setPurchasingId(productId);
      triggerHaptic();

      const result = await purchaseCoinPack(productId);
      setPurchasingId(null);

      if (result.status === "purchased") {
        triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
        onClose();
        return;
      }

      if (result.status === "cancelled") return;

      if (result.status === "delivery_pending") {
        setStatusKind("info");
        setStatusMessage(t("iap.deliveryPending"));
        return;
      }

      if (result.status === "pending") {
        setStatusKind("info");
        setStatusMessage(t("iap.purchasePending"));
        return;
      }

      setStatusKind("error");
      setStatusMessage(result.message || t("iap.purchaseFailed"));
    },
    [onClose, purchaseCoinPack, purchasingId, t],
  );

  const handleOpenRestoreMenu = useCallback(() => {
    triggerHaptic();
    setView("restore");
  }, []);

  const linkGuest = async () => {
    if (!visible || view !== "coins" || !requiresAccountLink || !isPlatformAuthAvailable ||
        !isAuthReady || !userId || isAccountChanging || linking) return;
    setLinking(true);
    setStatusMessage(null);
    try {
      await syncToCloud();
      // Link the current owner. Never restore another wallet or start a purchase here.
      const result = await protectProgress();
      if (!result.ok && !result.cancelled) {
        setStatusKind("error");
        setStatusMessage(t(result.error === "identity_already_exists"
          ? "settings.account.alreadyLinked" : "settings.account.failed"));
      }
    } catch {
      setStatusKind("error");
      setStatusMessage(t("settings.account.failed"));
    } finally {
      setLinking(false);
    }
  };

  const isLoadingOfferings = visible && isSupported && !isReady;

  return (
    <AppBottomSheet visible={visible} onClose={onClose} expanded={view !== "parent"}>
      {view === "parent" ? (
        <ParentGateSheet embedded visible={visible} onPass={() => setView("coins")} onClose={onClose} />
      ) : view === "restore" ? (
        <>
          <RestoreMenuContent
            onBack={() => setView("coins")}
            onClose={onClose}
          />
          <Pressable
            style={styles.closeBtn}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
          >
            <Text style={styles.closeBtnText}>{t("common.close")}</Text>
          </Pressable>
        </>
      ) : (
        <View style={styles.card}>
          <AppIcon name="coin" size={moderateScale(32) * 1.2} />
          <Text style={styles.title}>{t("iap.getCoins")}</Text>
          <Text style={styles.subtitle}>{t("iap.getCoinsHint")}</Text>

          {!isSupported ? (
            <Text style={styles.hint}>{t("iap.notAvailable")}</Text>
          ) : linking || isAccountChanging ? (
            <ActivityIndicator color={GameColors.primary} style={styles.loader} />
          ) : requiresAccountLink && platformRestoreProvider === "apple" ? (
            !isPlatformAuthAvailable ? <Text style={styles.hint}>{t("settings.account.unavailable")}</Text>
              : !isAuthReady || !userId ? <Text style={styles.hint}>{t("onboarding.needsConnection")}</Text>
              : <>
                  <Text style={styles.hint}>{t("iap.linkApple")}</Text>
                  <AppleContinueButton onPress={linkGuest} />
                </>
          ) : requiresAccountLink ? (
            <>
              <Text style={styles.hint}>{t('iap.protectAccountFirst')}</Text>
              <Pressable style={styles.restoreBtn} accessibilityRole="button"
                onPress={() => { onClose(); router.push('/settings'); }}>
                <Text style={styles.restoreBtnText}>{t('settings.account.protect')}</Text>
              </Pressable>
            </>
          ) : isLoadingOfferings ? (
            <ActivityIndicator
              color={GameColors.primary}
              style={styles.loader}
            />
          ) : (
            <View style={styles.packList}>
              {displayItems.map((item) => {
                const isPurchasing = purchasingId === item.productId;
                const canBuy =
                  isReady && (item.package != null || item.storeProduct != null) &&
                  !purchasingId;

                return (
                  <Pressable
                    key={item.productId}
                    style={({ pressed }) => [
                      styles.packRow,
                      pressed && canBuy && styles.packRowPressed,
                      !canBuy && styles.packRowDisabled,
                    ]}
                    onPress={() => void handlePurchase(item.productId)}
                    disabled={!canBuy}
                    accessibilityRole="button"
                    accessibilityLabel={t("iap.a11yBuyPack", {
                      count: item.coins,
                      price: item.priceString ?? t("iap.priceLoading"),
                    })}
                  >
                    <View style={styles.packInfo}>
                      <Text style={styles.packCoins}>
                        {t("iap.packCoins", { count: item.coins })}
                      </Text>
                      <Text style={styles.packPrice}>
                        {item.priceString ?? t("iap.priceLoading")}
                      </Text>
                    </View>
                    {isPurchasing ? (
                      <ActivityIndicator color={GameColors.primary} />
                    ) : (
                      <Text style={styles.packBuyLabel}>{t("iap.buy")}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}

          {displayItems.length > 0 &&
          displayItems.every(
            (item) => item.package == null && item.storeProduct == null,
          ) &&
          isReady &&
          isSupported ? (
            <Text style={styles.hint}>{t("iap.offeringsMissing")}</Text>
          ) : null}

          {statusMessage ? (
            <Text
              style={[
                styles.status,
                statusKind === "error" && styles.statusError,
              ]}
            >
              {statusMessage}
            </Text>
          ) : null}

          <Pressable
            style={styles.restoreBtn}
            disabled={linking || isAccountChanging}
            onPress={handleOpenRestoreMenu}
            accessibilityRole="button"
            accessibilityLabel={t("cloudRestore.openMenu")}
          >
            <Text style={styles.restoreBtnText}>{t("cloudRestore.openMenu")}</Text>
          </Pressable>

          <Pressable
            style={styles.closeBtn}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
          >
            <Text style={styles.closeBtnText}>{t("common.close")}</Text>
          </Pressable>
        </View>
      )}
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    paddingTop: moderateScale(12),
    paddingHorizontal: moderateScale(20),
    gap: moderateScale(8),
  },
  title: {
    fontSize: moderateScale(22),
    fontWeight: "800",
    color: GameColors.text,
  },
  subtitle: {
    fontSize: moderateScale(14),
    fontWeight: "500",
    color: GameColors.textMuted,
    textAlign: "center",
    lineHeight: moderateScale(20),
    marginBottom: moderateScale(4),
  },
  loader: {
    marginVertical: moderateScale(24),
  },
  packList: {
    width: "100%",
    gap: moderateScale(10),
    marginTop: moderateScale(4),
  },
  packRow: {
    width: "100%",
    minHeight: moderateScale(56),
    borderRadius: moderateScale(16),
    borderWidth: 2,
    borderColor: GameColors.coin,
    backgroundColor: GameColors.card,
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(12),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: moderateScale(12),
  },
  packRowPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  packRowDisabled: {
    opacity: 0.55,
  },
  packInfo: {
    flex: 1,
    gap: moderateScale(2),
  },
  packCoins: {
    fontSize: moderateScale(17),
    fontWeight: "800",
    color: GameColors.text,
  },
  packPrice: {
    fontSize: moderateScale(14),
    fontWeight: "600",
    color: GameColors.textMuted,
  },
  packBuyLabel: {
    fontSize: moderateScale(15),
    fontWeight: "800",
    color: GameColors.primary,
  },
  hint: {
    fontSize: moderateScale(14),
    fontWeight: "500",
    color: GameColors.textMuted,
    textAlign: "center",
    lineHeight: moderateScale(20),
    marginTop: moderateScale(4),
  },
  status: {
    fontSize: moderateScale(14),
    fontWeight: "600",
    color: GameColors.textMuted,
    textAlign: "center",
    marginTop: moderateScale(4),
  },
  statusError: {
    color: GameColors.primaryDark,
  },
  restoreBtn: {
    marginTop: moderateScale(4),
    minHeight: moderateScale(40),
    justifyContent: "center",
    paddingHorizontal: moderateScale(12),
  },
  restoreBtnText: {
    fontSize: moderateScale(14),
    fontWeight: "700",
    color: GameColors.textMuted,
    textDecorationLine: "underline",
  },
  closeBtn: {
    minHeight: moderateScale(44),
    justifyContent: "center",
    paddingHorizontal: moderateScale(16),
  },
  closeBtnText: {
    fontSize: moderateScale(15),
    fontWeight: "700",
    color: GameColors.text,
  },
});
