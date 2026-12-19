/* Mutable Filament state stays on the drawing thread. */
/* eslint-disable @typescript-eslint/no-require-imports */
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { RenderCallbackContext, useFilamentContext, useModel } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { actorInView, type RoomViewport } from '@/utils/native-room-camera';
import { householdFloor, residents, type Scene } from '@/utils/household';
import { outfitAt } from '@/utils/household-bedtime';
import { nextBeat } from '@/utils/household-routine';
import { handTargets, propsAt, pieces, nightPieces, type Appliance } from '@/utils/household-props';
import { advanceScene, avoidOccupant, beginScene, residentPoint, type Playback } from '@/utils/household-motion';
import type { RugSurface } from '@/utils/native-ground-support';
import { followAction, lookIntoTurn, quietPosture, seatedConversation } from '@/utils/native-household-gestures';
import { garmentWeights } from '@/utils/native-household-cloth';
import { braceOnSeat, climbPosture, reachHouseholdProps } from '@/utils/native-household-arms';
import { plantHouseholdFeet, supportedFeet, residentRise } from '@/utils/native-household-legs';
import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';
import { worldTime, type WorldClock } from '@/utils/world-clock';
import { useHouseholdActor, type HouseholdOutfit } from './use-household-actor';
import { useModelShadows } from './use-model-shadows';

