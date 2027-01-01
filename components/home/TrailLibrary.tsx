import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/contexts/AuthProvider';
import { GameColors } from '@/constants/game';
import { PuzzleColors } from '@/constants/puzzle-theme';
import { reportAppError } from '@/lib/app-diagnostics';
import type { TrailDrawing } from '@/utils/cat-trail/apartment-trail';
import { TRAIL_LIMIT } from '@/utils/cat-trail/trail-keys';
import { TRAIL_NAME_LIMIT, sameTrailName, trailLibrary, trailName,
  type TrailEntry } from '@/utils/cat-trail/trail-library';
import { triggerHaptic } from '@/utils/haptics';
import { moderateScale } from '@/utils/scale';
import type { ApartmentTrail } from './ApartmentTrail';

type Notice = 'loadFailed' | 'saveFailed' | 'openFailed' | 'noFit' | 'deleteFailed';
type Question = { kind: 'open' | 'delete'; entry: TrailEntry };

// Which stored trail a drawing came from or went to. The header unmounts
// during a run, so this cannot live in the component.
const stored = new WeakMap<TrailDrawing, string>();

export function TrailLibrary({ trail }: { trail: ApartmentTrail }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const loaded = useRef<{ id: string; before?: TrailDrawing } | undefined>(undefined);
  const { drawing } = trail;
  // The loaded route arrives as a new drawing in the commit that closes
  // the list. Remember it as saved before the player can add to it.
  useLayoutEffect(() => {
    if (open || !loaded.current) return;
    const { id, before } = loaded.current;
    loaded.current = undefined;
    if (drawing && drawing !== before) stored.set(drawing, id);
  }, [open, drawing]);
  return <>
    <Pressable style={({ pressed }) => [styles.trigger, pressed && styles.pressed]} testID="trail-library"
      accessibilityRole="button" accessibilityLabel={t('home.trail.library.title')}
      onPress={() => { triggerHaptic(); setOpen(true); }}>
      <Ionicons name="bookmarks-outline" size={21} color={GameColors.secondaryDark}/>
    </Pressable>
    {open && <TrailLibraryDialog trail={trail} onClose={() => setOpen(false)}
      onLoaded={(id, before) => { loaded.current = { id, before }; setOpen(false); }}/>}
  </>;
}

