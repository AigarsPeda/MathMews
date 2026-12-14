/* Mutable Filament state stays on the drawing thread. */
/* eslint-disable react-hooks/immutability, @typescript-eslint/no-require-imports */
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { RenderCallbackContext, useAnimator, useFilamentContext, useModel } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { actorInView, type RoomViewport } from '@/utils/native-room-camera';
import { householdFloor, residents, type Scene } from '@/utils/household';
import { nextBeat } from '@/utils/household-routine';
import { propsAt, pieces, type Appliance } from '@/utils/household-props';
import { advanceScene, avoidOccupant, beginScene, residentPoint, type Playback } from '@/utils/household-motion';
import { rugInset, type RugSurface } from '@/utils/native-ground-support';
import { FLOOR_Y, type NativeRoomObject, type Vec3 } from '@/utils/native-room-geometry';
import { worldTime, type WorldClock } from '@/utils/world-clock';
import { useModelShadows } from './use-model-shadows';

export type HouseholdLine = { key: string; point: Vec3 };
type Props = {
  viewport?: ISharedValue<RoomViewport>;
  onLine?: (line: HouseholdLine | undefined) => void;
  objects: NativeRoomObject[];
  appliances: ISharedValue<Appliance | undefined>;
  rugs: RugSurface[];
  cat: ISharedValue<Vec3>;
  active: boolean;
  reduceMotion: boolean;
  clock?: WorldClock;
};

function hasDishes(trip: Scene['trips']['alex']) {
  'worklet';
  const key = trip.errand?.item;
  return key === 'Bowl' || key === 'PlateA' || key === 'PlateB';
}

function useActor(source: number) {
  const model = useModel(source);
  const asset = model.state === 'loaded' ? model.asset : undefined;
  const root = model.state === 'loaded' ? model.rootEntity : undefined;
  const animator = useAnimator(asset);
  useModelShadows(asset);
  return useMemo(() => ({ root, animator, hidden: Worklets.createSharedValue(false) }), [root, animator]);
}

