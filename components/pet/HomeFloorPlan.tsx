import { AppIcon } from '@/components/ui/AppIcon';
import { CAT_SKIN_PREVIEWS, resolveCatSkinId } from '@/constants/cat-skins';
import { GameColors } from '@/constants/game';
import type { HomeRoomId } from '@/constants/home-rooms';
import { Image } from 'expo-image';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Match the shared walls and clear floor beside each doorway in render-floor-plan.py.
const rooms = {
  bedroom:    { left: '0%',  top: '0%',  catLeft: '69%', catTop: '23%' },
  bathroom:   { left: '50%', top: '0%',  catLeft: '3%',  catTop: '36%' },
  livingRoom: { left: '0%',  top: '50%', catLeft: '69%', catTop: '3%' },
  kitchen:    { left: '50%', top: '50%', catLeft: '4%',  catTop: '4%' },
} as const satisfies Record<HomeRoomId, object>;

type Props = {
  roomId: HomeRoomId;
  catRoomId: HomeRoomId;
  catSkinId?: string;
  catName: string;
  onSelect: (id: HomeRoomId) => void;
  onClose: () => void;
};

export function HomeFloorPlan({ roomId, catRoomId, catSkinId, catName, onSelect, onClose }: Props) {
  const { t } = useTranslation();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const closed = useRef(false);
  const size = Math.min(540, width - insets.left - insets.right - 28, height - insets.top - insets.bottom - 116);
  const close = (id?: HomeRoomId) => {
    if (closed.current) return;
    closed.current = true;
    onClose();
    if (id && id !== roomId) onSelect(id);
  };
  return <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => close()}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => close()} />
      <View style={[styles.card, { width: size + 8 }]} accessibilityViewIsModal onAccessibilityEscape={() => close()}>
        <View style={styles.header}>
          <AppIcon name="home" size={38} />
          <View style={styles.heading}>
            <Text style={styles.title} accessibilityRole="header">{t('home.floorPlan')}</Text>
            <Text style={styles.subtitle}>{t('home.chooseRoom')}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => close()}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Text style={styles.cross}>×</Text>
          </Pressable>
        </View>
        <View style={{ width: size, height: size }}>
          <Image source={require('@/assets/3d/home-plan.png')} style={StyleSheet.absoluteFill} accessible={false} />
          {(Object.keys(rooms) as HomeRoomId[]).map(id => {
            const { left, top, catLeft, catTop } = rooms[id];
            const selected = id === roomId;
            const hasCat = id === catRoomId;
            const label = t(`home.rooms.${id}`);
            return <Pressable key={id} testID={`home-plan-${id}`} onPress={() => close(id)}
              accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={hasCat ? t('home.roomWithCat', { room: label, name: catName }) : label}
              style={({ pressed }) => [styles.room, { left, top }, top === '50%' && styles.bottomRoom, pressed && styles.pressed]}>
              {hasCat && <View pointerEvents="none" style={[styles.cat, { left: catLeft, top: catTop }]}>
                <View style={styles.shadow} />
                <Image source={CAT_SKIN_PREVIEWS[resolveCatSkinId(catSkinId)]} style={StyleSheet.absoluteFill} accessible={false} />
              </View>}
              <View style={[styles.label, selected && styles.selected]}>
                {selected && <AppIcon name="check" size={16} />}
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7}
                  style={[styles.roomName, selected && styles.selectedText]}>{label}</Text>
              </View>
            </Pressable>;
          })}
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(43, 32, 29, .48)', justifyContent: 'center', alignItems: 'center' },
  card: { backgroundColor: GameColors.background, borderRadius: 26, alignItems: 'center', paddingBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 10, paddingTop: 13, paddingBottom: 6 },
  heading: { flex: 1 },
  title: { color: GameColors.text, fontSize: 21, fontWeight: '800' },
  subtitle: { color: GameColors.textMuted, fontSize: 14, marginTop: 2 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cross: { color: GameColors.text, fontSize: 29, lineHeight: 32, fontWeight: '500' },
  room: { position: 'absolute', width: '50%', height: '50%', alignItems: 'center', justifyContent: 'flex-end',
    borderRadius: 14, paddingBottom: '6%', paddingHorizontal: '3%' },
  bottomRoom: { paddingBottom: '8%' },
  pressed: { backgroundColor: 'rgba(24, 98, 86, .15)' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 6,
    borderRadius: 18, backgroundColor: GameColors.card, boxShadow: '0 2px 6px rgba(67, 45, 28, .23)' },
  roomName: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: GameColors.text },
  selected: { backgroundColor: '#11655F' },
  selectedText: { color: GameColors.card },
  cat: { position: 'absolute', width: '31%', aspectRatio: 1 },
  shadow: { position: 'absolute', width: '53%', height: '13%', left: '19%', bottom: '10%',
    borderRadius: 20, backgroundColor: 'rgba(67, 45, 28, .23)' },
});
