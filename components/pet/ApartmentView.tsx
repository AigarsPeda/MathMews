import { NativeApartment } from '@/components/pet/native/NativeApartment';
import { RecoveryBoundary } from '@/components/recovery/RecoveryBoundary';
import { SceneLoadGuard } from '@/components/recovery/SceneLoadGuard';
import { AppIcon } from '@/components/ui/AppIcon';
import { CAT_SKIN_PREVIEWS, resolveCatSkinId } from '@/constants/cat-skins';
import { GameColors } from '@/constants/game';
import { HOME_ROOM_ICONS, type HomeRoomId } from '@/constants/home-rooms';
import { APARTMENT_START, apartmentCamera, apartmentHit, buildApartment, type ApartmentViewpoint } from '@/utils/home-apartment';
import type { FloorPlanRooms } from '@/utils/home-floor-plan';
import { homeRoomName, type HomeRoomNames } from '@/utils/home-room-names';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  plan: FloorPlanRooms;
  roomId: HomeRoomId;
  catRoomId: HomeRoomId;
  catSkinId?: string;
  catName: string;
  homeRoomNames?: HomeRoomNames;
  onVisit: (room?: HomeRoomId) => void;
  onPlan: () => void;
};

function touches(event: GestureResponderEvent) {
  const { touches } = event.nativeEvent;
  const a = touches[0] ?? event.nativeEvent, b = touches[1] ?? a;
  return { x: (a.locationX + b.locationX) / 2, y: (a.locationY + b.locationY) / 2,
    span: Math.hypot(a.locationX - b.locationX, a.locationY - b.locationY) };
}

function Control({ icon, label, onPress }: {
  icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void;
}) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
    style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
    <Feather name={icon} color={GameColors.secondaryDark} size={22}/>
  </Pressable>;
}

