import Ionicons from '@expo/vector-icons/Ionicons';
import { useFonts } from 'expo-font';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { FlatList, Keyboard, Modal, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PlaySession } from '@/app/play';
import { PuzzlePreviewGame } from '@/components/dev/PuzzlePreviewGame';
import { PuzzleText as Text } from '@/components/puzzle/PuzzleText';
import { ExpoUIHost } from '@/components/ui/ExpoUIHost';
import { PuzzleFontAssets } from '@/constants/puzzle-fonts';
import { PUZZLE_PATHS } from '@/constants/puzzle-path';
import { PuzzleColors as C } from '@/constants/puzzle-theme';
import { PUZZLE_DIFFICULTIES, getPuzzlesByDifficulty } from '@/constants/puzzles';
import { LEARNING_CATALOG, type LearningSession } from '@/constants/curriculum';
import { useLocale } from '@/contexts/LocaleProvider';
import { puzzleQADraft, type QAOutcome } from '@/utils/puzzle-qa-draft';
import type { Puzzle, PuzzleDifficulty } from '@/types/puzzle';
import type { AppLocale } from '@/types/locale';
import { artFor } from '@/components/puzzle/art/variants';
import { Thumbnail } from './Thumbnail';
import { examples, indexSessions, representativeViews, visualKind } from './examples';

const sessions = indexSessions(PUZZLE_PATHS);
const difficulties = ['all', ...PUZZLE_DIFFICULTIES] as const;
const tabs = ['featured', 'types', 'catalog'] as const;
type Level = 'all' | PuzzleDifficulty;
type CatalogItem = { kind: string; id: string; session: LearningSession; question: string; topic: string; search: string };

function buildCatalog(locale: AppLocale, t: TFunction) {
  const topics = new Map(LEARNING_CATALOG.topics.map(topic => [topic.id, topic.title[locale]]));
  const puzzles = new Map(PUZZLE_DIFFICULTIES.flatMap(level =>
    getPuzzlesByDifficulty(locale, level).map(p => [p.id, p] as const)));
  return Array.from(sessions, ([id, session]): CatalogItem => {
    const { lesson } = session;
    const topic = topics.get(lesson.topicId) ?? lesson.title[locale];
    const puzzle = puzzles.get(id);
    const art = artFor(id);
    const prompt = art.SplitTenth ? 'splitTenth' : art.equalGroups?.question ?? art.remainingFood;
    const question = prompt ? t(`puzzleVisuals.${prompt}`) : puzzle?.question ?? lesson.title[locale];
    return { kind: puzzle ? visualKind(puzzle) : id, id, session, question, topic,
      search: [id, topic, lesson.title[locale], question].join(' ').toLowerCase() };
  });
}

