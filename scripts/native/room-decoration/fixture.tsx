import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, Stack } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CAT_DECORATION_CATALOG } from '@/constants/cat-decorations';
import { GameColors } from '@/constants/game';
import { modular, parts, type Kind } from './furniture';
import { Guides } from './Guides';
import { Scene } from './Scene';
import { useGestures } from './use-gestures';

type ToolProps = {
  icon: ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void;
  active?: boolean; disabled?: boolean; danger?: boolean;
};
function Tool({ icon, label, active, danger, disabled, onPress }: ToolProps) {
  const color = active ? GameColors.card : danger ? GameColors.primaryDark : GameColors.secondaryDark;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected: active }}
    accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.tool, active && styles.active, (pressed || disabled) && styles.dim]}>
    <Ionicons name={icon} size={21} color={color}/>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color }]}>{label}</Text>
  </Pressable>;
}

const kinds = Object.keys(parts) as Kind[];
function Shelf({ add }: { add: (kind: Kind) => void }) {
  const { t } = useTranslation(undefined, { keyPrefix: 'developer.decoration' });
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
    {kinds.map(kind => <Pressable key={kind} accessibilityRole="button"
      accessibilityLabel={`${t('add')} · ${t('items.' + kind)}`} onPress={() => add(kind)}
      style={({ pressed }) => [styles.card, pressed && styles.dim]}>
      <Image contentFit="contain" source={CAT_DECORATION_CATALOG[parts[kind].model].source} style={styles.thumb}/>
      <Ionicons style={styles.plus} name="add-circle" color={GameColors.secondaryDark} size={17}/>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{t('items.' + kind)}</Text>
    </Pressable>)}
  </ScrollView>;
}

export default function RoomDecorationFixture() {
  const { t } = useTranslation(undefined, { keyPrefix: 'developer.decoration' });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [grid, setGrid] = useState(false);
  const [ready, setReady] = useState(false);
  const { state, dispatch, lens, move, top, toggleView, handlers } = useGestures(size);
  const selected = move?.item ?? state.items.find(item => item.id === state.selected);
  const error = move ? (move.blocked ? 'blocked' : undefined) : state.error;
  const hint = error ?? (move?.action ?? (!selected ? 'hint' : modular(selected.kind) ? 'module' : 'select'));

  if (!__DEV__) return <Redirect href="/"/>;
  return <SafeAreaView style={styles.screen} edges={['bottom']}>
    {/* Horizontal drags belong to the room, including near the edge of the display. */}
    <Stack.Screen options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}/>
    <View style={styles.row}>
      <Tool icon="arrow-undo" label={t('undo')} disabled={!state.history.length} onPress={() => dispatch({ type: 'undo' })}/>
      <Tool icon="grid-outline" label={t('grid')} active={grid} onPress={() => setGrid(value => !value)}/>
      <Tool icon={top ? 'cube-outline' : 'layers-outline'} label={t(top ? 'orbit' : 'top')} active={top} onPress={toggleView}/>
      <Tool icon="refresh" label={t('reset')} onPress={() => { dispatch({ type: 'reset' }); setGrid(false); }}/>
    </View>
    <View style={styles.stage} onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
      {size.width > 0 && size.height > 0 && <>
        <Scene frame={lens} items={move?.items ?? state.items} dragging={move?.item.id}
          push={move?.push} onReady={setReady}/>
        <Guides frame={lens} item={selected} grid={grid} blocked={move?.blocked}/>
        {ready ? <View testID="decoration-viewport" style={StyleSheet.absoluteFill} {...handlers}/>
          : <ActivityIndicator style={StyleSheet.absoluteFill} color={GameColors.secondaryDark} size="large"/>}
      </>}
    </View>
    <View style={styles.tray}>
      <Text style={styles.caption} numberOfLines={1} adjustsFontSizeToFit>
        {selected ? t('items.' + selected.kind) : t('add')}
      </Text>
      <Text style={[styles.hint, !!error && styles.error]} accessibilityLiveRegion="polite" numberOfLines={2} adjustsFontSizeToFit>{t(hint)}</Text>
      <View style={styles.actions}>
        {selected ? <View style={styles.row}>
          <Tool icon="sync" label={t('rotate')} onPress={() => dispatch({ type: 'rotate' })}/>
          <Tool icon="copy-outline" label={t('copy')} onPress={() => dispatch({ type: 'copy' })}/>
          <Tool icon="trash-outline" danger label={t('remove')} onPress={() => dispatch({ type: 'remove' })}/>
          <Tool icon="checkmark" active label={t('done')} onPress={() => dispatch({ type: 'select' })}/>
        </View> : <Shelf add={kind => dispatch({ type: 'add', kind })}/>}
      </View>
      <Text style={styles.note} numberOfLines={1} adjustsFontSizeToFit>{t(selected ? 'sandbox' : 'zoom')}</Text>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: GameColors.background },
  stage: { flex: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' },
  tool: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: GameColors.card,
    minHeight: 54, gap: 3, paddingHorizontal: 4, borderWidth: 1, borderColor: GameColors.cardBorder },
  dim: { opacity: .46 },
  active: { backgroundColor: GameColors.secondaryDark, borderColor: GameColors.secondaryDark },
  label: { fontWeight: '700', fontSize: 13, color: GameColors.text },
  tray: { paddingTop: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: GameColors.card },
  caption: { fontSize: 17, fontWeight: '800', color: GameColors.text, marginHorizontal: 16 },
  hint: { fontSize: 14, lineHeight: 18, height: 38, marginTop: 3, marginHorizontal: 16, color: GameColors.textMuted },
  error: { color: GameColors.primaryDark, fontWeight: '700' },
  actions: { height: 82, justifyContent: 'center' },
  shelf: { paddingHorizontal: 12, gap: 8, alignItems: 'center' },
  card: { width: 76, height: 76, gap: 2, alignItems: 'center', justifyContent: 'center', borderRadius: 16,
    backgroundColor: GameColors.background, paddingHorizontal: 5 },
  thumb: { height: 48, width: 60 },
  plus: { position: 'absolute', top: 3, right: 3 },
  note: { marginHorizontal: 14, textAlign: 'center', color: GameColors.textMuted, fontSize: 12, paddingVertical: 6 },
});
