import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { GameColors } from '@/constants/game';
import { petEarAt, petZoneAt, type CatPetting } from '@/utils/cat-petting';
import type { CareView } from '@/utils/room-camera';

type Props = { petting: CatPetting; camera: SharedValue<CareView>; reduceMotion: boolean };

// Filament reads the pointer directly on its drawing thread.
function setTouch({ touch }: CatPetting, value?: CatPetting['touch']['value']) {
  touch.value = value;
}

function resetPetting(petting: CatPetting) {
  setTouch(petting);
  petting.areas.value = undefined;
}

export function CatPettingSurface({ petting, camera, reduceMotion }: Props) {
  const { t } = useTranslation();
  const last = useRef<{ x: number; y: number; heartAt: number } | undefined>(undefined);
  const heart = useSharedValue({ x: 0, y: 0 });
  const fade = useSharedValue(1);
  const heartStyle = useAnimatedStyle(() => {
    const { x, y } = heart.get(), progress = fade.get();
    return { opacity: 1 - progress * progress, transform: [
      { translateX: x - 13 }, { translateY: y - 45 - (reduceMotion ? 0 : 44 * progress) },
    ] };
  });
  useEffect(() => () => resetPetting(petting), [petting]);
  function release() {
    last.current = undefined;
    setTouch(petting);
  }
  function stroke({ nativeEvent }: GestureResponderEvent) {
    const areas = petting.areas.value;
    const touch = petting.touch.value;
    if (!areas || touch === 'done') return;
    if (nativeEvent.touches.length > 1) return release();
    const view = camera.get();
    const x = nativeEvent.locationX, y = nativeEvent.locationY;
    const ear = petEarAt({ x, y }, view, areas);
    const zone = ear !== undefined ? 'petHead' : petZoneAt({ x, y }, view, areas, touch?.zone);
    if (!zone) return release();
    const from = last.current;
    const travel = from ? Math.hypot(x - from.x, y - from.y) / (areas.unit * view.scale) : 0;
    setTouch(petting, { zone, ear, distance: (touch?.distance ?? 0) + travel });
    const now = Date.now();
    const show = !from || now - from.heartAt > 480;
    last.current = { x, y, heartAt: show ? now : from.heartAt };
    if (show) {
      heart.set({ x, y });
      fade.set(0);
      fade.set(withTiming(1, { duration: 600 }));
    }
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View testID="cat-petting-surface" style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => true} onResponderGrant={stroke} onResponderMove={stroke}
        onResponderRelease={release} onResponderTerminate={release} onResponderTerminationRequest={() => false} />
      <Animated.View pointerEvents="none" style={[styles.heart, heartStyle]}>
        <AppIcon name="heart" size={26} />
      </Animated.View>
      <View style={styles.bar} pointerEvents="box-none">
        <View style={styles.hint} pointerEvents="none">
          <AppIcon name="paw" size={20} />
          <Text style={styles.text}>{t('home.petStrokeHint')}</Text>
        </View>
        <Pressable testID="petting-done" accessibilityRole="button" accessibilityLabel={t('common.done')}
          style={styles.done} onPress={() => setTouch(petting, 'done')}>
          <AppIcon name="check" size={25} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heart: { position: 'absolute', top: 0, left: 0 },
  bar: { position: 'absolute', bottom: 5, left: 12, right: 12, flexDirection: 'row', gap: 8,
    alignItems: 'center', justifyContent: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: GameColors.background,
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 22, flexShrink: 1 },
  text: { fontSize: 14, fontWeight: '600', color: GameColors.text, flexShrink: 1 },
  done: { width: 44, height: 44, backgroundColor: GameColors.card, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center' },
});
