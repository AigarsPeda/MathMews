import { homeRoomName, type HomeRoomNames } from '@/utils/home-room-names';
import { HomeFloorPlan } from '@/components/pet/HomeFloorPlan';
import { AppIcon } from '@/components/ui/AppIcon';
import { GameColors } from '@/constants/game';
import { HOME_ROOM_IDS, type HomeRoomId } from '@/constants/home-rooms';
import { moderateScale } from '@/utils/scale';
import type { FloorPlanRooms } from '@/utils/home-floor-plan';
import { useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

// Reuses the space formerly occupied by the selector above the room. The
// artwork keeps its viewport dimensions and saved placements across the change.
export const ROOM_NAVIGATION_HEIGHT = 44 + moderateScale(8);

export function RoomNavigation({ enableApartment, roomId, catRoomId, catSkinId, catName, floorPlanRef, homeRoomNames, onRename, disabled, onVisit }: {
  enableApartment?: boolean;
  roomId: HomeRoomId;
  homeRoomNames?: HomeRoomNames;
  onRename?: (id: HomeRoomId, name: string) => void;
  floorPlanRef?: RefObject<FloorPlanRooms>;
  catRoomId: HomeRoomId;
  catSkinId?: string;
  catName: string;
  disabled: boolean;
  onVisit: (id: HomeRoomId) => void;
}) {
  const { t } = useTranslation();
  const [plan, setPlan] = useState<FloorPlanRooms>();
  if (plan && disabled) setPlan(undefined);
  const openPlan = () => { if (!disabled) setPlan({ ...floorPlanRef?.current }); };
  const overview = t(enableApartment ? 'home.apartment' : 'home.floorPlan');
  const index = HOME_ROOM_IDS.indexOf(roomId);
  const previous = HOME_ROOM_IDS[index - 1], next = HOME_ROOM_IDS[index + 1];
  const visit = (id: HomeRoomId | undefined) => { if (id && !disabled) onVisit(id); };
  return <View style={styles.navigation}>
    {!enableApartment && <Pressable style={styles.arrow} disabled={disabled || !previous}
      accessibilityRole="button" accessibilityLabel={previous ? t('home.viewRoom', { room: homeRoomName(previous, homeRoomNames, t) }) : t('home.previousRoom')}
      onPress={() => visit(previous)}>
      <AppIcon name="chevron-right" size={16} style={{ transform: [{ rotate: '180deg' }], opacity: disabled || !previous ? .25 : 1 }} />
    </Pressable>}
    <Pressable testID="open-home-plan" style={({ pressed }) => [styles.current, pressed && styles.pressed]}
      onPress={openPlan} disabled={disabled} accessibilityRole="adjustable"
      accessibilityLabel={`${homeRoomName(roomId, homeRoomNames, t)}, ${overview}`}
      accessibilityValue={{ min: 1, max: HOME_ROOM_IDS.length, now: index + 1, text: t('home.roomPosition', { current: index + 1, total: HOME_ROOM_IDS.length }) }}
      accessibilityState={{ disabled, expanded: !!plan }}
      accessibilityActions={[{ name: 'activate', label: overview },
        { name: 'decrement', label: t('home.previousRoom') }, { name: 'increment', label: t('home.nextRoom') }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === 'activate') openPlan();
        if (actionName === 'increment') visit(next);
        if (actionName === 'decrement') visit(previous);
      }}>
      <AppIcon name="home" size={26} />
      <View style={styles.titles}>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75}>{homeRoomName(roomId, homeRoomNames, t)}</Text>
        <Text style={styles.plan} numberOfLines={1} adjustsFontSizeToFit>{overview}</Text>
      </View>
      <AppIcon name="chevron-up" size={14} />
    </Pressable>
    {!enableApartment && <Pressable style={styles.arrow} disabled={disabled || !next}
      accessibilityRole="button" accessibilityLabel={next ? t('home.viewRoom', { room: homeRoomName(next, homeRoomNames, t) }) : t('home.nextRoom')}
      onPress={() => visit(next)}>
      <AppIcon name="chevron-right" size={16} style={{ opacity: disabled || !next ? .25 : 1 }} />
    </Pressable>}
    {plan && !disabled && <HomeFloorPlan enableApartment={enableApartment} roomId={roomId} catRoomId={catRoomId} plan={plan}
      homeRoomNames={homeRoomNames} onRename={onRename}
      catName={catName} catSkinId={catSkinId} onClose={() => setPlan(undefined)} onSelect={visit} />}
  </View>;
}

const styles = StyleSheet.create({
  navigation: { position: 'absolute', bottom: 0, left: 0, right: 0, height: ROOM_NAVIGATION_HEIGHT,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  current: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, maxWidth: '65%',
    height: 44, paddingHorizontal: 13, borderRadius: 16, backgroundColor: GameColors.card,
    borderWidth: 1, borderColor: GameColors.cardBorder },
  titles: { flexShrink: 1, alignItems: 'center' },
  name: { fontSize: 14, fontWeight: '700', color: GameColors.text },
  plan: { fontSize: 12, fontWeight: '600', color: GameColors.secondaryDark },
  pressed: { backgroundColor: '#E8F8F5' },
});
