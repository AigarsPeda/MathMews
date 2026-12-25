import { PuzzleText } from '@/components/puzzle/PuzzleText';
import { Ink } from '@/constants/puzzle-theme';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, type TextProps } from 'react-native';

export const denseSpacing = { label: 8, mark: 4, loosePiece: 4 } as const;
type LabelRole = 'axis' | 'value' | 'title' | 'readout' | 'sequence';

/** Pass one localized quantity, including its unit and any digit grouping. */
export function valueToken(quantity: string) {
  return quantity.trim().replace(/\s+/gu, '\u00a0');
}

/** Use the same role for the native probe and its visible label. */
export function DenseLabel({ role, children, ...props }: Omit<TextProps, 'style' | 'role'> & { role: LabelRole }) {
  return <PuzzleText {...props} numberOfLines={1} style={styles[role]}>{children}</PuzzleText>;
}

/** Mount probe once inside the stage; ready means every localized string has a native layout. */
export function useMeasuredLabels(labels: readonly string[], role: LabelRole) {
  const { fontScale, height } = useWindowDimensions();
  const strings = [...new Set(labels)];
  const key = JSON.stringify([role, fontScale, strings]);
  type Bounds = { width: number; height: number };
  const [cache, setCache] = useState<{ key: string; sizes: Record<number, Bounds> }>({ key: '', sizes: {} });
  const bounds = cache.key === key ? Object.values(cache.sizes) : [];
  const probe = <ScrollView key={key} horizontal scrollEnabled={false} pointerEvents="none" accessible={false}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.probe, { height }]}
    contentContainerStyle={styles.samples}>
    {strings.map((label, i) => <DenseLabel key={label} role={role} onLayout={({ nativeEvent: { layout } }) => {
      const width = Math.ceil(layout.width), height = Math.ceil(layout.height);
      setCache(previous => {
        const sizes = previous.key === key ? previous.sizes : {};
        if (sizes[i]?.width === width && sizes[i]?.height === height) return previous;
        return { key, sizes: { ...sizes, [i]: { width, height } } };
      });
    }}>{label}</DenseLabel>)}
  </ScrollView>;
  return { probe, ready: bounds.length === strings.length,
    width: Math.max(0, ...bounds.map(b => b.width)), height: Math.max(0, ...bounds.map(b => b.height)) };
}

/** Compare the available dimension of one unit to this floor after trying reflow. */
export function countabilityFloor(kind: 'cell' | 'illustration', accessibilitySize: boolean, moving = false) {
  if (kind === 'illustration' || accessibilitySize) return 24;
  return moving ? 20 : 18;
}

const styles = StyleSheet.create({
  axis: { color: Ink.soft, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  value: { color: Ink.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  // Mat headings (Tenths / Hundredths): 18 pt, like the place-value mats (wave 12).
  title: { color: Ink.text, fontSize: 18, fontWeight: '800' },
  sequence: { color: Ink.text, fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  readout: { color: Ink.text, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  probe: { position: 'absolute', top: 0, left: 0, width: '100%', opacity: 0 },
  samples: { flexDirection: 'row', alignItems: 'flex-start' },
});
