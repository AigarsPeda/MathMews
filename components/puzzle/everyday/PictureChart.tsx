import { UnknownWell } from '../kit/PuzzleKit';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ink, Motion, Quantity, Radius } from '@/constants/puzzle-theme';
import { picturePlan, tallyGroups, TALLY_BUNDLE, type PictographModel } from '@/utils/puzzle-pictograph';
import { canSnapshotModel, useModelPaint } from '../counting/useModelPaint';
import { useProofAnnouncement } from '../counting/useProofAnnouncement';
import { ProofCaption } from '../kit/Focus';
import { EntryBuild } from '../kit/PracticeAffordances';
import { useRevealBeats } from '../kit/useRevealBeats';
import { PuzzleObjectImage } from '../PuzzleObjectImage';
import { PuzzleText as Text } from '../PuzzleText';
import { DiagramSurface } from './DiagramSurface';
import { ProofWindow } from './ProofWindow';

/** A picture a young child can point at: never smaller than MIN, never larger than MAX. */
const MIN_CELL = 36;
const MAX_CELL = 48;
const DENSE_CELL = 40;
const MIXED_CELL = 56;
/** Room under each picture for its counting number, reserved before the count so nothing moves. */
const LANE = 20;
const PAD = 12;
const NAME = 92;
const STROKE = { width: 5, height: 40, gap: 7 };
const BUNDLE_WIDTH = (TALLY_BUNDLE - 1) * STROKE.width + (TALLY_BUNDLE - 2) * STROKE.gap;
const SLASH = { run: BUNDLE_WIDTH + 12, rise: STROKE.height * .6 };

/** Four upright lines and a fifth across, or one loose line. Drawn, never typed. */
function TallyGroup({ size }: { size: number }) {
  if (size < TALLY_BUNDLE) return <View style={[styles.stroke, styles.ink]} />;
  const length = Math.hypot(SLASH.run, SLASH.rise);
  return <View style={styles.bundle}>
    {Array.from({ length: TALLY_BUNDLE - 1 }, (_, i) => <View key={i} style={[styles.stroke, styles.ink]} />)}
    <View style={[styles.slash, styles.ink, { width: length, left: (BUNDLE_WIDTH - length) / 2, top: (STROKE.height - STROKE.width) / 2,
      transform: [{ rotate: `${-Math.atan2(SLASH.rise, SLASH.run)}rad` }] }]} />
  </View>;
}

function CountNumber({ value }: { value?: number }) {
  return <View style={styles.lane}>{value !== undefined && <Text allowFontScaling={false} style={styles.number}>{value}</Text>}</View>;
}

