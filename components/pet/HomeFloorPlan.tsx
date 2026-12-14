import { ApartmentView } from '@/components/pet/ApartmentView';
import { FurnitureFinish } from '@/components/pet/FurnitureFinish';
import { AppIcon } from '@/components/ui/AppIcon';
import { CAT_SKIN_PREVIEWS, resolveCatSkinId } from '@/constants/cat-skins';
import { GameColors } from '@/constants/game';
import type { HomeRoomId } from '@/constants/home-rooms';
import { LANDING, WEST, NORTH, OUTLINE, PARTITIONS, RETURNS, PLAN_HEIGHT, PLAN_WIDTH, PLAN_ROOMS } from '@/constants/apartment-layout';
import { projectPlanRoom, type FloorPlanRooms } from '@/utils/home-floor-plan';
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
  enableApartment?: boolean;
  roomId: HomeRoomId;
  catRoomId: HomeRoomId;
  catSkinId?: string;
  catName: string;
  homeRoomNames?: HomeRoomNames;
  onRename?: (id: HomeRoomId, name: string) => void;
  onSelect: (id: HomeRoomId) => void;
  onClose: () => void;
};

const perimeter = OUTLINE.map(([x, z], i) => [x, z, ...OUTLINE[(i + 1) % OUTLINE.length]]);
function PlanWalls({ rooms, unit }: { rooms: ReturnType<typeof projectPlanRoom>[]; unit: number }) {
  return <>
    {[...perimeter, ...PARTITIONS, ...RETURNS].map(([x, z, endX, endZ], i) => {
      const thickness = unit * (i < perimeter.length ? .32 : .2);
      return <View key={i} style={[styles.wall, {
        left: (Math.min(x, endX) - WEST + .25) * unit - thickness / 2,
        top: (Math.min(z, endZ) - NORTH + .25) * unit - thickness / 2,
        width: thickness + Math.abs(endX - x) * unit, height: thickness + Math.abs(endZ - z) * unit,
      }]}/>;
    })}
    {rooms.map(({ id, door }) => door && <Image key={id} source={require('@/assets/3d/plan/entry.webp')} accessible={false}
      style={{ position: 'absolute', width: door.width * 1.6, height: door.width * 1.6,
        left: door.x - door.width * (door.vertical ? 1.2 : .8), top: door.z - door.width * (door.vertical ? .8 : 1.2),
        transform: [{ rotate: door.vertical ? '-90deg' : '0deg' }, { scaleX: -1 }],
      }}/>)}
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

export function HomeFloorPlan({ plan, enableApartment, roomId, catRoomId, catSkinId, catName, homeRoomNames, onRename, onSelect, onClose }: Props) {
  const { t } = useTranslation();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const closed = useRef(false);
  const [editing, setEditing] = useState<HomeRoomId>();
  const [flat, setFlat] = useState(false);
  const unit = Math.min(540 / PLAN_WIDTH, (width - insets.left - insets.right - 40) / PLAN_WIDTH,
    (height - insets.top - insets.bottom - 128) / PLAN_HEIGHT);
  const planWidth = unit * PLAN_WIDTH, planHeight = unit * PLAN_HEIGHT;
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
    {enableApartment && !flat ? <ApartmentView plan={plan} roomId={roomId} catRoomId={catRoomId}
      catName={catName} catSkinId={catSkinId} homeRoomNames={homeRoomNames} onVisit={close} onPlan={() => setFlat(true)}/>
      : editing && onRename ? <RoomNameEditor defaultName={t(`home.rooms.${editing}`)} name={homeRoomNames?.[editing]}
      onCancel={cancelEdit} onSave={name => { onRename(editing, name); cancelEdit(); }} /> : <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => close()} />
      <View style={[styles.card, { width: planWidth + 20, maxHeight: height - insets.top - insets.bottom - 22 }]} accessibilityViewIsModal onAccessibilityEscape={() => close()}>
        <View style={styles.header}>
          <AppIcon name="home" size={38} />
          <View style={styles.heading}>
            <Text style={styles.title} accessibilityRole="header">{t('home.floorPlan')}</Text>
            <Text style={styles.subtitle}>{t('home.chooseRoom')}</Text>
          </View>
          {enableApartment && <Pressable testID="apartment-3d" accessibilityRole="button" accessibilityLabel={t('home.apartment')}
            onPress={() => setFlat(false)} style={({ pressed }) => [styles.mode, pressed && styles.dimmed]}>
            <Feather name="box" size={18} color={GameColors.secondaryDark}/>
            <Text style={styles.restoreText}>3D</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => close()}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Text style={styles.cross}>×</Text>
          </Pressable>
        </View>
        <ScrollView bounces={false} contentContainerStyle={{ width: planWidth }}>
        <View style={{ width: planWidth, height: planHeight }}>
          <View pointerEvents="none" style={{ width: planWidth, height: planHeight }}>
            <View style={{ position: 'absolute', backgroundColor: '#dfbf95', left: (LANDING[0] - WEST + .25) * unit,
              top: (LANDING[1] - NORTH + .25) * unit, width: (LANDING[2] - LANDING[0]) * unit, height: (LANDING[3] - LANDING[1]) * unit }}/>
            {layout.map(({ id, left, top, width, depth, floor, items, cat }) => (
              <View key={id} style={[styles.floor, { left, top, width, height: depth }]}>
                <Image source={floor} contentFit="fill" accessible={false}
                  style={StyleSheet.absoluteFill} />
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
            <PlanWalls rooms={layout} unit={unit}/>
          </View>
          {layout.map(({ id, left, top, width, depth, cat }, index) => {
            const selected = id === roomId;
            const label = homeRoomName(id, homeRoomNames, t);
            return <Pressable key={id} testID={`home-plan-${id}`} onPress={() => close(id)}
              accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={cat ? t('home.roomWithCat', { room: label, name: catName }) : label}
              style={({ pressed }) => [styles.room, { left, top, width, height: depth }, pressed && styles.pressed]}>
              <View style={[styles.pin, selected && styles.selected]}>
                <Text style={[styles.number, selected && styles.selectedText]}>{index + 1}</Text>
              </View>
            </Pressable>;
          })}
        </View>
        <View style={styles.legend}>
          {layout.map(({ id }, index) => {
            const selected = id === roomId;
            const label = homeRoomName(id, homeRoomNames, t);
            return <View key={id} style={[styles.label, selected && styles.selected]}>
              <Pressable accessible={false} onPress={() => close(id)} style={styles.caption}>
                <Text style={[styles.number, selected && styles.selectedText]}>{index + 1}</Text>
                <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75}
                  style={[styles.roomName, selected && styles.selectedText]}>{label}</Text>
              </Pressable>
              {onRename && <Pressable testID={`rename-room-${id}`} accessibilityRole="button"
                accessibilityLabel={t('home.renameRoom', { room: label })} onPress={() => setEditing(id)}
                style={({ pressed }) => [styles.pencil, pressed && styles.dimmed]}>
                <Feather name="edit-2" size={15} color={selected ? GameColors.card : GameColors.secondaryDark} />
              </Pressable>}
            </View>;
          })}
        </View>
        </ScrollView>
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
  mode: { height: 44, paddingHorizontal: 10, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: GameColors.card },
  floor: { position: 'absolute', overflow: 'hidden', backgroundColor: '#E8C9A6' },
  wall: { position: 'absolute', backgroundColor: '#EAE1D5', borderBottomWidth: 1, borderBottomColor: '#C49978',
    boxShadow: '0 2px 4px rgba(67, 45, 28, .32)' },
  room: { position: 'absolute', justifyContent: 'flex-end', padding: 5 },
  pressed: { backgroundColor: 'rgba(24, 98, 86, .15)' },
  pin: { width: 23, height: 23, alignItems: 'center', justifyContent: 'center', borderRadius: 13,
    backgroundColor: GameColors.card, boxShadow: '0 1px 5px rgba(67, 45, 28, .24)' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 7, marginTop: 12 },
  label: { flexDirection: 'row', alignItems: 'center', width: '49%', minHeight: 46, borderRadius: 16, backgroundColor: GameColors.card },
  caption: { flex: 1, flexDirection: 'row', gap: 7, alignItems: 'center', paddingLeft: 10, paddingVertical: 5, minHeight: 44 },
  number: { fontWeight: '800', fontSize: 13, color: GameColors.secondaryDark },
  roomName: { flex: 1, fontSize: 14, fontWeight: '700', color: GameColors.text },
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
