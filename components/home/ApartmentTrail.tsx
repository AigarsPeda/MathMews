import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { Trace } from '@/components/pet/CatTrailTrace';
import { RoomActionMenu } from '@/components/pet/RoomActionMenu';
import { GameColors } from '@/constants/game';
import { PuzzleColors } from '@/constants/puzzle-theme';
import { HOME_ROOM_ICONS, HOME_ROOM_IDS, type HomeRoomId } from '@/constants/home-rooms';
import { useGame } from '@/contexts/GameProvider';
import { homeRoomName } from '@/utils/home-room-names';
import type { ApartmentStore } from './ApartmentViewport';
import type { CatTravelMotion } from '@/utils/native-cat-locomotion';
import type { NativeRoomWorld, Vec3 } from '@/utils/native-room-geometry';
import { apartmentTrail, repairedTrailRest, trailLocation, trailPan, type trailLens, type TrailDrawing } from '@/utils/cat-trail/apartment-trail';
import type { Ink } from '@/utils/cat-trail/drawn-trail';
import { triggerHaptic } from '@/utils/haptics';
import { moderateScale } from '@/utils/scale';

type Session = {
  room: HomeRoomId;
  viewRoom: HomeRoomId;
  underCamera?: HomeRoomId;
  recenter?: number;
  browsing?: boolean;
  course: ReturnType<typeof apartmentTrail>;
  history: TrailDrawing[];
  phase: 'draw' | 'run' | 'finished' | 'stopped' | 'occupied';
  run: number;
  actorEpoch: number;
  heading?: number;
  overview: boolean;
  sideFollow?: boolean;
  position: Vec3;
  stopping?: 'stop' | 'close';
};
export type TrailRest = { room: HomeRoomId; run: number; actorEpoch: number; heading?: number; position?: Vec3 };
export type OpenTrail = (room: HomeRoomId, world: NativeRoomWorld, start: Vec3) => void;
export type ApartmentTrail = NonNullable<ReturnType<typeof useApartmentTrail>['trail']>;

