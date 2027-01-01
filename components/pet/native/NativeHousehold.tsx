/* Mutable Filament state stays on the drawing thread. */
/* eslint-disable @typescript-eslint/no-require-imports */
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { RenderCallbackContext, useFilamentContext, useModel } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { actorInView, HIDDEN_HOUSEHOLD_POSITION, type RoomViewport } from '@/utils/native-room-camera';
import { residentLanes } from '@/utils/native-cat-traffic';
import { residents, roomAt, type Floor, type Scene } from '@/utils/household';
import { pencilMark, type PencilMark } from '@/utils/household-drawing';
import { conversationBeat } from '@/utils/household-conversation';
import type { LeafFall } from '@/utils/household-attention';
import { outfitAt } from '@/utils/household-bedtime';
import { rearrangeHousehold } from '@/utils/household-layout';
import { smooth } from '@/utils/household-steps';
import { householdActions, sharedChoices, type HouseholdControls } from '@/utils/household-tasks';
import { carryCleanup, cleanupDue, CLEANUP_RETRY, tidyHousehold, tidyingPerson, type CleanupJob } from '@/utils/household-cleanup';
import { nextBeat, queueHouseholdTask, restartWelcome, type Schedule } from '@/utils/household-routine';
import { advanceInvitation, residentCrownHeight, type Invitation, type PuzzleClock } from '@/utils/household-invitation';
import { handTargets, propsAt, pieces, nightPieces, type Appliance } from '@/utils/household-props';
import {
  advanceScene,
  advanceTrailScene,
  TRAIL_DEPARTURE_SECONDS,
  avoidOccupant,
  beginScene,
  makeRoomForTrail,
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
  applySofaPose,
} from '@/utils/native-household-gestures';
import { articulateFingers, openGesture } from '@/utils/native-household-fingers';
import { FINGER_BASE, fingerAngles } from '@/utils/household-fingers';
import { SIDE_AXES, TRUNK_AXES, stepBody } from '@/utils/household-dynamics';
import { handLoads, senseBody, yieldPelvis, yieldUpperBody } from '@/utils/native-household-dynamics';
import { settleHair } from '@/utils/native-household-hair';
import { breathe, flexFeet, moveJaw } from '@/utils/native-household-detail';
import { aimEyes, articulateSpine, eyeCentre, eyeDirection, partnerGaze } from '@/utils/native-household-posture';
import { duvetWeights, fitTrouserSeat, garmentJointWeights, garmentWeights } from '@/utils/native-household-cloth';
import { shareShoulderFatigue, shoulderFrame, shoulderSupport } from '@/utils/native-household-girdle';
import { braceOnSeat, carryFreeShoulders, clearWaist, climbPosture, finishShoulders, reachHouseholdProps } from '@/utils/native-household-arms';
import { feetForPose, plantHouseholdFeet, residentRise } from '@/utils/native-household-legs';
import type { Vec3 } from '@/utils/native-room-geometry';
import { worldTime, type WorldClock } from '@/utils/world-clock';
import { useHouseholdActor, type HouseholdOutfit, type RegisterResident } from './use-household-actor';
import { useModelShadows } from './use-model-shadows';

