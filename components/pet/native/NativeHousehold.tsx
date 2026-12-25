/* Mutable Filament state stays on the drawing thread. */
/* eslint-disable @typescript-eslint/no-require-imports */
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { RenderCallbackContext, useFilamentContext, useModel } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { actorInView, type RoomViewport } from '@/utils/native-room-camera';
import { residentLanes } from '@/utils/native-cat-traffic';
import { residents, roomAt, type Floor, type Scene } from '@/utils/household';
import type { LeafFall } from '@/utils/household-attention';
import { outfitAt } from '@/utils/household-bedtime';
import { rearrangeHousehold } from '@/utils/household-layout';
import { householdActions, seatId, sharedChoices, type HouseholdControls } from '@/utils/household-tasks';
import { nextBeat, queueHouseholdTask, type Schedule } from '@/utils/household-routine';
import { advanceInvitation, type Invitation, type PuzzleClock } from '@/utils/household-invitation';
import { handTargets, propsAt, pieces, nightPieces, type Appliance } from '@/utils/household-props';
import {
  advanceScene,
  avoidOccupant,
  beginScene,
  residentPoint,
  sofaClock,
  speakingPerson,
  type Playback,
} from '@/utils/household-motion';
import {
  blendFingers,
  eyelids,
  facialPose,
  fingerWeights,
  followAction,
  invitePlayer,
  lookIntoTurn,
  quietPosture,
  seatedConversation,
} from '@/utils/native-household-gestures';
import { drapeJoint, duvetWeights, garmentWeights, jointFolds } from '@/utils/native-household-cloth';
import { braceOnSeat, clearWaist, climbPosture, reachHouseholdProps } from '@/utils/native-household-arms';
import { feetForPose, plantHouseholdFeet, residentRise } from '@/utils/native-household-legs';
import type { Vec3 } from '@/utils/native-room-geometry';
import { worldTime, type WorldClock } from '@/utils/world-clock';
import { useHouseholdActor, type HouseholdOutfit, type RegisterResident } from './use-household-actor';
import { useModelShadows } from './use-model-shadows';

