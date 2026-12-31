import { canPlaceInRoom } from '@/utils/apartment-windows';
import { homeRoomName } from '@/utils/home-room-names';
import { bedStoreRows, furnitureStoreRows, modelCopies, modelStock } from '@/utils/furniture-models';
import type { FurnitureColor } from '@/utils/furniture-color';
import { triggerHaptic } from "@/utils/haptics";
import { StorePacks } from "@/components/store/StorePacks";
import { houseFurnitureInventory } from '@/utils/room-edit';
import { startDecorationTiming, markDecorationTiming } from '@/utils/decoration-timing';
import { useStoreCatalog } from "@/hooks/use-store-catalog";
import { getActiveStoreSales, getCatalogStorePrice, type StoreSale } from "@/utils/store-catalog";
import { STORE_SALE_CATEGORIES } from "@/utils/store-promotion";
import { StoreSaleBanner } from "@/components/store/StoreSaleBanner";
import { refreshStoreCatalog } from "@/services/store-catalog";
import { AppIcon } from "@/components/ui/AppIcon";
import { IconText as Text } from "@/components/ui/IconText";
import { BackButtonLabel } from "@/components/ui/BackButtonLabel";
import type { AppIconName } from "@/constants/app-icons";
import { StorePreviewSheet, type StorePreviewItem } from "@/components/store/StorePreviewSheet";
import { AppActionMenu } from "@/components/ui/AppActionMenu";
import { previewHomeRoom } from '@/utils/home-rooms';
import type { HomeRoomId } from '@/constants/home-rooms';
import { getStoreGoalDetails, starterSuggestion } from "@/utils/store-goal";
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
import { ownsRoomProduct, roomProduct, roomSection, roomSurfaces, type RoomProductId, type RoomSection } from "@/utils/room-finishes";
import { FINISH_FILTERS, roomStoreItems, type FinishFilter } from "@/utils/room-store";
import { type CatBedId } from "@/constants/cat-beds";
import { CAT_TOY_IDS, type CatToyId } from "@/constants/cat-toys";
import { CAT_SKIN_IDS, type CatSkinId } from "@/constants/cat-skins";
import { GameColors } from "@/constants/game";
import { useAnimationActivity } from "@/hooks/use-animation-activity";
import { useGame } from "@/contexts/GameProvider";
import type { BedPurchaseResult, RoomPurchaseResult } from "@/types/store";
import {
  DECORATION_STORE_CATEGORY_GROUPS,
  DECORATION_IDS_BY_STORE_TAB,
  isDecorationStoreTab,
} from "@/utils/decoration-store-sections";
import {
  countPlacedToys,
} from "@/utils/room-placement";
import { moderateScale } from "@/utils/scale";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ROOM_TAB = {
  livingRoom: "living", bedroom: "bedroom", bathroom: "bathroom", kitchen: "kitchen",
  kidsRoom: "packs", office: "office", diningRoom: "tables",
} as const;
const FEEDBACK_VISIBLE_MS = 2800;
const storeItemKey = (id: string) => id;

type Furniture =
  | { kind: "bed"; id: CatBedId; furnitureColor?: FurnitureColor }
  | { kind: "toy"; id: CatToyId }
  | { kind: "decoration"; id: CatDecorationId; furnitureColor?: FurnitureColor };
