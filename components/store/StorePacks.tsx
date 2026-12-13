import { homeRoomName, type HomeRoomNames } from '@/utils/home-room-names';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { AppBottomSheet } from '@/components/ui/AppBottomSheet';
import { AppIcon } from '@/components/ui/AppIcon';
import { IconText as Text } from '@/components/ui/IconText';
import { CoinPackSheet } from '@/components/economy/CoinPackSheet';
import { DecorationSpriteImage } from '@/components/pet/DecorationSpriteImage';
import { ToySpriteImage } from '@/components/pet/ToySpriteImage';
import { FINISH_SWATCHES } from '@/constants/finish-swatches';
import { HOME_ROOM_IDS, type HomeRoomId } from '@/constants/home-rooms';
import { ROOM_OBJECT_SCALE } from '@/constants/room-scale';
import { useHomeRoomViewport } from '@/hooks/use-home-room-viewport';
import { NativeRoomPreview } from '@/components/pet/native/NativeRoomPreview';
import { useGraphicsMode } from '@/lib/graphics-mode';
import type { WorldClock } from '@/utils/world-clock';
import type { FurnitureColor } from '@/utils/furniture-color';
import { createPackLayout, PACK_FRAME, suggestedRoom, type PackFrame } from '@/utils/room-pack';
import { moderateScale } from '@/utils/scale';
import { getCatBedSource } from '@/constants/cat-beds';
import type { CatDecorationId } from '@/constants/cat-decorations';
import type { CatToyId } from '@/constants/cat-toys';
import type { AppIconName } from '@/constants/app-icons';
import { GameColors } from '@/constants/game';
import { StoreCardLayout } from '@/constants/store-card-layout';
import { packModelRows } from '@/utils/furniture-models';
import { STORE_PACKS, type RoomPackId, type StorePack, type StorePackId, type StorePackItem } from '@/constants/store-packs';
import type { StorePurchaseResult } from '@/types/store';
import { getStoreCoinPrice, subscribeStoreCatalog } from '@/utils/store-catalog';

const roomImages: Record<RoomPackId, number> = {
  suiteCitrusKids: require('@/assets/3d/packs/suiteCitrusKids.webp'),
  suitePoppyKids: require('@/assets/3d/packs/suitePoppyKids.webp'),
  suiteLilacKids: require('@/assets/3d/packs/suiteLilacKids.webp'),
  suiteNursery: require('@/assets/3d/packs/suiteNursery.webp'),
  suiteModernBath: require('@/assets/3d/packs/suiteModernBath.webp'),
  suiteGraphiteKitchen: require('@/assets/3d/packs/suiteGraphiteKitchen.webp'),
  suiteModernKitchen: require('@/assets/3d/packs/suiteModernKitchen.webp'),
  suiteModernBedroom: require('@/assets/3d/packs/suiteModernBedroom.webp'),
  suiteModern: require('@/assets/3d/packs/suiteModern.webp'),
  suiteLiving: require('@/assets/3d/packs/suiteLiving.webp'),
  suiteKitchen: require('@/assets/3d/packs/suiteKitchen.webp'),
  suiteBedroom: require('@/assets/3d/packs/suiteBedroom.webp'),
  suiteBath: require('@/assets/3d/packs/suiteBath.webp'),
  suiteOffice: require('@/assets/3d/packs/suiteOffice.webp'),
  suiteKids: require('@/assets/3d/packs/suiteKids.webp'),
  suiteChristmas: require('@/assets/3d/packs/suiteChristmas.webp'),
};

function itemCount(pack: StorePack) {
  return pack.items.reduce((total, item) => total + (item.count ?? 1), 0);
}

function Thumbnail({ item, size, color }: { item: StorePackItem; size: number; color?: FurnitureColor }) {
  if (item.kind === 'room') return <Image source={FINISH_SWATCHES[item.itemId]} style={{ width: size, height: size, borderRadius: 9 }} />;
  if (item.kind === 'toy') return <ToySpriteImage toyId={item.itemId as CatToyId} size={size} still />;
  if (item.kind === 'decoration') return <DecorationSpriteImage color={color} decorationId={item.itemId as CatDecorationId} size={size} still />;
  return <Image source={getCatBedSource(item.itemId)} style={{ width: size, height: size }} contentFit="contain" />;
}

function usePackPrice(pack: StorePack | null) {
  const snapshot = () => pack ? (getStoreCoinPrice('pack', pack.id) ?? pack.coinPrice) : 0;
  return useSyncExternalStore(subscribeStoreCatalog, snapshot, snapshot);
}