export function useApartmentTrail(active: boolean, catRoom: HomeRoomId, recordInteraction: () => void,
  store: ApartmentStore, arrive: (room: HomeRoomId) => void) {
  const [session, setSession] = useState<Session>();
  const [rest, setRest] = useState<TrailRest>();
  const releaseLanding = useCallback(() => {
    setRest(current => current?.position ? { ...current, position: undefined, heading: undefined } : current);
  }, []);
  const serial = useRef(0);
  const begin = useCallback((room: HomeRoomId, world: NativeRoomWorld, start: Vec3, actorEpoch: number, heading?: number) => {
    recordInteraction();
    const course = apartmentTrail(store.navigationWorld(room, world), start, room, store.navigationWorlds());
    setSession({ room, viewRoom: room, course, history: [], phase: 'draw', run: ++serial.current, actorEpoch, heading,
      position: start, overview: false });
  }, [recordInteraction, store]);
  // A walk across a doorway still reports positions relative to its
  // departure room until the last step. Rebase before taking control.
  const locate = useCallback((origin: HomeRoomId, start: Vec3) => {
    const { room, position } = trailLocation(origin, start);
    const previous = rest?.room === origin ? rest : undefined;
    if (room === origin || !store.read().worlds[room]) {
      return { room: origin, position: start, actorEpoch: previous?.actorEpoch ?? 0, heading: previous?.heading };
    }
    store.read().rooms[room]?.scene.onContactPosition?.(position);
    return { room, position, actorEpoch: ++serial.current };
  }, [rest, store]);
  const openTrail = useCallback<OpenTrail>((origin, world, start) => {
    const { room, position, actorEpoch, heading } = locate(origin, start);
    if (room !== origin) arrive(room);
    begin(room, room === origin ? world : store.read().worlds[room]!, position, actorEpoch, heading);
  }, [arrive, begin, locate, store]);
  const holdForPet = useCallback((start: Vec3) => {
    const pose = locate(catRoom, start);
    arrive(pose.room);
    setRest({ ...pose, run: ++serial.current });
  }, [arrive, catRoom, locate]);
  const leave = useCallback((current: Session, at: Vec3) => {
    // Browsing rooms is local to the editor. Cancelling must not follow
    // the cat back from the player's ordinary home camera.
    const cancelled = current.phase === 'draw';
    const { room, position } = cancelled ? { room: current.room, position: at } : trailLocation(current.room, at);
    // Hand the actual landing to the ordinary scheduler before it accepts
    // another action. A crossed doorway changes coordinates, not the pose.
    store.read().rooms[room]?.scene.onContactPosition?.(position);
    setRest({ room, position, run: current.run, heading: current.heading,
      actorEpoch: room === current.room ? current.actorEpoch : ++serial.current });
    setSession(undefined);
    recordInteraction();
    if (!cancelled) arrive(room);
  }, [arrive, recordInteraction, store]);
  useEffect(() => {
    const position = rest?.position;
    if (session || !rest || !position) return;
    let checked = store.read().worlds[rest.room];
    const sync = () => {
      const scene = store.read().rooms[rest.room]?.scene;
      if (!scene) return;
      if (scene.travel) {
        // Keep the actor mounted, but never restore an old trail finish
        // after another activity has taken over.
        setRest(current => current === rest ? { ...rest, position: undefined, heading: undefined } : current);
      } else if (!scene.editing && scene.world !== checked) {
        const before = checked;
        checked = scene.world;
        if (!before) return;
        const repaired = repairedTrailRest(position, before, checked);
        if (repaired === position) return;
        scene.onContactPosition?.(repaired);
        const actorEpoch = ++serial.current;
        setRest(current => current === rest ? { ...rest, actorEpoch, position: repaired } : current);
      }
    };
    sync();
    return store.subscribe(sync);
  }, [session, rest, store]);
  const close = useCallback(() => {
    if (!session) return;
    triggerHaptic();
    // A settled pose has already been acknowledged by the renderer. Avoid
    // committing the whole apartment once for "stopping" and again for exit.
    if (active && session.phase !== 'run') return leave(session, session.position);
    setSession(current => current && { ...current, stopping: 'close' });
  }, [active, leave, session]);
  const visible = !!session && catRoom === session.room;
  // The render thread can deliver the landing in the same tick as Close.
  // Merge both events before handing the supported pose to the scheduler.
  useLayoutEffect(() => {
    if (visible && active && session.stopping === 'close' && session.phase !== 'run') leave(session, session.position);
  }, [visible, active, session, leave]);
  if (session && !visible) setSession(undefined);
  // Retain the mounted actor while the app is inactive. On resume finish
  // an airborne step before committing the position to the destination.
  if (visible && !active && session.stopping !== 'close') setSession({ ...session, stopping: 'close' });
  if (rest && catRoom !== rest.room) setRest(undefined);
  useEffect(() => {
    if (!visible) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => back.remove();
  }, [visible, close]);

  if (!visible) return { openTrail, holdForPet, rest, releaseLanding };
  // Previous plans are only for undo. Passing the entire history to each
  // control makes React's development profiler traverse every earlier route.
  const { history, ...view } = session;
  const drawing = history.at(-1);
  const playing = session.phase === 'run';
  const finished = !playing && session.phase !== 'draw';
  const result = drawing?.result;
  const playable = !!result?.beats[0] && result.blocked === undefined;
  const edit = (update: (history: TrailDrawing[]) => TrailDrawing[]) => {
    setSession(current => current?.run === session.run && current.phase === 'draw' && !current.stopping
      ? { ...current, browsing: false, history: update(current.history) } : current);
  };
  const start = () => {
    if (playing) return setSession(current => current?.phase === 'run' && !current.stopping
      ? { ...current, stopping: 'stop' } : current);
    if (!playable) return;
    triggerHaptic();
    const run = ++serial.current;
    setSession({ ...session, phase: 'run', run, actorEpoch: finished ? run : session.actorEpoch,
      stopping: undefined, position: session.course.start });
  };
  const finish = (key: string, position: Vec3, motion?: CatTravelMotion) => {
    setSession(current => {
      if (current?.phase !== 'run' || key !== 'trail-' + current.run) return current;
      const goal = current.history.at(-1)!.result.beats[0].native.path.at(-1)!;
      const reached = Math.hypot(position[0] - goal[0], position[1] - goal[1], position[2] - goal[2]) < .02;
      return { ...current, phase: current.stopping ? 'stopped' : reached ? 'finished' : 'occupied',
        stopping: current.stopping === 'close' ? 'close' : undefined, position, heading: motion?.heading };
    });
  };
  const clear = () => {
    if (!finished) return setSession(current => current?.phase === 'draw' && !current.stopping
      ? { ...current, history: [], underCamera: undefined, recenter: (current.recenter ?? 0) + 1 } : current);
    // Drawing again starts on the last support, including a foreign room.
    const { room, position } = trailLocation(session.room, session.position);
    const world = store.read().worlds[room];
    if (!world) return;
    if (room !== session.room) arrive(room);
    begin(room, world, position, room === session.room ? session.actorEpoch : ++serial.current, session.heading);
  };
  return { openTrail, holdForPet, rest, releaseLanding, trail: {
    ...view, paused: !active, drawing, playing, finished, playable, close, start, finish, clear,
    switchPlaybackView: () => setSession(current => current && current.phase !== 'draw' && !current.stopping
      ? { ...current, sideFollow: !current.sideFollow } : current),
    currentRoom: finished ? trailLocation(session.room, session.position).room : playing ? session.room : session.underCamera ?? session.viewRoom,
    trackRoom: (id: HomeRoomId) => setSession(current => current?.phase === 'draw' && !current.stopping &&
      current.run === session.run && id !== (current.underCamera ?? current.viewRoom) ? { ...current, underCamera: id } : current),
    selectRoom: (viewRoom: HomeRoomId) => setSession(current => current?.phase === 'draw' && !current.stopping
      ? { ...current, viewRoom, browsing: true, overview: false, underCamera: undefined, recenter: (current.recenter ?? 0) + 1 } : current),
    toggle: () => setSession(current => current?.phase === 'draw' && !current.stopping
      ? { ...current, viewRoom: current.underCamera ?? current.viewRoom, browsing: true, underCamera: undefined,
        overview: !current.overview, recenter: (current.recenter ?? 0) + 1 } : current),
    undo: () => edit(history => history.slice(0, -1)),
    // Two releases can arrive before React paints the first one. Keep the
    // lens from each touch but attach the next stroke to the latest flag.
    draw: (plan: (previous?: TrailDrawing) => TrailDrawing) => {
      const next = plan(drawing);
      edit(history => [...history.slice(-31), history === session.history ? next : plan(history.at(-1))]);
    },
  } };
}