export const NativeHousehold = memo(function NativeHousehold({
  objects,
  viewport,
  onLine,
  appliances,
  rugs,
  cat,
  active,
  reduceMotion,
  clock,
}: Props) {
  'use no memo';
  const floor = useMemo(() => householdFloor(objects), [objects]);
  const alex = useActor(require('@/assets/3d/household/alex.glb'));
  const mia = useActor(require('@/assets/3d/household/mia.glb'));
  const maple = useActor(require('@/assets/3d/household/maple.glb'));
  const ball = useModel(require('@/assets/3d/native/toy-orangeBall.glb'));
  const toy = ball.state === 'loaded' ? ball.rootEntity : undefined;
  const kit = useModel(require('@/assets/3d/household/props.glb'));
  const asset = kit.state === 'loaded' ? kit.asset : undefined;
  useModelShadows(asset);
  const props = useMemo(
    () => asset && pieces.map((name) => ({ name, node: asset.getFirstEntityByName('Prop ' + name) })),
    [asset]
  );
  const models = useMemo(() => ({ alex, mia, maple }), [alex, mia, maple]);
  const { transformManager } = useFilamentContext();
  const identity = useMemo(() => transformManager.createIdentityMatrix(), [transformManager]);
  const command = useSharedValue<Scene | undefined>(undefined);
  const playback = useSharedValue<Playback | undefined>(undefined);
  const currentScene = useRef<Scene | undefined>(undefined);
  const layout = useRef(floor);
  const schedule = useRef<ReturnType<typeof nextBeat>['schedule'] | undefined>(undefined);
  const currentClock = useRef(clock);
  const still = useSharedValue(false);
  const placed = useSharedValue(false);
  useEffect(() => {
    currentClock.current = clock;
  }, [clock]);
  useEffect(() => {
    still.value = false;
    placed.value = false;
  }, [placed, still, models, toy, props, floor, rugs, reduceMotion]);

  const spoken = useSharedValue('');
  const say = useMemo(
    () =>
      Worklets.createRunOnJS((key: string, point: Vec3) => {
        onLine?.(key ? { key, point } : undefined);
      }),
    [onLine]
  );
  useEffect(
    () => () => {
      spoken.value = '';
      onLine?.(undefined);
    },
    [spoken, onLine]
  );
  useEffect(
    () => () => {
      appliances.value = undefined;
    },
    [appliances]
  );

  // Planning is infrequent and happens on JS. Camera changes, clock ticks
  // and a cat crossing a room boundary do not interrupt a scene.
  const plan = useCallback(
    (reset = false) => {
      const before = playback.value;
      const old = currentScene.current;
      if (!reset && !before?.request) return;
      if (!reset && old && before?.request && before.request !== 'next') {
        const result = avoidOccupant(layout.current, old, before, before.request, cat.value);
        currentScene.current = result.scene;
        command.value = result.scene;
        playback.value = result.playback;
        return;
      }
      const next = nextBeat(
        layout.current,
        cat.value,
        currentClock.current,
        reset ? undefined : schedule.current,
        reset ? undefined : old,
        before
      );
      schedule.current = next.schedule;
      const scene = next.scene;
      currentScene.current = scene;
      command.value = scene;
      playback.value = scene && beginScene(scene, before);
      placed.value = false;
    },
    [cat, command, playback, placed]
  );
  // eslint-disable-next-line react-hooks/refs
  const request = useMemo(() => Worklets.createRunOnJS(plan), [plan]);
  useEffect(() => {
    const old = layout.current;
    layout.current = floor;
    if (
      !command.value ||
      floor.adult.some((v, i) => old.adult[i] !== v || old.dog[i] !== floor.dog[i]) ||
      JSON.stringify(floor.fixtures) !== JSON.stringify(old.fixtures)
    )
      plan(true);
  }, [command, floor, plan]);

  RenderCallbackContext.useRenderCallback(
    ({ timeSinceLastFrame }) => {
      'worklet';
      if ((!active || reduceMotion) && still.value) return;
      const before = playback.value,
        scene = command.value;
      const hide = identity.translate([0, -20, 0]);
      if (
        !props ||
        !toy ||
        !before ||
        !scene ||
        !alex.root ||
        !mia.root ||
        !maple.root ||
        !alex.animator ||
        !mia.animator ||
        !maple.animator
      ) {
        for (const id of residents) {
          const root = models[id].root;
          if (root) transformManager.setTransform(root, hide);
        }
        if (toy) transformManager.setTransform(toy, hide);
        if (props) for (const { node } of props) if (node) transformManager.setTransform(node, hide);
        return;
      }
      if (still.value !== (!active || reduceMotion)) still.value = !active || reduceMotion;
      let frame = before;
      if (active && !reduceMotion && !before.request) {
        frame = advanceScene(scene, before, timeSinceLastFrame, cat.value);
        if (scene.night && clock) {
          const hour = (worldTime(clock) / 3600000) % 24;
          if (hour >= 6 && hour < 23) frame = { ...frame, request: 'next' };
        }
        playback.value = frame;
        if (frame.request) request();
      }
      const view = active && !reduceMotion ? viewport?.value : undefined;
      for (const id of residents) {
        const { root, animator, hidden } = models[id];
        if (!root || !animator) continue;
        const actor = frame.actors[id];
        const p = reduceMotion ? actor.position : residentPoint(scene.trips[id], actor, id);
        // Only the visible pose depends on the camera. Errands, navigation
        // and prop transfers continue on the apartment's common timeline.
        if (view && !actorInView(p, id === 'maple' ? .8 : 2.1, view)) {
          if (!hidden.value) {
            transformManager.setTransform(root, hide);
            hidden.value = true;
          }
          continue;
        }
        if (hidden.value) hidden.value = false;
        let y = p[1];
        if (y === FLOOR_Y)
          for (const rug of rugs) {
            const cover = Math.min(1, Math.max(0, 0.5 + rugInset(p, rug) * 5));
            y = Math.max(y, FLOOR_Y + cover * (rug.height - FLOOR_Y));
          }
        animator.applyAnimation(0, reduceMotion ? 0 : actor.sample);
        if (!reduceMotion && actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
        animator.updateBoneMatrices();
        transformManager.setTransform(root, identity.rotate(actor.heading, [0, 1, 0]).translate([p[0], y, p[2]]));
      }
      // Send two lines per exchange. The view projects the speaker's head
      // independently of the camera so panning doesn't restart a conversation.
      if (scene.topic || spoken.value) {
        const t = frame.actors.alex.elapsed;
        const id = t < 4 ? 'alex' : 'mia';
        const show =
          active &&
          !reduceMotion &&
          scene.topic &&
          scene.trips.alex.activity === 'talk' &&
          ((t > 0.3 && t < 3.82) || (t > 4.1 && t < 7.7));
        const key = show ? scene.topic + '.' + id : '';
        if (key !== spoken.value) {
          spoken.value = key;
          const p = frame.actors[id].position;
          say(key, [p[0], p[1] + (id === 'alex' ? 1.94 : 1.72), p[2]]);
        }
      }
      // A prop at rest stays in Filament until its owner or station changes.
      const all = !placed.value;
      const a = scene.trips.alex,
        b = scene.trips.mia;
      if (!all && !a.carrying && !b.carrying && !a.errand?.item && !b.errand?.item) return;
      const { result, appliance } = propsAt(scene, frame);
      if (appliance || appliances.value) appliances.value = appliance;
      for (const { name, node } of props) {
        if (!node) continue;
        if (!all) {
          const key = name === 'Pencil' ? 'Sketchpad' : name;
          const dish =
            key === 'Bowl' ||
            key === 'Rack' ||
            key.startsWith('Spoon') ||
            key.startsWith('Plate') ||
            key.startsWith('Food');
          if (dish) {
            if (!hasDishes(a) && !hasDishes(b)) continue;
          } else if (key !== a.errand?.item && key !== b.errand?.item) continue;
        }
        const obj = result[name];
        if (!obj) {
          transformManager.setTransform(node, hide);
          continue;
        }
        const { pitch, roll, yaw, p, size } = obj;
        let matrix = identity;
        if (size !== 1) matrix = matrix.scaling([size, size, size]);
        if (pitch) matrix = matrix.rotate(pitch, [1, 0, 0]);
        if (roll) matrix = matrix.rotate(roll, [0, 0, 1]);
        transformManager.setTransform(node, matrix.rotate(yaw, [0, 1, 0]).translate(p));
      }
      if (all) placed.value = true;
      if (!all && a.errand?.item !== 'Ball' && b.errand?.item !== 'Ball') return;
      const ballPosition = result.Ball?.p;
      transformManager.setTransform(
        toy,
        ballPosition
          ? identity.scaling([0.22, 0.22, 0.22]).translate([ballPosition[0], ballPosition[1] - 0.079, ballPosition[2]])
          : hide
      );
    },
    [
      active,
      alex,
      props,
      appliances,
      placed,
      spoken,
      say,
      cat,
      clock,
      command,
      identity,
      mia,
      models,
      playback,
      maple,
      reduceMotion,
      request,
      rugs,
      still,
      toy,
      viewport,
      transformManager,
    ]
  );
  return null;
});
