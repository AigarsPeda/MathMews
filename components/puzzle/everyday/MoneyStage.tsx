import { Coin } from '../art/details';
import { HelpProofContext } from '../kit/HelpProofContext';
import { useContext, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ink, Quantity } from '@/constants/puzzle-theme';
import { useLocale } from '@/contexts/LocaleProvider';
import { moneyWidth } from '@/utils/money-tape';
import { formatPriceTicket, type MoneyModel } from '@/utils/puzzle-money';
import { MoneyDiagramIcon } from '../MoneyCoin';
import { PuzzleText } from '../PuzzleText';

/** One column: every money row is exactly this wide and centred. */
export function useMoneyWidth() {
  return moneyWidth(useWindowDimensions().width);
}

export const MONEY_CARD_HEIGHT = 92;
export const MONEY_ZONE_HEIGHT = 60;
export const MONEY_LANE_HEIGHT = 32;
/** Picture help draws one model: the coins land on a taller tape, under a taller total band. */
export const HELP_ZONE_HEIGHT = 100;
export const HELP_LANE_HEIGHT = 48;
const CARD_GAP = 8;

type Card = { key: string; face: 'good' | 'wallet' | 'sale'; icon?: 'apple' | 'cookie' | 'book' | 'plant' | 'balloon' | 'cupcake' | 'bag'; tag: string; coin?: number };

/** Row A: the goods, then a sale card and a wallet when the story has them. All cards are alike. */
function shelfCards(model: MoneyModel, money: (n: number) => string, unknown: string, width: number): Card[] {
  const icon = model.items?.[0] ?? 'apple';
  if (model.task === 'unit') return Array.from({ length: model.quantities[0] }, (_, i) => ({ key: `u${i}`, face: 'good', icon, tag: unknown }));
  const itemCount = model.quantities.reduce((sum, quantity) => sum + quantity, 0);
  const showEach = model.task === 'total' && !model.coins && cardSize(itemCount + Number(model.discount > 0), width) >= 52;
  const goods = model.prices.flatMap((price, i) => Array.from({ length: showEach ? model.quantities[i] : 1 }, (_, copy): Card => ({
    key: `g${i}-${copy}`, face: 'good', icon: model.items?.[i] ?? 'apple', coin: model.coins ? price : undefined,
    tag: !showEach && model.quantities[i] > 1 ? `${model.quantities[i]} × ${money(price)}` : money(price),
  })));
  if (model.discount > 0) goods.push({ key: 'sale', face: 'sale', tag: `−${model.discount}%` });
  if (model.task === 'afford' || model.task === 'change') goods.push({ key: 'wallet', face: 'wallet', icon: 'bag', tag: money(model.paid) });
  return goods;
}

function cardSize(count: number, width: number) {
  return Math.min(104, Math.floor((width - CARD_GAP * (count - 1)) / count));
}

const singleDiscount = (model: MoneyModel, count: number) =>
  model.task === 'discount' && model.discount > 0 && count === 2;

/** A single reading order for the original price, reduction and new price.
 * The answer stays in its own control for keypad and judgement questions. */
function DiscountRow({ good, reduction, result }: { good: Card; reduction: string; result?: string }) {
  const amount = (text: string) => <PuzzleText numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}
    style={styles.discountText}>{text}</PuzzleText>;
  return <View style={styles.discountRow}>
    <View style={styles.discountCell}>
      {good.icon && <MoneyDiagramIcon name={good.icon} size={44} />}
      {amount(good.tag)}
    </View>
    <View style={styles.discountCell}>
      {result !== undefined && <Text allowFontScaling={false} style={styles.arrow}>→</Text>}
      {amount(reduction)}
    </View>
    {result !== undefined && <View style={styles.discountCell}>
      <MoneyDiagramIcon name="bag" size={44} />
      {amount(result)}
    </View>}
  </View>;
}

export function MoneyShelf({ model, unknown = '?', result }: { model: MoneyModel; unknown?: string; result?: string }) {
  const { locale } = useLocale();
  const width = useMoneyWidth();
  const money = (n: number) => formatPriceTicket(n, model.unit, locale);
  const cards = shelfCards(model, money, unknown, width);
  const size = cardSize(cards.length, width);
  if (singleDiscount(model, cards.length)) {
    return <View testID="money-shelf" accessible accessibilityRole="image"
      accessibilityLabel={result === undefined ? model.label : model.label + ' ' + result}>
      <DiscountRow good={cards[0]} reduction={cards[1].tag} result={result} />
    </View>;
  }
  return <View accessible accessibilityRole="image" accessibilityLabel={model.label} testID="money-shelf" style={styles.shelf}>
    {cards.map(card => <View key={card.key} style={[styles.card, { width: size }]}>
      {card.face === 'sale'
        ? <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={styles.tagText}>{card.tag}</Text>
        : card.coin !== undefined ? <Coin value={card.coin} size={Math.min(72, size - 8)} />
          : card.icon && <MoneyDiagramIcon name={card.icon} size={Math.min(40, size - 4)} />}
      {card.face !== 'sale' && card.coin === undefined && <PuzzleText numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={styles.price}>{card.tag}</PuzzleText>}
    </View>)}
  </View>;
}

/**
 * The label lane above the tape. Reserved even when empty. A whole-tape amount (teal) is ONE soft band exactly the tape's
 * width with its label centred, never a chip floating at the end; an amber over/under label stays a pill over the amber part.
 */
