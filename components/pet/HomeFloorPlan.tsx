import { FurnitureFinish } from '@/components/pet/FurnitureFinish';
import { AppIcon } from '@/components/ui/AppIcon';
import { CAT_SKIN_PREVIEWS, resolveCatSkinId } from '@/constants/cat-skins';
import { GameColors } from '@/constants/game';
import type { HomeRoomId } from '@/constants/home-rooms';
import { PLAN_HEIGHT, PLAN_ROOMS, PLAN_WIDTH, ROOM_WIDTH, projectPlanRoom, type FloorPlanRooms } from '@/utils/home-floor-plan';
import { cleanRoomName, homeRoomName, ROOM_NAME_LIMIT, type HomeRoomNames } from '@/utils/home-room-names';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  plan: FloorPlanRooms;
  roomId: HomeRoomId;
  catRoomId: HomeRoomId;
  catSkinId?: string;
  catName: string;
  homeRoomNames?: HomeRoomNames;
  onRename?: (id: HomeRoomId, name: string) => void;
  onSelect: (id: HomeRoomId) => void;
  onClose: () => void;
};

const labelOverhang = 15;

// Balance long labels at a space so the type can shrink before a word breaks.
function planLines(name: string) {
  if (name.length <= 12) return [name];
  const middle = name.length / 2;
  const before = name.lastIndexOf(' ', middle);
  const after = name.indexOf(' ', middle);
  const split = after < 0 || (before >= 0 && middle - before < after - middle) ? before : after;
  return split < 0 ? [name] : [name.slice(0, split), name.slice(split + 1)];
}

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

function RoomNameEditor({ name, defaultName, onSave, onCancel }: {
  name?: string; defaultName: string; onSave: (name: string) => void; onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(name ?? '');
  const value = cleanRoomName(draft);
  const save = () => {
    if (value) onSave(value === defaultName ? '' : value);
  };
  return <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onCancel} />
    <View style={styles.editor} accessibilityViewIsModal onAccessibilityEscape={onCancel}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.editorContent}>
        <Text style={styles.title} accessibilityRole="header">{t('home.roomNameTitle')}</Text>
        <TextInput testID="room-name-input" autoFocus selectTextOnFocus clearButtonMode="while-editing" autoCorrect={false}
          accessibilityLabel={t('home.roomNameTitle')} returnKeyType="done" onSubmitEditing={save}
          style={styles.input} maxLength={ROOM_NAME_LIMIT} placeholder={defaultName}
          placeholderTextColor={GameColors.textMuted} value={draft} onChangeText={setDraft} />
        {name && <Pressable testID="room-name-restore" accessibilityRole="button"
          onPress={() => onSave('')} style={({ pressed }) => [styles.restore, pressed && styles.pressed]}>
          <Feather name="rotate-ccw" size={16} color={GameColors.secondaryDark} />
          <Text style={styles.restoreText}>{t('home.restoreRoomName', { room: defaultName })}</Text>
        </Pressable>}
        <View style={styles.actions}>
          <Pressable testID="room-name-cancel" accessibilityRole="button" onPress={onCancel}
            style={({ pressed }) => [styles.action, styles.cancel, pressed && styles.pressed]}>
            <Text style={styles.actionText}>{t('common.cancel')}</Text>
          </Pressable>
          <Pressable testID="room-name-save" accessibilityRole="button" disabled={!value} onPress={save}
            style={({ pressed }) => [styles.action, styles.selected, (!value || pressed) && styles.dimmed]}>
            <Text style={[styles.actionText, styles.selectedText]}>{t('home.saveRoomName')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  </KeyboardAvoidingView>;
}

export function HomeFloorPlan({ plan, roomId, catRoomId, catSkinId, catName, homeRoomNames, onRename, onSelect, onClose }: Props) {
  const { t } = useTranslation();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const closed = useRef(false);
  const [editing, setEditing] = useState<HomeRoomId>();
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
  const cancelEdit = () => setEditing(undefined);
  return <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={editing ? cancelEdit : () => close()}>
    {editing && onRename ? <RoomNameEditor defaultName={t(`home.rooms.${editing}`)} name={homeRoomNames?.[editing]}
      onCancel={cancelEdit} onSave={name => { onRename(editing, name); cancelEdit(); }} /> : <View style={styles.overlay}>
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
            const label = homeRoomName(id, homeRoomNames, t);
            return <View key={id} style={[styles.room, { left, width: side, height: side + unit * .25 + labelOverhang },
              bottom ? styles.lower : styles.upper]}>
              <Pressable testID={`home-plan-${id}`} onPress={() => close(id)}
                accessibilityRole="button" accessibilityState={{ selected }}
                accessibilityLabel={cat ? t('home.roomWithCat', { room: label, name: catName }) : label}
                style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.pressed]} />
              <View pointerEvents="box-none" style={[styles.label, selected && styles.selected]}>
                <View pointerEvents="none" style={styles.caption} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  {selected && <AppIcon name="check" size={16} />}
                  <View style={styles.lines}>
                    {planLines(label).map((line, index) => (
                      <Text key={index} numberOfLines={line.length > 14 ? 2 : 1} adjustsFontSizeToFit minimumFontScale={.7}
                        style={[styles.roomName, selected && styles.selectedText]}>{line}</Text>
                    ))}
                  </View>
                </View>
                {onRename && <Pressable testID={`rename-room-${id}`} accessibilityRole="button"
                  accessibilityLabel={t('home.renameRoom', { room: label })} onPress={() => setEditing(id)}
                  style={({ pressed }) => [styles.pencil, pressed && styles.dimmed]}>
                  <Feather name="edit-2" size={15} color={selected ? GameColors.card : GameColors.secondaryDark} />
                </Pressable>}
              </View>
            </View>;
          })}
        </View>
      </View>
    </View>}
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
  label: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%',
    borderRadius: 22, backgroundColor: GameColors.card, boxShadow: '0 2px 6px rgba(67, 45, 28, .23)' },
  caption: { flexShrink: 1, flexDirection: 'row', gap: 4, alignItems: 'center', paddingLeft: 12, paddingVertical: 6 },
  lines: { flexShrink: 1 },
  roomName: { fontSize: 14, fontWeight: '700', color: GameColors.text, textAlign: 'center' },
  pencil: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  editor: { backgroundColor: GameColors.background, borderRadius: 26, width: '90%', maxWidth: 380, maxHeight: '90%' },
  editorContent: { padding: 20, gap: 14 },
  input: { borderWidth: 2, borderColor: GameColors.secondaryDark, borderRadius: 14, paddingHorizontal: 14,
    paddingVertical: 12, backgroundColor: GameColors.card, color: GameColors.text, fontSize: 18, minHeight: 52 },
  restore: { flexDirection: 'row', gap: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  restoreText: { flexShrink: 1, fontSize: 16, fontWeight: '600', color: GameColors.secondaryDark },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', padding: 6 },
  cancel: { backgroundColor: GameColors.card, borderWidth: 1, borderColor: GameColors.cardBorder },
  actionText: { fontSize: 16, fontWeight: '700', color: GameColors.text, textAlign: 'center' },
  dimmed: { opacity: .5 },
  selected: { backgroundColor: '#11655F' },
  selectedText: { color: GameColors.card },
  cat: { position: 'absolute' },
  shadow: { position: 'absolute', width: '53%', height: '13%', left: '19%', bottom: '10%',
    borderRadius: 20, backgroundColor: 'rgba(67, 45, 28, .23)' },
});
