import { finishes } from '@/components/puzzle/art/finishes';
import { StyleSheet, View } from 'react-native';
import { Quantity, Stroke } from '@/constants/puzzle-theme';

export type FullnessModel = {
  vessel: 'glass' | 'bowl';
  liquid: 'juice' | 'milk';
  levels: (0 | 0.5 | 1)[];
  label: string;
};

export function FullnessPicture({ model }: { model: FullnessModel }) {
  const bowl = model.vessel === 'bowl';
  return <View style={styles.scene} accessible accessibilityRole="image" accessibilityLabel={model.label}>
    <View style={styles.vessels}>
      {model.levels.map((level, index) => <View key={index} style={[styles.vessel, bowl ? styles.bowl : styles.glass]}>
        {level > 0 && <View style={[styles.liquid, { height: level === 1 ? '100%' : '50%',
          backgroundColor: model.liquid === 'milk' ? '#FFF4D6' : Quantity.amber.fill }]} />}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, finishes.bottle]} />
      </View>)}
    </View>
    <View style={styles.surface} />
  </View>;
}

const styles = StyleSheet.create({
  scene: { alignSelf: 'center', alignItems: 'stretch', paddingVertical: 12 },
  vessels: { flexDirection: 'row', gap: 18, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 16 },
  vessel: { backgroundColor: Quantity.teal.soft, borderWidth: 3, borderTopWidth: 5, borderColor: Quantity.teal.edge,
    overflow: 'hidden', justifyContent: 'flex-end' },
  glass: { width: 56, height: 85, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 },
  bowl: { width: 124, height: 54, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 45, borderBottomRightRadius: 45 },
  surface: { height: 7, borderRadius: 5, backgroundColor: Quantity.teal.light },
  liquid: { width: '100%', borderTopWidth: Stroke.outline, borderColor: Quantity.amber.edge },
});