export type HouseholdLine = { key: string; point: Vec3; puzzle?: boolean };
type Props = {
  cleanup?: ISharedValue<CleanupJob[]>;
  controls?: HouseholdControls;
  registerPickEntities?: RegisterResident;
  outfits?: Partial<Record<HouseholdOutfit['person'], HouseholdOutfit>>;
  viewport?: ISharedValue<RoomViewport & { followingCat?: boolean; roomWeight?: number }>;
  invitations?: ISharedValue<ISharedValue<PuzzleClock> | undefined>;
  onLine?: (line: HouseholdLine | undefined) => void;
  pencil: ISharedValue<PencilMark | undefined>;
  onDraw: (id: string) => void;
  onPower: (ids: string[]) => void;
  readFloor: () => Floor;
  trafficLanes: ISharedValue<Vec3[]>;
  appliances: ISharedValue<Appliance | undefined>;
  cat: ISharedValue<Vec3>;
  catLanding?: Vec3;
  departure?: Vec3[];
  trailRun?: { path: Vec3[]; offset: Vec3 };
  approachingDoor?: ISharedValue<number>;
  approachingFlag?: ISharedValue<Vec3 | undefined>;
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
  cleanup,
  outfits,
  controls,
  registerPickEntities,
  readFloor,
  trafficLanes,
  viewport,
  invitations,
  onLine,
  onPower,
  onDraw,
  pencil,
  appliances,
  cat,
  catLanding,
  approachingDoor, approachingFlag,
  departure,
  trailRun,
  leafFall,
  active,
  reduceMotion,
  clock,
}: Props) {
  'use no memo';
  const floor = readFloor();
  const { rugs } = floor;
  // A new jump target should not re-serialize the entire household rig.
  // The dog may still be turning into a sniff on the first frame.
  const launch = useSharedValue(departure);
  const launchTime = useSharedValue(0);
  useEffect(() => {
    launch.value = departure;
    launchTime.value = 0;
  }, [departure, launch, launchTime]);
  const landing = useSharedValue(catLanding);
  useEffect(() => { landing.value = catLanding; }, [catLanding, landing]);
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
  const runningTrail = useRef(trailRun);
  const motionless = useRef(reduceMotion);
  const still = useSharedValue(false);
  const placed = useSharedValue(false);
  const tidyAfter = useSharedValue(0);
  useEffect(() => {
    currentClock.current = clock;
  }, [clock]);
  useEffect(() => {
    motionless.current = reduceMotion;
  }, [reduceMotion]);
  useEffect(() => {
    still.value = false;
    placed.value = false;
  }, [placed, still, models, toy, props, floor, reduceMotion]);

  const spoken = useSharedValue('');
  const invitation = useSharedValue<Invitation | undefined>(undefined);
  // Closing a trail restores the invitation clock and may switch the
  // room receiving speech. Keep all three rigs on the same render callback.
  const receiver = useRef(onLine);
  const say = useMemo(
    () =>
      Worklets.createRunOnJS((key: string, point: Vec3, puzzle: boolean) => {
        receiver.current?.(key ? { key, point, puzzle } : undefined);
      }),
    []
  );
  useEffect(() => {
    receiver.current = onLine;
    return () => {
      receiver.current = undefined;
      spoken.value = '';
      onLine?.(undefined);
    };
  }, [spoken, onLine]);
  useEffect(
    () => () => {
      appliances.value = undefined;
    },
    [appliances]
  );

  const publish = useCallback((scene?: Scene) => {
    currentScene.current = scene;
    command.value = scene;
    const ids: string[] = [];
    if (scene) for (const { sit, page } of [scene.trips.alex, scene.trips.mia]) {
      if (page) onDraw(page.id);
      if (sit?.poweredId) ids.push(sit.room + ':' + sit.poweredId);
    }
    onPower(ids);
  }, [command, onDraw, onPower]);

  // Planning is infrequent and happens on JS. Camera changes, clock ticks
  // and a cat crossing a room boundary do not interrupt a scene.
  const plan = useCallback(
    (reset = false, tapped = false) => {
      const before = playback.value;
      const old = currentScene.current;
      if (!reset && !tapped && !before?.request) return;
      // Someone may be free right after planning, before their first step.
      const tidy = (scene: Scene, frame: Playback, agenda: Schedule) => {
        const jobs = cleanup?.value;
        if (!jobs?.length || Date.now() < tidyAfter.value || !cleanupDue(jobs, scene, frame)) return;
        const found = tidyHousehold(layout.current, scene, frame, agenda, jobs, cat.value, currentClock.current);
        if (!found) tidyAfter.value = Date.now() + CLEANUP_RETRY;
        return found;
      };
      if (!reset && !tapped && before?.request === 'tidy') {
        const frame = { ...before, request: undefined };
        const found = old && schedule.current && tidy(old, frame, schedule.current);
        if (found) {
          schedule.current = found.schedule;
          publish(found.scene);
          still.value = false;
          placed.value = false;
        }
        playback.value = found ? found.playback : frame;
        return;
      }
      if (!reset && !tapped && old && before?.request && before.request !== 'next' && before.request !== 'tidy') {
        const result = avoidOccupant(layout.current, old, before, before.request, cat.value, runningTrail.current);
        publish(result.scene);
        playback.value = result.playback;
        return;
      }
      const next = nextBeat(
        layout.current,
        cat.value,
        currentClock.current,
        reset ? undefined : schedule.current,
        reset ? undefined : old,
        reset ? undefined : before,
        undefined,
        motionless.current
      );
      if (reset && schedule.current?.requests?.length) next.schedule.requests = schedule.current.requests;
      if (reset && cleanup?.value.some((job) => job.position && !job.done)) {
        // The carrier starts over. Return the object to where it fell.
        cleanup.value = cleanup.value.map((job) =>
          job.done ? job : { ...job, position: undefined, lift: undefined, turn: undefined });
      }
      let scene = next.scene;
      let frame = scene && beginScene(scene, reset ? undefined : before);
      const found = scene && frame && tidy(scene, frame, next.schedule);
      if (found) ({ scene, playback: frame } = found);
      // A new activity can start while the cat is still on the way to
      // the loop. Check the planned stop before publishing the first step.
      const run = runningTrail.current;
      if (run && scene && frame && !found && !reset && !tapped) {
        const clear = makeRoomForTrail(layout.current, scene, frame, cat.value, run.path, run.offset);
        if (clear) ({scene, playback: frame} = clear);
      }
      schedule.current = found ? found.schedule : next.schedule;
      for (const { task, success } of next.results) controls?.notify(task, success ? 'finished' : 'blocked');
      for (const id of ['alex', 'mia'] as const) {
        const task = scene?.trips[id].errand?.task;
        if (task && !(task.person === 'both' && id === 'mia') && task !== old?.trips[id].errand?.task)
          controls?.notify(task, 'started');
      }
      publish(scene);
      playback.value = frame;
      still.value = false;
      placed.value = false;
    },
    [cat, cleanup, controls, playback, placed, publish, still, tidyAfter]
  );
  const request = useMemo(() => Worklets.createRunOnJS(plan), [plan]);
  useEffect(() => {
    const old = layout.current;
    layout.current = floor;
    const scene = currentScene.current;
    const before = playback.value;
    const agenda = schedule.current;
    if (!scene || !before || !agenda) return plan(true);
    if (old !== floor && restartWelcome(floor, currentClock.current, agenda, before)) return plan(true);
    const updated = rearrangeHousehold(old, floor, scene, before, agenda, cat.value);
    if (!updated) return;
    schedule.current = updated.schedule;
    publish(updated.scene);
    playback.value = updated.playback;
  }, [cat, floor, plan, playback, publish]);

  useEffect(() => {
    runningTrail.current = active && !reduceMotion ? trailRun : undefined;
    if (!active || reduceMotion || !trailRun) return;
    const scene = currentScene.current, before = playback.value;
    if (!scene || !before) return;
    const updated = makeRoomForTrail(floor, scene, before, cat.value, trailRun.path, trailRun.offset);
    if (!updated) return;
    publish(updated.scene);
    playback.value = updated.playback;
  }, [active, reduceMotion, trailRun, cat, floor, playback, publish]);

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
        if (!trips) return [];
        return [trips.alex, trips.mia].flatMap(({ sit, support, rise, desk }) => {
          if (!sit || !support || rise) return [];
          const surface = sit.mug ?? desk;
          return surface ? [support, surface] : [support];
        });
      },
      assign(order) {
        if (!schedule.current) return;
        const catSeat = ['watch', 'rest', 'book', 'coffee', 'deskDraw', 'deskWork', 'fireside', 'readingNook', 'breakfast'].includes(order.action)
          ? controls.catSeat() : undefined;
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
      // The system setting can arrive after the opening scene was planned
      // with a book and a ball in hand. A still pose cannot hold them.
      const welcoming = (schedule.current?.agenda.step ?? 0) < 0;
      if (welcoming && !assigned && !schedule.current?.requests?.length && (scene.trips.alex.carrying || scene.trips.mia.carrying))
        return plan(true);
      const hour = clock ? (worldTime(clock) / 3600000) % 24 : 9;
      if (
        !scene.overnight &&
        !assigned &&
        !schedule.current?.requests?.length &&
        (hour < 6 || hour >= 23) !== scene.night
      )
        return plan(true);
      const jobs = cleanup?.value;
      if (jobs?.length && !frame.request && Date.now() >= tidyAfter.value && cleanupDue(jobs, scene, frame)) {
        playback.value = { ...frame, request: 'tidy' };
        return plan();
      }
      const tidying = tidyingPerson(scene, frame);
      if (!tidying &&
        ((scene.night && !schedule.current?.requests?.length) || (!assigned && !schedule.current?.requests?.length)))
        return;
      const point = cat.value;
      for (let i = 0; i < 60 && !frame.request; i++) frame = advanceScene(scene, frame, 1 / 15, point);
      // Reduced motion advances in batches, without continuous hand playback.
      for (const id of ['alex', 'mia'] as const) {
        const trip = scene.trips[id];
        if (!trip.page) continue;
        const mark = pencilMark(trip.page, trip.sit?.facing ?? trip.facing, frame.actors[id].elapsed);
        if (mark?.progress === 1) pencil.value = mark;
      }
      playback.value = frame;
      // Without continuous motion the object goes straight back on arrival.
      const returned = tidying && !tidyingPerson(scene, frame) && scene.inventory.loose?.id;
      if (cleanup && returned && scene.inventory.locations.Loose === tidying)
        cleanup.value = cleanup.value.map((job) =>
          job.id === returned ? { ...job, position: job.to, lift: 1, turn: 0, done: true } : job);
      if (frame.request) plan();
    };
    sync();
    const timer = setInterval(sync, 250);
    return () => clearInterval(timer);
  }, [active, reduceMotion, clock, plan, playback, cat, cleanup, pencil, tidyAfter]);
  RenderCallbackContext.useRenderCallback(
    ({ timeSinceLastFrame }) => {
      'worklet';
      if ((!active || reduceMotion) && still.value) return;
      const before = playback.value,
        scene = command.value;
      const hide = identity.translate(HIDDEN_HOUSEHOLD_POSITION);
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
      const view = active && !reduceMotion ? viewport?.value : undefined;
      // Keep the lightweight chase rigs through the finish and camera
      // pullback. Only a running trail should reserve lanes for the cat.
      const followingCat = view?.followingCat || (view?.roomWeight ?? 1) < 1;
      // Worklets exposes a live host object. Reading before.request after
      // writing playback.value would return the NEW request.
      const pending = before.request;
      if (active && !reduceMotion && (!pending || (pending === 'next' && !scene.night))) {
        const fall = leafFall.value;
        if (fall && Date.now() - fall.at > 700) leafFall.value = undefined;
        const pace = {
          alex: alex.dynamics.value?.pace ?? 1,
          mia: mia.dynamics.value?.pace ?? 1,
        };
        if (view?.followingCat) {
          frame = advanceTrailScene(scene, before, timeSinceLastFrame, cat.value, leafFall.value, landing.value, pace, launch.value, approachingFlag?.value, approachingDoor?.value);
          if (launch.value) {
            launchTime.value += timeSinceLastFrame;
            if (launchTime.value >= TRAIL_DEPARTURE_SECONDS) launch.value = undefined;
          }
        } else frame = advanceScene(scene, before, timeSinceLastFrame, cat.value, leafFall.value, landing.value, pace);
        if (scene.night && clock) {
          const hour = (worldTime(clock) / 3600000) % 24;
          if (hour >= 6 && hour < 23) frame = { ...frame, request: 'next' };
        }
        const fallen = !frame.request && !pending ? cleanup?.value : undefined;
        if (fallen?.length && Date.now() >= tidyAfter.value && cleanupDue(fallen, scene, frame))
          frame = { ...frame, request: 'tidy' };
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
        a.desk ||
        b.desk ||
        a.contact ||
        b.contact ||
        a.carrying ||
        b.carrying ||
        a.errand?.item ||
        b.errand?.item
          ? propsAt(scene, frame, rise, rugs)
          : undefined;
      if (cleanup && !reduceMotion && frame !== before) {
        const carried = carryCleanup(cleanup.value, scene, frame, placements?.result.Loose);
        if (carried) cleanup.value = carried;
      }
      const prior = invitation.value;
      const cue = advanceInvitation(prior, invitations?.value, scene, frame, points, view, timeSinceLastFrame);
      if (cue || prior) invitation.value = cue;
      const speaker = active && !reduceMotion ? speakingPerson(scene, frame) : undefined;
      const seated = !!scene.sofaChat;
      const dialogueClip = seated ? 'rest' : 'talk';
      const chatting = active && !reduceMotion && !scene.night && scene.topic && !cue &&
        frame.actors.alex.clip === dialogueClip && frame.actors.mia.clip === dialogueClip;
      const priorEyes = chatting && !all ? {
        alex: models.alex.posture && !models.alex.hidden.value ? eyeCentre(transformManager, models.alex.posture) : undefined,
        mia: models.mia.posture && !models.mia.hidden.value ? eyeCentre(transformManager, models.mia.posture) : undefined,
      } : undefined;
      for (const id of residents) {
        const { root, animator, hidden, legs, arms, garment, folds, layers, wearing } = models[id];
        if (!root || !animator) continue;
        const actor = frame.actors[id];
        const p = points[id];
        // Keep simulating residents out of view. Skip their cloth and skin,
        // and sample the underlying skeleton at 15 Hz while off camera.
        const offscreen = view && !actorInView(p, id === 'maple' ? 0.8 : 2.1, view);
        const { dynamics, bodyTime } = models[id];
        const dt = frame !== before ? Math.min(0.067, Math.max(0, timeSinceLastFrame)) : 0;
        const resumeBody = bodyTime.value === undefined;
        const elapsed = (bodyTime.value ?? 0) + dt;
        if (followingCat && !resumeBody) bodyTime.value = undefined;
        if (offscreen) {
          if (!hidden.value) {
            transformManager.setTransform(root, hide);
            hidden.value = true;
          }
          // During a chase the household clock, routes, props and traffic
          // above keep advancing. An invisible rig needs no skinning or IK.
          if (id === 'maple' || followingCat) continue;
          if (!resumeBody && elapsed < 1 / 15 - 1e-6) {
            bodyTime.value = elapsed;
            continue;
          }
        }
        const reappeared = hidden.value && !offscreen;
        if (reappeared) hidden.value = false;
        const body = !reduceMotion && !followingCat && id !== 'maple' ? dynamics.value : undefined;
        const y = p[1] + rise[id];
        animator.applyAnimation(0, reduceMotion && !scene.night ? 0 : actor.sample);
        const previousOutfit = wearing.value;
        if (!offscreen && id !== 'maple' && layers) {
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
        // Ease the authored lean and the free arm back to standing. The
        // prop solve below keeps each occupied hand on its moving grip.
        if (!reduceMotion && actor.withdrawal) animator.applyCrossFade(0, 0, 1 - smooth(actor.withdrawal));
        const feet = !reduceMotion && legs && feetForPose(actor, p, rise[id], rugs, arms?.stance);
        if (feet && legs) {
          if (body) yieldPelvis(transformManager, legs, actor, body);
          plantHouseholdFeet(transformManager, identity, legs, feet, actor);
        }
        const targets =
          id !== 'maple' && (placements || scene.trips[id].shelfEdge)
            ? handTargets(scene.trips[id], actor, placements?.result ?? {})
            : undefined;
        const load = id === 'maple' ? [0, 0] : handLoads(actor, scene.trips[id], targets);
        const shoulders = models[id].shoulders;
        const nightJob = scene.trips[id].errand?.night;
        const shoulderStep =
          !reduceMotion && arms && legs && id !== 'maple' && (!followingCat || targets || actor.brace)
            ? shoulderFrame(shoulders.value, elapsed, load, shoulderSupport(nightJob, actor.elapsed, !!actor.brace, targets))
            : undefined;
        let freeGesture = false;
        if (!reduceMotion && arms && legs && id !== 'maple') {
          const trip = scene.trips[id];
          const origin: Vec3 = [p[0], y, p[2]];
          if (actor.turn) lookIntoTurn(transformManager, arms, actor.turn);
          const item = trip.errand?.item;
          followAction(transformManager, arms, actor, item && placements?.result[item]?.p, trip);
          if (cue?.id === id) invitePlayer(transformManager, arms, actor, cue.elapsed, cue.reply);
          const sofa = models[id].sofaPose;
          if (reappeared || actor.clip !== 'rest') {
            if (sofa.value) sofa.value = undefined;
          }
          if (scene.sofaChat || sofa.value || trip.screen || actor.relaxed || actor.clip === 'eat') {
            const partner = id === 'alex' ? 'mia' : 'alex';
            const peer = points[partner];
            const side = (peer[0] - p[0]) * Math.cos(actor.heading) - (peer[2] - p[2]) * Math.sin(actor.heading);
            quietPosture(transformManager, arms, id, actor, trip, Math.max(-1, Math.min(1, side)), shoulderStep);
            if (scene.sofaChat && !trip.screen && actor.clip === 'rest') {
              const seat = trip.support ?? p;
              const otherSeat = scene.trips[partner].support ?? peer;
              const front = trip.sit?.facing ?? trip.facing;
              const across = (otherSeat[0] - seat[0]) * Math.cos(front) - (otherSeat[2] - seat[2]) * Math.sin(front);
              sofa.value = applySofaPose(transformManager, arms, id, {
                side: across > 0 ? 1 : -1,
                t: sofaClock(frame, id),
                peerTime: sofaClock(frame, partner),
                seated: actor.seated,
                height: trip.support?.[1],
                release: 0,
              }, 0);
            } else if (sofa.value) {
              sofa.value = applySofaPose(transformManager, arms, id, sofa.value, elapsed);
            }
          }
          const holding =
            trip.activity === 'take' ? actor.done : trip.carrying && !(trip.activity === 'put' && actor.done);
          if (body) yieldUpperBody(transformManager, arms, actor, targets, body);
          if (!holding && !actor.seated) clearWaist(transformManager, arms, actor);
          freeGesture = !holding && !targets && !actor.brace;
          if (freeGesture) carryFreeShoulders(transformManager, arms, actor, shoulderStep);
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
              feet || undefined,
              shoulderStep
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
        transformManager.setTransform(root, identity.rotate(actor.heading, [0, 1, 0]).translate([p[0], y, p[2]]));
        if (id !== 'maple') {
          const { fingers, hands, grip, eyes, faces, expression, posture, gaze, spineState } = models[id];
          const trip = scene.trips[id];
          if (arms) finishShoulders(transformManager, identity, arms, shoulderStep);
          if (reduceMotion && shoulders.value) shoulders.value = undefined;
          if (posture && !followingCat) {
            const state = articulateSpine(transformManager, identity, posture, {
              previous: reduceMotion ? undefined : spineState.value,
              small: id === 'mia',
              seconds: elapsed,
              loads: { hands: 9.81 * (load[0] + load[1]), fatigue: body?.muscles.fatigue },
            });
            if (elapsed>0) spineState.value = reduceMotion ? undefined : state;
          }
          const jointAngles:number[][]=[];
          if (fingers && !offscreen && (!followingCat || targets)) {
            const previous = grip.value;
            const update = all || reappeared || reduceMotion;
            const next: number[][] = [];
            let changed = false;
            for (let i = 0; i < 2; i++) {
              const mesh = fingers[i];
              const goal = reduceMotion ? [0, 0] : fingerWeights(actor, trip, targets, i === 1);
              const was = previous[i] ?? [];
              const weights = update ? goal : blendFingers(goal, was, timeSinceLastFrame);
              const angles = fingerAngles(
                weights,
                (actor.clip === 'walk' && !targets) || actor.clip === 'work' ? body?.offset : undefined,
                TRUNK_AXES + i * SIDE_AXES + FINGER_BASE,
                actor.clip === 'work' && trip.desk ? actor.elapsed : undefined,
                i === 1 ? 1 : -1,
                freeGesture ? shoulderStep?.next[i]?.reachCurl : undefined,
                freeGesture ? shoulderStep?.next[i]?.trail : undefined
              );
              jointAngles.push(angles);
              const spread =
                freeGesture &&
                arms &&
                (actor.clip === 'wave' ||
                  actor.previousClip === 'wave' ||
                  actor.clip === 'stretch' ||
                  actor.previousClip === 'stretch')
                  ? openGesture(actor, transformManager.getTransform(arms.arms[i].shoulder), weights)
                  : 0;
              articulateFingers(transformManager, identity, hands?.[i], angles, spread, shoulderStep?.next[i]?.trail);
              if (mesh && (update || weights[0] !== was[0] || weights[1] !== was[1])) {
                renderableManager.setMorphWeights(mesh, weights, 0);
                changed = true;
              }
              next.push(weights);
            }
            if (changed) grip.value = next;
          }
          // While following the cat, animate background residents with
          // their authored clips and live hand/foot constraints. The fine
          // ligament solve can resume when the camera returns to the room.
          if (followingCat) {
            if (shoulderStep) shoulders.value = shoulderStep.next;
          } else if (arms && legs && !reduceMotion && elapsed > 0) {
            const sensed = senseBody(transformManager, arms, legs, actor, trip, targets, jointAngles);
            // A whole chase can separate these poses. Preserve fatigue,
            // but don't turn the entire pose change into one frame of speed.
            const prior = resumeBody && body ? { ...body, angles: sensed.angles, speed: sensed.angles.map(() => 0) } : body;
            const nextBody = stepBody(prior, sensed, arms.mia, elapsed);
            if (shoulderStep) {
              shareShoulderFatigue(nextBody, shoulderStep.next);
              shoulders.value = shoulderStep.next;
            }
            dynamics.value = nextBody;
            bodyTime.value = 0;
          }
          if (offscreen) {
            transformManager.setTransform(root, hide);
            continue;
          }
          const { detail, breathing, hair, hairState } = models[id];
          if (hair && !followingCat) {
            hairState.value = settleHair(
              transformManager, identity, hair, reappeared ? undefined : hairState.value,
              elapsed, actor.speed, id === 'mia', reduceMotion || !!(wearing.value & 8)
            );
          }
          if (detail && !followingCat) {
            flexFeet(transformManager, identity, detail, feet || undefined);
            breathing.value = breathe(
              transformManager, identity, detail, breathing.value, elapsed, actor.speed, id === 'mia', reduceMotion
            );
          }
          if (eyes) {
            const asleep = !!(wearing.value & 8);
            const blink = asleep ? 1 : reduceMotion ? 0 : eyelids(id, actor, trip);
            const peer = id === 'alex' ? 'mia' : 'alex';
            const beat = chatting && !asleep
              ? conversationBeat(
                  id, seated, seated ? sofaClock(frame, id) : actor.elapsed,
                  seated ? sofaClock(frame, peer) : frame.actors[peer].elapsed
                )
              : undefined;
            if (posture) {
              const partner = beat?.contact
                ? partnerGaze(transformManager, posture, peer, points[peer], rise[peer], beat, priorEyes?.[peer])
                : undefined;
              const next = asleep || reduceMotion
                ? [0, 0]
                : eyeDirection(actor, reappeared ? [] : gaze.value, timeSinceLastFrame, partner);
              aimEyes(transformManager, identity, posture, next, blink);
              gaze.value = next;
            }
            const head = faces?.[wearing.value & 1];
            const fresh = reappeared || all || !!((previousOutfit ^ wearing.value) & 1);
            const was = expression.value;
            const pose = facialPose(
              actor, speaker === id, cue?.id === id, asleep, reduceMotion, reappeared ? [] : was,
              timeSinceLastFrame, cue?.id === id ? cue.elapsed : undefined, beat
            );
            if (detail) moveJaw(transformManager, identity, detail, pose[3]);
            const changed = fresh || pose.some((weight, i) => weight !== was[i]);
            // The eyelids belong to the face, the lashes ride on the eyes. Glasses come off for sleep.
            const bare = asleep ? 1 : 0;
            const redraw = changed || blink !== was[4] || bare !== was[5];
            if (head && redraw) renderableManager.setMorphWeights(head, [...pose, blink, bare], 0);
            if (fresh || blink !== was[4] || pose[1] !== was[1]) {
              const lids = head ? [blink, (1 - blink) * pose[1]] : [blink];
              renderableManager.setMorphWeights(eyes, lids, 0);
            }
            if (redraw) expression.value = [...pose, blink, bare];
          }
        }
        // The hem responds to the final world motion, including turns and steps.
        if (garment && legs && !followingCat) {
          if (layers) fitTrouserSeat(transformManager, identity, legs, layers, !!(wearing.value & 2), actor.seated);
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
            const was = fresh ? [] : (previous[i] ?? []);
            const values = garmentJointWeights(transformManager, identity, part, was, timeSinceLastFrame, garment.release);
            if (values.some((value, j) => value !== was[j])) {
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
          say(key, [p[0], p[1] + rise[id] + residentCrownHeight(id), p[2]], !!cue && !cue.reply);
        }
      }
      // A prop at rest stays in Filament until its owner or station changes.
      if (!placements) return;
      const { result, appliance, mark } = placements;
      if (mark && !reduceMotion) pencil.value = mark;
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
      cleanup,
      tidyAfter,
      props,
      appliances,
      placed,
      pencil,
      spoken,
      invitation,
      invitations,
      say,
      cat,
      trafficLanes,
      landing,
      launch,
      launchTime,
      approachingDoor, approachingFlag,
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
