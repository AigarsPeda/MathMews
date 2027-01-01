import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { Trace } from '@/components/pet/CatTrailTrace';
import { RoomActionMenu } from '@/components/pet/RoomActionMenu';
import { GameColors } from '@/constants/game';
import { PuzzleColors } from '@/constants/puzzle-theme';
import { HOME_ROOM_ICONS, HOME_ROOM_IDS, type HomeRoomId } from '@/constants/home-rooms';
import { useGame } from '@/contexts/GameProvider';
import { homeRoomName } from '@/utils/home-room-names';
import { readTrailRoute, saveTrailRoute, type SavedTrailRoute } from '@/utils/cat-trail/saved-trail';
import { TrailLibrary } from './TrailLibrary';
import type { ApartmentStore } from './ApartmentViewport';
import type { CatTravelMotion } from '@/utils/native-cat-locomotion';
import type { CatCommandAttention } from '@/utils/native-cat-expression';
import { FLOOR_Y, type NativeRoomWorld, type Vec3 } from '@/utils/native-room-geometry';
import { apartmentTrail, repairedTrailRest, trailLocation, trailPan, type trailLens, type TrailDrawing } from '@/utils/cat-trail/apartment-trail';
import type { Ink } from '@/utils/cat-trail/drawn-trail';
import { triggerHaptic } from '@/utils/haptics';
import { moderateScale } from '@/utils/scale';

type Revision = { course: ReturnType<typeof apartmentTrail>; drawing: TrailDrawing };
type Session = {
  room: HomeRoomId;
  viewRoom: HomeRoomId;
  underCamera?: HomeRoomId;
  recenter?: number;
  browsing?: boolean;
  course: Revision['course'];
  history: Revision[];
  playback?: TrailDrawing;
  approaching?: boolean;
  continuing?: boolean;
  unreachable?: boolean;
  phase: 'draw' | 'run' | 'finished' | 'stopped' | 'occupied';
  run: number;
  actorEpoch: number;
  heading?: number;
  celebration?: CatCommandAttention;
  overview: boolean;
  sideFollow: boolean;
  position: Vec3;
  stopping?: 'stop' | 'close';
};
export type TrailRest = { room: HomeRoomId; run: number; actorEpoch: number; heading?: number; position?: Vec3 };
export type OpenTrail = (room: HomeRoomId, world: NativeRoomWorld, start: Vec3) => void;
export type ApartmentTrail = NonNullable<ReturnType<typeof useApartmentTrail>['trail']>;

