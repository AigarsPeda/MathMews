import { catPassage, type CatPassage } from '@/utils/native-cat-traffic';
import { catFloorRoute, catPassageMap, type Floor } from '@/utils/household';
import { actorInView, type RoomViewport } from '@/utils/native-room-camera';
import { catPropGroups, drawCatProps } from '@/utils/native-cat-props';
import { applyBowlMeal, bowlMealPose } from '@/utils/native-cat-meal';
import { translated } from '@/utils/apartment-world';
import { seatPressure, type SeatPressure } from '@/utils/native-soft-contact';
/* eslint-disable react-hooks/immutability */
/* Native asset requires are statically resolved by Metro. */
/* eslint-disable @typescript-eslint/no-require-imports */
import { petReaction, type CatPetting } from '@/utils/cat-petting';
import { followFeather, type FeatherTouch, type FeatherResponse } from '@/utils/guided-feather';
import { rockingChairContact, type RockingMotion } from '@/utils/native-rocking-chair';
import { catPacedPath, catWalkTiming, catCurveStride, catJumpPosePhase, catJumpPoint, catJumpAim, catJumpEffort, CAT_JUMP_PREPARE, catMotionSample, CAT_LANDING_WALK_PHASE, CAT_JUMP_TAKEOFF, CAT_JUMP_TOUCHDOWN, CAT_JUMP_HIND_TOUCHDOWN, catPathFromPosition, catPathCosts, catPathPoint, catTravelProgress, catWalkExitRate, type CatTravelMotion, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { RenderCallbackContext, useAnimator, useFilamentContext, useModel, type FilamentModel } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { resolveCatSkinId } from '@/constants/cat-skins';
import { FLOOR_Y, ROOM_SPAN, ROOM_VIEW_HEADING, isFree, nearestFree, findCatRoomRoute, pathLength, movingCatRoute, catScreenPoint, projectWorld, hasNativeArrived, type NativeRoomWorld, type NativeTravel, type Vec3 } from '@/utils/native-room-world';
import type { PetPlaybackState } from '@/pet-display/types';
import { CAT_ANIMATION_CLIPS } from '@/constants/cat-animation-clips';
import { resolveTailContact, tailJointAngle, tailParentAxis, type TailContact } from '@/utils/native-cat-contact';
import { isCatFeederDecorationId } from '@/constants/cat-supplies-decorations';
import { pawReachWeight, pawSurfaceTarget, type PawObjectTarget } from '@/utils/native-paw-contact';
import { limbAim, reachingElbow } from '@/utils/native-hanging-toy';
import { buildRugSurfaces, rugPawLift } from '@/utils/native-ground-support';
import { catTurnDuration, catTurnPaw, catTurnPawOrientation, catTurnPose } from '@/utils/native-cat-turn';
import { CAT_GAITS, catSpeedGait, matchCatGaitPhase, catGaitContact, catGaitSwing, catWalkSwingOffset, type CatGait } from '@/utils/native-cat-gaits';
import { catLaunchPaw, catLaunchSpine, catLaunchStep, catRepositionPaw } from '@/utils/native-cat-walk-launch';
import { catCommandResponse, type CatCommandAttention, catEarReaction, catJumpExpression, catRestExpression, catTravelTail, catTravelGaze } from '@/utils/native-cat-expression';
import { holdPawSize, localPawPoint, localSoleAxes, placeCatPaw, turnCatPaw, worldPawPoint, worldPawVector, yawPawVector } from '@/utils/native-cat-paw-placement';
import { seatNapPose, seatNapPaw, type NapFoot } from '@/utils/native-cat-seat-nap';
import { catPoseCorrection } from '@/utils/native-cat-pose-recovery';
import { CAT_JUMP_FORE_LIFT, catJumpBody, catJumpPaw } from '@/utils/native-cat-jump';
import { catSpinePose } from '@/utils/native-cat-spine';
import { useModelShadows } from './use-model-shadows';
const WALK_STRIDE = CAT_GAITS.walk.stride;
/** Ear tips above the head joint in the standing pose, in cat-model units. */
const CAT_CROWN_HEIGHT = .85;
const SOURCES = {
  orange: require('@/assets/3d/native/cat-orange.glb'),
  grey: require('@/assets/3d/native/cat-grey.glb'),
  white: require('@/assets/3d/native/cat-white.glb'),
};
const CLIPS: Record<string, number[]> = CAT_ANIMATION_CLIPS;
// Fast Refresh can retain drawing-thread state while recreating React refs.
// Wall-clock initialization keeps new revisions above those retained commands.
let nextCommandRevision = Date.now();
type Props = {
  model: FilamentModel;
  registerPickEntities?: (id: string, entities: { id: number }[]) => () => void;
  skinId?: string;
  playback: PetPlaybackState;
  world?: NativeRoomWorld;
  apartmentOffset?: Vec3;
  viewport?: ISharedValue<RoomViewport>;
  household?: Floor;
  trafficLanes?: ISharedValue<Vec3[]>;
  travel?: NativeTravel;
  activityKey?: string;
  commandAttention?: CatCommandAttention;
  hungry?: boolean;
  loop?: boolean;
  active: boolean;
  reduceMotion?: boolean;
  onReady?: () => void;
  onPosition?: (position: {
    x: number;
    y: number;
    /** Screen point just above the ears, following the rendered head. */
    headX?: number;
    headY?: number;
  }) => void;
  onAnimationComplete?: () => void;
  onStepComplete?: (index: number) => void;
  positionValue?: ISharedValue<Vec3>;
  pressure?: ISharedValue<SeatPressure | undefined>;
  rockingMotion?: ISharedValue<RockingMotion>;
  petting?: CatPetting;
  featherTouch?: ISharedValue<FeatherTouch | undefined>;
  featherPosition?: ISharedValue<Vec3 | undefined>;
  windowLeaf?: ISharedValue<Vec3 | undefined>;
  animationTimeValue?: ISharedValue<{ name: string; time: number }>;
  hangingBall?: ISharedValue<Vec3>;
  floorToy?: ISharedValue<PawObjectTarget | undefined>;
  plantLeaf?: ISharedValue<Vec3 | undefined>;
  pawPositions?: ISharedValue<Vec3[]>;
  onContactPosition?: (position: Vec3, elapsed?: number, activityKey?: string, catchPhase?: number) => void;
  onRoomStepComplete?: (key: string, position: Vec3, motion?: CatTravelMotion, toy?: PawObjectTarget) => void;
  initialPosition?: Vec3;
};
/** Keep a room's asset prepared while its cat is elsewhere, outside the scene. */
export function useCatModel(skinId?: string, present = true) {
  return useModel(SOURCES[resolveCatSkinId(skinId)], { shouldReleaseSourceData: false, addToScene: present });
}
export function NativeCatActor({ viewport, household, trafficLanes, apartmentOffset, model, playback, windowLeaf, petting, featherTouch, featherPosition, world, travel, activityKey, commandAttention, hungry = false, loop, active, onPosition, onAnimationComplete, onStepComplete, onContactPosition, onRoomStepComplete, onReady, positionValue, pressure, rockingMotion, animationTimeValue, hangingBall, floorToy, plantLeaf, pawPositions, initialPosition, registerPickEntities, reduceMotion = false }: Props) {
  'use no memo';
  const { transformManager, scene, nameComponentManager } = useFilamentContext();
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset, apartmentOffset ? 'cat' : 'full');
  useEffect(() => asset ? registerPickEntities?.('cat', asset.getRenderableEntities()) : undefined, [asset, registerPickEntities]);
  const entity = model.state === 'loaded' ? model.rootEntity : undefined;
  const animator = useAnimator(asset);
  const supportingPaws = useMemo(() => asset ? ['L.front.paw', 'R.front.paw', 'L.rear.paw', 'R.rear.paw']
    .flatMap(name => { const paw = asset.getFirstEntityByName(name); return paw ? [paw] : []; }) : [], [asset]);
  const rugSurfaces = useMemo(() => buildRugSurfaces(world), [world]);
  const frontLegs = useMemo(() => {
    if (!asset) return [];
    const parent = asset.getFirstEntityByName('chest');
    return ['L', 'R'].flatMap(side => {
      const upper = asset.getFirstEntityByName(`${side}.forelegjoint0`);
      const lower = asset.getFirstEntityByName(`${side}.forelegjoint1`);
      const paw = asset.getFirstEntityByName(`${side}.front.paw`);
      return parent && upper && lower && paw ? [{ parent, upper, lower, paw }] : [];
    });
  }, [asset]);
  const tail = useMemo(() => {
    if (!asset) return undefined;
    const joints = ['tailjoint0', 'tailjoint1', 'tailjoint2', 'tailjoint3', 'tailTip'].map(name => asset.getFirstEntityByName(name));
    const parent = asset.getFirstEntityByName('spine');
    return joints.every(joint => joint !== undefined) && parent ? { joints: joints.map(joint => joint!), parent } : undefined;
  }, [asset]);
  const turningRig = useMemo(() => {
    if (!asset) return undefined;
    const head = asset.getFirstEntityByName('head');
    const neck = asset.getFirstEntityByName('neck');
    const spine = asset.getFirstEntityByName('spine');
    const legs = ['L', 'R', 'L', 'R'].flatMap((side, i) => {
      const rear = i >= 2;
      const parent = asset.getFirstEntityByName(rear ? 'pelvis' : 'chest');
      const upper = asset.getFirstEntityByName(`${side}.${rear ? 'hindleg' : 'foreleg'}joint0`);
      const lower = asset.getFirstEntityByName(`${side}.${rear ? 'hindleg' : 'foreleg'}joint1`);
      const paw = asset.getFirstEntityByName(`${side}.${rear ? 'rear' : 'front'}.paw`);
      return parent && upper && lower && paw ? [{ parent, upper, lower, paw, rear }] : [];
    });
    return head && neck && spine && legs.length === 4 ? { head, neck, spine, legs } : undefined;
  }, [asset]);
  const recoveryJoints=useMemo(() => turningRig ? [turningRig.spine,
    turningRig.legs[0].parent,turningRig.legs[2].parent,turningRig.neck,turningRig.head,
    ...turningRig.legs.flatMap(leg=>[leg.upper,leg.lower,leg.paw]),...(tail?.joints??[])] : [],[turningRig,tail]);
  const ears = useMemo(() => asset ? ['ear.L','ear.R'].flatMap(name => {
    const joint=asset.getFirstEntityByName(name);return joint?[joint]:[];
  }) : [], [asset]);
  const callbacks = useRef({ onPosition, onAnimationComplete, onStepComplete, onContactPosition, onRoomStepComplete, onReady, activityKey });
  useEffect(() => { callbacks.current = { onPosition, onAnimationComplete, onStepComplete, onContactPosition, onRoomStepComplete, onReady, activityKey }; }, [onPosition, onAnimationComplete, onStepComplete, onContactPosition, onRoomStepComplete, onReady, activityKey]);
  const receive = useCallback((kind: 'position' | 'complete' | 'step' | 'ready' | 'roomComplete', data: number[] | number | { key: string; position: Vec3; motion?: CatTravelMotion; toy?: PawObjectTarget }) => {
    if (kind === 'position' && Array.isArray(data)) {
      // RN may receive a sleeping report after the wake command has started.
      // Its old elapsed time must not fast-forward the new rise on refresh.
      if (data[6] !== commandRevision.current.id) return;
      callbacks.current.onPosition?.({ x: data[0], y: data[1], headX: data[7], headY: data[8] });
      callbacks.current.onContactPosition?.([data[2], data[3], data[4]], data[5], callbacks.current.activityKey, data[9]);
    }
    else if (kind === 'roomComplete' && typeof data === 'object' && 'key' in data) {
      callbacks.current.onRoomStepComplete?.(data.key, data.position, data.motion, data.toy);
    }
    else if (kind === 'step' && Array.isArray(data) && data[0] === commandRevision.current.id)
      callbacks.current.onStepComplete?.(data[1]);
    else if (kind === 'complete' && data === commandRevision.current.id)
      callbacks.current.onAnimationComplete?.();
    else if (kind === 'ready')
      callbacks.current.onReady?.();
  }, []);
  // This registers a deferred RN callback; createRunOnJS never executes it during render.
  // eslint-disable-next-line react-hooks/refs
  const notify = useMemo(() => Worklets.createRunOnJS(receive), [receive]);
  const bowlTarget = useMemo(() => {
    if (!hungry || !world) return undefined;
    const bowls = world.objects.filter(object => isCatFeederDecorationId(object.modelId));
    const distance = (p: Vec3) => Math.hypot(p[0] - world.home[0], p[2] - world.home[2]);
    const bowl = bowls.sort((a, b) => distance(a.position) - distance(b.position))[0];
    return bowl ? [bowl.position[0], bowl.max[1], bowl.position[2]] as Vec3 : undefined;
  }, [hungry, world]);
  const segments = useMemo(() => (playback.kind === 'scenario' ? playback.steps : [playback.segment]).map(segment => {
    const meta = CLIPS[segment.assetKey] ?? CLIPS.idle;
    return { name: segment.assetKey.startsWith('walk') ? 'walk' : segment.assetKey,
      duration: segment.model ? segment.model.duration / segment.model.rate : meta[0] / meta[1], reverse: segment.reverse ?? false,
      // Send the required pose with the clip. The drawing thread can receive
      // the command before its callback sees the newly mounted touch layer.
      interactivePet: !!petting && segment.assetKey === 'petLean',
      loop: segment.loop ?? loop ?? false };
  }), [loop, petting, playback]);
  const homeAnchor = world?.homeAnchor ?? world?.home;
  const command = useSharedValue({ id: 0, homeAnchor, activityKey, commandAttention, bowlTarget, segments, travel, world, active, reduceMotion, rugSurfaces,
    recoveryPosition: undefined as Vec3 | undefined, steering: undefined as ReturnType<typeof movingCatRoute> });
  const commandRevision = useRef<{ id: number; activityKey?: string; segments?: typeof segments; travel?: NativeTravel; homeAnchor?: Vec3 }>({ id: 0 });
  const state = useSharedValue({ id: -1, elapsed: 0, index: 0, complete: false, roomComplete: false, heading: world ? ROOM_VIEW_HEADING : 0, distance: 0,
    propMask: -1,
    position: (initialPosition ?? world?.home ?? [0, 0, 0]) as Vec3, homeAnchor, routeStart: (world?.home ?? [0, 0, 0]) as Vec3, report: 0, ready: false, clip: -1, clipTime: 0, previous: -1, previousTime: 0, blend: 1, blendSeconds: .12,
    recoveringAction: false, recoveryTime: 1, recoveryPose: [] as number[][], recoveryOffsets: [] as ReturnType<typeof catPoseCorrection>[],
    blendApplied: 1, blendEased: false, idleOffset: 0, napReverseEntry: false,
    interruptedFades: [] as { clip: number; time: number; progress: number; seconds: number; eased: boolean }[],
    clipReverse: false, clipLoop: false, previousLoop: false, clipDuration: 1, previousDuration: 1,
    passage: undefined as CatPassage | undefined, retryAt: 0,
    routePath: [] as Vec3[], routeCosts: [] as number[], routePaces: [] as number[], routeLegs: [] as CatMotionLeg[], routeDuration: 0, routeRamp: .18, routeStartRate: 0, routeEndRate: 0, routeCost: 0, entryMotionApplied: false,
    sourcePath: [] as Vec3[], sourceDuration: 0, sourceJump: false, jumpPhase: 0, jumpOffset: 0, jumpDuration: 0, jumpArcHeight: 0, jumpFrom: [0, 0, 0] as Vec3,
    preparation: 0, prepareTarget: undefined as Vec3 | undefined, preparedJump: false, gatherYaw: 0,
    noticeId: undefined as number | undefined, noticeTime: 2,
    stroke: undefined as ReturnType<typeof petReaction> | undefined,
    feather: undefined as FeatherResponse | undefined,
    playTargets: [null,null] as (Vec3 | null)[], playTime: 0, playId: -1,
    turnElapsed: 0, turnDuration: 0, turnFrom: 0, turnAngle: 0,
    bowlStepHeading: undefined as number | undefined,
    turnFeet: [] as Vec3[], turnNeutral: [] as Vec3[], turnLeg: -1,
    turnSoles: [] as number[][], turnHead: 0, turnSpineHeight: 0, turnCrouch: 0,
    turnInitialSoles: [] as number[][],
    napUpright: [] as NapFoot[], napTucked: [] as NapFoot[], napSeated: false, napSitTime: 0, napReadyToSit: false, napStretch: false,
    turnSpineYaw: [0,0], turnOverlap: 0, launchStarted: false, launchFeet: [] as Vec3[], launchSoles: [] as number[][],
    landingPending: false, launchFromLanding: false, standingPending: false, launchFromStanding: false, launchDistance: 0, launchStride: WALK_STRIDE, launchPhase: 0, launchHeight: 0, walkStride: WALK_STRIDE, walkOffset: 0,
    gait: 'walk' as CatGait, gaitSpeed: 0, gaitContacts: [] as (Vec3 | null)[], gaitPadHeadings: [] as number[],
    pushFeet: [] as Vec3[], pushHeading: 0, pushSoles: [] as number[][], landingFeet: [] as Vec3[],
    pawLifts: [] as number[],
    stopFeet: [] as { from: Vec3; to: Vec3; seatAnchor?: Vec3; seatTarget?: Vec3; yaw: number; turn: number; delay: number }[], stopTime: 0,
    gaitSwings: [] as ({ from: Vec3; elapsed: number; landing?: Vec3; earlyLift?: boolean; release?: { offset: Vec3; duration: number } } | null)[],
    spinePose: catSpinePose(0,0,0), restExpressionWeight: 0,
    tailYaw: [0,0,0,0], tailPitch: [0,0,0,0], travelHead: 0, tailTurnRate: 0, earYaw: 0, earPitch: [0,0], supportLift: 0, expressionTime: 0, lookCycle: -1, lookTarget: undefined as Vec3 | undefined, attentionYaw: 0, attentionPitch: 0,
    tailContact: { angle: 0, axis: [0, 1, 0], blocked: false } as TailContact });
  useEffect(() => {
    // A replaced model needs its pose applied even when playback is paused.
    state.value = { ...state.value, ready: false, clip: -1, previous: -1, interruptedFades: [], stopFeet: [], pushFeet: [], landingFeet: [], blend: 1, recoveryTime: 1, recoveryPose: [], recoveryOffsets: [] };
  }, [asset, state]);
  useEffect(() => {
    const previous = commandRevision.current;
    const frame=state.value;
    // Entry anchors and retained actor positions can predate a layout edit.
    // Repair floor overlap on JS before the worklet rebases the planned route.
    const navigationWorld = travel?.apartment ? undefined : world && travel?.navigation ? { ...world, ...travel.navigation } : world;
    const floorPosition = frame.ready ? frame.position : initialPosition ?? world?.home;
    const recoveryPosition = navigationWorld && floorPosition && Math.abs(floorPosition[1] - FLOOR_Y) < .04
      && !travel?.jump && !travel?.legs?.length && !travel?.bed && !travel?.bathroom && travel?.brushSide === undefined
      && !isFree(floorPosition, navigationWorld) ? nearestFree(floorPosition, navigationWorld) : undefined;
    let nextTravel = travel;
    if (recoveryPosition && navigationWorld && travel && travel.path.length > 1) {
      const route = findCatRoomRoute(recoveryPosition, travel.path[travel.path.length - 1], navigationWorld);
      const path = route.legs ? route.path : catPacedPath(route.path, navigationWorld.catScale);
      const timing = catWalkTiming(path, navigationWorld.catScale, travel.gait ?? 'walk', undefined, travel.through);
      nextTravel = { ...travel, ...timing, path, legs: route.legs, elapsed: 0,
        distance: pathLength(path),
        duration: route.legs ? route.legs.reduce((sum, leg) => sum + leg.duration, 0) : timing.duration };
    }
    const movedHome = !travel && previous.homeAnchor && homeAnchor && previous.homeAnchor.some((v, i) => v !== homeAnchor[i]);
    const sameSegments = previous.segments?.length === segments.length && segments.every((segment, i) => {
      const old = previous.segments![i];
      return old.name === segment.name && old.interactivePet === segment.interactivePet && old.duration === segment.duration && old.loop === segment.loop && old.reverse === segment.reverse;
    });
    const changed = previous.activityKey !== activityKey || !sameSegments || previous.travel !== travel || movedHome || !!recoveryPosition;
    const id = changed ? ++nextCommandRevision : previous.id;
    commandRevision.current = { id, activityKey, segments, travel, homeAnchor };
    // Publish one complete snapshot. Separate read/modify/write effects can
    // overwrite a new movement revision with an older drawing-thread snapshot.
    const moving=changed && frame.ready && !frame.sourceJump && !frame.routeLegs.length
      && frame.elapsed<frame.routeDuration && frame.turnElapsed>=frame.turnDuration;
    const previousClip=previous.segments?.[frame.index]?.name;
    const departing=changed && frame.ready && !frame.sourceJump && !frame.routeLegs.length
      && frame.turnElapsed>=frame.turnDuration && (previousClip==='idle' || previousClip==='walk'&&frame.elapsed>=frame.routeDuration);
    const landed=changed && frame.ready && frame.sourceJump && frame.landingPending && frame.jumpPhase>=CAT_LANDING_WALK_PHASE;
    const steering=(moving||departing||landed)&&!reduceMotion && !recoveryPosition ? movingCatRoute(travel,frame.position,frame.heading,(departing?0:frame.gaitSpeed)*(world?.catScale??1),navigationWorld,departing||landed,landed) : undefined;
    command.value = { id, homeAnchor, activityKey, commandAttention, bowlTarget, segments, travel: nextTravel, world, active, reduceMotion, rugSurfaces, recoveryPosition, steering };
  }, [activityKey, active, command, commandAttention, bowlTarget, homeAnchor, initialPosition, reduceMotion, rugSurfaces, segments, state, travel, world]);
  const clips = useMemo(() => {
    if (!animator)
      return {};
    const result: Record<string, {
      index: number;
      duration: number;
    }> = {};
    for (let i = 0; i < animator.getAnimationCount(); i++)
      result[animator.getAnimationName(i)] = { index: i, duration: animator.getAnimationDuration(i) };
    return result;
  }, [animator]);
  const propGroups = useMemo(() => asset && nameComponentManager && catPropGroups(asset, nameComponentManager, clips),
    [asset, nameComponentManager, clips]);
  const deferredIdle = useSharedValue(0);
  const passageMap = useMemo(() => household && catPassageMap(household), [household]);
  const alternate = useSharedValue<(ReturnType<typeof catWalkTiming> & { path: Vec3[]; id: number }) | undefined>(undefined);
  // A full grid search stays on JS. Discard its result if the cat has
  // moved or a new command has taken over before the next render.
  const planAround = useCallback((id: number, from: Vec3, goal: Vec3, others: Vec3[]) => {
    if (!household || !travel || !world || command.value.id !== id) return;
    const raw = catFloorRoute(household, from, goal, others);
    if (!raw) return;
    const path = catPacedPath(apartmentOffset ? raw.map(p => translated(p, apartmentOffset, -1)) : raw, world.catScale);
    alternate.value = { id, path, ...catWalkTiming(path, world.catScale, travel.gait, undefined, travel.through) };
  }, [alternate, apartmentOffset, command, household, travel, world]);
  const replan = useMemo(() => Worklets.createRunOnJS(planAround), [planAround]);
  const render = useCallback(({ timeSinceLastFrame }: {
    timeSinceLastFrame: number;
  }) => {
    'worklet';
    if (!entity || !animator)
      return;
    const request = command.value;
    if (!request.active && state.value.ready)
      return;
    // Re-solving contact IK without advancing time can change its bend plane.
    // A resumed, unchanged command should retain the exact displayed pose.
    if (state.value.ready && state.value.id === request.id && timeSinceLastFrame <= 0 && !request.reduceMotion)
      return;
    // Keep the loaded feet while the room scheduler dispatches the jump.
    if (state.value.id === request.id && state.value.roomComplete && request.travel?.prepareJump && !request.reduceMotion)
      return;
    // Only coalesce idle poses. Never defer contact, locomotion, command
    // handoff or the first visible frame. Carry fractional time across frames.
    const samePose = state.value.ready && state.value.id === request.id;
    let elapsed = timeSinceLastFrame;
    if (viewport && samePose && !request.travel && !request.activityKey && !request.reduceMotion
        && !petting && !featherTouch && request.segments.length === 1 && request.segments[0].name === 'idle') {
      elapsed += deferredIdle.value;
      if (elapsed < 1 / 30 - .00001 && !actorInView(positionValue?.value ?? state.value.position, 1, viewport.value)) {
        deferredIdle.value = elapsed;
        return;
      }
    }
    if (deferredIdle.value) deferredIdle.value = 0;
    const frameState = { ...state.value };
    // Undo the presentation transform before reading the previous planted
    // paws. IK, navigation and gesture callbacks all use the local room.
    const localPoint = (p: Vec3) => apartmentOffset ? translated(p, apartmentOffset, -1) : p;
    const scenePoint = (p: Vec3) => apartmentOffset ? translated(p, apartmentOffset) : p;
    const localTarget = (p?: Vec3) => p && localPoint(p);
    const restorePresentation = () => {
      if (apartmentOffset)
        transformManager.setTransform(entity, transformManager.getTransform(entity).translate(apartmentOffset));
    };
    if (apartmentOffset && frameState.ready)
      transformManager.setTransform(entity, transformManager.getTransform(entity).translate([-apartmentOffset[0], 0, -apartmentOffset[2]]));
    // Fast Refresh may retain drawing-thread state from before these fields
    // existed. Initialize it before any expression reaches a native matrix.
    if(!Number.isFinite(frameState.expressionTime)) {
      frameState.expressionTime=0;frameState.lookCycle=-1;frameState.lookTarget=undefined;
      frameState.attentionYaw=0;frameState.attentionPitch=0;
    }
    if(!Number.isFinite(frameState.travelHead)) {frameState.travelHead=0;frameState.tailTurnRate=0;frameState.tailYaw=[0,0,0,0];frameState.tailPitch=[0,0,0,0];}
    if(!Number.isFinite(frameState.earYaw)) {frameState.earYaw=0;frameState.earPitch=[0,0];frameState.travelHead=0;frameState.tailTurnRate=0;frameState.tailYaw=[0,0,0,0];frameState.tailPitch=[0,0,0,0];}
    if(!frameState.spinePose)frameState.spinePose=catSpinePose(0,0,0);
    frameState.restExpressionWeight ??= 0;
    frameState.recoveryTime ??= 1;frameState.recoveryPose ??= [];frameState.recoveryOffsets ??= [];
    frameState.blendApplied ??= 1;frameState.blendEased ??= false;frameState.idleOffset ??= 0;
    frameState.standingPending ??= false;frameState.launchFromStanding ??= false;
    frameState.spinePose.chestLift ??= 0;frameState.spinePose.hipLift ??= 0;
    frameState.spinePose.chestRoll ??= 0;frameState.spinePose.hipRoll ??= 0;frameState.spinePose.scapula ??= 0;
    for(const key of ['headPitch','headYaw','headRoll','tailFollowYaw','tailFollowPitch','tailTipYaw','tailTipPitch'] as const)frameState.spinePose[key] ??= 0;
    frameState.interruptedFades ??= [];
    const newCommand = frameState.id !== request.id;
    const oldSegmentIndex = frameState.index;
    if (newCommand) {
      frameState.passage = undefined;
      frameState.retryAt = 0;
      alternate.value = undefined;
      if (request.recoveryPosition) frameState.position = request.recoveryPosition;
      const floorCommand=!request.travel?.jump && !request.travel?.legs?.length
        && !request.travel?.bed && !request.travel?.bathroom
        && ['walk','idle'].includes(request.segments[0]?.name);
      const stopping=request.segments[0]?.name==='idle'
        && [clips.walk?.index,clips.trot?.index,clips.run?.index].includes(frameState.clip);
      const starting=request.segments[0]?.name==='walk'
        && ![clips.walk?.index,clips.trot?.index,clips.run?.index].includes(frameState.clip);
      const recovering=frameState.ready && !request.reduceMotion && floorCommand
        && !frameState.sourceJump && !frameState.routeLegs.length && (stopping || starting || frameState.recoveryTime<.18);
      frameState.recoveringAction = recovering && starting && frameState.clip !== clips.idle?.index;
      frameState.recoveryPose=recovering?recoveryJoints.map(joint=>transformManager.getTransform(joint).data):[];
      frameState.recoveryOffsets=[];frameState.recoveryTime=recovering?0:1;
      // Reverse a nap from the pose actually reached, including a command
      // during settling. Starting at the fully curled endpoint would pop.
      const napSegment = request.segments[0];
      const napEntry = request.travel?.sleepPose && napSegment?.name === 'curlUp'
        ? clips[`rest${request.travel.sleepPose}Enter`] : undefined;
      const napWake = request.travel?.sleepPose && napSegment?.name === 'curlUp' && napSegment.reverse
        ? clips[`rest${request.travel.sleepPose}Wake`] : undefined;
      const napElapsed = frameState.ready && napEntry && frameState.clip === napEntry.index
        ? napSegment.duration * (napSegment.reverse ? 1 - frameState.clipTime / napEntry.duration : frameState.clipTime / napEntry.duration)
        : frameState.ready && napWake && frameState.clip === napWake.index
          ? napSegment.duration * frameState.clipTime / napWake.duration : undefined;
      // An interrupted tuck reverses from its current pose. A completed nap
      // uses the authored head lift and rise instead of reversing the tuck.
      frameState.napReverseEntry = !!napSegment?.reverse && napElapsed !== undefined
        && frameState.clip === napEntry?.index && frameState.clipTime < napEntry.duration - .001;
      const reversingAction = frameState.ready && !request.travel?.path.length && napSegment && !napSegment.loop
        && frameState.clip === clips[napSegment.name]?.index && frameState.clipReverse !== napSegment.reverse;
      const reversedElapsed = reversingAction
        ? napSegment.duration * (napSegment.reverse ? 1 - frameState.clipTime / frameState.clipDuration : frameState.clipTime / frameState.clipDuration)
        : undefined;
      const renderedElapsed = frameState.elapsed;
      frameState.id = request.id;
      frameState.lookCycle=-1;
      frameState.elapsed = napElapsed ?? reversedElapsed ?? request.travel?.elapsed ?? 0;
      frameState.idleOffset = 0;
      frameState.index = 0;
      frameState.complete = false;
      frameState.roomComplete = false;
      if (!request.travel?.path.length) {
        frameState.bowlStepHeading = undefined;
        frameState.landingPending = false;
        frameState.standingPending = false;frameState.launchFromStanding = false;
        frameState.launchFromLanding = false;
        frameState.turnElapsed = 0;
        frameState.turnDuration = 0;
        frameState.turnFeet = [];
        frameState.turnNeutral = [];
        frameState.turnLeg = -1;
        frameState.turnOverlap = 0;
        frameState.launchStarted = false;
      }
      if (request.travel?.path.length) {
        const journey = request.travel;
        let resume = !request.recoveryPosition && frameState.ready && !!journey.elapsed && frameState.sourceDuration === journey.duration
          && frameState.sourceJump === journey.jump && frameState.sourcePath?.length === journey.path.length;
        if (resume) for (let i = 0; i < journey.path.length; i++) {
          const before = frameState.sourcePath[i], after = journey.path[i];
          if (before[0] !== after[0] || before[1] !== after[1] || before[2] !== after[2]) { resume = false; break; }
        }
        if (resume) {
          // RN's throttled pose/clock can trail the drawing thread on resume.
          frameState.elapsed = Math.max(renderedElapsed, journey.elapsed!);
          // A stale RN resume snapshot with no drawing time must retain the
          // exact displayed pose. Re-solving bent contact legs at dt=0 can
          // otherwise accumulate tiny rotations without any actual movement.
          if(!request.reduceMotion && timeSinceLastFrame<=0 && frameState.elapsed===renderedElapsed) {
            state.value=frameState;
            restorePresentation();
            return;
          }
        } else {
          frameState.turnElapsed = 0;
          frameState.turnDuration = 0;
          frameState.turnFeet = [];
          frameState.turnNeutral = [];
          frameState.turnLeg = -1;
          frameState.turnOverlap = 0;
          frameState.launchStarted = false;
          frameState.launchFromLanding = false;
          frameState.standingPending = false;frameState.launchFromStanding = false;
          if (journey.jump || !request.segments[0]?.name.startsWith('walk')) frameState.landingPending = false;
          const phase = frameState.distance / (frameState.walkStride * (request.world?.catScale ?? 1)) + frameState.walkOffset;
          // A moving redirect can keep the same clip and never enter the
          // gait-change branch below. Preserve its distance clock as well.
          frameState.walkStride = request.steering ? CAT_GAITS[frameState.gait].stride : WALK_STRIDE;
          frameState.walkOffset = phase - frameState.distance / (frameState.walkStride * (request.world?.catScale ?? 1));
          const continuingJump = journey.jump && frameState.sourceJump && frameState.jumpPhase > CAT_JUMP_TAKEOFF && frameState.jumpPhase < 1
            && frameState.sourcePath.length > 1 && journey.path.length > 1
            && Math.hypot(...journey.path[journey.path.length-1].map((v,k)=>v-frameState.sourcePath[frameState.sourcePath.length-1][k])) < .001;
          const jumpEnd=journey.path[journey.path.length-1];
          const launchHeading=Math.atan2(jumpEnd[0]-frameState.position[0],jumpEnd[2]-frameState.position[2]);
          const prepared=journey.jump && !journey.elapsed && !request.reduceMotion && frameState.preparation>.999
            && frameState.prepareTarget && Math.hypot(...jumpEnd.map((v,k)=>v-frameState.prepareTarget![k]))<.001
            && Math.abs(Math.atan2(Math.sin(launchHeading-frameState.heading),Math.cos(launchHeading-frameState.heading)))<.25;
          frameState.preparedJump=continuingJump ? frameState.preparedJump : !!prepared;
          frameState.jumpOffset = continuingJump ? frameState.jumpPhase : prepared ? CAT_JUMP_PREPARE : 0;
          frameState.preparation=0;frameState.prepareTarget=undefined;
          if (journey.jump && !continuingJump) {
            const offset = frameState.heading - launchHeading;
            const yaw = Math.atan2(Math.sin(offset),Math.cos(offset));
            frameState.gatherYaw = frameState.ready && !request.reduceMotion && !journey.elapsed &&
              frameState.position[1] > FLOOR_Y+.05*(request.world?.catScale ?? 1) && Math.abs(yaw)<=.35 ? yaw : 0;
            frameState.landingFeet = [];
            frameState.jumpFrom = frameState.ready && !journey.elapsed ? frameState.position : journey.path[0];
            frameState.jumpDuration = journey.duration;
            frameState.jumpArcHeight = journey.arcHeight ?? .35*(request.world?.catScale ?? 1);
          }
          frameState.jumpPhase = frameState.jumpOffset;
          frameState.sourcePath = journey.path;
          frameState.sourceDuration = journey.duration;
          frameState.sourceJump = journey.jump;
          const firstLeg = journey.legs?.[0];
          const floorLeg = firstLeg?.kind === 'walk' && !firstLeg.animation && !firstLeg.turnDuration ? firstLeg : undefined;
          const floorStart = !journey.legs?.length || !!floorLeg;
          const rebase = (frameState.ready || !!request.recoveryPosition) && !request.reduceMotion && !journey.jump && floorStart && !journey.elapsed;
          const sourcePath = request.recoveryPosition && journey.path.length === 1 ? [request.recoveryPosition] : floorLeg?.path ?? journey.path;
          const sourcePaces = floorLeg?.paces ?? journey.paces;
          const route = request.steering ? catPathFromPosition(request.steering.path,frameState.position,request.steering.paces) : rebase ? catPathFromPosition(sourcePath, frameState.position, sourcePaces) : { path: sourcePath, paces: sourcePaces ?? [], fraction: 1 };
          frameState.routePath = journey.legs?.length ? journey.path : route.path;
          frameState.routePaces = route.paces;
          frameState.routeLegs = journey.legs ?? [];
          frameState.routeDuration = continuingJump || frameState.preparedJump ? Math.max(.08,(1-frameState.jumpOffset)*frameState.jumpDuration) : request.steering?.duration ?? journey.duration;
          frameState.routeRamp = request.steering?.ramp ?? journey.ramp ?? .18;
          // Curve planning ran on JS. Trim any samples passed by the drawing
          // thread before publication, retaining the actual rendered position.
          if(request.steering)frameState.routeDuration=Math.max(.18,(request.steering.duration-frameState.routeRamp)*route.fraction+frameState.routeRamp);
          const costs = catPathCosts(route.path, route.paces);
          const cost = costs[costs.length - 1];
          frameState.routeCosts = costs;
          frameState.routeStartRate=request.steering&&cost>1e-5?request.steering.startSpeed*(route.paces[0]??1)/cost:0;
          if(!request.steering){frameState.gaitContacts = [];frameState.gaitSwings = [];frameState.gaitPadHeadings = [];}
          if (rebase && !request.steering && route.path.length > 1) {
            const ramp = floorLeg?.ramp ?? journey.ramp ?? .18;
            const duration = Math.max(.18, ((floorLeg?.duration ?? journey.duration) - ramp) * route.fraction + ramp);
            if (floorLeg) {
              const legs: CatMotionLeg[] = [{ ...floorLeg, path: route.path, paces: route.paces, duration }];
              for (let i = 1; i < journey.legs!.length; i++) legs.push(journey.legs![i]);
              frameState.routeLegs = legs;
              frameState.routeDuration += duration - floorLeg.duration;
            } else frameState.routeDuration = duration;
          }
          const incoming=journey.entryMotion && !frameState.entryMotionApplied && !request.reduceMotion ? journey.entryMotion : undefined;
          if(incoming) {
            frameState.entryMotionApplied=true;
            frameState.gait=incoming.gait;frameState.gaitSpeed=incoming.speed;
            frameState.walkStride=CAT_GAITS[incoming.gait].stride;
            frameState.walkOffset=incoming.phase-frameState.distance/(frameState.walkStride*(request.world?.catScale??1));
            frameState.tailYaw=incoming.tailYaw.map(v=>v);frameState.tailPitch=incoming.tailPitch.map(v=>v);
            if(incoming.spinePose)frameState.spinePose={...catSpinePose(0,0,0),...incoming.spinePose};
            frameState.routeStartRate=cost>1e-5?incoming.speed*(request.world?.catScale??1)*(route.paces[0]??1)/cost:0;
            if(floorLeg)frameState.routeLegs=frameState.routeLegs.map((leg,index)=>index?leg:{...leg,initialRate:frameState.routeStartRate});
          }
          frameState.standingPending=rebase && !journey.legs?.length && !incoming && !frameState.landingPending
            && !journey.bed && !journey.bathroom && (frameState.gaitSpeed<.15 || frameState.clip===clips.idle?.index)
            && request.segments[0]?.name==='walk';
          // A half-step can be sideways or backwards. Turn to the food once,
          // then place each paw in the eating stance without turning away.
          const bowl = journey.bowlApproach && journey.targetPosition;
          const goal = route.path[1];
          frameState.bowlStepHeading = bowl && frameState.standingPending && route.path.length === 2
            && cost <= WALK_STRIDE * .5 * (request.world?.catScale ?? 1)
            ? Math.atan2(bowl[0] - goal[0], bowl[2] - goal[2]) : undefined;
          frameState.routeCost=cost;
          frameState.routeEndRate=journey.through?catWalkExitRate(frameState.routeDuration,frameState.routeRamp,frameState.routeStartRate):0;
          if(journey.through && frameState.routeLegs.length) {
            const last=frameState.routeLegs.length-1;
            frameState.routeLegs=frameState.routeLegs.map((leg,index)=>index===last&&leg.kind==='walk'?{...leg,through:true}:leg);
          }
          if (!frameState.ready || request.reduceMotion) frameState.position = request.recoveryPosition ?? [journey.path[0][0], journey.path[0][1], journey.path[0][2]];
          frameState.routeStart = frameState.position;
          if (request.reduceMotion && journey.heading !== undefined && journey.path.length === 1) frameState.heading = journey.heading;
          if (floorStart && !journey.elapsed && !request.reduceMotion) {
            let next: Vec3 | undefined = journey.jump ? route.path[route.path.length-1] : undefined;
            for (let i = 0; !journey.jump && i < route.path.length; i++) {
              const point = route.path[i];
              if (Math.hypot(point[0] - frameState.position[0], point[2] - frameState.position[2]) > .01) { next = point; break; }
            }
            const facing = frameState.bowlStepHeading ?? (next ? Math.atan2(next[0] - frameState.position[0], next[2] - frameState.position[2])
              : napSegment?.name === 'wakeStretch' && !journey.bed && frameState.position[1] > FLOOR_Y+.05*(request.world?.catScale ?? 1)
                ? frameState.heading : journey.heading);
            if (facing !== undefined) {
              const angle = Math.atan2(Math.sin(facing - frameState.heading), Math.cos(facing - frameState.heading));
              if (!frameState.ready || incoming) frameState.heading = facing;
              else if (Math.abs(angle) > (frameState.landingPending && frameState.position[1] <= FLOOR_Y+.001 && frameState.landingFeet?.length ? Math.PI/4 : .35) && !request.steering) {
                frameState.landingPending = false;
                frameState.standingPending = frameState.bowlStepHeading !== undefined;
                frameState.turnFrom = frameState.heading;
                frameState.turnAngle = angle;
                frameState.turnDuration = catTurnDuration(angle);
                const turningAfterStretch = napSegment?.name === 'jumpOff' && frameState.clip === clips.wakeStretch?.index;
                if (journey.jump && !continuingJump && (turningAfterStretch || napSegment?.name === 'jumpOn' && frameState.position[1] <= FLOOR_Y+.001)) {
                  frameState.preparedJump = true;
                  frameState.jumpOffset = CAT_JUMP_PREPARE;
                  frameState.routeDuration = (1-CAT_JUMP_PREPARE)*frameState.jumpDuration;
                }
                if (next && !journey.bed && !journey.jump && !frameState.standingPending) {
                  frameState.turnOverlap = Math.min(.20, frameState.turnDuration * .14, (floorLeg?.duration ?? journey.duration) * .4);
                  let distance = 0;
                  for (let i = 1; i < route.path.length; i++) distance += Math.hypot(...route.path[i].map((v, k) => v - route.path[i - 1][k]));
                  // Small journeys use smaller first steps, rather than a
                  // full stride that would overshoot their destination.
                  frameState.walkStride = Math.min(WALK_STRIDE, distance / ((request.world?.catScale ?? 1) * 1.1));
                }
              }
            }
          }
        }
      }
      else if (request.world && (!frameState.ready || request.homeAnchor?.some((v, i) => v !== frameState.homeAnchor?.[i]))) {
        frameState.position = request.recoveryPosition ?? (!frameState.ready && initialPosition ? initialPosition : request.world.home);
      }
      if (!request.travel && request.world && Math.abs(frameState.position[1] - FLOOR_Y) < .04
        && ['ballToss', 'yarnRoll', 'featherChase', 'box1', 'box2', 'dance', 'excited', 'petLean', 'eating'].includes(request.segments[0]?.name)) {
        // Present the flank to the camera so the large head doesn't hide
        // the back and belly. The petting loops turn the face back to us.
        const sideView = request.segments[0].interactivePet;
        const yaw = ROOM_VIEW_HEADING - (sideView ? 1.20 : 0) - frameState.heading;
        const delta = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        if (Math.abs(delta) > (sideView ? .08 : Math.PI / 3)) {
          // Keep the nearer cheek visible and use the normal paw-stepping turn.
          const turn = sideView ? delta : delta - Math.sign(delta) * Math.PI / 6;
          if (request.reduceMotion) frameState.heading += turn;
          else {
            frameState.turnFrom = frameState.heading;
            frameState.turnAngle = turn;
            frameState.turnDuration = catTurnDuration(turn);
          }
        }
      }
      frameState.homeAnchor = request.homeAnchor;
    }
    const deltaSeconds = request.active ? Math.min(1 / 15, Math.max(0, elapsed)) : 0;
    frameState.expressionTime+=deltaSeconds;
    if(!Number.isFinite(frameState.noticeTime))frameState.noticeTime=2;
    if(frameState.noticeId!==request.commandAttention?.id) {
      frameState.noticeId=request.commandAttention?.id;
      frameState.noticeTime=request.commandAttention?Math.max(0,(Date.now()-request.commandAttention.issuedAt)/1000):2;
    }
    frameState.noticeTime=Math.min(2,frameState.noticeTime+deltaSeconds);
    const alternative = alternate.value;
    if (alternative) {
      alternate.value = undefined;
      const start = alternative.path[0];
      if (request.id === alternative.id && frameState.passage?.speed === 0 &&
          Math.hypot(start[0]-frameState.position[0], start[2]-frameState.position[2]) < .001) {
        frameState.routePath = alternative.path;
        frameState.bowlStepHeading = undefined;
        frameState.routePaces = alternative.paces;
        const costs = catPathCosts(alternative.path, alternative.paces);
        frameState.routeCosts = costs;
        frameState.routeCost = costs[costs.length-1];
        frameState.routeStart = frameState.position;
        frameState.routeDuration = alternative.duration;
        frameState.routeRamp = alternative.ramp;
        frameState.routeStartRate = 0;
        frameState.routeEndRate = request.travel?.through ? catWalkExitRate(alternative.duration, alternative.ramp, 0) : 0;
        frameState.elapsed = 0;
        frameState.passage = undefined;
        const next = alternative.path[1];
        const diff = Math.atan2(next[0]-start[0], next[2]-start[2]) - frameState.heading;
        frameState.turnFrom = frameState.heading;
        frameState.turnAngle = Math.atan2(Math.sin(diff), Math.cos(diff));
        // Rebase the next pivot on the paws that just stopped. A turn
        // earlier in the same trip may have started several metres away.
        frameState.turnFeet = [];
        frameState.turnNeutral = [];
        frameState.turnLeg = -1;
        frameState.launchStarted = false;
        frameState.turnElapsed = frameState.turnOverlap = 0;
        frameState.turnDuration = Math.abs(frameState.turnAngle) > .35 ? catTurnDuration(frameState.turnAngle) : 0;
      }
    }
    const turning = frameState.turnElapsed < frameState.turnDuration;
    const turnRemaining = frameState.turnDuration - frameState.turnOverlap - frameState.turnElapsed;
    if (turning) {
      frameState.turnElapsed = Math.min(frameState.turnDuration, frameState.turnElapsed + deltaSeconds);
      const t = frameState.turnElapsed / frameState.turnDuration;
      frameState.heading = frameState.turnFrom + catTurnPose(frameState.turnAngle, t).heading;
    }
    let passage: ReturnType<typeof catPassage> | undefined;
    const travelStep = request.travel;
    if (passageMap && trafficLanes && !turning && !request.reduceMotion && deltaSeconds > 0 &&
        travelStep?.awaitCompletion && !travelStep.jump && !travelStep.bed && !travelStep.bathroom &&
        travelStep.brushSide === undefined && !frameState.routeLegs.length && frameState.routePath.length > 1 &&
        frameState.elapsed < frameState.routeDuration && Math.abs(frameState.position[1] - FLOOR_Y) < .04) {
      const sample = (t: number) => scenePoint(catPathPoint(frameState.routePath,
        catTravelProgress(t, frameState.routeDuration, frameState.routeRamp, frameState.routeStartRate, frameState.routeEndRate),
        frameState.routePaces, frameState.routeCosts));
      const shared = trafficLanes.value;
      const lanes: Vec3[] = [];
      for (let i=0; i<shared.length; i++) lanes.push(shared[i]);
      passage = catPassage(frameState.passage, sample, frameState.elapsed, frameState.routeDuration, deltaSeconds, lanes, passageMap);
      frameState.passage = passage.state;
      frameState.elapsed = passage.elapsed;
      if (passage.state.speed === 0 && passage.state.delay > .65 && frameState.expressionTime >= frameState.retryAt && lanes.length>=3) {
        frameState.retryAt = frameState.expressionTime + 1.2;
        replan(request.id, passage.position, sample(frameState.routeDuration), [lanes[0], lanes[1], lanes[2]]);
      }
    } else frameState.elapsed += turning ? Math.min(deltaSeconds, Math.max(0, deltaSeconds - turnRemaining)) : deltaSeconds;
    let segment = request.segments[frameState.index];
    if (!segment) { restorePresentation(); return; }
    const touch = segment.name === 'featherChase' && !turning && !request.reduceMotion && featherTouch?.value;
    const previousFeather = newCommand ? undefined : frameState.feather;
    const guided = touch && request.world ? followFeather(touch, frameState.position, frameState.heading,
      request.world.catScale, request.world.width, deltaSeconds, previousFeather) : undefined;
    if (guided) frameState.elapsed = Math.min(frameState.elapsed, segment.duration*.82);
    else if (previousFeather) frameState.elapsed = segment.duration*.87;
    if (featherPosition && (guided || previousFeather || newCommand)) featherPosition.value = guided?.target && scenePoint(guided.target);
    frameState.feather = guided;
    const stroking = petting && segment.name === 'petLean';
    const stroke = stroking ? petReaction(newCommand ? undefined : frameState.stroke, petting.touch.value, turning ? 0 : deltaSeconds) : undefined;
    frameState.stroke = stroke;
    const finished = stroke ? stroke.finished : frameState.elapsed >= (request.reduceMotion ? .6 : segment.duration);
    if (!segment.loop && !frameState.complete && finished) {
      notify('step', [request.id, frameState.index]);
      if (frameState.index < request.segments.length - 1) {
        frameState.elapsed -= request.reduceMotion ? .6 : segment.duration;
        frameState.index++;
        segment = request.segments[frameState.index];
      }
      else {
        frameState.complete = true;
        notify('complete', request.id);
      }
    }
    const scale = request.world?.catScale ?? 1;
    const previousPosition = frameState.position;
    const journey = request.travel;
    let walking = false;
    let maximumGait = journey?.gait ?? 'walk';
    let hopPhase: number | undefined;
    let expressionFrom=frameState.jumpFrom,expressionTo:Vec3|undefined;
    let jumpHeading: number | undefined;
    let jumpLook = 0;
    let turnPhase: number | undefined;
    let routeAnimation: string | undefined;
    let lookAhead: Vec3 | undefined;
    let gazeAhead: Vec3 | undefined;
    if (journey?.path.length) {
      // Shared arrays do not expose slice in Filament's Worklets Core runtime.
      const path = frameState.routePath;
      if (turning && frameState.elapsed <= 0) {
        frameState.position = frameState.routeStart;
        turnPhase = frameState.turnElapsed / frameState.turnDuration;
      }
      else if (frameState.routeLegs.length && !request.reduceMotion) {
        const sample = catMotionSample(frameState.routeLegs, frameState.elapsed);
        frameState.position = sample.position;
        walking = sample.kind === 'walk' && (!sample.animation || sample.animation === 'crawl') && frameState.elapsed < frameState.routeDuration;
        hopPhase = sample.kind === 'hop' ? sample.progress : undefined;
        turnPhase = sample.kind === 'turn' ? sample.progress : undefined;
        routeAnimation = sample.kind === 'turn' ? 'turn' : sample.animation;
        if (sample.kind === 'hop') {
          jumpHeading = sample.heading; frameState.jumpDuration = sample.actionDuration;
          const leg=frameState.routeLegs[sample.index];expressionFrom=leg.path[0];expressionTo=leg.path[leg.path.length-1];
        }
        lookAhead = sample.ahead;
        gazeAhead = sample.gaze;
        maximumGait = sample.gait ?? maximumGait;
        if (sample.kind === 'turn' && routeAnimation !== 'sit') {
          if (frameState.turnLeg !== sample.index) {
            frameState.turnLeg = sample.index;
            frameState.turnFrom = frameState.heading;
            const facing = Math.atan2(sample.ahead[0] - sample.position[0], sample.ahead[2] - sample.position[2]);
            frameState.turnAngle = Math.atan2(Math.sin(facing - frameState.heading), Math.cos(facing - frameState.heading));
            frameState.turnFeet = [];
            frameState.turnNeutral = [];
          }
          frameState.heading = frameState.turnFrom + catTurnPose(frameState.turnAngle, sample.progress).heading;
        }
      }
      else if (journey.jump) {
        hopPhase = frameState.jumpOffset+(1-frameState.jumpOffset)*Math.max(0,Math.min(1,frameState.elapsed / frameState.routeDuration));
        frameState.jumpPhase = hopPhase;
        routeAnimation = segment.name;
        const t = Math.max(0, Math.min(1, (hopPhase - CAT_JUMP_TAKEOFF) / (CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF)));
        const first = frameState.jumpFrom, last = path[path.length - 1];
        expressionTo=last;
        const aim=catJumpAim(first,last,t,journey.landingHeading);
        // A nearly aligned seat exit can finish turning over the planted hind paws.
        const gather = Math.min(1,hopPhase/CAT_JUMP_TAKEOFF);
        jumpHeading = aim.heading + frameState.gatherYaw*(1-gather*gather*(3-2*gather));
        jumpLook = aim.headTurn;
        frameState.position = catJumpPoint(first, last, t, frameState.jumpArcHeight, true);
      }
      else if (passage) {
        walking = frameState.elapsed < frameState.routeDuration || !!journey.prepareJump;
        frameState.position = localPoint(passage.position);
        lookAhead = localPoint(passage.ahead);
        gazeAhead = localPoint(passage.gaze);
      }
      else if (path.length > 1) {
        walking = frameState.elapsed < frameState.routeDuration || !!journey.prepareJump && !request.reduceMotion;
        const progress = catTravelProgress(frameState.elapsed, frameState.routeDuration, frameState.routeRamp, frameState.routeStartRate??0, frameState.routeEndRate??0);
        lookAhead = catPathPoint(path, catTravelProgress(frameState.elapsed + .10, frameState.routeDuration, frameState.routeRamp, frameState.routeStartRate??0, frameState.routeEndRate??0), frameState.routePaces, frameState.routeCosts);
        gazeAhead = catPathPoint(path, catTravelProgress(frameState.elapsed + .35, frameState.routeDuration, frameState.routeRamp, frameState.routeStartRate??0, frameState.routeEndRate??0), frameState.routePaces, frameState.routeCosts);
        frameState.position = catPathPoint(path, progress, frameState.routePaces, frameState.routeCosts);
      }
      else
        frameState.position = [path[0][0], path[0][1], path[0][2]];
      if (turning) turnPhase = frameState.turnElapsed / frameState.turnDuration;
    }
    else if (turning) turnPhase = frameState.turnElapsed / frameState.turnDuration;
    const moved = Math.hypot(frameState.position[0] - previousPosition[0], frameState.position[2] - previousPosition[2]);
    frameState.distance += moved;
    const aheadDistance = lookAhead ? Math.hypot(lookAhead[0] - frameState.position[0], lookAhead[2] - frameState.position[2]) : 0;
    // Flight and impact keep their launch heading. Resting orientation is a
    // separate, supported turn in the following activity step.
    let desiredHeading = jumpHeading ?? (lookAhead && aheadDistance > .015 * scale
      ? Math.atan2(lookAhead[0] - frameState.position[0], lookAhead[2] - frameState.position[2])
      : moved > .0001 ? Math.atan2(frameState.position[0] - previousPosition[0], frameState.position[2] - previousPosition[2]) : journey?.heading ?? frameState.heading);
    const arrivalAim = journey?.bowlApproach ? journey.targetPosition : journey?.prepareJump?.target;
    if (walking && frameState.bowlStepHeading !== undefined) {
      desiredHeading = frameState.bowlStepHeading;
      gazeAhead = arrivalAim;
    } else if (walking && journey && arrivalAim && !request.reduceMotion && frameState.elapsed > frameState.routeDuration - .55) {
      // In a tight approach the body can start facing the seat during the last
      // stride. Leave a larger remaining angle for a supported pivot.
      const path = frameState.routePath, end = path[path.length-1], before = path[path.length-2];
      const tangent = Math.atan2(end[0]-before[0], end[2]-before[2]);
      const turn = Math.atan2(arrivalAim[0]-end[0], arrivalAim[2]-end[2]) - tangent;
      const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
      const limit = journey.bowlApproach ? Math.PI/2 : Math.PI/3;
      const aim = tangent + Math.max(-limit, Math.min(limit, angle));
      const t = Math.min(1,(frameState.elapsed-frameState.routeDuration+.55)/.43);
      desiredHeading += Math.atan2(Math.sin(aim-desiredHeading),Math.cos(aim-desiredHeading))*t*t*(3-2*t);
    }
    let bowlPivot = 0;
    if (journey?.bowlApproach && arrivalAim && !walking && !turning && frameState.elapsed >= frameState.routeDuration) {
      const toward = Math.atan2(arrivalAim[0]-frameState.position[0], arrivalAim[2]-frameState.position[2]);
      const residual = toward - frameState.heading;
      const angle = Math.atan2(Math.sin(residual), Math.cos(residual));
      // Complete small corrections while planting. Save a larger turn until
      // all four feet have settled, before the meal camera moves in.
      if (Math.abs(angle) <= .35) desiredHeading = toward;
      else {
        desiredHeading = frameState.heading;
        bowlPivot = angle;
      }
    }
    const previousHeading=frameState.heading;
    const turn = Math.atan2(Math.sin(desiredHeading - frameState.heading), Math.cos(desiredHeading - frameState.heading));
    const steppingTurn = turnPhase !== undefined && routeAnimation !== 'sit';
    const cushionTurn = steppingTurn && frameState.position[1] > FLOOR_Y+.05*scale;
    if (!turning && jumpHeading !== undefined) frameState.heading = jumpHeading;
    else if (!turning && !steppingTurn && !((segment.name === 'sit' || journey?.sleepPose || segment.name === 'wakeStretch' && !journey?.bed) && journey?.path.length === 1 && frameState.position[1] > FLOOR_Y+.05*scale)) {
      // Finish a modest landing turn as the first stride travels. Rotating
      // immediately during the speed ramp would twist the loaded paws.
      const landingStride = walking && (frameState.landingPending || frameState.launchFromLanding &&
        frameState.distance - frameState.launchDistance < frameState.launchStride * scale);
      const maxTurn = landingStride ? Math.min(deltaSeconds*6, 2.5*moved/scale) : deltaSeconds*6;
      frameState.heading += Math.max(-maxTurn, Math.min(maxTurn, turn * (1 - Math.exp(-deltaSeconds * 14))));
    }
    const perched = journey?.treePlay && !journey.jump && frameState.position[1] > FLOOR_Y + .1;
    const crawling = routeAnimation === 'crawl' || !!journey?.bed && journey.bed.phase !== 'covered';
    const arrivedWalk = !!journey && !journey.jump && frameState.routePath.length > 1
      && !walking && frameState.elapsed >= frameState.routeDuration && segment.name === 'walk';
    if(!journey?.jump) {
      const end=frameState.routePath[frameState.routePath.length-1],target=journey?.prepareJump?.target;
      const aim=end&&target ? Math.atan2(target[0]-end[0],target[2]-end[2])-frameState.heading : Math.PI;
      const ready=target && !turning && !frameState.routeLegs.length && (walking||arrivedWalk) && !request.reduceMotion
        && Math.abs(Math.atan2(Math.sin(aim),Math.cos(aim)))<.25;
      const u=ready ? Math.max(0,Math.min(1,(frameState.elapsed-frameState.routeDuration+.18)/.18)) : 0;
      frameState.preparation=u*u*(3-2*u);frameState.prepareTarget=ready?target:undefined;
      // Finish the launch alignment during the supported final step. Otherwise
      // the jump's fixed heading would rotate the planted paws at the handoff.
      if(ready)frameState.heading+=Math.atan2(Math.sin(aim),Math.cos(aim))*frameState.preparation;
    }
    if(hopPhase!==undefined && journey?.landingLook && !request.reduceMotion) {
      const u=Math.max(0,Math.min(1,(hopPhase-.62)/.26));
      jumpLook+=catTravelGaze(frameState.position,frameState.heading,journey.landingLook,scale)*u*u*(3-2*u);
    }
    if (frameState.launchStarted && hopPhase !== undefined) {
      const phase = frameState.distance / (frameState.walkStride * scale) + frameState.walkOffset;
      frameState.walkStride = WALK_STRIDE;
      frameState.walkOffset = phase - frameState.distance / (WALK_STRIDE * scale);
      frameState.launchStarted = false;
      frameState.turnOverlap = 0;
    }
    if (hopPhase !== undefined) frameState.landingPending = hopPhase >= CAT_JUMP_TOUCHDOWN;
    // Last frame's pads may be on different surfaces. Capture the gait
    // in floor coordinates, without baking the rug into the next step.
    const previousLift = (i: number) => frameState.pawLifts[i] ?? frameState.supportLift;
    const landingCapture = walking && frameState.landingPending && !turning && !steppingTurn && !frameState.launchStarted && !request.reduceMotion;
    const standingCapture=walking && frameState.standingPending && !crawling && !turning && !steppingTurn && !frameState.launchStarted && !request.reduceMotion;
    const supportCapture=landingCapture || standingCapture;
    const curveStride=walking && !crawling && !request.reduceMotion
      ? catCurveStride(frameState.routePath,frameState.position,scale) : WALK_STRIDE;
    const onCurve = curveStride < WALK_STRIDE - .01;
    if (walking && (frameState.turnOverlap > 0 || supportCapture) && !frameState.launchStarted && turningRig) {
      if (supportCapture) {
        frameState.turnFrom = frameState.heading;
        frameState.turnAngle = 0;
        frameState.turnFeet = [];
        frameState.turnNeutral = [];
        const end = frameState.routePath[frameState.routePath.length-1];
        frameState.walkStride = Math.min(curveStride,Math.max(.05,Math.hypot(...end.map((v,k)=>v-frameState.position[k]))/(scale*1.1)));
      }
      frameState.launchFromLanding = landingCapture;
      frameState.launchFromStanding = standingCapture;frameState.standingPending = false;
      frameState.landingPending = false;
      frameState.launchStarted = true;
      frameState.launchFeet = turningRig.legs.map((leg, i) => {
        const p = transformManager.getWorldTransform(leg.paw).translation;
        return [p[0], p[1] - previousLift(i), p[2]] as Vec3;
      });
      frameState.launchSoles = turningRig.legs.map(leg => transformManager.getWorldTransform(leg.paw).data);
      frameState.launchHeight = (transformManager.getWorldTransform(turningRig.spine).translation[1] - frameState.supportLift - previousPosition[1]) / scale - frameState.spinePose.arch;
      frameState.launchDistance = frameState.distance - moved;
      frameState.launchStride = frameState.walkStride;
      // Continue the last turning hind-paw step into the first forward step.
      // On a curved departure, lift the inside forepaw first too. A fixed
      // left lead makes right turns sweep the shoulder across its planted paw.
      frameState.launchPhase = frameState.turnAngle > 0 || supportCapture && (onCurve || landingCapture) && turn>0 ? .60 : .10;
      frameState.walkOffset = frameState.launchPhase - frameState.launchDistance / (frameState.walkStride * scale);
    }
    const launchProgress = (frameState.distance - frameState.launchDistance) / (frameState.launchStride * scale);
    // A full cycle would pick up the leading pair twice on a tiny move.
    // Approach, handoff and pivot steps keep their own alignment rules.
    const shortMove = walking && frameState.launchStarted && frameState.launchFromStanding
      && (!arrivalAim || frameState.bowlStepHeading !== undefined) && !journey?.through
      && frameState.routePath.length === 2 && frameState.routeCost <= WALK_STRIDE * .5 * scale;
    // These placements already interpolate from the last displayed pose.
    // Applying the idle recovery a second time erases the first toe lift.
    if (shortMove && standingCapture) {
      frameState.recoveryTime = 1;
      frameState.recoveryPose = [];
    }
    const launching = frameState.launchStarted && walking && (shortMove || launchProgress < .90);
    if(walking && !crawling && !launching && frameState.gait==='walk' && frameState.launchStarted) {
      const phase=frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset;
      const end=frameState.routePath[frameState.routePath.length-1];
      const total=Math.hypot(...end.map((v,k)=>v-frameState.routeStart[k]))/scale;
      const target=Math.min(curveStride,Math.max(.05,total/1.1));
      frameState.walkStride+=Math.max(-deltaSeconds*1.1,Math.min(deltaSeconds*1.1,target-frameState.walkStride));
      frameState.walkOffset=phase-frameState.distance/(frameState.walkStride*scale);
    }
    const strideCorrection = frameState.bowlStepHeading === undefined && frameState.launchStarted && frameState.walkStride < WALK_STRIDE - .0001
      && (walking || arrivedWalk && frameState.elapsed - frameState.routeDuration < .12);
    const posingFeet = steppingTurn || launching || strideCorrection;
    const rawSpeed = (walking || arrivedWalk && journey.through) && deltaSeconds > 0 ? moved / (deltaSeconds * scale) : 0;
    frameState.gaitSpeed += (rawSpeed - frameState.gaitSpeed) * (1 - Math.exp(-deltaSeconds * 12));
    const nextGait = arrivedWalk && journey.through ? frameState.gait : walking && !crawling && !posingFeet && !request.reduceMotion
      ? catSpeedGait(frameState.gaitSpeed, frameState.gait, maximumGait) : 'walk';
    const gait = clips[nextGait] ? nextGait : 'walk';
    if (gait !== frameState.gait) {
      let phase = frameState.distance / (frameState.walkStride * scale) + frameState.walkOffset;
      if (walking && turningRig && !posingFeet && !request.reduceMotion) {
        const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
        const paws = turningRig.legs.map((leg, i) => {
          const paw = transformManager.getWorldTransform(leg.paw).translation;
          return { forward: ((paw[0]-frameState.position[0])*sin + (paw[2]-frameState.position[2])*cos)/scale - (leg.rear ? -.43 : .40),
            grounded: paw[1] - previousLift(i) < previousPosition[1] + .108*scale };
        });
        phase = matchCatGaitPhase(gait, phase, paws);
      }
      frameState.walkStride = CAT_GAITS[gait].stride;
      frameState.walkOffset = phase - frameState.distance / (frameState.walkStride * scale);
      frameState.gait = gait;
    }
    const brushStart=journey?.path[0],brushEnd=journey?.path[journey.path.length-1];
    const brushing=walking && !crawling && journey?.brushSide !== undefined && brushStart && brushEnd
      && Math.hypot(frameState.position[0]-brushStart[0],frameState.position[2]-brushStart[2])>scale
      && Math.hypot(frameState.position[0]-brushEnd[0],frameState.position[2]-brushEnd[2])>scale;
    const brushBlend=brushing ? Math.max(0,Math.min(1,
      (Math.hypot(frameState.position[0]-brushStart[0],frameState.position[2]-brushStart[2])/scale-1)/.35,
      (Math.hypot(frameState.position[0]-brushEnd[0],frameState.position[2]-brushEnd[2])/scale-1)/.35)) : 0;
    // Keep the standing torso through the placement. Compressing a full gait
    // into a few centimetres would bob the head and trigger a second stop.
    const placingAtBowl = shortMove && frameState.bowlStepHeading !== undefined;
    const walkClip = placingAtBowl ? 'idle' : crawling ? 'crawl' : brushing ? journey.brushSide! > 0 ? 'rubLeft' : 'rubRight' : frameState.gait;
    const clipName = arrivedWalk ? journey.through ? frameState.gait : journey.bed ? 'crawl' : 'idle' : walking && frameState.launchStarted ? walkClip : routeAnimation ?? (turnPhase !== undefined ? 'turn' : hopPhase !== undefined ? 'hop' : walking ? walkClip : perched && segment.name === 'batToy' ? 'sit' : segment.name);
    const lightJump=journey?.jump && (hopPhase!==undefined || frameState.preparedJump) && catJumpEffort(frameState.jumpFrom,journey.path[journey.path.length-1],scale,frameState.jumpArcHeight)<.8;
    const wakingNap = !!journey?.sleepPose && clipName === 'curlUp' && segment.reverse && !frameState.napReverseEntry;
    const sleepClip = journey?.sleepPose && (clipName === 'curlUp' || clipName === 'curlSleep')
      ? `rest${journey.sleepPose}${wakingNap ? 'Wake' : clipName === 'curlUp' ? 'Enter' : 'Sleep'}` : clipName;
    const petClip = stroke && !steppingTurn ? stroke.zone ?? (request.reduceMotion || frameState.elapsed < segment.duration ? 'petLean' : 'idle') : undefined;
    const selectedClip=petClip ?? (guided ? guided.pin || guided.swat ? 'batToy' : 'lookUp' : walking && frameState.launchStarted ? walkClip : steppingTurn ? 'idle' : sleepClip);
    const clip = clips[lightJump && (selectedClip==='jumpOn'||selectedClip==='jumpOff') ? selectedClip+'Light' : selectedClip] ?? clips[selectedClip] ?? clips.idle;
    if (!clip) { restorePresentation(); return; }
    // The low crawl retains its compact baked stride for under-furniture clearance.
    const clipStride = crawling ? .8 : frameState.walkStride;
    const jumpPose = journey?.jump && hopPhase !== undefined && expressionTo && !request.reduceMotion
      ? catJumpPosePhase(hopPhase, expressionTo[1] - expressionFrom[1], frameState.jumpArcHeight) : hopPhase;
    let time = walking ? ((frameState.distance / (clipStride * scale) + frameState.walkOffset) % 1 + 1) % 1 * clip.duration : turnPhase !== undefined ? turnPhase * clip.duration : jumpPose !== undefined ? jumpPose * clip.duration : routeAnimation === 'sit' ? frameState.elapsed % clip.duration
      : Math.min(segment.duration, segment.loop ? frameState.elapsed % segment.duration : frameState.elapsed) / segment.duration * clip.duration;
    // Retain the departure-ready contacts while JS dispatches the queued walk,
    // rather than standing up and stretching the planted hind legs first.
    if (journey?.jump && journey.walkAfterLanding && hopPhase !== undefined && hopPhase > CAT_LANDING_WALK_PHASE)
      time = CAT_LANDING_WALK_PHASE * clip.duration;
    if (arrivedWalk) time = journey.through ? ((frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset)%1+1)%1*clip.duration : journey.bed ? frameState.clipTime : (frameState.elapsed - frameState.routeDuration) % clip.duration;
    const resting=hopPhase===undefined && !walking && !posingFeet && !journey?.bed && !journey?.bathroom
      && !journey?.treePlay && ['idle','idle2','blinkIdle','blinkSit','sit','waiting'].includes(segment.name);
    const settling=resting || arrivedWalk && !journey.through && !journey.bed && !journey.bathroom;
    // Held commands retain their scheduler semantics while the awake cat
    // continues breathing, blinking and shifting its gaze after the clip ends.
    if(resting)time=(frameState.elapsed+frameState.idleOffset)%clip.duration;
    if (journey?.catchBall && selectedClip === 'batToy' && !request.reduceMotion) {
      // Meet the ball early, hold the near paw on it, then bat it back
      // with the other paw. Keep the original duration and final pose.
      const phase = time / clip.duration;
      time = clip.duration * (phase < .27 ? phase * .34 / .27 : phase < .42 ? .34
        : .34 + .66 * (phase - .42) / .58);
    }
    if (guided) time = clip.duration * (guided.pin ? .59 : guided.swat ? .37+.45*(1-guided.swat/.46) : .48);
    if (segment.reverse && !wakingNap)
      time = clip.duration - time;
    if (request.reduceMotion)
      time = hopPhase !== undefined ? hopPhase >= CAT_JUMP_TOUCHDOWN ? clip.duration : 0 : clip.duration * (clipName === 'petLean' ? .48 : .25);
    if (stroke && petClip && !request.reduceMotion) {
      if (stroke.zone) time = stroke.elapsed % clip.duration;
      else if (petClip === 'idle') time = frameState.elapsed % clip.duration;
    }
    if ((steppingTurn && !walking) || placingAtBowl) time = 0;
    // A tucked hind paw pushes off from its actual spot on the seat.
    if (hopPhase === undefined || hopPhase >= CAT_JUMP_TAKEOFF+.18) {
      if (frameState.pushFeet?.length) frameState.pushFeet = [];
    } else if (turningRig && !request.reduceMotion && frameState.ready && hopPhase <= CAT_JUMP_TAKEOFF
      && clip.index !== frameState.clip && (previousPosition[1] > FLOOR_Y+.05*scale || segment.name === 'jumpOn')) {
      const root = transformManager.getWorldTransform(entity).data;
      frameState.pushHeading = previousHeading;
      frameState.pushSoles = previousPosition[1] > FLOOR_Y+.05*scale ? turningRig.legs.map(leg =>
        localSoleAxes(transformManager.getWorldTransform(leg.paw).data, previousHeading, root)) : [];
      frameState.pushFeet = turningRig.legs.map(leg => localPawPoint(root, transformManager.getWorldTransform(leg.paw).translation));
    }
    // An interrupted seated tuck reverses to its original sit. If the next
    // action is a stretch, rise from those contacts into the standing bow.
    const seatedStretch = clipName==='wakeStretch' && (clip.index===frameState.clip ? frameState.napStretch : frameState.napReadyToSit);
    frameState.napStretch = seatedStretch;
    const napPose = !request.reduceMotion && !posingFeet && !journey?.bed && !journey?.jump && frameState.position[1]>FLOOR_Y+.05*scale
      ? seatedStretch ? 'Loaf' : clipName==='curlUp' ? journey?.sleepPose : undefined : undefined;
    if (napPose && turningRig && clips.sit && (clip.index!==frameState.clip || !frameState.napUpright?.length)) {
      const root = transformManager.getWorldTransform(entity).data;
      const captureFeet = (sampled: boolean) => turningRig.legs.map(leg => {
        const paw = transformManager.getWorldTransform(leg.paw).data;
        const p = localPawPoint(root,[paw[12],paw[13],paw[14]]);
        if (sampled) {
          p[0]*=journey?.stanceWidth ?? 1;
          p[2]*=journey?.stance ?? 1;
        }
        return { position:p, axes:localSoleAxes(paw,frameState.heading,root) };
      });
      const visible = frameState.ready ? captureFeet(false) : undefined;
      frameState.napSeated = wakingNap ? !!journey?.wakeToSit : frameState.clip===clips.sit.index;
      if (!seatedStretch) frameState.napSitTime = frameState.clip===clips.sit.index ? frameState.clipTime : 0;
      animator.applyAnimation(frameState.napSeated ? clips.sit.index : clips.idle.index,frameState.napSeated ? frameState.napSitTime : 0);
      const opening = wakingNap || seatedStretch;
      frameState.napUpright = !opening && visible ? visible : captureFeet(true);
      if (opening && visible) frameState.napTucked = visible;
      else {
        animator.applyAnimation(clip.index,opening ? 0 : clip.duration);
        frameState.napTucked = captureFeet(true);
      }
    }
    const floorStop = !request.reduceMotion && !!request.world && !frameState.preparation
      && !steppingTurn && !journey?.jump && !journey?.bed && !journey?.bathroom
      && (arrivedWalk && !journey.through || (journey?.path.length ?? 0) <= 1 && ['idle','idle2','blinkIdle'].includes(clipName));
    const seatRest = !request.reduceMotion && !steppingTurn && !walking && hopPhase === undefined
      && clip.index === clips.sit?.index && !!request.world && frameState.position[1] > FLOOR_Y+.05*scale;
    const sittingDown = seatRest && frameState.ready && frameState.clip !== clip.index;
    const alreadySeated = sittingDown && frameState.napReadyToSit;
    if (alreadySeated) {
      frameState.idleOffset = frameState.napSitTime;
      time = (frameState.elapsed+frameState.idleOffset)%clip.duration;
    }
    if (!seatRest && (!floorStop || frameState.stopFeet?.[0]?.seatAnchor)) frameState.stopFeet = [];
    else if (turningRig && (sittingDown || floorStop && [clips.walk?.index, clips.trot?.index, clips.run?.index].includes(frameState.clip))) {
      const seatRoot = sittingDown ? transformManager.getWorldTransform(entity).data : undefined;
      const feet = turningRig.legs.map(leg => transformManager.getWorldTransform(leg.paw).data);
      animator.applyAnimation(clip.index, 0);
      const height = (i: number) => feet[i][13] - previousLift(i);
      const leftFrontFirst = height(0) + height(3) >= height(1) + height(2);
      frameState.stopFeet = turningRig.legs.map((leg, i) => {
        const foot = feet[i], rest = transformManager.getWorldTransform(leg.paw).data;
        const from: Vec3 = [foot[12], foot[13]-previousLift(i), foot[14]];
        const to = [0,1,2].map(k => rest[12+k]+frameState.position[k]-previousPosition[k]) as Vec3;
        to[1] -= frameState.supportLift;
        const yaw = Math.atan2(-foot[2], foot[0]);
        const turn = Math.atan2(-rest[2], rest[0])-yaw;
        const airborne = from[1] > to[1]+.015*scale;
        const first = airborne || (i===0 || i===3) === leftFrontFirst;
        const seatAnchor = seatRoot ? localPawPoint(seatRoot, [foot[12],foot[13],foot[14]]) : undefined;
        // The forelegs bear weight as the haunches fold. Keep a grounded pad
        // when the sitting stance is already within one pad width.
        const seated = seatRoot ? localPawPoint(seatRoot, rest.slice(12,15) as Vec3) : undefined;
        const seatTarget = alreadySeated || seatAnchor && seated && i<2 && Math.abs(seatAnchor[1]-.10)<.015
          && Math.hypot(seatAnchor[0]-seated[0]*(journey?.stanceWidth??1),seatAnchor[2]-seated[2]*(journey?.stance??1))<.16
          ? seatAnchor : undefined;
        return { from, to, seatAnchor, seatTarget, yaw, turn: alreadySeated ? 0 : Math.atan2(Math.sin(turn),Math.cos(turn)), delay: first ? 0 : .15 };
      });
      frameState.stopTime = 0;
    }
    const newSegment = newCommand || frameState.index !== oldSegmentIndex;
    const replay = newSegment && clip.index === frameState.clip && !journey?.path.length
      && Math.abs(time - frameState.clipTime) > .001;
    if (clip.index !== frameState.clip || replay) {
      // Reversing a transition retains the mixture already on screen. Starting
      // again from the outgoing clip alone would discard its remaining source.
      const reversing=!replay && !frameState.interruptedFades.length && clip.index===frameState.previous && frameState.blendApplied<1
        && !request.reduceMotion && (walking || resting);
      const retainedTime=frameState.previousTime, retainedWeight=1-frameState.blendApplied;
      if(reversing) {
        if(walking) {
          frameState.walkOffset+= (retainedTime-time)/clip.duration;
          if(launching)frameState.launchPhase=((retainedTime/clip.duration-launchProgress)%1+1)%1;
        }
        else frameState.idleOffset=retainedTime-frameState.elapsed;
        time=retainedTime;
      }
      // Keep the visible mixture when a third action interrupts a crossfade.
      // A command replaced before its first visible frame contributes no pose.
      const interrupted = !reversing && !request.reduceMotion && frameState.previous >= 0 && frameState.blendApplied < 1;
      if (!interrupted) frameState.interruptedFades = [];
      if (interrupted && frameState.blendApplied > 0) {
        frameState.interruptedFades = [...frameState.interruptedFades, {
          clip: frameState.previous, time: frameState.previousTime, progress: frameState.blend,
          seconds: frameState.blendSeconds, eased: frameState.blendEased,
        }];
      }
      if (!interrupted || frameState.blendApplied > 0) {
        frameState.previous = frameState.clip;
        frameState.previousTime = frameState.clipTime;
        frameState.previousLoop = frameState.clipLoop && !arrivedWalk;
        frameState.previousDuration = frameState.clipDuration;
      }
      frameState.clip = clip.index;
      frameState.blend = alreadySeated || frameState.preparedJump && hopPhase!==undefined ? 1 : reversing ? retainedWeight : 0;
      const interruptingStretch = segment.name === 'jumpOff' && frameState.previous === clips.wakeStretch?.index
        && frameState.previousTime < frameState.previousDuration-.001;
      // Let the chin settle over the same 200 ms as the last airborne paw.
      const arriving = floorStop && [clips.walk?.index, clips.trot?.index, clips.run?.index].includes(frameState.previous);
      const gentleLaunch = selectedClip === 'eating' || interruptingStretch || frameState.recoveringAction || (launching && frameState.launchFromStanding)
        || (cushionTurn && frameState.previous === clips.sit?.index);
      frameState.blendEased = !reversing && (arriving || gentleLaunch || !journey?.path.length);
      frameState.blendSeconds = stroke || arriving ? .20 : gentleLaunch ? .22 : clip.index === clips.wakeStretch?.index || frameState.previous === clips.wakeStretch?.index ? .22 : walking && [clips.walk?.index,clips.trot?.index,clips.run?.index].includes(frameState.previous) ? .16 : .12;
    }
    const nap = napPose && frameState.napUpright?.length
      ? seatNapPose(time/clip.duration,wakingNap,frameState.napSeated,seatedStretch ? time : undefined) : undefined;
    const sampleTime = nap ? nap.sample*clip.duration : time;
    frameState.napReadyToSit = !!nap && frameState.napSeated && nap.napWeight<.00001;
    frameState.clipTime = time;
    frameState.clipReverse = segment.reverse && !wakingNap;
    frameState.clipLoop = (!steppingTurn || walking) && (arrivedWalk ? !journey.bed : walking || hopPhase === undefined && segment.loop);
    frameState.clipDuration = clip.duration;
    if (animationTimeValue)
      animationTimeValue.value = { name: clipName, time };
    frameState.blend = Math.min(1, frameState.blend + deltaSeconds / frameState.blendSeconds);
    // Bone interpolation can leave a flat pad just above the floor between
    // gaits. Keep its last visible floor position through that shallow arc.
    const blendingGaitPads = walking && !posingFeet && !request.reduceMotion && journey?.gait && frameState.blend < 1
      ? turningRig?.legs.map(leg => transformManager.getWorldTransform(leg.paw).translation) : undefined;
    if ((steppingTurn || supportCapture) && turningRig && !frameState.turnFeet.length) {
      // Retain the visible contacts, including an interrupted walk or turn.
      const head = transformManager.getWorldTransform(turningRig.head).data;
      const headYaw = Math.atan2(head[8], head[10]) - frameState.turnFrom;
      frameState.turnHead = Math.atan2(Math.sin(headYaw), Math.cos(headYaw));
      frameState.turnSpineYaw=[frameState.spinePose.chestYaw,frameState.spinePose.hipYaw];
      frameState.turnSpineHeight = (transformManager.getWorldTransform(turningRig.spine).translation[1] - frameState.supportLift - frameState.position[1]) / scale - frameState.spinePose.arch;
      const contactRoot = cushionTurn ? transformManager.getWorldTransform(entity).data : undefined;
      frameState.turnInitialSoles = turningRig.legs.map(leg =>
        localSoleAxes(transformManager.getWorldTransform(leg.paw).data, frameState.turnFrom, contactRoot));
      frameState.turnFeet = turningRig.legs.map((leg, i) => {
        const p = transformManager.getWorldTransform(leg.paw).translation;
        if (contactRoot) return localPawPoint(contactRoot, p);
        const x = (p[0] - frameState.position[0]) / scale, z = (p[2] - frameState.position[2]) / scale;
        const c = Math.cos(frameState.turnFrom), s = Math.sin(frameState.turnFrom);
        return [x * c - z * s, (p[1] - previousLift(i) - frameState.position[1]) / scale, z * c + x * s] as Vec3;
      });
    }
    // The turn starts from standing, then uses the distance-driven walk while
    // IK carries the actual foot contacts through the first forward steps.
    const risingFromSeat = cushionTurn && frameState.previous === clips.sit?.index;
    // If the bow was interrupted, shift weight from its displayed pose into
    // the jump crouch while the paws pivot around the cushion.
    const pivotFromBow = cushionTurn && frameState.preparedJump && segment.name === 'jumpOff'
      && frameState.previous === clips.wakeStretch?.index && frameState.previousTime >= .72
      && frameState.previousTime < frameState.previousDuration-.001;
    const seatPivot = risingFromSeat || pivotFromBow;
    if ((supportCapture || seatPivot && !frameState.turnNeutral.length) && turningRig && clips.idle) {
      // Sample the destination stance first so blending out of a sit does not
      // make the tucked hind paws the targets for the end of the turn.
      animator.applyAnimation(clips.idle.index,0);
      const root = transformManager.getWorldTransform(entity).data;
      const depth = seatPivot ? (journey?.jump ? journey.launchStance : journey?.stance) ?? 1 : 1;
      const width = seatPivot ? (journey?.jump ? journey.launchStanceWidth : journey?.stanceWidth) ?? 1 : 1;
      frameState.turnNeutral = turningRig.legs.map(leg => {
        const p = localPawPoint(root, transformManager.getWorldTransform(leg.paw).translation);
        return [p[0]*width,p[1],p[2]*depth] as Vec3;
      });
      frameState.turnSoles = turningRig.legs.map(leg =>
        localSoleAxes(transformManager.getWorldTransform(leg.paw).data, frameState.turnFrom, seatPivot ? root : undefined));
      frameState.turnCrouch = 0;
    }
    frameState.blendApplied=1;
    // Keep the outgoing body pose while IK places the first-step paws.
    const blendWithFootPlacement = risingFromSeat || frameState.recoveringAction || frameState.previous === clips.wakeStretch?.index
      || (launching && (frameState.launchFromLanding || frameState.launchFromStanding || frameState.previous === clips.idle?.index));
    if (pivotFromBow) {
      animator.applyAnimation(frameState.previous,frameState.previousTime);
    } else if ((!posingFeet || arrivedWalk || blendWithFootPlacement) && !request.reduceMotion && frameState.previous >= 0 && frameState.blend < 1) {
      // Keep the outgoing pose moving while blending instead of freezing a paw mid-stride.
      if (frameState.previousLoop) {
        const previousGait = frameState.previous === clips.run?.index ? 'run' : frameState.previous === clips.trot?.index ? 'trot' : frameState.previous === clips.walk?.index ? 'walk' : undefined;
        const advance = walking && previousGait ? moved/(CAT_GAITS[previousGait].stride*scale)*frameState.previousDuration : deltaSeconds;
        frameState.previousTime = (frameState.previousTime + advance) % frameState.previousDuration;
      }
      else if (frameState.launchFromLanding && launching) {
        frameState.previousTime = Math.min(frameState.previousDuration,frameState.previousTime+deltaSeconds*frameState.previousDuration/Math.max(.1,frameState.jumpDuration));
      }
      const blend=frameState.blendEased?frameState.blend*frameState.blend*(3-2*frameState.blend):frameState.blend;
      frameState.blendApplied=blend;
      if (frameState.interruptedFades.length) {
        // Finish earlier fades on their original clocks. Once a fade finishes,
        // every source before it has zero weight and can be discarded.
        let first = 0;
        const fades = frameState.interruptedFades.map((fade, i) => {
          const progress = Math.min(1, fade.progress + deltaSeconds / fade.seconds);
          if (progress === 1) first = i + 1;
          return { ...fade, progress };
        }).slice(first);
        frameState.interruptedFades = fades;
        if (fades.length) {
          animator.applyAnimation(fades[0].clip, fades[0].time);
          for (let i = 0; i < fades.length; i++) {
            const { progress, eased } = fades[i];
            const weight = eased ? progress * progress * (3 - 2 * progress) : progress;
            const next = fades[i + 1];
            animator.applyCrossFade(next?.clip ?? frameState.previous, next?.time ?? frameState.previousTime, 1 - weight);
          }
          animator.applyCrossFade(clip.index, sampleTime, 1 - blend);
        }
      }
      if (!frameState.interruptedFades.length) {
        animator.applyAnimation(clip.index, sampleTime);
        animator.applyCrossFade(frameState.previous, frameState.previousTime, blend);
      }
    } else {
      frameState.recoveringAction = false;
      frameState.interruptedFades = [];
      animator.applyAnimation(clip.index, sampleTime);
    }
    if (nap && nap.napWeight<1 && clips.sit) animator.applyCrossFade(clips.sit.index,frameState.napSitTime,nap.napWeight);
    if(frameState.preparation>0 && journey?.prepareJump && !request.reduceMotion) {
      const preparationClip=clips[journey.prepareJump.light?'jumpOnLight':'jumpOn']??clips.jumpOn;
      if(preparationClip)animator.applyCrossFade(preparationClip.index,CAT_JUMP_PREPARE*preparationClip.duration,1-frameState.preparation);
    } else if (steppingTurn && journey?.jump && frameState.preparedJump) {
      // Load the hind legs as the last pivot step lands.
      const t = pivotFromBow ? frameState.turnElapsed/frameState.turnDuration
        : Math.max(0,Math.min(1,(frameState.turnElapsed-frameState.turnDuration+.15)/.15));
      const preparationClip = segment.name === 'jumpOff' ? (lightJump ? clips.jumpOffLight : undefined) ?? clips.jumpOff
        : (lightJump ? clips.jumpOnLight : undefined) ?? clips.jumpOn;
      if (t>0 && preparationClip) animator.applyCrossFade(preparationClip.index,CAT_JUMP_PREPARE*preparationClip.duration,1-t*t*(3-2*t));
    }
    let transform = transformManager.createIdentityMatrix().scaling([scale, scale, scale]).rotate(frameState.heading, [0, 1, 0]).translate(frameState.position);
    const motion = rockingMotion?.value;
    const contact = request.reduceMotion ? 0 : rockingChairContact(journey,
      journey?.jump && hopPhase !== undefined ? hopPhase*journey.duration : frameState.elapsed);
    if (contact > 0 && motion?.chair && motion.chair.instanceId === request.travel?.rockingChair?.instanceId) {
      const chair = request.travel!.rockingChair!;
      transform = transform.translate(chair.pivot.map(v => -v) as Vec3).rotate(motion.angle * contact, chair.axis)
        .translate([chair.pivot[0], chair.pivot[1] + motion.lift * contact, chair.pivot[2]]);
    }
    transformManager.setTransform(entity, transform);
    if (jumpLook && turningRig && !request.reduceMotion) {
      const local=transformManager.getTransform(turningRig.head),origin=local.translation;
      transformManager.setTransform(turningRig.head,local.translate(origin.map(v=>-v) as Vec3)
        .rotate(jumpLook,tailParentAxis([0,1,0],transformManager.getWorldTransform(turningRig.neck).data)).translate(origin));
    }
    if (brushBlend>0 && turningRig && !request.reduceMotion) {
      const amount=brushBlend*brushBlend*(3-2*brushBlend)*journey!.brushSide!;
      const local=transformManager.getTransform(turningRig.head),origin=local.translation;
      const parent=transformManager.getWorldTransform(turningRig.neck).data;
      const forward:Vec3=[Math.sin(frameState.heading),0,Math.cos(frameState.heading)];
      transformManager.setTransform(turningRig.head,local.translate(origin.map(v=>-v) as Vec3)
        .rotate(.18*amount,tailParentAxis([0,1,0],parent))
        .rotate(-.08*amount,tailParentAxis(forward,parent)).translate(origin));
    }
    // Small seats need the paws gathered beneath the body. Keep this same
    // stance in the support test and the rendered turn/push/landing poses.
    const phase = hopPhase ?? 0;
    const release = Math.max(0,Math.min(1,(phase-CAT_JUMP_TAKEOFF)/.15));
    const gather = Math.max(0,Math.min(1,(phase-(CAT_JUMP_TOUCHDOWN-.15))/.15));
    const stance = journey?.jump ? 1-(1-(journey.launchStance ?? 1))*(1-release*release*(3-2*release))
      -(1-(journey.stance ?? 1))*gather*gather*(3-2*gather) : journey?.stance ?? 1;
    const stanceWidth = journey?.jump ? 1-(1-(journey.launchStanceWidth ?? 1))*(1-release*release*(3-2*release))
      -(1-(journey.stanceWidth ?? 1))*gather*gather*(3-2*gather) : journey?.stanceWidth ?? 1;
    // Shift weight toward the leaf during each swat. The other paws keep
    // their support points as the shoulders move out over the armrest.
    const tip = journey?.plantLeafIndex !== undefined && segment.name === 'batToy' &&
      !posingFeet && turnPhase === undefined && !request.reduceMotion
      ? localTarget(plantLeaf?.value) ?? frameState.playTargets[0] ?? frameState.playTargets[1] : undefined;
    const swatWeight = tip ? Math.max(pawReachWeight(time/clip.duration,0),pawReachWeight(time/clip.duration,1)) : 0;
    const lean = tip ? Math.max(0,Math.min(.4,
      Math.hypot(tip[0]-frameState.position[0],tip[2]-frameState.position[2])/scale - 1.03))*swatWeight : 0;
    if ((stance < .999 || stanceWidth < .999 || lean > 0) && turningRig) {
      const supportedPaws=turningRig.legs.map(leg=>{
        const paw=transformManager.getWorldTransform(leg.paw);
        return {translation:paw.translation,data:paw.data};
      });
      // Adducted legs need a little knee bend. Lower the torso while retaining
      // the original contact heights, instead of suspending the paw pads.
      const spine=transformManager.getTransform(turningRig.spine);
      transformManager.setTransform(turningRig.spine,spine.translate([0,-.06*(1-stance)-.08*(1-stanceWidth)-.32*lean,lean]));
      const root = transform.data;
      for (let i=0;i<turningRig.legs.length;i++) {
        const paw = supportedPaws[i], local = localPawPoint(root, paw.translation);
        const reach = worldPawPoint(root, [local[0]*stanceWidth, local[1], local[2]*stance]);
        placeCatPaw(transformManager, turningRig.legs[i], reach, paw.data, frameState.heading, scale);
      }
    }
    if (posingFeet && turningRig && !request.reduceMotion) {
      const cushionRoot = cushionTurn ? transformManager.getWorldTransform(entity).data : undefined;
      if (!frameState.turnNeutral.length) {
        const c = Math.cos(frameState.heading), s = Math.sin(frameState.heading);
        frameState.turnSoles = turningRig.legs.map(leg =>
          localSoleAxes(transformManager.getWorldTransform(leg.paw).data, frameState.heading, cushionRoot));
        frameState.turnNeutral = turningRig.legs.map(leg => {
          const p = transformManager.getWorldTransform(leg.paw).translation;
          if (cushionRoot) return localPawPoint(cushionRoot, p);
          const x = (p[0] - frameState.position[0]) / scale, z = (p[2] - frameState.position[2]) / scale;
          return [x * c - z * s, (p[1] - frameState.position[1]) / scale, z * c + x * s] as Vec3;
        });
        const neutralHeight = (transformManager.getWorldTransform(turningRig.spine).translation[1] - frameState.position[1]) / scale;
        frameState.turnCrouch = Math.max(0, Math.min(.3, neutralHeight - frameState.turnSpineHeight));
      }
      const walkPaws = turningRig.legs.map((leg, i) => {
        const p = transformManager.getWorldTransform(leg.paw).translation;
        if (!walking) return p;
        const c = Math.cos(frameState.heading), s = Math.sin(frameState.heading);
        const forward = ((p[0] - frameState.position[0]) * s + (p[2] - frameState.position[2]) * c) / scale;
        const delta = ((forward - frameState.turnNeutral[i][2]) * (strideCorrection ? frameState.walkStride / WALK_STRIDE - 1 : 0)
          + (frameState.turnOverlap>0 ? catWalkSwingOffset(frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset,i)*frameState.walkStride/WALK_STRIDE : 0)) * scale;
        const ground=frameState.position[1]+.10*scale;
        const liftScale=strideCorrection ? Math.min(1,frameState.walkStride/.4) : 1;
        return [p[0] + s * delta, ground+(p[1]-ground)*liftScale, p[2] + c * delta] as Vec3;
      });
      const walkSoles = turningRig.legs.map(leg => transformManager.getWorldTransform(leg.paw).data);
      const turnPose = catTurnPose(frameState.turnAngle, turnPhase ?? 1, frameState.turnHead, frameState.turnCrouch, cushionTurn);
      const spineLocal = transformManager.getTransform(turningRig.spine);
      const walkHeight = (transformManager.getWorldTransform(turningRig.spine).translation[1] - frameState.position[1]) / scale;
      const spineShift = launching ? catLaunchSpine(frameState.launchHeight, walkHeight, launchProgress, frameState.walkStride, frameState.launchFromLanding || frameState.launchFromStanding)
        : walking ? -.018*(1-curveStride/WALK_STRIDE) : pivotFromBow ? 0 : -turnPose.crouch;
      transformManager.setTransform(turningRig.spine, spineLocal.translate([0, spineShift, 0]));
      if(launching && !shortMove && (frameState.launchFromLanding || frameState.launchFromStanding)) {
        // Keep the shoulders and hips within reach of the first-step feet.
        // For a standing start, follow the lifting targets too so the
        // support adjustment releases smoothly through lift-off.
        let drop=0;
        for(let i=0;i<turningRig.legs.length;i++) {
          const step=catLaunchStep(frameState.launchPhase,launchProgress,i);
          if(frameState.launchFromStanding?step.done:step.progress>0)continue;
          const leg=turningRig.legs[i],a=transformManager.getWorldTransform(leg.upper).translation;
          const b=transformManager.getWorldTransform(leg.lower).translation,p=transformManager.getWorldTransform(leg.paw).translation;
          const target=frameState.launchFromStanding
            ? catLaunchPaw(frameState.launchFeet[i],frameState.turnNeutral[i],walkPaws[i],frameState.position,frameState.heading,scale,frameState.walkStride,frameState.launchPhase,launchProgress,i)
            : frameState.launchFeet[i];
          const length=Math.hypot(...a.map((v,k)=>v-b[k]))+Math.hypot(...b.map((v,k)=>v-p[k]))-.001;
          const vertical=Math.sqrt(Math.max(0,length*length-(a[0]-target[0])**2-(a[2]-target[2])**2));
          drop=Math.max(drop,a[1]-target[1]-vertical);
        }
        if(drop>0)transformManager.setTransform(turningRig.spine,transformManager.getTransform(turningRig.spine).translate([0,-Math.min(frameState.launchFromStanding?.10:.01,drop/scale),0]));
      }
      const destination = frameState.routePath[1];
      const finalHeading = frameState.bowlStepHeading ?? (shortMove ? Math.atan2(destination[0] - frameState.routeStart[0],
        destination[2] - frameState.routeStart[2]) : frameState.heading);
      const headRecovery=Math.max(0,Math.min(1,launchProgress/.55));
      const headAngle = launching && (frameState.launchFromLanding || frameState.launchFromStanding)
        ? frameState.turnHead*(1-headRecovery*headRecovery*(3-2*headRecovery)) : turnPose.head;
      const headLocal = transformManager.getTransform(turningRig.head), headOrigin = headLocal.translation;
      transformManager.setTransform(turningRig.head, headLocal.translate(headOrigin.map(v => -v) as Vec3)
        .rotate(headAngle, tailParentAxis([0, 1, 0], transformManager.getWorldTransform(turningRig.neck).data)).translate(headOrigin));
      for (let i = 0; i < turningRig.legs.length; i++) {
        const leg = turningRig.legs[i];
        const target = catTurnPaw(frameState.turnNeutral[i], frameState.turnFeet[i], frameState.turnAngle, turnPhase ?? 1, i, cushionTurn);
        const yaw = frameState.turnFrom-frameState.heading;
        const placement = shortMove ? catRepositionPaw(frameState.launchFeet[i], frameState.turnNeutral[i],
          destination, finalHeading, scale, frameState.elapsed / frameState.routeDuration, i) : undefined;
        const reach: Vec3 = placement ? placement.point : launching ? catLaunchPaw(frameState.launchFeet[i], frameState.turnNeutral[i], walkPaws[i], frameState.position,
          frameState.heading, scale, frameState.walkStride, frameState.launchPhase, launchProgress, i) : walking || strideCorrection ? walkPaws[i]
          : cushionRoot ? worldPawPoint(cushionRoot, yawPawVector(target,yaw))
          : yawPawVector(target,frameState.turnFrom).map((v,k)=>frameState.position[k]+v*scale) as Vec3;
        const orientation = catTurnPawOrientation(frameState.turnAngle, turnPhase ?? 1, i, cushionTurn);
        const sole = walkSoles[i];
        for (const column of [0,4]) {
          const start = column === 0 ? 0 : 3;
          const axes = frameState.turnSoles[i];
          const neutral: Vec3 = [axes[start],axes[start+1],axes[start+2]];
          if (placement) {
            const axis = yawPawVector(neutral, finalHeading);
            const initial = frameState.launchSoles[i];
            for (let k=0;k<3;k++) sole[column+k] = initial[column+k] + (axis[k]-initial[column+k])*placement.blend;
          } else if (!walking && !strideCorrection) {
            const c = Math.cos(orientation.pitch), s = Math.sin(orientation.pitch);
            const tilted: Vec3 = [neutral[0], neutral[1]*c+neutral[2]*s, neutral[2]*c-neutral[1]*s];
            const axis = yawPawVector(tilted,orientation.heading);
            const initial = frameState.turnInitialSoles[i];
            for (let k=0;k<3;k++) axis[k]+=(initial[start+k]-neutral[k])*(1-orientation.settled);
            const desired = cushionRoot ? worldPawVector(cushionRoot,yawPawVector(axis,yaw)) : yawPawVector(axis,frameState.turnFrom);
            for (let k=0;k<3;k++) sole[column+k]=desired[k];
          } else if (walking) {
            if (strideCorrection && frameState.walkStride<.4) {
              const axis = yawPawVector(neutral,frameState.turnFrom);
              for(let k=0;k<3;k++) sole[column+k]=axis[k]+(sole[column+k]-axis[k])*frameState.walkStride/.4;
            }
            if (launching) {
              const step = catLaunchStep(frameState.launchPhase,launchProgress,i), initial = frameState.launchSoles[i];
              for(let k=0;k<3;k++) sole[column+k]=initial[column+k]+(sole[column+k]-initial[column+k])*step.progress;
            }
          }
        }
        placeCatPaw(transformManager,leg,reach,sole,frameState.heading,scale,cushionTurn || steppingTurn || shortMove);
        if (cushionTurn) holdPawSize(transformManager,leg,Math.hypot(sole[0],sole[1],sole[2]));
      }
    }
    if (walking && !steppingTurn && (!launching || frameState.launchFromLanding) && !crawling && turningRig && !request.reduceMotion) {
      // Distance stops advancing as the route brakes. Start lowering the
      // airborne paw in real time so it cannot hang at the top of its arc.
      const braking = !journey?.through && !journey?.prepareJump && !journey?.bed && !journey?.jump
        && !frameState.routeLegs.length && frameState.routeEndRate === 0;
      const settle = braking ? Math.max(0, Math.min(1, 1-(frameState.routeDuration-frameState.elapsed)/.14)) : 0;
      for (let i = 0; i < turningRig.legs.length; i++) {
        const leg = turningRig.legs[i], authored = transformManager.getWorldTransform(leg.paw).translation;
        const correction=frameState.turnOverlap>0 && frameState.gait==='walk' && !strideCorrection ? catWalkSwingOffset(frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset,i)*scale : 0;
        const animated:Vec3=[authored[0]+Math.sin(frameState.heading)*correction,authored[1],authored[2]+Math.cos(frameState.heading)*correction];
        // Original skeleton toe centers are 0.10 above their supporting surface.
        const ground = frameState.position[1] + .10 * scale;
        if (launching) {
          // Begin holding at visible touchdown, even between authored keys.
          const step = catLaunchStep(frameState.launchPhase,launchProgress,i);
          if (!step.done && (step.progress < .5 || authored[1] > ground + .001*scale)) continue;
        }
        const shoulder = transformManager.getWorldTransform(leg.upper).translation;
        const elbow = transformManager.getWorldTransform(leg.lower).translation;
        const maximum = Math.hypot(...elbow.map((v,k)=>v-shoulder[k])) + Math.hypot(...authored.map((v,k)=>v-elbow[k]));
        const previousAnchor = journey?.gait ? frameState.gaitContacts[i] ?? undefined : undefined;
        let anchor = journey?.gait ? catGaitContact(animated, previousAnchor, ground, scale) : undefined;
        const lastPad = blendingGaitPads?.[i];
        let swing = frameState.gaitSwings[i];
        if (lastPad && animated[1] <= ground+.008*scale && lastPad[1]-previousLift(i) <= ground+.008*scale
          && (previousAnchor || animated[1] <= lastPad[1]-previousLift(i)+.0005*scale)) {
          // A crossfade can lower the pad before its release offset has
          // faded. Keep the visible touchdown instead of dragging it to the
          // incoming clip on the last frame of the swing.
          if (swing?.release) swing = null;
          anchor = previousAnchor ?? [lastPad[0],ground,lastPad[2]];
        }
        const releaseGap = frameState.gait === 'walk' && frameState.blend >= 1 && !onCurve ? .045 : .012;
        // A planted paw has more room outside its shoulder than between the two legs.
        const across = previousAnchor && onCurve ? ((previousAnchor[0]-shoulder[0])*Math.cos(frameState.heading) -
          (previousAnchor[2]-shoulder[2])*Math.sin(frameState.heading)) * (i % 2 ? 1 : -1) / scale : 0;
        if (!swing && previousAnchor && (anchor && !launching && !frameState.preparation && (Math.hypot(...previousAnchor.map((v,k)=>v-shoulder[k])) > maximum-.004*scale
          || frameState.blend<1 && Math.hypot(animated[0]-previousAnchor[0],animated[2]-previousAnchor[2])>(leg.rear?.075:.04)*scale
          || onCurve && (across < -.12 || across > .18))
          || !anchor && Math.hypot(animated[0]-previousAnchor[0],animated[2]-previousAnchor[2]) > releaseGap*scale)) {
          const spec=CAT_GAITS[frameState.gait];
          const phase=((frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset-spec.offsets[i])%1+1)%1;
          const remaining=(1-phase)*frameState.walkStride/Math.max(.1,frameState.gaitSpeed);
          const earlyLift = !!anchor && phase >= spec.stance / 2 && phase < spec.stance + .04;
          swing = {
            from: previousAnchor, elapsed: 0, earlyLift,
            release: !anchor ? {
              offset: previousAnchor.map((value,index)=>index===1?0:value-animated[index]) as Vec3,
              duration: Math.max(1/60,Math.min(.14,remaining)),
            } : undefined,
          };
        }
        let reach = anchor;
        if (swing) {
          swing.elapsed += deltaSeconds;
          // Commit the adjustment step's touchdown before the pad lowers.
          // Following the moving clip target all the way down drags the toes.
          const spec = CAT_GAITS[frameState.gait];
          const phase = ((time / clip.duration - spec.offsets[i]) % 1 + 1) % 1;
          if (!swing.earlyLift && !swing.release && !swing.landing && swing.elapsed >= .08 && animated[1] <= ground+.012*scale) {
            const supportLeft = (spec.stance-phase)*frameState.walkStride/Math.max(.1,frameState.gaitSpeed);
            if (supportLeft > .14-swing.elapsed+1/30) swing.landing = [animated[0], ground, animated[2]];
          }
          // A late adjustment becomes the start of the scheduled swing. Fade
          // its extra lift by mid-swing so the authored paw lands just once.
          let clearance: number | undefined;
          if (swing.earlyLift) {
            const t = Math.max(0, Math.min(1, (phase - spec.stance) / ((1 - spec.stance) / 2)));
            clearance = phase >= spec.stance / 2 ? 1 - t * t * (3 - 2 * t) : 0;
          }
          reach = catGaitSwing(swing.from,swing.landing ?? animated,swing.elapsed,scale,swing.release,clearance);
          // A braking stride can end mid-swing. Bring that pad down with the
          // crouch so both hind legs have support for the push.
          reach[1] += (ground-reach[1])*frameState.preparation;
          anchor = undefined;
          if (swing.release && reach[1] <= ground || frameState.preparation>.5 && reach[1]<=ground+.001*scale) {
            anchor = reach = [reach[0], ground, reach[2]];
            swing = null;
          } else if (swing.elapsed >= (swing.release?.duration??.14) && !clearance) {
            anchor = swing.landing;
            swing = null;
          }
        }
        frameState.gaitSwings[i] = swing ?? null;
        frameState.gaitContacts[i] = anchor ?? null;
        // A planted mitten keeps its heading as the shoulders turn. Let it
        // follow the new direction during the swing before the next landing.
        if (journey?.gait) {
          frameState.gaitPadHeadings ??= [];
          const heldHeading = frameState.gaitPadHeadings[i] ?? frameState.heading;
          const difference = heldHeading-frameState.heading;
          const twist = Math.atan2(Math.sin(difference),Math.cos(difference))
            * (anchor ? 1 : Math.exp(-deltaSeconds*24));
          frameState.gaitPadHeadings[i] = frameState.heading+twist;
          turnCatPaw(transformManager, leg, twist);
        }
        if (settle && !anchor && !swing && animated[1] > ground+.015*scale) {
          reach = [...animated];
          reach[1] -= (animated[1]-ground-.015*scale)*.40*settle*settle*(3-2*settle);
        }
        if (!reach && !correction) continue;
        reach ??= animated;
        const sole = transformManager.getWorldTransform(leg.paw).data;
        if (launching || frameState.preparation) {
          placeCatPaw(transformManager, leg, reach, sole, frameState.heading, scale);
          continue;
        }
        const knee = reachingElbow(shoulder, elbow, authored, reach, frameState.heading + (leg.rear ? Math.PI : 0));
        const aim = limbAim(elbow.map((v,k)=>v-shoulder[k]) as Vec3, knee.map((v,k)=>v-shoulder[k]) as Vec3);
        const local = transformManager.getTransform(leg.upper), origin = local.translation;
        transformManager.setTransform(leg.upper,local.translate(origin.map(v=>-v) as Vec3)
          .rotate(aim.angle,tailParentAxis(aim.axis,transformManager.getWorldTransform(leg.parent).data)).translate(origin));
        const movedElbow = transformManager.getWorldTransform(leg.lower).translation;
        const movedPaw = transformManager.getWorldTransform(leg.paw).translation;
        const lowerAim = limbAim(movedPaw.map((v,k)=>v-movedElbow[k]) as Vec3,reach.map((v,k)=>v-movedElbow[k]) as Vec3);
        const lower = transformManager.getTransform(leg.lower), lowerOrigin = lower.translation;
        transformManager.setTransform(leg.lower,lower.translate(lowerOrigin.map(v=>-v) as Vec3)
          .rotate(lowerAim.angle,tailParentAxis(lowerAim.axis,transformManager.getWorldTransform(leg.upper).data)).translate(lowerOrigin));
        for (const column of [4, 0]) {
          const m = transformManager.getWorldTransform(leg.paw).data;
          const desired: Vec3 = [sole[column],sole[column+1],sole[column+2]];
          if(swing && !swing.release && !swing.earlyLift) {
            const pitch=.20*Math.sin(Math.PI*Math.min(1,swing.elapsed/.14))**2;
            const s=Math.sin(frameState.heading),c=Math.cos(frameState.heading);
            const along=desired[0]*s+desired[2]*c,up=desired[1];
            const raised=along*Math.cos(pitch)-up*Math.sin(pitch);
            desired[0]+=(raised-along)*s;
            desired[1]=along*Math.sin(pitch)+up*Math.cos(pitch);
            desired[2]+=(raised-along)*c;
          }
          const level = limbAim([m[column],m[column+1],m[column+2]],desired);
          const paw = transformManager.getTransform(leg.paw), pivot = paw.translation;
          transformManager.setTransform(leg.paw,paw.translate(pivot.map(v=>-v) as Vec3)
            .rotate(level.angle,tailParentAxis(level.axis,transformManager.getWorldTransform(leg.lower).data)).translate(pivot));
        }
      }
    } else { frameState.gaitContacts = []; frameState.gaitSwings = []; frameState.gaitPadHeadings = []; }
    let renderedPosition = frameState.position;
    frameState.supportLift = 0;
    const floorLanding = journey?.jump && segment.name === 'jumpOff' && hopPhase !== undefined
      && hopPhase >= CAT_JUMP_TOUCHDOWN && frameState.position[1] <= FLOOR_Y + .001;
    const floorPush = journey?.jump && segment.name === 'jumpOn' && hopPhase !== undefined
      && hopPhase <= CAT_JUMP_TAKEOFF && frameState.position[1] <= FLOOR_Y + .001;
    frameState.pawLifts = [];
    const onRugFloor = request.rugSurfaces?.length && frameState.position[1] <= FLOOR_Y + .001;
    // A landing can straddle the rug edge. Use the same support for each
    // pad from touchdown through the first stride, before capturing launchFeet.
    const upright = !journey?.jump && !journey?.bed && !journey?.bathroom
      && (walking || floorStop || steppingTurn || selectedClip === 'eating' || ['idle','idle2','blinkIdle'].includes(selectedClip));
    const separatePads = onRugFloor && turningRig && !crawling && (upright || floorLanding);
    if (!separatePads && request.rugSurfaces?.length && supportingPaws.length) {
      // Takeoff and reclining poses use the entire support plane.
      const lifts = supportingPaws.map(paw => {
        const p = transformManager.getWorldTransform(paw).translation;
        const pivot: Vec3 = floorLanding || floorPush ? [p[0], Math.max(p[1], frameState.position[1]+.10*scale), p[2]] : p;
        return rugPawLift(frameState.position[1], pivot, request.rugSurfaces, scale, walking || selectedClip === 'eating');
      });
      const lift = Math.max(...lifts);
      if (lift > 0) {
        frameState.supportLift = lift;
        transformManager.setTransform(entity, transform.translate([0, lift, 0]));
        renderedPosition = [frameState.position[0], frameState.position[1] + lift, frameState.position[2]];
      }
    }
    if (turningRig && request.world) {
      const enabled=!request.reduceMotion && !crawling && !journey?.bed && !journey?.bathroom;
      const bend=enabled ? steppingTurn ? catTurnPose(frameState.turnAngle,turnPhase??1).head : walking ? Math.max(-.22,Math.min(.22,turn)) : 0 : 0;
      const target=catSpinePose(frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset,
        enabled && walking ? frameState.gaitSpeed : 0,bend,enabled ? jumpPose : undefined,
        enabled && segment.name==='batToy' && !posingFeet && turnPhase===undefined ? time/clip.duration : undefined);
      if(enabled && steppingTurn) {
        const pivot=catTurnPose(frameState.turnAngle,turnPhase??1,0,0,cushionTurn);
        // Retain a moving/interrupted torso's yaw while the next look begins.
        // Direct phase targets then preserve the explicit shoulder/hip delays.
        const seconds=(turnPhase??1)*catTurnDuration(frameState.turnAngle);
        const chest=Math.min(1,seconds/.10),hips=Math.min(1,seconds/.15);
        target.chestYaw=pivot.chestYaw+(frameState.turnSpineYaw?.[0]??0)*(1-chest*chest*(3-2*chest));
        target.hipYaw=pivot.hipYaw+(frameState.turnSpineYaw?.[1]??0)*(1-hips*hips*(3-2*hips));
        target.side=pivot.side;
        target.chestRoll=-pivot.side*1.3;
        target.hipRoll=pivot.side*.7;
      }
      // The landing already supplies compression. Let it recover through the
      // first supported stride before allowing the gait's downward back flex.
      if(launching && frameState.launchFromLanding)target.arch=Math.max(0,target.arch);
      for(const key of ['arch','side','chestPitch','hipPitch','chestYaw','hipYaw','chestLift','hipLift','chestRoll','hipRoll','scapula'] as const) {
        // The hips follow the chest through a turn; changing commands must
        // not yank the middle back to the opposite side in a single frame.
        const rate=settling?8:key==='side'?8:key==='chestYaw'?10:key==='hipYaw'?7:22;
        const blend=request.reduceMotion || steppingTurn && (key==='chestYaw'||key==='hipYaw')?1:1-Math.exp(-deltaSeconds*rate);
        frameState.spinePose[key]+=(target[key]-frameState.spinePose[key])*blend;
      }
      const flex=frameState.spinePose;
      const firstStep=launching && !frameState.launchFromLanding;
      const follow=enabled && (walking || settling) && (!posingFeet || firstStep) && !frameState.preparation;
      const start=Math.max(0,Math.min(1,launchProgress/.6));
      const followWeight=firstStep?start*start*(3-2*start):1;
      // A restrained neck response follows chest loading. The tail base
      // follows the hips, then passes that response down to the tip.
      // Keep that chain connected while the torso releases after the last step.
      for(const [key,value,rate] of [
        ['headPitch',follow?flex.chestPitch*.50*followWeight:0,settling?6:9],
        ['headYaw',follow?flex.chestYaw*.40*followWeight:0,settling?6:9],
        ['headRoll',follow?flex.chestRoll*.25*followWeight:0,settling?6:9],
        ['tailFollowYaw',follow?flex.hipYaw*1.4*followWeight:0,settling?6:8],
        ['tailFollowPitch',follow?(flex.hipPitch*1.1-flex.arch*.50)*followWeight:0,settling?6:8],
        ['tailTipYaw',follow?flex.tailFollowYaw:0,settling?4:6],
        ['tailTipPitch',follow?flex.tailFollowPitch:0,settling?4:6],
      ] as const) {
        const blend=enabled?1-Math.exp(-deltaSeconds*rate):1;
        flex[key]+=(value-flex[key])*blend;
      }
      // Interpolation between baked keys can carry a planted pad through
      // the cushion during compression. The cat root follows the support plane.
      const landingRoot = enabled && hopPhase !== undefined && hopPhase >= CAT_JUMP_TOUCHDOWN
        ? transformManager.getWorldTransform(entity).data : undefined;
      const cushionLanding = landingRoot && journey?.jump && frameState.position[1] > FLOOR_Y+.05*scale;
      if (!floorLanding && !cushionLanding && frameState.landingFeet?.length) frameState.landingFeet = [];
      const pushRoot = enabled && hopPhase !== undefined && frameState.pushFeet?.length
        ? transformManager.getWorldTransform(entity).data : undefined;
      const leap = enabled && hopPhase !== undefined && expressionTo && hopPhase > CAT_JUMP_PREPARE && hopPhase < CAT_JUMP_HIND_TOUCHDOWN
        ? catJumpBody(hopPhase, expressionFrom, expressionTo, scale, journey?.jump ? frameState.jumpArcHeight : undefined) : undefined;
      if(leap || pushRoot || landingRoot || Object.values(flex).some(value=>Math.abs(value)>1e-6)) {
        // Keep the authored paw trajectories and soles while the weighted
        // middle back, shoulders and hips bend independently above them.
        const feet=turningRig.legs.map(leg=>transformManager.getWorldTransform(leg.paw).data);
        const side:Vec3=[Math.cos(frameState.heading),0,-Math.sin(frameState.heading)];
        const forward:Vec3=[Math.sin(frameState.heading),0,Math.cos(frameState.heading)];
        // Pitch about the middle of the back, leaving the four saved paw
        // targets in world space. IK below keeps loaded toes on the support.
        let spine=transformManager.getTransform(turningRig.spine);
        if (leap) {
          const pivot = spine.translation;
          spine = spine.translate(pivot.map(v => -v) as Vec3).rotate(leap.pitch, [1,0,0])
            .translate([pivot[0], pivot[1] + leap.lift, pivot[2] + leap.forward]);
          transformManager.setTransform(turningRig.spine, spine);
        }
        const neckTarget=transformManager.getWorldTransform(turningRig.neck).translation;
        const shift:Vec3=[flex.side,flex.arch,0];
        transformManager.setTransform(turningRig.spine,spine.translate(shift));
        const parent=transformManager.getWorldTransform(turningRig.spine).data;
        // Anchor both ends of the curve; translating the root alone just bobs
        // a rigid cat. The middle skin rises between the anchored endpoints.
        const up=tailParentAxis([0,1,0],parent),lateral=tailParentAxis(side,parent),longitudinal=tailParentAxis(forward,parent);
        const counter=up.map((v,k)=>-v*flex.arch-lateral[k]*flex.side) as Vec3;
        for(const [joint,pitch,yaw,lift,roll] of [
          [turningRig.legs[0].parent,flex.chestPitch,flex.chestYaw,flex.chestLift,flex.chestRoll],
          [turningRig.legs[2].parent,flex.hipPitch,flex.hipYaw,flex.hipLift,flex.hipRoll],
        ] as const) {
          const local=transformManager.getTransform(joint),origin=local.translation;
          transformManager.setTransform(joint,local.translate(origin.map(v=>-v) as Vec3)
            .rotate(pitch,lateral).rotate(yaw,up).rotate(roll,longitudinal).translate(origin).translate(counter).translate(up.map(v=>v*lift) as Vec3)
            .translate(lateral.map(v=>v*(steppingTurn?flex.side*.6:0)) as Vec3));
        }
        if(tail) {
          const local=transformManager.getTransform(tail.joints[0]);
          transformManager.setTransform(tail.joints[0],local.translate(counter));
        }
        // Stabilize the gaze, then allow a small delayed response to the
        // chest. The neck still follows part of its translation.
        const neck=turningRig.neck,neckParent=transformManager.getWorldTransform(turningRig.legs[0].parent).data;
        const neckLocal=transformManager.getTransform(neck),neckOrigin=neckLocal.translation;
        const neckWorld=transformManager.getWorldTransform(neck).translation;
        const neckDelta=neckTarget.map((v,k)=>(v-neckWorld[k])*.85) as Vec3,neckDistance=Math.hypot(...neckDelta);
        const neckCorrection=neckDistance>1e-9?tailParentAxis(neckDelta,neckParent).map(v=>v*neckDistance/scale) as Vec3:[0,0,0] as Vec3;
        transformManager.setTransform(neck,neckLocal.translate(neckOrigin.map(v=>-v) as Vec3)
          .rotate(-flex.chestRoll,tailParentAxis(forward,neckParent))
          .rotate(-flex.chestYaw,tailParentAxis([0,1,0],neckParent))
          .rotate(-flex.chestPitch,tailParentAxis(side,neckParent))
          .rotate(flex.headPitch + (leap?.neck ?? 0),tailParentAxis(side,neckParent))
          .rotate(flex.headYaw,tailParentAxis([0,1,0],neckParent))
          .rotate(flex.headRoll,tailParentAxis(forward,neckParent)).translate(neckOrigin).translate(neckCorrection));
        for(let i=0;i<turningRig.legs.length;i++) {
          const leg=turningRig.legs[i],sole=feet[i],reach=sole.slice(12,15) as Vec3;
          if(!leg.rear) {
            const parent=transformManager.getWorldTransform(leg.parent).data;
            const slide=flex.scapula*(i===0?1:-1);
            transformManager.setTransform(leg.upper,transformManager.getTransform(leg.upper)
              .translate(tailParentAxis(forward,parent).map(v=>v*slide) as Vec3));
          }
          let pushSize: number | undefined;
          if (pushRoot) {
            const liftOff = leg.rear ? CAT_JUMP_TAKEOFF : CAT_JUMP_FORE_LIFT;
            const u = Math.max(0,Math.min(1,(hopPhase!-liftOff)/.18));
            const weight = 1-u*u*(3-2*u);
            const axes = frameState.pushSoles[i];
            const yaw = frameState.pushHeading-frameState.heading;
            const planted = worldPawPoint(pushRoot, axes ? yawPawVector(frameState.pushFeet[i],yaw) : frameState.pushFeet[i]);
            if (axes) {
              const size = Math.hypot(sole[0],sole[1],sole[2]);
              pushSize = size+(Math.hypot(axes[0],axes[1],axes[2])*scale-size)*weight;
            }
            if (axes) for (const column of [0,4]) {
              const start = column === 0 ? 0 : 3;
              const axis = worldPawVector(pushRoot,yawPawVector([axes[start],axes[start+1],axes[start+2]],yaw));
              for (let k=0;k<3;k++) sole[column+k]+=(axis[k]-sole[column+k])*weight;
            }
            for (let k=0;k<3;k++) reach[k] += (planted[k]-reach[k])*weight;
          }
          if (leap) catJumpPaw(reach, i, hopPhase!, leap, frameState.position, frameState.heading, scale);
          if (landingRoot && (!leg.rear || hopPhase! >= CAT_JUMP_HIND_TOUCHDOWN)) {
            const height = localPawPoint(landingRoot, reach)[1];
            for (let k=0;k<3;k++) reach[k] += landingRoot[4+k]*(.10-height);
            if (floorLanding || cushionLanding) {
              frameState.landingFeet ??= [];
              const contact = frameState.landingFeet[i];
              if (contact) {
                const planted = cushionLanding ? worldPawPoint(landingRoot, contact) : contact;
                for (let k=0;k<3;k++) reach[k] = planted[k];
              } else frameState.landingFeet[i] = cushionLanding ? localPawPoint(landingRoot, reach) : [...reach];
            }
          }
          placeCatPaw(transformManager, leg, reach, sole, frameState.heading, scale);
          if (pushSize !== undefined) holdPawSize(transformManager,leg,pushSize);
        }
      }
    }
    const post = journey?.scratchingPost;
    if ((post || guided) && turningRig && !posingFeet && !turning && !request.reduceMotion) {
      const phase = time / clip.duration;
      for (let i = 0; i < 2; i++) {
        const leg = turningRig.legs[i];
        const sole = transformManager.getWorldTransform(leg.paw);
        const paw = sole.translation;
        let goal: Vec3, weight: number;
        if (post) {
          // Keep the authored alternating height, and bring each pad to its side of the rope.
          const dx = paw[0]-post.center[0], dz = paw[2]-post.center[2];
          const radius = post.radius+.035*scale, d = Math.max(.001,Math.hypot(dx,dz));
          goal = [post.center[0]+radius*dx/d, Math.min(post.top,paw[1]), post.center[2]+radius*dz/d];
          weight = Math.max(0, Math.min(1,(phase-.07)/.15,(.94-phase)/.16));
        } else if (guided && (guided.pin || guided.strike && guided.paw === i)) {
          const side = guided.pin ? (i ? 1 : -1)*.086*scale : 0;
          const point = guided.pin ? guided.target : guided.strike!;
          goal = [point[0] + side * Math.cos(frameState.heading), point[1], point[2] - side * Math.sin(frameState.heading)];
          weight = guided.pin ? Math.min(1,(guided.still-.38)*7) : Math.sin(Math.PI*(1-guided.swat/.46));
        } else continue;
        if (weight > 0) placeCatPaw(transformManager,leg,paw.map((v,k)=>v+(goal[k]-v)*weight) as Vec3,sole.data,frameState.heading,scale);
      }
    }
    const looseToy=floorToy?.value;
    const floorTarget = looseToy && looseToy.instanceId === request.travel?.playTargetId
      ? { ...looseToy, position: localPoint(looseToy.position) } : undefined;
    const pawTarget = request.travel?.plantPlay ? localTarget(plantLeaf?.value) : request.travel?.treePlay ? localTarget(hangingBall?.value) : request.travel?.lampTouch ?? floorTarget?.position;
    const targetRadius=floorTarget?.radius ?? request.travel?.pawTargetRadius ?? 0;
    if(frameState.playId!==request.id || time<frameState.playTime || segment.name!=='batToy')frameState.playTargets=[null,null];
    frameState.playId=request.id;frameState.playTime=time;
    if (segment.name === 'batToy' && !posingFeet && turnPhase===undefined && !request.reduceMotion) {
      const phase = time / clip.duration;
      for (let i = 0; i < frontLegs.length; i++) {
        const leg = frontLegs[i];
        const swat=pawReachWeight(phase,i);
        if(swat<=0){frameState.playTargets[i]=null;continue;}
        if(!pawTarget && !frameState.playTargets[i])continue;
        const shoulder = transformManager.getWorldTransform(leg.upper).translation;
        const elbow = transformManager.getWorldTransform(leg.lower).translation;
        const paw = transformManager.getWorldTransform(leg.paw).translation;
        // Commit each swat to a surface point. A moving toy can escape the
        // paw; the arm must not chase it during recovery.
        // The shoulder is still travelling at the start of a perched swat.
        // Lock the leaf point, then solve the bent foreleg from its current pose.
        const contact=frameState.playTargets[i] ?? (tip || pawSurfaceTarget(shoulder,elbow,paw,pawTarget!,targetRadius,scale));
        frameState.playTargets[i]=contact;
        const reach = paw.map((v, k) => v + (contact[k] - v) * swat) as Vec3;
        const sole=transformManager.getWorldTransform(leg.paw).data;
        const desiredElbow = reachingElbow(shoulder, elbow, paw, reach, frameState.heading);
        const upperAim = limbAim(elbow.map((v, k) => v - shoulder[k]) as Vec3, desiredElbow.map((v, k) => v - shoulder[k]) as Vec3);
        const upperLocal = transformManager.getTransform(leg.upper), origin = upperLocal.translation;
        transformManager.setTransform(leg.upper, upperLocal.translate(origin.map(v => -v) as Vec3)
          .rotate(upperAim.angle, tailParentAxis(upperAim.axis, transformManager.getWorldTransform(leg.parent).data)).translate(origin));
        const movedElbow = transformManager.getWorldTransform(leg.lower).translation;
        const movedPaw = transformManager.getWorldTransform(leg.paw).translation;
        const lowerAim = limbAim(movedPaw.map((v, k) => v - movedElbow[k]) as Vec3, reach.map((v, k) => v - movedElbow[k]) as Vec3);
        const lowerLocal = transformManager.getTransform(leg.lower), lowerOrigin = lowerLocal.translation;
        transformManager.setTransform(leg.lower, lowerLocal.translate(lowerOrigin.map(v => -v) as Vec3)
          .rotate(lowerAim.angle, tailParentAxis(lowerAim.axis, transformManager.getWorldTransform(leg.upper).data)).translate(lowerOrigin));
        // Keep the authored wrist curl as the arm reaches, instead of letting
        // the two IK rotations roll the pad sideways through the object.
        for(const column of [4,0]) {
          const current=transformManager.getWorldTransform(leg.paw).data;
          const aim=limbAim([current[column],current[column+1],current[column+2]],[sole[column],sole[column+1],sole[column+2]]);
          const local=transformManager.getTransform(leg.paw),pivot=local.translation;
          transformManager.setTransform(leg.paw,local.translate(pivot.map(v=>-v) as Vec3)
            .rotate(aim.angle,tailParentAxis(aim.axis,transformManager.getWorldTransform(leg.lower).data)).translate(pivot));
        }
      }
    }
    if(request.reduceMotion){frameState.restExpressionWeight=0;frameState.attentionYaw=0;frameState.attentionPitch=0;frameState.earYaw=0;frameState.earPitch=[0,0];frameState.travelHead=0;frameState.tailTurnRate=0;frameState.tailYaw=[0,0,0,0];frameState.tailPitch=[0,0,0,0];}
    if(!request.reduceMotion && turningRig) {
      const travelBlend=1-Math.exp(-deltaSeconds*10);
      const travelGaze=walking&&!steppingTurn&&!crawling&&gazeAhead
        ? catTravelGaze(frameState.position,frameState.heading,gazeAhead,scale) : 0;
      frameState.travelHead+=(travelGaze-frameState.travelHead)*travelBlend;
      const headingRate=deltaSeconds>0?Math.atan2(Math.sin(frameState.heading-previousHeading),Math.cos(frameState.heading-previousHeading))/deltaSeconds:frameState.tailTurnRate;
      frameState.tailTurnRate+=(Math.max(-4,Math.min(4,headingRate))-frameState.tailTurnRate)*travelBlend;
      // Let the final stride settle before idle gestures take over.
      frameState.restExpressionWeight+=((resting?1:0)-frameState.restExpressionWeight)*(1-Math.exp(-deltaSeconds*6));
      const rest=catRestExpression(frameState.expressionTime,frameState.elapsed);
      const idleExpressionWeight=resting||walking&&(!posingFeet||launching&&!frameState.launchFromLanding)&&!crawling?frameState.restExpressionWeight:0;
      const cycle=Math.floor(frameState.expressionTime/7.3);
      const food = !journey && (segment.name === 'sad' || resting) ? request.bowlTarget : undefined;
      if (resting && !food && cycle !== frameState.lookCycle) {
        frameState.lookCycle=cycle;
        const choices:Vec3[]=[];
        for(const object of request.world?.objects ?? []) {
          if(!object.movable && !/plant|window|yarn|ball|toy-/i.test(object.modelId))continue;
          const dx=object.position[0]-frameState.position[0],dz=object.position[2]-frameState.position[2];
          const angle=Math.atan2(Math.sin(Math.atan2(dx,dz)-frameState.heading),Math.cos(Math.atan2(dx,dz)-frameState.heading));
          if(Math.hypot(dx,dz)<.4*scale || Math.abs(angle)>.7)continue;
          choices.push([object.position[0],Math.min(object.max[1],object.position[1]+.7*scale),object.position[2]]);
        }
        frameState.lookTarget=choices.length?choices[cycle%choices.length]:undefined;
      }
      const perch = journey?.voluntaryPerch;
      const perchWeight = perch && !posingFeet
        ? hopPhase !== undefined ? Math.max(0, 1 - hopPhase / .24)
          : Math.max(0, Math.min(1, (frameState.elapsed - frameState.routeDuration + .48) / .32)) : 0;
      const watchingToy = journey?.watchToy && !posingFeet && floorTarget;
      const trackingWeight = watchingToy ? walking ? .52 : segment.name === 'batToy' ? .44 : 1 : 0;
      const watchedLeaf = journey?.watchingWindow ? localTarget(windowLeaf?.value)
        : journey?.plantPlay && !walking ? localTarget(plantLeaf?.value) : journey?.lampTouch;
      const target = guided?.target ?? watchedLeaf ?? (watchingToy ? floorTarget.position : perchWeight ? perch : food ?? frameState.lookTarget);
      const gazeWeight = guided || watchedLeaf ? 1 : trackingWeight || perchWeight || (resting || food ? rest.look : 0);
      const head=transformManager.getWorldTransform(turningRig.head);
      const angle=target?Math.atan2(target[0]-head.translation[0],target[2]-head.translation[2])-frameState.heading:0;
      const noticeTarget=request.commandAttention?.target;
      const noticeAngle=noticeTarget?Math.atan2(noticeTarget[0]-head.translation[0],noticeTarget[2]-head.translation[2])-frameState.heading:0;
      const noticePitch=noticeTarget?-Math.atan2(noticeTarget[1]-head.translation[1],Math.max(.1*scale,Math.hypot(noticeTarget[0]-head.translation[0],noticeTarget[2]-head.translation[2]))):0;
      const notice=catCommandResponse(frameState.noticeTime,Math.atan2(Math.sin(noticeAngle),Math.cos(noticeAngle)),noticePitch);
      // Airborne balance, contact performances and supported turns own the
      // head. Ears can acknowledge a queued tap without disturbing those poses.
      const noticeHead=!posingFeet && !crawling && (resting || walking || hopPhase!==undefined && hopPhase>=CAT_LANDING_WALK_PHASE);
      const yawLimit = guided ? .67 : watchedLeaf || watchingToy || food ? .38 : .16;
      const pitchLimit = guided ? .44 : watchedLeaf || watchingToy || food || perchWeight ? .24 : .07;
      const gazeYaw = Math.atan2(Math.sin(angle), Math.cos(angle));
      const gazePitch = target ? -Math.atan2(target[1] - (perchWeight ? frameState.position[1] : head.translation[1]),
        Math.hypot(target[0] - head.translation[0], target[2] - head.translation[2])) : 0;
      const acknowledge = noticeHead && notice.look > 0;
      const inviting = petClip && !stroke?.zone;
      const yaw = inviting ? .56 : acknowledge ? notice.yaw : Math.max(-yawLimit, Math.min(yawLimit, gazeYaw)) * gazeWeight;
      const pitch = inviting ? -.14 : acknowledge ? notice.pitch : Math.max(-pitchLimit, Math.min(pitchLimit, gazePitch)) * gazeWeight;
      const blend=1-Math.exp(-deltaSeconds*(stroke ? 9 : journey?.watchToy ? 7 : watchedLeaf ? 3.5 : noticeHead&&frameState.noticeTime<1.6?8:resting?7:35));
      frameState.attentionYaw+=(yaw-frameState.attentionYaw)*blend;
      frameState.attentionPitch+=(pitch-frameState.attentionPitch)*blend;
      const jump=jumpPose!==undefined&&expressionTo?catJumpExpression(jumpPose,expressionFrom,expressionTo,scale):undefined;
      const side:Vec3=[Math.cos(frameState.heading),0,-Math.sin(frameState.heading)];
      // Supported turns already capture the rendered head's initial yaw.
      // Applying the attention yaw again would double that first pose.
      for(const [angle,axis]of [[steppingTurn ? 0 : frameState.travelHead + (posingFeet ? 0 : frameState.attentionYaw),[0,1,0]],
        [frameState.attentionPitch+(jump?.headPitch??0),side],
        [rest.tilt*idleExpressionWeight,[Math.sin(frameState.heading),0,Math.cos(frameState.heading)]]] as [number,Vec3][]) {
        if(Math.abs(angle)<1e-5)continue;
        const local=transformManager.getTransform(turningRig.head),origin=local.translation;
        transformManager.setTransform(turningRig.head,local.translate(origin.map(v=>-v) as Vec3)
          .rotate(angle,tailParentAxis(axis,transformManager.getWorldTransform(turningRig.neck).data)).translate(origin));
      }
      const reaction=catEarReaction(frameState.expressionTime,target?Math.atan2(Math.sin(angle),Math.cos(angle)):0,
        steppingTurn?Math.max(-.22,Math.min(.22,frameState.turnAngle))*(1-(turnPhase??1)):travelGaze*.45,
        walking?frameState.gaitSpeed:0,resting || !!food);
      const earBlend=1-Math.exp(-deltaSeconds*14);
      frameState.earYaw+=(Math.max(-.35,Math.min(.35,reaction.yaw+notice.earYaw+(watchedLeaf ? .35*gazeYaw : 0)))-frameState.earYaw)*earBlend;
      for(let i=0;i<ears.length;i++) {
        // Fold only the ear under the finger. Use the existing time-based
        // damping on release so brushing past it never snaps the pose.
        const fold = stroke?.ear === i ? .31 : 0;
        frameState.earPitch[i]+=((i?reaction.right:reaction.left)+fold-notice.earLift-frameState.earPitch[i])*earBlend;
        const joint=ears[i];
        for(const [angle,axis]of [[frameState.earYaw,[0,1,0]],[frameState.earPitch[i],side]] as [number,Vec3][]) {
          if(Math.abs(angle)<1e-5)continue;
          const local=transformManager.getTransform(joint),origin=local.translation;
          transformManager.setTransform(joint,local.translate(origin.map(v=>-v) as Vec3)
            .rotate(angle,tailParentAxis(axis,transformManager.getWorldTransform(turningRig.head).data)).translate(origin));
        }
      }
      const tailMotion=catTravelTail(frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset,
        walking&&!crawling?frameState.gaitSpeed:0,walking?frameState.tailTurnRate:0);
      for(let i=0;i<4;i++) {
        const tailBlend=1-Math.exp(-deltaSeconds*(settling?6-i:10));
        frameState.tailYaw[i]+=(tailMotion.yaw[i]-frameState.tailYaw[i])*tailBlend;
        frameState.tailPitch[i]+=(tailMotion.pitch[i]-frameState.tailPitch[i])*tailBlend;
      }
      if(tail)for(const [index,angle,axis]of [
        ...frameState.tailYaw.map((angle,index)=>[index,angle,[0,1,0]]),
        ...frameState.tailPitch.map((angle,index)=>[index,angle,side]),
        [0,frameState.spinePose.tailFollowYaw,[0,1,0]],
        [0,frameState.spinePose.tailFollowPitch,side],
        [2,frameState.spinePose.tailTipYaw*.65,[0,1,0]],
        [3,frameState.spinePose.tailTipYaw*.35,[0,1,0]],
        [2,frameState.spinePose.tailTipPitch*.65,side],
        [3,frameState.spinePose.tailTipPitch*.35,side],
        [0,jump?.tailBase??0,side],[2,jump?.tailTip??(rest.tailTip*idleExpressionWeight),jump?side:[0,1,0]],
        [3,jump?.tailCurl??0,side],
      ] as [number,number,Vec3][]) {
        if(Math.abs(angle)<1e-5)continue;
        const joint=tail.joints[index],parent=index?tail.joints[index-1]:tail.parent;
        const local=transformManager.getTransform(joint),origin=local.translation;
        transformManager.setTransform(joint,local.translate(origin.map(v=>-v) as Vec3)
          .rotate(angle,tailParentAxis(axis,transformManager.getWorldTransform(parent).data)).translate(origin));
      }
    }
    if(frameState.recoveryTime<.18 && !request.reduceMotion) {
      if(frameState.recoveryPose.length) {
        frameState.recoveryOffsets=recoveryJoints.map((joint,i)=>catPoseCorrection(frameState.recoveryPose[i],transformManager.getTransform(joint).data));
        frameState.recoveryPose=[];
      }
      frameState.recoveryTime=Math.min(.18,frameState.recoveryTime+deltaSeconds);
      const t=frameState.recoveryTime/.18,weight=1-t*t*(3-2*t);
      for(let i=0;i<recoveryJoints.length;i++) {
        const joint=recoveryJoints[i],correction=frameState.recoveryOffsets[i];
        if(!correction)continue;
        const local=transformManager.getTransform(joint),origin=local.translation;
        transformManager.setTransform(joint,local.translate(origin.map(v=>-v) as Vec3)
          .rotate(correction.angle*weight,correction.axis)
          .translate(origin.map((v,k)=>v+correction.offset[k]*weight) as Vec3));
      }
    }
    if (nap && napPose && turningRig) {
      const root = transform.data;
      for (let i=0;i<turningRig.legs.length;i++) {
        const leg = turningRig.legs[i];
        const upright = frameState.napUpright[i], tucked = frameState.napTucked[i];
        const paw = seatNapPaw(upright,tucked,napPose,nap.curl,i);
        const sole = transformManager.getWorldTransform(leg.paw).data;
        for (const column of [0,4]) {
          const j = column===0 ? 0 : 3;
          const axis = [0,1,2].map(k=>upright.axes[j+k]+(tucked.axes[j+k]-upright.axes[j+k])*paw.rotation) as Vec3;
          const worldAxis = worldPawVector(root,axis);
          for (let k=0;k<3;k++) sole[column+k]=worldAxis[k];
        }
        placeCatPaw(transformManager,leg,worldPawPoint(root,paw.position),sole,frameState.heading,scale);
        const a = Math.hypot(upright.axes[0],upright.axes[1],upright.axes[2]);
        const b = Math.hypot(tucked.axes[0],tucked.axes[1],tucked.axes[2]);
        holdPawSize(transformManager,leg,(a+(b-a)*paw.rotation)*scale);
      }
    }
    if (turningRig && frameState.stopFeet?.length) {
      frameState.stopTime += deltaSeconds;
      const seatRoot = seatRest ? transformManager.getWorldTransform(entity).data : undefined;
      for (let i=0; i<turningRig.legs.length; i++) {
        const foot = frameState.stopFeet[i], { yaw, turn, delay, seatAnchor } = foot;
        const t = Math.max(0, Math.min(1, (frameState.stopTime-delay)/.20));
        if (!seatAnchor && t >= 1 && frameState.blend >= 1 && frameState.recoveryTime >= .18) continue;
        const leg = turningRig.legs[i], sole = transformManager.getWorldTransform(leg.paw).data;
        // The incoming pose already includes the cushion width and rocking motion.
        const from = seatRoot && seatAnchor ? worldPawPoint(seatRoot, seatAnchor) : foot.from;
        const aligned = journey?.bowlApproach && frameState.blend >= 1;
        let to: Vec3 = seatAnchor || aligned ? [sole[12],sole[13]-(aligned ? frameState.supportLift : 0),sole[14]] : foot.to;
        if (seatRoot && seatAnchor) {
          if (!foot.seatTarget && t>=.8) {
            const target = localPawPoint(seatRoot,to);
            target[1] = .10;
            foot.seatTarget = target;
            frameState.stopFeet[i] = foot;
          }
          if (foot.seatTarget) to = worldPawPoint(seatRoot,foot.seatTarget);
        }
        // Lift before travelling, then put the pad down at its resting spot.
        const slide = Math.max(0, Math.min(1, (t-.16)/.68));
        const forward = slide*slide*(3-2*slide);
        const padTravel = Math.hypot(to[0]-from[0],to[2]-from[2]) + .14*scale*Math.abs(turn);
        const lift = Math.min(.08*scale, .35*padTravel);
        const reach: Vec3 = [from[0]+(to[0]-from[0])*forward,
          from[1]+(to[1]-from[1])*t*t*(3-2*t)+lift*Math.sin(Math.PI*t)**2+(seatAnchor ? 0 : frameState.supportLift),
          from[2]+(to[2]-from[2])*forward];
        if (Math.hypot(sole[12]-reach[0],sole[13]-reach[1],sole[14]-reach[2]) > .00001*scale)
          placeCatPaw(transformManager, leg, reach, sole, frameState.heading, scale);
        const twist = yaw + turn*forward - Math.atan2(-sole[2], sole[0]);
        turnCatPaw(transformManager, leg, Math.atan2(Math.sin(twist), Math.cos(twist)));
      }
      if (!seatRest && frameState.stopTime >= .35) frameState.stopFeet = [];
    }
    // Measure the final paw targets, including the two settling steps.
    // Moving the body by the mean keeps the leg bends balanced at an edge.
    if (separatePads && turningRig) {
      const lifts = turningRig.legs.map(leg => rugPawLift(frameState.position[1],
        transformManager.getWorldTransform(leg.paw).translation, request.rugSurfaces, scale, true));
      const lift = lifts.reduce((sum, height) => sum + height, 0) / lifts.length;
      if (lift > 0) {
        frameState.pawLifts = lifts;
        frameState.supportLift = lift;
        transformManager.setTransform(entity, transform.translate([0, lift, 0]));
        renderedPosition = [frameState.position[0], frameState.position[1] + lift, frameState.position[2]];
        for (const [i, leg] of turningRig.legs.entries()) {
          const offset = lifts[i] - lift;
          if (Math.abs(offset) < .001 * scale) continue;
          const sole = transformManager.getWorldTransform(leg.paw);
          const [x, y, z] = sole.translation;
          placeCatPaw(transformManager, leg, [x, y + offset, z], sole.data, frameState.heading, scale);
        }
      }
    }
    if (pressure && request.world && turningRig && !request.reduceMotion && (pressure.value || frameState.position[1] > FLOOR_Y + .05)) {
      const pads = turningRig.legs.map(leg => transformManager.getWorldTransform(leg.paw).translation);
      const rearLoad = hopPhase !== undefined && hopPhase >= CAT_JUMP_TOUCHDOWN
        ? Math.min(1, (hopPhase - CAT_JUMP_TOUCHDOWN) / (CAT_JUMP_HIND_TOUCHDOWN - CAT_JUMP_TOUCHDOWN)) : 1;
      const seat = seatPressure(pressure.value, request.world.objects, frameState.position, pads, deltaSeconds, rearLoad);
      pressure.value = seat?.motion;
      if (seat?.lift) {
        transformManager.setTransform(entity, transform.translate([0, seat.lift, 0]));
        renderedPosition = [frameState.position[0], frameState.position[1] + seat.lift, frameState.position[2]];
        for (const [i, leg] of turningRig.legs.entries()) {
          const dy = seat.offsets[i] - seat.lift;
          if (Math.abs(dy) < .001 * scale || pads[i][1] > frameState.position[1] + .18 * scale) continue;
          const sole = transformManager.getWorldTransform(leg.paw);
          const [x, y, z] = sole.translation;
          placeCatPaw(transformManager, leg, [x, y + dy, z], sole.data, frameState.heading, scale);
        }
      }
    }
    if (turningRig && selectedClip === 'eating' && journey?.bowlScale && journey.targetPosition && !request.reduceMotion) {
      const bowl = journey.targetPosition;
      const distance = Math.hypot(bowl[0] - renderedPosition[0], bowl[2] - renderedPosition[2]);
      const pose = bowlMealPose(time / clip.duration, journey.bowlScale / scale, distance / scale,
        (bowl[1] - renderedPosition[1]) / scale, frameState.heading);
      applyBowlMeal(transformManager, turningRig.legs[0].parent, turningRig.neck, turningRig.head, frameState.heading, pose);
    }
    if (tail && request.world) {
      const points = tail.joints.map(joint => transformManager.getWorldTransform(joint).translation);
      const bathroom = journey?.bathroom;
      const contactWorld = bathroom && ['enter', 'wash', 'use', 'exit'].includes(bathroom.phase)
        ? { ...request.world, objects: request.world.objects.filter(object => object.instanceId !== bathroom.instanceId) } : request.world;
      const body = turningRig ? {
        pelvis: transformManager.getWorldTransform(turningRig.legs[2].parent).translation,
        chest: transformManager.getWorldTransform(turningRig.legs[0].parent).translation,
        radius: .40 * contactWorld.catScale,
      } : undefined;
      frameState.tailContact = resolveTailContact(points, contactWorld, frameState.tailContact, deltaSeconds, body);
      if (frameState.tailContact.angle > .001) {
        for (let index = 0; index < 3; index++) {
          const joint = tail.joints[index], parent = index ? tail.joints[index - 1] : tail.parent;
          const local = transformManager.getTransform(joint), origin = local.translation;
          const axis = tailParentAxis(frameState.tailContact.axis, transformManager.getWorldTransform(parent).data);
          transformManager.setTransform(joint, local.translate(origin.map(v => -v) as Vec3)
            .rotate(tailJointAngle(frameState.tailContact.angle, index), axis).translate(origin));
        }
      }
    }
    if (pawPositions) pawPositions.value = !request.reduceMotion
      ? frontLegs.map(leg => scenePoint(transformManager.getWorldTransform(leg.paw).translation)) : [];
    if (propGroups) {
      // Keep every contributing clip's props until the last frame of its
      // fade, including when a second transition interrupts the first.
      let mask = propGroups.byClip[clip.index] ?? 0;
      if (frameState.blendApplied < 1 || pivotFromBow) {
        mask |= propGroups.byClip[frameState.previous] ?? 0;
        for (const fade of frameState.interruptedFades) mask |= propGroups.byClip[fade.clip] ?? 0;
      }
      // A freshly added asset starts with all its renderables attached.
      let before = frameState.ready ? frameState.propMask : -1;
      if (request.travel?.hideEatingProps) {
        mask &= ~propGroups.meal;
        // Filament can attach the whole asset after the first idle frame.
        // Recheck the embedded bowl once before its slide-in starts.
        if (newCommand && clipName === 'eating') before |= propGroups.meal;
      }
      if (before !== mask) drawCatProps(scene, propGroups, before, mask);
      frameState.propMask = mask;
    }
    animator.updateBoneMatrices();
    frameState.report += deltaSeconds;
    if (request.world && frameState.report >= .05) {
      frameState.report = 0;
      const point = catScreenPoint(renderedPosition, request.world);
      // Navigation and arrival use the logical route height, independently of
      // the small rendering correction for a rug's thickness.
      const skull = turningRig ? transformManager.getWorldTransform(turningRig.head).translation : undefined;
      const crown = skull ? projectWorld([skull[0], skull[1] + CAT_CROWN_HEIGHT * request.world.catScale, skull[2]], request.world.width) : undefined;
      if (petting && stroke && turningRig && skull && !turning) {
        const width = request.world.width;
        const face: Vec3 = [skull[0], skull[1] + .21 * scale, skull[2]];
        petting.areas.value = {
          head: projectWorld(face, width),
          ears: ears.map(ear => {
            const joint = transformManager.getWorldTransform(ear).data;
            // Local +Y follows the bone from its pivot toward the tip.
            return projectWorld([joint[12]+.13*joint[4], joint[13]+.13*joint[5], joint[14]+.13*joint[6]], width);
          }),
          chest: projectWorld(transformManager.getWorldTransform(turningRig.legs[0].parent).translation, width),
          hips: projectWorld(transformManager.getWorldTransform(turningRig.legs[2].parent).translation, width),
          unit: width * scale / ROOM_SPAN,
        };
      }
      notify('position', [point.x, point.y, ...frameState.position, frameState.elapsed, request.id, ...(crown ? [crown.x, crown.y] : []), ...(crown && clipName === 'playPounce' ? [time / clip.duration] : [])]);
    }
    if (positionValue)
      positionValue.value = scenePoint(renderedPosition);
    restorePresentation();
    if (!frameState.ready) {
      frameState.ready = true;
      notify('ready', 0);
    }
    // A blocked approach can end side-on. Keep the supported pivot in the
    // approach step so the close-up always starts with the cat facing the food.
    const atBowl = journey?.bowlApproach && arrivedWalk && !request.reduceMotion;
    if (atBowl && bowlPivot && !frameState.stopFeet.length && !frameState.roomComplete) {
      frameState.turnFrom = frameState.heading;
      frameState.turnAngle = bowlPivot;
      frameState.turnDuration = catTurnDuration(bowlPivot);
      frameState.turnElapsed = frameState.turnOverlap = 0;
      frameState.turnFeet = [];
      frameState.turnNeutral = [];
      frameState.launchStarted = false;
    }
    const landingAtBowl = atBowl && (turning || bowlPivot !== 0 || frameState.stopFeet.length > 0);
    if (request.activityKey && request.travel?.awaitCompletion && !frameState.roomComplete && !landingAtBowl
      && (frameState.elapsed >= (request.reduceMotion ? .6 : frameState.routeDuration)
        || !request.reduceMotion && request.travel.jump && request.travel.walkAfterLanding && frameState.jumpPhase >= CAT_LANDING_WALK_PHASE)
      && hasNativeArrived(frameState.position, request.travel.path[request.travel.path.length - 1])) {
      frameState.roomComplete = true;
      notify('roomComplete', { key: request.activityKey, position: [frameState.position[0], frameState.position[1], frameState.position[2]],
        toy: request.travel.playTargetId ? floorTarget : undefined,
        motion:request.travel.through&&!request.reduceMotion ? {
          speed:!frameState.routeLegs.length && frameState.routeCost>0 ? frameState.routeEndRate*frameState.routeCost/((frameState.routePaces[frameState.routePaces.length-1]??1)*scale) : frameState.gaitSpeed,phase:frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset,
          gait:frameState.gait,tailYaw:frameState.tailYaw.map(v=>v),tailPitch:frameState.tailPitch.map(v=>v),
          spinePose:{...frameState.spinePose},
        } : undefined });
    }
    state.value = frameState;
  }, [viewport, deferredIdle, alternate, replan, passageMap, trafficLanes, apartmentOffset, windowLeaf, petting, featherTouch, featherPosition, animationTimeValue, animator, clips, command, ears, propGroups, scene, entity, frontLegs, hangingBall, floorToy, initialPosition, notify, pawPositions, plantLeaf, positionValue, pressure, rockingMotion, recoveryJoints, state, supportingPaws, tail, transformManager, turningRig]);
  RenderCallbackContext.useRenderCallback(render, [render]);
  return null;
}