type Lens = ReturnType<typeof trailLens>;

export function TrailCanvas({ trail, lens: base, switching, moveCamera }: {
  trail: ApartmentTrail; switching?: boolean; lens: Lens; moveCamera?: (view: Lens) => void;
}) {
  const { course, drawing, overview } = trail;
  const [offset, setOffset] = useState<Lens>();
  const lens = offset ?? base;
  const live = useRef<Lens | undefined>(undefined);
  const touchDown = useRef(base);
  const tracked = useRef(trail.underCamera ?? base.focus);
  const pan = useMemo(() => !overview && moveCamera ? trailPan(base) : undefined, [base, overview, moveCamera]);
  const { size, width, height, scale, show } = lens;
  // Release the camera with the icons it belongs to. Moving it from the
  // touch frame let the room run ahead by however long React took.
  useLayoutEffect(() => { if (offset) moveCamera?.(offset); }, [offset, moveCamera]);
  const scroll = (delta: Ink) => {
    const old = live.current ?? base;
    const next = pan?.(old.pan, delta);
    if (!next) return;
    const moved = next.lens;
    live.current = moved;
    setOffset(moved);
    if (next.room && next.room !== tracked.current) {
      tracked.current = next.room;
      trail.trackRoom(next.room);
    }
    return (p: Ink) => moved.show(old.read(p));
  };
  const commit = (stroke: Ink[]) => {
    const view = live.current ?? base;
    const points = stroke.map(view.read);
    const initial = touchDown.current;
    trail.draw(previous => course.plan(previous, points, size, view, overview, initial));
  };
  const display = (d: TrailDrawing) => ({
    line: (d.result.preview.length ? d.result.preview : d.points).map(show),
    fault: d.result.fault && show(d.result.fault), trimmed: d.result.trimmed?.map(show),
  });
  const ink = drawing && display(drawing);
  if (trail.paused) return null;
  return <View style={{ width, height }} testID="apartment-trail">
    <Trace switching={switching} key={(overview ? 'overview' : lens.focus) + (lens.topDown ? '-top' : '')} width={width} height={height} compact={overview} scale={scale}
      blocked={!!drawing && !trail.playable} fault={ink?.fault} trimmed={ink?.trimmed}
      preview={ink?.line ?? []} perches={course.markers(true, lens.focus).map(p => ({ id: p.id, ...show(p) }))}
      onDrawing={active => {
        if (!active) return;
        const view = live.current ?? base;
        if (switching) moveCamera?.(view);
        // Outside the floor outline the header still names the last
        // room we crossed. Use that same room for the join decision.
        touchDown.current = view.centerRoom ? view : { ...view, centerRoom: tracked.current };
      }}
      onPan={pan && scroll}
      onDraw={commit}
      onTap={(x, y) => commit([{ x: (x - width / 2) / scale, y: (y - height / 2) / scale }])}/>
  </View>;
}

