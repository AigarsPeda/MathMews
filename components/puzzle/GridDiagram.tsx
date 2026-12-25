import { HelpProofContext } from './kit/HelpProofContext';
import { ProofLine } from './help/helpKit';
import { MoveChips, VisitedFaces, moveChips } from './help/HelpGridMoves';
import { useModelStage } from './kit/ModelStage';
import { UnknownWell } from './kit/PuzzleKit';
import { GridPoint } from './GridPoint';
import { DiagramIcon } from './kit/DiagramIcon';
import { canSnapshotCanvas, useModelPaint } from './counting/useModelPaint';
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Canvas, Circle, Group, Line, Path, RoundedRect, Skia, useCanvasRef } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { useRevealBeats } from './kit/useRevealBeats';
import { Caption } from './kit/Focus';
import { DiagramSurface } from './everyday/DiagramSurface';
import { useTranslation } from 'react-i18next';
import { ProofMotion, PuzzleColors as C, Quantity, Shape } from '@/constants/puzzle-theme';

import { gridPose, gridSteps, type GridModel } from '@/utils/puzzle-grid';

const TOKEN_FACE = { fill: '#FFFFFF', edge: Quantity.teal.edge };
/** The move chips lane (52) and its gap sit under the board in picture help. */
const HELP_MOVE_LANE = 56;