/** Picture rows, one mixed line of pictures, or tally marks. The picture shows the data; only the worked count adds numbers. */
export function PictureChart({ model, submitted, onSolutionShown }: { model: PictographModel; submitted?: string; onSolutionShown?: () => void }) {
  const { t } = useTranslation();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const solving = !!onSolutionShown;
  const plan = picturePlan(model);
  const beats = useRevealBeats(solving ? plan.steps.length : 0, { awaitInitialPaint: solving && canSnapshotModel, reducedSteps: true,
    step: 220, hold: 60, lead: Motion.lead, onDone: onSolutionShown });
  const { landed, settled } = beats;
  const drawing = useModelPaint(solving && width > 0, beats);
  const counted = plan.steps.slice(0, landed);
  const current = counted[counted.length - 1];
  const numberAt = (row: number, at: number) => counted.find(step => step.row === row && step.at === at)?.shown;
  const stepsBack = (row: number, at: number) => solving && (landed > 0 || settled) && !plan.involved(row, at);
  const attempted = Number(submitted?.replace(',', '.'));
  const missed = Number.isFinite(attempted) && plan.answer !== undefined && attempted !== Number(plan.answer);
  const comparison = missed ? ` ${Number(plan.answer) > attempted ? '>' : '<'} ${attempted}` : '';
  const caption = settled ? plan.caption + comparison : current ? String(current.shown) : '';
  useProofAnnouncement(beats, caption, solving);

  const largeText = screen.fontScale >= 1.35;
  const inner = Math.max(0, width - PAD * 2);
  // Leave at least five picture columns before moving the label above its row.
  const longestName = Math.max(...model.rows.map(row => row.name.length));
  const labelSpace = longestName >= 8 ? Math.max(NAME, Math.min(inner - MIN_CELL * 5, 126)) : NAME;
  const nameWidth = Math.round(labelSpace * Math.min(1.3, Math.max(1, screen.fontScale)));
  const stacked = largeText || longestName > 13 || inner - nameWidth < MIN_CELL * 5;
  const mixed = model.mode === 'mixed';
  const line = model.line ?? [];
  // A repeating line keeps one more place at its end for the picture that comes next.
  const repeats = mixed && model.task === 'repeat';
  const nextRow = repeats ? line[line.length % (model.unit ?? 1)] : undefined;
  const longest = mixed ? line.length + (repeats ? 1 : 0) : Math.max(...model.rows.map(row => row.count));
  const room = mixed || stacked ? inner : inner - nameWidth;
  // Every row shares one grid, so pictures line up one to one. Long rows wrap in fives; a long line wraps in halves.
  const columns = longest * MIN_CELL <= room ? longest : mixed ? Math.ceil(longest / 2) : Math.min(5, Math.max(1, Math.floor(room / MIN_CELL)));
  // Charts with three or more lines of pictures draw a little tighter, so the whole chart and its count stay on screen.
  const dense = !mixed && model.rows.reduce((lines, row) => lines + (model.mode === 'tally' ? 1 : Math.ceil(row.count / columns)), 0) > 2;
  const compactProof = solving && dense && !stacked && model.rows.length >= 4;
  const maxCell = mixed ? MIXED_CELL : compactProof ? 30 : dense ? DENSE_CELL : MAX_CELL;
  const cell = Math.max(1, Math.min(maxCell, Math.floor(room / columns)));
  const pictureSize = Math.round(cell * .86);
  const picture = (row: number, at: number, index: number) => <View key={`${row}-${at}`} style={{ width: cell }}>
    <View style={[styles.picture, { height: cell, opacity: stepsBack(row, at) ? .25 : 1 }]}>
      <EntryBuild index={index}><PuzzleObjectImage object={model.rows[row].object!} size={pictureSize} /></EntryBuild>
    </View>
    <CountNumber value={numberAt(row, at)} />
  </View>;
  const things = (row: number) => {
    const { object, count } = model.rows[row];
    return model.key === 2 ? t('pictograph.pictures', { count }) : t(`pictograph.things.${object}`, { count });
  };
  const spoken = (row: number) => {
    const { name, count } = model.rows[row];
    return model.mode === 'tally' ? t('pictograph.tally', { name, bundles: Math.floor(count / TALLY_BUNDLE), singles: count % TALLY_BUNDLE })
      : t('pictograph.row', { name, things: things(row) });
  };
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };
  const modelID = solving ? 'play-proof-model' : 'play-entry-model';
  const places = line.map((row, i) => ({ row, at: line.slice(0, i).filter(r => r === row).length }));

  const chart = <View ref={drawing} collapsable={false} nativeID={modelID} testID={modelID} style={[styles.tray, compactProof && styles.tightTray]}>
    {model.key !== undefined && model.rows[0].object && <View accessible accessibilityLabel={t('pictograph.key', { value: model.key })} style={styles.key}>
      <PuzzleObjectImage object={model.rows[0].object} size={pictureSize} />
      <Text style={styles.keyText}>= {model.key}</Text>
    </View>}
    {width > 0 && (mixed ? <View accessible accessibilityRole="image"
      accessibilityLabel={t('pictograph.line', { things: [...line.map(row => t(`pictograph.one.${model.rows[row].object}`)),
        ...(repeats ? [settled && solving ? t(`pictograph.one.${model.rows[nextRow!].object}`) : '?'] : [])].join(', ') })}>
      <View {...hidden} style={[styles.pictures, styles.mixed, { width: columns * cell }]}>{places.map((place, i) => picture(place.row, place.at, i))}
        {repeats && <View testID="pattern-next-place" style={{ width: cell }}>
          {settled && solving ? <View style={[styles.nextFilled, { height: cell }]}>
            <PuzzleObjectImage object={model.rows[nextRow!].object!} size={pictureSize} />
          </View> : <UnknownWell style={{ minWidth: 0, minHeight: cell, marginHorizontal: 1 }} />}
          <CountNumber value={settled && solving ? line.length % (model.unit ?? 1) + 1 : undefined} />
        </View>}
      </View>
    </View> : model.rows.map((row, r) => <View key={r} accessible accessibilityLabel={spoken(r)}
      style={[styles.row, dense && styles.dense, stacked && styles.stacked, r > 0 && styles.divided, settled && solving && plan.winners.includes(r) && styles.winner]}>
      <View {...hidden} style={stacked ? styles.nameAbove : [styles.name, { width: nameWidth }]}>
        <Text style={styles.nameText} {...(!stacked && { adjustsFontSizeToFit: true, numberOfLines: 1, minimumFontScale: .8 })}>{row.name}</Text>
      </View>
      {model.mode === 'tally' ? <View {...hidden} style={[styles.tally, !stacked && styles.axis]}>
        {tallyGroups(row.count).map((size, at) => <View key={at} style={[styles.group, { opacity: stepsBack(r, at) ? .25 : 1 }]}>
          <EntryBuild index={at}><TallyGroup size={size} /></EntryBuild>
          <CountNumber value={numberAt(r, at)} />
        </View>)}
      </View> : <View {...hidden} style={!stacked && styles.axis}>
        <View style={[styles.pictures, { width: columns * cell }]}>{Array.from({ length: row.count }, (_, at) => picture(r, at, at))}</View>
      </View>}
    </View>))}
  </View>;

  const focus = current ? mixed ? .5 : (current.row + .5) / model.rows.length : .5;
  return <View style={styles.wrap} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <ProofWindow playing={solving} focus={focus} inset={compactProof ? 56 : 40}><View style={styles.stretch}>{chart}</View></ProofWindow>
    {solving && <DiagramSurface playing beats={beats}><View nativeID={settled ? 'play-proof-equation' : undefined} testID={settled ? 'play-proof-equation' : undefined}>
      <ProofCaption text={caption} />
    </View></DiagramSurface>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 8, gap: 8 },
  stretch: { alignSelf: 'stretch', width: '100%' },
  tray: { alignSelf: 'stretch', backgroundColor: Ink.tray, borderRadius: Radius.control, paddingHorizontal: PAD, paddingVertical: 8 },
  tightTray: { paddingVertical: 2 },
  key: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'white', borderRadius: Radius.tray, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 4 },
  keyText: { color: Ink.text, fontSize: 20, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderRadius: Radius.piece },
  dense: { paddingVertical: 2 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
  divided: { borderTopWidth: 2, borderTopColor: Ink.guide },
  winner: { backgroundColor: Quantity.amber.soft },
  name: { paddingRight: 8, paddingBottom: LANE },
  nameAbove: { alignSelf: 'stretch' },
  nameText: { color: Ink.text, fontSize: 18, fontWeight: '800' },
  axis: { flex: 1, borderLeftWidth: 2, borderLeftColor: Ink.line },
  pictures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 2 },
  mixed: { alignSelf: 'center', justifyContent: 'center', paddingTop: 20, paddingBottom: 4, rowGap: 8 },
  picture: { alignItems: 'center', justifyContent: 'center' },
  nextFilled: { marginHorizontal: 1, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.tray, borderWidth: 2, borderColor: Quantity.violet.edge, backgroundColor: Quantity.violet.light },
  lane: { height: LANE, alignItems: 'center', justifyContent: 'center' },
  number: { color: Ink.text, fontSize: 16, lineHeight: LANE, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tally: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: 18, rowGap: 6, paddingLeft: 12, paddingTop: 6 },
  group: { alignItems: 'center', minWidth: 14, gap: 4 },
  bundle: { flexDirection: 'row', gap: STROKE.gap, width: BUNDLE_WIDTH },
  ink: { backgroundColor: Quantity.teal.edge },
  stroke: { width: STROKE.width, height: STROKE.height, borderRadius: STROKE.width / 2, backgroundColor: Ink.text },
  slash: { position: 'absolute', height: STROKE.width, borderRadius: STROKE.width / 2, backgroundColor: Ink.text },
});