function restoreTrail(rooms: ReturnType<ApartmentStore['navigationWorlds']>, room: HomeRoomId, route: SavedTrailRoute): Revision | undefined {
  const world = rooms[room];
  if (!world) return;
  const saved = readTrailRoute(rooms, room, route);
  if (!saved) return;
  const course = apartmentTrail(world, saved.start, room, rooms);
  const result = course.solve(saved.points);
  if (result.blocked !== undefined || result.trimmed || !result.beats.length) return;
  // A moved sofa can cover the old floor finish. Loading must not
  // silently promote that finish to a jump or slide it into the aisle.
  const end = result.beats[0].native.path.at(-1)!;
  if (Math.hypot(end[0] - saved.finish[0], end[1] - saved.finish[1], end[2] - saved.finish[2]) > .02) return;
  return { course, drawing: { points: saved.points, result } };
}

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
      position: start, overview: false, sideFollow: true });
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
    const cancelled = current.phase === 'draw' && !current.continuing;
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

  // A continuation keeps its original ink but starts at the resting
  // cat. Calculate its first stride once per edit, never on a camera pan.
  const revision = session?.history.at(-1);
  const drawing = revision?.drawing;
  const editing = session?.phase === 'draw' && session.continuing;
  const course = revision?.course, position = session?.position, prepared = session?.playback;
  const approach = useMemo(() => editing && drawing && position && course
    ? prepared ?? course.replay(drawing, position) : undefined,
    [editing, drawing, position, course, prepared]);

  if (!visible) return { openTrail, holdForPet, rest, releaseLanding };
  // Previous plans are only for undo. Passing the entire history to each
  // control makes React's development profiler traverse every earlier route.
  const { history, playback, ...view } = session;
  const playing = session.phase === 'run';
  const finished = !playing && session.phase !== 'draw';
  const result = drawing?.result;
  const playable = !!result?.beats[0] && result.blocked === undefined;
  // A run can drop a lamp onto the return path. Check on user actions,
  // never per frame. Undo retains the snapshot that produced each stroke.
  const currentRoute = (): Revision | undefined => {
    if (!revision) return;
    const rooms = store.navigationWorlds();
    if (revision.course.matches(rooms)) return revision;
    return restoreTrail(rooms, session.room, saveTrailRoute(revision.course, session.room, revision.drawing));
  };
  const historyWith = (route: Revision) => route === revision ? history : [...history.slice(0, -1), route];
  const edit = (update: (history: Revision[]) => Revision[]) => {
    setSession(current => current?.run === session.run && current.phase === 'draw' && !current.stopping
      ? { ...current, browsing: false, unreachable: false, playback: undefined, history: update(current.history) } : current);
  };
  const start = () => {
    if (playing) return setSession(current => current?.phase === 'run' && !current.stopping
      ? { ...current, stopping: 'stop' } : current);
    if (!playable || !drawing || session.stopping) return;
    triggerHaptic();
    const route = currentRoute();
    const next = route && (route === revision && editing ? approach : route.course.replay(route.drawing, session.position));
    if (!route || !next) return setSession({ ...session, unreachable: true });
    // Retain a successfully restored layout for subsequent replays. A new
    // obstacle will still invalidate it at the next Start or Continue.
    setSession({ ...session, course: route.course, history: historyWith(route),
      phase: 'run', run: ++serial.current, playback: next, approaching: !!next.result.beats[0].native.trailStart, unreachable: false });
  };
  const joined = (key: string) => {
    setSession(current => current?.phase === 'run' && current.approaching && key === 'trail-' + current.run
      ? { ...current, approaching: false } : current);
  };
  const finish = (key: string, position: Vec3, motion?: CatTravelMotion) => {
    const issuedAt = Date.now();
    setSession(current => {
      if (current?.phase !== 'run' || key !== 'trail-' + current.run) return current;
      const goal = current.playback!.result.beats[0].native.path.at(-1)!;
      const reached = Math.hypot(position[0] - goal[0], position[1] - goal[1], position[2] - goal[2]) < .02;
      const heading = motion?.heading ?? current.heading ?? 0;
      // The actor can acknowledge the flag with its ears, head and tail
      // without taking a step or delaying the replay controls.
      const celebration: CatCommandAttention | undefined = reached && !current.stopping ? {
        id: current.run, issuedAt, trailFinish: position[1] > FLOOR_Y+.01 ? 'perch' : 'course',
        target: [position[0]+Math.sin(heading),position[1]+.65,position[2]+Math.cos(heading)],
      } : undefined;
      return { ...current, playback: undefined, phase: current.stopping ? 'stopped' : reached ? 'finished' : 'occupied',
        stopping: current.stopping === 'close' ? 'close' : undefined, position, heading: motion?.heading, celebration };
    });
  };
  const continueDrawing = () => {
    if (session.phase !== 'finished') return;
    const route = currentRoute();
    if (!route) return setSession({ ...session, unreachable: true });
    const { room } = trailLocation(session.room, session.position);
    setSession({ ...session, course: route.course, history: historyWith(route),
      phase: 'draw', viewRoom: room, underCamera: undefined, overview: false,
      browsing: false, continuing: true, unreachable: false, recenter: (session.recenter ?? 0)+1 });
  };
  const saveRoute = () => playable && !playing && revision
    ? saveTrailRoute(revision.course, session.room, revision.drawing) : undefined;
  const loadRoute = (route: SavedTrailRoute) => {
    if (playing || session.stopping) return false;
    const { room, position } = session;
    const revision = restoreTrail(store.navigationWorlds(), room, route);
    if (!revision) return false;
    const { course, drawing: restored } = revision;
    const playback = course.replay(restored, position);
    if (!playback) return false;
    setSession({ ...session, phase: 'draw', course, playback, history: [revision], continuing: true,
      run: ++serial.current, overview: true, underCamera: undefined, browsing: false, unreachable: false });
    return true;
  };
  const clear = () => {
    if (!finished && !session.continuing) return setSession(current => current?.phase === 'draw' && !current.stopping
      ? { ...current, history: [], underCamera: undefined, recenter: (current.recenter ?? 0) + 1 } : current);
    // Drawing again starts on the last support, including a foreign room.
    const { room, position } = trailLocation(session.room, session.position);
    const world = store.read().worlds[room];
    if (!world) return;
    if (room !== session.room) arrive(room);
    begin(room, world, position, room === session.room ? session.actorEpoch : ++serial.current, session.heading);
  };
  const browse = (room?: HomeRoomId) => {
    setSession(current => {
      if (current?.phase !== 'draw' || current.stopping) return current;
      return {
        ...current, browsing: true, underCamera: undefined,
        viewRoom: room ?? current.underCamera ?? current.viewRoom,
        overview: room === undefined && !current.overview,
        recenter: (current.recenter ?? 0) + 1,
      };
    });
  };
  return { openTrail, holdForPet, rest, releaseLanding, trail: {
    ...view, paused: !active, drawing, readMotion: () => playing ? playback : approach ?? drawing, playing, finished, playable, close, start, joined, finish, clear, continueDrawing, saveRoute, loadRoute,
    switchPlaybackView: () => setSession(current => current && current.phase !== 'draw' && !current.stopping
      ? { ...current, sideFollow: !current.sideFollow } : current),
    currentRoom: finished ? trailLocation(session.room, session.position).room : playing ? session.room : session.underCamera ?? session.viewRoom,
    trackRoom: (id: HomeRoomId) => setSession(current => current?.phase === 'draw' && !current.stopping &&
      current.run === session.run && id !== (current.underCamera ?? current.viewRoom) ? { ...current, underCamera: id } : current),
    selectRoom: (room: HomeRoomId) => browse(room),
    toggle: () => browse(),
    undo: () => session.continuing && history.length === 1 ? clear() : edit(history => history.slice(0, -1)),
    // Two releases can arrive before React paints the first one. Keep the
    // lens from each touch but attach the next stroke to the latest flag.
    draw: (plan: (previous?: TrailDrawing) => TrailDrawing) => {
      const next = plan(drawing);
      edit(history => [...history.slice(-31), { course: session.course,
        drawing: history === session.history ? next : plan(history.at(-1)?.drawing) }]);
    },
  } };
}

