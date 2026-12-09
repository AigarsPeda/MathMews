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
import { getCatBedSource } from '@/constants/cat-beds';
import type { CatDecorationId } from '@/constants/cat-decorations';
import type { CatToyId } from '@/constants/cat-toys';
import type { AppIconName } from '@/constants/app-icons';
import { GameColors } from '@/constants/game';
import { StoreCardLayout } from '@/constants/store-card-layout';
import { STORE_PACKS, type StorePack, type StorePackId, type StorePackItem } from '@/constants/store-packs';
import type { StorePurchaseResult } from '@/types/store';
import { getStoreCoinPrice, subscribeStoreCatalog } from '@/utils/store-catalog';

function Thumbnail({ item, size }: { item: StorePackItem; size: number }) {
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
  const count = t('store.packItems', { count: pack.items.length });
  const price = usePackPrice(pack);
  return <Pressable onPress={onPress} accessibilityRole="button"
    accessibilityLabel={[name, count, status ?? t('store.packBuy', { cost: price }), t('store.packWorth', { value: pack.singlesTotal })].filter(Boolean).join(', ')}
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <View style={styles.gallery}>
      {[0, 1, 2, 3].map(i => {
        const item = pack.items[Math.floor(i * pack.items.length / 4)];
        return <View style={styles.tile} key={item.itemId}><Thumbnail item={item} size={48} /></View>;
      })}
    </View>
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
  coins: number; ownedOnly: boolean; owned: string[]; pendingIds: string[];
  purchasePack: (id: StorePackId, price: number) => Promise<StorePurchaseResult>;
  showFeedback: (icon: AppIconName, message: string) => void;
};

export function StorePacks({ coins, ownedOnly, owned, pendingIds, purchasePack, showFeedback }: Props) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const [selected, setSelected] = useState<StorePack | null>(null);
  const [visible, setVisible] = useState(false);
  const [getCoins, setGetCoins] = useState(false);
  const openCoinsAfterDismiss = useRef(false);
  const [buying, setBuying] = useState(false);
  const busy = useRef(false);
  const submitted = useRef(new Set<StorePackId>());
  useEffect(() => {
    for (const id of submitted.current) {
      if (owned.includes(id)) {
        submitted.current.delete(id);
        showFeedback('check', t('store.packPurchased', { name: t(`store.packName.${id}`) }));
      }
    }
  }, [owned, showFeedback, t]);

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
    <FlatList data={ownedOnly ? STORE_PACKS.filter(p => owned.includes(p.id)) : STORE_PACKS}
      keyExtractor={p => p.id} numColumns={2} columnWrapperStyle={styles.cardsRow}
      contentContainerStyle={styles.grid} renderItem={({ item }) =>
        <PackCard pack={item} status={statusOf(item)} onPress={() => { setSelected(item); setVisible(true); }} />} />
    {selected && <AppBottomSheet expanded visible={visible} onClose={close} onDismissComplete={() => {
      if (openCoinsAfterDismiss.current) { openCoinsAfterDismiss.current = false; setGetCoins(true); }
    }}>
      {availableHeight => <View style={[styles.sheet, { height: availableHeight ?? height * 0.76 }]}>
        <View style={styles.heading}>
          <View style={styles.headingText}>
            <Text style={styles.title}>{t(`store.packName.${selected.id}`)}</Text>
            <Text style={styles.note}>{t('store.packItems', { count: selected.items.length })}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={close}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}><AppIcon name="chevron-down" size={22} /></Pressable>
        </View>
        <FlatList key={selected.id} data={selected.items} keyExtractor={item => item.kind + item.itemId}
          renderItem={({ item }) => <View style={styles.itemRow}>
            <Thumbnail item={item} size={44} />
            <Text style={styles.itemName}>{t(`store.${item.kind}Name.${item.itemId}`).replace(/\n/g, ' ')}</Text>
          </View>} />
        <View style={styles.footer}>
          {status ? <Text style={styles.status}>{status}</Text> : <>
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
