import { trailRoom } from '@/utils/cat-trail/drawn-trail';
import { trailLens, trailPan, trailStartHeading } from '@/utils/cat-trail/apartment-trail';
import { projectWorld, unprojectFloor } from '@/utils/native-room-geometry';
import { TrailCanvas, type ApartmentTrail, type TrailRest } from './ApartmentTrail';
import { catModelRegistry, createRoomActivitySegment } from '@/pet-display/registry/cat-model-registry';
import type { CleanupJob } from '@/utils/household-cleanup';
import { trailProps, roomWithFallenProps, type TrailKnockPlan } from '@/utils/native-trail-knock';
import { catPathCosts } from '@/utils/native-cat-locomotion';
import { useTranslation } from 'react-i18next';
import type { PuzzleClock } from '@/utils/household-invitation';
import type { HouseholdControls } from '@/utils/household-tasks';
import { NativeRoomScene, type InkPan, type NativeRoomPicker } from '@/components/pet/native/NativeRoomScene';
import type { HomeRoomId } from '@/constants/home-rooms';
import { ActionPopover, type ActionMenuRow } from '@/components/ui/AppActionMenu';
import type { RoomActivityOptions } from '@/utils/room-activities';
import type { ApartmentTarget } from '@/utils/apartment-world';
import { GameColors } from '@/constants/game';
import { APARTMENT_ORIGIN, apartmentObjects, apartmentOffset, decorationFocus, roomOffset, followJourney } from '@/utils/apartment-world';
import { apartmentRoomAt, type ApartmentFinishes } from '@/utils/home-apartment';
import { behindRoomWall } from '@/utils/apartment-walls';
import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { apartmentGroundY, sideFrameY, unprojectApartmentFloor, zoomApartmentPoint, type ApartmentLens } from '@/utils/native-room-camera';
import { APARTMENT_PAN_DISTANCE, APARTMENT_ZOOM, apartmentFrame } from '@/utils/room-camera';
import { moderateScale } from '@/utils/scale';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { useAnimatedReaction, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSharedValue as useNativeValue, type ISharedValue } from 'react-native-worklets-core';

// Worklets Core exposes a thread-safe setter, not a React state object.
function publishNative<T>(target: ISharedValue<T>, value: T) {
  target.value = value;
}

type Scene = ComponentProps<typeof NativeRoomScene>;
type Room = {
  scene: Scene;
  puzzleClock?: ISharedValue<PuzzleClock>;
  topDown?: boolean;
  activity: RoomActivityOptions;
  editingY: number;
  x: SharedValue<number>;
  y: SharedValue<number>;
  centerAtZoom: (zoom: number) => void;
  menu: (id: string) => { label: string; actions: ActionMenuRow[] } | undefined;
};
type Rooms = Partial<Record<HomeRoomId, Room>>;
type TrailLens = ReturnType<typeof trailLens>;
/** The floor point a panned drawing was showing, for one view of one trail. */
export type TrailCenter = { x: number; z: number; view: string };

