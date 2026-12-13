import { StyleSheet, View } from 'react-native';
import { FURNITURE_COLORS } from '@/utils/furniture-color';

export function FurnitureColorBadge() {
  return <View pointerEvents="none" style={styles.swatches}>
      {(['rose', 'honey', 'sage', 'sky'] as const).map(color =>
        <View key={color} style={[styles.dot, { backgroundColor: FURNITURE_COLORS[color] }]}/>)}
    </View>;
}

const styles = StyleSheet.create({
  swatches: { position: 'absolute', right: 4, bottom: 4, borderRadius: 12, padding: 3, paddingLeft: 6,
    backgroundColor: '#FFFFFFEF', flexDirection: 'row' },
  dot: { height: 14, width: 14, borderRadius: 7, marginLeft: -3, borderWidth: 1, borderColor: '#FFFFFF' },
});
