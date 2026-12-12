import { Shape } from '@/constants/puzzle-theme';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { PressFace } from './PressFace';

type Face = { width: number; height: number; fill: string; edge: string };

/** The measured face and its children stay fixed. The optional lip sits below it. */
export function RoundedTile({ width, height, fill, edge, interactive = false, pressed = false, children }: Face & {
  interactive?: boolean; pressed?: boolean; children?: ReactNode;
}) {
  const radius = Shape.tile(Math.min(width, height));
  const lipColor = fill === Shape.empty ? Shape.emptyLip : edge;
  return <View style={{ width, height: interactive ? height + Shape.lip : height }}>
    <PressFace fill={fill} edge={lipColor} radius={radius} raised pressed={interactive && pressed} borderWidth={0} />
    <View style={{ width, height: interactive ? height : Math.max(0, height - Shape.lip), alignItems: 'center', justifyContent: 'center' }}>{children}</View>
  </View>;
}

export { UnitRun, UnitRunGlyph, type UnitRunProps } from './UnitRun';