export function TrailHint({ trail, top }: { trail: ApartmentTrail; top: number }) {
  const { t } = useTranslation();
  let hint = 'draw';
  if (trail.phase === 'occupied' || trail.phase === 'stopped') hint = trail.phase;
  else if (trail.playing) hint = 'running';
  else if (trail.finished) hint = 'finished';
  else if (trail.drawing && !trail.playable) hint = 'blocked';
  else if (trail.drawing?.result.trimmed && !trail.browsing) hint = 'trimmed';
  else if (trail.drawing?.detour && !trail.browsing) hint = 'detour';
  else if (!trail.overview && trail.currentRoom !== (trail.drawing?.result.beats[0]?.native.apartment ?? trail.room))
    hint = trail.drawing ? 'connect' : 'drawHere';
  else if (trail.drawing?.result.trimmed) hint = 'trimmed';
  else if (trail.playable) hint = 'extend';
  return <View style={[styles.info, { top }]} pointerEvents="none">
    <Text style={styles.hint} accessibilityLiveRegion="polite" numberOfLines={3} adjustsFontSizeToFit>{t('home.trail.' + hint)}</Text>
  </View>;
}

export function TrailHeader({ trail, room }: { trail: ApartmentTrail; room: string }) {
  const { t } = useTranslation();
  const { pet } = useGame();
  const editing = !trail.playing && !trail.finished;
  const caption = trail.playing || trail.overview && editing ? t('home.trail.apartment') : room;
  const title = <>
    <Ionicons name="trail-sign-outline" color={GameColors.secondaryDark} size={23}/>
    <View style={styles.name}>
      <Text style={styles.caption} numberOfLines={1} adjustsFontSizeToFit>{caption}</Text>
      <Text style={styles.heading} numberOfLines={1} adjustsFontSizeToFit>{t('home.trail.title')}</Text>
    </View>
    {editing && <Ionicons name="chevron-down" size={16} color={GameColors.secondaryDark}/>}
  </>;
  return <>
    {editing ? <RoomActionMenu style={styles.title} label={t('home.chooseRoom') + ', ' + caption}
      actions={HOME_ROOM_IDS.map(id => ({
        id, icon: HOME_ROOM_ICONS[id], label: homeRoomName(id, pet.homeRoomNames, t),
        selected: !trail.overview && trail.currentRoom === id,
        onPress: () => trail.selectRoom(id),
      }))}>{title}</RoomActionMenu> : <View style={styles.title}>{title}</View>}
    {editing && <Pressable accessibilityRole="button" style={styles.view} onPress={trail.toggle}
      accessibilityLabel={t(trail.overview ? 'home.trail.room' : 'home.trail.apartment')}>
      <Ionicons name={trail.overview ? 'contract-outline' : 'expand-outline'} size={19} color={GameColors.secondaryDark}/>
      <Text style={styles.caption} numberOfLines={1} adjustsFontSizeToFit>{t(trail.overview ? 'home.trail.room' : 'home.trail.apartment')}</Text>
    </Pressable>}
    <Pressable style={({ pressed }) => [styles.tool, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={t('home.trail.close')} onPress={trail.close}>
      <Ionicons name="close" size={24} color={GameColors.text}/>
    </Pressable>
  </>;
}

export function TrailControls({ trail }: { trail: ApartmentTrail }) {
  const { t } = useTranslation();
  const action = trail.playing ? 'stop' : trail.finished ? 'replay' : 'start';
  return <View style={styles.row}>
    {!trail.playing && (['undo', 'clear'] as const).map(tool => !(trail.finished && tool === 'undo') &&
      <Pressable key={tool} style={[styles.tool, !trail.drawing && styles.disabled]} disabled={!trail.drawing}
        accessibilityRole="button" accessibilityLabel={t('home.trail.' + tool)} onPress={trail[tool]}>
        <Ionicons name={tool === 'undo' ? 'arrow-undo' : 'trash-outline'} size={23} color={GameColors.secondaryDark}/>
      </Pressable>)}
    <Pressable style={({ pressed }) => [styles.primary, !trail.playable && styles.disabled, pressed && styles.pressed]} onPress={trail.start}
      testID="trail-action" accessibilityLabel={t('home.trail.' + action)} disabled={!trail.playable} accessibilityRole="button" accessibilityState={{ disabled: !trail.playable }}>
      <Ionicons name={trail.playing ? 'stop' : trail.finished ? 'refresh' : 'play'} color="white" size={21}/>
      <Text style={styles.label}>{t('home.trail.' + action)}</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { ...StyleSheet.absoluteFill, flexDirection: 'row', gap: 10 },
  view: { maxWidth: '36%', minWidth: 65, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8,
    backgroundColor: GameColors.card, borderRadius: 16, borderWidth: 1, borderColor: GameColors.cardBorder },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 7, borderRadius: 16, backgroundColor: '#E8FAF8' },
  name: { flex: 1 },
  caption: { color: GameColors.secondaryDark, fontWeight: '600', fontSize: moderateScale(12) },
  heading: { color: GameColors.text, fontWeight: '800', fontSize: moderateScale(17) },
  info: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 18, justifyContent: 'center' },
  hint: { textAlign: 'center', fontSize: moderateScale(15), fontWeight: '700', color: GameColors.text },
  tool: { width: 56, minHeight: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: GameColors.card, borderWidth: 1, borderColor: GameColors.cardBorder },
  primary: { flex: 1, borderRadius: 18, backgroundColor: PuzzleColors.primary, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { color: 'white', fontSize: moderateScale(18), fontWeight: '800' },
  disabled: { opacity: .42 },
  pressed: { opacity: .78, transform: [{ scale: .97 }] },
});
