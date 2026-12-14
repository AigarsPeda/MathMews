import { NativeRoomScene, type NativeRoomPicker } from '@/components/pet/native/NativeRoomScene';
import type { RoomItemMenuAction } from '@/components/pet/RoomActionMenu';
import type { HomeRoomId } from '@/constants/home-rooms';
import { ActionPopover } from '@/components/ui/AppActionMenu';
import type { RoomActivityOptions } from '@/utils/room-activities';
import type { ApartmentTarget } from '@/utils/apartment-world';
import { GameColors } from '@/constants/game';
import { APARTMENT_ORIGIN, apartmentObjects, roomOffset, followJourney } from '@/utils/apartment-world';
import { apartmentRoomAt } from '@/utils/home-apartment';
import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { unprojectApartmentFloor } from '@/utils/native-room-camera';
import { APARTMENT_ZOOM, apartmentFrame } from '@/utils/room-camera';
import { moderateScale } from '@/utils/scale';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactElement } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useAnimatedReaction, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

type Scene = ComponentProps<typeof NativeRoomScene>;
type Room = {
  scene: Scene;
  activity: RoomActivityOptions;
  x: SharedValue<number>;
  y: SharedValue<number>;
  menu: (id: string) => { label: string; actions: RoomItemMenuAction[] } | undefined;
};
type Rooms = Partial<Record<HomeRoomId, Room>>;

// Only the viewport subscribes. The room controls and their activity schedulers
// publish their inputs without re-rendering each other or the Home screen.
export function createApartmentViewport() {
  let rooms: Rooms = {};
  let worlds: Partial<Record<HomeRoomId, Scene['world']>> = {};
  let snapshot = { rooms, worlds };
  const listeners = new Set<() => void>();
  const notify = () => {
    snapshot = { rooms, worlds };
    listeners.forEach(fn => fn());
  };
  return {
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    read: () => snapshot,
    remove(id: HomeRoomId) {
      rooms = { ...rooms };
      delete rooms[id];
      worlds = { ...worlds };
      delete worlds[id];
      notify();
    },
    publish(id: HomeRoomId, room: Room) {
      rooms = { ...rooms, [id]: room };
      if (worlds[id] !== room.scene.world) worlds = { ...worlds, [id]: room.scene.world };
      notify();
    },
  };
}

export type ApartmentStore = ReturnType<typeof createApartmentViewport>;

export function ApartmentRoom({ store, children, activity, x, y, menu }: Omit<Room, 'scene'> & {
  store?: ApartmentStore; children: ReactElement<Scene>;
}) {
  const scene = children.props;
  const id = scene.homeRoomId;
  useLayoutEffect(() => () => { if (id) store?.remove(id); }, [store, id]);
  useLayoutEffect(() => {
    if (store && scene.homeRoomId) return store.publish(scene.homeRoomId, { scene, activity, x, y, menu });
  }, [store, scene, activity, x, y, menu]);
  // The placement editor has its own isolated camera and drag picker.
  if (!store) return children;
  return scene.editing ? <NativeRoomScene {...scene} surroundings={undefined}/> : null;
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
  const scale = lens.manualScale!, view = lens.careView!;
  const shift = useMemo(() => roomOffset(APARTMENT_ORIGIN, focus, width), [focus, width]);
  // One camera for the lifetime of the apartment. Discard notifications from
  // a retired gesture when its controls reset to their local resting point.
  const active = useSharedValue(focus);
  const camera = useSharedValue({ x: shift.x, y: shift.y, scale: 1 });
  useLayoutEffect(() => { active.set(focus); }, [active, focus]);
  useAnimatedReaction(() => {
    if (active.get() !== focus) return null;
    const frame = view.get();
    return { x: frame.x + shift.x * frame.scale, y: frame.y + shift.y * frame.scale, scale: frame.scale };
  }, frame => {
    if (frame) camera.set(frame);
  });
  const zoom = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));
  const picker = useRef<NativeRoomPicker | undefined>(undefined);
  const layout = useMemo(() => apartmentObjects(worlds, origin), [worlds, origin]);
  const journey = base.travel?.apartment && focus === origin && base.followCat ? base.travel : undefined;
  const follow = useMemo(() => journey && followJourney(origin, journey), [journey, origin]);
  const { pickerRef } = lens;
  useLayoutEffect(() => {
    if (!pickerRef || lens.editing) return;
    const target = async (x: number, y: number) => {
      const id = await picker.current?.pick(x, y);
      return id && pickerRef.current === local ? layout.targets.get(id) : undefined;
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
  }, [pickerRef, focus, layout, lens.editing]);
  const ready = useCallback(() => {
    for (const room of Object.values(store.read().rooms)) if (!room.scene.editing) room.scene.onSceneReady?.();
  }, [store]);
  return <View style={[styles.clip, { width, height }]} pointerEvents="none">
    <Animated.View style={[StyleSheet.absoluteFill, zoom]}>
      <NativeRoomScene {...base} catPresent journey={follow} homeRoomId={APARTMENT_ORIGIN} pickerRef={picker} careView={camera} manualScale={scale}
      apartmentObjects={layout} apartmentFocus={focus} transitioning={lens.transitioning} editingObject={undefined} previewReset={undefined}
        editing={false} paused={!!lens.editing} onSceneReady={ready}/>
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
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
      if (start && (e.touches.length !== 1 || Math.hypot(e.pageX - start.x, e.pageY - start.y) > 4)) {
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
      if (scene && view && frame && onVisit && frame.scale < APARTMENT_ZOOM - .001) {
        const { width, height } = scene.world;
        const origin = PLAN_ROOMS.find(slot => slot.id === room)!;
        const [x, , z] = unprojectApartmentFloor(locationX, locationY, frame, width, height);
        const destination = apartmentRoomAt(origin.x + x, origin.z + z);
        if (!destination) return;
        const rest = apartmentFrame(width, height);
        const offset = roomOffset(room, destination, width * rest.scale);
        view.set(withTiming({ x: offset.x, y: rest.y + offset.y, scale: rest.scale },
          { duration: reduceMotion ? 0 : 300 }, finished => {
            if (finished && destination !== room) scheduleOnRN(onVisit, destination);
          }));
        return;
      }
      if (!hit || hit.room === room) onFloor(event);
    }}>
    {selected && menu && <ActionPopover trigger={trigger} anchor={selected.anchor} {...menu} onClose={() => select(undefined)}/>}
  </Pressable>;
}
