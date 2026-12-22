import { Bottle } from '@/components/puzzle/art/instruments';
import { finishes } from '@/components/puzzle/art/finishes';
/** One flat bottle drawing shared by the ratio table and its reveal. */
import { Quantity, Shape } from '@/constants/puzzle-theme';
import { StyleSheet, View } from 'react-native';

/** Drawn on a 24 × 48 box. */
export const BOTTLE_W = 24;
export const BOTTLE_H = 48;

/** One native silhouette per bottle keeps both groups painted when their fill changes. */
export function BottleRow({ count, size = 96, submittedFraction }: { count: number; size?: number; submittedFraction?: number }) {
  const width = size * BOTTLE_W / BOTTLE_H;
  return <View accessible={false} style={styles.row}>
    {Array.from({ length: count }, (_, i) => <View key={i} style={[styles.bottle, { height: size, width }]}>
      <View style={[styles.cap, { backgroundColor: Quantity.teal.edge }, finishes.rod, { width: width * .58, height: size * .16 }]} />
      <View style={[styles.neck, { width: width * .44, height: size * .11 }]} />
      <View style={[styles.body, finishes.bottle, { width, borderTopLeftRadius: width * .4, borderTopRightRadius: width * .4 }]}>
        {submittedFraction === undefined && <Bottle width={width} height={size * .73} />}
        {submittedFraction !== undefined && <View style={[styles.liquid, {
          height: `${100 * (submittedFraction <= 1 ? 1 - submittedFraction : 1 - 1 / submittedFraction)}%`,
          backgroundColor: Quantity.amber.fill,
        }]} />}
      </View>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: Shape.space.seam },
  bottle: { alignItems: 'center' },
  cap: { backgroundColor: Quantity.teal.fill, borderRadius: 3 },
  neck: { backgroundColor: Quantity.teal.fill },
  liquid: { width: '100%' },
  body: { flex: 1, overflow: 'hidden', backgroundColor: Quantity.teal.fill, borderRadius: 4 },
});