export function ApartmentView({ plan, roomId, catRoomId, catName, catSkinId, homeRoomNames, onPlan, onVisit }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const rooms = useMemo(() => buildApartment(plan), [plan]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [stage, setStage] = useState(0);
  const [ready, setReady] = useState(false);
  const loaded = useCallback(() => setReady(true), []);
  const [view, setView] = useState(APARTMENT_START);
  const frame = useMemo(() => apartmentCamera(size.width, size.height, view), [size, view]);
  const gesture = useRef<{ start: ReturnType<typeof touches>; initial: ApartmentViewpoint; moved: boolean } | null>(null);
  const begin = (e: GestureResponderEvent) => {
    const start = touches(e);
    gesture.current = { start, initial: { ...view, dx: frame.dx, dy: frame.dy }, moved: start.span > 0 };
  };
  const drag = (e: GestureResponderEvent) => {
    const current = gesture.current;
    if (!current) return;
    const { initial, start } = current;
    const { x, y, span } = touches(e);
    if (!!span !== !!start.span) {
      begin(e);
      if (gesture.current) gesture.current.moved = true;
      return;
    }
    if (Math.hypot(x - start.x, y - start.y) < 6 && !current.moved) return;
    current.moved = true;
    const zoom = Math.max(1, Math.min(3, initial.zoom * (span ? span / start.span : 1)));
    const ratio = zoom / initial.zoom;
    setView({ quarter: initial.quarter, zoom,
      dx: zoom === 1 ? 0 : x - size.width / 2 - (start.x - size.width / 2 - initial.dx) * ratio,
      dy: zoom === 1 ? 0 : y - size.height / 2 - (start.y - size.height / 2 - initial.dy) * ratio });
  };
  const release = (e: GestureResponderEvent) => {
    const current = gesture.current;
    gesture.current = null;
    if (!ready || !current || current.moved) return;
    const { locationX: x, locationY: y } = e.nativeEvent;
    if (Math.hypot(x - current.start.x, y - current.start.y) > 8) return;
    const id = apartmentHit(frame, x, y);
    if (id) onVisit(id);
  };
  const turn = (step: number) => setView({ ...APARTMENT_START, quarter: (view.quarter + step + 4) % 4 });
  return <View style={[styles.page, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12 }]}
    accessibilityViewIsModal onAccessibilityEscape={() => onVisit()}>
    <View style={styles.header}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.title}>{t('home.apartment')}</Text>
        <Text style={styles.subtitle}>{t('home.chooseRoom')}</Text>
      </View>
      <Pressable testID="apartment-plan" onPress={onPlan} accessibilityRole="button" accessibilityLabel={t('home.floorPlan')}
        style={({ pressed }) => [styles.plan, pressed && styles.pressed]}>
        <Feather name="map" size={18} color={GameColors.secondaryDark}/>
        <Text style={styles.planText}>2D</Text>
      </Pressable>
      <Control label={t('common.close')} icon="x" onPress={() => onVisit()}/>
    </View>
    <View style={styles.scene} onLayout={({ nativeEvent: { layout: { width, height } } }) => setSize({ width, height })}>
      {size.width > 0 && size.height > 0 && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <RecoveryBoundary scope="apartment" fallback={() => null} onError={onPlan}>
          <SceneLoadGuard ready={ready} stage={stage}>
            <NativeApartment rooms={rooms} frame={frame} quarter={view.quarter} onProgress={setStage} onReady={loaded}/>
          </SceneLoadGuard>
        </RecoveryBoundary>
      </View>}
      {!ready && <View style={styles.loading}><ActivityIndicator color={GameColors.secondaryDark} size="large"/></View>}
      <View testID="apartment-model" style={StyleSheet.absoluteFill} accessible={false}
        onStartShouldSetResponder={() => true} onResponderGrant={begin} onResponderMove={drag}
        onResponderRelease={release} onResponderTerminate={() => { gesture.current = null; }}/>
    </View>
    <View style={styles.tools}>
      <Control icon="rotate-ccw" label={t('home.apartmentLeft')} onPress={() => turn(-1)}/>
      <Control icon={view.zoom > 1 ? 'minimize' : 'zoom-in'}
        label={t(view.zoom > 1 ? 'home.apartmentFit' : 'home.apartmentZoom')}
        onPress={() => setView({ ...APARTMENT_START, quarter: view.quarter, zoom: view.zoom > 1 ? 1 : 1.8 })}/>
      <Control icon="rotate-cw" label={t('home.apartmentRight')} onPress={() => turn(1)}/>
    </View>
    <View style={styles.rooms}>
      {[...rooms].sort((a, b) => Number(!!b.social) - Number(!!a.social)).map(room => {
        const name = homeRoomName(room.id, homeRoomNames, t), selected = room.id === roomId;
        const hasCat = room.id === catRoomId;
        return <Pressable key={room.id} testID={`apartment-room-${room.id}`} onPress={() => onVisit(room.id)}
          accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={hasCat ? t('home.roomWithCat', { room: name, name: catName }) : name}
          style={({ pressed }) => [styles.room, room.social && styles.social, selected && styles.selected, pressed && styles.pressed]}>
          {hasCat ? <Image source={CAT_SKIN_PREVIEWS[resolveCatSkinId(catSkinId)]} style={styles.cat} accessible={false}/> :
            <AppIcon name={HOME_ROOM_ICONS[room.id]} size={room.social ? 21 : 26}/>}
          <Text style={[styles.name, selected && styles.selectedText]} numberOfLines={2} adjustsFontSizeToFit>{name}</Text>
          {selected && !room.social && <Feather name="check" size={17} color="#fff"/>}
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: GameColors.background, alignItems: 'center' },
  header: { paddingHorizontal: 16, flexDirection: 'row', width: '100%', maxWidth: 740, alignItems: 'center', gap: 8 },
  heading: { flex: 1 },
  title: { fontWeight: '800', fontSize: 24, color: GameColors.text },
  subtitle: { fontSize: 15, marginTop: 3, color: GameColors.textMuted },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22, height: 44, paddingHorizontal: 14, backgroundColor: GameColors.card },
  planText: { fontWeight: '700', fontSize: 15, color: GameColors.secondaryDark },
  scene: { width: '100%', flex: 1, overflow: 'hidden' },
  loading: { ...StyleSheet.flatten(StyleSheet.absoluteFill), backgroundColor: GameColors.background, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', padding: 3, borderRadius: 26, backgroundColor: GameColors.card, gap: 10,
    boxShadow: '0 3px 12px rgba(90, 60, 25, .08)', marginBottom: 17 },
  tool: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: GameColors.card },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', maxWidth: 540, justifyContent: 'space-between', rowGap: 9, paddingHorizontal: 16 },
  room: { flexDirection: 'row', gap: 7, alignItems: 'center', backgroundColor: GameColors.card, borderRadius: 17,
    paddingHorizontal: 10, paddingVertical: 8, minHeight: 55, width: '48.7%', borderWidth: 1, borderColor: GameColors.cardBorder },
  social: { width: '32.2%', paddingHorizontal: 6, gap: 3 },
  cat: { width: 25, height: 30 },
  selected: { backgroundColor: '#11655F', borderColor: '#11655F' },
  selectedText: { color: GameColors.card },
  name: { fontWeight: '700', fontSize: 15, color: GameColors.text, flex: 1 },
  pressed: { opacity: .63 },
});
