import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
import { PACK_FRAME, suggestedRoom, type PackFrame } from '@/utils/room-pack';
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

function Thumbnail({ item, size }: { item: StorePackItem; size: number }) {
  if (item.kind === 'room') return <Image source={FINISH_SWATCHES[item.itemId]} style={{ width: size, height: size, borderRadius: 9 }} />;
  if (item.kind === 'toy') return <ToySpriteImage toyId={item.itemId as CatToyId} size={size} still />;
  if (item.kind === 'decoration') return <DecorationSpriteImage decorationId={item.itemId as CatDecorationId} size={size} still />;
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
  return <Pressable testID={`pack-${pack.id}`} onPress={onPress} accessibilityRole="button"
    accessibilityLabel={[name, count, status ?? t('store.packBuy', { cost: price }), t('store.packWorth', { value: pack.singlesTotal })].filter(Boolean).join(', ')}
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    {pack.roomPack ? <Image source={roomImages[pack.roomPack]} style={styles.preview} /> : <View style={styles.gallery}>
      {[0, 1, 2, 3].map(i => {
        const item = pack.items[Math.floor(i * pack.items.length / 4)];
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
  applyRoomPack: (id: RoomPackId, room: HomeRoomId, frame: PackFrame) => boolean;
  onFurnished: () => void;
  coins: number; ownedOnly: boolean; owned: string[]; pendingIds: string[];
  purchasePack: (id: StorePackId, price: number) => Promise<StorePurchaseResult>;
  showFeedback: (icon: AppIconName, message: string) => void;
};

function FurnishRoom({ id, applyRoomPack, onFurnished }: Pick<Props, 'applyRoomPack' | 'onFurnished'> & { id: RoomPackId }) {
  const { t } = useTranslation();
  const viewport = useHomeRoomViewport();
  const [room, setRoom] = useState(() => suggestedRoom(id));
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const apply = () => {
    const frame = viewport ? { ...viewport, sizeScale: moderateScale(100) / 100 * ROOM_OBJECT_SCALE } : PACK_FRAME;
    if (applyRoomPack(id, room, frame)) onFurnished();
    else { setFailed(true); setConfirm(false); }
  };
  return <>
    {confirm ? <Text style={styles.message}>{t('store.packReplace', { room: t(`home.rooms.${room}`) })}</Text> : <>
      <Text style={styles.message}>{t(failed ? 'store.packInUse' : 'store.packChoose')}</Text>
      <View style={styles.targets}>
        {HOME_ROOM_IDS.map(target => <Pressable key={target} accessibilityRole="radio" accessibilityState={{ checked: room === target }}
          style={[styles.target, room === target && styles.chosen]} onPress={() => { setRoom(target); setFailed(false); }}>
          <Text style={[styles.targetText, room === target && styles.buttonText]}>{t(`home.rooms.${target}`)}</Text>
        </Pressable>)}
      </View>
    </>}
    <Pressable testID={confirm ? 'pack-confirm' : 'pack-apply'} accessibilityRole="button"
      style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={confirm ? apply : () => setConfirm(true)}>
      <Text style={styles.buttonText}>{t(confirm ? 'store.packConfirm' : 'store.packApply')}</Text>
    </Pressable>
    {confirm && <Pressable accessibilityRole="button" style={styles.cancel} onPress={() => setConfirm(false)}>
      <Text style={styles.targetText}>{t('common.cancel')}</Text>
    </Pressable>}
  </>;
}

export function StorePacks({ group, applyRoomPack, onFurnished, coins, ownedOnly, owned, pendingIds, purchasePack, showFeedback }: Props) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const [selected, setSelected] = useState<StorePack | null>(null);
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
      if (selected.roomPack && (result === 'purchased' || result === 'queued')) return;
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
        <PackCard pack={item} status={statusOf(item)} onPress={() => { setSelected(item); setVisible(true); }} />} />
    {selected && <AppBottomSheet expanded visible={visible} onClose={close} onDismissComplete={() => {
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
        <FlatList key={selected.id} data={packModelRows(selected.items)} keyExtractor={item => item.kind + item.itemId}
          ListHeaderComponent={selected.roomPack ? <View style={styles.summary}>
            <Image source={roomImages[selected.roomPack]} style={[styles.preview, { maxWidth: height * .44 }]} />
            {!status && <Text style={styles.note}>{t('store.packIncludes')}</Text>}
          </View> : null}
          renderItem={({ item }) => <View style={styles.itemRow}>
            <Thumbnail item={item} size={44} />
            <Text style={styles.itemName}>{item.kind === 'room'
              ? t(`store.finishSections.${item.itemId.startsWith('wall') ? 'wall' : 'floor'}`) + ' · ' + t(`store.roomStyles.${item.itemId}.name`)
              : t(`store.${item.kind}Name.${item.itemId}`).replace(/\n/g, ' ')}</Text>
            {item.count && <Text style={styles.status}>×{item.count}</Text>}
          </View>} />
        <View style={styles.footer}>
          {selected.roomPack && owned.includes(selected.id)
            ? <FurnishRoom key={selected.id} id={selected.roomPack} applyRoomPack={applyRoomPack}
                onFurnished={() => { furnished.current = true; close(); }} />
            : status ? <Text style={styles.status}>{status}</Text> : <>
            {missing > 0 && <Text style={styles.message}>{t('store.packMissing', { count: missing })}</Text>}
            <Pressable disabled={buying} accessibilityRole="button" accessibilityState={{ busy: buying }}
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
  summary: { alignItems: 'center', gap: 6, paddingBottom: 10 },
  targets: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  target: { backgroundColor: GameColors.card, width: '48%', borderRadius: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  targetText: { color: GameColors.text, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  chosen: { backgroundColor: GameColors.secondaryDark },
  cancel: { minHeight: 44, justifyContent: 'center' },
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
  sheet: { padding: 18, gap: 12 },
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
