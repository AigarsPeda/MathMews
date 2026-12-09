import { StorePacks } from "@/components/store/StorePacks";
import { houseFurnitureInventory } from '@/utils/room-edit';
import { startDecorationTiming, markDecorationTiming } from '@/utils/decoration-timing';
import { useStoreCatalog } from "@/hooks/use-store-catalog";
import { getActiveStoreSales, type StoreSale } from "@/utils/store-catalog";
import { STORE_SALE_CATEGORIES } from "@/utils/store-promotion";
import { StoreSaleBanner } from "@/components/store/StoreSaleBanner";
import { refreshStoreCatalog } from "@/services/store-catalog";
import { AppIcon } from "@/components/ui/AppIcon";
import { IconText as Text } from "@/components/ui/IconText";
import { BackButtonLabel } from "@/components/ui/BackButtonLabel";
import type { AppIconName } from "@/constants/app-icons";
import { StorePreviewSheet, type StorePreviewItem } from "@/components/store/StorePreviewSheet";
import { AppBottomSheet } from "@/components/ui/AppBottomSheet";
import { getStoreGoalDetails } from "@/utils/store-goal";
import { GameHeaderStats } from "@/components/economy/GameHeaderStats";
import { CatSkinStoreCard } from "@/components/store/CatSkinStoreCard";
import { DecorationStoreCard } from "@/components/store/DecorationStoreCard";
import { ToyStoreCard } from "@/components/store/ToyStoreCard";
import { BedStoreCard } from "@/components/store/BedStoreCard";
import { RoomStoreCard } from "@/components/store/RoomStoreCard";
import { StoreTabBar, type StoreTab } from "@/components/store/StoreTabBar";
import { NotificationBanner } from "@/components/ui/NotificationBanner";
import { SlideInNotificationSlot } from "@/components/ui/SlideInNotificationSlot";
import type { RoomDecorationTarget } from "@/utils/room-decoration-entry";
import type { CatDecorationId } from "@/constants/cat-decorations";
import { CAT_ROOM_IDS, type CatRoomId } from "@/constants/cat-rooms";
import { CAT_BED_IDS, type CatBedId } from "@/constants/cat-beds";
import { CAT_TOY_IDS, type CatToyId } from "@/constants/cat-toys";
import { CAT_SKIN_IDS, type CatSkinId } from "@/constants/cat-skins";
import { GameColors } from "@/constants/game";
import { useAnimationActivity } from "@/hooks/use-animation-activity";
import { useGame } from "@/contexts/GameProvider";
import type {
  BedPurchaseResult,
  RoomPurchaseResult,
  ToyPurchaseResult,
  DecorationPurchaseResult,
  SkinPurchaseResult,
} from "@/types/store";
import {
  getDecorationStorePrice,
  isDecorationUnlocked,
} from "@/utils/decoration-store";
import {
  DECORATION_STORE_CATEGORY_GROUPS,
  DECORATION_IDS_BY_STORE_TAB,
  DECORATION_STORE_SUBTITLE_KEY,
  isDecorationStoreTab,
} from "@/utils/decoration-store-sections";
import {
  countPlacedDecorations,
  countPlacedToys,
} from "@/utils/room-placement";
import {
  getToyStorePrice,
  isToyUnlocked,
} from "@/utils/toy-store";
import {
  getBedStorePrice,
  isBedUnlocked,
} from "@/utils/bed-store";
import {
  getRoomStorePrice,
  isRoomUnlocked,
} from "@/utils/room-store";
import {
  getSkinStorePrice,
  isSkinUnlocked,
} from "@/utils/skin-store";
import { moderateScale } from "@/utils/scale";
import * as Haptics from "expo-haptics";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

