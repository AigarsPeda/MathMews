import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { AppIcon } from '@/components/ui/AppIcon';
import { PuzzleText as Text } from '@/components/puzzle/PuzzleText';
import { PuzzleColors as C } from '@/constants/puzzle-theme';
import { createSceneRotation, selectScene, type Scene, type SceneResult } from './catalog';
import { FramePlayer } from './FramePlayer';
import { usesFramePlayer } from './playback';
import { frameTimes } from './timing';

// The shown clips are remembered between launches, so a short daily session does not repeat them.
const HISTORY_KEY = '@mathmews/result-scenes';
const rotation = createSceneRotation(ids => {
  AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(ids)).catch(() => {});
});
AsyncStorage.getItem(HISTORY_KEY).then(raw => rotation.restore(raw && JSON.parse(raw))).catch(() => {});

// Trial levels and the gallery never consume a player's next variation.
export function GameResultScene({ result, preview = false, compact = false }: {
  result: SceneResult; preview?: boolean; compact?: boolean;
}) {
  const [scene] = useState(() => preview ? selectScene(result) : rotation.choose(result));
  useEffect(() => {
    if (!preview) rotation.shown(scene, result.submissionId);
  }, [scene, preview, result.submissionId]);
  return <ResultScene scene={scene} streakDays={result.streakDays} compact={compact} />;
}

type BubbleProps = {
  compact?: boolean;
  text: string;
  side: boolean;
  delay: number;
  fadeMs?: number;
  followUp?: string;
  clock?: SharedValue<number>;
};

function Bubble({ text, side, delay, fadeMs = 175, followUp, compact, clock }: BubbleProps) {
  const fade = useAnimatedStyle(() => clock
    ? { opacity: Math.max(0, Math.min(1, (clock.get() - delay) / fadeMs)) }
    : {});
  return <Animated.View style={[styles.bubble, compact && styles.smallBubble, fade]}
    entering={clock ? undefined : FadeIn.duration(fadeMs).delay(delay).reduceMotion(ReduceMotion.System)}>
    <Text style={[styles.line, compact && styles.smallLine, followUp ? styles.pending : undefined]}>{text}</Text>
    {followUp && <Animated.View style={styles.followUp} entering={FadeIn.duration(120).reduceMotion(ReduceMotion.System)}>
      <Text style={styles.line}>{followUp}</Text>
    </Animated.View>}
    <View style={[styles.tail, side ? styles.sideTail : styles.bottomTail, compact && styles.compactTail]} />
  </Animated.View>;
}

// The system image player and the reduced-motion poster need a fresh mount for playback.
export function ResultScene({ scene, compact = false, streakDays = scene.streakDay }: { scene: Scene; compact?: boolean; streakDays?: number }) {
  const reducedMotion = useReducedMotion();
  const [take, setTake] = useState(0);
  return <Take key={`${scene.id}-${take}`} scene={scene} streakDays={streakDays} compact={compact} still={reducedMotion && take === 0}
    replay={() => setTake(value => value + 1)} />;
}