type Lens = ReturnType<typeof trailLens>;
type Project = (p: Ink) => Ink;
type CameraMove = { step: number; lens: Lens; carry?: (project: Project) => void };

export function TrailCanvas({ trail, lens: base, switching, moveCamera, pannedRef }: {
  trail: ApartmentTrail; switching?: boolean; lens: Lens;
  /** Asks the renderer for a view and returns the step it will report. */
  moveCamera?: (view: Lens) => number;
  /** Returns the lens actually applied, ignoring obsolete reports. */
  pannedRef?: RefObject<((step: number) => Lens | undefined) | undefined>;
}) {
  const { course, drawing, overview } = trail;
  const [offset, setOffset] = useState<Lens>();
  const lens = offset ?? base;
  const live = useRef<Lens | undefined>(undefined);
  const anchors = useMemo(() => new WeakMap<Ink, { visible: Ink; floor?: Ink }>(), []);
  const touchDown = useRef(base);
  const tracked = useRef(trail.underCamera ?? base.focus);
  useLayoutEffect(() => {
    if (!offset?.centerRoom || offset.centerRoom === tracked.current) return;
    tracked.current = offset.centerRoom;
    trail.trackRoom(offset.centerRoom);
  }, [offset, trail]);
  const pan = useMemo(() => !overview && moveCamera ? trailPan(base) : undefined, [base, overview, moveCamera]);
  const { size, width, height, scale, show } = lens;
  const follow = useCallback((old: Lens, moved: Lens): Project => {
    // Keep each sample in its original world plane. A shelf moves
    // farther than the floor behind it under a perspective camera.
    const pads = course.markers(true, old.focus).map(old.show);
    return (p: Ink) => {
      let anchor = anchors.get(p);
      if (!anchor) {
        let level = FLOOR_Y;
        for (const pad of pads) {
          const gap = Math.hypot(pad.x-p.x,pad.y-p.y)*old.scale;
          if (gap >= 10 || pad.surfaceY === undefined) continue;
          // A stroke through the arrow follows its top. A pass by
          // the rim should still track the aisle behind the furniture.
          level = Math.max(level, FLOOR_Y+(pad.surfaceY-FLOOR_Y)*Math.min(1,(10-gap)/6));
        }
        anchor = level > FLOOR_Y
          ? { visible: old.read({ ...p, surfaceY: level }), floor: old.read(p) }
          : { visible: old.read(p) };
      }
      // Depth is only for wet ink. Let the usual gesture tests decide
      // which furniture crossings actually request a landing.
      const { x, y } = moved.show(anchor.visible);
      const visible = { x, y };
      anchors.set(visible, anchor);
      return visible;
    };
  }, [anchors, course]);
  // Only a camera report can advance the ink. A timeout can fire while
  // the apartment is still showing an older frame.
  const moves = useRef<CameraMove[]>([]);
  const arrive = useCallback((step: number) => {
    const queue = moves.current;
    let next: CameraMove | undefined;
    while (queue.length && queue[0].step <= step) next = queue.shift();
    if (!next) return;
    const old = live.current ?? base, moved = next.lens;
    live.current = moved;
    setOffset(moved);
    next.carry?.(follow(old, moved));
    return moved;
  }, [base, follow]);
  useLayoutEffect(() => {
    if (!pannedRef) return;
    pannedRef.current = arrive;
    return () => { if (pannedRef.current === arrive) pannedRef.current = undefined; };
  }, [pannedRef, arrive]);
  const scroll = (delta: Ink, carry: CameraMove['carry'], elapsedMs: number) => {
    if (!delta.x && !delta.y) return false;
    const queue = moves.current;
    const displayed = live.current ?? base;
    const requested = queue.at(-1)?.lens ?? displayed;
    // A stalled renderer must not accumulate a whole room of motion.
    // Keep the edge gesture alive and allow a reversal immediately.
    const dx = (requested.pan?.x ?? 0) - (displayed.pan?.x ?? 0);
    const dy = (requested.pan?.y ?? 0) - (displayed.pan?.y ?? 0);
    if (queue.length >= 24) return true;
    // Reserve more travel for a 20 Hz stroke through several rooms.
    // When frames speed up, never pull an outstanding move backwards.
    const limit = Math.min(size*.05, 18, Math.max(11, elapsedMs*.36));
    const budget = Math.max(Math.hypot(dx,dy), limit);
    const pending = Math.hypot(dx+delta.x,dy+delta.y);
    let step = delta;
    if (pending > budget) {
      const ratio = budget / pending;
      step = { x: (dx+delta.x)*ratio-dx, y: (dy+delta.y)*ratio-dy };
    }
    if (Math.hypot(step.x,step.y) < .05) return true;
    const next = pan?.(requested.pan, step);
    if (!next || !moveCamera) return false;
    queue.push({ step: moveCamera(next.lens), lens: next.lens, carry });
    return true;
  };
  const commit = (stroke: Ink[]) => {
    const view = live.current ?? base;
    // Near a landing arrow the visible line moves with the raised surface.
    // If the gesture misses that landing, its floor point must still come
    // from the frame of the touch, not the camera at lift-off.
    const hits = new Map<Ink, Ink>();
    const points = stroke.map(p => {
      const floor = anchors.get(p.touch ?? p)?.floor;
      if (!floor) return view.read(p);
      hits.set(floor, p);
      return floor;
    });
    const picking = hits.size ? { ...view, show: (p: Ink) => hits.get(p) ?? view.show(p) } : view;
    const initial = touchDown.current;
    trail.draw(previous => course.plan(previous, points, size, picking, overview, initial, trail.continuing));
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
  if (trail.unreachable) hint = 'unreachableStart';
  else if (trail.phase === 'occupied' || trail.phase === 'stopped') hint = trail.phase;
  else if (trail.playing) hint = trail.approaching ? 'approaching' : 'running';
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
    {!trail.playing && <TrailLibrary trail={trail}/>}
    <Pressable style={({ pressed }) => [styles.tool, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={t('home.trail.close')} onPress={trail.close}>
      <Ionicons name="close" size={24} color={GameColors.text}/>
    </Pressable>
  </>;
}

export function TrailControls({ trail }: { trail: ApartmentTrail }) {
  const { t } = useTranslation();
  const action = trail.playing ? 'stop' : trail.finished ? 'replay' : 'start';
  return <View style={styles.row}>
    {trail.phase === 'finished' && <Pressable style={styles.tool} accessibilityRole="button"
      accessibilityLabel={t('home.trail.continueDrawing')} onPress={trail.continueDrawing}>
      <Ionicons name="pencil-outline" size={23} color={GameColors.secondaryDark}/>
    </Pressable>}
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
