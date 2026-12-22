import { Host } from '../art/details';
import { icons, type DiagramIconName, type DiagramIconTone } from '../art/icons';
import { Canvas, Group, type SkSize } from '@shopify/react-native-skia';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

export type { DiagramIconName, DiagramIconTone, ShopItem } from '../art/icons';

export function DiagramIcon({ name, size, tone = 'primary', style, onSize }: {
  name: DiagramIconName; size: number; tone?: DiagramIconTone; style?: StyleProp<ViewStyle>;
  onSize?: SharedValue<SkSize>;
}) {
  if (name === 'cat') return <View style={style} pointerEvents="none" accessible={false}><Host size={size} /></View>;
  const Illustration = icons[name];
  return <Canvas onSize={onSize} accessible={false} pointerEvents="none" style={[{ width: size, height: size }, style]}>
    <Group transform={[{ scale: size / 64 }]}>
      <Illustration tone={tone} />
    </Group>
  </Canvas>;
}