function Take({ scene, streakDays, compact, still, replay }: { scene: Scene; streakDays?: number; compact: boolean; still: boolean; replay: () => void }) {
  const { t } = useTranslation();
  const { width, height, fontScale } = useWindowDimensions();
  const [displayed, setDisplayed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reacted, setReacted] = useState(false);
  const side = compact || (scene.speaker === 'solo' && width >= 355 && fontScale <= 1.15);
  const exchange = scene.speaker === 'exchange';
  const silent = scene.speaker === 'silent';
  const ratio = scene.aspectRatio ?? 16 / 9;
  // The game sheet also has an explanation, a reward and a second navigation button.
  const maxArtHeight = Math.max(180, height * 0.30);
  const imageStyle = compact
    ? { width: Math.min(width * (fontScale > 1.3 ? 0.26 : 0.35), height * 0.17), aspectRatio: ratio }
    : side ? styles.solo : { width: '100%' as const, aspectRatio: ratio, maxHeight: maxArtHeight };
  const [fallback, setFallback] = useState(false);
  const playFallback = useCallback(() => {
    setReacted(false);
    setFallback(true);
  }, []);
  const clock = useSharedValue(0);
  const synced = usesFramePlayer(scene, Platform.OS) && !still && !failed && !fallback;
  const restart = () => {
    if (!synced) return replay();
    clock.set(0);
    setReacted(false);
    setEnded(false);
  };
  const loaded = synced || displayed || still || failed;
  const times = useMemo(() => frameTimes(scene.id, scene.frames), [scene.id, scene.frames]);
  const lineDelay = scene.speechFrame ? times[scene.speechFrame - 1] : 160;
  const replyDelay = times[(scene.replyFrame ?? 40) - 1];
  const followUpDelay = scene.followUpFrame && times[scene.followUpFrame - 1];
  const duration = times[scene.frames];
  const line = silent ? '' : t(`resultScenes.speech.${scene.id}`);
  const reply = exchange ? t(`resultScenes.speech.${scene.id}-reply`) : '';
  const followUp = scene.followUpFrame ? t(`resultScenes.speech.${scene.id}-follow-up`) : undefined;
  // A continuation needs its opening words when only the poster is shown.
  const staticLine = followUp?.startsWith('…') ? `${line} ${followUp.slice(1)}` : followUp ?? line;

  useEffect(() => {
    if (synced || !displayed || still || failed) return;
    const timer = setTimeout(() => setEnded(true), duration);
    const cue = followUpDelay && setTimeout(() => setReacted(true), followUpDelay);
    return () => {
      clearTimeout(timer);
      if (cue) clearTimeout(cue);
    };
  }, [synced, displayed, still, failed, duration, followUpDelay]);

  return <View style={[styles.stage, side && styles.beside, compact && styles.compact]}>
    {scene.moment === 'streak' && streakDays != null && <View style={styles.streak}>
      <AppIcon name="flame" size={19} />
      <Text style={styles.streakText}>{t('resultScenes.inARow', { count: streakDays })}</Text>
    </View>}
    {!silent && <View accessible accessibilityRole="text" accessibilityLabel={[line, reply, followUp].filter(Boolean).join(' ')}
      style={[styles.speech, side && styles.sideSpeech, compact && styles.compactSpeech, exchange && styles.exchange,
      !side && scene.speaker === 'left' && styles.left, !side && scene.speaker === 'right' && styles.right,
      !side && (scene.speaker === 'left' || scene.speaker === 'right') && styles.anchoredSpeech]}>
      <View style={exchange && styles.speaker}>
        {scene.speechFrame && !loaded
          ? <View style={styles.pending}><Bubble compact={compact} text={line} side={side} delay={0} /></View>
          : <Bubble clock={synced ? clock : undefined} compact={compact} fadeMs={scene.speechFadeMs}
            text={still || failed ? staticLine : line} side={side} delay={still || failed ? 0 : lineDelay}
            followUp={reacted && !still && !failed ? followUp : undefined} />}
      </View>
      {exchange && <View style={[styles.speaker, !loaded && styles.pending]}>
        <Bubble clock={synced ? clock : undefined} key={loaded ? 'ready' : 'pending'} text={reply} side={false} delay={still || failed ? 0 : replyDelay} />
      </View>}
    </View>}
    {synced ? <FramePlayer source={scene.animation()} style={imageStyle} times={times} clock={clock} playing={!ended}
      portraitRatio={side && !compact ? ratio : undefined}
      label={silent ? t(`resultScenes.descriptions.${scene.id}`) : undefined}
      followUp={scene.followUpFrame} onFollowUp={() => setReacted(true)}
      onEnd={() => setEnded(true)} onError={playFallback} />
    : <Image source={still || failed ? scene.poster : scene.animation()} accessible={silent}
      accessibilityLabel={silent ? t(`resultScenes.descriptions.${scene.id}`) : undefined}
      style={imageStyle}
      contentFit={side && !compact ? 'cover' : 'contain'}
      contentPosition={side && !compact ? { left: '60%', top: '50%' } : 'center'}
      useAppleWebpCodec={false} onDisplay={() => setDisplayed(true)} onError={() => setFailed(true)} />}
    {!failed && (still || ended) && <Pressable accessibilityRole="button"
      accessibilityLabel={t(still ? 'resultScenes.play' : 'resultScenes.replay')}
      style={styles.control} hitSlop={4} onPress={restart}>
      <Ionicons name={still ? 'play' : 'refresh'} color={C.secondaryDark} size={22} />
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', width: '100%', maxWidth: 480, gap: 14, paddingTop: 4 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '90%', backgroundColor: '#FFF0D7',
    borderRadius: 18, paddingHorizontal: 13, paddingVertical: 6 },
  streakText: { flexShrink: 1, color: '#854311', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  beside: { flexDirection: 'row-reverse', gap: 8, paddingVertical: 8 },
  // Keep the text clear of the floating developer menu and the replay button.
  compact: { alignSelf: 'center', paddingVertical: 0, paddingRight: 46 },
  compactSpeech: { paddingBottom: 0 },
  solo: { width: '48%', aspectRatio: 1.2 },
  speech: { alignItems: 'center', maxWidth: '100%' },
  pending: { opacity: 0 },
  followUp: { ...StyleSheet.absoluteFill, justifyContent: 'center', paddingHorizontal: 6 },
  sideSpeech: { flex: 1, paddingLeft: 6, paddingBottom: 24 },
  exchange: { flexDirection: 'row-reverse', width: '100%', alignItems: 'flex-end' },
  // A fixed column width keeps the Android text measurer and renderer in
  // agreement even when the last word would just fit in a shrink-wrapped bubble.
  speaker: { width: '50%', alignItems: Platform.OS === 'android' ? 'stretch' : 'center', paddingHorizontal: 3 },
  anchoredSpeech: Platform.OS === 'android' ? { width: '66%', alignItems: 'stretch' } : {},
  left: { marginRight: '24%', maxWidth: '76%' },
  right: { marginLeft: '24%', maxWidth: '76%' },
  bubble: { alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 15,
    borderRadius: 19, backgroundColor: C.card, borderWidth: 1.5, borderColor: '#AAD8CB' },
  smallBubble: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 13 },
  smallLine: { fontSize: 16, lineHeight: 20 },
  // Android may round a snug text width down when laying out the final word.
  line: { ...Platform.select({ android: { alignSelf: 'stretch' as const, marginHorizontal: -1.5 } }),
    color: C.text, fontSize: 17, lineHeight: 23, fontWeight: '700', textAlign: 'center' },
  tail: { position: 'absolute', backgroundColor: C.card, width: 16, height: 16, borderColor: '#AAD8CB',
    borderBottomWidth: 1.5, transform: [{ rotate: '45deg' }] },
  bottomTail: { bottom: -9, borderRightWidth: 1.5, borderBottomRightRadius: 3 },
  sideTail: { left: -9, borderLeftWidth: 1.5, borderBottomLeftRadius: 3 },
  compactTail: { width: 12, height: 12, left: -7 },
  control: { position: 'absolute', right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center',
    width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.93)' },
});
