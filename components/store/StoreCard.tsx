import { FurnitureColorBadge } from '@/components/store/FurnitureColorBadge';
import { StorePromotion } from '@/components/store/StorePromotion';
import { IconText as Text } from '@/components/ui/IconText';
import { GameColors } from '@/constants/game';
import { StoreCardLayout } from '@/constants/store-card-layout';
import type { StorePrice } from '@/types/store';
import { moderateScale } from '@/utils/scale';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

type PurchaseProps = {
  price: StorePrice;
  isOwned: boolean;
  canAfford: boolean;
  onPreview: () => void;
  onBuy: () => void;
};

export type EquipProps = PurchaseProps & {
  isEquipped: boolean;
  onEquip: () => void;
};

export type InventoryProps = PurchaseProps & {
  placedCount: number;
  storedCount: number;
  availabilityLabel?: string;
  onPlace: () => void;
  onRemove: () => void;
};

type Product = { name: string };
type EquipItem = EquipProps & Product & (
  | { kind: 'Room'; source?: number; description: string }
  | { kind: 'Skin'; source: number }
  | { kind: 'Bed'; source?: number; onRemove: () => void }
);
type InventoryItem = InventoryProps & Product & { kind: 'Toy' | 'Decoration'; children: ReactNode };
type Item = EquipItem | InventoryItem;

function Action({ variant, disabled, centered, onPress, label, children }: {
  variant: 'buy' | 'secondary' | 'equip' | 'equipped' | 'remove' | 'removeBed';
  disabled?: boolean;
  centered?: boolean;
  onPress: () => void;
  label: string;
  children: string;
}) {
  const muted = variant === 'equipped';
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [
        styles.actionBtn, styles[variant],
        disabled && !muted && styles.actionDisabled,
        pressed && !disabled && styles.actionPressed,
      ]}>
      <Text style={[
        styles.actionText, centered && styles.centered,
        muted && styles.actionTextMuted,
        (variant === 'remove' || variant === 'secondary') && styles.darkText,
        variant === 'removeBed' && styles.removeBedText,
      ]}>{children}</Text>
    </Pressable>
  );
}

function BuyButton({ item }: { item: Item }) {
  const { t } = useTranslation();
  const { price, kind, isOwned, canAfford, onBuy } = item;
  if (price.kind === 'iap') {
    return <View style={[styles.actionBtn, styles.actionDisabled]}>
      <Text style={[styles.actionText, styles.actionTextMuted]}>{t('store.comingSoon')}</Text>
    </View>;
  }

  const inventory = kind === 'Toy' || kind === 'Decoration';
  const name = inventory ? item.name.replace(/\n/g, ' ') : item.name;
  const cost = price.kind === 'coins' ? price.amount : 0;
  const suffix = kind === 'Room' ? '' : kind;
  let label: string;
  let text: string;
  if (isOwned) {
    label = t(`store.a11yBuyAnother${suffix}`, { name, cost });
    text = price.kind === 'free' ? t('store.claimAnother') : t('store.buyAnotherFor', { cost });
  } else if (price.kind === 'free') {
    label = kind === 'Skin' ? t('store.a11yBuySkin', { name, cost }) : t(`store.a11yClaim${suffix}`, { name });
    text = t('store.free');
  } else {
    label = t(`store.a11yBuy${suffix}`, { name, cost });
    text = t('store.buyFor', { cost });
  }
  return <Action variant={inventory && item.storedCount > 0 ? 'secondary' : 'buy'} centered={inventory}
    onPress={onBuy} disabled={(price.kind === 'coins' || kind === 'Skin') && !canAfford} label={label}>
    {text}
  </Action>;
}

function OwnedAction({ item }: { item: EquipItem }) {
  const { t } = useTranslation();
  const { kind, name, isEquipped, onEquip } = item;
  if (kind === 'Bed') {
    if (isEquipped) return (
      <Action variant="removeBed" onPress={item.onRemove} label={t('store.a11yRemoveBed', { name })}>
        {t('home.putAway')}
      </Action>
    );
    return <Action variant="equip" onPress={onEquip} label={t('home.placeStoredItem', { name })}>
      {t('store.placeSpare')}
    </Action>;
  }
  return <Action variant={isEquipped ? 'equipped' : 'equip'} onPress={onEquip}
    disabled={isEquipped} label={t(kind === 'Skin' ? 'store.a11yEquipSkin' : 'store.a11yEquip', { name })}>
    {isEquipped ? t('store.equipped') : t('store.equip')}
  </Action>;
}