function PackCard({ pack, status, onPress }: { pack: StorePack; status?: string; onPress: () => void }) {
  const { t } = useTranslation();
  const name = t(`store.packName.${pack.id}`);
  const count = t('store.packItems', { count: itemCount(pack) });
  const price = usePackPrice(pack);
  const gallery = pack.roomPack ? [] : packModelRows(pack.items);
  return <Pressable testID={`pack-${pack.id}`} onPress={onPress} accessibilityRole="button"
    accessibilityLabel={[name, count, status ?? t('store.packBuy', { cost: price }), t('store.packWorth', { value: pack.singlesTotal })].filter(Boolean).join(', ')}
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    {pack.roomPack ? <Image source={roomImages[pack.roomPack]} style={styles.preview} /> : <View style={styles.gallery}>
      {gallery.slice(0, 4).map((_, i) => {
        const item = gallery[Math.floor(i * gallery.length / Math.min(4, gallery.length))];
        return <View style={styles.tile} key={item.itemId}><Thumbnail item={item} size={48} /></View>;
      })}
    </View>}
    <Text style={styles.name}>{name}</Text>
    <Text style={styles.note}>{count}</Text>
    <View style={styles.priceRow}>
      <AppIcon name="coin" size={18} /><Text style={styles.price}>{price}</Text>
    </View>
    <Text style={[styles.note, styles.worth]}>{t('store.packWorth', { value: pack.singlesTotal })}</Text>
    {status ? <Text style={styles.status}>{status}</Text> : null}
  </Pressable>;
}

type Props = {
  group: 'rooms' | 'collections';
  homeRoomNames?: HomeRoomNames;
  skinId?: string;
  worldClock: WorldClock;
  applyRoomPack: (id: RoomPackId, room: HomeRoomId, frame: PackFrame) => boolean;
  onFurnished: () => void;
  coins: number; ownedOnly: boolean; owned: string[]; pendingIds: string[];
  purchasePack: (id: StorePackId, price: number) => Promise<StorePurchaseResult>;
  showFeedback: (icon: AppIconName, message: string) => void;
};

function FurnishRoom({ id, frame, homeRoomNames, applyRoomPack, onFurnished, room, setRoom }: Pick<Props, 'homeRoomNames' | 'applyRoomPack' | 'onFurnished'> & { id: RoomPackId; frame: PackFrame; room: HomeRoomId; setRoom: (room: HomeRoomId) => void }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const applied = useRef(false);
  const apply = () => {
    if (applied.current) return;
    if (!applyRoomPack(id, room, frame)) { setFailed(true); return; }
    applied.current = true;
    onFurnished();
  };
  return <>
    <View accessibilityRole="radiogroup" accessibilityLabel={t('store.packChoose')} style={styles.targets}>
      {HOME_ROOM_IDS.map(target => <Pressable key={target} testID={`pack-target-${target}`}
        accessibilityRole="radio" accessibilityState={{ checked: room === target }}
        style={[styles.target, room === target && styles.chosen]} onPress={() => { setRoom(target); setFailed(false); }}>
        <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75} style={[styles.targetText, room === target && styles.selectedText]}>{homeRoomName(target, homeRoomNames, t)}</Text>
      </Pressable>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.message}>
      {failed ? t('store.packInUse') : t('store.packReplace', { room: homeRoomName(room, homeRoomNames, t) })}
    </Text>
    <Pressable testID="pack-apply" accessibilityRole="button"
      style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={apply}>
      <Text style={styles.buttonText}>{t('store.packApply')}</Text>
    </Pressable>
  </>;
}