export type HouseholdLine = { key: string; point: Vec3; puzzle?: boolean };
type Props = {
  controls?: HouseholdControls;
  registerPickEntities?: RegisterResident;
  outfits?: Partial<Record<HouseholdOutfit['person'], HouseholdOutfit>>;
  viewport?: ISharedValue<RoomViewport>;
  puzzleClock?: ISharedValue<PuzzleClock>;
  onLine?: (line: HouseholdLine | undefined) => void;
  floor: Floor;
  trafficLanes: ISharedValue<Vec3[]>;
  appliances: ISharedValue<Appliance | undefined>;
  cat: ISharedValue<Vec3>;
  catLanding?: Vec3;
  leafFall: ISharedValue<LeafFall | undefined>;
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
  controls,
  registerPickEntities,
  floor,
  trafficLanes,
  viewport,
  puzzleClock,
  onLine,
  appliances,
  cat,
  catLanding,
  leafFall,
  active,
  reduceMotion,
  clock,
}: Props) {
  'use no memo';
  const { rugs } = floor;
  const alex = useHouseholdActor('alex', outfits?.alex, registerPickEntities);
  const mia = useHouseholdActor('mia', outfits?.mia, registerPickEntities);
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
  const { transformManager, renderableManager, scene: filamentScene } = useFilamentContext();
  const identity = useMemo(() => transformManager.createIdentityMatrix(), [transformManager]);
  const command = useSharedValue<Scene | undefined>(undefined);
  const playback = useSharedValue<Playback | undefined>(undefined);
  const currentScene = useRef<Scene | undefined>(undefined);
  const layout = useRef(floor);
  const schedule = useRef<Schedule | undefined>(undefined);
  const currentClock = useRef(clock);
  const still = useSharedValue(false);
  const placed = useSharedValue(false);
  useEffect(() => {
    currentClock.current = clock;
  }, [clock]);
  useEffect(() => {
    still.value = false;
    placed.value = false;
  }, [placed, still, models, toy, props, floor, reduceMotion]);

  const spoken = useSharedValue('');
  const invitation = useSharedValue<Invitation | undefined>(undefined);
  const say = useMemo(
    () =>
      Worklets.createRunOnJS((key: string, point: Vec3, puzzle: boolean) => {
        onLine?.(key ? { key, point, puzzle } : undefined);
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
    (reset = false, tapped = false) => {
      const before = playback.value;
      const old = currentScene.current;
      if (!reset && !tapped && !before?.request) return;
      if (!reset && !tapped && old && before?.request && before.request !== 'next') {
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
      if (reset && schedule.current?.requests?.length) next.schedule.requests = schedule.current.requests;
      schedule.current = next.schedule;
      const scene = next.scene;
      for (const { task, success } of next.results) controls?.notify(task, success ? 'finished' : 'blocked');
      for (const id of ['alex', 'mia'] as const) {
        const task = scene?.trips[id].errand?.task;
        if (task && !(task.person === 'both' && id === 'mia') && task !== old?.trips[id].errand?.task)
          controls?.notify(task, 'started');
      }
      currentScene.current = scene;
      command.value = scene;
      playback.value = scene && beginScene(scene, reset ? undefined : before);
      still.value = false;
      placed.value = false;
    },
    [cat, command, controls, playback, placed, still]
  );
  const request = useMemo(() => Worklets.createRunOnJS(plan), [plan]);
  useEffect(() => {
    const old = layout.current;
    layout.current = floor;
    const scene = currentScene.current;
    const before = playback.value;
    const agenda = schedule.current;
    if (!scene || !before || !agenda) return plan(true);
    const updated = rearrangeHousehold(old, floor, scene, before, agenda, cat.value);
    if (!updated) return;
    schedule.current = updated.schedule;
    currentScene.current = updated.scene;
    command.value = updated.scene;
    playback.value = updated.playback;
  }, [cat, command, floor, plan, playback]);

  useEffect(() => {
    if (!controls) return;
    controls.current = {
      options(room, id) {
        const person = id === 'resident:alex' ? 'alex' : id === 'resident:mia' ? 'mia' : undefined;
        const targetId = person ? undefined : id;
        const at = person && playback.value?.actors[person].position;
        if (at) room = roomAt(at)?.id ?? room;
        const current = schedule.current;
        const actions = current
          ? householdActions(room, layout.current, current.layout, currentScene.current?.inventory.stations, targetId)
          : [];
        return {
          room,
          targetId,
          person,
          actions,
          shared: current ? sharedChoices(room, layout.current, targetId) : [],
        };
      },
      seats() {
        const trips = currentScene.current?.trips;
        return trips ? [trips.alex, trips.mia].flatMap((trip) => (trip.sit && trip.support && !trip.rise ? [trip.support] : [])) : [];
      },
      assign(order) {
        if (!schedule.current) return;
        const catSeat = seatId(order) ? controls.catSeat() : undefined;
        const task = catSeat ? { ...order, catSeat } : order;
        schedule.current = queueHouseholdTask(schedule.current, task, currentScene.current);
        plan(false, true);
        if (schedule.current.requests?.includes(task)) {
          const waking = (['alex', 'mia'] as const).some(
            (id) =>
              (task.person === id || task.person === 'both') &&
              currentScene.current?.trips[id].errand?.night?.kind === 'wake'
          );
          controls.notify(task, waking ? 'waking' : 'rising');
        }
      },
    };
    return () => {
      controls.current = undefined;
    };
  }, [controls, plan, playback]);

  // With motion reduced, render only static stops. Advance the same routes
  // and hand-offs in small batches on JS while a command is outstanding.
  useEffect(() => {
    if (!active || !reduceMotion) return;
    const sync = () => {
      const scene = currentScene.current;
      let frame = playback.value;
      if (!scene || !frame) return;
      const assigned = scene.trips.alex.errand?.task || scene.trips.mia.errand?.task;
      const hour = clock ? (worldTime(clock) / 3600000) % 24 : 9;
      if (
        !scene.overnight &&
        !assigned &&
        !schedule.current?.requests?.length &&
        (hour < 6 || hour >= 23) !== scene.night
      )
        return plan(true);
      if ((scene.night && !schedule.current?.requests?.length) || (!assigned && !schedule.current?.requests?.length))
        return;
      const point = cat.value;
      for (let i = 0; i < 60 && !frame.request; i++) frame = advanceScene(scene, frame, 1 / 15, point);
      playback.value = frame;
      if (frame.request) plan();
    };
    sync();
    const timer = setInterval(sync, 250);
    return () => clearInterval(timer);
  }, [active, reduceMotion, clock, plan, playback, cat]);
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
      // Worklets exposes a live host object. Reading before.request after
      // writing playback.value would return the NEW request.
      const pending = before.request;
      if (active && !reduceMotion && (!pending || (pending === 'next' && !scene.night))) {
        const fall = leafFall.value;
        if (fall && Date.now() - fall.at > 700) leafFall.value = undefined;
        frame = advanceScene(scene, before, timeSinceLastFrame, cat.value, leafFall.value, catLanding);
        if (scene.night && clock) {
          const hour = (worldTime(clock) / 3600000) % 24;
          if (hour >= 6 && hour < 23) frame = { ...frame, request: 'next' };
        }
        if (frame !== before) playback.value = frame;
        if (frame.request && !pending) request();
      }
      const all = !placed.value;
      const a = scene.trips.alex,
        b = scene.trips.mia;
      const points = {
        alex: reduceMotion && !scene.night ? frame.actors.alex.position : residentPoint(a, frame.actors.alex, 'alex'),
        mia: reduceMotion && !scene.night ? frame.actors.mia.position : residentPoint(b, frame.actors.mia, 'mia'),
        maple: frame.actors.maple.position,
      };
      trafficLanes.value = residentLanes(scene, frame, [points.alex, points.mia, points.maple]);
      const rise = {
        alex: residentRise(frame.actors.alex, points.alex, rugs),
        mia: residentRise(frame.actors.mia, points.mia, rugs),
        maple: residentRise(frame.actors.maple, points.maple, rugs),
      };
      const evening = !!(a.errand?.night || b.errand?.night);
      const placements =
        all ||
        evening ||
        a.screen ||
        b.screen ||
        a.contact ||
        b.contact ||
        a.carrying ||
        b.carrying ||
        a.errand?.item ||
        b.errand?.item
          ? propsAt(scene, frame, rise, rugs)
          : undefined;
      const view = active && !reduceMotion ? viewport?.value : undefined;
      const prior = invitation.value;
      const cue = advanceInvitation(prior, puzzleClock, scene, frame, points, view, timeSinceLastFrame);
      if (cue || prior) invitation.value = cue;
      const speaker = active && !reduceMotion ? speakingPerson(scene, frame) : undefined;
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
        const reappeared = hidden.value;
        if (reappeared) hidden.value = false;
        const y = p[1] + rise[id];
        animator.applyAnimation(0, reduceMotion && !scene.night ? 0 : actor.sample);
        const previousOutfit = wearing.value;
        if (id !== 'maple' && layers) {
          const outfit = outfitAt(!!scene.inventory.nightwear?.[id], scene.trips[id].errand?.night, actor.elapsed);
          if (all || reappeared || outfit !== wearing.value) {
            const off = identity.scaling([0.0001, 0.0001, 0.0001]);
            for (const pair of layers.pairs) {
              // Skinned positions come from the shared skeleton, so
              // scaling the mesh alone cannot hide the other outfit.
              if (pair.skinned) {
                const night = outfit & pair.mask;
                filamentScene.removeEntity(night ? pair.day : pair.night);
                const activeLayer = night ? pair.night : pair.day;
                transformManager.setTransform(activeLayer, identity);
                filamentScene.addEntity(activeLayer);
                continue;
              }
              transformManager.setTransform(pair.day, outfit & pair.mask ? off : identity);
              transformManager.setTransform(pair.night, outfit & pair.mask ? identity : off);
            }
            // Both outfits share the same eyes and deforming eyelids.
            transformManager.setTransform(layers.eyes, identity);
            wearing.value = outfit;
          }
        }
        if (!reduceMotion && actor.fade < 1) animator.applyCrossFade(0, actor.previous, actor.fade);
        const feet = !reduceMotion && legs && feetForPose(actor, p, rise[id], rugs, arms?.stance);
        if (feet && legs) plantHouseholdFeet(transformManager, identity, legs, feet, actor);
        const targets =
          id !== 'maple' && (placements || scene.trips[id].shelfEdge)
            ? handTargets(scene.trips[id], actor, placements?.result ?? {})
            : undefined;
        if (!reduceMotion && arms && legs && id !== 'maple') {
          const trip = scene.trips[id];
          const origin: Vec3 = [p[0], y, p[2]];
          if (actor.turn) lookIntoTurn(transformManager, arms, actor.turn);
          const item = trip.errand?.item;
          followAction(transformManager, arms, actor, item && placements?.result[item]?.p, trip);
          if (cue?.id === id) invitePlayer(transformManager, arms, actor, cue.elapsed, cue.reply);
          if (scene.sofaChat || trip.screen || actor.relaxed || actor.clip === 'eat') {
            const partner = id === 'alex' ? 'mia' : 'alex';
            const peer = points[partner];
            const side = (peer[0] - p[0]) * Math.cos(actor.heading) - (peer[2] - p[2]) * Math.sin(actor.heading);
            quietPosture(transformManager, arms, id, actor, trip, Math.max(-1, Math.min(1, side)));
            if (scene.sofaChat && !trip.screen)
              seatedConversation(
                transformManager,
                arms,
                id,
                side > 0 ? 1 : -1,
                sofaClock(frame, id),
                sofaClock(frame, partner)
              );
          }
          const holding =
            trip.activity === 'take' ? actor.done : trip.carrying && !(trip.activity === 'put' && actor.done);
          if (!holding && !actor.seated) clearWaist(transformManager, arms, actor);
          if (actor.brace) climbPosture(transformManager, arms, actor.brace);
          if (targets)
            reachHouseholdProps(
              transformManager,
              identity,
              arms,
              legs,
              targets,
              origin,
              actor.heading,
              feet || undefined
            );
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
        if (id !== 'maple') {
          const { fingers, grip, eyes, faces, expression } = models[id];
          const trip = scene.trips[id];
          if (fingers) {
            const previous = grip.value;
            const update = all || reappeared || reduceMotion;
            const next: number[][] = [];
            let changed = false;
            for (let i = 0; i < 2; i++) {
              const mesh = fingers[i];
              const goal = reduceMotion ? [0, 0] : fingerWeights(actor, trip, targets, i === 1);
              const was = previous[i] ?? [];
              const weights = update ? goal : blendFingers(goal, was, timeSinceLastFrame);
              if (mesh && (update || weights[0] !== was[0] || weights[1] !== was[1])) {
                renderableManager.setMorphWeights(mesh, weights, 0);
                changed = true;
              }
              next.push(weights);
            }
            if (changed) grip.value = next;
          }
          if (eyes) {
            const asleep = !!(wearing.value & 8);
            const blink = asleep ? 1 : reduceMotion ? 0 : eyelids(id, actor, trip);
            const head = faces?.[wearing.value & 1];
            const fresh = reappeared || all || !!((previousOutfit ^ wearing.value) & 1);
            const was = expression.value;
            const pose = facialPose(
              actor, speaker === id, cue?.id === id, asleep, reduceMotion, reappeared ? [] : was, timeSinceLastFrame
            );
            const changed = fresh || pose.some((weight, i) => weight !== was[i]);
            if (head && changed) renderableManager.setMorphWeights(head, pose, 0);
            if (fresh || blink !== was[4] || pose[1] !== was[1]) {
              const lids = head ? [blink, (1 - blink) * pose[1]] : [blink];
              renderableManager.setMorphWeights(eyes, lids, 0);
            }
            if (changed || blink !== was[4]) expression.value = [...pose, blink];
          }
        }
        // The hem responds to the final world motion, including turns and steps.
        transformManager.setTransform(root, identity.rotate(actor.heading, [0, 1, 0]).translate([p[0], y, p[2]]));
        if (garment && legs) {
          // A new activity can start mid-stride. Preserve the fabric's
          // momentum across the blend, including changes to the head layer.
          const fresh = reappeared || !!((previousOutfit ^ wearing.value) & 6) || reduceMotion || !active;
          const hem = models[id].hem;
          const job = scene.trips[id].errand?.night;
          const bedding =
            job?.kind === 'sleep' || job?.kind === 'wake'
              ? placements?.result[id === 'mia' ? 'DuvetMia' : 'DuvetAlex']
              : undefined;
          const momentum = {
            ...(fresh ? { speed: 0 } : hem.value),
            night: !!(wearing.value & 4),
            mattress: bedding?.p[1],
          };
          const weights = garmentWeights(
            transformManager,
            garment,
            legs,
            fresh ? [] : folds.value,
            timeSinceLastFrame,
            momentum
          );
          hem.value = momentum;
          folds.value = weights;
          renderableManager.setMorphWeights(
            garment.shirt && wearing.value & 4 ? garment.shirt : garment.mesh,
            weights,
            0
          );
          const previous = models[id].bends.value;
          const next: number[][] = [];
          for (let i = 0; i < garment.bends.length; i++) {
            const part = garment.bends[i];
            const target = drapeJoint(transformManager, identity, part);
            const was = fresh ? [] : (previous[i] ?? []);
            const values = part.fold
              ? jointFolds(target, was, timeSinceLastFrame, garment.release, part.compress)
              : [target];
            if (values[0] !== was[0] || values[1] !== was[1] || values[2] !== was[2]) {
              renderableManager.setMorphWeights(wearing.value & part.mask ? part.night : part.day, values, 0);
            }
            next.push(values);
          }
          models[id].bends.value = next;
        }
        animator.updateBoneMatrices();
      }
      // Send two lines per exchange. The view projects the speaker's head
      // independently of the camera so panning doesn't restart a conversation.
      if (cue || scene.topic || spoken.value) {
        const id = cue?.id ?? speaker ?? 'alex';
        const key = cue?.key ?? (speaker ? scene.topic + '.' + speaker : '');
        // A speaker can resume walking before an invitation expires.
        // Follow their head without publishing a React update each frame.
        const track = cue && prior && Math.floor(cue.elapsed * 15) !== Math.floor(prior.elapsed * 15);
        if (key !== spoken.value || track) {
          spoken.value = key;
          const p = points[id];
          say(key, [p[0], p[1] + rise[id] + (id === 'alex' ? 1.94 : 1.72), p[2]], !!cue && !cue.reply);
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
          const key = name === 'Pencil' ? 'Sketchpad' : name === 'BroomHandle' ? 'Broom' : name;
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
        if (obj.folds) {
          const miaSide = name === 'DuvetMia';
          const sleeper = miaSide ? mia : alex;
          const motion = { state: reduceMotion || !active || sleeper.hidden.value ? undefined : sleeper.quilt.value };
          const weights = duvetWeights(
            transformManager,
            sleeper.hidden.value ? undefined : sleeper.legs,
            obj,
            obj.folds,
            miaSide,
            motion,
            timeSinceLastFrame
          );
          sleeper.quilt.value = motion.state;
          renderableManager.setMorphWeights(node, weights, 0);
        }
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
      invitation,
      puzzleClock,
      say,
      cat,
      trafficLanes,
      catLanding,
      leafFall,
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
      filamentScene,
      transformManager,
    ]
  );
  return null;
});
