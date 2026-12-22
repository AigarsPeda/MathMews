import { Canvas, Circle, Group, Path, RoundedRect } from '@shopify/react-native-skia';
import { PuzzleText } from '@/components/puzzle/PuzzleText';
import { finishes } from './finishes';
import { View, StyleSheet } from 'react-native';
import { PuzzleColors, Quantity } from '@/constants/puzzle-theme';

const { teal, violet } = Quantity;

export function Bottle({ width, height }: { width: number; height: number }) {
  return <Canvas pointerEvents="none" style={[styles.label, { top: (height - width) / 2, width, height: width }]}>
    <Group transform={[{ scale: width / 48 }]}>
      <RoundedRect x={0} y={7} width={48} height={34} r={0} color={teal.edge} />
      <Path path="M0 29 Q13 20 24 26 T48 23 V41 H0Z" color={teal.fill} opacity={.55} />
      <Path path="M24 12 C22 17 15 23 15 28 A9 9 0 0 0 33 28 C33 23 26 17 24 12" color={PuzzleColors.card} />
      <Path path="M19 28 Q20 32 23 32" color={teal.light} style="stroke" strokeWidth={3} strokeCap="round" />
    </Group>
  </Canvas>;
}

export function Machine() {
  return <Canvas style={styles.drive} pointerEvents="none">
    <Path path="M5 22 H74 M68 15 L75 22 L68 29" color={teal.edge} style="stroke" strokeWidth={4} strokeJoin="round" strokeCap="round" />
    <Group transform={[{ translateX: 38 }, { translateY: 22 }]}>
      {Array.from({ length: 8 }, (_, i) => <RoundedRect key={i} x={-4} y={-21} width={8} height={10} r={2}
        color={violet.fill} transform={[{ rotate: i * Math.PI / 4 }]} />)}
      <Circle r={16} color={violet.fill} />
      <Circle r={10} color={violet.edge} />
      <Circle r={7} color={violet.soft} />
    </Group>
  </Canvas>;
}

export function Note({ label }: { label: string }) {
  return <View style={[styles.note, finishes.piece]}>
    <View style={styles.band} />
    <View style={styles.centre}>
      <PuzzleText numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>{label}</PuzzleText>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  note: { width: 70, height: 36, borderRadius: 5, borderWidth: 2, borderColor: violet.edge,
    alignItems: 'center', justifyContent: 'center', backgroundColor: violet.light },
  band: { position: 'absolute', top: 0, bottom: 0, right: 6, width: 5, backgroundColor: violet.edge, opacity: .6 },
  centre: { backgroundColor: violet.soft, borderRadius: 16, paddingHorizontal: 3, maxWidth: 48 },
  amount: { color: violet.edge, fontSize: 20, fontWeight: '900' },
  label: { position: 'absolute' },
  drive: { position: 'absolute', top: '50%', marginTop: -22, left: '50%', marginLeft: -40, width: 80, height: 44 },
});