export function StorePacks({ group, homeRoomNames, skinId, worldClock, applyRoomPack, onFurnished, coins, ownedOnly, owned, pendingIds, purchasePack, showFeedback }: Props) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const [selected, setSelected] = useState<StorePack | null>(null);
  const [contents, setContents] = useState(false);
  const mode = useGraphicsMode();
  const viewport = useHomeRoomViewport();
  const frame = useMemo(() => viewport
    ? { ...viewport, sizeScale: moderateScale(100) / 100 * ROOM_OBJECT_SCALE } : PACK_FRAME, [viewport]);
  const [room, setRoom] = useState<HomeRoomId>("livingRoom");
  const roomPack = selected?.roomPack;
  const layout = useMemo(() => roomPack && createPackLayout(roomPack, frame, room), [roomPack, frame, room]);
  const extras = !!layout && !!selected && selected.items.some(item =>
    item.kind === 'decoration' && !layout.placedDecorations?.some(piece => piece.decorationId === item.itemId));
  const [visible, setVisible] = useState(false);
  const [getCoins, setGetCoins] = useState(false);
  const furnished = useRef(false);
  const openCoinsAfterDismiss = useRef(false);
  const [buying, setBuying] = useState(false);
  const busy = useRef(false);
  const submitted = useRef(new Set<StorePackId>());
  useEffect(() => {
    for (const id of submitted.current) {
      if (owned.includes(id)) {
        submitted.current.delete(id);
        if (visible && selected?.roomPack === id) continue;
        showFeedback('check', t('store.packPurchased', { name: t(`store.packName.${id}`) }));
      }
    }
  }, [owned, showFeedback, t, selected, visible]);

  const statusOf = (pack: StorePack) => owned.includes(pack.id) ? t('store.packOwned')
    : pendingIds.includes(pack.id) ? t('store.packPending') : undefined;
  const price = usePackPrice(selected);
  const missing = Math.max(0, price - coins);
  const status = selected && statusOf(selected);
  const close = () => setVisible(false);
  async function buy() {
    if (!selected || busy.current || status || missing) return;
    busy.current = true;
    setBuying(true);
    submitted.current.add(selected.id);
    try {
      const result = await purchasePack(selected.id, price);
      if (result !== 'purchased' && result !== 'queued') submitted.current.delete(selected.id);
      if (selected.roomPack && (result === 'purchased' || result === 'queued')) {
        setContents(false);
        return;
      }
      if (result === 'queued') showFeedback('coin', t('store.packPending'));
      else if (result !== 'purchased') {
        const key = result === 'already_owned' ? 'packOwned' : result === 'price_changed' ? 'priceChanged'
          : result === 'unavailable' ? 'walletOffline' : result === 'insufficient_funds' ? 'packNeedCoins' : 'unavailable';
        showFeedback('warning', t(`store.${key}`, { cost: price }));
      }
      close();
    } finally { busy.current = false; setBuying(false); }
  }
  return <>
    <FlatList key={group} data={STORE_PACKS.filter(p => !!p.roomPack === (group === 'rooms') && (!ownedOnly || owned.includes(p.id)))}
      ListEmptyComponent={<Text style={styles.message}>{t('store.packEmpty')}</Text>}
      keyExtractor={p => p.id} numColumns={2} columnWrapperStyle={styles.cardsRow}
      contentContainerStyle={styles.grid} renderItem={({ item }) =>
        <PackCard pack={item} status={statusOf(item)} onPress={() => { if (item.roomPack) setRoom(suggestedRoom(item.roomPack)); setSelected(item); setContents(false); setVisible(true); }} />} />
    {selected && <AppBottomSheet expanded visible={visible} onClose={close} onDismissComplete={() => {
      setSelected(null);
      if (furnished.current) { furnished.current = false; onFurnished(); return; }
      if (openCoinsAfterDismiss.current) { openCoinsAfterDismiss.current = false; setGetCoins(true); }
    }}>
      {availableHeight => <View style={[styles.sheet, { height: availableHeight ?? height * 0.76 }]}>
        <View style={styles.heading}>
          <View style={styles.headingText}>
            <Text style={styles.title}>{t(`store.packName.${selected.id}`)}</Text>
            <Text style={styles.note}>{t('store.packItems', { count: itemCount(selected) })}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={close}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}><AppIcon name="chevron-down" size={22} /></Pressable>
        </View>
        {roomPack && <View style={styles.tabs} accessibilityRole="tablist">
          {(['packView', 'packContents'] as const).map(tab => {
            const active = contents === (tab === 'packContents');
            return <Pressable key={tab} testID={tab} accessibilityRole="tab" accessibilityState={{ selected: active }}
              style={[styles.tab, active && styles.chosen]} onPress={() => setContents(tab === 'packContents')}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.targetText, active && styles.selectedText]}>
                {t(`store.${tab}`)}
              </Text>
            </Pressable>;
          })}
        </View>}
        {roomPack && layout && !contents ? <View style={styles.scene} testID="pack-scene">
          {visible && mode === '3d' ?
            <NativeRoomPreview pet={layout} frame={frame} worldClock={worldClock} roomId={layout.wallId} floorId={layout.floorId}
              skinId={skinId} decorations={layout.placedDecorations ?? []} toys={layout.placedToys ?? []} /> :
            <Image source={roomImages[roomPack]} contentFit="contain" style={StyleSheet.absoluteFill} />}
        </View> : <FlatList key={selected.id} data={packModelRows(selected.items)} keyExtractor={item => item.kind + item.itemId}
          renderItem={({ item }) => <View style={styles.itemRow}>
            <Thumbnail item={item} size={44}
              color={layout?.placedDecorations?.find(piece => piece.decorationId === item.itemId)?.furnitureColor} />
            <Text style={styles.itemName}>{item.kind === 'room'
              ? t(`store.finishSections.${item.itemId.startsWith('wall') ? 'wall' : 'floor'}`) + ' · ' + t(`store.roomStyles.${item.itemId}.name`)
              : t(`store.${item.kind}Name.${item.itemId}`).replace(/\n/g, ' ')}</Text>
            {item.count && <Text style={styles.status}>×{item.count}</Text>}
          </View>} />}
        <View style={styles.footer}>
          {extras && <Text style={styles.message}>{t('store.packWindowStorage')}</Text>}
          {selected.roomPack && owned.includes(selected.id)
            ? <FurnishRoom key={selected.id} room={room} setRoom={setRoom} id={selected.roomPack} frame={frame} homeRoomNames={homeRoomNames} applyRoomPack={applyRoomPack}
                onFurnished={() => { furnished.current = true; close(); }} />
            : status ? <Text style={styles.status}>{status}</Text> : <>
            {roomPack && <Text style={styles.message}>{t('store.packIncludes')}</Text>}
            {missing > 0 && <Text style={styles.message}>{t('store.packMissing', { count: missing })}</Text>}
            <Pressable testID="pack-buy" disabled={buying} accessibilityRole="button" accessibilityState={{ busy: buying }}
              style={({ pressed }) => [styles.button, (pressed || buying) && styles.pressed]}
              onPress={missing ? () => { openCoinsAfterDismiss.current = true; close(); } : buy}>
              <Text style={styles.buttonText}>{buying ? t('store.packBuying') : missing ? t('iap.getCoins') : t('store.packBuy', { cost: price })}</Text>
            </Pressable>
          </>}
        </View>
      </View>}
    </AppBottomSheet>}
    {getCoins && <CoinPackSheet visible onClose={() => setGetCoins(false)} />}
  </>;
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 720 / 662, borderRadius: StoreCardLayout.innerRadius, marginBottom: 4 },
  scene: { flex: 1, overflow: 'hidden', borderRadius: StoreCardLayout.innerRadius },
  tabs: { flexDirection: 'row', backgroundColor: GameColors.card, borderRadius: 16, padding: 3 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 13, paddingHorizontal: 6 },
  selectedText: { color: '#fff', fontWeight: '700' },
  targets: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  target: { backgroundColor: GameColors.card, width: '48%', borderRadius: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  targetText: { color: GameColors.text, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  chosen: { backgroundColor: GameColors.secondaryDark },
  grid: { gap: 12, paddingBottom: 16 },
  cardsRow: { justifyContent: 'space-between' },
  card: { width: '48%', padding: StoreCardLayout.padding, borderRadius: StoreCardLayout.radius, borderWidth: 2, borderColor: GameColors.cardBorder, backgroundColor: GameColors.card, alignItems: 'center', gap: 4 },
  gallery: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', backgroundColor: GameColors.background, paddingVertical: 6, borderRadius: StoreCardLayout.innerRadius, marginBottom: 4 },
  tile: { width: '50%', alignItems: 'center' },
  name: { color: GameColors.text, textAlign: 'center', fontWeight: '700', fontSize: 16 },
  note: { color: GameColors.textMuted, fontSize: 14 },
  worth: { textDecorationLine: 'line-through', fontSize: 13 },
  status: { textAlign: 'center', color: GameColors.secondaryDark, fontWeight: '700', fontSize: 16 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  price: { color: GameColors.coinText, fontSize: 17, fontWeight: '800' },
  sheet: { paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headingText: { flex: 1, gap: 3 },
  title: { fontWeight: '800', color: GameColors.text, fontSize: 23 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: GameColors.card },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: GameColors.cardBorder },
  itemName: { flex: 1, fontSize: 16, color: GameColors.text },
  footer: { gap: 8, paddingTop: 8 },
  message: { textAlign: 'center', color: GameColors.text, fontSize: 16 },
  button: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: GameColors.primary },
  buttonText: { fontSize: 17, fontWeight: '700', color: '#fff' },
  pressed: { opacity: 0.7 },
});
