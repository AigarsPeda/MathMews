import { Canvas, Circle, Fill, Group, LinearGradient, vec } from '@shopify/react-native-skia';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { PuzzleText } from '@/components/puzzle/PuzzleText';
import { Ink, PuzzleColors, Quantity } from '@/constants/puzzle-theme';
const { teal, amber } = Quantity;
const paper = PuzzleColors.card;
const cat = require('@/assets/3d/cat-splash.png');

export function Host({ size }: { size?: number }) {
  const portrait = <View style={styles.portrait}><Image source={cat} style={styles.head} accessible={false} /></View>;
  return size ? <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ transform: [{ scale: size / 46 }] }}>{portrait}</View>
  </View> : portrait;
}

// This translucent shader overlays the existing proof paths, retaining their
// animated masks and the exact boundary between a guess and the correct part.
export function Glaze({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  return <LinearGradient start={vec(x, y)} end={vec(x + width * .7, y + height)} mode={width === 0 ? 'repeat' : 'clamp'}
    colors={['#ffffffaa', '#ffffff00', '#ffffff00', '#25345a40']} positions={[0, .35, .59, 1]} />;
}

export function ClockFace() {
  return <Group>
    <Circle cx={120} cy={123} r={116} color={teal.edge} />
    <Circle cx={120} cy={118} r={116} color={teal.fill} />
    <Circle cx={120} cy={120} r={102} color={teal.soft} />
  </Group>;
}

export function Dial() {
  return <Canvas style={StyleSheet.absoluteFill} pointerEvents="none"><ClockFace /></Canvas>;
}

// Reflections stay fixed on the jug. The original, calibrated surface of
// the water is still the only horizontal boundary inside the vessel.
export function Glass({ width }: { width: number }) {
  return <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
    <Fill opacity={.17}>
      <LinearGradient start={vec(0, 0)} end={vec(width, 0)}
        colors={[teal.edge, paper, teal.light, teal.light, teal.edge]} positions={[0, .16, .43, .76, 1]} />
    </Fill>
    <Fill opacity={.35}>
      <LinearGradient start={vec(0, 0)} end={vec(width, 0)}
        colors={[teal.soft + '00', paper, paper, teal.soft + '00']} positions={[.075, .085, .135, .15]} />
    </Fill>
  </Canvas>;
}

export function Handle({ left, top, height }: { left: number; top: number; height: number }) {
  return <View pointerEvents="none" style={[styles.handle, { left, top, height }]}>
    <View style={styles.opening} />
  </View>;
}

export function Coin({ value, size, label }: { value: number; size: number; label?: string }) {
  const h = value < 100 ? amber : teal;
  return <View style={[styles.coin, { width: size, height: size }]}>
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Group transform={[{ scale: size / 72 }]}>
        <Circle cx={36} cy={37} r={35} color={h.edge} />
        <Circle cx={36} cy={34} r={34}>
          <LinearGradient start={vec(21, 0)} end={vec(57, 68)} colors={[h.light, h.fill, h.light, h.fill]} />
        </Circle>
        <Circle cx={36} cy={34} r={26}>
          <LinearGradient start={vec(36, 8)} end={vec(36, 63)} colors={[h.light, h.soft]} />
        </Circle>
        {Array.from({ length: 28 }, (_, i) => <Circle key={i} cx={36 + 30 * Math.cos(i * Math.PI / 14)}
          cy={34 + 30 * Math.sin(i * Math.PI / 14)} r={1.4} color={h.soft} />)}
      </Group>
    </Canvas>
    <PuzzleText numberOfLines={1} adjustsFontSizeToFit style={[styles.value, { fontSize: size * (size < 48 ? .41 : .37) }]}>
      {label ?? (value >= 100 ? `€${value / 100}` : `${value} c`)}
    </PuzzleText>
  </View>;
}

const styles = StyleSheet.create({
  portrait: { width: 44, height: 46, overflow: 'hidden', borderRadius: 22 },
  head: { position: 'absolute', width: 94, height: 94, left: -17, top: -15, transform: [{ scaleX: -1 }, { translateX: 16 }] },
  handle: { position: 'absolute', width: 45, borderRadius: 18, backgroundColor: teal.edge, padding: 9, paddingLeft: 0 },
  opening: { flex: 1, backgroundColor: paper, borderRadius: 9 },
  coin: { justifyContent: 'center', alignItems: 'center' },
  value: { color: Ink.text, fontWeight: '900', maxWidth: '68%', marginBottom: 4, textAlign: 'center' },
});
