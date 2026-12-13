import { View } from 'react-native';

/** The progress badge and the scale share this print on a 24-unit grid. */
export function PawMark({ size, color }: { size: number; color: string }) {
  const u = size / 24;
  const blob = (cx: number, cy: number, rx: number, ry: number) =>
    ({ left: (cx - rx) * u, top: (cy - ry) * u, width: rx * 2 * u, height: ry * 2 * u, borderRadius: Math.max(rx, ry) * u });
  return <View style={{ width: size, height: size }} accessible={false} pointerEvents="none">
    {[blob(12, 16, 6.2, 5.2), blob(5, 9.5, 2.3, 2.9), blob(9.3, 5.4, 2.3, 3), blob(14.7, 5.4, 2.3, 3), blob(19, 9.5, 2.3, 2.9)]
      .map((shape, index) => <View key={index} style={[{ position: 'absolute', backgroundColor: color }, shape]} />)}
  </View>;
}
