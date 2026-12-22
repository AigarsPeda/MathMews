import { Canvas, Group } from '@shopify/react-native-skia';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { PuzzleText as Text } from '@/components/puzzle/PuzzleText';
import { useModelStage } from '@/components/puzzle/kit/ModelStage';
import type { RevealBeats } from '@/components/puzzle/kit/useRevealBeats';
import { Ink, Quantity, Radius, Shape } from '@/constants/puzzle-theme';
import { Book, Leaf } from './illustrations';

type Props = { statement: string; beats?: RevealBeats };
type ObjectName = 'book' | 'leaf';

function Counter({ object, second, index, count, columns, pairs, width, size, position }: {
  object: ObjectName; second: boolean; index: number; count: number; columns: number; pairs: number;
  width: number; size: number; position?: SharedValue<number>;
}) {
  const Icon = object === 'book' ? Book : Leaf;
  // Different arrangements make counting useful even when the totals match.
  const firstRow = Math.ceil(count / 2) + Number(second && count % 2 === 0);
  const lower = index >= firstRow;
  const inRow = lower ? count - firstRow : firstRow;
  const start = width / 2 + (index - (lower ? firstRow : 0) - (inRow - 1) / 2) * size;
  const gap = pairs < columns ? Math.min(20, width / 16) : 0;
  const pitch = Math.min(size, (width - gap) / columns);
  const end = width / 2 + (index - (columns - 1) / 2) * pitch + (index < pairs ? -gap : gap) / 2;
  // Move into separate columns first, then line up each pair without crossing.
  const transform = useDerivedValue(() => {
    const time = position?.get() ?? 0;
    const spread = Math.min(1, time);
    const merge = Math.max(0, time - 1);
    const side = size + (pitch - size) * spread;
    const y = size / 2 * (lower ? 1 : -1) * (1 - merge) + (second ? -1 : 1) * size * .32 * merge;
    return [
      { translateX: start + (end - start) * spread - side / 2 },
      { translateY: size + y - side / 2 },
      { scale: side / 64 },
    ];
  });
  return <Group transform={transform}><Icon tone={second ? 'secondary' : 'primary'} /></Group>;
}

function Collections({ object, statement, beats }: Props & { object: ObjectName }) {
  const { t } = useTranslation();
  const stage = useModelStage();
  const screen = useWindowDimensions();
  const counts = statement.split('=').map(Number);
  const columns = Math.max(...counts);
  const pairs = Math.min(...counts);
  const owners = object === 'book' ? ['anna', 'max'] : ['max', 'anna'];
  const width = Math.min(440, (stage.width || screen.width - 48) - 24);
  const reserved = 98 + 2 * Shape.space.group; // Both names, insets and gaps above the four rows.
  const size = Math.floor(Math.min(60, width / 5, Math.max(32, ((stage.height || 360) - reserved) / 4)));
  return <View style={styles.board}>
    {counts.map((count, row) => {
      const owner = t(`objectScenes.${owners[row]}`);
      return <View key={row} accessible accessibilityRole="image"
        accessibilityLabel={`${owner}. ${t(`taskObjects.${object}`)}: ${count}`}
        style={[styles.tray, row === 0 ? styles.first : styles.second]}>
        <Text style={styles.owner} maxFontSizeMultiplier={1.5}>{beats?.settled ? `${owner} · ${count}` : owner}</Text>
        <Canvas accessible={false} pointerEvents="none" style={{ width, height: 2 * size }}>
          {Array.from({ length: count }, (_, index) => <Counter key={index} object={object}
            second={row === 1} index={index} count={count} columns={columns} pairs={pairs} width={width}
            size={size} position={beats?.position} />)}
        </Canvas>
      </View>;
    })}
  </View>;
}

export function CompareBooks(props: Props) {
  return <Collections {...props} object="book" />;
}

export function CompareLeaves(props: Props) {
  return <Collections {...props} object="leaf" />;
}

const styles = StyleSheet.create({
  board: { alignSelf: 'center', gap: 12 },
  tray: { alignItems: 'center', borderRadius: Radius.tray, paddingVertical: 8, paddingHorizontal: 12, gap: Shape.space.group },
  first: { backgroundColor: Quantity.teal.soft },
  second: { backgroundColor: Quantity.violet.soft },
  owner: { fontWeight: '800', fontSize: 18, color: Ink.text },
});