type Product = Furniture | { kind: "room"; id: RoomProductId } | { kind: "skin"; id: CatSkinId };
const messageSuffix = { room: "", skin: "Skin", toy: "Toy", decoration: "Decoration", bed: "Bed" } as const;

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

  const unlockedRooms = progress.roomsUnlocked;
  const unlockedBeds = progress.bedsUnlocked as CatBedId[];
  const unlockedToys = progress.toysUnlocked as CatToyId[];

  const unlockedSkins = progress.skinsUnlocked as CatSkinId[];
  const [section, setSection] = useState<RoomSection>("wall");
  const [finishFilter, setFinishFilter] = useState<FinishFilter>("all");
  const { wall, floor } = roomSurfaces(pet);
  const equippedRoomId = section === "room" && wall !== floor ? undefined
    : roomProduct(section, section === "floor" ? floor : wall);
  const equippedBedId = pet.bedId as CatBedId | undefined;
  const equippedSkinId = pet.catSkinId as CatSkinId | undefined;
  const placedToys = useMemo(() => pet.placedToys ?? [], [pet.placedToys]);
  const { homeRoomNames, homeRoomId, homeRooms, placedToys: toys, placedDecorations: decorations, bedId } = pet;
  const { bedsUnlocked, toysUnlocked, decorationsUnlocked, toyQuantities, decorationQuantities } = progress;
  const inventory = useMemo(() => houseFurnitureInventory(
    { homeRoomId, homeRooms, placedToys: toys, placedDecorations: decorations, bedId },
    { bedsUnlocked, toysUnlocked, decorationsUnlocked, toyQuantities, decorationQuantities },
  ), [homeRoomId, homeRooms, toys, decorations, bedId, bedsUnlocked, toysUnlocked, decorationsUnlocked, toyQuantities, decorationQuantities]);
  const availabilityLabel = useCallback((kind: string, id: string) => {
    const entry = kind === 'decoration' ? modelStock(id as CatDecorationId, inventory) : inventory.get(`${kind}:${id}`);
    if (!entry) return undefined;
    if (entry.count > 0) return t('store.storageCount', { count: entry.count });
    const locations = Array.from(entry.rooms, ([room, count]) => {
      const name = homeRoomName(room, homeRoomNames, t);
      return count > 1 ? `${name} ×${count}` : name;
    });
    return locations.length ? t('store.roomLocation', { rooms: locations.join(', ') }) : undefined;
  }, [homeRoomNames, inventory, t]);
  const placedDecorations = useMemo(() => pet.placedDecorations ?? [], [pet.placedDecorations]);
  const [activeTab, setActiveTab] = useState<StoreTab>(() => ROOM_TAB[pet.homeRoomId ?? "livingRoom"]);
  const [packGroup, setPackGroup] = useState<"rooms" | "collections">("rooms");
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [preview, setPreview] = useState<(StorePreviewItem & { destination?: HomeRoomId }) | null>(null);
  const sales = getActiveStoreSales();
  const suggestion = starterSuggestion(progress);
  const goal = getStoreGoalDetails(progress.storeGoal, wallet.coins, t);
  const [feedback, setFeedback] = useState<StoreFeedback | null>(null);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const leavingForDecoration = useRef(false);
  const purchasingFurniture = useRef(false);
  const [buyingFurniture, setBuyingFurniture] = useState(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Choose the starting tab on focus only. A pack can change the viewed room
  // while its confirmation sheet is still dismissing.
  const roomOnFocus = useRef(pet.homeRoomId);
  useLayoutEffect(() => { roomOnFocus.current = pet.homeRoomId; }, [pet.homeRoomId]);
  useFocusEffect(useCallback(() => {
    void refreshStoreCatalog();
    leavingForDecoration.current = false;
    // Prefetch may have happened before the player changed rooms.
    setActiveTab(ROOM_TAB[roomOnFocus.current ?? "livingRoom"]);
  }, []));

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

  const categoryLabel = useCallback((tab: StoreTab) => t(`store.tab${tab[0].toUpperCase()}${tab.slice(1)}`), [t]);
  const categoryActions = useMemo(() => DECORATION_STORE_CATEGORY_GROUPS.flatMap(group =>
    group.tabs.map(tab => ({
      id: tab,
      label: categoryLabel(tab),
      section: t(group.titleKey),
      selected: tab === activeTab,
      onPress: () => handleTabChange(tab),
    })),
  ), [activeTab, categoryLabel, handleTabChange, t]);

  const handleOpenSale = useCallback((sale: StoreSale) => {
    let tab: StoreTab = STORE_SALE_CATEGORIES[sale.kind].tab;
    if (sale.kind === 'room') {
      setSection(roomSection(sale.itemIds[0]));
      setFinishFilter('all');
    }
    if (sale.kind === 'decoration') {
      const includesSale = (ids: readonly string[]) => ids.some(id => sale.itemIds.includes(id));
      tab = isDecorationStoreTab(activeTab) && includesSale(DECORATION_IDS_BY_STORE_TAB[activeTab]) ? activeTab
        : (Object.entries(DECORATION_IDS_BY_STORE_TAB).find(([, ids]) => includesSale(ids))?.[0] as StoreTab | undefined) ?? 'living';
    }
    setOwnedOnly(false);
    setPreview(null);
    handleTabChange(tab);
  }, [activeTab, handleTabChange]);

  const openDecoration = useCallback((target?: RoomDecorationTarget, destination = homeRoomId ?? "livingRoom") => {
    if (leavingForDecoration.current) return;
    if (target?.kind === 'decoration' && !canPlaceInRoom(target.id, destination)) {
      setPreview(null);
      showFeedback('home', t('store.windowExteriorOnly'));
      return;
    }
    leavingForDecoration.current = true;
    setPreview(null);
    markDecorationTiming('navigationRequested');
    requestRoomDecoration(target, destination);
    router.dismissTo("/");
  }, [homeRoomId, requestRoomDecoration, router, showFeedback, t]);

  const handleBack = useCallback(() => {
    recordInteraction();
    triggerHaptic();
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/");
  }, [recordInteraction, router]);

  const buy = useCallback(async (item: Product, expectedPrice?: number, destination?: HomeRoomId) => {
    const furniture = item.kind !== "room" && item.kind !== "skin";
    if (furniture) {
      if (leavingForDecoration.current || purchasingFurniture.current) return;
      purchasingFurniture.current = true;
      setBuyingFurniture(true);
    }

    let result: RoomPurchaseResult | BedPurchaseResult;
    try {
      recordInteraction();
      triggerHaptic();
      if (furniture) startDecorationTiming(item.id);
      switch (item.kind) {
        case "room": result = await purchaseRoom(item.id, expectedPrice); break;
        case "skin": result = await purchaseSkin(item.id, expectedPrice); break;
        case "bed": result = await purchaseBed(item.id, expectedPrice); break;
        case "toy": result = await purchaseToy(item.id, expectedPrice); break;
        case "decoration": result = await purchaseDecoration(item.id, expectedPrice); break;
      }
    } finally {
      if (furniture) {
        purchasingFurniture.current = false;
        setBuyingFurniture(false);
      }
    }

    if (result === "purchased" || result === "queued") {
      if (furniture) return openDecoration(item, destination);
      triggerHaptic();
      if (result === "queued") return showFeedback("coin", t("store.purchaseQueued"));
      if (item.kind === "room") {
        return showFeedback("home", t("store.purchased", { name: t(`store.roomStyles.${item.id}.name`) }));
      }
      return showFeedback("cat", t("store.purchasedSkin", { name: t(`store.skinName.${item.id}`) }));
    }

    const suffix = messageSuffix[item.kind];
    switch (result) {
      case "already_owned":
        if (item.kind === "toy" || item.kind === "decoration") {
          showFeedback("check", t(`store.alreadyOwned${suffix}`));
        }
        return;
      case "unavailable": return showFeedback("warning", t("store.walletOffline"));
      case "price_changed": return showFeedback("coin", t("store.priceChanged"));
      case "insufficient_funds": {
        const price = getCatalogStorePrice(item.kind, item.id);
        const cost = price.kind === "coins" ? price.amount : 0;
        return showFeedback("coin", t(`store.needCoins${suffix}`, { cost }));
      }
      default: return showFeedback("warning", t(`store.unavailable${suffix}`));
    }
  }, [openDecoration, purchaseBed, purchaseDecoration, purchaseRoom, purchaseSkin, purchaseToy,
    recordInteraction, showFeedback, t]);

  const place = useCallback((item: Furniture) => {
    if (leavingForDecoration.current) return;
    recordInteraction();
    triggerHaptic();
    const placed = item.kind === "bed" ? equipBed(item.id)
      : item.kind === "toy" ? placeToyInRoom(item.id) : placeDecorationInRoom(item.id);
    if (placed) openDecoration(item);
  }, [equipBed, openDecoration, placeDecorationInRoom, placeToyInRoom, recordInteraction]);

  const remove = useCallback((item: Furniture) => {
    recordInteraction();
    triggerHaptic();
    const removed = item.kind === "bed" ? removeBedFromRoom()
      : item.kind === "toy" ? removeToyFromRoom(item.id) : removeDecorationFromRoom(item.id);
    if (removed) {
      const title = t(`store.${item.kind}Name.${item.id}`);
      const name = item.kind === "bed" ? title : title.replace(/\n/g, " ");
      showFeedback("box", t("store.removedFromRoom", { name }));
    }
  }, [recordInteraction, removeBedFromRoom, removeDecorationFromRoom, removeToyFromRoom, showFeedback, t]);

  const handleEquip = useCallback(
    (roomId: RoomProductId) => {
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

  const destinationName = homeRoomName(homeRoomId ?? "livingRoom", homeRoomNames, t);
  const storeSubtitle = activeTab === "packs"
    ? t("store.packHint")
    : activeTab === "rooms"
      ? t("store.subtitleRooms", { room: destinationName })
      : activeTab === "colors"
        ? t("store.subtitleColors")
        : t("store.buyForRoom", { room: destinationName });

  const storeItems = useMemo(() => {
    if (activeTab === "rooms") return roomStoreItems(section, finishFilter, unlockedRooms, ownedOnly);
    if (activeTab === "colors") return CAT_SKIN_IDS.filter(id => !ownedOnly || unlockedSkins.includes(id));
    if (activeTab === "beds") return bedStoreRows(unlockedBeds, equippedBedId, ownedOnly);
    if (activeTab === "toys") return CAT_TOY_IDS.filter(id => !ownedOnly || unlockedToys.includes(id));
    return isDecorationStoreTab(activeTab)
      ? furnitureStoreRows(DECORATION_IDS_BY_STORE_TAB[activeTab], inventory, ownedOnly) : [];
    // Prices live outside React. A refresh can change the cheapest variant of a model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, section, finishFilter, ownedOnly, unlockedRooms, unlockedSkins, unlockedBeds, unlockedToys, equippedBedId, inventory, catalogRevision]);

  const renderStoreCard = useCallback(({ item: id }: { item: string }) => {
    function purchaseProps(item: Product, owned: boolean) {
      const price = getCatalogStorePrice(item.kind, item.id);
      const cost = price.kind === "coins" ? price.amount : 0;
      const onBuy = (expectedPrice?: number, furnitureColor?: FurnitureColor) =>
        buy(furnitureColor && (item.kind === 'decoration' || item.kind === 'bed') ? { ...item, furnitureColor } : item, expectedPrice);
      return {
        price,
        isOwned: owned,
        canAfford: price.kind !== "coins" || wallet.coins >= cost,
        onBuy: () => onBuy(cost),
        onPreview: () => {
          const name = item.kind === "room" ? t(`store.roomStyles.${item.id}.name`) : t(`store.${item.kind}Name.${item.id}`);
          setPreview({ ...item, name, owned, onBuy });
        },
      };
    }

    if (activeTab === "rooms") {
      const roomId = id as RoomProductId;
      return (
        <RoomStoreCard key={id} roomId={roomId}
          {...purchaseProps({ kind: "room", id: roomId }, ownsRoomProduct(unlockedRooms, roomId))}
          isEquipped={equippedRoomId === roomId}
          onEquip={() => handleEquip(roomId)}
        />
      );
    }
    if (activeTab === "colors") {
      const skinId = id as CatSkinId;
      return (
        <CatSkinStoreCard key={id} skinId={skinId}
          {...purchaseProps({ kind: "skin", id: skinId }, unlockedSkins.includes(skinId))}
          isEquipped={equippedSkinId === skinId}
          onEquip={() => handleEquipSkin(skinId)}
        />
      );
    }
    if (activeTab === "beds") {
      const bed: Furniture = { kind: "bed", id: id as CatBedId };
      return (
        <BedStoreCard key={id} bedId={bed.id}
          {...purchaseProps(bed, unlockedBeds.includes(bed.id))}
          isEquipped={equippedBedId === id}
          onEquip={() => place(bed)}
          onRemove={() => remove(bed)}
        />
      );
    }
    if (activeTab === "toys") {
      const toy: Furniture = { kind: "toy", id: id as CatToyId };
      return (
        <ToyStoreCard key={id} toyId={toy.id}
          {...purchaseProps(toy, unlockedToys.includes(toy.id))}
          placedCount={countPlacedToys(toy.id, placedToys)}
          storedCount={inventory.get(`toy:${id}`)?.count ?? 0}
          availabilityLabel={availabilityLabel("toy", toy.id)}
          onPlace={() => place(toy)}
          onRemove={() => remove(toy)}
        />
      );
    }
    const decoration: Furniture = { kind: "decoration", id: id as CatDecorationId };
    const stock = modelStock(decoration.id, inventory);
    const copies = modelCopies(decoration.id);
    const placed = placedDecorations.filter(item => copies.includes(item.decorationId as CatDecorationId));
    return (
      <DecorationStoreCard key={id} decorationId={decoration.id}
        {...purchaseProps(decoration, stock.owned)}
        placedCount={placed.length}
        storedCount={stock.count}
        availabilityLabel={availabilityLabel("decoration", decoration.id)}
        onPlace={() => stock.spare && place({ ...decoration, id: stock.spare })}
        onRemove={() => placed.length > 0 && remove({ ...decoration, id: placed[0].decorationId as CatDecorationId })}
      />
    );
  }, [activeTab, wallet.coins, unlockedRooms, unlockedSkins, unlockedBeds, unlockedToys,
    equippedRoomId, equippedSkinId, equippedBedId, placedToys, placedDecorations,
    inventory, availabilityLabel, t, buy, place, remove, handleEquip, handleEquipSkin]);

  function previewSuggestion() {
    if (!suggestion) return;
    if (suggestion.kind === 'pack') {
      setPackGroup('rooms');
      handleTabChange('packs');
      return;
    }
    const { kind, id, room } = suggestion;
    setPreview({
      kind, id, name: t('store.decorationName.' + id), owned: false, destination: room,
      onBuy: (cost, furnitureColor) => buy({ kind, id, furnitureColor }, cost, room),
    });
  }

  const previewStock = preview?.kind === 'decoration' ? modelStock(preview.id as CatDecorationId, inventory) : undefined;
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
          <Text style={styles.subtitle}>{storeSubtitle}</Text>
        </View>

        {buyingFurniture && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.subtitle}>{t("store.preparingPurchase")}</Text>}
        {sales.length > 0 ? <StoreSaleBanner sales={sales} activeTab={activeTab} onOpenSale={handleOpenSale} /> : null}
        <StoreTabBar active={activeTab} onChange={handleTabChange} sales={sales} />
        {activeTab === "packs" && <View style={styles.sections}>
          {(["rooms", "collections"] as const).map(group => <Pressable key={group}
            testID={`packs-${group}`} accessibilityRole="tab" accessibilityState={{ selected: packGroup === group }}
            style={[styles.section, packGroup === group && styles.sectionActive]} onPress={() => setPackGroup(group)}>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.filterText, packGroup === group && styles.selectedText]}>
              {t(`store.packGroup.${group}`)}
            </Text>
          </Pressable>)}
        </View>}
        {activeTab === "rooms" && <View style={styles.sections}>
          {(["wall", "floor", "room"] as const).map(id => <Pressable key={id}
            testID={`finish-section-${id}`} accessibilityRole="tab" accessibilityState={{ selected: id === section }}
            style={[styles.section, section === id && styles.sectionActive]}
            onPress={() => { setSection(id); setFinishFilter("all"); }}>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.filterText, id === section && styles.selectedText]}>
              {t(`store.finishSections.${id}`)}
            </Text>
          </Pressable>)}
        </View>}
        <View style={styles.filters}>
          {activeTab === "rooms" && section !== "room" && (
            <AppActionMenu style={[styles.filter, styles.finishFilter]}
              label={`${t("store.chooseCategory")}, ${t(`store.finishFilters.${finishFilter}`)}`}
              actions={FINISH_FILTERS[section].map(id => ({ id, label: t(`store.finishFilters.${id}`),
                selected: id === finishFilter, onPress: () => setFinishFilter(id) }))}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.filterText, styles.finishLabel]}>{t(`store.finishFilters.${finishFilter}`)}</Text>
              <AppIcon name="chevron-down" size={moderateScale(14)} />
            </AppActionMenu>
          )}
          {isDecorationStoreTab(activeTab) && (
            <AppActionMenu style={styles.filter} label={`${t("store.chooseCategory")}, ${categoryLabel(activeTab)}`}
              showSectionTitles actions={categoryActions}>
              <Text style={styles.filterText}>{categoryLabel(activeTab)}</Text>
              <AppIcon name="chevron-down" size={moderateScale(14)} />
            </AppActionMenu>
          )}
          <Pressable style={styles.filter} accessibilityRole="checkbox" accessibilityState={{ checked: ownedOnly }} onPress={() => setOwnedOnly(value => !value)}><View style={styles.checkbox}>{ownedOnly && <AppIcon name="check" size={moderateScale(16)} />}</View><Text style={styles.filterText}>{t("store.ownedOnly")}</Text></Pressable>
        </View>
        {goal ? <Text style={styles.goal}>{t("store.goalProgress", { name: goal.name, remaining: goal.remaining })}</Text> : null}

        {suggestion && !ownedOnly && activeTab !== 'packs' && (
          <View style={styles.suggestion}>
            <Pressable testID="starter-suggestion" accessibilityRole="button" onPress={previewSuggestion} style={styles.suggestionLink}>
              <AppIcon name={suggestion.kind === 'pack' ? 'cooking-pot' : suggestion.room === 'bathroom' ? 'bathtub' : 'sofa'} size={21} />
              <Text style={styles.suggestionText}>{t('store.starterIdeas.' + suggestion.id)}</Text>
              <AppIcon name="chevron-right" size={14} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('store.hideStarterIdeas')} style={styles.dismissSuggestion}
              onPress={() => setProgress(current => ({ ...current, starterSuggestions: false }))}>
              <Text style={styles.dismissText}>×</Text>
            </Pressable>
          </View>
        )}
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
            <StorePacks group={packGroup} featured={suggestion?.kind === 'pack' ? suggestion.id : undefined} homeRoomNames={homeRoomNames} skinId={pet.catSkinId} worldClock={game.worldClock} applyRoomPack={game.applyRoomPack} onFurnished={() => router.dismissTo("/")}
              ownedOnly={ownedOnly} coins={wallet.coins} owned={progress.packsOwned}
              pendingIds={game.pendingPackIds} purchasePack={game.purchasePack} showFeedback={showFeedback} />
          ) : <FlatList<string>
            key={activeTab === "rooms" ? `${section}-${finishFilter}-${ownedOnly}` : activeTab}
            data={storeItems}
            ListEmptyComponent={activeTab === "rooms" ? <Text style={styles.subtitle}>{t("store.noOwnedFinishes")}</Text> : null}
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
      <StorePreviewSheet key={preview?.id} item={preview}
        onEquipFinish={preview?.kind === "room" && ownsRoomProduct(unlockedRooms, preview.id as RoomProductId)
          && equippedRoomId !== preview.id ? () => { handleEquip(preview.id as RoomProductId); setPreview(null); } : undefined}
        owned={previewStock?.owned ?? (preview && ['toy', 'bed'].includes(preview.kind) ? inventory.has(`${preview.kind}:${preview.id}`) : preview?.owned)}
        availabilityLabel={preview ? availabilityLabel(preview.kind, preview.id) : undefined}
        onPlace={preview && (previewStock?.count ?? inventory.get(`${preview.kind}:${preview.id}`)?.count ?? 0) > 0 ? furnitureColor => {
          if (preview.kind === "toy") place({ kind: "toy", id: preview.id as CatToyId });
          if (previewStock?.spare) place({ kind: "decoration", id: previewStock.spare, furnitureColor });
          if (preview.kind === "bed") place({ kind: "bed", id: preview.id as CatBedId, furnitureColor });
        } : undefined} pet={preview?.destination ? previewHomeRoom(pet, preview.destination) : pet} coins={wallet.coins} onClose={() => setPreview(null)} onSaveGoal={() => {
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
  sections: { flexDirection: "row", backgroundColor: GameColors.card, borderRadius: 14, padding: 3 },
  section: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 44, borderRadius: 11 },
  sectionActive: { backgroundColor: "#23766F" },
  selectedText: { color: GameColors.card },
  finishFilter: { flexShrink: 1 },
  finishLabel: { flexShrink: 1 },
  filters: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  checkbox: { width: moderateScale(18), height: moderateScale(18), borderWidth: 1.5, borderColor: GameColors.textMuted, borderRadius: 3, alignItems: "center", justifyContent: "center" },
  filter: { flexDirection: "row", alignItems: "center", gap: moderateScale(6), minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 12, backgroundColor: GameColors.card },
  filterText: { color: GameColors.text, fontSize: 14, fontWeight: "700" },
  suggestion: { flexDirection: 'row', backgroundColor: '#E8FAF8', borderRadius: 12 },
  suggestionLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingVertical: 6, minHeight: 44 },
  suggestionText: { flex: 1, fontSize: 14, fontWeight: '600', color: GameColors.secondaryDark },
  dismissSuggestion: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dismissText: { fontSize: 23, color: GameColors.secondaryDark },
  goal: { color: GameColors.text, fontSize: 14 },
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
