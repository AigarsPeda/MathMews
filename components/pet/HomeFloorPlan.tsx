import { FurnitureFinish } from '@/components/pet/FurnitureFinish';
import { AppIcon } from '@/components/ui/AppIcon';
import { CAT_SKIN_PREVIEWS, resolveCatSkinId } from '@/constants/cat-skins';
import { GameColors } from '@/constants/game';
import type { HomeRoomId } from '@/constants/home-rooms';
import { PLAN_HEIGHT, PLAN_ROOMS, PLAN_WIDTH, ROOM_WIDTH, projectPlanRoom, type FloorPlanRooms } from '@/utils/home-floor-plan';
import { Image } from 'expo-image';
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  plan: FloorPlanRooms;
  roomId: HomeRoomId;
  catRoomId: HomeRoomId;
  catSkinId?: string;
  catName: string;
  onSelect: (id: HomeRoomId) => void;
  onClose: () => void;
};

const labelOverhang = 15;

function HallWall({ room, unit }: { room: ReturnType<typeof projectPlanRoom>; unit: number }) {
  const { left, top, bottom, door } = room;
  const length = ROOM_WIDTH * unit;
  const y = top + (bottom ? 0 : length);
  const height = unit * .2;
  const wall = (x: number, width: number) => (
    <View style={[styles.wall, { left: left + x, top: y - height / 2, width, height }]} />
  );
  if (!door) return wall(0, length);
  const start = door.center - door.width / 2, end = start + door.width;
  // The door texture includes both jambs, the threshold and its inward swing.
  return <>
    {wall(0, start)}
    {wall(end, length - end)}
    <Image source={require('@/assets/3d/plan/entry.webp')} accessible={false} style={{
      position: 'absolute', width: door.width * 1.6, height: door.width * 1.6,
      left: left + door.center - door.width * .8, top: y - door.width * (bottom ? .4 : 1.2),
      transform: [{ scaleY: bottom ? -1 : 1 }, { scaleX: door.center > length / 2 ? -1 : 1 }],
    }} />
  </>;
}

export function HomeFloorPlan({ plan, roomId, catRoomId, catSkinId, catName, onSelect, onClose }: Props) {
  const { t } = useTranslation();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const closed = useRef(false);
  const unit = Math.min(540 / PLAN_WIDTH, (width - insets.left - insets.right - 40) / PLAN_WIDTH,
    (height - insets.top - insets.bottom - 128) / PLAN_HEIGHT);
  const planWidth = unit * PLAN_WIDTH, planHeight = unit * PLAN_HEIGHT, side = unit * ROOM_WIDTH;
  const layout = useMemo(() => PLAN_ROOMS.map(slot =>
    projectPlanRoom(slot, plan[slot.id], unit, slot.id === catRoomId)), [plan, unit, catRoomId]);
  const close = (id?: HomeRoomId) => {
    if (closed.current) return;
    closed.current = true;
    onClose();
    if (id && id !== roomId) onSelect(id);
  };
  return <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => close()}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => close()} />
      <View style={[styles.card, { width: planWidth + 20 }]} accessibilityViewIsModal onAccessibilityEscape={() => close()}>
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
        <View style={{ width: planWidth, height: planHeight + labelOverhang * 2 }}>
          <View pointerEvents="none" style={[styles.plan, { width: planWidth, height: planHeight }]}>
            {layout.map(({ id, left, top, angle, floor, items, cat }) => (
              <View key={id} style={[styles.floor, { left, top, width: side, height: side }]}>
                <Image source={floor} contentFit="fill" accessible={false}
                  style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${angle}rad` }] }]} />
                {items.map(item => (
                  <View key={item.id} style={{
                    position: 'absolute', left: item.left, top: item.top, width: item.size, height: item.size,
                    transform: [{ rotate: `${item.rotation}rad` }],
                  }}>
                    <Image source={item.source} accessible={false} style={StyleSheet.absoluteFill} />
                    {item.color && <FurnitureFinish model={'plan:' + item.model} color={item.color} size={item.size}/>}
                  </View>
                ))}
                {cat && <View style={[styles.cat, cat]}>
                  <View style={styles.shadow} />
                  <Image source={CAT_SKIN_PREVIEWS[resolveCatSkinId(catSkinId)]} style={StyleSheet.absoluteFill} accessible={false} />
                </View>}
              </View>
            ))}
            <Image source={require('@/assets/3d/plan/walls.webp')} style={StyleSheet.absoluteFill} contentFit="fill" accessible={false} />
            {layout.map(room => <HallWall key={room.id} room={room} unit={unit} />)}
          </View>
          {layout.map(({ id, left, bottom, cat }) => {
            const selected = id === roomId;
            const label = t(`home.rooms.${id}`);
            return <Pressable key={id} testID={`home-plan-${id}`} onPress={() => close(id)}
              accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={cat ? t('home.roomWithCat', { room: label, name: catName }) : label}
              style={({ pressed }) => [styles.room, { left, width: side, height: side + unit * .25 + labelOverhang },
                bottom ? styles.lower : styles.upper, pressed && styles.pressed]}>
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
  card: { backgroundColor: GameColors.background, borderRadius: 26, alignItems: 'center', paddingBottom: 15 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 10, paddingTop: 13, paddingBottom: 14 },
  heading: { flex: 1 },
  title: { color: GameColors.text, fontSize: 21, fontWeight: '800' },
  subtitle: { color: GameColors.textMuted, fontSize: 14, marginTop: 2 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cross: { color: GameColors.text, fontSize: 29, lineHeight: 32, fontWeight: '500' },
  plan: { top: labelOverhang, backgroundColor: '#B27B53', borderRadius: 5, boxShadow: '0 3px 0 #845638', overflow: 'hidden' },
  floor: { position: 'absolute', overflow: 'hidden', backgroundColor: '#E8C9A6' },
  wall: { position: 'absolute', backgroundColor: '#EAE1D5', borderBottomWidth: 1, borderBottomColor: '#C49978',
    boxShadow: '0 2px 4px rgba(67, 45, 28, .32)' },
  room: { position: 'absolute', alignItems: 'center', borderRadius: 8, paddingHorizontal: 4 },
  upper: { top: 0 },
  lower: { bottom: 0, justifyContent: 'flex-end' },
  pressed: { backgroundColor: 'rgba(24, 98, 86, .15)' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 6,
    borderRadius: 18, backgroundColor: GameColors.card, boxShadow: '0 2px 6px rgba(67, 45, 28, .23)' },
  roomName: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: GameColors.text },
  selected: { backgroundColor: '#11655F' },
  selectedText: { color: GameColors.card },
  cat: { position: 'absolute' },
  shadow: { position: 'absolute', width: '53%', height: '13%', left: '19%', bottom: '10%',
    borderRadius: 20, backgroundColor: 'rgba(67, 45, 28, .23)' },
});