export default function PuzzleVisualsFixture() {
  const { t } = useTranslation();
  const [fonts] = useFonts(PuzzleFontAssets);
  const { width, fontScale } = useWindowDimensions();
  const columns = Math.max(1, Math.min(4, Math.floor((width - 16) / (166 * fontScale))));
  const [index, setIndex] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const { locale } = useLocale();
  const [tab, setTab] = useState<typeof tabs[number]>('featured');
  const browse = tab !== 'featured';
  const [outcome, setOutcome] = useState<QAOutcome | 'play'>('play');
  const draft = useMemo(() => outcome === 'play' ? undefined : (p: Puzzle) => puzzleQADraft(p, outcome), [outcome]);
  const [difficulty, setDifficulty] = useState<Level>('all');
  const [query, setQuery] = useState('');
  const catalog = useMemo(() => browse ? buildCatalog(locale, t) : [], [browse, locale, t]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = catalog.filter(p => (difficulty === 'all' || difficulty === p.session.lesson.difficulty) && p.search.includes(term));
    return tab === 'types' ? representativeViews(matches) : matches;
  }, [catalog, difficulty, query, tab]);
  const ids = browse ? filtered : examples;
  const item = index === null ? undefined : ids[index];
  const session = item && sessions.get(item.id);
  const open = (n: number) => { Keyboard.dismiss(); setIndex(n); };
  const close = () => setIndex(null);
  const move = (offset: number) => setIndex(current => ((current ?? 0) + offset + ids.length) % ids.length);

  if (!fonts) return null;
  const navigation = <View style={styles.controls}>
    <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel={t('play.a11yBack')} onPress={close}>
      <Ionicons name="close" color={C.secondaryDark} size={24} />
    </Pressable>
    <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel={t('developer.puzzleVisuals.previous')} onPress={() => move(-1)}>
      <Ionicons name="chevron-back" color={C.secondaryDark} size={23} />
    </Pressable>
    <Text style={styles.position}>{index === null ? 0 : index + 1} / {ids.length}</Text>
    <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel={t('developer.puzzleVisuals.next')} onPress={() => move(1)}>
      <Ionicons name="chevron-forward" color={C.secondaryDark} size={23} />
    </Pressable>
  </View>;

  return <SafeAreaView edges={['bottom']} style={styles.screen}>
    <View style={styles.tabs}>
      {tabs.map(name => <Pressable key={name} accessibilityRole="tab" testID={'visual-tab-' + name}
        accessibilityState={{ selected: name === tab }} onPress={() => setTab(name)}
        style={[styles.segment, name === tab && styles.active]}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, name === tab && styles.chosen]}>
          {t(`developer.puzzleVisuals.${name}`)}{name === 'types' ? '' : ' · ' + (name === 'featured' ? examples.length : sessions.size)}
        </Text>
      </Pressable>)}
    </View>
    <View style={styles.filters}>
      {(['play', 'correct', 'wrong'] as const).map(mode => <Pressable key={mode} accessibilityRole="radio"
        testID={'visual-outcome-' + mode} accessibilityState={{ checked: mode === outcome }} onPress={() => setOutcome(mode)}
        style={[styles.filter, mode === outcome && styles.marked]}>
        <Text style={[styles.filterText, mode === outcome && styles.chosen]}>{t(`developer.puzzleVisuals.${mode}`)}</Text>
      </Pressable>)}
    </View>
    {browse ? <>
      <TextInput value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" clearButtonMode="while-editing"
        accessibilityLabel={t('developer.puzzleVisuals.search')} placeholder={t('developer.puzzleVisuals.search')}
        placeholderTextColor={C.textMuted} style={styles.search} />
      <View style={styles.filters}>
        {difficulties.map(level => <Pressable key={level} accessibilityRole="radio" accessibilityState={{ checked: difficulty === level }}
          style={[styles.filter, difficulty === level && styles.marked]} onPress={() => setDifficulty(level)}>
          <Text style={[styles.filterText, difficulty === level && styles.chosen]}>
            {t(level === 'all' ? 'developer.puzzleVisuals.all' : 'difficulty.' + level)}
          </Text>
        </Pressable>)}
      </View>
      <FlatList key={tab + difficulty + ':' + query} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        data={filtered} keyExtractor={row => row.id} contentContainerStyle={styles.list}
        ListHeaderComponent={<Text style={styles.hint}>{t(tab === 'types' ? 'developer.puzzleVisuals.typeCount' : 'developer.puzzleVisuals.count', { total: filtered.length })}{'\n'}{t('developer.puzzleVisuals.untimed')}</Text>}
        ListEmptyComponent={<Text style={styles.hint}>{t('developer.puzzleVisuals.none')}</Text>}
        renderItem={({ item: row, index: n }) => (
          <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={() => open(n)} accessibilityRole="button">
            <View style={styles.rowBody}>
              <Text style={styles.topic}>{row.topic} · {t('difficulty.' + row.session.lesson.difficulty)}</Text>
              <Text style={styles.title} numberOfLines={3}>{row.question}</Text>
              <Text style={styles.id}>{tab === 'types' ? row.session.lesson.title[locale] : row.id}</Text>
            </View>
            <Ionicons name="chevron-forward" color={C.secondaryDark} size={19} />
          </Pressable>
        )} />
    </> : <FlatList key={columns} numColumns={columns} data={examples} keyExtractor={it => it.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={<Text style={styles.hint}>{t('developer.puzzleVisuals.hint')}</Text>}
      renderItem={({ item: choice, index: n }) => (
        <Pressable accessibilityRole="button" onPress={() => open(n)} testID={'visual-' + choice.key}
          style={({ pressed }) => [styles.tile, { width: `${100 / columns}%` }, pressed && styles.pressed]}>
          <View style={styles.picture} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Thumbnail name={choice.key} art={artFor(choice.id)} />
          </View>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{t(`developer.puzzleVisuals.names.${choice.key}`)}</Text>
            <Ionicons name="chevron-forward" color={C.secondaryDark} size={19} />
          </View>
        </Pressable>
      )} />}
    {item && session && <Modal visible presentationStyle="fullScreen" onRequestClose={close}>
      <SafeAreaProvider><ExpoUIHost>
        <PuzzlePreviewGame initialChallenge={session.level.kind === 'challenge' ? session.level : undefined}
          key={item.id + '-' + outcome + '-' + revision}>
          <PlaySession session={session} qaDraft={draft} preview={{
            navigation, onExit: close, onRepeat: () => setRevision(n => n + 1), onNext: () => move(1),
            continueLabel: t('developer.puzzleVisuals.next'),
          }} />
        </PuzzlePreviewGame>
      </ExpoUIHost></SafeAreaProvider>
    </Modal>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  tabs: { flexDirection: 'row', backgroundColor: C.progressTrack, borderRadius: 16, marginTop: 10, marginBottom: 6, marginHorizontal: 15, padding: 3 },
  search: { marginHorizontal: 15, marginVertical: 9, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, minHeight: 46, color: C.text, borderRadius: 13, backgroundColor: C.recommendationSurface },
  filters: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 14, gap: 5 },
  filter: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 7, borderRadius: 13 },
  filterText: { fontWeight: '800', color: C.textMuted, fontSize: 15 },
  marked: { backgroundColor: C.selectedSurface },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 13, gap: 8, borderTopColor: C.progressTrack, borderTopWidth: 1 },
  rowBody: { flex: 1, gap: 4 },
  topic: { fontSize: 14, color: C.secondaryDark, fontWeight: '800' },
  id: { fontSize: 13, color: C.textMuted },
  list: { paddingHorizontal: 10, paddingBottom: 22 },
  hint: { marginHorizontal: 7, marginVertical: 15, fontSize: 16, lineHeight: 22, color: C.textMuted },
  tile: { paddingHorizontal: 6, paddingBottom: 13 },
  pressed: { opacity: .7 },
  picture: { height: 118, borderRadius: 19, backgroundColor: C.recommendationSurface, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3, marginTop: 7 },
  title: { flex: 1, fontWeight: '900', fontSize: 17, color: C.text },
  // The Expo menu floats at the right edge of the full-screen preview.
  position: { flex: 1, textAlign: 'center', color: C.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', marginLeft: -10, marginRight: 46, marginBottom: 8, gap: 2 },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  segment: { flex: 1, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 4, minHeight: 44, justifyContent: 'center' },
  active: { backgroundColor: C.background },
  label: { fontWeight: '800', textAlign: 'center', color: C.textMuted, fontSize: 16 },
  chosen: { color: C.secondaryDark },
});
