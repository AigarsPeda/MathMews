import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ink, Shape } from '@/constants/puzzle-theme';
import { makeUpLayout, quantityEquation, type MakeUpTask } from '@/utils/quantity-task-scene';
import { PuzzleText as Text } from '../PuzzleText';
import { DiagramIcon } from '../kit/DiagramIcon';
import { UnknownWell } from '../kit/PuzzleKit';
import { RevealSurface } from '../kit/RevealSurface';
import { useRevealBeats } from '../kit/useRevealBeats';
import { QuantityStage } from './QuantityStage';
import { QuantityEquation } from './QuantityEquation';

// Lowest painted point on the 64-unit canvas for the missing-addend story objects.
const glyphBaseline: Partial<Record<MakeUpTask['object'], number>> = {
  ribbon: 54, star: 59, cookie: 59, mouse: 52, leaf: 59, plant: 58, book: 58, coin: 60,
};

export function MakeUpBoard({ model, running, showExpression, onSolutionShown }: {
  model: MakeUpTask; running: boolean; showExpression: boolean; onSolutionShown?: () => void;
}) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  const layout = makeUpLayout(model, width || undefined);
  const beats = useRevealBeats(running ? width ? layout.beats : null : 0, { reducedSteps: true, onDone: onSolutionShown });
  const filled = model.have + (running ? beats.landed : 0);
  const id = running ? 'play-proof-model' : 'play-entry-model';
  const body = <View onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <QuantityStage model="make_up" locked={running}>
      <View accessible accessibilityRole="image" accessibilityLabel={t('objectScenes.makeUpReady', {have: filled, target: model.target})}
        nativeID={id} testID={id} style={{alignSelf: 'center', width: layout.width, height: layout.height}}>
        {layout.trays.map(tray => <View key={tray.row} style={[styles.shelf, {top: tray.y, width: tray.width, height: tray.height}]} />)}
        {layout.pieces.map(({from, size}, index) => {
          const slot = {left: from.x - size / 2, top: from.y - size / 2, width: size, height: size};
          const inset = (size - Shape.lip) * (1 - (glyphBaseline[model.object] ?? 58) / 64);
          return index < filled ? <DiagramIcon key={index} name={model.object} size={size} style={[styles.slot, slot, {top: slot.top + inset - 1}]} />
            : <UnknownWell key={index} size="sm" label="" style={[styles.slot, styles.empty, slot]} />;
        })}
      </View>
    </QuantityStage>
    {showExpression && (running ? <QuantityEquation settled={beats.settled} text={quantityEquation(model, beats.landed, undefined, true)} />
      : <View style={styles.equation}><Text style={styles.number}>{model.have} +</Text><UnknownWell size="sm" /><Text style={styles.number}>= {model.target}</Text></View>)}
  </View>;
  return running ? <RevealSurface beats={beats}>{body}</RevealSurface> : body;
}

const styles = StyleSheet.create({
  shelf: {position: 'absolute', backgroundColor: Ink.guide, borderRadius: 2},
  slot: {position: 'absolute'},
  empty: {minWidth: 0, minHeight: 0, paddingHorizontal: 0},
  equation: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10},
  number: {fontSize: 22, fontWeight: '800', color: Ink.text},
});