function TrailLibraryDialog({ trail, onClose, onLoaded }: {
  trail: ApartmentTrail; onClose: () => void; onLoaded: (id: string, before?: TrailDrawing) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { listTrails, saveTrail, readTrail, deleteTrail } = useMemo(() => trailLibrary(userId), [userId]);
  const [trails, setTrails] = useState<TrailEntry[]>();
  const [name, setName] = useState<string>();
  const [question, setQuestion] = useState<Question>();
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const shown = useRef(false);
  const latest = useRef(trail);
  useLayoutEffect(() => { latest.current = trail; });

  const refresh = useCallback(() => listTrails().then(list => { setTrails(list); setNotice(undefined); }, error => {
    reportAppError('trail-library', error);
    setNotice('loadFailed');
  }), [listTrails]);
  useEffect(() => {
    shown.current = true;
    void refresh();
    return () => { shown.current = false; };
  }, [refresh]);

  const { drawing } = trail;
  const savedId = drawing && stored.get(drawing);
  const savedEntry = trails?.find(entry => entry.id === savedId);
  const full = !!trails && trails.length >= TRAIL_LIMIT;
  let number = 1;
  while (number <= TRAIL_LIMIT && trails?.some(entry => sameTrailName(entry.name, t('home.trail.library.defaultName', { number })))) number++;
  const input = name ?? (trails ? t('home.trail.library.defaultName', { number }) : '');
  const title = trailName(input);
  const taken = !!trails?.some(entry => sameTrailName(entry.name, title));
  const canSave = trail.playable && !!trails && !full && !!title && !taken && !busy;

  const message = notice ? t('home.trail.library.' + notice)
    : savedEntry && t('home.trail.library.savedAs', { name: savedEntry.name });
  useEffect(() => { if (message) AccessibilityInfo.announceForAccessibility(message); }, [message]);

  // One storage action at a time, including two taps before React paints.
  const run = (failure: Notice, work: () => Promise<Notice | void>) => {
    if (working.current) return;
    working.current = true;
    triggerHaptic();
    setBusy(true);
    setNotice(undefined);
    setQuestion(undefined);
    void work().catch(error => {
      reportAppError('trail-library', error);
      return failure;
    }).then(result => {
      working.current = false;
      setBusy(false);
      if (result) setNotice(result);
    });
  };
  const save = () => {
    if (canSave) run('saveFailed', async () => {
      const route = trail.saveRoute();
      if (!drawing || !route) return 'saveFailed';
      const next = await saveTrail(title, route);
      stored.set(drawing, next.entry.id);
      setTrails(next.trails);
      setName(undefined);
    });
  };
  const load = (entry: TrailEntry) => run('openFailed', async () => {
    const route = await readTrail(entry);
    // Closing the list while it reads cancels the replacement.
    if (!shown.current) return;
    const before = latest.current.drawing;
    if (!latest.current.loadRoute(route)) return 'noFit';
    onLoaded(entry.id, before);
  });
  const remove = (entry: TrailEntry) => run('deleteFailed', async () => setTrails(await deleteTrail(entry.id)));
  const back = () => question ? setQuestion(undefined) : onClose();

  return <Modal transparent animationType="fade" presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent
    onRequestClose={back}>
    <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
      {/* A tap outside puts the keyboard away before it can lose a typed name. */}
      <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => Keyboard.isVisible() ? Keyboard.dismiss() : back()}/>
      <View style={[styles.space, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none"
        accessibilityViewIsModal onAccessibilityEscape={back}>
        <View style={styles.card}>
          {question ? <ScrollView style={styles.scroll} contentContainerStyle={styles.body} bounces={false}>
            <Text style={styles.title} accessibilityRole="header">
              {t(question.kind === 'open' ? 'home.trail.library.openTitle' : 'home.trail.library.deleteTitle', { name: question.entry.name })}
            </Text>
            <Text style={styles.text}>{t(question.kind === 'open' ? 'home.trail.library.openBody' : 'home.trail.library.deleteBody')}</Text>
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.primary, question.kind === 'delete' && styles.danger, pressed && styles.pressed]}
              accessibilityLabel={t(question.kind === 'open' ? 'home.trail.library.open' : 'home.trail.library.delete')}
              onPress={() => question.kind === 'open' ? load(question.entry) : remove(question.entry)}>
              <Text style={styles.primaryLabel}>{t(question.kind === 'open' ? 'home.trail.library.open' : 'home.trail.library.delete')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
              accessibilityLabel={t('common.cancel')} onPress={back}>
              <Text style={styles.secondaryLabel}>{t('common.cancel')}</Text>
            </Pressable>
          </ScrollView> : <>
            <View style={styles.header}>
              <View style={styles.names}>
                <Text style={styles.title} accessibilityRole="header">{t('home.trail.library.title')}</Text>
                <Text style={styles.caption}>{t('home.trail.library.onDevice')}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose}
                style={({ pressed }) => [styles.icon, pressed && styles.pressed]}>
                <Ionicons name="close" size={24} color={GameColors.text}/>
              </Pressable>
            </View>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.body} bounces={false} keyboardShouldPersistTaps="handled">
              {notice && <Text style={styles.error}>{message}</Text>}
              {notice === 'loadFailed' && <Pressable accessibilityRole="button" accessibilityLabel={t('home.trail.library.retry')}
                style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={() => void refresh()}>
                <Text style={styles.secondaryLabel}>{t('home.trail.library.retry')}</Text>
              </Pressable>}
              {savedEntry ? <View style={styles.saved}>
                <Ionicons name="checkmark-circle" size={22} color={GameColors.success}/>
                <Text style={styles.savedLabel}>{t('home.trail.library.savedAs', { name: savedEntry.name })}</Text>
              </View> : <>
                {!trail.playable ? <Text style={styles.text}>{t('home.trail.library.drawFirst')}</Text>
                  : full ? <Text style={styles.text}>{t('home.trail.library.full')}</Text>
                  : <TextInput style={styles.input} value={input} onChangeText={setName} maxLength={TRAIL_NAME_LIMIT}
                    accessibilityLabel={t('home.trail.library.name')} placeholder={t('home.trail.library.name')}
                    placeholderTextColor={GameColors.textMuted} autoCapitalize="sentences" autoCorrect={false} selectTextOnFocus
                    editable={!!trails && !busy} returnKeyType="done" onSubmitEditing={save}/>}
                {trail.playable && !full && taken && <Text style={styles.error} accessibilityLiveRegion="polite">
                  {t('home.trail.library.nameTaken')}
                </Text>}
                <Pressable accessibilityRole="button" accessibilityLabel={t('home.trail.library.save')} disabled={!canSave}
                  accessibilityState={{ disabled: !canSave, busy }} onPress={save}
                  style={({ pressed }) => [styles.primary, !canSave && styles.disabled, pressed && styles.pressed]}>
                  <Text style={styles.primaryLabel}>{t('home.trail.library.save')}</Text>
                </Pressable>
              </>}
              {trails?.length === 0 && <Text style={styles.text}>{t('home.trail.library.empty')}</Text>}
              {!!trails?.length && <View>
                {trails.map(entry => <View key={entry.id} style={styles.row}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('home.trail.library.openTrail', { name: entry.name })}
                    accessibilityState={{ disabled: busy, selected: entry === savedEntry }} disabled={busy}
                    style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
                    onPress={() => drawing && !savedEntry ? setQuestion({ kind: 'open', entry }) : load(entry)}>
                    <Ionicons name={entry === savedEntry ? 'checkmark-circle' : 'trail-sign-outline'} size={22}
                      color={entry === savedEntry ? GameColors.success : GameColors.secondaryDark}/>
                    <Text style={styles.entryName} numberOfLines={2}>{entry.name}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('home.trail.library.deleteTrail', { name: entry.name })}
                    accessibilityState={{ disabled: busy }} disabled={busy} style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
                    onPress={() => setQuestion({ kind: 'delete', entry })}>
                    <Ionicons name="trash-outline" size={21} color={GameColors.primaryDark}/>
                  </Pressable>
                </View>)}
              </View>}
            </ScrollView>
          </>}
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  // Narrower than Close so the room name keeps its place on small phones.
  trigger: { width: 44, minHeight: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: GameColors.card, borderWidth: 1, borderColor: GameColors.cardBorder },
  overlay: { flex: 1, backgroundColor: 'rgba(45, 52, 54, .45)' },
  space: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  card: { width: '100%', maxWidth: 440, flexShrink: 1, borderRadius: 22, padding: 16, gap: 12, backgroundColor: GameColors.card },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  names: { flex: 1, gap: 2 },
  title: { color: GameColors.text, fontSize: moderateScale(20), fontWeight: '800' },
  caption: { color: GameColors.textMuted, fontSize: moderateScale(14), fontWeight: '600' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 10 },
  text: { color: GameColors.text, fontSize: moderateScale(15), fontWeight: '600' },
  error: { color: GameColors.primaryDark, fontSize: moderateScale(15), fontWeight: '700' },
  input: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, borderColor: GameColors.cardBorder,
    color: GameColors.text, fontSize: moderateScale(17), fontWeight: '700' },
  primary: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: PuzzleColors.primary },
  danger: { backgroundColor: GameColors.primaryDark },
  primaryLabel: { color: 'white', fontSize: moderateScale(17), fontWeight: '800', textAlign: 'center' },
  secondary: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: GameColors.cardBorder },
  secondaryLabel: { color: GameColors.text, fontSize: moderateScale(16), fontWeight: '700', textAlign: 'center' },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: PuzzleColors.successSurface },
  savedLabel: { flex: 1, color: GameColors.text, fontSize: moderateScale(15), fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, borderTopWidth: 1, borderTopColor: GameColors.cardBorder },
  entry: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  entryName: { flex: 1, color: GameColors.text, fontSize: moderateScale(16), fontWeight: '700' },
  icon: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: .42 },
  pressed: { opacity: .7 },
});
