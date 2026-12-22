import { finishes } from '@/components/puzzle/art/finishes';
import { View } from 'react-native';
import { Quantity } from '@/constants/puzzle-theme';

export function LineDot({ palette = Quantity.teal }: { palette?: { fill: string; edge: string } }) {
  const disc = { position: 'absolute' as const, width: 28, height: 28, borderRadius: 14 };
  return <View style={{ width: 28, height: 31 }}>
    <View style={[disc, { top: 3, backgroundColor: palette.edge }]} />
    <View style={[disc, finishes.piece, { top: 0, backgroundColor: palette.fill }]} />
  </View>;
}

// Candidates arrive in priority order. Reserve their actual, edge-clamped boxes.
export function placeLineLabels(candidates: { n: number; center: number; width: number }[], modelWidth: number, rows = 2, gap = 8) {
  const lanes = Array.from({ length: rows }, () => [] as { left: number; right: number }[]);
  return candidates.flatMap(({ n, center, width }) => {
    width = Math.min(width, modelWidth);
    const left = Math.max(0, Math.min(modelWidth - width, center - width / 2));
    for (const [row, lane] of lanes.entries()) {
      if (lane.some(box => left + width + gap > box.left && left < box.right + gap)) continue;
      lane.push({ left, right: left + width });
      return [{ n, left, width, row }];
    }
    return [];
  });
}