function triggerHaptic() {
  if (Platform.OS !== "web") {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
}

const FEEDBACK_VISIBLE_MS = 2800;
const storeItemKey = (id: string) => id;

type StoreFeedback = {
  icon: AppIconName;
  message: string;
};

export default function StoreScreen() {
  const game = useGame();
  const { active } = useAnimationActivity();
  return <StoreContent game={game} active={active} />;
}

const StoreContent = memo(function StoreContent({ game }: { game: ReturnType<typeof useGame>; active: boolean }) {
  const catalogRevision = useStoreCatalog();
  const router = useRouter();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const {
    isReady,
    hasCompletedOnboarding,
    pet,
    wallet,
    pendingPurchaseCount,
    progress,
    setProgress,
    purchaseRoom,
    equipRoom,
    purchaseBed,
    equipBed,
    removeBedFromRoom,
    purchaseToy,
    placeToyInRoom,
    removeToyFromRoom,
    purchaseDecoration,
    placeDecorationInRoom,
    removeDecorationFromRoom,
    purchaseSkin,
    equipSkin,
    recordInteraction,
    requestRoomDecoration,
  } = game;

  const unlockedRooms = progress.roomsUnlocked as CatRoomId[];
  const unlockedBeds = progress.bedsUnlocked as CatBedId[];
  const unlockedToys = progress.toysUnlocked as CatToyId[];
  const unlockedDecorations = progress.decorationsUnlocked as CatDecorationId[];
  const unlockedSkins = progress.skinsUnlocked as CatSkinId[];
  const equippedRoomId = pet.roomId as CatRoomId | undefined;
  const equippedBedId = pet.bedId as CatBedId | undefined;
  const equippedSkinId = pet.catSkinId as CatSkinId | undefined;
  const placedToys = useMemo(() => pet.placedToys ?? [], [pet.placedToys]);
  const { homeRoomId, homeRooms, placedToys: toys, placedDecorations: decorations, bedId } = pet;
  const { bedsUnlocked, toysUnlocked, decorationsUnlocked, toyQuantities, decorationQuantities } = progress;
  const inventory = useMemo(() => houseFurnitureInventory(
    { homeRoomId, homeRooms, placedToys: toys, placedDecorations: decorations, bedId },
    { bedsUnlocked, toysUnlocked, decorationsUnlocked, toyQuantities, decorationQuantities },
  ), [homeRoomId, homeRooms, toys, decorations, bedId, bedsUnlocked, toysUnlocked, decorationsUnlocked, toyQuantities, decorationQuantities]);
  const availabilityLabel = useCallback((kind: string, id: string) => {
    const entry = inventory.get(`${kind}:${id}`);
    if (!entry) return undefined;
    if (entry.count > 0) return t('store.storageCount', { count: entry.count });
    const locations = Array.from(entry.rooms, ([room, count]) => {
      const name = t(`home.rooms.${room}`);
      return count > 1 ? `${name} ×${count}` : name;
    });
    return locations.length ? t('store.roomLocation', { rooms: locations.join(', ') }) : undefined;
  }, [inventory, t]);
  const placedDecorations = useMemo(() => pet.placedDecorations ?? [], [pet.placedDecorations]);
  const [activeTab, setActiveTab] = useState<StoreTab>(() => ({ livingRoom: "living", bedroom: "bedroom", bathroom: "bathroom", kitchen: "kitchen" } as const)[pet.homeRoomId ?? "livingRoom"]);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [categoriesMounted, setCategoriesMounted] = useState(false);
  const [preview, setPreview] = useState<StorePreviewItem | null>(null);
  const sales = getActiveStoreSales();
  const goal = getStoreGoalDetails(progress.storeGoal, wallet.coins, t);
  const [feedback, setFeedback] = useState<StoreFeedback | null>(null);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const leavingForDecoration = useRef(false);
  const purchasingFurniture = useRef(false);
  const [buyingFurniture, setBuyingFurniture] = useState(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useFocusEffect(useCallback(() => {
    void refreshStoreCatalog();
    leavingForDecoration.current = false;
    // Prefetch may have happened before the player changed rooms.
    setActiveTab(({ livingRoom: "living", bedroom: "bedroom", bathroom: "bathroom", kitchen: "kitchen" } as const)[pet.homeRoomId ?? "livingRoom"]);
  }, [pet.homeRoomId]));

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const handleFeedbackDismissed = useCallback(() => {
    setFeedback(null);
  }, []);

  const showFeedback = useCallback(
    (icon: AppIconName, message: string) => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
      setFeedback({ icon, message });
      setFeedbackVisible(true);
      feedbackTimerRef.current = setTimeout(() => {
        setFeedbackVisible(false);
        feedbackTimerRef.current = null;
      }, FEEDBACK_VISIBLE_MS);
    },
    [],
  );

  const handleTabChange = useCallback(
    (tab: StoreTab) => {
      recordInteraction();
      triggerHaptic();
      setActiveTab(tab);
    },
    [recordInteraction],
  );

  const handleOpenSale = useCallback((sale: StoreSale) => {
    let tab: StoreTab = STORE_SALE_CATEGORIES[sale.kind].tab;
    if (sale.kind === 'decoration') {
      const includesSale = (ids: readonly string[]) => ids.some(id => sale.itemIds.includes(id));
      tab = isDecorationStoreTab(activeTab) && includesSale(DECORATION_IDS_BY_STORE_TAB[activeTab]) ? activeTab
        : (Object.entries(DECORATION_IDS_BY_STORE_TAB).find(([, ids]) => includesSale(ids))?.[0] as StoreTab | undefined) ?? 'living';
    }
    setOwnedOnly(false);
    setShowCategories(false);
    setPreview(null);
    handleTabChange(tab);
  }, [activeTab, handleTabChange]);

  const openDecoration = useCallback((target?: RoomDecorationTarget) => {
    if (leavingForDecoration.current) return;
    leavingForDecoration.current = true;
    setPreview(null);
    markDecorationTiming('navigationRequested');
    requestRoomDecoration(target);
    router.dismissTo("/");
  }, [requestRoomDecoration, router]);

  const handleBack = useCallback(() => {
    recordInteraction();
    triggerHaptic();
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/");
  }, [recordInteraction, router]);

  const showPurchaseMessage = useCallback(
    (result: RoomPurchaseResult, roomId: CatRoomId): StoreFeedback => {
      const name = t(`store.roomStyles.${roomId}.name`);
      switch (result) {
        case "queued": return { icon:"coin",message:t("store.purchaseQueued") };
        case "unavailable": return { icon:"warning",message:t("store.walletOffline") };
        case "price_changed": return { icon:"coin",message:t("store.priceChanged") };
        case "purchased":
          return {
            icon: "home",
            message: t("store.purchased", { name }),
          };
        case "already_owned":
          return {
            icon: "check",
            message: t("store.alreadyOwned"),
          };
        case "insufficient_funds": {
          const price = getRoomStorePrice(roomId);
          const cost = price.kind === "coins" ? price.amount : 0;
          return {
            icon: "coin",
            message: t("store.needCoins", { cost }),
          };
        }
        default:
          return {
            icon: "warning",
            message: t("store.unavailable"),
          };
      }
    },
    [t],
  );

  const handleBuy = useCallback(
    async (roomId: CatRoomId, expectedPrice?: number) => {
      recordInteraction();
      triggerHaptic();
      const result = await purchaseRoom(roomId, expectedPrice);
      if (result === "purchased" || result === "queued") {
        triggerHaptic();
      }
      if (result !== "already_owned") {
        const { icon, message } = showPurchaseMessage(result, roomId);
        showFeedback(icon, message);
      }
    },
    [purchaseRoom, recordInteraction, showFeedback, showPurchaseMessage],
  );

  const handleEquip = useCallback(
    (roomId: CatRoomId) => {
      recordInteraction();
      triggerHaptic();
      const equipped = equipRoom(roomId);
      if (equipped) {
        const name = t(`store.roomStyles.${roomId}.name`);
        showFeedback("sparkle", t("store.equippedRoom", { name }));
      }
    },
    [equipRoom, recordInteraction, showFeedback, t],
  );

  const showBedPurchaseMessage = useCallback(
    (result: BedPurchaseResult, bedId: CatBedId): StoreFeedback => {
      const bedName = t(`store.bedName.${bedId}`);
      switch (result) {
        case "queued": return { icon:"coin",message:t("store.purchaseQueued") };
        case "unavailable": return { icon:"warning",message:t("store.walletOffline") };
        case "price_changed": return { icon:"coin",message:t("store.priceChanged") };
        case "purchased":
          return {
            icon: "bed",
            message: t("store.purchasedBed", { name: bedName }),
          };
        case "already_owned":
          return {
            icon: "check",
            message: t("store.alreadyOwnedBed"),
          };
        case "insufficient_funds": {
          const price = getBedStorePrice(bedId);
          const cost = price.kind === "coins" ? price.amount : 0;
          return {
            icon: "coin",
            message: t("store.needCoinsBed", { cost }),
          };
        }
        default:
          return {
            icon: "warning",
            message: t("store.unavailableBed"),
          };
      }
    },
    [t],
  );

  const handleBuyBed = useCallback(
    async (bedId: CatBedId, expectedPrice?: number) => {
      if (leavingForDecoration.current || purchasingFurniture.current) return;
      purchasingFurniture.current = true;
      setBuyingFurniture(true);
      recordInteraction();
      triggerHaptic();
      startDecorationTiming(bedId);
      const result = await purchaseBed(bedId, expectedPrice).finally(() => { purchasingFurniture.current = false; setBuyingFurniture(false); });
      if (result === "purchased" || result === "queued") {
        openDecoration({ kind: "bed", id: bedId });
        return;
      }
      if (result !== "already_owned") {
        const { icon, message } = showBedPurchaseMessage(result, bedId);
        showFeedback(icon, message);
      }
    },
    [openDecoration, purchaseBed, recordInteraction, showBedPurchaseMessage, showFeedback],
  );

  const handleEquipBed = useCallback(
    (bedId: CatBedId) => {
      if (leavingForDecoration.current) return;
      recordInteraction();
      triggerHaptic();
      const equipped = equipBed(bedId);
      if (equipped) {
        openDecoration({ kind: "bed", id: bedId });
      }
    },
    [equipBed, openDecoration, recordInteraction],
  );

  const handleRemoveBed = useCallback(
    (bedId: CatBedId) => {
      recordInteraction();
      triggerHaptic();
      const removed = removeBedFromRoom();
      if (removed) {
        showFeedback(
          "box",
          t("store.removedFromRoom", {
            name: t(`store.bedName.${bedId}`),
          }),
        );
      }
    },
    [recordInteraction, removeBedFromRoom, showFeedback, t],
  );

  const showToyPurchaseMessage = useCallback(
    (result: ToyPurchaseResult, toyId: CatToyId): StoreFeedback => {
      const toyName = t(`store.toyName.${toyId}`).replace(/\n/g, " ");
      switch (result) {
        case "queued": return { icon:"coin",message:t("store.purchaseQueued") };
        case "unavailable": return { icon:"warning",message:t("store.walletOffline") };
        case "price_changed": return { icon:"coin",message:t("store.priceChanged") };
        case "purchased":
          return {
            icon: "play",
            message: t("store.purchasedToy", { name: toyName }),
          };
        case "already_owned":
          return {
            icon: "check",
            message: t("store.alreadyOwnedToy"),
          };
        case "insufficient_funds": {
          const price = getToyStorePrice(toyId);
          const cost = price.kind === "coins" ? price.amount : 0;
          return {
            icon: "coin",
            message: t("store.needCoinsToy", { cost }),
          };
        }
        default:
          return {
            icon: "warning",
            message: t("store.unavailableToy"),
          };
      }
    },
    [t],
  );

  const handleBuyToy = useCallback(
    async (toyId: CatToyId, expectedPrice?: number) => {
      if (leavingForDecoration.current || purchasingFurniture.current) return;
      purchasingFurniture.current = true;
      setBuyingFurniture(true);
      recordInteraction();
      triggerHaptic();
      startDecorationTiming(toyId);
      const result = await purchaseToy(toyId, expectedPrice).finally(() => { purchasingFurniture.current = false; setBuyingFurniture(false); });
      if (result === "purchased" || result === "queued") {
        openDecoration({ kind: "toy", id: toyId });
        return;
      }
      const { icon, message } = showToyPurchaseMessage(result, toyId);
      showFeedback(icon, message);
    },
    [openDecoration, purchaseToy, recordInteraction, showFeedback, showToyPurchaseMessage],
  );

  const handlePlaceToy = useCallback(
    (toyId: CatToyId) => {
      if (leavingForDecoration.current) return;
      recordInteraction();
      triggerHaptic();
      const placed = placeToyInRoom(toyId);
      if (placed) {
        openDecoration({ kind: "toy", id: toyId });
      }
    },
    [placeToyInRoom, openDecoration, recordInteraction],
  );

  const handleRemoveToy = useCallback(
    (toyId: CatToyId) => {
      recordInteraction();
      triggerHaptic();
      const removed = removeToyFromRoom(toyId);
      if (removed) {
        showFeedback(
          "box",
          t("store.removedFromRoom", {
            name: t(`store.toyName.${toyId}`).replace(/\n/g, " "),
          }),
        );
      }
    },
    [recordInteraction, removeToyFromRoom, showFeedback, t],
  );

  const showDecorationPurchaseMessage = useCallback(
    (result: DecorationPurchaseResult, decorationId: CatDecorationId): StoreFeedback => {
      const decorationName = t(`store.decorationName.${decorationId}`).replace(
        /\n/g,
        " ",
      );
      switch (result) {
        case "queued": return { icon:"coin",message:t("store.purchaseQueued") };
        case "unavailable": return { icon:"warning",message:t("store.walletOffline") };
        case "price_changed": return { icon:"coin",message:t("store.priceChanged") };
        case "purchased":
          return {
            icon: "plant",
            message: t("store.purchasedDecoration", { name: decorationName }),
          };
        case "already_owned":
          return {
            icon: "check",
            message: t("store.alreadyOwnedDecoration"),
          };
        case "insufficient_funds": {
          const price = getDecorationStorePrice(decorationId);
          const cost = price.kind === "coins" ? price.amount : 0;
          return {
            icon: "coin",
            message: t("store.needCoinsDecoration", { cost }),
          };
        }
        default:
          return {
            icon: "warning",
            message: t("store.unavailableDecoration"),
          };
      }
    },
    [t],
  );

  const handleBuyDecoration = useCallback(
    async (decorationId: CatDecorationId, expectedPrice?: number) => {
      if (leavingForDecoration.current || purchasingFurniture.current) return;
      purchasingFurniture.current = true;
      setBuyingFurniture(true);
      recordInteraction();
      triggerHaptic();
      startDecorationTiming(decorationId);
      const result = await purchaseDecoration(decorationId, expectedPrice).finally(() => { purchasingFurniture.current = false; setBuyingFurniture(false); });
      if (result === "purchased" || result === "queued") {
        openDecoration({ kind: "decoration", id: decorationId });
        return;
      }
      const { icon, message } = showDecorationPurchaseMessage(
        result,
        decorationId,
      );
      showFeedback(icon, message);
    },
    [
      openDecoration,
      purchaseDecoration,
      recordInteraction,
      showDecorationPurchaseMessage,
      showFeedback,
    ],
  );

  const handlePlaceDecoration = useCallback(
    (decorationId: CatDecorationId) => {
      if (leavingForDecoration.current) return;
      recordInteraction();
      triggerHaptic();
      const placed = placeDecorationInRoom(decorationId);
      if (placed) {
        openDecoration({ kind: "decoration", id: decorationId });
      }
    },
    [placeDecorationInRoom, openDecoration, recordInteraction],
  );

  const handleRemoveDecoration = useCallback(
    (decorationId: CatDecorationId) => {
      recordInteraction();
      triggerHaptic();
      const removed = removeDecorationFromRoom(decorationId);
      if (removed) {
        showFeedback(
          "box",
          t("store.removedFromRoom", {
            name: t(`store.decorationName.${decorationId}`).replace(/\n/g, " "),
          }),
        );
      }
    },
    [recordInteraction, removeDecorationFromRoom, showFeedback, t],
  );

  const showSkinPurchaseMessage = useCallback(
    (result: SkinPurchaseResult, skinId: CatSkinId): StoreFeedback => {
      const skinName = t(`store.skinName.${skinId}`);
      switch (result) {
        case "queued": return { icon:"coin",message:t("store.purchaseQueued") };
        case "unavailable": return { icon:"warning",message:t("store.walletOffline") };
        case "price_changed": return { icon:"coin",message:t("store.priceChanged") };
        case "purchased":
          return {
            icon: "cat",
            message: t("store.purchasedSkin", { name: skinName }),
          };
        case "already_owned":
          return {
            icon: "check",
            message: t("store.alreadyOwnedSkin"),
          };
        case "insufficient_funds": {
          const price = getSkinStorePrice(skinId);
          const cost = price.kind === "coins" ? price.amount : 0;
          return {
            icon: "coin",
            message: t("store.needCoinsSkin", { cost }),
          };
        }
        default:
          return {
            icon: "warning",
            message: t("store.unavailableSkin"),
          };
      }
    },
    [t],
  );

  const handleBuySkin = useCallback(
    async (skinId: CatSkinId, expectedPrice?: number) => {
      recordInteraction();
      triggerHaptic();
      const result = await purchaseSkin(skinId, expectedPrice);
      if (result === "purchased" || result === "queued") {
        triggerHaptic();
      }
      if (result !== "already_owned") {
        const { icon, message } = showSkinPurchaseMessage(result, skinId);
        showFeedback(icon, message);
      }
    },
    [purchaseSkin, recordInteraction, showSkinPurchaseMessage, showFeedback],
  );

  const handleEquipSkin = useCallback(
    (skinId: CatSkinId) => {
      recordInteraction();
      triggerHaptic();
      const equipped = equipSkin(skinId);
      if (equipped) {
        showFeedback(
          "sparkle",
          t("store.equippedSkin", { name: t(`store.skinName.${skinId}`) }),
        );
      }
    },
    [equipSkin, recordInteraction, showFeedback, t],
  );

  const storeSubtitle = isDecorationStoreTab(activeTab)
    ? t(DECORATION_STORE_SUBTITLE_KEY[activeTab])
    : activeTab === "rooms"
      ? t("store.subtitleRooms")
      : activeTab === "colors"
        ? t("store.subtitleColors")
        : activeTab === "beds"
          ? t("store.subtitleBeds")
          : activeTab === "toys"
            ? t("store.subtitleToys")
            : "";

  const storeItems = useMemo(() => {
    if (activeTab === "rooms") return CAT_ROOM_IDS.filter(id => !ownedOnly || unlockedRooms.includes(id));
    if (activeTab === "colors") return CAT_SKIN_IDS.filter(id => !ownedOnly || unlockedSkins.includes(id));
    if (activeTab === "beds") return CAT_BED_IDS.filter(id => !ownedOnly || unlockedBeds.includes(id));
    if (activeTab === "toys") return CAT_TOY_IDS.filter(id => !ownedOnly || unlockedToys.includes(id));
    return isDecorationStoreTab(activeTab)
      ? DECORATION_IDS_BY_STORE_TAB[activeTab].filter(id => !ownedOnly || unlockedDecorations.includes(id)) : [];
  }, [activeTab, ownedOnly, unlockedRooms, unlockedSkins, unlockedBeds, unlockedToys, unlockedDecorations]);

  const renderStoreCard = useCallback(({ item: id }: { item: string }) => {
    if (activeTab === "rooms") {
      const roomId = id as CatRoomId;
      const price = getRoomStorePrice(roomId);
      const owned = isRoomUnlocked(roomId, unlockedRooms);
      const canAfford =
        price.kind !== "coins" || wallet.coins >= price.amount;

      return (
        <RoomStoreCard
          key={roomId}
          roomId={roomId}
          isOwned={owned}
          isEquipped={equippedRoomId === roomId}
          canAfford={canAfford}
          onPreview={() => setPreview({ kind: "room", id: roomId, name: t(`store.roomStyles.${roomId}.name`), owned, onBuy: expectedPrice => handleBuy(roomId, expectedPrice) })}
          onBuy={() => handleBuy(roomId, price.kind === "coins" ? price.amount : 0)}
          onEquip={() => handleEquip(roomId)}
        />
      );
    }
    if (activeTab === "colors") {
      const skinId = id as CatSkinId;
      const price = getSkinStorePrice(skinId);
      const owned = isSkinUnlocked(skinId, unlockedSkins);
      const canAfford =
        price.kind !== "coins" || wallet.coins >= price.amount;

      return (
        <CatSkinStoreCard
          key={skinId}
          skinId={skinId}
          isOwned={owned}
          isEquipped={equippedSkinId === skinId}
          canAfford={canAfford}
          onPreview={() => setPreview({ kind: "skin", id: skinId, name: t(`store.skinName.${skinId}`), owned, onBuy: expectedPrice => handleBuySkin(skinId, expectedPrice) })}
          onBuy={() => handleBuySkin(skinId, price.kind === "coins" ? price.amount : 0)}
          onEquip={() => handleEquipSkin(skinId)}
        />
      );
    }
    if (activeTab === "beds") {
      const bedId = id as CatBedId;
      const price = getBedStorePrice(bedId);
      const owned = isBedUnlocked(bedId, unlockedBeds);
      const canAfford =
        price.kind !== "coins" || wallet.coins >= price.amount;

      return (
        <BedStoreCard
          key={bedId}
          bedId={bedId}
          isOwned={owned}
          isEquipped={equippedBedId === bedId}
          canAfford={canAfford}
          onPreview={() => setPreview({ kind: "bed", id: bedId, name: t(`store.bedName.${bedId}`), owned, onBuy: expectedPrice => handleBuyBed(bedId, expectedPrice) })}
          onBuy={() => handleBuyBed(bedId, price.kind === "coins" ? price.amount : 0)}
          onEquip={() => handleEquipBed(bedId)}
          onRemove={() => handleRemoveBed(bedId)}
        />
      );
    }
    if (activeTab === "toys") {
      const toyId = id as CatToyId;
      const price = getToyStorePrice(toyId);
      const owned = isToyUnlocked(toyId, unlockedToys);
      const canAfford =
        price.kind !== "coins" || wallet.coins >= price.amount;

      return (
        <ToyStoreCard
          key={toyId}
          toyId={toyId}
          isOwned={owned}
          placedCount={countPlacedToys(toyId, placedToys)}
          storedCount={inventory.get(`toy:${toyId}`)?.count ?? 0}
          availabilityLabel={availabilityLabel("toy", toyId)}
          canAfford={canAfford}
          onPreview={() => setPreview({ kind: "toy", id: toyId, name: t(`store.toyName.${toyId}`), owned, onBuy: expectedPrice => handleBuyToy(toyId, expectedPrice) })}
          onBuy={() => handleBuyToy(toyId, price.kind === "coins" ? price.amount : 0)}
          onPlace={() => handlePlaceToy(toyId)}
          onRemove={() => handleRemoveToy(toyId)}
        />
      );
    }
    const decorationId = id as CatDecorationId;
    const price = getDecorationStorePrice(decorationId);
    const owned = isDecorationUnlocked(decorationId, unlockedDecorations);
    const canAfford =
      price.kind !== "coins" || wallet.coins >= price.amount;

    return (
      <DecorationStoreCard
        key={decorationId}
        decorationId={decorationId}
        isOwned={owned}
        placedCount={countPlacedDecorations(
          decorationId,
          placedDecorations,
        )}
        storedCount={inventory.get(`decoration:${decorationId}`)?.count ?? 0}
        availabilityLabel={availabilityLabel("decoration", decorationId)}
        canAfford={canAfford}
        onPreview={() => setPreview({ kind: "decoration", id: decorationId, name: t(`store.decorationName.${decorationId}`), owned, onBuy: expectedPrice => handleBuyDecoration(decorationId, expectedPrice) })}
        onBuy={() => handleBuyDecoration(decorationId, price.kind === "coins" ? price.amount : 0)}
        onPlace={() => handlePlaceDecoration(decorationId)}
        onRemove={() => handleRemoveDecoration(decorationId)}
      />
    );
  }, [activeTab, wallet.coins, unlockedRooms, unlockedSkins, unlockedBeds, unlockedToys,
    unlockedDecorations, equippedRoomId, equippedSkinId, equippedBedId, placedToys, placedDecorations,
    inventory, availabilityLabel, t, handleBuy, handleEquip, handleBuySkin, handleEquipSkin,
    handleBuyBed, handleEquipBed, handleRemoveBed, handleBuyToy, handlePlaceToy, handleRemoveToy,
    handleBuyDecoration, handlePlaceDecoration, handleRemoveDecoration]);

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={GameColors.primary} />
      </View>
    );
  }

  if (!hasCompletedOnboarding) {
    return <Redirect href="/onboarding/name-pet" />;
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable
            onPress={handleBack}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
          >
            <BackButtonLabel style={styles.backText} />
          </Pressable>
          <GameHeaderStats
            coins={wallet.coins}
            streak={progress.streak}
            lives={progress.lives}
          />
        </View>

        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, styles.titleLabel]}>{t("store.title")}</Text>
            <Pressable style={({ pressed }) => [styles.decorateAction, pressed && { opacity: .8 }]}
              accessibilityRole="button" onPress={() => { recordInteraction(); triggerHaptic(); openDecoration(); }}>
              <AppIcon name="sofa" size={moderateScale(20)} />
              <Text style={styles.decorateText}>{t("store.decorateRoom")}</Text>
            </Pressable>
          </View>
          <Text style={styles.subtitle}>{activeTab === "packs" ? t("store.packHint") : activeTab === "rooms" || activeTab === "colors" ? storeSubtitle : t("store.buyPlaceHint")}</Text>
        </View>

        {buyingFurniture && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.subtitle}>{t("store.preparingPurchase")}</Text>}
        {sales.length > 0 ? <StoreSaleBanner sales={sales} activeTab={activeTab} onOpenSale={handleOpenSale} /> : null}
        <StoreTabBar active={activeTab} onChange={handleTabChange} sales={sales} />
        <View style={styles.filters}>
          {isDecorationStoreTab(activeTab) ? <Pressable style={styles.filter} accessibilityRole="button" onPress={() => { setCategoriesMounted(true); setShowCategories(true); }}><Text style={styles.filterText}>{t(`store.tab${activeTab[0].toUpperCase()}${activeTab.slice(1)}`)}</Text><AppIcon name="chevron-down" size={moderateScale(14)} /></Pressable> : null}
          <Pressable style={styles.filter} accessibilityRole="checkbox" accessibilityState={{ checked: ownedOnly }} onPress={() => setOwnedOnly(value => !value)}><View style={styles.checkbox}>{ownedOnly && <AppIcon name="check" size={moderateScale(16)} />}</View><Text style={styles.filterText}>{t("store.ownedOnly")}</Text></Pressable>
        </View>
        {goal ? <Text style={styles.goal}>{t("store.goalProgress", { name: goal.name, remaining: goal.remaining })}</Text> : null}

        <View style={styles.content}>
          <SlideInNotificationSlot
            visible={feedbackVisible}
            onDismissComplete={handleFeedbackDismissed}
          >
            {feedback ? (
              <NotificationBanner
                icon={feedback.icon}
                message={feedback.message}
              />
            ) : null}
          </SlideInNotificationSlot>

          {pendingPurchaseCount > 0 ? <Text style={styles.subtitle}>{t("store.pendingPurchases", { count: pendingPurchaseCount })}</Text> : null}
          {activeTab === "packs" ? (
            <StorePacks ownedOnly={ownedOnly} coins={wallet.coins} owned={progress.packsOwned}
              pendingIds={game.pendingPackIds} purchasePack={game.purchasePack} showFeedback={showFeedback} />
          ) : <FlatList<string>
            key={activeTab}
            data={storeItems}
            keyExtractor={storeItemKey}
            extraData={catalogRevision}
            renderItem={renderStoreCard}
            numColumns={2}
            initialNumToRender={2}
            maxToRenderPerBatch={2}
            windowSize={3}
            style={styles.scroll}
            contentContainerStyle={styles.grid}
            columnWrapperStyle={styles.gridRow}
            showsVerticalScrollIndicator={false}
          />}
        </View>
      </View>
      {categoriesMounted ? <AppBottomSheet visible={showCategories} onClose={() => setShowCategories(false)} expanded>
        <ScrollView
          style={{ maxHeight: Math.max(0, height * 0.88 - insets.top - insets.bottom - moderateScale(48)) }}
          contentContainerStyle={styles.categories}
          nestedScrollEnabled={Platform.OS === "android"}
        >
          <Text style={styles.title}>{t("store.chooseCategory")}</Text>
          {DECORATION_STORE_CATEGORY_GROUPS.map(group => (
            <View key={group.titleKey} style={styles.categoryGroup}>
              <Text style={styles.categoryHeading} accessibilityRole="header">{t(group.titleKey)}</Text>
              <View style={styles.categoryRow}>
                {group.tabs.map(tab => (
                  <Pressable
                    key={tab}
                    style={[styles.category, activeTab === tab && styles.categorySelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activeTab === tab }}
                    onPress={() => { handleTabChange(tab); setShowCategories(false); }}
                  >
                    <Text style={styles.categoryLabel}>{t(`store.tab${tab[0].toUpperCase()}${tab.slice(1)}`)}</Text>
                    {activeTab === tab ? <AppIcon name="check" size={moderateScale(18)} /> : null}
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      </AppBottomSheet> : null}
      <StorePreviewSheet item={preview}
        owned={preview && ['toy', 'decoration', 'bed'].includes(preview.kind) ? inventory.has(`${preview.kind}:${preview.id}`) : preview?.owned}
        availabilityLabel={preview ? availabilityLabel(preview.kind, preview.id) : undefined}
        onPlace={preview && (inventory.get(`${preview.kind}:${preview.id}`)?.count ?? 0) > 0 ? () => {
          if (preview.kind === 'toy') handlePlaceToy(preview.id as CatToyId);
          if (preview.kind === 'decoration') handlePlaceDecoration(preview.id as CatDecorationId);
          if (preview.kind === 'bed') handleEquipBed(preview.id as CatBedId);
        } : undefined} pet={pet} coins={wallet.coins} onClose={() => setPreview(null)} onSaveGoal={() => {
        if (!preview) return;
        setProgress(current => ({ ...current, storeGoal: { kind: preview.kind, id: preview.id } }));
        setPreview(null);
      }} />
    </SafeAreaView>
  );
}, (previous, next) => {
  if (previous.active !== next.active || previous.game.isReady !== next.game.isReady ||
      previous.game.hasCompletedOnboarding !== next.game.hasCompletedOnboarding) return false;
  // Retain the Store UI while Home changes rooms; refresh it when Store resumes.
  return !next.active || previous.game === next.game;
});

const styles = StyleSheet.create({
  filters: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  checkbox: { width: moderateScale(18), height: moderateScale(18), borderWidth: 1.5, borderColor: GameColors.textMuted, borderRadius: 3, alignItems: "center", justifyContent: "center" },
  filter: { flexDirection: "row", alignItems: "center", gap: moderateScale(6), minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 12, backgroundColor: GameColors.card },
  filterText: { color: GameColors.text, fontSize: 14, fontWeight: "700" },
  goal: { color: GameColors.text, fontSize: 14 },
  categories: { padding: moderateScale(20), gap: moderateScale(20) },
  categoryGroup: { gap: moderateScale(8) },
  categoryHeading: { color: GameColors.textMuted, fontSize: moderateScale(15), fontWeight: "700" },
  categoryRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: moderateScale(8) },
  category: { width: "48%", minHeight: 48, flexDirection: "row", alignItems: "center", gap: moderateScale(6), padding: moderateScale(12), justifyContent: "center", borderRadius: 12, borderWidth: 2, borderColor: "transparent", backgroundColor: GameColors.background },
  categorySelected: { borderColor: GameColors.secondary, backgroundColor: "#E8FAF8" },
  categoryLabel: { flex: 1, color: GameColors.text, fontSize: moderateScale(14), fontWeight: "700" },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: GameColors.background,
  },
  safe: {
    flex: 1,
    backgroundColor: GameColors.background,
  },
  screen: {
    flex: 1,
    paddingHorizontal: moderateScale(16),
    paddingTop: moderateScale(4),
    paddingBottom: moderateScale(8),
    gap: moderateScale(12),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    minHeight: moderateScale(48),
    justifyContent: "center",
    paddingRight: moderateScale(12),
  },
  backText: {
    fontSize: moderateScale(16),
    fontWeight: "700",
    color: GameColors.text,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: moderateScale(12), flexWrap: "wrap" },
  titleLabel: { flexGrow: 1 },
  decorateAction: { flexDirection: "row", alignItems: "center", gap: moderateScale(6), minHeight: 48, paddingHorizontal: moderateScale(12), paddingVertical: moderateScale(8), borderRadius: moderateScale(12), backgroundColor: GameColors.card, borderWidth: 1.5, borderColor: GameColors.cardBorder },
  decorateText: { color: GameColors.text, fontSize: moderateScale(14), fontWeight: "700" },
  titleBlock: {
    gap: moderateScale(4),
  },
  content: {
    flex: 1,
    minHeight: 0,
    gap: moderateScale(10),
  },
  title: {
    fontSize: moderateScale(24),
    fontWeight: "800",
    color: GameColors.text,
  },
  subtitle: {
    fontSize: moderateScale(14),
    fontWeight: "500",
    color: GameColors.textMuted,
  },
  scroll: {
    flex: 1,
    minHeight: 0,
  },
  gridRow: { justifyContent: "space-between" },
  grid: {
    gap: moderateScale(12),
    paddingBottom: moderateScale(16),
  },
});
