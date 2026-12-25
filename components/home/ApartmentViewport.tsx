import { useTranslation } from 'react-i18next';
import type { HouseholdControls } from '@/utils/household-tasks';
import { NativeRoomScene, type NativeRoomPicker } from '@/components/pet/native/NativeRoomScene';
import type { HomeRoomId } from '@/constants/home-rooms';
import { ActionPopover, type ActionMenuRow } from '@/components/ui/AppActionMenu';
import type { RoomActivityOptions } from '@/utils/room-activities';
import type { ApartmentTarget } from '@/utils/apartment-world';
import { GameColors } from '@/constants/game';
import { APARTMENT_ORIGIN, apartmentObjects, apartmentOffset, decorationFocus, roomOffset, followJourney } from '@/utils/apartment-world';
import { apartmentRoomAt, type ApartmentFinishes } from '@/utils/home-apartment';
import { behindRoomWall } from '@/utils/apartment-walls';
import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { unprojectApartmentFloor, zoomApartmentPoint, type ApartmentLens } from '@/utils/native-room-camera';
import { APARTMENT_PAN_DISTANCE, APARTMENT_ZOOM, apartmentFrame } from '@/utils/room-camera';
import { moderateScale } from '@/utils/scale';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { useAnimatedReaction, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

type Scene = ComponentProps<typeof NativeRoomScene>;
type Room = {
  scene: Scene;
  activity: RoomActivityOptions;
  editingY: number;
  x: SharedValue<number>;
  y: SharedValue<number>;
  centerAtZoom: (zoom: number) => void;
  menu: (id: string) => { label: string; actions: ActionMenuRow[] } | undefined;
};
type Rooms = Partial<Record<HomeRoomId, Room>>;

// Only the viewport subscribes. The room controls and their activity schedulers
// publish their inputs without re-rendering each other or the Home screen.
export function createApartmentViewport() {
  const notices = new Set<HouseholdControls['notify']>();
  let catSeat: ReturnType<HouseholdControls['catSeat']>;
  const household: HouseholdControls = {
    catSeat: () => catSeat,
    reserveCat(seat) { catSeat = seat; },
    notify(task, state) { notices.forEach(listener => listener(task, state)); },
  };
  let rooms: Rooms = {};
  // Keep the architecture stable when only furniture or animation changes.
  let finishes: ApartmentFinishes = {};
  let worlds: Partial<Record<HomeRoomId, Scene['world']>> = {};
  let snapshot = { rooms, worlds };
  const listeners = new Set<() => void>();
  const notify = () => {
    snapshot = { rooms, worlds };
    listeners.forEach(fn => fn());
  };
  return {
    household,
    subscribeNotice(listener: HouseholdControls['notify']) {
      notices.add(listener);
      return () => { notices.delete(listener); };
    },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    read: () => snapshot,
    readFinishes: () => finishes,
    decorationRoom(id: HomeRoomId) {
      const scene = rooms[id]?.scene;
      if (!scene?.careView || scene.editing) return id;
      return decorationFocus(id, scene.careView.get(), scene.world.width, scene.world.height);
    },
    remove(id: HomeRoomId) {
      rooms = { ...rooms };
      delete rooms[id];
      finishes = { ...finishes };
      delete finishes[id];
      worlds = { ...worlds };
      delete worlds[id];
      notify();
    },
    publish(id: HomeRoomId, room: Room) {
      rooms = { ...rooms, [id]: room };
      const { roomId: wallId, floorId } = room.scene;
      const previous = finishes[id];
      if (!previous || previous.wallId !== wallId || previous.floorId !== floorId) {
        finishes = { ...finishes, [id]: { wallId, floorId } };
      }
      if (worlds[id] !== room.scene.world) worlds = { ...worlds, [id]: room.scene.world };
      notify();
    },
  };
}

export type ApartmentStore = ReturnType<typeof createApartmentViewport>;

export function ApartmentRoom({ store, children, activity, editingY, x, y, centerAtZoom, menu }: Omit<Room, 'scene'> & {
  store?: ApartmentStore; children: ReactElement<Scene>;
}) {
  const scene = children.props;
  const id = scene.homeRoomId;
  useLayoutEffect(() => () => { if (id) store?.remove(id); }, [store, id]);
  useLayoutEffect(() => {
    if (store && scene.homeRoomId) return store.publish(scene.homeRoomId, { scene, activity, editingY, x, y, centerAtZoom, menu });
  }, [store, scene, activity, editingY, x, y, centerAtZoom, menu]);
  return store ? null : children;
}

export const ApartmentViewport = memo(function ApartmentViewport({ store, focus, cat }: {
  store: ApartmentStore; focus: HomeRoomId; cat: HomeRoomId;
}) {
  const { rooms, worlds } = useSyncExternalStore(store.subscribe, store.read);
  const owner = rooms[cat], viewer = rooms[focus];
  if (!owner || !viewer || !viewer.scene.world.width) return null;
  return <Drawing store={store} owner={owner} viewer={viewer} worlds={worlds}/>;
});

function Drawing({ owner, viewer, worlds, store }: { owner: Room; viewer: Room; worlds: ReturnType<ApartmentStore['read']>['worlds']; store: ApartmentStore }) {
  const base = owner.scene, lens = viewer.scene;
  const origin = base.homeRoomId!, focus = lens.homeRoomId!;
  const { width, height } = lens.world;
  const { x, y } = viewer;
  const editing = !!lens.editing;
  const editingY = editing ? viewer.editingY : 0;
  const editor = useMemo(() => editing ? {
    offset: apartmentOffset(focus), prefix: focus === origin ? '' : focus + ':',
  } : undefined, [editing, focus, origin]);
  const scale = lens.manualScale!, view = lens.careView!;
  const shift = useMemo(() => roomOffset(APARTMENT_ORIGIN, focus, width), [focus, width]);
  // One camera for the lifetime of the apartment. Discard notifications from
  // a retired gesture when its controls reset to their local resting point.
  const active = useSharedValue(focus);
  const camera = useSharedValue<ApartmentLens>({ x: shift.x, y: shift.y, scale: 1 });
  useLayoutEffect(() => { active.set(focus); }, [active, focus]);
  useAnimatedReaction(() => {
    if (active.get() !== focus) return null;
    const frame = editing ? { x: 0, y: 0, scale: 1 } : view.get();
    // Publish the room and the pinch together. Scaling the Metal layer would
    // stretch its existing pixels instead of rendering the close-up at Retina resolution.
    const zoom = scale.get(), dx = x.get(), dy = y.get() + editingY;
    const manual = zoom === 1 && !dx && !dy ? undefined : { x: dx, y: dy, scale: zoom };
    return { x: frame.x + shift.x * frame.scale, y: frame.y + shift.y * frame.scale, scale: frame.scale, manual };
  }, frame => {
    if (frame) camera.set(frame);
  });
  const picker = useRef<NativeRoomPicker | undefined>(undefined);
  const layout = useMemo(() => apartmentObjects(worlds, origin), [worlds, origin]);
  const journey = !editing && base.travel?.apartment && focus === origin && base.followCat ? base.travel : undefined;
  const follow = useMemo(() => journey && followJourney(origin, journey), [journey, origin]);
  const { pickerRef } = lens;
  useLayoutEffect(() => {
    if (!pickerRef) return;
    const target = async (x: number, y: number) => {
      // Touch layers still follow the UI pan and pinch. Convert their local
      // coordinates back to pixels of the fixed-size native surface.
      const point = zoomApartmentPoint(x, y, width, height, camera.get().manual);
      const id = await picker.current?.pick(point.x, point.y);
      if (!id || pickerRef.current !== local) return;
      if (id === 'resident:alex' || id === 'resident:mia') return { room: focus, id };
      return layout.targets.get(id);
    };
    const local: NativeRoomPicker = {
      target,
      pick: async (x, y) => {
        const hit = await target(x, y);
        return hit?.room === focus ? hit.id : undefined;
      },
    };
    pickerRef.current = local;
    return () => { if (pickerRef.current === local) pickerRef.current = undefined; };
  }, [pickerRef, focus, layout, camera, width, height]);
  const ready = useCallback(() => {
    for (const room of Object.values(store.read().rooms)) room.scene.onSceneReady?.();
  }, [store]);
  return <View style={[styles.clip, { width, height }]} pointerEvents="none">
    <NativeRoomScene {...base} catPresent journey={follow} homeRoomId={APARTMENT_ORIGIN} pickerRef={picker} careView={camera} manualScale={undefined}
      householdControls={store.household} apartmentObjects={layout} apartmentFocus={focus} transitioning={lens.transitioning}
      onHouseholdLine={lens.onHouseholdLine} puzzleClock={lens.puzzleClock}
      apartmentEditor={editor} editingObject={editing ? lens.editingObject : undefined} previewReset={editing ? lens.previewReset : undefined}
      dragMotion={editing ? lens.dragMotion : undefined} dragBase={editing ? lens.dragBase : undefined}
      spotlightAim={editing ? lens.spotlightAim : undefined} editing={editing} paused={false} onSceneReady={ready}/>
  </View>;
}

const styles = StyleSheet.create({
  notice: { position: 'absolute', top: 10, alignSelf: 'center', maxWidth: '90%', paddingVertical: 8, paddingHorizontal: 14,
    backgroundColor: GameColors.card, borderRadius: 16, borderColor: GameColors.cardBorder, borderWidth: 1 },
  message: { color: GameColors.text, fontSize: moderateScale(14), fontWeight: '700', textAlign: 'center' },
  clip: { position: 'absolute', top: 0, alignSelf: 'center', overflow: 'hidden', backgroundColor: GameColors.background,
    borderTopLeftRadius: moderateScale(16), borderTopRightRadius: moderateScale(16) },
});

// Filament resolves the frontmost mesh, including objects across an open
// boundary and the moving cat. Keep gestures and the editor on their own layers.
export function ApartmentTouches({ store, room, onFloor, onVisit, reduceMotion }: {
  store: ApartmentStore; room: HomeRoomId; onFloor: (event: GestureResponderEvent) => void;
  onVisit?: (id: HomeRoomId) => void; reduceMotion: boolean;
}) {
  const trigger = useRef<View>(null);
  const serial = useRef(0);
  const tap = useRef<{ x: number; y: number } | null>(null);
  const [selected, select] = useState<{ hit: ApartmentTarget; anchor: { x: number; y: number } }>();
  const { rooms } = useSyncExternalStore(store.subscribe, store.read);
  const menu = selected && rooms[selected.hit.room]?.menu(selected.hit.id);
  return <Pressable ref={trigger} testID="apartment-viewport" style={StyleSheet.absoluteFill} accessible={false}
    onTouchStart={({ nativeEvent: e }) => {
      serial.current++;
      tap.current = e.touches.length === 1 ? { x: e.pageX, y: e.pageY } : null;
    }}
    onTouchMove={({ nativeEvent: e }) => {
      const start = tap.current;
      if (start && (e.touches.length !== 1 || Math.hypot(e.pageX - start.x, e.pageY - start.y) >= APARTMENT_PAN_DISTANCE)) {
        tap.current = null;
      }
    }}
    onPress={async event => {
      // iOS can deliver a press on release of the final finger of a pinch.
      if (!tap.current) return;
      tap.current = null;
      event.persist();
      const request = ++serial.current;
      const { locationX, locationY, pageX, pageY } = event.nativeEvent;
      const scene = rooms[room]?.scene;
      const picker = scene?.pickerRef?.current;
      const hit = await picker?.target?.(locationX, locationY).catch(() => undefined);
      if (request !== serial.current || !trigger.current || picker !== rooms[room]?.scene.pickerRef?.current) return;
      if (hit && store.read().rooms[hit.room]?.menu(hit.id)?.actions.length) {
        select({ hit, anchor: { x: pageX, y: pageY } });
        return;
      }
      const view = scene?.careView, frame = view?.get();
      if (scene && view && frame && onVisit && frame.scale <= APARTMENT_ZOOM + .001
          && (scene.manualScale?.get() ?? 1) <= 1.001) {
        const overview = frame.scale < APARTMENT_ZOOM - .001;
        const { width, height } = scene.world;
        const origin = PLAN_ROOMS.find(slot => slot.id === room)!;
        const [x, , z] = unprojectApartmentFloor(locationX, locationY, frame, width, height);
        // A partial drag may already expose the next room. Let a tap finish
        // the trip while keeping the current floor available for cat play.
        const destination = hit?.room ?? apartmentRoomAt(origin.x + x, origin.z + z);
        if (!overview && (!destination || destination === room || (!hit && behindRoomWall(origin, x, z)))) return onFloor(event);
        if (!destination) return;
        const rest = apartmentFrame(width, height);
        const offset = roomOffset(room, destination, width * rest.scale);
        view.set(withTiming({ x: offset.x, y: rest.y + offset.y, scale: rest.scale },
          { duration: reduceMotion ? 0 : overview ? 300 : 180 }, finished => {
            if (finished && destination !== room) scheduleOnRN(onVisit, destination);
          }));
        return;
      }
      if (!hit || hit.room === room) onFloor(event);
    }}>
    <TaskNotice store={store}/>
    {selected && menu && <ActionPopover trigger={trigger} anchor={selected.anchor} {...menu} onClose={() => select(undefined)}/>}
  </Pressable>;
}

function TaskNotice({ store }: { store: ApartmentStore }) {
  const { t } = useTranslation();
  const [message, show] = useState('');
  useLayoutEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const unsubscribe = store.subscribeNotice((task, state) => {
      clearTimeout(timer);
      show([t('home.residents.' + task.person), t('home.residents.' + task.action), t('home.residents.' + state)].join(' · '));
      timer = setTimeout(() => show(''), 3200);
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [store, t]);
  return message ? <View pointerEvents="none" style={styles.notice}>
    <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>
  </View> : null;
}