export function MoneyLane({ label, tone = 'teal', width }: { label?: string; tone?: 'teal' | 'amber'; width?: number }) {
  const help = useContext(HelpProofContext);
  // A band is exactly the width of what it measures: the whole tape, or `width` from its left edge.
  return <View style={[styles.lane, help && { height: HELP_LANE_HEIGHT }]}>
    {!!label && <View style={tone === 'teal' ? [styles.band, help && { height: HELP_LANE_HEIGHT }, width !== undefined && { alignSelf: 'flex-start', width }] : [styles.pill, { backgroundColor: Quantity[tone].light }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[styles.laneText, help && { fontSize: 30 }]}>{label}</Text>
    </View>}
  </View>;
}

/** The money row: the purse before Check, the tape after. Same size and place both times. */
export function MoneyZone({ children, padded = false }: { children?: ReactNode; padded?: boolean }) {
  const help = useContext(HelpProofContext);
  return <View style={[styles.zone, padded && styles.zonePadded, help && styles.helpZone]}>{children}</View>;
}

/** The child's answer before Check: one card, centred in the money row, "?" until a choice is picked. */
function MoneyPocket({ icon, label, size, low }: { icon: ComponentProps<typeof MoneyDiagramIcon>['name']; label: string; size: number; low: boolean }) {
  return <View style={[styles.card, { width: size }, low && styles.lowPocket]} testID="money-pocket" accessible accessibilityLabel={label}>
    <MoneyDiagramIcon name={icon} size={40} />
    <PuzzleText numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[styles.price, low && { flexShrink: 1 }]}>{label}</PuzzleText>
  </View>;
}

export function MoneyStage({ model, id, unknown, lane, zone, pocket }: {
  model: MoneyModel; id: string; unknown?: string; lane?: ReactNode; zone?: ReactNode; pocket?: { icon: ComponentProps<typeof MoneyDiagramIcon>['name']; label: string };
}) {
  const { locale } = useLocale();
  const width = useMoneyWidth();
  const help = useContext(HelpProofContext);
  const count = shelfCards(model, n => formatPriceTicket(n, model.unit, locale), '?', width).length;
  // A pack's price sits in the lane, so its pocket stays below that band instead of covering it.
  const labelled = model.task === 'unit';
  const inlineDiscount = singleDiscount(model, count) && !!pocket;
  const laneGap = labelled ? CARD_GAP : 4;
  const zoneTop = MONEY_LANE_HEIGHT + laneGap;
  return <View nativeID={id} testID={id} style={[styles.stage, { width }]}>
    {/* Picture help is one model: the coins land on the tape, so there is no shelf of coin cards above it. */}
    {!(help && zone !== undefined) && <MoneyShelf model={model} unknown={unknown} result={inlineDiscount ? pocket.label : undefined} />}
    {!inlineDiscount && (zone !== undefined || !!pocket || !!lane) && <View style={[{ gap: laneGap }, !!pocket && { height: zoneTop + MONEY_ZONE_HEIGHT }]}>
      {lane}{zone}
      {pocket && <View pointerEvents="none" style={[styles.pocketHolder, labelled && { top: zoneTop }]}>
        <MoneyPocket icon={pocket.icon} label={pocket.label} low={labelled} size={labelled ? 128 : cardSize(count, width)} />
      </View>}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  stage: { alignSelf: 'center', gap: 8, paddingVertical: 4 },
  shelf: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: CARD_GAP },
  card: { height: MONEY_CARD_HEIGHT, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: Ink.tray },
  price: { color: Ink.text, fontSize: 18, fontWeight: '800', maxWidth: '96%', fontVariant: ['tabular-nums'] },
  laneText: { fontSize: 20, fontWeight: '800', color: Ink.text, fontVariant: ['tabular-nums'] },
  tagText: { fontSize: 18, fontWeight: '800', color: Ink.text, fontVariant: ['tabular-nums'] },
  discountRow: { flexDirection: 'row', alignSelf: 'center', backgroundColor: Ink.tray, borderRadius: 16, padding: 8, maxWidth: '100%' },
  discountCell: { width: 100, flexShrink: 1, alignItems: 'center', justifyContent: 'center', minHeight: MONEY_CARD_HEIGHT, gap: 4 },
  discountText: { maxWidth: '98%', fontSize: 20, fontWeight: '800', color: Ink.text, fontVariant: ['tabular-nums'] },
  arrow: { fontSize: 34, lineHeight: 44, color: Ink.soft, textAlign: 'center' },
  pocketHolder: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' },
  lowPocket: { height: MONEY_ZONE_HEIGHT, flexDirection: 'row' },
  lane: { height: MONEY_LANE_HEIGHT, alignItems: 'flex-end', justifyContent: 'center' },
  band: { alignSelf: 'stretch', height: MONEY_LANE_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: Quantity.teal.soft },
  pill: { minWidth: 44, height: MONEY_LANE_HEIGHT, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  zone: { height: MONEY_ZONE_HEIGHT, borderRadius: 14, overflow: 'hidden', backgroundColor: Quantity.teal.soft },
  helpZone: { height: HELP_ZONE_HEIGHT, overflow: 'visible', backgroundColor: 'transparent' },
  zonePadded: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, overflow: 'visible' },
});