export function EquipCard(item: EquipItem) {
  const { t } = useTranslation();
  const { kind, source, name, isOwned, isEquipped, onPreview, price } = item;
  return (
    <View style={[styles.card, isEquipped && styles.cardEquipped]}>
      <Pressable style={[styles.previewWrap, kind === 'Bed' && styles.itemPreview, kind === 'Skin' && styles.skinPreview]}
        onPress={onPreview} accessibilityRole="button" accessibilityLabel={t('store.previewItem', { name })}>
        {kind === 'Skin' ? (
          <Image source={source} contentFit="contain" cachePolicy="memory-disk" style={styles.skinImage} />
        ) : kind === 'Room' || source ? (
          <Image source={source} style={styles.preview} contentFit={kind === 'Room' ? 'cover' : 'contain'}
            cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
        ) : null}
        {kind === 'Bed' && <FurnitureColorBadge/>}
        {isEquipped && <View style={styles.equippedBadge}>
          <Text style={styles.equippedBadgeText}>{t('store.equipped')}</Text>
        </View>}
      </Pressable>
      <Text style={styles.title}>{name}</Text>
      {kind === 'Room' && <Text style={styles.description}>{item.description}</Text>}
      {!isOwned && <StorePromotion price={price} />}
      {isOwned ? <OwnedAction item={item} /> : <BuyButton item={item} />}
    </View>
  );
}

export function InventoryCard(item: InventoryItem) {
  const { t } = useTranslation();
  const { kind, placedCount, storedCount, availabilityLabel, onPreview, onPlace, onRemove } = item;
  const name = item.name.replace(/\n/g, ' ');
  return (
    <View style={[styles.card, placedCount > 0 && styles.cardEquipped]}>
      <Pressable style={[styles.previewWrap, styles.itemPreview]} onPress={onPreview} accessibilityRole="button"
        accessibilityLabel={t('store.previewItem', { name: kind === 'Toy' ? item.name : name })}>
        {item.children}
      </Pressable>
      <View style={styles.titleWrap}>
        <Text style={[styles.title, styles.inventoryTitle]}>{item.name}</Text>
      </View>
      {!!availabilityLabel && <Text style={styles.availability}>{availabilityLabel}</Text>}
      <StorePromotion price={item.price} />
      <View style={styles.actions}>
        {storedCount > 0 && <Action variant="equip" centered onPress={onPlace} label={t(`store.a11yPlace${kind}`, { name })}>
          {t('store.placeSpare')}
        </Action>}
        <BuyButton item={item} />
        {placedCount > 0 && <Action variant="remove" onPress={onRemove} label={t(`store.a11yRemove${kind}`, { name })}>
          {t('home.putAway')}
        </Action>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "48%",
    backgroundColor: GameColors.card,
    borderRadius: StoreCardLayout.radius,
    borderWidth: StoreCardLayout.borderWidth,
    borderColor: GameColors.cardBorder,
    padding: StoreCardLayout.padding,
    gap: moderateScale(8),
  },
  cardEquipped: {
    borderColor: GameColors.secondary,
  },
  previewWrap: {
    aspectRatio: 1,
    borderRadius: StoreCardLayout.innerRadius,
    overflow: "hidden",
    backgroundColor: "#E8D8C8",
    position: "relative",
  },
  preview: {
    width: "100%",
    height: "100%",
  },
  equippedBadge: {
    position: "absolute",
    top: moderateScale(6),
    right: moderateScale(6),
    backgroundColor: "#23766F",
    borderRadius: moderateScale(8),
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(3),
  },
  equippedBadgeText: {
    fontSize: moderateScale(11),
    fontWeight: "700",
    color: "#FFFFFF",
  },
  title: {
    fontSize: moderateScale(15),
    fontWeight: "700",
    color: GameColors.text,
    textAlign: "center",
  },
  description: {
    fontSize: moderateScale(12),
    lineHeight: moderateScale(17),
    minHeight: moderateScale(34),
    color: GameColors.textMuted,
    textAlign: "center",
  },
  actionBtn: {
    minHeight: moderateScale(48),
    borderRadius: StoreCardLayout.innerRadius,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: moderateScale(8),
  },
  buy: {
    backgroundColor: GameColors.primary,
  },
  equip: {
    backgroundColor: "#23766F",
  },
  equipped: {
    backgroundColor: GameColors.background,
    borderWidth: 2,
    borderColor: GameColors.cardBorder,
  },
  actionDisabled: {
    opacity: 0.55,
  },
  actionPressed: {
    opacity: 0.85,
  },
  actionText: {
    fontSize: moderateScale(14),
    fontWeight: "700",
    color: "#FFFFFF",
  },
  actionTextMuted: { color: GameColors.textMuted },
  darkText: { color: GameColors.text },
  centered: { textAlign: 'center' },
  removeBedText: { color: GameColors.primary },
  removeBed: { backgroundColor: GameColors.background, borderWidth: 2, borderColor: GameColors.primary },
  remove: { backgroundColor: GameColors.background, borderWidth: 2, borderColor: GameColors.cardBorder },
  secondary: { backgroundColor: GameColors.background },
  itemPreview: { alignItems: 'center', justifyContent: 'center', padding: moderateScale(8) },
  skinPreview: { alignItems: 'center', justifyContent: 'center', paddingBottom: moderateScale(4) },
  skinImage: { width: moderateScale(72), height: moderateScale(72) },
  titleWrap: { minHeight: moderateScale(48), justifyContent: 'center' },
  inventoryTitle: { lineHeight: moderateScale(20) },
  availability: { color: GameColors.textMuted, textAlign: 'center', fontSize: moderateScale(13) },
  actions: { gap: moderateScale(6) },
});