// The viewport and the resting cat observe room changes without making
// each room's controls and activity scheduler re-render the others.
export function createApartmentViewport() {
  const notices = new Set<HouseholdControls['notify']>();
  let cleanup: ISharedValue<CleanupJob[]> | undefined;
  let catSeat: ReturnType<HouseholdControls['catSeat']>;
  const household: HouseholdControls = {
    catSeat: () => catSeat,
    reserveCat(seat) { catSeat = seat; },
    notify(task, state) { notices.forEach(listener => listener(task, state)); },
  };
  let rooms: Rooms = {};
  let trailView: TrailLens | undefined;
  // Keep the architecture stable when only furniture or animation changes.
  let finishes: ApartmentFinishes = {};
  let worlds: Partial<Record<HomeRoomId, Scene['world']>> = {};
  let snapshot = { rooms, worlds };
  const listeners = new Set<() => void>();
  const notify = () => {
    snapshot = { rooms, worlds };
    listeners.forEach(fn => fn());
  };
  function navigationWorld(room: HomeRoomId, world: Scene['world'], jobs = cleanup?.value) {
    return jobs?.length ? roomWithFallenProps(world, room, apartmentOffset(room), jobs) : world;
  }
  return {
    household,
    bindCleanup(jobs: ISharedValue<CleanupJob[]>) {
      cleanup = jobs;
      return () => { if (cleanup === jobs) cleanup = undefined; };
    },
    navigationWorld,
    navigationWorlds() {
      const jobs = cleanup?.value;
      if (!jobs?.length) return worlds;
      const current = { ...worlds };
      for (const { id } of PLAN_ROOMS) {
        const world = worlds[id];
        if (world) current[id] = navigationWorld(id, world, jobs);
      }
      return current;
    },
    subscribeNotice(listener: HouseholdControls['notify']) {
      notices.add(listener);
      return () => { notices.delete(listener); };
    },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    read: () => snapshot,
    readFinishes: () => finishes,
    trackTrail(lens?: TrailLens) { trailView = lens; },
    /** Read at the tap, so edge scrolling never has to render Home. */
    trailCenter() {
      if (!trailView?.pan) return;
      const { pan, size, focus, topDown } = trailView, room = PLAN_ROOMS.find(slot => slot.id === focus)!;
      const [x, , z] = unprojectFloor({ x: -pan.x, y: -pan.y }, .9, size, topDown);
      return { x: room.x + x, z: room.z + z };
    },
    decorationRoom(id: HomeRoomId) {
      const scene = rooms[id]?.scene;
      if (!scene?.careView || scene.editing) return id;
      return decorationFocus(id, scene.careView.get(), scene.world.width, scene.world.height, rooms[id]?.topDown);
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

type RoomsSnapshot = ReturnType<ApartmentStore['read']>['worlds'];
type TrailView = Pick<ApartmentTrail, 'run' | 'recenter' | 'viewRoom'>;
export const trailViewKey = ({ run, recenter = 0, viewRoom }: TrailView) => [run, recenter, viewRoom].join(':');

export type ApartmentStore = ReturnType<typeof createApartmentViewport>;

export function ApartmentRoom({ store, children, puzzleClock, activity, editingY, x, y, centerAtZoom, menu, topDown }: Omit<Room, 'scene'> & {
  store?: ApartmentStore; children: ReactElement<Scene>;
}) {
  const scene = children.props;
  const id = scene.homeRoomId;
  useLayoutEffect(() => () => { if (id) store?.remove(id); }, [store, id]);
  useLayoutEffect(() => {
    if (store && scene.homeRoomId) return store.publish(scene.homeRoomId, { scene, puzzleClock, activity, editingY, x, y, centerAtZoom, menu, topDown });
  }, [store, scene, puzzleClock, activity, editingY, x, y, centerAtZoom, menu, topDown]);
  return store ? null : children;
}

type FallStorage = Pick<Scene, 'fallenProps' | 'saveFall'>;
export const ApartmentViewport = memo(function ApartmentViewport({ fallenProps, saveFall, store, focus, cat, trail, rest, topDown, trailCenter }: FallStorage & {
  trail?: ApartmentTrail; rest?: TrailRest; trailCenter?: TrailCenter;
  /** Covered stages keep an old angle. This one leads until the stage in view publishes. */
  topDown?: boolean;
  store: ApartmentStore; focus: HomeRoomId; cat: HomeRoomId;
}) {
  const { rooms, worlds } = useSyncExternalStore(store.subscribe, store.read);
  const owner = rooms[cat], viewer = rooms[focus];
  // A room coming into view, or back from under a trail, still has the angle
  // it was covered with. Don't turn the lens to that for a frame.
  const drawing = !!trail;
  const [covered, cover] = useState({ focus, drawing, viewer });
  if (covered.focus !== focus || covered.drawing !== drawing) cover({ focus, drawing, viewer });
  const stale = drawing || covered.viewer === viewer;
  if (!owner || !viewer || !viewer.scene.world.width) return null;
  return <Drawing fallenProps={fallenProps} saveFall={saveFall} trailCenter={trailCenter} topDown={stale && topDown !== undefined ? topDown : !!viewer.topDown} rest={rest} trail={trail} store={store} owner={owner} viewer={viewer} worlds={worlds}/>;
});

// A room edit invalidates only its own trajectories. Key the projected
// plans by room and local/remote role because object IDs change on handoff.
const knockCache = new WeakMap<Scene['world'], Map<string, Map<string, TrailKnockPlan>>>();
function apartmentKnockPlans(worlds: RoomsSnapshot, origin: HomeRoomId, layout: ReturnType<typeof apartmentObjects>) {
  const plans = new Map<string, TrailKnockPlan>();
  for (const { id } of PLAN_ROOMS) {
    const world = worlds[id];
    if (!world) continue;
    let variants = knockCache.get(world);
    if (!variants) knockCache.set(world, variants = new Map());
    const key = id + (id === origin ? ':local' : ':remote');
    let room = variants.get(key);
    if (!room) {
      room = trailProps(layout.objects.filter(object => object.apartmentTarget?.room === id), apartmentOffset(id));
      variants.set(key, room);
    }
    for (const [instanceId, plan] of room) plans.set(instanceId, plan);
  }
  return plans.size ? plans : undefined;
}

function Drawing({ fallenProps, saveFall, owner, viewer, worlds, store, trail, rest, topDown, trailCenter }: FallStorage & { topDown: boolean; trailCenter?: TrailCenter; trail?: ApartmentTrail; rest?: TrailRest; owner: Room; viewer: Room; worlds: RoomsSnapshot; store: ApartmentStore }) {
  const base = owner.scene, lens = viewer.scene;
  // Restoring the puzzle prompt after Close must not redraw the native
  // scene a second time. Publish only the visible room's active clock.
  const invitations = useNativeValue(viewer.puzzleClock);
  useLayoutEffect(() => publishNative(invitations, viewer.puzzleClock), [invitations, viewer.puzzleClock]);
  const cleanup = useNativeValue<CleanupJob[]>([]);
  useLayoutEffect(() => store.bindCleanup(cleanup), [store, cleanup]);
  const origin = base.homeRoomId!, focus = lens.homeRoomId!;
  const { width, height } = lens.world;
  const { x, y } = viewer;
  const editing = !!lens.editing;
  const editingY = editing ? viewer.editingY : 0;
  const editor = useMemo(() => editing ? {
    offset: apartmentOffset(focus), prefix: focus === origin ? '' : focus + ':',
  } : undefined, [editing, focus, origin]);
  const scale = lens.manualScale!, view = lens.careView!;
  const overview = trail?.overview;
  const sideFollow = trail && (trail.playing || trail.finished) ? trail.sideFollow : undefined;
  const cameraRoom = !trail ? focus : overview || trail.playing || trail.finished ? origin : trail.viewRoom;
  const sourceWidth = trail?.course.width;
  // Turning the lens keeps the floor point a pan had reached. Picking a room
  // or starting another trail changes the view and centres it again.
  const center = trail && !overview && trailCenter?.view === trailViewKey(trail) ? trailCenter : undefined;
  const projection = useMemo(() => {
    if (!sourceWidth || !height) return;
    const base = trailLens(origin, width, height, !!overview, sourceWidth, cameraRoom, topDown);
    if (!center) return base;
    const room = PLAN_ROOMS.find(slot => slot.id === cameraRoom)!;
    const point = projectWorld([center.x - room.x, .9, center.z - room.z], base.size, topDown);
    return trailPan(base)(undefined, { x: -point.x, y: -point.y })?.lens ?? base;
  }, [origin, width, height, sourceWidth, overview, cameraRoom, topDown, center]);
  const trailScale = projection?.zoom, trailX = projection?.x ?? 0, trailY = projection?.y ?? 0;
  // The drawing and Filament run on separate threads. Hide new ink until
  // its room and projection have actually reached the native surface.
  const inkKey = trail && !trail.playing && !trail.finished
    ? [cameraRoom, overview, topDown, width, height, trail.run, trail.recenter].join(':') : undefined;
  // A -> B -> A can happen before the first A has left the display queue.
  // Its late acknowledgement must not uncover the second A mid-tilt.
  const [inkRequest, requestInk] = useState({ key: inkKey, sequence: 0 });
  if (inkRequest.key !== inkKey) requestInk({ key: inkKey, sequence: inkRequest.sequence + 1 });
  const inkView = inkKey && inkKey + ':' + inkRequest.sequence;
  const [paintedView, setPaintedView] = useState<string>();
  const shift = useMemo(() => roomOffset(APARTMENT_ORIGIN, cameraRoom, width), [cameraRoom, width]);
  const inkLens = useMemo(() => inkView && trailScale ? {
    x: trailX + shift.x * trailScale, y: trailY + shift.y * trailScale, scale: trailScale, topDown, inkView,
  } : undefined, [inkView, shift, trailScale, trailX, trailY, topDown]);
  // Edge scrolling updates the ink and the native camera without
  // reconciling all seven rooms on every frame of a long stroke.
  const inkPan = useNativeValue<InkPan | undefined>(undefined);
  const panStep = useRef(0);
  const pannedRef = useRef<(step: number) => TrailLens | undefined>(undefined);
  const reportPan = useCallback((step: number, seconds: number) => {
    const paint = pannedRef.current;
    if (!paint) return;
    const present = () => {
      if (pannedRef.current !== paint) return;
      const displayed = paint(step);
      if (displayed) store.trackTrail(displayed);
    };
    // At low frame rates the GPU is still presenting the previous
    // buffer. Aim for mid-frame, allowing half a 60 Hz tick for Skia.
    if (seconds > 1/30) setTimeout(present, Math.min(50, seconds*500)-8);
    else present();
  }, [store]);
  useLayoutEffect(() => publishNative(inkPan, undefined), [inkPan, inkView]);
  useLayoutEffect(() => { store.trackTrail(projection); }, [store, projection, inkView]);
  const moveCamera = useCallback((next: TrailLens) => {
    publishNative(inkPan, { x: next.x + shift.x * next.zoom, y: next.y + shift.y * next.zoom,
      scale: next.zoom, topDown: next.topDown, inkView, step: ++panStep.current });
    return panStep.current;
  }, [inkPan, shift, inkView]);
  // One camera for the lifetime of the apartment. Discard notifications from
  // a retired gesture when its controls reset to their local resting point.
  const active = useSharedValue(focus);
  const camera = useSharedValue<ApartmentLens>({ x: shift.x, y: shift.y, scale: 1 });
  useLayoutEffect(() => { active.set(focus); }, [active, focus]);
  useAnimatedReaction(() => {
    if (active.get() !== focus) return null;
    if (trailScale) return { x: trailX + shift.x * trailScale, y: trailY + shift.y * trailScale, scale: trailScale, manual: undefined, topDown, sideFollow };
    const frame = editing ? { x: 0, y: 0, scale: 1 } : view.get();
    // Publish the room and the pinch together. Scaling the Metal layer would
    // stretch its existing pixels instead of rendering the close-up at Retina resolution.
    const zoom = scale.get(), dx = x.get(), dy = y.get() + editingY;
    const manual = zoom === 1 && !dx && !dy ? undefined : { x: dx, y: dy, scale: zoom };
    const panY = topDown && !editing ? sideFrameY(frame.y, apartmentGroundY(width, height, frame.scale)) : frame.y;
    return { x: frame.x + shift.x * frame.scale, y: panY + shift.y * frame.scale, scale: frame.scale, manual, topDown };
  }, frame => {
    if (frame) camera.set(frame);
  });
  const picker = useRef<NativeRoomPicker | undefined>(undefined);
  const layout = useMemo(() => apartmentObjects(worlds, origin), [worlds, origin]);
  const journey = !trail && !editing && base.travel?.apartment && focus === origin && base.followCat ? base.travel : undefined;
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
  // A stage's receiver projects lines at the current angle. Replacing it on
  // the household re-serializes both residents and drops an open bubble, so
  // forward to the latest one and only project the last line again.
  const { onHouseholdLine } = lens;
  const spoken = useRef<Parameters<NonNullable<typeof onHouseholdLine>>[0]>(undefined);
  const receiveLine = useCallback<NonNullable<typeof onHouseholdLine>>(line => {
    spoken.current = line;
    store.read().rooms[focus]?.scene.onHouseholdLine?.(line);
  }, [store, focus]);
  useEffect(() => { if (spoken.current) onHouseholdLine?.(spoken.current); }, [onHouseholdLine]);
  const ready = useCallback(() => {
    for (const room of Object.values(store.read().rooms)) room.scene.onSceneReady?.();
  }, [store]);
  const motion = trail?.readMotion();
  const drawing = motion?.result.beats[0];
  const startHeading = useMemo(() => trailStartHeading(motion), [motion]);
  const beat = trail?.playing ? drawing : undefined;
  // Integrate long pace arrays once on JS before publishing to the renderer.
  const prepared = useMemo(() => drawing && {
    ...drawing.native,
    legs: drawing.native.legs?.map(leg => leg.kind === 'walk' && leg.path.length > 12
      ? { ...leg, costs: catPathCosts(leg.path, leg.paces) } : leg),
  }, [drawing]);
  // Keep the large route arrays off the props of every intermediate scene.
  // Only the camera and cat read the same immutable plan at launch.
  const readTrail = useMemo(() => prepared && (() => prepared), [prepared]);
  const playback = useMemo(() => ({
    kind: 'segment' as const, mood: beat?.mood ?? 'idle',
    segment: beat?.animation ? createRoomActivitySegment(beat.animation) : catModelRegistry.getSegment('idle'),
  }), [beat]);
  const armed = !!trail && (trail.playing || trail.finished);
  // The furniture owns the fall, even after the cat changes rooms or
  // leaves the editor. Only arm contacts for the duration of a run.
  const plans = useMemo(() => apartmentKnockPlans(worlds, origin, layout), [worlds, origin, layout]);
  // Redirect only the cat. The apartment, lights and every saved furnishing
  // stay mounted and the normal room scheduler receives no trail completions.
  const overrides: Partial<Scene> | undefined = trail ? {
    trailCamera: armed, stopTrail: !!trail.stopping, trailAnchor: trail.position,
    playback, travel: undefined, readTrail: trail.playing ? readTrail : undefined, initialCatPosition: trail.position,
    trailRun: trail.run, trailActorEpoch: trail.actorEpoch,
    initialCatHeading: trail.playing ? startHeading ?? trail.heading : trail.heading,
    previewHeading: armed ? undefined : startHeading,
    trailKnock: armed ? plans : undefined, activityKey: beat ? 'trail-' + trail.run : undefined,
    onRoomStepComplete: trail.finish, onAnimationComplete: undefined, onStepComplete: undefined,
    onPosition: undefined, onContactPosition: undefined, onTrailJoin: trail.joined,
    commandAttention: trail.phase === 'finished' ? trail.celebration : undefined, playingId: undefined, playContact: false,
  } : rest?.room === origin ? {
    trailRun: rest.run, trailActorEpoch: rest.actorEpoch, initialCatHeading: rest.heading, initialCatPosition: rest.position ?? base.initialCatPosition, trailAnchor: rest.position,
  } : undefined;
  return <View style={[styles.clip, { width, height }]} pointerEvents={trail ? 'box-none' : 'none'}>
    <NativeRoomScene {...base} {...overrides} cleanup={cleanup} fallenProps={fallenProps} saveFall={saveFall} preparedKnock={plans} catPresent journey={follow} homeRoomId={APARTMENT_ORIGIN} pickerRef={picker} careView={camera} manualScale={undefined}
      inkLens={inkLens} inkPan={inkPan} onInkView={setPaintedView} onInkPan={reportPan} householdControls={store.household} apartmentObjects={layout}
      apartmentFocus={inkView && trail?.underCamera || cameraRoom} transitioning={lens.transitioning}
      onHouseholdLine={receiveLine} invitations={invitations}
      apartmentEditor={editor} editingObject={editing ? lens.editingObject : undefined} previewReset={editing ? lens.previewReset : undefined}
      dragMotion={editing ? lens.dragMotion : undefined} dragBase={editing ? lens.dragBase : undefined}
      spotlightAim={editing ? lens.spotlightAim : undefined} editing={editing} paused={!!trail?.paused} onSceneReady={ready}/>
    {trail && projection && !armed && <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <TrailCanvas key={inkView} trail={trail} lens={projection} moveCamera={moveCamera} pannedRef={pannedRef} switching={paintedView !== inkView}/>
    </View>}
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
  // Prepare one room at a time while the player considers the cat menu.
  // An immediate tap can still open the trail before any idle time arrives.
  useEffect(() => {
    if (selected?.hit.id !== 'cat' || typeof requestIdleCallback !== 'function') return;
    let index = 0;
    const prepare = () => {
      const { id } = PLAN_ROOMS[index++];
      const world = store.read().worlds[id];
      if (world) trailRoom(world, id === 'office');
      if (index < PLAN_ROOMS.length) task = requestIdleCallback(prepare);
    };
    let task = requestIdleCallback(prepare);
    return () => cancelIdleCallback(task);
  }, [selected, store]);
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
        const topDown = rooms[room]?.topDown;
        const [x, , z] = unprojectApartmentFloor(locationX, locationY, frame, width, height, topDown);
        // A partial drag may already expose the next room. Let a tap finish
        // the trip while keeping the current floor available for cat play.
        const destination = hit?.room ?? apartmentRoomAt(origin.x + x, origin.z + z);
        if (!overview && (!destination || destination === room || (!topDown && !hit && behindRoomWall(origin, x, z)))) return onFloor(event);
        if (!destination) return;
        const rest = apartmentFrame(width, height);
        const offset = roomOffset(room, destination, width * rest.scale, topDown);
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
