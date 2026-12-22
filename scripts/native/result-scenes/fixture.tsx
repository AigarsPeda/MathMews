import Ionicons from '@expo/vector-icons/Ionicons';
import { useFonts } from 'expo-font';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { FlatList, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PlaySession } from '@/app/play';
import { PuzzlePreviewGame } from '@/components/dev/PuzzlePreviewGame';
import { PuzzleButton } from '@/components/puzzle/PuzzleButton';
import { PuzzleText as Text } from '@/components/puzzle/PuzzleText';
import { ResultOverlay } from '@/components/puzzle/ResultOverlay';
import { ExpoUIHost } from '@/components/ui/ExpoUIHost';
import { getPuzzleCoinReward } from '@/constants/game';
import { PuzzleFontAssets } from '@/constants/puzzle-fonts';
import { PUZZLE_PATHS } from '@/constants/puzzle-path';
import { PuzzleColors as C } from '@/constants/puzzle-theme';
import { ResultScene } from '@/components/puzzle/result-scenes/ResultScene';
import { scenesIn, type Scene, type SceneGroup } from '@/components/puzzle/result-scenes/catalog';

const source = PUZZLE_PATHS.find(path => path.difficulty === 'easy' && path.topicId !== 'cat-plans'
  && path.levels.filter(level => level.kind === 'practice').length >= 3)!;
const trial = { ...source, completion: undefined, levels: source.levels.filter(level => level.kind === 'practice').slice(0, 3) };

function TrialLevel({ close, streak }: { close: () => void; streak: boolean }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [revision, setRevision] = useState(0);
  const level = trial.levels[step];
  const last = step === trial.levels.length - 1;
  return <Modal visible presentationStyle="fullScreen" onRequestClose={close}>
    <SafeAreaProvider><ExpoUIHost><PuzzlePreviewGame yesterdayStreak={streak ? 2 : undefined}>
      <PlaySession key={`${level.id}-${revision}`} session={{ lesson: trial, level, phase: 0 }} preview={{
        onExit: close,
        onRepeat: () => setRevision(value => value + 1),
        onNext: last ? close : () => setStep(step + 1),
        continueLabel: t(last ? 'developer.resultScenes.back' : 'play.nextPuzzle'),
      }} />
    </PuzzlePreviewGame></ExpoUIHost></SafeAreaProvider>
  </Modal>;
}

function SampleResult({ scene, close }: { scene: Scene; close: () => void }) {
  const { t } = useTranslation();
  const support = scene.moment === 'encouragement' || scene.moment === 'outOfLives';
  const correct = scene.moment !== 'retry' && !support;
  const level = scene.moment === 'level';
  return <ResultOverlay visible correct={correct} petType="cat" petName="" petMood={correct ? 'correct' : 'incorrect'}
    encouragement="" artwork={<ResultScene scene={scene} />}
    message={t(support || scene.moment === 'challenge' ? `developer.resultScenes.moments.${scene.moment}` : level ? 'puzzlePathDesign.levelComplete' : correct ? 'play.greatJob' : 'play.goodTry')}
    detail={t(`developer.resultScenes.details.${scene.moment}`)}
    coinsEarned={correct ? getPuzzleCoinReward(trial.difficulty) : 0}
    continueLabel={t('developer.resultScenes.back')} onContinue={close} />;
}

export default function ResultScenesFixture() {
  const { t } = useTranslation();
  useFonts(PuzzleFontAssets);
  const { width, fontScale } = useWindowDimensions();
  const [group, setGroup] = useState<SceneGroup>('puzzle');
  const [selected, setSelected] = useState<Scene | null>(null);
  const [playing, setPlaying] = useState(false);
  const columns = Math.max(1, Math.min(4, Math.floor((width - 20) / (165 * fontScale))));
  const items = scenesIn(group);
  const caption = (item: Scene) => item.streakDay
    ? t('resultScenes.inARow', { count: item.streakDay })
    : t(`developer.resultScenes.moments.${item.moment}`);

  return <SafeAreaView edges={['bottom']} style={styles.screen}>
    <FlatList key={`${group}-${columns}`} numColumns={columns} data={items} keyExtractor={item => item.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={<View style={styles.header}>
        <Text style={styles.description}>{t('developer.resultScenes.hint')}</Text>
        <PuzzleButton label={t(group === 'streak' ? 'developer.resultScenes.tryStreak' : 'developer.resultScenes.try')} onPress={() => setPlaying(true)} />
        <View style={styles.tabs}>
          {(['puzzle', 'level', 'challenge', 'streak', 'encouragement', 'outOfLives', 'fullBody', 'everyday'] as const).map(tab => <Pressable key={tab} accessibilityRole="tab"
            accessibilityState={{ selected: tab === group }} onPress={() => setGroup(tab)}
            style={[styles.tab, tab === group && styles.activeTab]}>
            <Text style={[styles.tabLabel, tab === group && styles.activeLabel]}>{t(`developer.resultScenes.${tab}`)}</Text>
          </Pressable>)}
        </View>
      </View>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => setSelected(item)}
        accessibilityLabel={`${t(`developer.resultScenes.names.${item.id}`)}, ${caption(item)}`}
        style={({ pressed }) => [styles.item, { width: `${100 / columns}%` }, pressed && styles.pressed]}>
        <View>
          <Image source={item.poster} contentFit="contain" style={[styles.poster, ['fullBody', 'everyday', 'encouragement', 'outOfLives', 'streak'].includes(group) && styles.fullPoster]} />
          <View style={styles.play}><Ionicons name="play" size={13} color={C.text} /></View>
        </View>
        <Text style={styles.title}>{t(`developer.resultScenes.names.${item.id}`)}</Text>
        <Text style={styles.caption}>{caption(item)}</Text>
      </Pressable>} />
    {selected && <SampleResult scene={selected} close={() => setSelected(null)} />}
    {playing && <TrialLevel streak={group === 'streak'} close={() => setPlaying(false)} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  list: { paddingHorizontal: 10, paddingBottom: 20 },
  header: { paddingHorizontal: 6, paddingTop: 12, marginBottom: 14, gap: 12 },
  description: { paddingRight: 50, color: C.textMuted, fontSize: 15, lineHeight: 20 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 14, padding: 4, backgroundColor: C.progressTrack },
  tab: { width: '50%', padding: 6, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  activeTab: { backgroundColor: C.card },
  tabLabel: { fontWeight: '700', fontSize: 16, color: C.textMuted, textAlign: 'center' },
  activeLabel: { color: C.secondaryDark, fontWeight: '800' },
  item: { paddingHorizontal: 6, marginBottom: 18 },
  pressed: { opacity: 0.7 },
  poster: { aspectRatio: 16 / 9, width: '100%', height: undefined, borderRadius: 14, backgroundColor: C.recommendationSurface },
  fullPoster: { aspectRatio: 1.4 },
  play: { position: 'absolute', right: 7, bottom: 7, backgroundColor: 'rgba(255,255,255,0.9)',
    width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  title: { color: C.text, fontSize: 16, fontWeight: '800', marginTop: 7 },
  caption: { color: C.textMuted, fontSize: 14, marginTop: 1 },
});
