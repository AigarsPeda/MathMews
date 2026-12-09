import { Canvas, Group, RoundedRect, useCanvasRef } from '@shopify/react-native-skia';
import { useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ink, Quantity } from '@/constants/puzzle-theme';
import { comparisonLayout, quantityEquation, type ComparisonTask } from '@/utils/quantity-task-scene';
import { DiagramGlyph } from '../kit/DiagramIcon';
import { RevealSurface } from '../kit/RevealSurface';
import { useRevealBeats } from '../kit/useRevealBeats';
import { QuantityEquation } from './QuantityEquation';
import { QuantityStage } from './QuantityStage';
import { canSnapshotCanvas, useModelPaint } from './useModelPaint';
import { useProofAnnouncement } from './useProofAnnouncement';

export function ComparisonBoard({model, running, showExpression, onSolutionShown}: {
  model: ComparisonTask; running: boolean; showExpression: boolean; onSolutionShown?: () => void;
}) {
  const {t} = useTranslation();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const layout = comparisonLayout(model, width || screen.width - 52, Math.ceil(26 * screen.fontScale));
  const [larger, smaller] = layout.counts;
  const owners = model.left >= model.right ? model.owners : model.owners?.slice().reverse();
  const labels = owners?.map(owner => t('objectScenes.' + owner));
  const description = t('objectScenes.compareReady', {larger, smaller, objects: t('taskObjects.' + (model.object ?? 'star')),
    top: labels?.[0] ?? t('objectScenes.topRow'), bottom: labels?.[1] ?? t('objectScenes.bottomRow')});
  const canvas = useCanvasRef();
  const beats = useRevealBeats(running ? width ? 1 : null : 0, {awaitInitialPaint: running && canSnapshotCanvas,
    minTotal: 0, onDone: onSolutionShown});
  useModelPaint(!!width, running ? beats : undefined, canvas);
  const equation = quantityEquation(model, 1, undefined, true);
  useProofAnnouncement(beats, beats.settled ? equation : description, running);
  const id = running ? 'play-proof-model' : 'play-entry-model';
  const body = <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <QuantityStage model="compare" locked={running}>
      <View accessible accessibilityRole="image" accessibilityLabel={description} nativeID={id} testID={id}
        style={{alignSelf: 'center', width: layout.width, height: layout.height}}>
        <Canvas ref={canvas} accessible={false} style={{width: layout.width, height: layout.height}}>
          <RoundedRect x={smaller * layout.pitch} y={layout.label} width={(larger - smaller) * layout.pitch}
            height={layout.pitch} r={8} color={running && beats.landed ? Quantity.amber.light : Quantity.amber.soft} />
          {layout.pieces.map(({from, size}, index) => <Group key={index} transform={[
            {translateX: from.x - size / 2}, {translateY: from.y - size / 2}, {scale: size / 64},
          ]}><DiagramGlyph name={model.object ?? 'star'} displaySize={size} /></Group>)}
        </Canvas>
        {labels?.map((name, row) => <Text key={row} style={{position: 'absolute', top: row * layout.rowHeight,
          color: Ink.text, fontSize: 18, fontWeight: '700'}}>{name}</Text>)}
      </View>
    </QuantityStage>
    {running && showExpression && <QuantityEquation text={equation} settled={beats.settled} />}
  </View>;
  return running ? <RevealSurface beats={beats}>{body}</RevealSurface> : body;
}
