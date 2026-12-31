import { Glaze } from '@/components/puzzle/art/details';
import { Plate, plateCookies } from '@/components/puzzle/art/objects';
import { icons } from '@/components/puzzle/art/icons';
import { Canvas, Oval, Group, Rect, RoundedRect, useCanvasRef } from '@shopify/react-native-skia';
import { useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, useWindowDimensions } from 'react-native';
import { Ink, Quantity, Radius, Shape } from '@/constants/puzzle-theme';
import type { QuantityTaskModel } from '@/types/puzzle';
import { HelpProofContext } from '../kit/HelpProofContext';
import { landTick } from '../kit/proofHaptics';
import { QuantityEntryBuild, useQuantityPractice } from './QuantityPractice';
import { ProofGeometry } from '../kit/ProofFeedback';
import type { RevealBeats } from '../kit/useRevealBeats';
import { useProofViewport } from '../PlayProofCaption';
import { ProofWindow } from './ProofWindow';
import { modelInk, useModelPaint } from './useModelPaint';

/** Picture help keeps this much clear of the row band's edge on each side. */
const HELP_SIDE = 8;

export function ArrayBoard({ model, description, measuredWidth, landed, running, beats, tiled = false, interactive = false }: {
  model: Extract<QuantityTaskModel, { kind: 'array' }>; description: string; measuredWidth: number; landed: number; running: boolean; tiled?: boolean; beats?: RevealBeats; interactive?: boolean;
}) {
  const { t } = useTranslation();
  const { fontScale, width: screenWidth } = useWindowDimensions();
  const width = measuredWidth || screenWidth - 52;
  const { rows, columns, object } = model;
  const viewport = useProofViewport();
  const budget = viewport ? Math.max(1, viewport.availableModelHeight - 8) : undefined;
  const help = useContext(HelpProofContext);
  // A group remains one tap target, including when the plates wrap.
  const showPlates = !model.table && !help && !tiled && object === 'cookie' && columns >= 2 && columns <= 5;
  const plateFit = showPlates ? Math.max(1, Math.floor(width / (columns === 2 ? 80 : 104))) : 1;
  const plateRows = Math.ceil(rows / plateFit);
  const plateColumns = Math.ceil(rows / plateRows);
  const diameter = Math.min(140, Math.floor(width / plateColumns), Math.floor((budget ?? 264) / plateRows));
  const plates = showPlates && diameter >= 80
    ? Array.from({ length: rows }, (_, i) => plateCookies(diameter, i, columns)) : undefined;
  const Illustration = object && icons[object];
  const gap = tiled ? 0 : help || model.table ? 4 : Shape.space.loose;
  // A times-table row must stay on one line even for 10 × 10 with a keypad.
  const tableSize = Math.max(12, Math.min(64, Math.floor((width - (help ? 2 * HELP_SIDE : 12)) / columns - gap),
    Math.floor((help ? help.height : budget ?? 300) / rows - gap)));
  // Picture help fills the sheet width with big pieces; Play keeps its compact pieces.
  const tileSize = Math.max(1, Math.floor(Math.min(44, width / columns, (budget ?? (help ? help.height : 260)) / rows)));
  const compact = fontScale >= 2 ? 34 : 38;
  const pieceSize = Illustration && fontScale < 2
    ? Math.max(compact, Math.min(60, Math.floor((width - 12) / columns - gap), Math.floor((budget ?? 260) / rows - gap)))
    : compact;
  const size = model.table ? tableSize : plates ? plates[0].size : tiled ? tileSize : help ? Math.max(36, Math.min(96, Math.floor((width - 2 * HELP_SIDE - (columns - 1) * gap) / columns), Math.floor(help.height / rows) - gap)) : pieceSize;
  const across = tiled || model.table ? columns : Math.max(1, Math.min(columns, Math.floor((width - (help ? 2 * HELP_SIDE : 12) + gap) / (size + gap))));
  const lines = Math.ceil(columns / across);
  // The star's lower points and shadow put its visual center near y=35 on the 64-unit canvas.
  // Leave room for the tip when lifting it, including in picture help.
  const zoom = object === 'star' ? .95 : !tiled && help && object ? 1.08 : 1;
  const scale = size * zoom / 64;
  const iconInset = size * (1 - zoom) / 2;
  const iconTop = iconInset - (object === 'star' ? 3 * scale : 0);
  const step = size + gap;
  // Picture help gives each row room to breathe, up to what the model area allows.
  const rowHeight = model.table ? step : plates ? diameter : tiled ? size : help ? Math.max(lines * step, Math.min(Math.round(lines * step * 1.3), Math.floor(help.height / rows))) : Math.max(44, lines * step);
  const rowWidth = plates ? diameter : tiled ? columns * size : Math.min(width, across * step - (help ? gap : 0) + (help ? 2 * HELP_SIDE : 12));
  const insetX = (rowWidth - across * step + gap) / 2, insetY = (rowHeight - lines * step) / 2;
  const canvasHeight = rowHeight * (plates ? plateRows : rows), canvasWidth = rowWidth * (plates ? plateColumns : 1);
  const canMark = interactive && (!model.table || rowHeight >= 44);
  const canvas = useCanvasRef();
  const practice = useQuantityPractice();
  const [marked, setMarked] = useState(() => practice.snapshot.rows);
  const [inspected, inspect] = useState(0);
  const [touched, setTouched] = useState(false);
  const [hintVisible, showHint] = useState(false);
  const [pressedRow, pressRow] = useState<number | null>(null);
  useEffect(() => {
    if (!canMark || running || touched || marked.size) return;
    const start = setTimeout(() => showHint(true), 4000);
    const end = setTimeout(() => showHint(false), 5200);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [canMark, running, touched, marked.size]);
  const active = running ? Math.min(rows - 1, Math.max(0, landed - 1)) : inspected;
  const focus = (active + .5) / rows;
  const Tray = plates ? Plate : RoundedRect;
  const grid = Array.from({ length: columns }, (_, i) => ({ x: insetX + i % across * step, y: insetY + Math.floor(i / across) * step }));
  const rowList = Array.from({ length: rows }, (_, i) => {
    if (!plates) return { i, x: 0, y: i * rowHeight, cells: grid };
    const line = Math.floor(i / plateColumns);
    const inLine = Math.min(plateColumns, rows - line * plateColumns);
    const x = (i % plateColumns + (plateColumns - inLine) / 2) * diameter;
    return { i, x, y: line * diameter, cells: plates[i].cells };
  });
  useModelPaint(!!beats, beats, canvas, image => {
    const ink = modelInk(image, canvasWidth, canvasHeight);
    return rowList.every(row => row.cells.every(cell => {
      for (let y = .25; y <= .75; y += .125) {
        for (let x = .25; x <= .75; x += .125) if (ink(row.x + cell.x + x * size, row.y + cell.y + y * size)) return true;
      }
      return false;
    }));
  });
  return <ProofWindow height={budget} focus={focus} persistent>
    <ProofGeometry style={{ alignSelf: 'center', width: canvasWidth, height: canvasHeight }}>
      <QuantityEntryBuild editing={interactive && !running} ready={measuredWidth > 0}>
        <Canvas ref={canvas} accessible={interactive && !canMark} accessibilityLabel={interactive && !canMark ? description : undefined} style={{width: canvasWidth, height: canvasHeight}}>
          {rowList.map(({ i, x, y, cells }) => <Group key={i} transform={[{ translateX: x }, { translateY: y }]}>
            {tiled ? <>
              <Rect x={0} y={0} width={rowWidth} height={size} color={Quantity.teal.grid} />
              {cells.map((cell, col) => <Rect key={col} x={cell.x + .75} y={.75} width={size - 1.5} height={size - 1.5}
                color={running && i < landed ? Quantity.teal.fill : marked.has(i) || pressedRow === i || hintVisible && !touched && i === 0 ? Quantity.violet.light : Quantity.teal.light} />)}
            </> : <>
              <Tray x={0} y={0} width={rowWidth} height={rowHeight - (help ? Shape.space.loose : gap)} r={Radius.piece}
                color={running && i < landed ? help ? Quantity.teal.soft : Quantity.teal.light : (interactive && (pressedRow === i || hintVisible && !touched && i === 0)) || marked.has(i) ? Quantity.violet.light : Ink.tray} />
              {cells.map((cell, col) => <Group key={col} transform={[{ translateX: cell.x + iconInset }, { translateY: cell.y + iconTop }, { scale }]}>
                {Illustration ? <Illustration tone="primary" index={i * columns + col} /> : <>
                  <Oval x={6} y={6} width={52} height={52} color={Quantity.teal.edge} />
                  <Oval x={6} y={6} width={52} height={52 - Shape.lip * 64 / size} color={Quantity.teal.fill} />
                  <Oval x={6} y={6} width={52} height={52 - Shape.lip * 64 / size}>
                    <Glaze x={6} y={6} width={52} height={52} />
                  </Oval>
                </>}
              </Group>)}
            </>}
          </Group>)}
        </Canvas>
      </QuantityEntryBuild>
      {canMark && rowList.map(({ i, x, y }) => <Pressable key={i} accessibilityRole="togglebutton" accessibilityState={{ checked: marked.has(i) }}
        accessibilityLabel={t(plates ? 'puzzleVisuals.plateNumber' : 'objectScenes.rowNumber', { row: i + 1 })} style={{ position: 'absolute', left: x, top: y, width: rowWidth, height: rowHeight }}
        onPressIn={() => { setTouched(true); pressRow(i); }} onPressOut={() => pressRow(null)} onPress={() => { landTick(); inspect(i); setMarked(previous => { const next = new Set(previous); if (next.has(i)) next.delete(i); else next.add(i); practice.saveRows(next); return next; }); }} />)}
    </ProofGeometry>
  </ProofWindow>;
}