export function GridDiagram({ model, onSolutionShown, instruction, cellCue, renderCells, attemptedCell, playback = false }: {
  model: GridModel; onSolutionShown?: () => void; instruction?: string; cellCue?: string; attemptedCell?: number; playback?: boolean;
  renderCells?: (layout: { pitch: number; pad: number }) => ReactNode;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const help = useContext(HelpProofContext);
  const stage = useModelStage();
  const canvas = useCanvasRef();
  const steps = gridSteps(model);
  const start = gridPose(model, 0);
  const n = model.size;
  const checked = playback || !!onSolutionShown || attemptedCell !== undefined;
  // Fill the width, but never more than the entry stage height (it already reserves the checked dock and
  // is kept through playback), so the board keeps one size in entry, proof and miss and never slides under the dock.
  // The miss dock (verdict, Watch again, Try again, Back to path) is about 32 pt taller than the reserved checked dock (plus a 12 pt clearance gap).
  const lane = (instruction ? 40 : 0) + (cellCue ? 32 : 0);
  const MISS_DOCK_EXTRA = 44;
  const fitHeight = stage.height > 0 ? stage.height - lane - 8 - MISS_DOCK_EXTRA : Infinity;
  const extent = Math.max(168, Math.min(width - 32, 560, help ? help.height - 8 - HELP_MOVE_LANE : fitHeight));
  const pitch = extent / n;
  const pad = 0;
  const board = extent;
  const centre = extent / 2;
  const solving = !!onSolutionShown;
  // A reflection first draws the matching distances to the mirror (one 240 ms beat), then flips in 300 ms.
  const pre = model.task === 'reflect' ? 1 : 0;
  const attempting = attemptedCell !== undefined;
  const count = solving ? steps + pre : 0;
  // Consensus tempo: 180 ms per square (one continuous slide), 240 ms per quarter-turn; the start is pinned for 120 ms.
  const beats = useRevealBeats(count, { awaitInitialPaint: solving && canSnapshotCanvas, easing: 'inOut', onDone: onSolutionShown, minTotal: 0, reducedSteps: true,
    lead: ProofMotion.lead + ProofMotion.beat[120],
    step: () => Math.min(820, 2400 / Math.max(1, steps + pre)),
    hold: landed => model.task === 'translate' && landed < count ? 0 : ProofMotion.repeatHold,
  });
  // Wait for the native destination letters to lay out at the same size as the canvas.
  const [laidOutExtent, setLaidOutExtent] = useState(0);
  useModelPaint(solving && laidOutExtent > 0 && Math.abs(laidOutExtent - extent) < 1, beats, canvas);
  const { position } = beats;
  const step = useDerivedValue(() => {
    const at = Math.max(0, position.value - pre);
    if (model.task !== 'rotate') return at;
    const whole = Math.floor(at);
    const time = 1 - Math.cbrt(1 - (at - whole));
    return whole + time * time * (3 - 2 * time);
  });
  const mirrorAcross = model.task === 'reflect' && model.axis === 'horizontal';
  // Even grids have a seam between two rows or columns. Keep the mirror
  // inside it so adjacent tokens and their raised edges stay clear.
  const betweenCells = n % 2 === 0;
  const mirrorWidth = betweenCells ? Shape.space.seam - 1 : 14;
  const mirrorColor = betweenCells ? Quantity.violet.fill : Quantity.violet.light;
  // Equal distances on either side of the mirror, drawn along the start row, or the start column for a horizontal mirror.
  const distances = useMemo(() => {
    const path = Skia.Path.Make();
    if (model.task !== 'reflect') return path;
    if (mirrorAcross) {
      const x = pad + pitch * start.x, half = Shape.lip / 2;
      path.moveTo(x, pad + pitch * start.y - half); path.lineTo(x, centre - half); path.lineTo(x, pad + pitch * (n - start.y) - half);
      return path;
    }
    const y = pad + pitch * start.y - Shape.lip / 2, mirrored = n - start.x;
    path.moveTo(pad + pitch * start.x, y); path.lineTo(centre, y); path.lineTo(pad + pitch * mirrored, y);
    return path;
  }, [model, mirrorAcross, pad, pitch, start.x, start.y, n, centre]);
  const measured = useDerivedValue(() => Math.min(1, Math.max(0, position.value)));
  const pose = useDerivedValue(() => gridPose(model, step.value));
  const pivot = { x: centre, y: centre - Shape.lip / 2 };
  const tip = useDerivedValue(() => ({
    x: pad + pitch * pose.value.x, y: pad + pitch * pose.value.y - Shape.lip / 2,
  }));
  const diameter = pitch - Shape.space.seam - Shape.lip;
  const tokenSize = Math.round(diameter * .72);
  const marker = useAnimatedStyle(() => ({ transform: [
    { translateX: pad + pitch * pose.value.x - diameter / 2 }, { translateY: pad + pitch * pose.value.y - (Shape.lip + diameter) / 2 },
    { rotate: `${pose.value.angle}rad` }, { scaleX: pose.value.scaleX }, { scaleY: pose.value.scaleY },
    { scale: 1 + .06 * Math.sin(Math.PI * Math.max(0, (step.value % 1 - .80) / .20)) },
  ] }));
  const trail = useMemo(() => {
    const path = Skia.Path.Make();
    const samples = model.task === 'rotate' ? steps * 24 : steps;
    for (let i = 0; i <= samples; i++) {
      const point = gridPose(model, steps * i / samples);
      const x = pad + pitch * point.x, y = pad + pitch * point.y - Shape.lip / 2;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    return path;
  }, [model, pad, pitch, steps]);
  const traced = useDerivedValue(() => model.task === 'reflect' ? (1 - (mirrorAcross ? pose.value.scaleY : pose.value.scaleX)) / 2 : step.value / steps);
  // A rotation that names its direction shows it as an arrow circling the pivot.
  // A turn the child must work out gets its arrow only once the answer is checked.
  const turnArrow = useMemo(() => model.task === 'rotate' && model.clockwise !== undefined && (!model.hideMove || checked)
    ? turnArrowPaths(centre, centre - Shape.lip / 2, Math.min(30, pitch * .32), model.clockwise) : null, [model, checked, centre, pitch]);

  const done = solving && beats.settled;
  const location = (cell: number) => t('everyday.gridLocation', { row: Math.floor((cell - 1) / n) + 1, column: (cell - 1) % n + 1 });
  return <DiagramSurface playing={solving} beats={beats}><View style={[styles.wrap, !help && styles.illustrated]}>
    {instruction && (model.task === 'translate'
      ? instruction === '?' ? <UnknownWell size="sm" /> : <View style={styles.moveChip}><Text style={styles.moveText}>{instruction}</Text></View>
      : <View accessibilityElementsHidden={checked} importantForAccessibility={checked ? 'no-hide-descendants' : 'auto'}
          style={[styles.instruction, checked && styles.hiddenInstruction]}><Caption>{instruction}</Caption></View>)}
    {cellCue && <View style={[styles.instruction, checked && styles.hiddenInstruction]} accessibilityElementsHidden={checked} importantForAccessibility={checked ? 'no-hide-descendants' : 'auto'}><Caption>{cellCue}</Caption></View>}
    <View collapsable={false} testID={checked ? "play-proof-model" : "play-entry-model"} nativeID={checked ? "play-proof-model" : "play-entry-model"} style={{ width: extent, height: extent }}
      onLayout={({ nativeEvent: { layout } }) => setLaidOutExtent(layout.width)}>
      <View accessible accessibilityRole="image" accessibilityLabel={model.label + ' ' + location(model.start)} style={StyleSheet.absoluteFill}>
      <View style={[styles.board, { top: pad, left: pad, width: board, height: board }]} />
      <Canvas ref={canvas} style={StyleSheet.absoluteFill}>
        {Array.from({ length: n * n }, (_, i) => {
          const inset = Shape.space.seam / 2;
          const face = { x: pad + i % n * pitch + inset, y: pad + Math.floor(i / n) * pitch + inset,
            width: pitch - 2 * inset, height: pitch - 2 * inset, r: Shape.tile(pitch) };
          return <Group key={i}>
            <RoundedRect {...face} color={Shape.emptyLip} />
            <RoundedRect {...face} height={Math.max(0, face.height - Shape.lip)} color={Quantity.teal.soft} />
          </Group>;
        })}
        <Group>
          {model.task === 'reflect' && (mirrorAcross
            ? <RoundedRect x={pad} y={centre - mirrorWidth / 2 - (betweenCells ? 0 : Shape.lip / 2)} width={board} height={mirrorWidth} r={mirrorWidth / 2} color={mirrorColor} />
            : <RoundedRect x={centre - mirrorWidth / 2} y={pad} width={mirrorWidth} height={board} r={mirrorWidth / 2} color={mirrorColor} />)}
          {/* friendly-ok: a soft radius band connects the rotating mark to its pivot. */}
          {model.task === 'rotate' && <Line p1={pivot} p2={tip} color={Quantity.amber.light} strokeWidth={10} strokeCap="round" />}
          {/* friendly-ok: a moving path shows the translation or the rotation around its pivot. */}
          {solving && !help && !done && !attempting && <Path path={trail} end={traced} color={Quantity.violet.fill} style="stroke" strokeWidth={10} strokeJoin="round" strokeCap="round" />}
          {/* friendly-ok: these two measured paths show the equal distances from the mirror axis. */}
          {(!attempting && solving && !done && model.task === 'reflect') && <Path path={distances} end={measured} color={Quantity.violet.fill} style="stroke" strokeWidth={12} strokeCap="round" strokeJoin="round" />}
        </Group>
        {help && model.task === 'translate' && <VisitedFaces model={model} step={step} pitch={pitch} />}
        {model.task === 'rotate' && <Circle cx={centre} cy={centre - Shape.lip / 2} r={6}
          color={Quantity.amber.fill} style="fill" />}
        {turnArrow && <Group>
          {/* friendly-ok: an open arrow round the pivot shows which way the board turns. */}
          <Path path={turnArrow.arc} color={Quantity.amber.edge} style="stroke" strokeWidth={5} strokeCap="round" />
          <Path path={turnArrow.head} color={Quantity.amber.edge} />
        </Group>}
      </Canvas>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: diameter, height: diameter }, marker]}>
        {/* A story object sits on a white face with the usual teal rim, so a teal ball or a violet mouse stays visible. */}
        <GridPoint diameter={diameter} hue={help && done ? Quantity.amber : !help && model.token ? TOKEN_FACE : Quantity.teal} label={help || model.token ? undefined : "→"}>
          {!help && model.token && tokenSize > 0 && <DiagramIcon name={model.token} size={tokenSize} />}
        </GridPoint>
      </Animated.View>
      {/* The cell numbers sit above the marker, so a number is always readable, on the board or on the token. */}
      {help && Array.from({ length: n * n }, (_, i) => <View key={i} style={{ position: 'absolute',
        left: i % n * pitch, top: Math.floor(i / n) * pitch, height: pitch, width: pitch, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={styles.cellNumber}>{i + 1}</Text>
      </View>)}
      </View>
      {renderCells?.({ pad, pitch })}
    </View>
    {help && <>
      <MoveChips chips={moveChips(model)} landed={beats.landed} />
      <ProofLine equation={done ? [
        model.dx && t(`visualHelp.examples.grid_moves.${model.dx > 0 ? 'right' : 'left'}`, { n: Math.abs(model.dx) }),
        model.dy && t(`visualHelp.examples.grid_moves.${model.dy < 0 ? 'up' : 'down'}`, { n: Math.abs(model.dy) }),
      ].filter(Boolean).join(', ') : undefined} />
    </>}
  </View></DiagramSurface>;
}

/** Three quarters of a circle with an arrow head at its end; the anticlockwise arrow is its mirror image. */
function turnArrowPaths(cx: number, cy: number, radius: number, clockwise: boolean) {
  const side = clockwise ? 1 : -1;
  const at = (degrees: number, r = radius) => ({ x: cx + side * r * Math.cos(degrees * Math.PI / 180), y: cy + r * Math.sin(degrees * Math.PI / 180) });
  const arc = Skia.Path.Make();
  for (let degrees = -90; degrees <= 160; degrees += 10) {
    const point = at(degrees);
    if (degrees === -90) arc.moveTo(point.x, point.y); else arc.lineTo(point.x, point.y);
  }
  const head = Skia.Path.Make();
  const tip = at(198), outer = at(160, radius + 8), inner = at(160, radius - 8);
  head.moveTo(tip.x, tip.y); head.lineTo(outer.x, outer.y); head.lineTo(inner.x, inner.y); head.close();
  return { arc, head };
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 6, gap: 3 },
  illustrated: { gap: Shape.space.group },
  moveChip: { alignSelf: 'center', borderRadius: 16, backgroundColor: Quantity.violet.soft, paddingHorizontal: 12, paddingVertical: 3 },
  cellNumber: { color: C.text, fontSize: 28, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  moveText: { color: C.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  hiddenInstruction: { opacity: 0 },
  instruction: { alignSelf: 'stretch', flexShrink: 1, paddingHorizontal: 4 },
  board: { position: 'absolute', backgroundColor: C.card, borderRadius: Shape.tile(48) },
});
