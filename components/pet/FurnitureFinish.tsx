import { Image } from 'expo-image';
import { View } from 'react-native';
import masks from '@/constants/furniture-masks.json';
import { FURNITURE_COLORS, type FurnitureColor } from '@/utils/furniture-color';

const frames: Record<string, number> = masks.index;

/** Overlay the same painted faces as the native mesh, keeping the baked shadows. */
export function FurnitureFinish({ model, color, size, flipped }: {
  model: string; color: FurnitureColor; size: number; flipped?: boolean;
}) {
  const frame = frames[model];
  if (frame === undefined) return null;
  const atlas = {
    position: 'absolute' as const, width: masks.columns * size, height: masks.rows * size,
    left: -(frame % masks.columns) * size, top: -Math.floor(frame / masks.columns) * size,
  };
  return <View pointerEvents="none" style={{
    position: 'absolute', width: size, height: size, overflow: 'hidden',
    transform: flipped ? [{ scaleX: -1 }] : undefined,
  }}>
    <Image source={require('@/assets/3d/furniture-pigment.png')} style={atlas} accessible={false}
      contentFit="fill" tintColor={FURNITURE_COLORS[color]} />
    <Image source={require('@/assets/3d/furniture-lighting.png')} style={atlas} accessible={false} contentFit="fill" />
  </View>;
}
