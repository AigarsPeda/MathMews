import { Ink, Quantity, Radius } from '@/constants/puzzle-theme';
import type { Puzzle } from '@/types/puzzle';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { PuzzleText as Text } from './PuzzleText';

export function SplitRectangle({ model }: { model: NonNullable<Puzzle['splitRectangle']> }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const { first, second, height } = model;
  const subtract = second < 0;
  const rest = Math.abs(second);
  const totalWidth = subtract ? first : first + second;
  const boardWidth = Math.min(300, width * 0.68);
  // Small multiplication boards can show every unit and still keep both factors legible.
  if (!subtract && totalWidth <= 12) {
    const unit = Math.min(boardWidth / totalWidth, 168 / height);
    return <View style={styles.diagram} accessible accessibilityRole="image"
      accessibilityLabel={t('splitRectangle.add', { first, second, height })}>
      <View>
        <View style={[styles.row, styles.labels, { gap: 0 }]}>
          {[first, second].map((n, i) => <Text key={i} style={[styles.number, { width: unit * n }]}>{n}</Text>)}
        </View>
        <View style={styles.row}>
          <Text style={[styles.number, styles.side]}>{height}</Text>
          <View style={{ width: totalWidth * unit, height: height * unit, backgroundColor: Quantity.teal.light }}>
            <View style={{ marginLeft: first * unit, flex: 1, backgroundColor: Quantity.violet.light }} />
            {Array.from({ length: totalWidth - 1 }, (_, x) => <View key={x} style={{ position: 'absolute', top: 0, bottom: 0, width: 1, left: (x + 1) * unit, backgroundColor: Ink.text }} />)}
            {Array.from({ length: height - 1 }, (_, y) => <View key={y} style={{ position: 'absolute', left: 0, right: 0, height: 1, top: (y + 1) * unit, backgroundColor: Ink.text }} />)}
          </View>
        </View>
      </View>
    </View>;
  }
  const secondWidth = Math.max(48, boardWidth * rest / totalWidth);
  const firstWidth = boardWidth - secondWidth - 4;
  const boardHeight = Math.max(48, Math.min(136, boardWidth * height / totalWidth));
  return <View style={styles.diagram} accessible accessibilityRole="image"
    accessibilityLabel={t(subtract ? 'splitRectangle.subtract' : 'splitRectangle.add', { first, second: rest, height })}>
    <View>
      <View style={[styles.row, styles.labels]}>
        <Text style={[styles.number, { width: subtract ? boardWidth : firstWidth }]}>{first}</Text>
        {!subtract && <Text style={[styles.number, { width: secondWidth }]}>{second}</Text>}
      </View>
      <View style={[styles.row, { height: boardHeight }]}>
        <Text style={[styles.number, styles.side]}>{height}</Text>
        <View style={[styles.part, { width: firstWidth, backgroundColor: Quantity.teal.fill }]} />
        <View style={[styles.part, { width: secondWidth, backgroundColor: subtract ? Ink.tray : Quantity.violet.fill }]}>
          {subtract && <Text style={styles.number}>−{rest}</Text>}
        </View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  diagram: { alignItems: 'center', paddingLeft: 32, paddingVertical: 12 },
  row: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  labels: { marginBottom: 4 },
  number: { fontSize: 24, fontWeight: '800', color: Ink.text, textAlign: 'center' },
  side: { position: 'absolute', right: '100%', marginRight: 4, minWidth: 32 },
  part: { height: '100%', justifyContent: 'center', borderRadius: Radius.piece },
});