export type HouseholdLine = { key: string; point: Vec3 };
type Props = {
  outfits?: Partial<Record<HouseholdOutfit['person'], HouseholdOutfit>>;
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

export const NativeHousehold = memo(function NativeHousehold({
  outfits,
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
  const alex = useHouseholdActor('alex', outfits?.alex);
  const mia = useHouseholdActor('mia', outfits?.mia);
  const maple = useHouseholdActor('maple');
  const ball = useModel(require('@/assets/3d/native/toy-orangeBall.glb'));
  const toy = ball.state === 'loaded' ? ball.rootEntity : undefined;
  const kit = useModel(require('@/assets/3d/household/props.glb'));
  const asset = kit.state === 'loaded' ? kit.asset : undefined;
  useModelShadows(asset);
  const props = useMemo(
    () =>
      asset &&
      pieces.map((name) => ({
        name,
        night: nightPieces.some((key) => key === name),
        node: asset.getFirstEntityByName('Prop ' + name),
      })),
    [asset]
  );
  const models = useMemo(() => ({ alex, mia, maple }), [alex, mia, maple]);
  const { transformManager, renderableManager } = useFilamentContext();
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
        reset ? undefined : before
      );
      schedule.current = next.schedule;
      const scene = next.scene;
      currentScene.current = scene;
      command.value = scene;
      playback.value = scene && beginScene(scene, reset ? undefined : before);
      still.value = false;
      placed.value = false;
    },
    [cat, command, playback, placed, still]
  );
  const request = useMemo(() => Worklets.createRunOnJS(plan), [plan]);
  useEffect(() => {
    const old = layout.current;
    layout.current = floor;
    if (
      !command.value ||
      floor.adult.some((v, i) => old.adult[i] !== v || old.dog[i] !== floor.dog[i]) ||
      JSON.stringify(floor.rugs) !== JSON.stringify(old.rugs) ||
      JSON.stringify(floor.fixtures) !== JSON.stringify(old.fixtures)
    )
      plan(true);
  }, [command, floor, plan]);

  // Reduced motion still follows the game clock, in static snapshots.
  useEffect(() => {
    if (!active || !reduceMotion || !clock) return;
    const sync = () => {
      const hour = (worldTime(clock) / 3600000) % 24;
      if ((hour < 6 || hour >= 23) !== currentScene.current?.night) plan(true);
    };
    sync();
    const timer = setInterval(sync, 1000);
    return () => clearInterval(timer);
  }, [active, reduceMotion, clock, plan]);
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
        if (frame !== before) playback.value = frame;
        if (frame.request) request();
      }
      const all = !placed.value;
      const a = scene.trips.alex,
        b = scene.trips.mia;
      const points = {
        alex: reduceMotion && !scene.night ? frame.actors.alex.position : residentPoint(a, frame.actors.alex, 'alex'),
        mia: reduceMotion && !scene.night ? frame.actors.mia.position : residentPoint(b, frame.actors.mia, 'mia'),
        maple: frame.actors.maple.position,
      };
      const rise = {
        alex: residentRise(frame.actors.alex, points.alex, rugs),
        mia: residentRise(frame.actors.mia, points.mia, rugs),
        maple: residentRise(frame.actors.maple, points.maple, rugs),
      };
      const evening = !!(a.errand?.night || b.errand?.night);
      const placements =
        all || evening || a.carrying || b.carrying || a.errand?.item || b.errand?.item
          ? propsAt(scene, frame, rise)
          : undefined;
      const view = active && !reduceMotion ? viewport?.value : undefined;
      for (const id of residents) {
        const { root, animator, hidden, legs, arms, garment, folds, layers, wearing } = models[id];
        if (!root || !animator) continue;
        const actor = frame.actors[id];
        const p = points[id];
        // Only the visible pose depends on the camera. Errands, navigation
        // and prop transfers continue on the apartment's common timeline.
        if (view && !actorInView(p, id === 'maple' ? 0.8 : 2.1, view)) {
          if (!hidden.value) {
            transformManager.setTransform(root, hide);
            hidden.value = true;
          }
          continue;
        }
        if (hidden.value) hidden.value = false;
        const y = p[1] + rise[id];
        animator.applyAnimation(0, reduceMotion && !scene.night ? 0 : actor.sample);
        if (id !== 'maple' && layers) {
          const outfit = outfitAt(!!scene.inventory.nightwear?.[id], scene.trips[id].errand?.night, actor.elapsed);
          if (outfit !== wearing.value) {
            const off = identity.scaling([0.0001, 0.0001, 0.0001]);
            for (const pair of layers.pairs) {
              transformManager.setTransform(pair.day, outfit & pair.mask ? off : identity);
              transformManager.setTransform(pair.night, outfit & pair.mask ? identity : off);
            }
            transformManager.setTransform(layers.eyes, outfit & 1 && !(outfit & 8) ? identity : off);
            wearing.value = outfit;
          }
        }
        if (!reduceMotion && actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
        if (!reduceMotion && legs && actor.feet)
          plantHouseholdFeet(
            transformManager,
            identity,
            legs,
            supportedFeet(actor.feet, p, actor.heading, rise[id], rugs)
          );
        if (!reduceMotion && arms && legs && id !== 'maple') {
          const trip = scene.trips[id];
          const origin: Vec3 = [p[0], y, p[2]];
          if (actor.turn) lookIntoTurn(transformManager, arms, actor.turn);
          followAction(transformManager, arms, actor);
          if (scene.sofaChat || actor.relaxed || actor.clip === 'eat') {
            const peer = points[id === 'alex' ? 'mia' : 'alex'];
            const side = (peer[0] - p[0]) * Math.cos(actor.heading) - (peer[2] - p[2]) * Math.sin(actor.heading);
            quietPosture(transformManager, arms, id, actor, trip, Math.max(-1, Math.min(1, side)));
            if (scene.sofaChat) seatedConversation(transformManager, arms, id, side > 0 ? 1 : -1, actor.elapsed);
          }
          if (actor.brace) climbPosture(transformManager, arms, actor.brace);
          const targets = placements && handTargets(trip, actor, placements.result);
          if (targets) reachHouseholdProps(transformManager, identity, arms, legs, targets, origin, actor.heading);
          if (actor.brace && trip.support && trip.sit?.climb)
            braceOnSeat(
              transformManager,
              arms,
              legs,
              origin,
              actor.heading,
              trip.sit.climb.brace ?? trip.support,
              trip.sit.climb.inset,
              actor.brace,
              trip.activity === 'book'
            );
        }
        animator.updateBoneMatrices();
        if (garment && legs) {
          const weights = garmentWeights(
            transformManager,
            garment,
            legs,
            all || reduceMotion ? [] : folds.value,
            timeSinceLastFrame
          );
          folds.value = weights;
          renderableManager.setMorphWeights(
            garment.shirt && wearing.value & 4 ? garment.shirt : garment.mesh,
            weights,
            0
          );
        }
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
          (scene.sofaChat
            ? (t > 2.28 && t < 3.97) || (t > 4.1 && t < 5.86)
            : scene.trips.alex.activity === 'talk' && ((t > 0.3 && t < 3.82) || (t > 4.1 && t < 7.7)));
        const key = show ? scene.topic + '.' + id : '';
        if (key !== spoken.value) {
          spoken.value = key;
          const p = points[id];
          say(key, [p[0], p[1] + (id === 'alex' ? 1.94 : 1.72), p[2]]);
        }
      }
      // A prop at rest stays in Filament until its owner or station changes.
      if (!placements) return;
      const { result, appliance } = placements;
      if (appliance || appliances.value) appliances.value = appliance;
      for (const { name, node, night } of props) {
        if (!node) continue;
        if (!all && night && !evening) continue;
        if (!all && !night) {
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
        if (obj.folds) renderableManager.setMorphWeights(node, obj.folds, 0);
        let matrix = identity;
        if (size !== 1) matrix = matrix.scaling([size, size, size]);
        if (obj.stretch) matrix = matrix.scaling(obj.stretch);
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
      renderableManager,
      transformManager,
    ]
  );
  return null;
});
