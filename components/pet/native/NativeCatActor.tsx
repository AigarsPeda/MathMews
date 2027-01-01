import { trailDoorAhead, arcPoint, departureArc, flightBlocked, catPassage, catRunPassage, catTrailDetour, clearsMovedResident, landingReservations, movingDetourSearch, enteringTrailDoor, nearTrailDoor, residentsAt, trailConflict, trailMeeting, TRAIL_LOOKAHEAD, TRAIL_PATIENCE, type CatPassage } from '@/utils/native-cat-traffic';
import { catFloorRoute, catPassageMap, type Floor } from '@/utils/household';
import { actorInView, crossingLift, hairpinLift, type RoomViewport } from '@/utils/native-room-camera';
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
import { catDelayedApproach, catPacedPath, catWalkTiming, catCurveStride, catLiftFirstCarry, catJumpPosePhase, catJumpPoint, catJumpAim, catJumpEffort, CAT_JUMP_PREPARE, catMotionSample, catMotionTiming, CAT_LANDING_WALK_PHASE, CAT_JUMP_TAKEOFF, CAT_JUMP_TOUCHDOWN, CAT_JUMP_HIND_TOUCHDOWN, catPathFromPosition, catPathCosts, catPathPoint, catTravelProgress, catWalkExitRate, type CatTravelMotion, type CatMotionLeg } from '@/utils/native-cat-locomotion';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { RenderCallbackContext, useAnimator, useFilamentContext, useModel, type FilamentModel } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { resolveCatSkinId } from '@/constants/cat-skins';
import { FLOOR_Y, ROOM_SPAN, ROOM_VIEW_HEADING, isFree, nearestFree, findCatRoomRoute, pathLength, movingCatRoute, catScreenPoint, projectWorld, hasNativeArrived, type NativeRoomWorld, type NativeTravel, type Vec3 } from '@/utils/native-room-world';
import type { PetPlaybackState } from '@/pet-display/types';
import { CAT_ANIMATION_CLIPS } from '@/constants/cat-animation-clips';
import { resolveTailContact, steerTailAtWall, tailJointAngle, tailParentAxis, wallSafePaw, type TailContact } from '@/utils/native-cat-contact';
import { isCatFeederDecorationId } from '@/constants/cat-supplies-decorations';
import { pawGripWeight, pawReachWeight, pawSurfaceTarget, type PawObjectTarget } from '@/utils/native-paw-contact';
import { limbAim, reachingElbow } from '@/utils/native-hanging-toy';
import { buildRugSurfaces, rugPawLift } from '@/utils/native-ground-support';
import { catTurnDuration, catTurnPaw, catTurnPawOrientation, catTurnPose, turnTravel } from '@/utils/native-cat-turn';
import { CAT_GAITS, CAT_GALLOP_SPEED, catGallopAirborne, catGallopLift, catGallopPaw, catSprintPaw, catSprintPhase, catGallopPhase, catGallopReach, catGallopStroke, catSpeedGait, matchCatGaitPhase, catGaitContact, catGaitSwing, catWalkSwingOffset, type CatGait } from '@/utils/native-cat-gaits';
import { catLaunchBlend, catLaunchPaw, catLaunchSpine, catLaunchStep, catRepositionPaw, catRunningCrawlOffset, catRunningCrawlPhase } from '@/utils/native-cat-walk-launch';
import { catAttentionTarget, catPropReaction, catTrailFinish, catCommandResponse, type CatCommandAttention, catEarReaction, catJumpExpression, catRestExpression, catTravelTail, catTravelGaze } from '@/utils/native-cat-expression';
import { holdPawSize, localPawPoint, localSoleAxes, placeCatPaw, turnCatPaw, worldPawPoint, worldPawVector, yawPawVector } from '@/utils/native-cat-paw-placement';
import { seatNapPose, seatNapPaw, type NapFoot } from '@/utils/native-cat-seat-nap';
import { catPoseCorrection } from '@/utils/native-cat-pose-recovery';
import { CAT_JUMP_FORE_LIFT, catFloorStridePaw, catJumpBody, catJumpPaw } from '@/utils/native-cat-jump';
import { catSpinePose, catWalkHead } from '@/utils/native-cat-spine';
import { catSkidDemand, skidPawTravel, skidPush, skidScrabble, stepCatSkid, type SkidContact, type CatSkid } from '@/utils/native-cat-skid';
import { startCatStop, stepCatStop, type StopPaw, type StopRoot } from '@/utils/native-cat-stop';
import type { Cord } from '@/utils/cat-sensorimotor';
import type { CatBody } from '@/utils/cat-body-dynamics';
import { bindCatMuscles, simulateCatMuscles } from '@/utils/native-cat-muscles';
import { catFlightPoint, type CatLaunch } from '@/utils/cat-takeoff';
import { METRES_PER_RIG_UNIT, type ChainState } from '@/utils/cat-muscle-dynamics';
import { useModelShadows } from './use-model-shadows';
// A shared array is a proxy. Republishing thousands of its nested proxies
// at launch or sending them to JS at every crossing can block the renderer.
// Transfer the immutable samples in bulk, preserving both end points for
// commands that only check for arrival. Decode only on a new command.
function packTrail<T extends { path: Vec3[]; legs?: CatMotionLeg[] }>(route: T) {
  const { path, legs, ...rest } = route;
  // A continuous floor run uses the same samples for the route and
  // its only leg. Transfer them once and share them on the renderer.
  const shared = legs?.length === 1 && path === legs[0].path;
  return { ...rest, path: [path[0], path[path.length - 1]],
    packed: JSON.stringify(shared ? legs : { path, legs }) };
}

function unpackTrail(packed: string) {
  'worklet';
  const route = JSON.parse(packed);
  return Array.isArray(route) ? { path: route[0].path, legs: route } : route;
}

function cacheLegCosts(legs: CatMotionLeg[]) {
  'worklet';
  if (legs.length === 1 && legs[0].costs) return legs;
  return legs.map(leg => leg.kind === 'walk' && leg.path.length > 12 && !leg.costs
    ? { ...leg, costs: catPathCosts(leg.path, leg.paces) } : leg);
}

// Keep the normal step timing when sidestepping a passing resident.
// For a reversal into a clear run, quicken the diagonal steps together.
// Match the planned pace so that a tight approach doesn't rush straight
// into a second stop. Use the same timing for prediction and playback.
function detourTurnDuration(angle: number, legs?: CatMotionLeg[]) {
  'worklet';
  if (Math.abs(angle) <= .35) return 0;
  const duration = catTurnDuration(angle);
  const first = legs?.[0];
  if (first?.kind !== 'walk' || !first.trailLength || first.duration <= 0 ||
      first.animation || first.supportId || Math.abs(first.path[0][1] - FLOOR_Y) >= .01)
    return duration;
  // Only a jump needs the entire run-up. A floor detour can rejoin
  // the original stroke at speed even when it slows much farther on.
  const quicken = legs?.[1]?.kind === 'hop'
    ? catLaunchBlend((Math.abs(angle) - Math.PI / 2) / (Math.PI / 3)) * catLaunchBlend((first.trailLength / first.duration - 1) / .3)
    : catLaunchBlend((Math.abs(angle) - .55) / .85);
  // On a floor-only diversion use the same quick diagonal steps as
  // a reversal. Keep the longer preparation for a subsequent jump.
  if (legs?.length === 1) return duration * (1 - .32 * quicken);
  const reverse = catLaunchBlend((Math.abs(angle) - 2.36) / .56);
  return duration * (1 - (.12 + .20*reverse) * quicken);
}

// Slow only ground travel whose completion follows the actor. Preserve
// turns, scripted actions and the physical clock across a mid-frame takeoff.
function catTravelDelta(dt: number, travel: NativeTravel | undefined, frame: {
  elapsed: number; routeDuration: number; routePath: Vec3[]; routeLegs: CatMotionLeg[]; body?: CatBody; sprintReserve?: number;
}, fixed: boolean) {
  'worklet';
  // A burst can recover some of the lost pace, never exceed the plan.
  const pace = Math.min(1, (frame.body?.pace ?? 1) + (frame.sprintReserve ?? 0));
  if (pace>=1 || fixed || !travel?.awaitCompletion || travel.jump || travel.bed || travel.bathroom
    || travel.brushSide!==undefined || frame.elapsed>=frame.routeDuration) return dt;
  if (!frame.routeLegs.length) return frame.routePath.length>1 ? dt*pace : dt;
  const sample=catMotionTiming(frame.routeLegs,frame.elapsed);
  if (sample.turning || sample.leg.kind!=='walk' || sample.leg.animation) return dt;
  const remaining=sample.actionDuration-sample.actionTime;
  // Match the horizontal flight speed by the start of the final push.
  const push=frame.routeLegs[sample.index+1]?.runningPush;
  const weight=push ? Math.min(1,Math.max(0,(remaining-push)/.32)) : 1;
  const rate=1-(1-pace)*weight*weight*(3-2*weight);
  return dt-Math.min(remaining/rate,dt)*(1-rate);
}

// A short acceleration and braking ramp avoids a velocity spike in the
// middle of a fast step while keeping both endpoints stationary.
function gatheringSwing(progress:number) {
  'worklet';
  const t=Math.max(0,Math.min(1,progress)), ramp=.18;
  const edge=Math.min(t,1-t);
  const distance=edge<ramp ? edge*edge/(2*ramp) : edge-ramp/2;
  return t<.5 ? distance/(1-ramp) : 1-distance/(1-ramp);
}

// Carry the shoulders over the planted wrists from absorption into
// extension. Time is relative to hind toe-off, independent of clip seams.
// The pelvis catches up in flight without changing the ballistic root.
function strideCarry(time:number, landing:CatMotionLeg, descent:boolean) {
  'worklet';
  if(descent) {
    // Approach behind the wrists, then overlap the lean into the
    // turn with the last supported stride. The short reach counters
    // the standing clip's backward rock as the forepaws release.
    const lean=-.26*catLaunchBlend((time+.68)/.20)+.395*catLaunchBlend((time+.435)/.26);
    // Move over the inside wrist throughout the turn. Continue
    // uncoiling through the hind push and release in the air.
    const carry=.155*gatheringSwing((time+.37)/.34)-.084*catLaunchBlend((time+.65)/.18);
    const drive=.17*gatheringSwing((time+.21)/.18);
    const reach=.084*catLaunchBlend((time+.095)/.054)-.14*catLaunchBlend((time+.04)/.05);
    return (lean+drive+reach+carry)*(1-catLaunchBlend(time/.31));
  }
  const high=!!landing.runningPush, turning=Math.abs(landing.landingTurn??0)>.85;
  // On the bookcase the last wrist is still swinging as the hips load.
  // Save the forward reach for its plant and the following hind push.
  const bookcase=turning && landing.stepTo && landing.bookcaseStep;
  const span=high ? .315 : bookcase ? .175 : turning ? .225 : .285;
  const travel=high ? .26 : turning ? .135 : .313;
  const catchOffset=high ? .10*catLaunchBlend((time+span+.16)/.16) : 0;
  return (travel*gatheringSwing(1+time/span)-catchOffset)*(1-catLaunchBlend(time/.235));
}

// A running catch, one stride across a board and a high launch share
// two velocities. The paws stay on their original world-space targets.
// Span both clip boundaries so a gather never replays an idle pose.
function tableStride(legs:CatMotionLeg[],sample:ReturnType<typeof catMotionSample>) {
  'worklet';
  const i=sample.index;
  const j=sample.kind==='walk' ? i : legs[i].landingWalk ? i+1 : i-1;
  if(j<1 || j+1>=legs.length || sample.kind==='turn')return;
  const board=legs[j];
  if(!board.bridgeRecovery || board.exitHeading===undefined || sample.heading===undefined)return;
  const t=i===j ? sample.actionTime : i<j ? sample.actionTime-CAT_LANDING_WALK_PHASE*sample.actionDuration
    : board.duration+sample.actionTime;
  const until=t-board.duration;
  if(t<-.23 || until>.32)return;
  // The shoulders pass the wrists along the board. Start loading toward
  // the next leap before that carry has faded, then release in flight.
  const catchUp=-.088*catLaunchBlend((t+.23)/.12)+.36*gatheringSwing((t+.11)/.177)
    -.272*catLaunchBlend((t-.01)/.245);
  const drive=-.18*catLaunchBlend((until+.222)/.165)+.422*gatheringSwing((until+.055)/.155)
    +.092*catLaunchBlend((until-.018)/.075)*(1-catLaunchBlend((until-.093)/.092))
    -.242*catLaunchBlend((until-.12)/.20);
  const start=board.path[0],end=board.path[board.path.length-1];
  const across=Math.atan2(end[0]-start[0],end[2]-start[2])-sample.heading;
  const out=board.exitHeading-sample.heading;
  return {forward:catchUp*Math.cos(across)+drive*Math.cos(out),side:catchUp*Math.sin(across)+drive*Math.sin(out)};
}

// The landing and the next push must agree on the same loaded posture.
function turnGather(step:boolean, angle:number, phase:number) {
  'worklet';
  const load=catLaunchBlend((phase-.24)/.42);
  if(!step)return .085*load;
  return Math.abs(angle)<.85 ? .085*load+.032*catLaunchBlend(phase/.36) : .151*load;
}

// The depth is an animation offset in rig units. It is driven by the
// planned horizontal speed and vanishes before the ballistic flight.
function leapLoad(velocity:Vec3,time:number,push:number) {
  'worklet';
  const effort=catLaunchBlend((Math.hypot(velocity[0],velocity[2])-1.9)/.47);
  return .095*effort*catLaunchBlend((time+.115)/.13)*(1-catLaunchBlend((time-.015)/(push-.015)));
}

type Spring = { value: number; rate: number };
/** Follow a target late, with a little overshoot. Fixed substeps keep the
 * delay the same at every display rate. */
function springTo(state: Spring | undefined, target: number, seconds: number, stiffness: number, damping: number): Spring {
  'worklet';
  let { value, rate } = state ?? { value: target, rate: 0 };
  const time = Math.max(0, Math.min(.1, seconds));
  const steps = Math.ceil(time * 240 - 1e-6);
  for (let i = 0; i < steps; i++) {
    rate += (stiffness * (target - value) - damping * rate) * time / steps;
    value += rate * time / steps;
  }
  return { value, rate };
}

function balancedSpine(pose: ReturnType<typeof catSpinePose>, body?: CatBody) {
  'worklet';
  if (!body) return pose;
  const [pitch,yaw,roll]=body.posture;
  return {...pose,chestRoll:pose.chestRoll+roll,hipRoll:pose.hipRoll+roll,
    chestPitch:pose.chestPitch+pitch,hipPitch:pose.hipPitch+pitch,
    chestYaw:pose.chestYaw+yaw,hipYaw:pose.hipYaw+yaw,
    chestLift:pose.chestLift-.40*pitch,hipLift:pose.hipLift+.40*pitch};
}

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
type RenderRoute = { id: number; routeLegs: CatMotionLeg[]; routePath?: Vec3[]; encodedLegs: string };
// Worklets Core exposes its own runtime through the global alias.
declare const global: { __brainPetCatRoute?: RenderRoute };

type Props = {
  model: FilamentModel;
  registerPickEntities?: (id: string, entities: { id: number }[]) => () => void;
  skinId?: string;
  playback: PetPlaybackState;
  world?: NativeRoomWorld;
  apartmentOffset?: Vec3;
  viewport?: ISharedValue<RoomViewport>;
  readFloor?: () => Floor;
  trafficLanes?: ISharedValue<Vec3[]>;
  travel?: NativeTravel;
  readTrail?: () => NativeTravel;
  activityKey?: string;
  commandAttention?: CatCommandAttention;
  hungry?: boolean;
  loop?: boolean;
  active: boolean;
  reduceMotion?: boolean;
  onReady?: () => void;
  onPosition?: (position: {
    height?: number;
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
  turnLift?: ISharedValue<number>;
  crossing?: ISharedValue<number>;
  skidTrack?: ISharedValue<Vec3 | undefined>;
  skidContact?: ISharedValue<SkidContact | undefined>;
  pawPositions?: ISharedValue<Vec3[]>;
  trailContacts?: ISharedValue<Vec3[]>;
  approachingDoor?: ISharedValue<number>;
  approachingFlag?: ISharedValue<Vec3 | undefined>;
  // Arm the probe in the command without rebinding the render callback.
  captureTrailContacts?: boolean;
  onTrailJoin?: (key: string) => void;
  onContactPosition?: (position: Vec3, elapsed?: number, activityKey?: string, catchPhase?: number) => void;
  onRoomStepComplete?: (key: string, position: Vec3, motion?: CatTravelMotion, toy?: PawObjectTarget) => void;
  initialPosition?: Vec3;
  stopTrail?: boolean;
  trailAnchor?: Vec3;
  initialHeading?: number;
  previewHeading?: number;
};
/** Keep a room's asset prepared while its cat is elsewhere, outside the scene. */
export function useCatModel(skinId?: string, present = true) {
  return useModel(SOURCES[resolveCatSkinId(skinId)], { shouldReleaseSourceData: false, addToScene: present });
}
function useCatFrameInputs({ stopTrail, trailAnchor, initialHeading, previewHeading, viewport, readFloor, trafficLanes, apartmentOffset, model, playback, windowLeaf, petting, featherTouch, featherPosition, world, travel: scheduled, readTrail, activityKey, commandAttention, hungry = false, loop, active, onPosition, onAnimationComplete, onStepComplete, onTrailJoin, onContactPosition, onRoomStepComplete, onReady, positionValue, pressure, rockingMotion, animationTimeValue, hangingBall, floorToy, plantLeaf, approachingDoor, approachingFlag, trailContacts, captureTrailContacts = !!trailContacts, skidContact, skidTrack, turnLift, crossing, pawPositions, initialPosition, registerPickEntities, reduceMotion = false }: Props) {
  'use no memo';
  const travel = readTrail?.() ?? scheduled;
  const { transformManager, scene, nameComponentManager } = useFilamentContext();
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset, apartmentOffset ? 'cat' : 'full');
  useEffect(() => asset ? registerPickEntities?.('cat', asset.getRenderableEntities()) : undefined, [asset, registerPickEntities]);
  const entity = model.state === 'loaded' ? model.rootEntity : undefined;
  const muscles = useMemo(() => asset && bindCatMuscles(asset), [asset]);
  const animator = useAnimator(asset);
  const supportingPaws = useMemo(() => asset ? ['L.front.paw', 'R.front.paw', 'L.rear.paw', 'R.rear.paw']
    .flatMap(name => { const paw = asset.getFirstEntityByName(name); return paw ? [paw] : []; }) : [], [asset]);
  const rugSurfaces = useMemo(() => buildRugSurfaces(world), [world]);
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
    // Distribute steering over the two independent chains from mid-back.
    // Cache the parent frames' entities, including on rigs without detail bones.
    const vertebrae = [
      ['T13','spine',.36,false], ['T9','T10',.34,false], ['T5','T6',.30,false],
      ['L1','spine',.54,true], ['L4','L3',.46,true],
    ] as const;
    const curve = vertebrae.flatMap(([name,anchor,weight,rear]) => {
      const joint = asset.getFirstEntityByName(name), parent = asset.getFirstEntityByName(anchor);
      return joint && parent ? [{ joint, parent, weight, rear }] : [];
    });
    const legs = ['L', 'R', 'L', 'R'].flatMap((side, i) => {
      const rear = i >= 2;
      const torso = asset.getFirstEntityByName(rear ? 'pelvis' : 'chest');
      const blade = rear ? undefined : asset.getFirstEntityByName(side+'.scapula');
      const parent = blade ?? torso;
      const upper = asset.getFirstEntityByName(`${side}.${rear ? 'hindleg' : 'foreleg'}joint0`);
      const lower = asset.getFirstEntityByName(`${side}.${rear ? 'hindleg' : 'foreleg'}joint1`);
      const paw = asset.getFirstEntityByName(`${side}.${rear ? 'rear' : 'front'}.paw`);
      // Older preview GLBs attach the pad directly to the lower bone.
      const distal = asset.getFirstEntityByName(side+(rear ? '.hock' : '.carpus')) ?? lower;
      const fingers = rear ? [] : [1,2,3,4,5].flatMap(digit => {
        const ray = side+'.front.D'+digit+'.';
        const base = asset.getFirstEntityByName(ray+'1'), hinge = asset.getFirstEntityByName(ray+'2');
        return base && hinge ? [{base,hinge}] : [];
      });
      return torso && parent && upper && lower && distal && paw
        ? [{ torso, blade, parent, upper, lower, distal, paw, rear, fingers }] : [];
    });
    return head && neck && spine && legs.length === 4 ? { head, neck, spine, legs, curve } : undefined;
  }, [asset]);
  const frontLegs = useMemo(() => turningRig?.legs.slice(0,2) ?? [], [turningRig]);
  const recoveryJoints=useMemo(() => turningRig ? [turningRig.spine,
    ...turningRig.curve.map(segment => segment.joint),
    turningRig.legs[0].torso,turningRig.legs[2].torso,turningRig.neck,turningRig.head,
    ...turningRig.legs.flatMap(leg=>[...(leg.blade ? [leg.blade] : []),leg.upper,leg.lower,
      ...(leg.distal === leg.lower ? [] : [leg.distal]),leg.paw]),...(tail?.joints??[])] : [],[turningRig,tail]);
  const ears = useMemo(() => asset ? ['ear.L','ear.R'].flatMap(name => {
    const joint=asset.getFirstEntityByName(name);return joint?[joint]:[];
  }) : [], [asset]);
  const callbacks = useRef({ onPosition, onAnimationComplete, onStepComplete, onTrailJoin, onContactPosition, onRoomStepComplete, onReady, activityKey });
  useEffect(() => { callbacks.current = { onPosition, onAnimationComplete, onStepComplete, onTrailJoin, onContactPosition, onRoomStepComplete, onReady, activityKey }; }, [onPosition, onAnimationComplete, onStepComplete, onTrailJoin, onContactPosition, onRoomStepComplete, onReady, activityKey]);
  const receive = useCallback((kind: 'trailJoin' | 'position' | 'complete' | 'step' | 'ready' | 'roomComplete', data: number[] | number | { key: string; position: Vec3; motion?: CatTravelMotion; toy?: PawObjectTarget }) => {
    if (kind === 'position' && Array.isArray(data)) {
      // RN may receive a sleeping report after the wake command has started.
      // Its old elapsed time must not fast-forward the new rise on refresh.
      if (data[6] !== commandRevision.current.id) return;
      callbacks.current.onPosition?.({ x: data[0], y: data[1], height: data[3], headX: data[7], headY: data[8] });
      callbacks.current.onContactPosition?.([data[2], data[3], data[4]], data[5], callbacks.current.activityKey, data[9]);
    }
    else if (kind === 'trailJoin' && data === commandRevision.current.id && callbacks.current.activityKey)
      callbacks.current.onTrailJoin?.(callbacks.current.activityKey);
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
  const reportPosition = !!(onPosition || onContactPosition);
  // Worklets Core replaces the properties of a shared object in place.
  // Read its child once per frame so Start cannot change the id between
  // decoding the legs and applying them, leaving only the two endpoints.
  const command = useSharedValue({ request: { id: 0, reportPosition, captureTrailContacts, stopTrail, previewHeading, holdLanding: false, homeAnchor, initialPosition, activityKey, commandAttention, bowlTarget, segments, travel: travel as (NativeTravel & { packed?: string }) | undefined, world, active, reduceMotion, rugSurfaces,
    recoveryPosition: undefined as Vec3 | undefined, steering: undefined as ReturnType<typeof movingCatRoute> } });
  const commandRevision = useRef<{ id: number; activityKey?: string; previewHeading?: number; segments?: typeof segments; travel?: NativeTravel; homeAnchor?: Vec3 }>({ id: 0 });
  const state = useSharedValue({ id: -1, elapsed: 0, index: 0, complete: false, roomComplete: false, heading: initialHeading ?? (world ? ROOM_VIEW_HEADING : 0), distance: 0,
    propMask: -1,
    position: (initialPosition ?? world?.home ?? [0, 0, 0]) as Vec3, homeAnchor, routeStart: (world?.home ?? [0, 0, 0]) as Vec3, report: 0, ready: false, clip: -1, clipTime: 0, previous: -1, previousTime: 0, blend: 1, blendSeconds: .12,
    recoveringAction: false, recoveryTime: 1, recoveryPose: [] as number[][], recoveryOffsets: [] as ReturnType<typeof catPoseCorrection>[],
    blendApplied: 1, blendEased: false, idleOffset: 0, napReverseEntry: false,
    interruptedFades: [] as { clip: number; time: number; progress: number; seconds: number; eased: boolean }[],
    clipReverse: false, clipLoop: false, previousLoop: false, clipDuration: 1, previousDuration: 1,
    passage: undefined as CatPassage | undefined, retryAt: 0, scanAt: 0, detours: 0, joinLead: .16, lastSample: -1,
    detourOrigin: undefined as Vec3 | undefined, localDetours: 0, passing: 0,
    routePath: [] as Vec3[], routeCosts: [] as number[], routePaces: [] as number[], routeLegs: [] as CatMotionLeg[], routeDuration: 0, routeRamp: .18, routeStartRate: 0, routeEndRate: 0, routeCost: 0, entryMotionApplied: false,
    jumpLaunch: undefined as CatLaunch | undefined,
    sourcePath: [] as Vec3[], sourceDuration: 0, sourceJump: false, floorOnlyTrail: false,
    jumpPhase: 0, jumpOffset: 0, jumpDuration: 0, jumpArcHeight: 0, jumpFrom: [0, 0, 0] as Vec3,
    preparation: 0, prepareTarget: undefined as Vec3 | undefined, preparedJump: false, gatherYaw: 0,
    noticeId: undefined as number | undefined, noticeTime: 2,
    stroke: undefined as ReturnType<typeof petReaction> | undefined,
    feather: undefined as FeatherResponse | undefined,
    playTargets: [null,null] as (Vec3 | null)[], playTime: 0, playId: -1,
    startArc: undefined as CatPassage['bend'],
    turnElapsed: 0, turnDuration: 0, turnFrom: 0, turnAngle: 0, joinedTrail: false, doorScan: 0,
    bowlStepHeading: undefined as number | undefined,
    turnFeet: [] as Vec3[], turnNeutral: [] as Vec3[], turnLeg: -1,
    turnSoles: [] as number[][], turnHead: 0, turnSpineHeight: 0, turnCrouch: 0,
    turnInitialSoles: [] as number[][],
    napUpright: [] as NapFoot[], napTucked: [] as NapFoot[], napSeated: false, napSitTime: 0, napReadyToSit: false, napStretch: false,
    turnSpineYaw: [0,0], turnOverlap: 0, launchStarted: false, launchFeet: [] as Vec3[], launchSoles: [] as number[][],
    landingPending: false, launchFromLanding: false, standingPending: false, launchFromStanding: false, launchDistance: 0, launchStride: WALK_STRIDE, launchPhase: 0, launchHeight: 0, walkStride: WALK_STRIDE, walkOffset: 0,
    gait: 'walk' as CatGait, sprintReserve: 0, gallopReach: 0, gaitSpeed: 0, entrySpeed: 0, sprintTail: 0, tailRise: 0, tailHold: 0, tailBrace: undefined as Spring | undefined, skid: undefined as CatSkid | undefined, wallTuck: 0, skidTravel: [0, 0], skidSpin: [0, 0], skidLoad: [0, 0], nextPuff: 0, scrabble: 0, stopLift: 0, gazeHeight: undefined as number | undefined, stopFrom: 0, stopPaws: undefined as StopPaw[] | undefined, stopTrace: undefined as Vec3[] | undefined, brake: undefined as Spring | undefined, tailSwing: undefined as Spring | undefined, gaitContacts: [] as (Vec3 | null)[], gaitPadHeadings: [] as number[],
    pushFeet: [] as Vec3[], pushHeading: 0, pushSoles: [] as number[][], landingFeet: [] as Vec3[],
    pawLifts: [] as number[], driftTime: 0, slideHold: 0, sharpSlip: 0, slideUntil: 0, stopSlide: false,
    stopFeet: [] as { from: Vec3; to: Vec3; seatAnchor?: Vec3; seatTarget?: Vec3; yaw: number; turn: number; delay: number }[], stopTime: 0,
    driveStep: undefined as { paw: number; from: Vec3; to: Vec3; time: number; loaded: boolean; reference?: Vec3 } | undefined,
    gaitSwings: [] as ({ from: Vec3; elapsed: number; landing?: Vec3; earlyLift?: boolean; carried?: boolean; gait?: CatGait; clearance?: number; handover?: number; release?: { offset: Vec3; duration: number } } | null)[],
    spinePose: catSpinePose(0,0,0), restExpressionWeight: 0,
    muscleState: [] as ChainState[], cord: undefined as Cord | undefined, body: undefined as CatBody | undefined,
    tailYaw: [0,0,0,0], tailPitch: [0,0,0,0], trailAim: undefined as number | undefined, travelHead: 0, tailTurnRate: 0, earYaw: 0, earPitch: [0,0], supportLift: 0, expressionTime: 0, lookCycle: -1, lookTarget: undefined as Vec3 | undefined, attentionYaw: 0, attentionPitch: 0,
    tailContact: { angle: 0, axis: [0, 1, 0], blocked: false } as TailContact });
  useEffect(() => {
    // A replaced model needs its pose applied even when playback is paused.
    state.value = { ...state.value, ready: false, muscleState: [], cord: undefined, body: undefined, clip: -1, previous: -1, interruptedFades: [], stopFeet: [], pushFeet: [], landingFeet: [], blend: 1, recoveryTime: 1, recoveryPose: [], recoveryOffsets: [] };
  }, [asset, state]);
  useEffect(() => {
    const previous = commandRevision.current;
    const frame=state.value;
    // Entry anchors and retained actor positions can predate a layout edit.
    // Repair floor overlap on JS before the worklet rebases the planned route.
    const navigationWorld = travel?.apartment ? undefined : world && travel?.navigation ? { ...world, ...travel.navigation } : world;
    const floorPosition = frame.ready ? frame.position : initialPosition ?? world?.home;
    // A doorway belongs to the apartment floor, beyond the room editor's
    // square. Leave a supported trail finish in place until the next command.
    const holding = !travel && trailAnchor && floorPosition && hasNativeArrived(floorPosition, trailAnchor);
    const recoveryPosition = !holding && navigationWorld && floorPosition && Math.abs(floorPosition[1] - FLOOR_Y) < .04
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
    const changed = previous.activityKey !== activityKey || previous.previewHeading !== previewHeading || !sameSegments || previous.travel !== travel || movedHome || !!recoveryPosition;
    const id = changed ? ++nextCommandRevision : previous.id;
    commandRevision.current = { id, activityKey, previewHeading, segments, travel, homeAnchor };
    // Publish one complete snapshot. Separate read/modify/write effects can
    // overwrite a new movement revision with an older drawing-thread snapshot.
    const moving=changed && frame.ready && !frame.sourceJump && !frame.routeLegs.length
      && frame.elapsed<frame.routeDuration && frame.turnElapsed>=frame.turnDuration;
    const previousClip=previous.segments?.[frame.index]?.name;
    const departing=changed && frame.ready && !frame.sourceJump && !frame.routeLegs.length
      && frame.turnElapsed>=frame.turnDuration && (previousClip==='idle' || previousClip==='walk'&&frame.elapsed>=frame.routeDuration);
    const landed=changed && frame.ready && frame.sourceJump && frame.landingPending && frame.jumpPhase>=CAT_LANDING_WALK_PHASE;
    const steering=(moving||departing||landed)&&!reduceMotion && !recoveryPosition ? movingCatRoute(travel,frame.position,frame.heading,(departing?0:frame.gaitSpeed)*(world?.catScale??1),navigationWorld,departing||landed,landed) : undefined;
    if (activityKey?.startsWith('trail-') && nextTravel?.apartment && nextTravel.legs?.length) {
      nextTravel = packTrail(nextTravel);
    }
    command.value = { request: { id, reportPosition, captureTrailContacts, stopTrail, previewHeading, holdLanding: !!holding, homeAnchor, initialPosition, activityKey, commandAttention, bowlTarget, segments, travel: nextTravel, world, active, reduceMotion, rugSurfaces, recoveryPosition, steering } };
  }, [activityKey, active, captureTrailContacts, command, commandAttention, bowlTarget, homeAnchor, initialPosition, reportPosition, stopTrail, trailAnchor, previewHeading, reduceMotion, rugSurfaces, segments, state, travel, world]);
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
  // The frame state is republished through JSI on every tick. Keep the
  // immutable, densely sampled apartment route out of that transfer.
  const trailRoute = useSharedValue<RenderRoute | undefined>(undefined);
  const deferredIdle = useSharedValue(0);
  const household = readFloor?.();
  const passageMap = useMemo(() => household && catPassageMap(household), [household]);
  const alternate = useSharedValue<{ route?: {
    id: number; join?: number; revision?: number; occupants?: Vec3[]; packed?: string; path: Vec3[]; duration: number; legs?: CatMotionLeg[]; paces?: number[]; ramp?: number;
  } }>({});
  // A full grid search stays on JS. Discard its result if the cat has
  // moved or a new command has taken over before the next render.
  const searchHistory = useMemo((): {
    last?: { id: number; time: number; revision: number; positions: Vec3[] };
    decoded?: { id: number; revision: number; legs: CatMotionLeg[] };
  } => ({}), []);
  // Even a failed search tells us whether the next footfall is far
  // enough ahead. Keep this separate from the last successful route.
  const searchClock = useSharedValue({ searchId: -1, sampledAt: -1 });
  const planAround = useCallback((id: number, from: Vec3, goal: Vec3, others: Vec3[],
    trail?: { legs: CatMotionLeg[] | string; elapsed: number; revision: number; moving?: boolean }) => {
    // Reading the published route keeps the render callback stable across
    // commands. Capturing travel here rebuilt the entire pose worklet on
    // every start and stop, including in rooms without any other actors.
    if (!household) return;
    const { id: current, travel, world } = command.value.request;
    if (current !== id || !travel || !world) return;
    if (trail) {
      // Give an approaching walker space for the next step. A distant
      // reservation is advisory and must not seal the entire room.
      // JS may pick up the request several strides later. Solve from the
      // current clock and occupants, and discard work for an obsolete path.
      const frame = state.value;
      if (frame.id !== id || frame.detours !== trail.revision || frame.roomComplete) return;
      // Read the clock once. Shared values may advance during a long
      // search and must not make an old answer look freshly sampled.
      const currentFrame = { expressionTime: frame.expressionTime, position: frame.position,
        elapsed: frame.elapsed, passage: frame.passage, joinLead: frame.joinLead,
        heading: frame.heading, routeDuration: frame.routeDuration };
      // Requests queued while JS was solving can all arrive on the same
      // render tick. Only solve once for that pose and route revision.
      const previous = searchHistory.last;
      if (previous?.id === id && previous.revision === trail.revision && previous.time === currentFrame.expressionTime) return;
      const scenePoint = (p: Vec3) => apartmentOffset ? translated(p, apartmentOffset) : p;
      // Copy the short forecast out of Worklets Core. Every candidate
      // samples these coordinates repeatedly, often hundreds of times.
      const shared = trafficLanes?.value;
      const lanes = shared && Array.from({ length: shared.length }, (_,i): Vec3 => {
        const p = shared[i];
        return [p[0], p[1], p[2]];
      });
      if (lanes && lanes.length >= 3) others = lanes.slice(0,3);
      const cached = searchHistory.decoded;
      const legs: CatMotionLeg[] = typeof trail.legs !== 'string' ? trail.legs
        : cached?.id === id && cached.revision === trail.revision ? cached.legs : JSON.parse(trail.legs);
      if (typeof trail.legs === 'string') searchHistory.decoded = { id, revision: trail.revision, legs };
      // A second reply can overwrite a floor pass just before its footfall.
      // Keep that join for nearby encounters. Distant forecasts and jump
      // approaches benefit from the latest prediction of the landing area.
      const pending = alternate.value?.route;
      if (pending?.id === id && pending.revision === trail.revision && !legs.some(leg => leg.kind === 'hop')) {
        const here = scenePoint(currentFrame.position);
        if (others.some(p => Math.hypot(p[0]-here[0], p[2]-here[2]) < 1.6 * CAT_GALLOP_SPEED)) return;
      }
      // If the cat had to brake before JS picked up a moving request,
      // use the actual planted feet. A future join can no longer be reached.
      const moving = trail.moving && currentFrame.passage?.speed !== 0;
      const elapsed = Math.max(trail.elapsed, currentFrame.elapsed);
      const upcoming = [...others];
      // When a resident changes direction beside a takeoff, keep their
      // last step clear too. Otherwise the next search can switch back
      // into the same occupied approach as soon as they move one paw.
      searchHistory.last = { id, revision: trail.revision, time: currentFrame.expressionTime, positions: others };
      if (moving && previous?.id === id && currentFrame.expressionTime - previous.time < 1.2 &&
          legs.some(l => l.kind === 'hop')) {
        others.forEach((p, i) => {
          const q = previous.positions[i];
          const step = Math.hypot(p[0]-q[0],p[2]-q[2]);
          if (step > .04 && step < .75) upcoming.push(q);
        });
      }
      if (moving && elapsed-trail.elapsed < .16 && lanes) {
        // Cover the next strides of an approaching walker, so the
        // widest point of the pass is ahead of the crossing. A jump
        // elsewhere on the trail doesn't change this floor encounter.
        const here = apartmentOffset ? translated(currentFrame.position, apartmentOffset) : currentFrame.position;
        for (let i=3; i<lanes.length; i++) {
          const lane = lanes[i];
          const ahead = Math.hypot(lane[0]-here[0],lane[2]-here[2]);
          if (others.some(q => {
            const span = Math.hypot(q[0]-lane[0],q[2]-lane[2]);
            return span > .1 && span <= 1.21 && ahead + .75*span < Math.hypot(q[0]-here[0],q[2]-here[2]);
          })) upcoming.push(lane);
        }
      }
      // The advisory .9 m lane expires after one walking stride. A pair
      // stopped opposite each other still has to clear their real bodies.
      if (!moving && lanes && (currentFrame.passage?.delay ?? 0) < .95) for (let i=3; i<lanes.length; i++) {
        const lane = lanes[i];
        if (others.some(q => Math.hypot(q[0]-lane[0], q[2]-lane[2]) < .9)) upcoming.push(lane);
      }
      // Leave space for a moving pass. If that wider line can't be
      // reached, try a closer join with the same clearance checks.
      const foresight = moving && upcoming.length > others.length;
      const lead = Math.max(currentFrame.joinLead ?? .16, foresight ? .40 : .16);
      // First plan around where residents will be as the cat meets them.
      // An early, wide line needs no braking. Otherwise use where they are.
      let expected = others;
      let detour: (ReturnType<typeof catTrailDetour> & { join?: number }) | undefined;
      const meeting = moving && lanes ? trailMeeting(legs, elapsed, lanes, scenePoint) : undefined;
      let approachOccupants: Vec3[] | undefined;
      if (lanes && lanes.length > 3 && (currentFrame.passage?.delay ?? 0) < .95) {
        const step = catMotionTiming(legs, elapsed);
        const hop = legs[step.index + 1];
        const climbing = step.leg.kind === 'walk' && !step.leg.supportId && hop?.kind === 'hop';
        if (climbing) upcoming.push(...landingReservations(lanes, scenePoint(hop.path[1])));
        if (!moving && climbing && step.actionDuration - step.actionTime < 1.6) {
          // A stopped cat must pivot and then cover the new run-up.
          // A shorter forecast can put the dog on that second takeoff.
          approachOccupants = residentsAt(lanes, TRAIL_LOOKAHEAD);
          upcoming.push(...approachOccupants);
        }
      }
      // A walker already passing the cat can clear the original line
      // before a planted turn finishes. Avoid chasing that same walker
      // into the other aisle. Recheck if the predicted step never happens.
      if (!moving && lanes && (currentFrame.passage?.held ?? 0) < .45) {
        const here = scenePoint(currentFrame.position);
        const run = catMotionTiming(legs, elapsed).leg;
        if (run.kind === 'walk' && run.trailLength && !run.supportId && !run.animation && nearTrailDoor(here)) {
          const next = residentsAt(lanes, .45);
          // Don't pivot into the same doorway as an approaching walker.
          // Let that step finish before committing to a longer run-up.
          if (others.some((p,i) => Math.hypot(p[0]-here[0],p[2]-here[2]) < 1.35 &&
              Math.hypot(next[i][0]-p[0],next[i][2]-p[2]) > .25 && enteringTrailDoor(here, p, next[i]))) return;
        }
      }
      const movingDetour = movingDetourSearch(household, legs, elapsed, apartmentOffset, world);
      if (lanes && meeting) {
        const then = residentsAt(lanes, meeting);
        if (then.some((q, i) => Math.hypot(q[0]-others[i][0], q[2]-others[i][2]) >= .18)) {
          const joinLead = currentFrame.joinLead ?? .16;
          // A new jump approach has to clear the crossing too. A dog can
          // be partway to its predicted position when the cat arrives.
          const approach = catMotionTiming(legs, elapsed);
          const sweep = legs[approach.index + 1]?.kind === 'hop' && approach.actionDuration - approach.actionTime < 3;
          const obstacles = sweep ? [...then, ...residentsAt(lanes, meeting / 2), ...others] : then;
          detour = movingDetour(obstacles, joinLead, lanes);
          if (detour && trailMeeting(detour.legs, 0, lanes, scenePoint, joinLead) !== undefined) detour = undefined;
          // If that pass is blocked, go around the places people reach later
          // instead of every step on the way there. Take the quicker route.
          if (!detour) for (const seconds of [TRAIL_LOOKAHEAD, 3]) {
            const route = movingDetour(residentsAt(lanes, seconds), joinLead);
            if (route && (!detour || route.duration < detour.duration) &&
                trailMeeting(route.legs, 0, lanes, scenePoint, joinLead) === undefined) detour = route;
          }
          if (detour) expected = residentsAt(lanes, joinLead);
        }
      }
      detour ??= moving
        ? movingDetour(upcoming, lead)
        : catTrailDetour(household, legs, trail.moving ? currentFrame.elapsed : trail.elapsed,
          trail.moving ? currentFrame.position : from, upcoming, apartmentOffset, world.catScale, world);
      // Before backtracking around furniture, check whether the side
      // aisle will clear while the cat pivots for a different takeoff.
      if (approachOccupants && lanes) {
        const pivot = (route: NonNullable<typeof detour>) => {
          const [a,b] = route.path;
          if (!b || route.legs[0]?.kind !== 'walk') return 0;
          const angle = Math.atan2(b[0]-a[0], b[2]-a[2]) - currentFrame.heading;
          return detourTurnDuration(Math.atan2(Math.sin(angle), Math.cos(angle)), route.legs);
        };
        const turn = detour ? pivot(detour) : 0;
        const pivotTime = .4;
        const after = residentsAt(lanes, pivotTime);
        if ((!detour || turn >= catTurnDuration(Math.PI / 2)) &&
            after.some((p,i) => Math.hypot(p[0]-others[i][0],p[2]-others[i][2]) > .18)) {
          const route = catTrailDetour(household, legs, elapsed, currentFrame.position,
            [...after, ...approachOccupants], apartmentOffset, world.catScale, world);
          // The paws must stay planted for the full forecast. The first
          // stride still checks live occupants on every frame.
          const wait = route ? pivot(route) : 0;
          if (route && wait >= pivotTime && (!detour || wait + route.duration < turn + detour.duration)) detour = route;
        }
      }
      if (!detour && foresight && lead > currentFrame.joinLead)
        detour = movingDetour(upcoming, currentFrame.joinLead);
      // Avoid doubling back into a yielding resident's next step. A
      // short retry keeps a forward pass open while both move aside.
      if (detour && !moving && lanes && (currentFrame.passage?.held ?? 0) < .45 &&
          detour.duration > currentFrame.routeDuration - elapsed + 1.6 &&
          detour.legs.every(leg => leg.kind === 'walk' && !leg.supportId && !leg.animation)) {
        const here = scenePoint(currentFrame.position);
        const next = residentsAt(lanes, 1);
        if (others.some((q,i) => Math.hypot(q[0]-here[0],q[2]-here[2]) < 1.6 &&
            Math.hypot(next[i][0]-here[0],next[i][2]-here[2]) > 1.8)) return;
      }
      // A passer can vacate the aisle before a full reversal finishes.
      // Give a forward route one more chance before turning back.
      if (detour && !moving && lanes && !approachOccupants && nearTrailDoor(scenePoint(currentFrame.position)) &&
          (currentFrame.passage?.held ?? 0) < .32 &&
          detour.legs[0]?.kind === 'walk' && !detour.legs[0].supportId) {
        const [start, first] = detour.path;
        const yaw = currentFrame.heading;
        if (first && (first[0]-start[0])*Math.sin(yaw) + (first[2]-start[2])*Math.cos(yaw) < 0) {
          const here = scenePoint(start), next = residentsAt(lanes, .7);
          if (others.some((p,i) => Math.hypot(p[0]-here[0],p[2]-here[2]) < 1.3 &&
              Math.hypot(next[i][0]-p[0],next[i][2]-p[2]) > .25)) return;
        }
      }
      // Check the fallback too. A dog can reach the same lane before
      // the cat gets near the doorway. Don't spend a stride changing
      // lanes for a route that will immediately need another detour.
      if (detour && moving && lanes && meeting) {
        const delay = (detour.join ?? elapsed) - elapsed;
        // A crossing walker can make the direct line look blocked.
        // Recheck before taking a long loop, even across a floor pivot.
        // Allow extra time for the final stop and keep jump approaches.
        const margin = detour.legs.length === 1 ? .8 : .45;
        // Late predictions can send the cat all the way around a
        // crossing that will clear before the far end of that loop.
        const cost = delay + detour.duration - (currentFrame.routeDuration - elapsed);
        if ((meeting > margin && cost > 1.6 || currentFrame.joinLead > .16 && cost > TRAIL_LOOKAHEAD) &&
            detour.legs.every(leg => leg.kind === 'walk' && !leg.supportId && !leg.animation)) return;
        const blocked = trailMeeting(detour.legs, 0, lanes, scenePoint, delay);
        if (blocked !== undefined && (nearTrailDoor(scenePoint(currentFrame.position)) ||
            delay + blocked <= meeting + .32)) return;
      }
      if (detour) alternate.value = { route: { id, revision: trail.revision, occupants: expected, ...packTrail(detour) } };
      return;
    }
    const raw = catFloorRoute(household, from, goal, others);
    if (!raw) return;
    const path = catPacedPath(apartmentOffset ? raw.map(p => translated(p, apartmentOffset, -1)) : raw, world.catScale);
    alternate.value = { route: { id, path, ...catWalkTiming(path, world.catScale, travel.gait, undefined, travel.through) } };
  }, [alternate, apartmentOffset, command, household, searchHistory, state, trafficLanes]);
  const replan = useMemo(() => Worklets.createRunOnJS((...args: Parameters<typeof planAround>) => {
    const sampledAt = state.value.expressionTime;
    planAround(...args);
    if (args[4]?.moving) searchClock.value = { searchId: args[0], sampledAt };
  }), [planAround, searchClock, state]);
  return useMemo(() => ({
    viewport, deferredIdle, trailRoute, alternate, searchClock, replan, passageMap, trafficLanes, apartmentOffset, windowLeaf, petting, featherTouch, featherPosition, animationTimeValue, animator, clips, command, ears, propGroups, scene, entity, frontLegs, hangingBall, floorToy, muscles, notify, approachingDoor, approachingFlag, trailContacts, skidContact, skidTrack, turnLift, crossing, pawPositions, plantLeaf, positionValue, pressure, rockingMotion, recoveryJoints, state, supportingPaws, tail, transformManager, turningRig
  }), [viewport, deferredIdle, trailRoute, alternate, searchClock, replan, passageMap, trafficLanes, apartmentOffset, windowLeaf, petting, featherTouch, featherPosition, animationTimeValue, animator, clips, command, ears, propGroups, scene, entity, frontLegs, hangingBall, floorToy, muscles, notify, approachingDoor, approachingFlag, trailContacts, skidContact, skidTrack, turnLift, crossing, pawPositions, plantLeaf, positionValue, pressure, rockingMotion, recoveryJoints, state, supportingPaws, tail, transformManager, turningRig]);
}

export function NativeCatActor(props: Props) {
  const inputs = useCatFrameInputs(props);
  const render = useMemo(() => createCatFrame(inputs), [inputs]);
  RenderCallbackContext.useRenderCallback(render, [render]);
  return null;
}

// Keep the physics worklet outside React's render graph. Only rebuild its
// closure when bindings change, never for a new frame of muscle history.
function createCatFrame({
  viewport, deferredIdle, trailRoute, alternate, searchClock, replan, passageMap, trafficLanes, apartmentOffset, windowLeaf, petting, featherTouch, featherPosition, animationTimeValue, animator, clips, command, ears, propGroups, scene, entity, frontLegs, hangingBall, floorToy, muscles, notify, approachingDoor, approachingFlag, trailContacts, skidContact, skidTrack, turnLift, crossing, pawPositions, plantLeaf, positionValue, pressure, rockingMotion, recoveryJoints, state, supportingPaws, tail, transformManager, turningRig
}: ReturnType<typeof useCatFrameInputs>) {
  return ({ timeSinceLastFrame }: {
    timeSinceLastFrame: number;
  }) => {
    'worklet';
    if (!entity || !animator)
      return;
    const snapshot = command.value.request;
    if (!snapshot) return; // Fast Refresh may retain the previous command format until the effect runs.
    const request = snapshot.id !== state.value.id && snapshot.travel?.packed
      ? { ...snapshot, travel: { ...snapshot.travel, ...unpackTrail(snapshot.travel.packed) } as NativeTravel }
      : snapshot;
    if (!request.active && state.value.ready)
      return;
    // Re-solving contact IK without advancing time can change its bend plane.
    // A resumed, unchanged command should retain the exact displayed pose.
    if (state.value.ready && state.value.id === request.id && timeSinceLastFrame <= 0 && !request.reduceMotion)
      return;
    // Keep the loaded feet while the room scheduler dispatches the jump.
    if (state.value.id === request.id && state.value.roomComplete &&
      (request.stopTrail || request.activityKey?.startsWith('trail-') || request.travel?.prepareJump && !request.reduceMotion))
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
    // Shared arrays are native proxies. A long run can cross the JSI
    // boundary hundreds of times just looking up distances. Reuse the
    // plain arrays on the render runtime. The shared copy remains valid
    // when a second actor takes the slot or the renderer is replaced.
    const runtime = typeof global === 'undefined' ? undefined : global;
    const sharedRoute = trailRoute.value;
    const savedRoute = sharedRoute && runtime?.__brainPetCatRoute?.id === sharedRoute.id
      ? runtime.__brainPetCatRoute : sharedRoute;
    if (savedRoute && savedRoute.id === request.id) {
      frameState.routeLegs = savedRoute.routeLegs;
      frameState.routePath = savedRoute.routePath ?? savedRoute.routeLegs[0].path;
    } else if (savedRoute) {
      if (runtime?.__brainPetCatRoute === savedRoute) runtime.__brainPetCatRoute = undefined;
      trailRoute.value = undefined;
    }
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
      frameState.joinedTrail = false;
      frameState.driftTime = frameState.slideHold = frameState.sharpSlip = 0;
      frameState.slideUntil = 0;
      frameState.stopSlide = false;
      frameState.passage = undefined;
      frameState.scanAt = frameState.retryAt = 0;
      frameState.joinLead = .16;
      frameState.lastSample = -1;
      frameState.detours = 0;
      frameState.detourOrigin = undefined;
      frameState.localDetours = 0;
      alternate.value = {};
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
      frameState.startArc = undefined;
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
            frameState.jumpLaunch = journey.launch;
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
          // A drawn trail normally starts exactly at the rendered pose.
          // Avoid scanning every path point through the worklet bridge.
          const unchanged = !request.steering && floorLeg?.costs && sourcePath[0][0] === frameState.position[0]
            && sourcePath[0][1] === frameState.position[1] && sourcePath[0][2] === frameState.position[2];
          const route = request.steering ? catPathFromPosition(request.steering.path,frameState.position,request.steering.paces) : rebase && !unchanged ? catPathFromPosition(sourcePath, frameState.position, sourcePaces) : { path: sourcePath, paces: sourcePaces ?? [], fraction: 1 };
          frameState.routePath = journey.legs?.length ? journey.path : route.path;
          frameState.routePaces = route.paces;
          frameState.routeLegs = journey.legs ?? [];
          frameState.floorOnlyTrail = !!journey.apartment && frameState.routeLegs.every(leg => leg.kind === 'walk' && !leg.animation && !leg.supportId);
          frameState.routeDuration = continuingJump || frameState.preparedJump ? Math.max(.08,(1-frameState.jumpOffset)*frameState.jumpDuration) : request.steering?.duration ?? journey.duration;
          frameState.routeRamp = request.steering?.ramp ?? journey.ramp ?? .18;
          // Curve planning ran on JS. Trim any samples passed by the drawing
          // thread before publication, retaining the actual rendered position.
          if(request.steering)frameState.routeDuration=Math.max(.18,(request.steering.duration-frameState.routeRamp)*route.fraction+frameState.routeRamp);
          const costs = unchanged ? floorLeg!.costs! : catPathCosts(route.path, route.paces);
          const cost = costs[costs.length - 1];
          frameState.routeCosts = costs;
          frameState.routeStartRate=request.steering&&cost>1e-5?request.steering.startSpeed*(route.paces[0]??1)/cost:0;
          if(!request.steering){frameState.gaitContacts = [];frameState.gaitSwings = [];frameState.gaitPadHeadings = [];}
          if (rebase && !unchanged && !request.steering && route.path.length > 1) {
            const ramp = floorLeg?.ramp ?? journey.ramp ?? .18;
            // Only the acceleration half-ramp is present before a running
            // jump. Scale the cruise time by the remaining path cost.
            const push = floorLeg?.through ? journey.legs?.[1]?.runningPush : undefined;
            const overhead = push ? ramp/2 : ramp;
            const duration = Math.max(.18, ((floorLeg?.duration ?? journey.duration) - overhead) * route.fraction + overhead);
            if (floorLeg) {
              const legs: CatMotionLeg[] = [{ ...floorLeg, path: route.path, paces: route.paces, duration, costs: undefined }];
              for (let i = 1; i < journey.legs!.length; i++) legs.push(journey.legs![i]);
              // A displaced start may already be inside the fast part of
              // the stride. Preserve a level first pace through peak drive,
              // otherwise plant the feet and restore the whole jump gather.
              if (push && route.fraction < 1 - 1e-6) {
                const peakCost = cost * ramp * .125 / (duration - overhead);
                let safe = duration >= ramp/.45 && duration >= push;
                for (let i=0; safe && i<route.paces.length && (!i || costs[i-1]<peakCost); i++) {
                  if (route.paces[i] < (sourcePaces?.[0] ?? 1) - 1e-6) safe = false;
                }
                const speed = catPathCosts(sourcePath, sourcePaces)[sourcePath.length-1] / (floorLeg.duration - overhead);
                const approach = catDelayedApproach(route.path, route.paces, request.world?.catScale ?? 1,
                  speed, sourcePaces?.[0] ?? 1, ramp, safe);
                legs[0] = { ...legs[0], ...approach };
                if (!approach.through) {
                  legs[1] = { ...legs[1], launch:legs[1].standingLaunch, runningPush:undefined,
                    duration:legs[1].duration+push };
                  frameState.routeDuration += push;
                }
              }
              frameState.routeLegs = legs;
              frameState.routeDuration += legs[0].duration - floorLeg.duration;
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
          frameState.standingPending=rebase && (!journey.legs?.length || !!frameState.routeLegs[0]?.through && !!floorLeg?.trailLength) && !incoming && !frameState.landingPending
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
          if (frameState.routeLegs.length) frameState.routeLegs = cacheLegCosts(frameState.routeLegs);
          if (!frameState.ready || request.reduceMotion) frameState.position = request.recoveryPosition ?? [journey.path[0][0], journey.path[0][1], journey.path[0][2]];
          frameState.routeStart = frameState.position;
          if (request.reduceMotion && journey.heading !== undefined && journey.path.length === 1) frameState.heading = journey.heading;
          // A quick replay can start before the preview turn completes.
          // Align at the support instead of rotating inside a narrow gap.
          const alignFirst=firstLeg && !firstLeg.turnDuration && (firstLeg.animation==='crawl' ||
            firstLeg.kind==='hop' && journey.awaitCompletion);
          if ((floorStart || alignFirst) && !journey.elapsed && !request.reduceMotion) {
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
                // A return sprint can start facing back along the last
                // straight. Quicken the same planted diagonal steps on
                // clear floor. Give nearby residents time to step aside.
                let quickStart = false;
                if (frameState.floorOnlyTrail && (floorLeg?.trailLength ?? 0) > 1 && floorLeg?.gait === 'run') {
                  const start = scenePoint(frameState.position);
                  const lanes = trafficLanes?.value;
                  quickStart = true;
                  for (let i=0; lanes && i<3 && i<lanes.length; i++) {
                    const dx = lanes[i][0]-start[0], dz = lanes[i][2]-start[2];
                    // A resident well behind the first stride cannot
                    // block the takeoff. Still reserve the pivot itself.
                    if (Math.hypot(dx,dz) < 2 && dx*Math.sin(facing)+dz*Math.cos(facing) > -1) quickStart = false;
                  }
                  if (quickStart) frameState.turnDuration = .13 + .285*Math.abs(angle)/Math.PI;
                }
                const turningAfterStretch = napSegment?.name === 'jumpOff' && frameState.clip === clips.wakeStretch?.index;
                if (journey.jump && !continuingJump && (turningAfterStretch || napSegment?.name === 'jumpOn' && frameState.position[1] <= FLOOR_Y+.001)) {
                  frameState.preparedJump = true;
                  frameState.jumpOffset = CAT_JUMP_PREPARE;
                  frameState.routeDuration = (1-CAT_JUMP_PREPARE)*frameState.jumpDuration;
                }
                if (next && !alignFirst && !journey.bed && !journey.jump && !frameState.standingPending) {
                  // Start loading the acceleration ramp on the last
                  // diagonal. The first paw still launches from its anchor.
                  frameState.turnOverlap = Math.min(quickStart ? .33 : .22, frameState.turnDuration * (quickStart ? .86 : .14),
                    (floorLeg?.duration ?? journey.duration) * .4);
                  if (quickStart && passageMap && frameState.turnOverlap > frameState.turnDuration * .5)
                    frameState.startArc = departureArc(frameState.routeLegs, passageMap, apartmentOffset,
                      frameState.turnFrom, angle, request.world?.catScale ?? 1);
                  // The checked departure arc already carries the first
                  // diagonal sideways. Start its clock during that push.
                  if (frameState.startArc) {
                    // Give near reversals more time to bring the hips
                    // around. Leave the launch cadence on shorter cuts alone.
                    const reversal = catLaunchBlend((Math.abs(angle) - 5*Math.PI/6) / (Math.PI/6));
                    frameState.turnDuration *= 1.20 + .11*reversal;
                    frameState.turnOverlap = Math.min(frameState.turnDuration*.96, (floorLeg?.duration ?? journey.duration)*.4);
                  }
                  const strideDistance = WALK_STRIDE * (request.world?.catScale ?? 1) * 1.1;
                  let distance = 0;
                  for (let i = 1; i < route.path.length && distance < strideDistance; i++)
                    distance += Math.hypot(...route.path[i].map((v, k) => v - route.path[i - 1][k]));
                  // Small journeys use smaller first steps, rather than a
                  // full stride that would overshoot their destination.
                  frameState.walkStride = Math.min(WALK_STRIDE, distance / ((request.world?.catScale ?? 1) * 1.1));
                }
              }
            }
          }
        }
      }
      // A toolbar resize reprojects the saved home point. Keep the actual
      // trail landing while accepting the new projection for future changes.
      else if (request.world && (!frameState.ready || (!request.holdLanding &&
        request.homeAnchor?.some((v, i) => v !== frameState.homeAnchor?.[i])))) {
        frameState.position = request.recoveryPosition ?? (!frameState.ready && request.initialPosition ? request.initialPosition : request.world.home);
      }
      if (!request.travel && request.world && Math.abs(frameState.position[1] - FLOOR_Y) < .04
        && (request.previewHeading !== undefined || ['ballToss', 'yarnRoll', 'featherChase', 'box1', 'box2', 'dance', 'excited', 'petLean', 'eating'].includes(request.segments[0]?.name))) {
        // Present the flank to the camera so the large head doesn't hide
        // the back and belly. The petting loops turn the face back to us.
        const sideView = request.segments[0].interactivePet;
        const preview = request.previewHeading !== undefined;
        const yaw = (request.previewHeading ?? (ROOM_VIEW_HEADING - (sideView ? 1.20 : 0))) - frameState.heading;
        const delta = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        if (Math.abs(delta) > (preview ? .35 : sideView ? .08 : Math.PI / 3)) {
          // Keep the nearer cheek visible and use the normal paw-stepping turn.
          const turn = preview || sideView ? delta : delta - Math.sign(delta) * Math.PI / 6;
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
    // A delayed command frame includes time spent in the previous pose.
    // Avoid skipping the initial weight shift when the renderer was busy.
    if (newCommand && elapsed > .05 && (frameState.turnOverlap || request.travel?.legs?.[0]?.animation === 'crawl' || request.commandAttention?.trailFinish))
      elapsed = 1 / 60;
    const onTrail = !!request.activityKey?.startsWith('trail-');
    // Keep wall time down to 8 rendered frames/s and subdivide the
    // traffic sweep below. Still cap long pauses and startup frames.
    const liveTrail = onTrail && request.travel?.apartment && !request.reduceMotion &&
      (!newCommand || frameState.ready && elapsed <= 1 / 8);
    // A long upload frame on replay can skip a whole diagonal of the
    // opening pivot. Keep the checked arc and the stepping clock together.
    const openingTurn = frameState.startArc && frameState.turnElapsed < frameState.turnDuration;
    const frameLimit = openingTurn && elapsed > .05 ? 1 / 30 : liveTrail ? 1 / 8 : 1 / 15;
    const deltaSeconds = request.active ? Math.min(frameLimit, Math.max(0, elapsed)) : 0;
    frameState.expressionTime+=deltaSeconds;
    if(!Number.isFinite(frameState.noticeTime))frameState.noticeTime=2;
    if(frameState.noticeId!==request.commandAttention?.id) {
      frameState.noticeId=request.commandAttention?.id;
      const attention=request.commandAttention;
      // The response to a completed trail starts on the first visible frame.
      frameState.noticeTime=!attention ? 2 : attention.trailFinish ? 0 : Math.max(0,(Date.now()-attention.issuedAt)/1000);
    }
    frameState.noticeTime=Math.min(2,frameState.noticeTime+deltaSeconds);
    const sample = searchClock.value;
    if (sample.searchId === request.id && sample.sampledAt > frameState.lastSample) {
      frameState.lastSample = sample.sampledAt;
      const age = frameState.expressionTime - deltaSeconds - sample.sampledAt;
      // Leave another 40 ms for publication on a slow frame.
      frameState.joinLead = age <= .16 ? .16 : Math.min(.55, age + .04);
    }
    const pending = alternate.value?.route;
    let rerouted = false;
    if (pending) {
      const start = pending.path[0];
      const join = pending.join;
      const lanes = trafficLanes?.value;
      let valid = request.id === pending.id && !request.stopTrail &&
        (pending.revision === undefined || pending.revision === frameState.detours);
      // The next planted foot can be several frames away. Only read the
      // full route at that footfall, or to check a moved resident.
      const early = join !== undefined && frameState.elapsed < join && frameState.passage?.speed !== 0;
      const moved = (q: Vec3, i: number) => {
        const now = lanes?.[i];
        return !now || Math.hypot(q[0]-now[0], q[2]-now[2]) >= .18;
      };
      const alternative = pending.packed && valid && (!early || pending.occupants?.some(moved))
        ? { ...pending, ...unpackTrail(pending.packed) } as typeof pending
        : pending;
      if (alternative.occupants) for (let i = 0; i < alternative.occupants.length; i++) {
        const q = alternative.occupants[i], now = lanes?.[i];
        if (!now || moved(q,i) &&
            (join === undefined || !alternative.legs?.length || !clearsMovedResident(alternative.legs[0],localPoint(now)))) valid = false;
      }
      const waiting = valid && early;
      if (!waiting) alternate.value = {};
      if (valid && !waiting && (join !== undefined
          ? frameState.elapsed >= join && frameState.elapsed - join <= .101 && frameState.passage?.speed !== 0
          : frameState.passage?.speed === 0 && Math.hypot(start[0]-frameState.position[0], start[2]-frameState.position[2]) < .001)) {
        rerouted = true;
        frameState.routePath = alternative.path;
        frameState.bowlStepHeading = undefined;
        frameState.routePaces = alternative.paces ?? [];
        if (alternative.legs) {
          frameState.routeLegs = cacheLegCosts(alternative.legs);
          frameState.detours = (frameState.detours ?? 0) + 1;
          frameState.detourOrigin ??= frameState.position;
          frameState.localDetours = (frameState.localDetours ?? 0) + 1;
        }
        // Multi-leg routes carry their own per-leg timing tables.
        const costs = alternative.legs?.length ? [] : catPathCosts(alternative.path, alternative.paces);
        frameState.routeCosts = costs;
        frameState.routeCost = costs[costs.length-1] ?? 0;
        frameState.routeStart = frameState.position;
        frameState.routeDuration = alternative.duration;
        frameState.routeRamp = alternative.ramp ?? .18;
        frameState.routeStartRate = 0;
        frameState.routeEndRate = request.travel?.through ? catWalkExitRate(alternative.duration, alternative.ramp, 0) : 0;
        frameState.elapsed = join === undefined ? 0 : Math.max(0, frameState.elapsed - join);
        frameState.scanAt = frameState.expressionTime + .28;
        // Preserve the cooldown across a swap. A walker may still occupy
        // the next stride while the replacement route is taking effect.
        frameState.retryAt = Math.max(frameState.retryAt, frameState.expressionTime + .45);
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
        frameState.turnDuration = join === undefined ? detourTurnDuration(frameState.turnAngle,alternative.legs) : 0;
      }
    }
    const turning = frameState.turnElapsed < frameState.turnDuration;
    const turnRemaining = frameState.turnDuration - frameState.turnOverlap - frameState.turnElapsed;
    const sprintDeparture = frameState.floorOnlyTrail && frameState.turnOverlap > frameState.turnDuration * .5;
    if (turning) {
      frameState.turnElapsed = Math.min(frameState.turnDuration, frameState.turnElapsed + deltaSeconds);
      const t = frameState.turnElapsed / frameState.turnDuration;
      // On a running departure load the first diagonal and ease out
      // through the push. Keep the two foot lifts on their own clock.
      frameState.heading = frameState.turnFrom + (sprintDeparture
        ? frameState.turnAngle*(frameState.startArc ? turnTravel(t) : catLaunchBlend((t-.05)/.91))
        : catTurnPose(frameState.turnAngle, t).heading);
    }
    let passage: ReturnType<typeof catPassage> | undefined;
    const travelStep = request.travel;
    const travelDelta=catTravelDelta(deltaSeconds,travelStep,frameState,turning || !!request.reduceMotion);
    const checkTraffic = !turning && !request.reduceMotion && deltaSeconds > 0 &&
        travelStep?.awaitCompletion && !travelStep.jump && !travelStep.bed && !travelStep.bathroom &&
        travelStep.brushSide === undefined && frameState.routePath.length > 1 &&
        frameState.elapsed < frameState.routeDuration && (Math.abs(frameState.position[1] - FLOOR_Y) < .04 || onTrail && frameState.routeLegs.length > 0);
    if (checkTraffic && passageMap && trafficLanes && frameState.routeLegs.length) {
      const shared = trafficLanes.value;
      let lanes = shared;
      // The sweep, forecast and diversion search read the same lane many
      // times per frame. Unpack a nearby forecast once across the JSI boundary.
      if (liveTrail && shared.length > 3) {
        const here = scenePoint(frameState.position);
        for (let i = 0; i < 3; i++) {
          const resident = shared[i];
          if (Math.hypot(resident[0]-here[0], resident[2]-here[2]) >= 6.7) continue;
          lanes = [];
          for (let j = 0, count = shared.length; j < count; j++) {
            const p = shared[j];
            lanes.push([p[0], p[1], p[2]]);
          }
          break;
        }
      }
      // Check the approach and the planted phase separately on a slow
      // frame. A single large step can skip the pre-takeoff traffic check.
      const steps = liveTrail && travelDelta > 1 / 30 ? Math.ceil(travelDelta * 30) : 1;
      const dt = travelDelta / steps;
      for (let i = 0; i < steps; i++) {
        frameState.passage = catRunPassage(frameState.passage, frameState.routeLegs,
          frameState.elapsed, dt, lanes, scenePoint, i ? undefined : frameState.position, onTrail);
        frameState.elapsed += dt * (frameState.passage?.speed ?? 1);
      }
      // Prevent ping-pong in one aisle. A new part of a long trail gets
      // its own attempts, while the revision still rejects stale plans.
      const origin = frameState.detourOrigin;
      if (origin && Math.hypot(origin[0]-frameState.position[0],origin[2]-frameState.position[2]) > 2.5) {
        frameState.detourOrigin = undefined;
        frameState.localDetours = 0;
      }
      if (onTrail && !request.stopTrail && lanes.length >= 3 && (frameState.localDetours ?? 0) < 8) {
        const stopped = frameState.passage?.speed === 0;
        const now = frameState.expressionTime;
        let search = stopped && now >= frameState.retryAt && ((frameState.passage?.held ?? 0) >= .10 ||
          frameState.routeLegs.some(leg => leg.kind === 'hop'));
        if (!stopped && !alternate.value?.route && now >= frameState.scanAt) {
          frameState.scanAt = now + .16;
          const here = scenePoint(frameState.position);
          for (let i = 0; i < 3; i++) {
            if (Math.hypot(lanes[i][0]-here[0], lanes[i][2]-here[2]) >= 6.7) continue;
            search = trailConflict(frameState.routeLegs, frameState.elapsed, lanes, scenePoint, frameState.joinLead);
            break;
          }
        }
        if (search) {
          // Recheck after the oncoming resident brakes. A later retry
          // can miss the gap that just opened beside a door jamb.
          if (stopped) {
            const firstRetry = lanes.length > 3 ? .12 : .2;
            frameState.retryAt = now + ((frameState.passage?.held ?? 0) < .47 ? firstRetry : .75);
          }
          // Keep the first join responsive. On a replacement approach,
          // let the resident take another step before solving the jump
          // grid again. The swept brake above still runs every frame.
          else {
            const step = catMotionTiming(frameState.routeLegs, frameState.elapsed);
            const braking = (frameState.passage?.speed ?? 1) < .95 && step.actionDuration - step.actionTime < 1.6 &&
              frameState.routeLegs[step.index + 1]?.kind === 'hop';
            frameState.scanAt = now + (lanes.length > 3 && (braking ||
              frameState.detours > 0 && frameState.routeLegs.some(leg => leg.kind === 'hop')) ? .32 : .12);
          }
          replan(request.id, frameState.position, frameState.routePath[frameState.routePath.length - 1],
            [lanes[0], lanes[1], lanes[2]], { legs: !rerouted && savedRoute?.id === request.id
                ? savedRoute.encodedLegs : frameState.routeLegs, elapsed: frameState.elapsed,
              moving: !stopped, revision: frameState.detours });
        }
      }
    } else if (checkTraffic && passageMap && trafficLanes) {
      const sample = (t: number) => scenePoint(catPathPoint(frameState.routePath,
        catTravelProgress(t, frameState.routeDuration, frameState.routeRamp, frameState.routeStartRate, frameState.routeEndRate),
        frameState.routePaces, frameState.routeCosts));
      const shared = trafficLanes.value;
      const lanes: Vec3[] = [];
      for (let i=0; i<shared.length; i++) lanes.push(shared[i]);
      passage = catPassage(frameState.passage, sample, frameState.elapsed, frameState.routeDuration, travelDelta, lanes, passageMap);
      frameState.passage = passage.state;
      frameState.elapsed = passage.elapsed;
      if (passage.state.speed === 0 && passage.state.delay > .65 && frameState.expressionTime >= frameState.retryAt && lanes.length>=3) {
        frameState.retryAt = frameState.expressionTime + 1.2;
        replan(request.id, passage.position, sample(frameState.routeDuration), [lanes[0], lanes[1], lanes[2]]);
      }
    } else frameState.elapsed += turning ? Math.min(deltaSeconds, Math.max(0, deltaSeconds - turnRemaining)) : travelDelta;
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
    let jumpLook = 0, dropLook=0, crawlExit=false, sprintCrawl=false, linkedLanding=false, dropTurn=false;
    let flightArc: number | undefined;
    let launch: CatLaunch | undefined;
    let sinceTakeoff = 0, takeoffTime = 0, pushWindow: number | undefined, landingWalk = false;
    let liftFirstCarry = 0;
    let tailClearance = 0, tailTuck = 0;
    let turnPhase: number | undefined;
    let stridePath: Vec3[] | undefined;
    let trailLength:number|undefined,trailBend:number|undefined;
    let floorStride:Vec3|undefined;
    let stepTo:Vec3|undefined, stepTravel=0, stepLaunch=false, tailSweep=0, tailBearing=0, dropBalance=0;
    let landingTurn=0, contactTravel=0, contactPhase=0, transferSide=0, transferForward=0;
    let bookcaseTurn=false, boardLaunch=false;
    let board: [Vec3,Vec3] | undefined;
    let shelfLoad=0, landingLook=0, highTransfer=false, rebound=0, pushCompression=0, duck=0;
    // Seconds left before a drawn trail stops on the floor.
    let finishLeft = Infinity, strideLeft = Infinity;
    let finishPose: { position: Vec3; ahead: Vec3 } | undefined;
    let steer = 0, bank = 0, cutAngle = 0, linkedBend = false, openSprint = false, runningPhase:number|undefined, runningJump=false, runUp=false;
    let routeAnimation: string | undefined;
    let lookAhead: Vec3 | undefined, nextStride: number | undefined;
    let trailCanStop = false;
    let gazeAhead: Vec3 | undefined;
    if (journey?.path.length) {
      // Shared arrays do not expose slice in Filament's Worklets Core runtime.
      const path = frameState.routePath;
      if (turning && frameState.elapsed <= 0) {
        frameState.position = frameState.routeStart;
        turnPhase = frameState.turnElapsed / frameState.turnDuration;
      }
      else if (frameState.routeLegs.length && !request.reduceMotion) {
        let sample = catMotionSample(frameState.routeLegs, frameState.elapsed);
        // A late join has already covered part of the old line. The new
        // curve can be slightly shorter. Give it only the distance left
        // in this frame, without moving the paws off the checked path.
        if (rerouted && pending?.join !== undefined) {
          const gap = Math.hypot(sample.position[0]-previousPosition[0], sample.position[2]-previousPosition[2]);
          const excess = gap - CAT_GALLOP_SPEED*deltaSeconds;
          if (excess > 0) {
            frameState.elapsed = Math.max(0, frameState.elapsed - excess/CAT_GALLOP_SPEED);
            sample = catMotionSample(frameState.routeLegs, frameState.elapsed);
          }
        }
        // If a resident stepped into the next jump during flight, land
        // facing forward. Keep a separate pivot in case the lane reopens
        // before the planner can offer a new perch.
        if (liveTrail && sample.kind === 'hop' && sample.contactPhase > 0 &&
            sample.actionTime - sample.takeoffTime - (frameState.routeLegs[sample.index].flightSeconds ?? 0) <= deltaSeconds + 1e-6) {
          const index = sample.index, landing = frameState.routeLegs[index], next = frameState.routeLegs[index+1];
          const lanes = trafficLanes?.value;
          if (landing.landingTurn && !landing.stepTo && !landing.landingWalk && !landing.runningPush &&
              next?.kind === 'hop' && !next.turnDuration && !next.runningPush && !next.stepTo &&
              next.path[0][1] > FLOOR_Y+.1 && next.path[1][1] > FLOOR_Y+.1 && lanes && lanes.length >= 3 &&
              flightBlocked(scenePoint(next.path[0]), scenePoint(next.path[1]), lanes, Infinity)) {
            const pivot = catTurnDuration(landing.landingTurn);
            frameState.routeLegs = frameState.routeLegs.map((leg,i) => i === index ? { ...leg, landingTurn: undefined }
              : i === index+1 ? { ...leg, duration: leg.duration+pivot, turnDuration: pivot } : leg);
            frameState.routeDuration += pivot;
            rerouted = true;
            sample = catMotionSample(frameState.routeLegs, frameState.elapsed);
          }
        }
        if (frameState.startArc && (rerouted || frameState.elapsed >= frameState.startArc.end)) frameState.startArc = undefined;
        frameState.position = frameState.startArc ? arcPoint(sample.position,frameState.elapsed,frameState.startArc) : sample.position;
        // A release in flight must wait for paw contact. Stand up only
        // after leaving the narrow tunnel, never through the seat.
        // A cat held before takeoff still stands on its support.
        const waiting = frameState.passage?.speed === 0;
        const occupied = waiting && (frameState.passage?.held ?? 0) > TRAIL_PATIENCE && onTrail;
        if (request.stopTrail || occupied) trailCanStop = sample.kind === 'hop'
          ? waiting || sample.progress >= CAT_JUMP_TOUCHDOWN : sample.animation !== 'crawl' || waiting && sample.actionTime <= .07;
        walking = sample.kind === 'walk' && (!sample.animation || sample.animation === 'crawl') && frameState.elapsed < frameState.routeDuration;
        if(walking) {
          board=frameState.routeLegs[sample.index].board;
          trailLength=frameState.routeLegs[sample.index].trailLength;
          trailBend=sample.trailBend;
          steer=sample.steer;
          nextStride=sample.nextStride;
          bank=sample.bank;
          openSprint=sample.openSprint;
          cutAngle=sample.cutAngle;
          linkedBend=sample.linkedBend;
          const next=frameState.routeLegs[sample.index+1];
          runUp=!!next?.runningPush;
          if (trailLength!==undefined && !next && !board && !journey?.through) {
            finishLeft = frameState.routeDuration-frameState.elapsed;
            finishPose = sample;
          }
          const remaining=sample.actionDuration-sample.actionTime;
          strideLeft=remaining;
          if(trailLength && next?.kind==='hop' && !next.turnDuration && next.path[1][1]-next.path[0][1]>1.55*scale)
            shelfLoad=catLaunchBlend(1-remaining/.29);
          if(shelfLoad && next?.gatherSeconds && frameState.routeLegs[sample.index].supportId)
            pushCompression=.112*catLaunchBlend((.26-remaining)/.29);
          if(next?.runningPush && sample.animation==='crawl' && !request.reduceMotion) {
            crawlExit=true;
            expressionFrom=next.path[0];
            // Four extended strides, then space for the compact push-off.
            const origin=frameState.routeStart;
            sprintCrawl=sample.index===0 && !frameState.walkOffset &&
              Math.hypot(expressionFrom[0]-origin[0],expressionFrom[2]-origin[2])>=5.85*scale;
          }
          if(next?.runningPush && remaining<=next.runningPush) {
            // Compress on the last running stride. Muscle recruitment
            // and the jump clock overlap without freezing the floor path.
            takeoffTime=next.runningPush;
            sinceTakeoff=-remaining;
            runningPhase=CAT_JUMP_TAKEOFF*(1-remaining/takeoffTime);
            frameState.jumpDuration=takeoffTime/CAT_JUMP_TAKEOFF;
            expressionFrom=next.path[0];expressionTo=next.path[next.path.length-1];
            launch=next.launch;flightArc=next.arcHeight;landingWalk=!!next.landingWalk;
            gazeAhead=expressionTo;
          }
        }
        // A short step on a cushion has no floor curvature sample. Use
        // only its own path, never scan every point in the apartment or
        // borrow a bend from a later pass through the same coordinates.
        if (walking) stridePath = frameState.routeLegs[sample.index].path;
        hopPhase = sample.kind === 'hop' ? sample.progress : undefined;
        turnPhase = sample.kind === 'turn' ? sample.progress : undefined;
        routeAnimation = sample.kind === 'turn' ? 'turn' : sample.animation;
        if (sample.kind === 'hop') {
          jumpHeading = sample.heading; frameState.jumpDuration = sample.actionDuration;
          const leg=frameState.routeLegs[sample.index];expressionFrom=leg.path[0];expressionTo=leg.path[leg.path.length-1];
          runningJump=!!leg.runningPush;
          if(expressionFrom[1]-expressionTo[1]>2.1*scale)
            dropBalance=-Math.sign(frameState.routeLegs[sample.index-1]?.landingTurn || 1);
          highTransfer=expressionFrom[1]>FLOOR_Y+.01 && (leg.gatherSeconds!==undefined ||
            !!frameState.routeLegs[sample.index-1]?.trailLength && expressionTo[1]-expressionFrom[1]>2.1*scale);
          jumpLook=sample.headTurn??0;
          landingTurn=leg.landingTurn??0;
          contactPhase=sample.contactPhase;
          contactTravel=sample.contactTravel;
          if(!landingTurn && leg.animation==='jumpOff' && (!leg.supportId || leg.landingWalk))floorStride=leg.stepTo;
          else stepTo=leg.stepTo;
          bookcaseTurn=!!leg.bookcaseStep && !!stepTo && Math.abs(landingTurn)>.85;
          stepTravel=sample.stepTravel;
          stepLaunch=!!frameState.routeLegs[sample.index-1]?.stepTo;
          boardLaunch=!!frameState.routeLegs[sample.index-1]?.bridgeRecovery;
          const corner=stepLaunch ? frameState.routeLegs[sample.index-1] : leg;
          if(corner.stepTo && corner.landingTurn && Math.abs(corner.landingTurn)>.85 && corner.launch) {
            const v=corner.launch.velocity;
            // Clear the near hind paw before the bookcase wrist exchange.
            const follow=stepLaunch ? 1 : bookcaseTurn ? catLaunchBlend((sample.contactPhase-.17)/.66)
              : catLaunchBlend((sample.contactPhase-.26)/.69);
            tailBearing=Math.atan2(v[0],v[2])+follow*corner.landingTurn+
              (.94*follow-.38)*Math.sign(corner.landingTurn);
            tailSweep=stepLaunch ? 1-catLaunchBlend((sample.actionTime-.095)/.27)
              : catLaunchBlend(sample.contactPhase/.36);
          }
          const exit=frameState.routeLegs[sample.index+1];
          // A falling prop can turn the ears, but a linked jump needs
          // the eyes and spine committed to the next landing.
          linkedLanding=exit?.kind==='hop' && !!exit.gatherSeconds;
          dropTurn=!!leg.pairedCatch;
          // Once both wrists are braced, look down the next flight.
          // The neck leads until the shoulders and hips come around.
          if(dropTurn)dropLook=.61*landingTurn*catLaunchBlend(contactPhase/.4)*(1-contactTravel);
          // Fold into the next launch without returning to a neutral
          // standing pose between jumps. Hips load more for a high step.
          if(leg.gatherSeconds!==undefined) {
            if(!landingTurn && leg.runningPush && exit?.gatherSeconds!==undefined && exit.gatherSeconds>.15) {
              // Land behind the wrists and keep moving over them as
              // the hindquarters compress for the high climb.
              const left=sample.actionDuration-sample.actionTime;
              transferForward=-.068*catLaunchBlend((sample.progress-.70)/.075)*
                (1-catLaunchBlend((sample.progress-.775)/.225))
                -.011*catLaunchBlend((sample.progress-.62)/.12)*(1-catLaunchBlend((sample.progress-.775)/.080))
                -.156*catLaunchBlend((sample.progress-.58)/.12)*(1-catLaunchBlend((.065-left)/.245));
            }
            if(exit?.gatherSeconds!==undefined && sample.progress>CAT_JUMP_TOUCHDOWN) {
              shelfLoad=(exit.gatherSeconds>.15 ? 1 : .68)*catLaunchBlend((sample.progress-CAT_JUMP_TOUCHDOWN)/.19);
              rebound=catLaunchBlend((sample.progress-.795)/.205);
              // Keep part of the landing flexion in reserve until the
              // departing stride. Avoid bottoming out on the clip seam.
              if(leg.runningPush && !landingTurn) {
                const reserve=catLaunchBlend((sample.progress-.81)/.10);
                const vertical=.15*(1-catLaunchBlend((sample.progress-.89)/.11))*reserve;
                rebound-=.34*reserve+vertical;
                // This final compression is vertical. Counter the
                // forward component of the ordinary rebound offset.
                transferForward+=.028*vertical;
              }
              if(landingTurn && leg.launch) {
                // Continue over the catching wrist in the incoming world
                // direction, then gather behind the next push. The support
                // and all loaded pads stay fixed as the spine moves.
                const v=leg.launch.velocity, u=sample.contactPhase;
                const carry=Math.min(.13,(stepTo ? .020 : .018)*Math.hypot(v[0],v[2])/METRES_PER_RIG_UNIT);
                const travel=carry*16*u*u*(1-u)*(1-u);
                const yaw=Math.atan2(v[0],v[2])-sample.heading!;
                transferSide=travel*Math.sin(yaw);
                // Start uncoiling over the last 70 ms of recovery, so
                // the two clips share forward velocity at their seam.
                const left=sample.actionDuration-sample.actionTime;
                const drive=catLaunchBlend((.07-left)/(.07+exit.gatherSeconds));
                // Flex into a long lateral leap while the paws are still
                // exchanging, then extend through the measured push time.
                if(stepTo && exit.launch && exit.animation==='jumpOn') {
                  pushCompression=leapLoad(exit.launch.velocity,-left,exit.gatherSeconds);
                  // On a narrow step the limbs have little room to
                  // exchange. Absorb the catch without lifting between
                  // the forepaw and hindpaw loading peaks.
                  if(Math.abs(landingTurn)<.85) {
                    rebound-=.35*catLaunchBlend((sample.progress-.70)/.059)*
                      (1-catLaunchBlend((sample.progress-.759)/.114));
                  } else if(bookcaseTurn) {
                    // Finish absorbing the catch before the shoulders
                    // rise slightly over the first swinging wrist.
                    rebound-=.17*catLaunchBlend((u-.35)/.27)*(1-catLaunchBlend((u-.62)/.6));
                  } else {
                    rebound-=.46*catLaunchBlend((u-.24)/.28)*(1-catLaunchBlend((u-.58)/.52));
                  }
                }
                // A short shelf step loads earlier, while the incoming
                // velocity can still carry the chest over the wrists.
                const load=turnGather(!!stepTo,landingTurn,u);
                transferForward=travel*Math.cos(yaw)-load*(1-drive);
                if(stepTo && exit.animation==='jumpOn')
                  transferForward-=.010*catLaunchBlend((.115-left)/.060)*catLaunchBlend(left/.055);
              }
            }
            if(frameState.routeLegs[sample.index-1]?.gatherSeconds!==undefined && sample.progress<CAT_JUMP_TAKEOFF) {
              shelfLoad=(leg.gatherSeconds>.15 ? 1 : .68)*(1-catLaunchBlend((sample.progress-.10)/.10));
              const approach=frameState.routeLegs[sample.index-1];
              if(approach.landingTurn) {
                if(stepLaunch && leg.launch && leg.animation==='jumpOn')
                  pushCompression=leapLoad(leg.launch.velocity,sample.actionTime,sample.takeoffTime);
                const load=turnGather(stepLaunch,approach.landingTurn,1);
                transferForward=-load*(1-catLaunchBlend((.07+sample.actionTime)/(.07+sample.takeoffTime)));
              }
              // The drop clip starts with a longer upright hold.
              rebound=1-catLaunchBlend(leg.animation==='jumpOff' ? (sample.progress-.055)/.125 : sample.progress/.085);
              // After a straight, level catch the hind legs are already
              // loaded. Hold that weight through the next clip's upright
              // opening, then release it as the forepaws leave the ledge.
              if(leg.animation==='jumpOn' && !approach.runningPush && !approach.landingTurn &&
                Math.abs(approach.path[0][1]-expressionFrom[1])<.1*scale)
                rebound=1-catLaunchBlend((sample.progress-.032)/.09);
              if(leg.animation==='jumpOn' && approach.runningPush && !approach.landingTurn)
                rebound-=.34*(1-catLaunchBlend(sample.actionTime/.057));
              if(leg.animation==='jumpOn' && stepLaunch && Math.abs(approach.landingTurn??0)>=.85)
                rebound-=.045*(1-catLaunchBlend(sample.actionTime/.026));
              if(leg.animation==='jumpOn' && approach.runningPush && !approach.landingTurn && leg.gatherSeconds>.15) {
                const phase=sample.progress;
                transferForward+=.116*catLaunchBlend(phase/.12)*(1-catLaunchBlend((phase-.12)/.08))
                  -.156*(1-catLaunchBlend((.065+sample.actionTime)/.245));
              }
              if(leg.animation==='jumpOn' && approach.landingTurn) {
                // The authored standing jump rocks back for its own
                // crouch. The linked turn already loaded the hind legs.
                // Cancel the second setback before the pads leave.
                const phase=sample.progress;
                const release=catLaunchBlend(phase/.12)*(1-catLaunchBlend((phase-.12)/(CAT_JUMP_TAKEOFF-.12)));
                transferForward+=.115*release;
                rebound-=(stepLaunch && Math.abs(approach.landingTurn)>.85 ? .35 : .65)*catLaunchBlend((phase-.045)/.065)*(1-catLaunchBlend((phase-.11)/.075));
              }
            }
            // After catching a short step, carry the shoulders along
            // the outgoing bearing. Keep the extension through thrust
            // and let the pelvis catch up during the airborne stretch.
            const previous=frameState.routeLegs[sample.index-1];
            if(exit?.launch && exit.gatherSeconds && (stepTo || leg.runningPush && !landingTurn || landingTurn && exit.animation==='jumpOff')) {
              const time=sample.actionTime-sample.actionDuration-exit.gatherSeconds;
              const offset=strideCarry(time,leg,exit.animation==='jumpOff');
              const v=exit.launch.velocity,yaw=Math.atan2(v[0],v[2])-sample.heading!;
              transferForward+=offset*Math.cos(yaw);
              transferSide+=offset*Math.sin(yaw);
            }
            if(previous?.stepTo || previous?.runningPush && !previous.landingTurn || previous?.landingTurn && leg.animation==='jumpOff')
              transferForward+=strideCarry(sample.actionTime-sample.takeoffTime,previous,leg.animation==='jumpOff');
          }
          if(leg.runningPush && leg.landingWalk && landingTurn && exit?.kind==='walk' && exit.supportId && !exit.turnDuration) {
            // Carry the shoulders over the planted wrists into the first
            // tabletop step, even while the ballistic root is stationary.
            transferForward-=.055*catLaunchBlend((sample.progress-.54)/.16)*(1-catLaunchBlend(contactPhase));
          }
          if (leg.landingWalk && exit?.turnDuration && exit.trailLength && sample.progress>CAT_JUMP_TOUCHDOWN) {
            const to=exit.path[1],at=exit.path[0];
            const yaw=Math.atan2(to[0]-at[0],to[2]-at[2])-sample.heading!;
            landingLook=Math.max(-.36,Math.min(.36,Math.atan2(Math.sin(yaw),Math.cos(yaw))))*
              catLaunchBlend((sample.progress-CAT_JUMP_TOUCHDOWN)/.18);
          }
          if(!leg.turnDuration && frameState.routeLegs[sample.index-1]?.trailLength && expressionTo[1]-expressionFrom[1]>1.55*scale)
            shelfLoad=1-catLaunchBlend((sample.progress-.10)/.10);
          if(shelfLoad && leg.gatherSeconds && frameState.routeLegs[sample.index-1]?.trailLength)
            pushCompression=.112*catLaunchBlend((.26+sample.actionTime)/.29)*(1-catLaunchBlend((sample.progress-.025)/.105));
          launch = leg.launch;
          landingWalk = !!leg.landingWalk;
          takeoffTime = sample.takeoffTime;
          sinceTakeoff = sample.actionTime - takeoffTime;
          if (leg.ballistic) flightArc = leg.arcHeight;
          else liftFirstCarry = catLiftFirstCarry(sample.progress, leg.arcHeight ?? .35, scale);
          // Curl before the rump clears a tall rail. Waiting for the first
          // intersection leaves the trailing tip behind the cushion.
          if (leg.overBackrest && expressionTo[1] > expressionFrom[1])
            tailClearance = catLaunchBlend((sample.progress-.38)/.25) * (1-catLaunchBlend((sample.progress-.67)/.23));
          // Lift before the hips pivot past objects behind the landing pad.
          // Carry the weight a centimetre forward over the braced wrists.
          if (leg.tuckTail && !request.reduceMotion) {
            tailTuck = catLaunchBlend(contactPhase/.32) * catLaunchBlend((1-contactPhase)/.27);
            transferForward += .04 * tailTuck;
          }
        }
        const stride=tableStride(frameState.routeLegs,sample);
        if(stride) {
          // Follow the shared turn directly. Filtering the walk alone
          // would reset the angular speed at the clip boundary.
          jumpHeading=sample.heading;
          transferForward+=stride.forward;
          transferSide+=stride.side;
        }
        lookAhead = sample.ahead;
        if (runningPhase===undefined) gazeAhead = sample.gaze;
        maximumGait = sample.gait ?? maximumGait;
        if (sample.kind === 'turn' && routeAnimation !== 'sit') {
          if (frameState.turnLeg !== sample.index) {
            frameState.turnLeg = sample.index;
            frameState.launchStarted = false;
            frameState.turnOverlap = 0;
            frameState.landingPending = false;
            frameState.standingPending = frameState.routeLegs[sample.index].kind === 'walk';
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
        flightArc = frameState.jumpArcHeight;
        launch = frameState.jumpLaunch;
        landingWalk = !!journey.walkAfterLanding;
        if (frameState.preparedJump) pushWindow = frameState.jumpDuration * (CAT_JUMP_TAKEOFF-CAT_JUMP_PREPARE);
        takeoffTime = frameState.jumpDuration * CAT_JUMP_TAKEOFF;
        sinceTakeoff = hopPhase * frameState.jumpDuration - takeoffTime;
        routeAnimation = segment.name;
        const t = Math.max(0, Math.min(1, (hopPhase - CAT_JUMP_TAKEOFF) / (CAT_JUMP_TOUCHDOWN - CAT_JUMP_TAKEOFF)));
        const first = frameState.jumpFrom, last = path[path.length - 1];
        expressionTo=last;
        const aim=catJumpAim(first,last,t,journey.landingHeading);
        // A nearly aligned seat exit can finish turning over the planted hind paws.
        const gather = Math.min(1,hopPhase/CAT_JUMP_TAKEOFF);
        jumpHeading = aim.heading + frameState.gatherYaw*(1-gather*gather*(3-2*gather));
        jumpLook = aim.headTurn;
        frameState.position = launch ? catFlightPoint(first, launch, t)
          : catJumpPoint(first, last, t, frameState.jumpArcHeight, true);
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
    // Spread the turn along a wall over the last two braking steps.
    // Keep full steering authority through the preceding sprint.
    const finish = finishLeft < 1.05
      ? frameState.routeLegs[frameState.routeLegs.length-1] : undefined;
    const wallBrake = finish?.exitTurnTime && !finish.supportId;
    // A reroute can last a full loop. Keep the compact gait while
    // passing the resident, then release it on a checked open stretch.
    let avoiding = frameState.localDetours > 0;
    if (avoiding && openSprint && trafficLanes && (frameState.passage?.speed ?? 1) > .95) {
      const here = scenePoint(frameState.position), lanes = trafficLanes.value;
      avoiding = lanes.length < 3;
      for (let i=0;i<3 && !avoiding;i++)
        avoiding = Math.hypot(lanes[i][0]-here[0],lanes[i][2]-here[2]) < 1.03;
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
      // On a tight arc the tangent can rotate faster than the normal
      // steering limit. If the hips are already out, let the shoulders
      // keep up so the body doesn't straighten halfway through the slide.
      const slip = frameState.skid?.yaw ?? 0;
      const sliding = openSprint && !avoiding && trailBend !== undefined && slip*bank > 0
        ? catLaunchBlend((Math.abs(slip)-.22)/.24)*catLaunchBlend((trailBend-1.6)/1.2) : 0;
      // After a dropped frame the ordinary turn still follows elapsed
      // time. Limit the extra shoulder lead to one 30 Hz stride sample.
      const reversal = sliding*catLaunchBlend((Math.abs(slip)-.46)/.08);
      const steeringLimit = deltaSeconds*(trailBend === undefined ? 6 : wallBrake && finishLeft < .75 ? 3.65 : 4.8)
        + (2.45*sliding + 1.15*reversal)*Math.min(deltaSeconds,1/30);
      const maxTurn = landingStride ? Math.min(steeringLimit, 2.5*moved/scale) : steeringLimit;
      // On a loaded reversal the exit tangent can outrun the ordinary
      // heading filter. Catch up before the rear paws regain traction.
      const response = 14 + 10*reversal;
      const settle = 1 - Math.exp(-deltaSeconds * response);
      // The aim keeps moving during a frame. Taking its final value for the
      // whole frame swings the chest into a bend early at low display rates.
      const sweep = trailBend !== undefined && frameState.trailAim !== undefined && deltaSeconds > 0
        ? Math.atan2(Math.sin(desiredHeading-frameState.trailAim),Math.cos(desiredHeading-frameState.trailAim)) : 0;
      const early = sweep ? sweep * (settle/(deltaSeconds*response) - 1 + settle) : 0;
      frameState.heading += Math.max(-maxTurn, Math.min(maxTurn, turn * settle - early));
    }
    frameState.trailAim = trailBend !== undefined && jumpHeading === undefined ? desiredHeading : undefined;
    const perched = journey?.treePlay && !journey.jump && frameState.position[1] > FLOOR_Y + .1;
    const staggeredCatch=!!(dropBalance && launch && expressionTo && expressionTo[1]<=FLOOR_Y+.01);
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
    const curveStride=trailBend!==undefined ? Math.max(.48,WALK_STRIDE/Math.max(1,trailBend*scale*1.8))
      : walking && !crawling && !request.reduceMotion
      ? catCurveStride(stridePath ?? frameState.routePath,frameState.position,scale) : WALK_STRIDE;
    const onCurve = curveStride < WALK_STRIDE - .01;
    if (walking && (frameState.turnOverlap > 0 || supportCapture) && !frameState.launchStarted && turningRig) {
      if (supportCapture) {
        frameState.turnFrom = frameState.heading;
        frameState.turnAngle = 0;
        frameState.turnFeet = [];
        frameState.turnNeutral = [];
        const path = stridePath ?? frameState.routePath;
        const end = path[path.length-1];
        frameState.walkStride = Math.min(curveStride,Math.max(.05,(trailLength ?? Math.hypot(...end.map((v,k)=>v-frameState.position[k])))/(scale*1.1)));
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
      // A closed loop can be many strides long even with coincident ends.
      const total=(trailLength ?? Math.hypot(...end.map((v,k)=>v-frameState.routeStart[k])))/scale;
      const target=Math.min(curveStride,Math.max(.05,total/1.1));
      frameState.walkStride+=Math.max(-deltaSeconds*1.1,Math.min(deltaSeconds*1.1,target-frameState.walkStride));
      frameState.walkOffset=phase-frameState.distance/(frameState.walkStride*scale);
    }
    const strideCorrection = frameState.bowlStepHeading === undefined && frameState.launchStarted && frameState.walkStride < WALK_STRIDE - .0001
      && (walking || arrivedWalk && frameState.elapsed - frameState.routeDuration < .12);
    const posingFeet = steppingTurn || launching || strideCorrection;
    const rawSpeed = (walking || arrivedWalk && journey.through) && deltaSeconds > 0 ? moved / (deltaSeconds * scale) : 0;
    const priorSpeed = frameState.gaitSpeed;
    frameState.gaitSpeed += (rawSpeed - frameState.gaitSpeed) * (1 - Math.exp(-deltaSeconds * 12));
    // On a short trail the speed filter and the clip fade can consume
    // most of a stride. Let measured acceleration lead the trot-to-run
    // switch, retaining the filtered speed for braking and the force model.
    const trailSprint = !!journey?.apartment && onTrail && trailLength!==undefined && maximumGait==='run';
    // The trail gaze follows the next 480 ms of the same path. Avoid
    // changing leads for a fraction of a stride between two tight bends.
    if (trailSprint && !runUp && frameState.gait!=='run' && gazeAhead &&
        Math.hypot(gazeAhead[0]-frameState.position[0],gazeAhead[2]-frameState.position[2]) < CAT_GAITS.run.stride*scale)
      maximumGait='trot';
    // Trade the last gallop flights for footfalls placed along the braking
    // path. A slower suspension would leave the cat hanging in the air.
    if (!trailSprint || finishLeft===Infinity) frameState.stopPaws = frameState.stopTrace = undefined;
    if (approachingDoor && (newCommand || frameState.expressionTime >= frameState.doorScan)) {
      frameState.doorScan = frameState.expressionTime + .16;
      const door = onTrail && !request.stopTrail && !request.reduceMotion && apartmentOffset &&
        frameState.routeLegs.length === 1 && frameState.elapsed < frameState.routeDuration
        ? trailDoorAhead(frameState.routeLegs[0], frameState.elapsed, apartmentOffset) : 0;
      if (door !== approachingDoor.value) approachingDoor.value = door;
    }
    // Publish only the final floor approach. A crossing earlier in
    // the same loop must not wake a dog sleeping near the flag.
    if (approachingFlag) {
      // Include the dog's braking time before it reaches the flag.
      const ending = onTrail && finishLeft < 2.2 && !request.stopTrail && !request.reduceMotion;
      if (ending && (!approachingFlag.value || newCommand)) {
        const path = frameState.routePath, end = path[path.length-1];
        if (end && end[1] < FLOOR_Y+.04) approachingFlag.value = scenePoint(end);
      } else if (!ending && approachingFlag.value) approachingFlag.value = undefined;
    }
    const sprintStop = !!frameState.stopPaws;
    if (sprintStop) maximumGait='trot';
    const gaitSpeed = trailSprint && frameState.gait==='trot'
      ? frameState.gaitSpeed + .65*Math.max(0, rawSpeed-frameState.gaitSpeed) : frameState.gaitSpeed;
    // The paws keep the rhythm of the run while they slip through a
    // hairpin. Dropping to a trot would plant both hinds mid-slide.
    const slideAngle = Math.abs(frameState.skid?.yaw ?? 0);
    // On a loaded reversal the pads can still be spinning when the
    // body slows below a trot. A traffic brake must release the stride.
    const slideFloor = slideAngle > .35 && (frameState.passage?.speed ?? 1) > .9 ? .4 : .6;
    const slipping = trailSprint && openSprint && !avoiding && frameState.gait==='run' && maximumGait==='run'
      && slideAngle>.10 && frameState.gaitSpeed*scale>slideFloor;
    const nextGait = arrivedWalk && journey.through ? frameState.gait : walking && !crawling && !posingFeet && !request.reduceMotion
      ? sprintStop ? 'trot' : slipping ? 'run' : catSpeedGait(gaitSpeed, frameState.gait, maximumGait) : 'walk';
    const gait = clips[nextGait] ? nextGait : 'walk';
    if (gait !== frameState.gait) {
      let phase = frameState.distance / (frameState.walkStride * scale) + frameState.walkOffset;
      if (walking && turningRig && !posingFeet && !request.reduceMotion) {
        const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
        const paws = turningRig.legs.map((leg, i) => {
          const paw = frameState.driveStep?.paw===i && frameState.driveStep.reference
            ? frameState.driveStep.reference : transformManager.getWorldTransform(leg.paw).translation;
          return { forward: ((paw[0]-frameState.position[0])*sin + (paw[2]-frameState.position[2])*cos)/scale - (leg.rear ? -.43 : .40),
            grounded: paw[1] - previousLift(i) < previousPosition[1] + .108*scale };
        });
        phase = matchCatGaitPhase(gait, phase, paws);
      }
      frameState.walkStride = CAT_GAITS[gait].stride;
      frameState.walkOffset = phase - frameState.distance / (frameState.walkStride * scale);
      frameState.gait = gait;
      frameState.gallopReach = 0;
    } else if (sprintStop && gait === 'trot') {
      // Stretch the trunk's rhythm over the longer, faster steps.
      const phase = frameState.distance / (frameState.walkStride * scale) + frameState.walkOffset;
      frameState.walkStride = CAT_GAITS.trot.stride * Math.max(1, Math.min(1.8, frameState.gaitSpeed * scale / 1.6));
      frameState.walkOffset = phase - frameState.distance / (frameState.walkStride * scale);
      frameState.gallopReach = 0;
    } else if (trailSprint && gait === 'run') {
      // Keep the extension fixed in flight. A planted paw stays at
      // its world-space anchor as the next foot adjusts its reach.
      const naive = frameState.distance / (frameState.walkStride * scale) + frameState.walkOffset;
      const prior = naive - moved / (frameState.walkStride * scale);
      if (!catGallopAirborne(prior)) frameState.gallopReach = catGallopReach(frameState.gaitSpeed);
      // A slipping stride covers less floor. Keep the four limbs on
      // one clock and spend the extra cycles only during a loaded cut.
      const slip = openSprint && !runUp && !board && !avoiding && !sprintStop
        ? catLaunchBlend((slideAngle-.22)/.17) : 0;
      // Through a hairpin the body slows much more than the paws. Let
      // them drive on near the entry speed unless traffic holds the cat.
      const drive = (frameState.passage?.speed ?? 1) > .9 ? 1.25*frameState.entrySpeed*deltaSeconds : 0;
      // The paws spin up as a slide is held. A brief cut keeps its beat.
      const spin = .32 + .15*catLaunchBlend(((frameState.skid?.grip ?? 0)-.66)/.2);
      const stroke = (moved + slip*Math.max(spin*moved, drive-moved)) / scale;
      frameState.walkOffset += catGallopPhase(prior, stroke, frameState.gallopReach) - naive;
    } else frameState.gallopReach = 0;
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
    const clipStride = crawling ? .8 : frameState.walkStride;
    // Let the neck reach forward as the shoulders extend into gallop.
    // The skull counters most of the pitch to keep looking down the route.
    const striding = walking && !crawling && !request.reduceMotion;
    const sprinting = striding && frameState.gait === 'run';
    const onFloor = striding && !runUp && !posingFeet && !board && runningPhase===undefined && hopPhase===undefined
      && frameState.position[1] <= FLOOR_Y+.05*scale;
    const floorSprint = sprinting && onFloor;
    // Keep pushing through a traffic slowdown even when the distance
    // clock stalls. Ease off if a resident has sealed the aisle.
    const checked = onFloor && onTrail && journey?.apartment && !sprintStop && strideLeft > .22 && !request.stopTrail;
    const demand = checked ? catLaunchBlend((.85-(frameState.passage?.speed ?? 1))/.52)
      * catLaunchBlend((1.26-frameState.gaitSpeed*scale)/.61)
      * catLaunchBlend((1.12-(frameState.passage?.held ?? 0))/.36) : 0;
    const lastPush = frameState.scrabble ?? 0;
    const scrabble = frameState.scrabble = checked
      ? lastPush+Math.max(-8*deltaSeconds,Math.min(8*deltaSeconds,demand-lastPush)) : 0;
    const kickDust = (paw: Vec3, yaw: number, power: number, delay: number, release = 0) => {
      if (!skidContact || !deltaSeconds || frameState.passage?.speed === 0 || frameState.expressionTime < frameState.nextPuff ||
          rugPawLift(FLOOR_Y,paw,request.rugSurfaces,scale,true)) return;
      const [x,y,z] = scenePoint(paw);
      const side = -.72*Math.sign(yaw), sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
      skidContact.value = { x,y,z,dx:side*cos-.7*sin,dz:-side*sin-.7*cos,power,release,
        forwardX:sin,forwardZ:cos, paw: yaw < 0 ? 3 : 2 };
      frameState.nextPuff = frameState.expressionTime+delay;
    };
    // Blend in and out over roughly half a stride. A new detour can
    // arrive at full extension while a paw is still in the air.
    const passing = frameState.passing = !floorSprint ? 0 : Math.max(0, Math.min(1,
      (frameState.passing ?? 0) + (avoiding ? 1 : -1) * deltaSeconds / .12));
    const sprintWeight = floorSprint ? catLaunchBlend((frameState.gaitSpeed * scale - 1.95) / .54) * frameState.blend : 0;
    // Take hold of the tail near its raised trotting pose, lower it as the
    // run opens out and raise it in one arc as the stride shortens. The
    // baked gallop pumps it otherwise. A crawl or new command has its own
    // clearance pose, and a takeoff gets a short release.
    const resting=hopPhase===undefined && !walking && !posingFeet && !journey?.bed && !journey?.bathroom
      && !journey?.treePlay && ['idle','idle2','blinkIdle','blinkSit','sit','waiting'].includes(segment.name);
    const settling=resting || arrivedWalk && !journey.through && !journey.bed && !journey.bathroom;
    const heldTail = frameState.sprintTail ?? 0;
    // A steering update carries the current stride into another heading.
    // Resetting the tail here would snap it upright for a single frame.
    // Keep the remaining tail swing when the last braking step changes
    // to idle. The same release rate applies on both sides of the handoff.
    const resetTail = newCommand && !request.steering && !settling || crawling || request.reduceMotion;
    // Start trailing the hips during acceleration. Waiting for the full
    // stride leaves the tip upright through most of a short indoor dash.
    const launchTail = trailSprint && onFloor && !sprintStop && !frameState.routeStartRate && !frameState.detours;
    const pushingOff = launchTail && frameState.elapsed<.70 && finishLeft>1.3 && frameState.gaitSpeed*scale>.08;
    const tailRate = pushingOff ? -1.48 : floorSprint && !sprintStop && frameState.gaitSpeed * scale > 1.48 ? -2.17 : sprintStop ? 1.5 : 2.6;
    const tailRise = heldTail > 0 && !resetTail
      ? Math.max(0, Math.min(1, (frameState.tailRise ?? 1) + tailRate*deltaSeconds)) : 1;
    frameState.tailRise = tailRise;
    const sprintTail = resetTail ? 0
      : Math.max(0, Math.min(1, heldTail + deltaSeconds*(floorSprint || pushingOff ? 6.6 : settling ? -3.2 : !onFloor ? -8 : tailRise > .6 ? -3.2 : 0)));
    frameState.sprintTail = sprintTail;
    // The first braking steps release the running neck, and can still be
    // leaving a bend.
    const stopHold = sprintStop ? 1 - catLaunchBlend((frameState.stopFrom - finishLeft) / .22) : 0;
    const sprintPose = sprintStop ? catLaunchBlend((frameState.gaitSpeed * scale - 1.95) / .54) * stopHold : sprintWeight;
    // The wrists brake before the hips. Carry the recent entry speed
    // into the bend, but never into a new command, landing or detour.
    const cutting = onFloor && trailSprint && !sprintStop && !avoiding;
    if (crossing) {
      const advance = cutting && !newCommand && !request.reduceMotion && nextStride !== undefined
        && (frameState.passage?.speed ?? 1) > .9
        ? crossingLift(frameState.heading,nextStride,viewport?.value.sideYaw) : 0;
      if (crossing.value !== advance) crossing.value = advance;
    }
    if (turnLift) {
      const running = cutting && openSprint && !request.reduceMotion && (frameState.passage?.speed ?? 1) > .9;
      const previous = turnLift.value;
      // Project against the actual side bearing. Keep the sign of a
      // releasing turn until it fades, even across a change of lead.
      const lift = running && !newCommand
        ? hairpinLift(Math.abs(previous), frameState.heading, bank, cutAngle, deltaSeconds, viewport?.value.sideYaw) : 0;
      const next = lift * Math.sign(lift > Math.abs(previous) ? bank : previous);
      if (next !== previous) turnLift.value = next;
    }
    // Keep the impulse through a short gathering step. Even a full
    // sprint should lose its influence after braking for 1.45 seconds.
    const entrySpeed = frameState.entrySpeed = cutting
      ? Math.max(frameState.gaitSpeed*scale, newCommand ? 0 : Math.min(2.62,frameState.entrySpeed)-.32*deltaSeconds) : 0;
    // Carry a hard cut across the gentler middle of a loop. Release
    // through the crossing before loading the opposite pair of paws.
    const carrying = (frameState.skid?.yaw ?? 0)*Math.sign(bank) > .21;
    // Doubling back within a body length takes more grip than a wide
    // corner, so the hips break away there at a slower gallop.
    const hairpin = cutting && openSprint && cutAngle
      ? catLaunchBlend((cutAngle-1.7)/.5) * catLaunchBlend(((trailBend ?? 0)-1.6)/1.2) : 0;
    // Keep the entry impulse through a right-angle cut even as the
    // wrists brake. A shallower doorway correction needs a running
    // stride of its own before it can load the outside pair.
    const slalom = floorSprint && openSprint && cutting && (frameState.passage?.speed ?? 1) > .9
      ? catLaunchBlend((cutAngle-.80)/.36)*catLaunchBlend(((trailBend ?? 0)-.75)/.62)
        *catLaunchBlend((entrySpeed-1.73)/.15)
        *Math.max(catLaunchBlend((frameState.gaitSpeed*scale-1.25)/.12),catLaunchBlend((cutAngle-1.25)/.20)) : 0;
    const cut = cutting && openSprint && carrying && linkedBend && entrySpeed>1.9 ? frameState.blend
      : cutting && openSprint && cutAngle && (trailBend ?? 0)>(carrying ? .27 : .6)
      ? catLaunchBlend((Math.abs(steer)-(carrying ? .09 : .2))/.16) * catLaunchBlend((Math.abs(bank)-.09)/.075)
        * Math.max(slalom,catLaunchBlend((entrySpeed-(carrying ? 1.65-.60*hairpin : 2.16-.82*hairpin))/.22)) * frameState.blend : 0;
    const cornering = trailBend !== undefined ? Math.max(sprintPose,cut) : 0;
    // Use the filtered lean from the previous frame. Short changes of
    // route tangent should not flick the head or snap a paw off the floor.
    const bendLoad = cornering * Math.min(1, Math.abs(frameState.spinePose.chestRoll) / .32);
    // The hindquarters slide wide at the top of a hard bend and recover
    // as the lean eases. The route stays on its checked centreline.
    // At full speed even a small heading correction can reach the lean
    // limit. Ease in the broad-arc slide with the actual change of course.
    const sweep = floorSprint && cornering && (openSprint || !trailSprint || avoiding)
      ? (cutting ? catLaunchBlend((cutAngle-.20)/.48) : 1)*sprintPose*
        catSkidDemand(frameState.gaitSpeed*scale, bank, avoiding) : 0;
    // Keep the entry kick, then bring the hips closer on a long sweep.
    // A genuine hairpin stays loaded through the apex.
    const sweepRecovery = catLaunchBlend((Math.abs(frameState.driftTime)-.34)/.28) * (1-hairpin);
    const drift = Math.sign(bank)*cut*(Math.min(.28*cutAngle, .267+.098*cutAngle, .528) + .025*hairpin)
      * (1-.21*sweepRecovery);
    // Carry a fully loaded hairpin through the last push as the wrists
    // straighten. A new cut, wall or traffic must release the hips early.
    const priorYaw = frameState.skid?.yaw ?? 0;
    const freeExit = cutting && openSprint && !request.reduceMotion && !frameState.wallTuck
      && (frameState.passage?.speed ?? 1) > .9 && moved > 1.4*deltaSeconds;
    const hold = frameState.slideHold = !freeExit || bank*priorYaw < -.055 ? 0
      : cutAngle > 2.20 && drift*priorYaw > .26 ? .26 : Math.max(0, frameState.slideHold-deltaSeconds);
    const residual = priorYaw*catLaunchBlend(hold/.045);
    const skid = frameState.skid = request.reduceMotion ? undefined : stepCatSkid(frameState.skid,
      Math.sign(bank)*Math.max(Math.abs(sweep),cut), deltaSeconds,
      !!frameState.gaitContacts[bank < 0 ? 3 : 2], Math.abs(residual) > Math.abs(drift) ? residual : drift);
    const routePivot = steppingTurn && routeAnimation === 'turn';
    // At a wall there is no room for a running arc. The front pair
    // steers on the original footprint as the loaded hind feet slide.
    const pivotLeg = routePivot && onTrail && journey?.apartment && !cushionTurn && !request.reduceMotion
      ? frameState.routeLegs[frameState.turnLeg] : undefined;
    const approach = pivotLeg && frameState.routeLegs[frameState.turnLeg-1];
    const reversal = pivotLeg?.trailLength && !pivotLeg.supportId && !pivotLeg.animation && Math.abs(frameState.turnAngle) > 2.45;
    const pivotSkid = (pivotLeg?.skidTurn || reversal) && approach?.trailLength && !approach.supportId &&
      !approach.animation && approach.trailLength > 3*scale && (frameState.passage?.speed ?? 1) > .9
      ? Math.sign(frameState.turnAngle)*catLaunchBlend(turnPhase!/.18)*(1-catLaunchBlend((turnPhase!-.78)/.22)) : 0;
    let skidYaw = pivotSkid ? (pivotLeg?.skidTurn ? .39 : .32)*pivotSkid : skid?.yaw ?? 0;
    // Tuck the haunches in when their sweep would strike a partition.
    let tuck = 0;
    if (skidYaw && floorSprint && journey?.apartment && apartmentOffset) {
      const root = frameState.position;
      const safe = wallSafePaw(root,root,apartmentOffset,1.12*scale);
      const blocked = Math.hypot(safe[0]-root[0],safe[2]-root[2]);
      // Tuck immediately for clearance. As the shoulders leave the wall,
      // release the rear over the next stance instead of snapping out.
      const prior = newCommand ? 0 : frameState.wallTuck ?? 0;
      tuck = Math.max(catLaunchBlend(blocked/(.36*scale)),prior - 6*deltaSeconds);
      skidYaw *= 1-.39*tuck;
    }
    frameState.wallTuck = tuck;
    // Load the forelegs as the turn starts. Waiting for the hips to
    // swing wide leaves the chest rising through the first footfall.
    const dive = cut * catLaunchBlend((cutAngle-1.6)/.55);
    // The path straightens before the pelvis has caught up. Let the
    // outside wrist carry that load until the hips swing back in line.
    // A recovering stride alone must never start another dust plume.
    const slidingLoad = cutting && openSprint ? catLaunchBlend((Math.abs(skidYaw)-.19)/.19) : 0;
    // Brace on the approach tangent. The rear can still be following
    // the straight when the front feet start to steer. Only the later
    // slipping contact below can start a smoke plume.
    const preload = cutting && openSprint
      ? frameState.blend * catLaunchBlend((entrySpeed-1.6)/.55) * catLaunchBlend((cutAngle-.90)/.65)
        * catLaunchBlend((Math.abs(bank)-.06)/.10) : 0;
    const foreLoad = Math.max(dive, slidingLoad, preload);
    const drifting = cut>.5 && carrying && Math.abs(skidYaw)>.24;
    // Load the outside hind pad for a sustained turn before throwing dust.
    // A small correction, a change of lead or waiting in traffic resets it.
    // On a reversal the first slipping stance starts before full yaw.
    // Count it toward the hold, but emit only at a full drift contact.
    const breakingGrip = dive > .5 && Math.abs(skidYaw) > .12 && bank*skidYaw > 0;
    const loaded = ((drifting || breakingGrip) && moved > .45*deltaSeconds || Math.abs(pivotSkid) > .45) &&
      (frameState.passage?.speed ?? 1) > .9;
    const held = frameState.driftTime ?? 0;
    frameState.driftTime = loaded ? Math.sign(skidYaw)*(deltaSeconds + (held*skidYaw > 0 ? Math.abs(held) : 0)) : 0;
    // A long drift can be smoke-free. Only count tight, loaded strides.
    // Keep the outside pad hot through the catch, never into a new lead.
    const sustaining = held*skidYaw > 0 && frameState.sharpSlip > 0;
    const sharp = Math.abs(pivotSkid) > .45 ||
      cutAngle > 1.35 && (trailBend ?? 0) > (sustaining && cutAngle >= 2 ? 1.3 : 1.9);
    frameState.sharpSlip = loaded && sharp ? (sustaining ? frameState.sharpSlip : 0) + deltaSeconds : 0;
    // A long right-angle slide can leave a scuff. Reserve smoke for
    // a sustained reversal or a cut sharper than a quarter turn.
    const smoking = frameState.sharpSlip >= .16 && (Math.abs(pivotSkid) > .45 || cutAngle >= 2);
    // A short cut recovers in one stride. A sustained slide through
    // a loop carries momentum into the next few braking steps.
    if (drifting && Math.abs(frameState.driftTime) >= .16) {
      frameState.slideUntil = frameState.expressionTime + Math.min(1.05,Math.max(.25,.4*Math.abs(frameState.driftTime)));
    }
    // Keep the outside pad close to the floor as the cat gathers on a
    // slow, loaded cut. Follow the slide spring through the release.
    const braceCut = openSprint && floorSprint && !avoiding
      ? catLaunchBlend(Math.abs(skidYaw)/.12)*(1-catLaunchBlend((frameState.gaitSpeed*scale-1.6)/.55)) : 0;
    // Sideways travel of the hips about the shoulders, along the cat's +X.
    const skidShift = -.92*skidYaw;
    // Trace the sweep of the outside hock, independent of the forward
    // and backward paw cycle. The smoke still requires a sustained skid.
    const tracing = loaded && moved > .45*deltaSeconds && drifting && openSprint && cutting &&
      journey?.apartment && !request.reduceMotion && frameState.sharpSlip>.09;
    let skidMark: Vec3 | undefined;
    if (tracing && apartmentOffset) {
      const root = frameState.position;
      // Include the outward push of the loaded pad. Switching to its
      // instantaneous position on a kick would kink the arc.
      const side = (skidShift-.35*Math.sign(skidYaw))*scale;
      const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
      const mark: Vec3 = [root[0]+side*cos-.43*scale*sin, FLOOR_Y, root[2]-side*sin-.43*scale*cos];
      const safe = wallSafePaw(mark,root,apartmentOffset,.33*scale);
      if (!rugPawLift(FLOOR_Y,safe,request.rugSurfaces,scale,true)) {
        skidMark = safe;
      }
    }
    const splay = Math.max(cut, slidingLoad) * catLaunchBlend((Math.abs(skidYaw)-.20)/.20);
    // Sit back against the stop and rock level again once it is over.
    const slowing = deltaSeconds > 0 && finishLeft < .95 ? (priorSpeed-frameState.gaitSpeed)*scale/deltaSeconds : 0;
    // A compact doorway stop needs the hips down until the last step.
    // After a longer brake rise gradually as the hind paws square up.
    const releaseBrake = sprintStop ? 1-catLaunchBlend((frameState.stopFrom-.55)/.2)*(1-catLaunchBlend(finishLeft/.22)) : 1;
    // Load the hindquarters as the sprint slows, even if the last
    // gallop stride hasn't handed off to the short stopping steps yet.
    const brakeLoad = frameState.gait==='run' ? (trailSprint ? .85 : .3) : releaseBrake;
    // The short stopping steps already absorb most of the impact on
    // dry ground. A sliding stop still needs the full rearward brace.
    const braceLoad = trailSprint && !frameState.stopSlide ? .52*brakeLoad : brakeLoad;
    const braking = frameState.brake = request.reduceMotion || hopPhase!==undefined || crawling ? undefined
      : springTo(frameState.brake ?? { value: 0, rate: 0 }, braceLoad*catLaunchBlend((slowing-1)/2.2), deltaSeconds, 130, 17);
    const sitBack = braking && Math.abs(braking.value) > 1e-4 ? braking.value : 0;
    const sprintNeck = sprinting || sprintStop
      ? (.24 + .08 * sprintPose + .03 * bendLoad) * catLaunchBlend((frameState.gaitSpeed * scale - 2) / (floorSprint || sprintStop ? .82 : 1.2)) * (sprintStop ? stopHold : frameState.blend)
        * (runningPhase === undefined ? 1 : 1 - catLaunchBlend(runningPhase / CAT_JUMP_TAKEOFF)) : 0;
    const travelPhase = sprintCrawl ? catRunningCrawlPhase(frameState.distance / scale)
      : frameState.distance / (clipStride * scale) + frameState.walkOffset;
    // Respond to acceleration before the filtered speed catches up.
    // Close the stride again before the final planted braking steps.
    const sprintSpeed = frameState.gaitSpeed*scale;
    const runway = catLaunchBlend((finishLeft-1)/.32);
    const firstBound = trailSprint && onFloor && !sprintStop && !frameState.routeStartRate
      && !frameState.launchStarted && frameState.elapsed<.38 && runway && Math.abs(bank)<.08
      && !request.reduceMotion && !frameState.detours && frameState.routePath.length>1
      && Math.hypot(frameState.position[0]-frameState.routePath[0][0],frameState.position[2]-frameState.routePath[0][2])<scale;
    const openSpeed = sprintSpeed + runway*Math.max(0, rawSpeed*scale-sprintSpeed);
    // Hold the back long as the first push leaves the floor. The clip
    // starts gathering the trunk before the trailing hind has followed through.
    const toeOff = trailSprint && onFloor && !sprintStop && !frameState.preparation && !request.reduceMotion
      ? runway * catLaunchBlend((rawSpeed-priorSpeed)*scale/.22) * (1-catLaunchBlend(Math.abs(bank)/.08))
        * catLaunchBlend((sprintSpeed-1.24)/.32) * (1-catLaunchBlend((sprintSpeed-1.62)/.41)) : 0;
    const extended = trailSprint && sprintWeight && !sprintStop
      ? sprintWeight * catLaunchBlend((openSpeed-2.92+.22*runway)/(.47+.03*runway)) * (1-passing) * (1-catLaunchBlend((Math.abs(bank)-.085)/.13)) : 0;
    // Carry the sprint contact into the bend. Retain the gradual transfer
    // to the braking pose on the approach to a stop.
    const entering = runway * catLaunchBlend((Math.abs(bank)-.055)/.06);
    const leaving = (1-runway) * catLaunchBlend((skid?.grip ?? 0)/.25);
    const sprintContact = extended + entering * (catLaunchBlend(extended/.17)-extended);
    // The corner clip lands the hinds later. Ease the recovering hind
    // legs toward that timing as the shoulders load the turn.
    const hindLag = .20 * runway * catLaunchBlend((Math.abs(bank)-.05)/.16);
    // On long runs keep a little drive through open bends, where
    // full extension has faded. Preserve the timing of the run-up to a jump.
    const sustained = trailSprint && floorSprint && !sprintStop && frameState.floorOnlyTrail
      ? frameState.blend * (1-passing) * Math.max(0, 1-(frameState.body?.pace ?? 1)) : 0;
    frameState.sprintReserve = extended * .011 + Math.min(.12, sustained);
    // Let the wrists finish their swing as the body enters the lean.
    const wristBlend = sprintWeight && trailSprint && !sprintStop
      ? entering * (1-passing) * catLaunchBlend((openSpeed-2.65)/.34) * (1-catLaunchBlend((Math.abs(bank)-.187)/.17)) : 0;
    // Let the hind pair start recovering as we accelerate into gallop.
    const hindContact = trailSprint && runway && entering < 1 && sprintWeight && !sprintStop
      ? Math.max(sprintContact,runway*(1-entering)*catLaunchBlend((openSpeed-2.21)/.86)*sprintWeight*(1-passing))
      : sprintContact;
    const stridePhase = hindContact || wristBlend ? catSprintPhase(travelPhase, frameState.gallopReach) : 0;
    let jumpPose = flightArc !== undefined && hopPhase !== undefined && expressionTo && !request.reduceMotion
      ? catJumpPosePhase(hopPhase, expressionTo[1] - expressionFrom[1], flightArc) : hopPhase;
    // Let the moving torso lead the baked shoulder compression on short
    // jumps. Drops have a deeper authored dip than climbs. Rejoin the clip
    // before the hind paws arrive, preserving both touchdown clocks.
    if (jumpPose !== undefined && (routeAnimation === 'jumpOff' || routeAnimation === 'jumpOn') && !request.reduceMotion) {
      const impact = jumpPose - CAT_JUMP_TOUCHDOWN;
      const weight = Math.max(0, Math.min(1, (1.5 - frameState.jumpDuration) / .5));
      const delay = routeAnimation === 'jumpOff' ? .6 : .35;
      if (impact > 0 && impact < .08) jumpPose -= delay * weight * impact * (1 - impact / .08) ** 2;
    }
    let time = walking ? ((travelPhase % 1 + 1) % 1) * clip.duration : turnPhase !== undefined ? turnPhase * clip.duration : jumpPose !== undefined ? jumpPose * clip.duration : routeAnimation === 'sit' ? frameState.elapsed % clip.duration
      : Math.min(segment.duration, segment.loop ? frameState.elapsed % segment.duration : frameState.elapsed) / segment.duration * clip.duration;
    // Retain the departure-ready contacts while JS dispatches the queued walk,
    // rather than standing up and stretching the planted hind legs first.
    if (journey?.jump && journey.walkAfterLanding && hopPhase !== undefined && hopPhase > CAT_LANDING_WALK_PHASE)
      time = CAT_LANDING_WALK_PHASE * clip.duration;
    if (arrivedWalk) time = journey.through ? ((frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset)%1+1)%1*clip.duration : journey.bed ? frameState.clipTime : (frameState.elapsed - frameState.routeDuration) % clip.duration;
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
    // A route can brake halfway through a stride. Save the visible contacts
    // relative to the takeoff point, including the last fraction of travel.
    const routeHop = hopPhase !== undefined && frameState.routeLegs.length > 0;
    if (hopPhase === undefined || hopPhase >= CAT_JUMP_TAKEOFF+.18) {
      if (frameState.pushFeet?.length) frameState.pushFeet = [];
    } else if (turningRig && !request.reduceMotion && frameState.ready && hopPhase <= CAT_JUMP_TAKEOFF
      && (routeHop ? !frameState.pushFeet?.length : clip.index !== frameState.clip && (previousPosition[1] > FLOOR_Y+.05*scale || segment.name === 'jumpOn'))) {
      const root = transformManager.getWorldTransform(entity).data;
      // A slow frame can skip the last few milliseconds of a replant.
      // Carry the exact terminal stance into the new heading, not the
      // previous displayed frame with a wrist still mid-swing.
      frameState.pushHeading = stepLaunch ? frameState.heading : previousHeading;
      frameState.pushSoles = routeHop || previousPosition[1] > FLOOR_Y+.05*scale ? turningRig.legs.map(leg =>
        localSoleAxes(transformManager.getWorldTransform(leg.paw).data, previousHeading, root)) : [];
      frameState.pushFeet = turningRig.legs.map((leg, i) => {
        const p = transformManager.getWorldTransform(leg.paw).translation;
        if (!routeHop) return localPawPoint(root, p);
        if(stepLaunch && frameState.landingFeet[i]) {
          const foot=frameState.landingFeet[i];
          return [foot[0],.10,foot[2]] as Vec3;
        }
        const foot = yawPawVector([(p[0]-frameState.position[0])/scale,
          (p[1]-previousLift(i)-frameState.position[1])/scale,
          (p[2]-frameState.position[2])/scale], -previousHeading);
        if (foot[1] <= .108) foot[1] = .10;
        return foot;
      });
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
      frameState.blend = alreadySeated || runningJump && frameState.previous===clips.crawl?.index || frameState.preparedJump && hopPhase!==undefined ? 1 : reversing ? retainedWeight : 0;
      const interruptingStretch = segment.name === 'jumpOff' && frameState.previous === clips.wakeStretch?.index
        && frameState.previousTime < frameState.previousDuration-.001;
      // Let the chin settle over the same 200 ms as the last airborne paw.
      const arriving = floorStop && [clips.walk?.index, clips.trot?.index, clips.run?.index].includes(frameState.previous);
      const gentleLaunch = selectedClip === 'eating' || interruptingStretch || frameState.recoveringAction || (launching && frameState.launchFromStanding)
        || (cushionTurn && frameState.previous === clips.sit?.index);
      frameState.blendEased = !reversing && (arriving || gentleLaunch || !journey?.path.length);
      frameState.blendSeconds = stroke || arriving ? .20 : gentleLaunch ? .22 : clip.index === clips.wakeStretch?.index || frameState.previous === clips.wakeStretch?.index ? .22 : walking && [clips.walk?.index,clips.trot?.index,clips.run?.index].includes(frameState.previous) ? .16 : .12;
      // Keep the last braking pose still while idle takes its weight.
      if (settling && frameState.stopLift > 0 && !reversing) {
        frameState.blendSeconds = .28;
        frameState.blendEased = true;
        frameState.previousLoop = false;
      }
      if (trailSprint && clip.index===clips.run?.index && frameState.previous===clips.trot?.index)
        frameState.blendSeconds=.10;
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
    const finishingBlend = frameState.blend < 1;
    frameState.blend = Math.min(1, frameState.blend + deltaSeconds / frameState.blendSeconds);
    // Bone interpolation can leave a flat pad just above the floor between
    // gaits. Keep its last visible floor position through that shallow arc.
    const blendingGait = !posingFeet && finishingBlend;
    const bendingStride = onCurve && strideCorrection && !launching && !steppingTurn && frameState.routeLegs.length > 0;
    const trailWalk = trailLength !== undefined && frameState.gait === 'walk' && !crawling && !request.reduceMotion;
    // Slow first bounds still need a push. Keep the last supporting
    // pad down through the accelerating trot-to-gallop transition.
    const firstDrive = trailSprint && onFloor && !sprintStop && frameState.gait!=='walk'
      && rawSpeed > priorSpeed && sprintSpeed < 1.4 && Math.abs(bank)<.08;
    if (!trailSprint || !onFloor || sprintSpeed>1.92 || sprintStop || launching || frameState.preparation) frameState.driveStep=undefined;
    const needsSupport = trailWalk || (firstDrive && floorSprint);
    const supportHeadings = needsSupport ? frameState.gaitPadHeadings.map(value => value) : undefined;
    // Keep a low pad planted until the hips actually break away. The
    // first sample of a turn can still belong to the incoming stride.
    const sprintGrip = floorSprint && trailSprint && !sprintStop && !launching &&
      Math.abs(skidYaw)<.09;
    const previousGaitPads = walking && !request.reduceMotion && journey?.gait && (blendingGait || bendingStride || needsSupport || sprintGrip || skidMark || frameState.startArc)
      ? turningRig?.legs.map((leg,i) => frameState.driveStep?.paw===i && frameState.driveStep.reference
        ? frameState.driveStep.reference : transformManager.getWorldTransform(leg.paw).translation) : undefined;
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
    // Keep the outgoing torso through braking, but aim each pivot step
    // at the neutral stance, independent of the last walking phase.
    if ((supportCapture || (seatPivot || routePivot || frameState.startArc) && !frameState.turnNeutral.length) && turningRig && clips.idle) {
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
        localSoleAxes(transformManager.getWorldTransform(leg.paw).data, frameState.turnFrom, cushionTurn ? root : undefined));
      frameState.turnCrouch = 0;
    }
    // At rest the two left paws start behind their first crawl contacts.
    // Sample the loaded portion of that stride before applying the torso
    // blend. A direct idle-to-crawl fade drags both pads along the floor.
    const openingCrawl=crawlExit && frameState.elapsed>=0 && frameState.elapsed<.20 &&
      frameState.routeLegs[0]?.animation==='crawl' && travelPhase<.45 && !frameState.walkOffset;
    let firstPads:Vec3[]|undefined;
    if(openingCrawl && turningRig) {
      const root=transformManager.getWorldTransform(entity).data;
      animator.applyAnimation(clip.index,.25*clip.duration);
      firstPads=turningRig.legs.map((leg,i)=>{
        const pad=localPawPoint(root,transformManager.getWorldTransform(leg.paw).translation);
        const advance=.25*clipStride;
        pad[2]+=advance+(sprintCrawl ? catRunningCrawlOffset(.25,advance,i) : 0);
        return pad;
      });
    }
    frameState.blendApplied=1;
    // Keep the outgoing body pose while IK places the first-step paws.
    const blendWithFootPlacement = routePivot || risingFromSeat || frameState.recoveringAction || frameState.previous === clips.wakeStretch?.index
      || (launching && (frameState.launchFromLanding || frameState.launchFromStanding || frameState.previous === clips.idle?.index));
    if (pivotFromBow) {
      animator.applyAnimation(frameState.previous,frameState.previousTime);
    } else if ((!posingFeet || arrivedWalk || blendWithFootPlacement) && !request.reduceMotion && frameState.previous >= 0 && frameState.blend < 1) {
      // Keep the outgoing pose moving while blending instead of freezing a paw mid-stride.
      if (frameState.previousLoop && !routePivot) {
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
    const crawlPush=crawling && runningPhase!==undefined && !request.reduceMotion;
    let gatheringFeet:Vec3[]|undefined, lastStance:Vec3[]|undefined;
    const finalStep=.52;
    const leftToPush=crawlExit ? Math.hypot(expressionFrom[0]-frameState.position[0],expressionFrom[2]-frameState.position[2])/scale : Infinity;
    const hindStep=1.055;
    if(turningRig && leftToPush<=hindStep) {
      // Sample the two stances relative to liftoff in distance space.
      // Both references are independent of frame rate and playback speed.
      const root=transformManager.getWorldTransform(entity).data;
      const stance=(distance:number)=>{
        const at=time/clip.duration+(leftToPush-distance)/clipStride;
        animator.applyAnimation(clip.index,((at%1+1)%1)*clip.duration);
        return turningRig.legs.map(leg=>{
          const local=localPawPoint(root,transformManager.getWorldTransform(leg.paw).translation);
          local[2]-=distance;
          return local;
        });
      };
      lastStance=stance(hindStep);
      gatheringFeet=stance(finalStep);
      // The crouch already supplies the low pose. Raise the shoulders
      // during extension and arrive at the exact first flight key.
      if(crawlPush && clips.jumpOn && leftToPush<=finalStep) {
        animator.applyAnimation(clips.jumpOn.index,runningPhase!*clips.jumpOn.duration);
        animator.applyCrossFade(clip.index,sampleTime,catLaunchBlend(1-leftToPush/finalStep));
      } else animator.applyAnimation(clip.index,sampleTime);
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
    if (frameState.gallopReach && !posingFeet && frameState.blend >= 1) {
      // Spend the push turning rather than lifting the body at the apex.
      const rise = catGallopLift(travelPhase, frameState.gallopReach, frameState.gaitSpeed) * (1 - .75*bendLoad) * (1-extended);
      if (rise) transform = transform.translate([0, rise * scale / METRES_PER_RIG_UNIT, 0]);
    }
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
        .rotate(stepTo ? .48*jumpLook : jumpLook,tailParentAxis([0,1,0],transformManager.getWorldTransform(turningRig.neck).data)).translate(origin));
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
    // On a standing run-up the lead forepaw swings again as the body
    // accelerates. Spread that swing as for a pivot, including the handoff
    // from launch placement to the walk clip. Stance stays anchored.
    const smoothWalkSwing = frameState.turnOverlap > 0 || runUp && frameState.launchFromStanding;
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
        // A new turn can interrupt the high part of a stride as well as a crouch.
        frameState.turnCrouch = Math.max(-.10, Math.min(.3, neutralHeight - frameState.turnSpineHeight));
      }
      const walkPaws = turningRig.legs.map((leg, i) => {
        const p = transformManager.getWorldTransform(leg.paw).translation;
        if (!walking) return p;
        const c = Math.cos(frameState.heading), s = Math.sin(frameState.heading);
        const forward = ((p[0] - frameState.position[0]) * s + (p[2] - frameState.position[2]) * c) / scale;
        const delta = ((forward - frameState.turnNeutral[i][2]) * (strideCorrection ? frameState.walkStride / WALK_STRIDE - 1 : 0)
          + (smoothWalkSwing ? catWalkSwingOffset(frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset,i)*frameState.walkStride/WALK_STRIDE : 0)) * scale;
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
      const finishPivot = trailWalk && launching && frameState.turnOverlap > 0;
      const sprintPivot = frameState.floorOnlyTrail && frameState.turnOverlap > 0
        && (frameState.startArc || frameState.turnDuration < .5) && Math.abs(frameState.turnAngle) > Math.PI / 3;
      const pivotPhase = finishPivot ? frameState.turnElapsed / frameState.turnDuration : turnPhase ?? 1;
      // Keep the leading diagonal loaded until its opposite pair is
      // descending. Otherwise the support pass pins the swinging foot.
      const liftOff = finishPivot && sprintPivot ? catLaunchBlend((pivotPhase - .88) / .12) : 1;
      for (let i = 0; i < turningRig.legs.length; i++) {
        const leg = turningRig.legs[i];
        // The distance clock can stop mid-swing. Finish lowering that
        // paw during anticipation before the other diagonal steps away.
        const initial = frameState.turnFeet[i];
        const from: Vec3 = routePivot
          ? [initial[0], initial[1]+(.10-initial[1])*catLaunchBlend(turnPhase!/.12), initial[2]]
          : initial;
        // Spread the leading hind paw’s second swing into the recovery.
        // On a U-turn it otherwise crosses the hips in a single frame.
        const arc = frameState.startArc;
        const leadHind = i === (frameState.turnAngle < 0 ? 3 : 2);
        const travel = arc && leadHind && pivotPhase > .5
          ? .5 + .72*(turnTravel(pivotPhase)-.5) : undefined;
        const target = catTurnPaw(frameState.turnNeutral[i], from, frameState.turnAngle, pivotPhase, i, cushionTurn, travel, sprintPivot);
        const orientation = catTurnPawOrientation(frameState.turnAngle, pivotPhase, i, cushionTurn, travel, sprintPivot);
        // Move each pad only during its swing, never drag a planted diagonal.
        const step = arc ? orientation.heading / frameState.turnAngle : 0;
        // The acceleration ramp overlaps the last pivot steps. Keep each
        // diagonal on its own turn clock until the walk picks that paw up.
        // Freezing the first overlap pose leaves the rear feet in front
        // of the hips during a large reversal.
        const launchFoot = finishPivot
          ? yawPawVector(target, frameState.turnFrom).map((v,k) => frameState.routeStart[k] + v * scale
              + (arc ? step * (k===0 ? arc.x : k===2 ? arc.z : 0) : 0)) as Vec3
          : frameState.launchFeet[i];
        const yaw = frameState.turnFrom-frameState.heading;
        const placement = shortMove ? catRepositionPaw(frameState.launchFeet[i], frameState.turnNeutral[i],
          destination, finalHeading, scale, frameState.elapsed / frameState.routeDuration, i) : undefined;
        const reach: Vec3 = placement ? placement.point : launching ? catLaunchPaw(launchFoot, frameState.turnNeutral[i], walkPaws[i], frameState.position,
          frameState.heading, scale, frameState.walkStride, frameState.launchPhase, launchProgress, i) : walking || strideCorrection ? walkPaws[i]
          : cushionRoot ? worldPawPoint(cushionRoot, yawPawVector(target,yaw))
          : yawPawVector(target,frameState.turnFrom).map((v,k)=>frameState.position[k]+v*scale) as Vec3;
        // Stagger the rear push-offs so both feet can clear the floor
        // before the running stride takes over.
        const recover = arc && finishPivot && leadHind;
        const release = recover ? catLaunchBlend((pivotPhase-.64)/.28)
          : arc && finishPivot && leg.rear ? catLaunchBlend((pivotPhase-.67)/.25) : liftOff;
        if (release < 1) {
          for (let k=0;k<3;k++) reach[k] = launchFoot[k] + (reach[k] - launchFoot[k]) * release;
          if (recover) reach[1] += .145*scale*4*release*(1-release);
        }
        if (pivotSkid && leg.rear) {
          const outside = i === (pivotSkid < 0 ? 3 : 2);
          const phase = 2*Math.PI*((pivotLeg?.skidTurn ? 1 : 3)*pivotPhase+(outside ? 0 : .5));
          const slip = -pivotSkid*(outside ? .30 : .12);
          const push = .16*Math.abs(pivotSkid)*Math.sin(phase);
          const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
          reach[0] += scale*(cos*slip+sin*push);
          reach[2] += scale*(-sin*slip+cos*push);
          const ground = frameState.position[1]+.10*scale;
          reach[1] -= .68*Math.abs(pivotSkid)*Math.max(0,reach[1]-ground);
          if (outside && smoking && reach[1]<ground+.012*scale)
            kickDust(reach,pivotSkid,Math.abs(pivotSkid),.16);
        }
        const sole = walkSoles[i];
        for (const column of [0,4]) {
          const start = column === 0 ? 0 : 3;
          const axes = frameState.turnSoles[i];
          const neutral: Vec3 = [axes[start],axes[start+1],axes[start+2]];
          if (placement) {
            const axis = yawPawVector(neutral, finalHeading);
            const initial = frameState.launchSoles[i];
            for (let k=0;k<3;k++) sole[column+k] = initial[column+k] + (axis[k]-initial[column+k])*placement.blend;
          } else if (finishPivot || !walking && !strideCorrection) {
            const c = Math.cos(orientation.pitch), s = Math.sin(orientation.pitch);
            const tilted: Vec3 = [neutral[0], neutral[1]*c+neutral[2]*s, neutral[2]*c-neutral[1]*s];
            const axis = yawPawVector(tilted,orientation.heading);
            const initial = frameState.turnInitialSoles[i];
            for (let k=0;k<3;k++) axis[k]+=(initial[start+k]-neutral[k])*(1-orientation.settled);
            const desired = cushionRoot ? worldPawVector(cushionRoot,yawPawVector(axis,yaw)) : yawPawVector(axis,frameState.turnFrom);
            const blend = finishPivot ? liftOff * catLaunchStep(frameState.launchPhase, launchProgress, i).progress : 0;
            for (let k=0;k<3;k++) sole[column+k] = desired[k] + (sole[column+k] - desired[k]) * blend;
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
    // On a curved route the first pad can land after the initial pivot
    // while the other feet are still taking their launch steps. Anchor it
    // at its own touchdown before the turning torso carries it sideways.
    const routeLaunch = (frameState.turnOverlap > 0 || trailWalk && frameState.launchFromStanding)
      && frameState.routeLegs.length > 0 && !!journey?.gait;
    // Where the cat will be, a number of seconds before the stop.
    // Bracing wrists and hind paws probe the same future supports. Share
    // samples for this frame only, since a detour can replace the route.
    const stopSamples: Record<number, StopRoot> | undefined = sprintStop ? {} : undefined;
    const stopRoot = (seconds: number): StopRoot => {
      if (stopSamples?.[seconds]) return stopSamples[seconds];
      // The wall planner already supplied the exact flag and tangent.
      // No need to sample the final stride again for each planted paw.
      if (seconds === 0 && wallBrake && finish.exitHeading !== undefined) {
        const position = finish.path[finish.path.length-1];
        const root = { position, sin: Math.sin(finish.exitHeading), cos: Math.cos(finish.exitHeading) };
        if (stopSamples) stopSamples[seconds] = root;
        return root;
      }
      const { position, ahead } = seconds === finishLeft && finishPose
        ? finishPose : catMotionSample(frameState.routeLegs, frameState.routeDuration-seconds, true);
      const x = ahead[0]-position[0], z = ahead[2]-position[2], length = Math.hypot(x,z), clear = length > .04*scale;
      const root = { position, sin: clear ? x/length : Math.sin(frameState.heading), cos: clear ? z/length : Math.cos(frameState.heading) };
      if (stopSamples) stopSamples[seconds] = root;
      return root;
    };
    const stopPads = sprintStop && !posingFeet
      ? stepCatStop(frameState.stopPaws!, finishLeft, scale, stopRoot, frameState.stopSlide, !!wallBrake) : undefined;
    // Paw orientations before an adjustment hop tips the toes up.
    const levelSoles: number[][] = [];
    const collecting = floorSprint && trailSprint && !stopPads ? catLaunchBlend((sprintSpeed-1.6)/.65) : 0;
    const passWidth = collecting * (1-catLaunchBlend((Math.abs(bank)-.185)/.085));
    if (walking && !steppingTurn && (!launching || frameState.launchFromLanding || routeLaunch) && !crawling && turningRig && !request.reduceMotion) {
      // Distance stops advancing as the route brakes. Start lowering the
      // airborne paw in real time so it cannot hang at the top of its arc.
      const braking = !journey?.through && !journey?.prepareJump && !journey?.bed && !journey?.jump
        && !frameState.routeLegs.length && frameState.routeEndRate === 0;
      const settle = braking ? Math.max(0, Math.min(1, 1-(frameState.routeDuration-frameState.elapsed)/.14)) : 0;
      for (let i = 0; i < turningRig.legs.length; i++) {
        const leg = turningRig.legs[i], authored = transformManager.getWorldTransform(leg.paw).translation;
        const correction = frameState.gallopReach && !posingFeet
          ? catGallopPaw(travelPhase, i, frameState.gallopReach) * scale
          : smoothWalkSwing && frameState.gait === 'walk' && !posingFeet ? catWalkSwingOffset(travelPhase, i) * scale : 0;
        // Reach past the touchdown and let the hind legs trail after the
        // push. Both extensions are zero, with zero speed, at the floor.
        let stretch = 0;
        if (sprintWeight && !posingFeet) {
          const { offsets, stance } = CAT_GAITS.run;
          const free = (((travelPhase-offsets[i])%1+1)%1-stance)/(1-stance);
          // Keep the paws close enough to redirect the next step while
          // overtaking. Open the stride again once clear of the encounter.
          if (free>0) stretch = sprintWeight*scale*(leg.rear
            ? -(.20-.08*passing)*Math.sin(Math.PI*Math.min(1,free/.49))**2
            : (.21-.085*passing)*Math.sin(Math.PI*Math.max(0,(free-.51)/.49))**2);
        }
        // Land the hind paws under the sliding hips and brace the
        // forepaws apart. The outside hind anchor can slip on entry.
        // Place the braking steps ahead of the hips that sit behind them.
        const along = correction+stretch+(posingFeet ? 0 : .055*scale*sitBack);
        // Let the outside hock keep travelling with the hips during
        // recovery. The inside pad must still be able to catch the slide.
        const outside = i === (skidYaw < 0 ? 3 : 2);
        const wide = scale*(leg.rear ? (.8 + (outside ? .48 : .12)*splay)*skidShift
          : (i ? .34 : -.34)*Math.abs(skidYaw));
        const animated:Vec3=[authored[0]+Math.sin(frameState.heading)*along+Math.cos(frameState.heading)*wide,authored[1],
          authored[2]+Math.cos(frameState.heading)*along-Math.sin(frameState.heading)*wide];
        if (stopPads) for (let k = 0; k < 3; k++) animated[k] = stopPads[i][k];
        const step = stopPads ? frameState.stopPaws![i] : undefined;
        const pushing = step?.to ? 1-catLaunchBlend(((step.since-finishLeft)/Math.max(1e-6,step.since-step.lands)-.4)/.3) : 0;
        // Keep the final wrist adjustment low after a drift. Take
        // excess reach horizontally, preserving the initial flight.
        const skim = step?.to && !leg.rear && frameState.stopSlide && !step.rise && step.lands<=.4;
        const ceiling = frameState.position[1]+(skim ? .145 : .17)*scale;
        if (skim) animated[1]=Math.min(animated[1],ceiling);
        if (pushing) {
          // Peel a trailing paw off the floor once its leg is straight. The
          // solver would otherwise pull the hip after it and rock the pelvis.
          const hip = transformManager.getWorldTransform(leg.upper).translation, joint = transformManager.getWorldTransform(leg.lower).translation;
          const limit = Math.hypot(...joint.map((v,k)=>v-hip[k])) + Math.hypot(...authored.map((v,k)=>v-joint[k])) - .004*scale;
          const over = 1 - limit/Math.max(limit,Math.hypot(...animated.map((v,k)=>v-hip[k])));
          const peel = Math.min(animated[1]+(hip[1]-animated[1])*over, ceiling);
          animated[1] += Math.max(0,peel-animated[1])*pushing;
          const drop = animated[1]-hip[1], across = Math.hypot(animated[0]-hip[0],animated[2]-hip[2]);
          // As a planted hind starts its braking step, share the
          // reach correction with the hip to keep the paw moving
          // forward until its scripted swing takes over.
          // On a long frame the first braking step can start a full
          // stride behind the pelvis. Recover the excess at the toes.
          const peelWeight = leg.rear && !step?.rise
            ? .45 + .55*catLaunchBlend((over-.20)/.18) : 1;
          const short = pushing*peelWeight*Math.max(0,1-Math.sqrt(Math.max(0,limit*limit-drop*drop))/Math.max(1e-6,across));
          for (const k of [0,2]) animated[k] += (hip[k]-animated[k])*short;
        }
        // Original skeleton toe centers are 0.10 above their supporting surface.
        const ground = frameState.position[1] + .10 * scale;
        // At full extension the baked stance intervals overlap. Release
        // the first hind pad as the lead wrist takes weight, then let
        // the second wrist touch down. The full sprint below replaces this exchange.
        if (frameState.gallopReach && !posingFeet && (i===1 || i===2)) {
          const phase=travelPhase-Math.floor(travelPhase);
          const exchange=i===2
            ? .088*catLaunchBlend((phase-.055)/.072)*(1-catLaunchBlend((phase-.127)/.153))
              + .052*bendLoad*catLaunchBlend((phase-.105)/.125)*(1-catLaunchBlend((phase-.23)/.17))
            : .041*catLaunchBlend(phase/.065)*(1-catLaunchBlend((phase-.065)/.075));
          animated[1]+=scale*catLaunchBlend(frameState.gallopReach/.36)*exchange;
          // Finish the descending wrist inside the same contact band
          // that keeps an already planted pad fixed during a turn.
          if (i===1 && phase>.065 && phase<.14 && animated[1]<ground+.0015*scale) animated[1]=ground;
        }
        const pawWeight = leg.rear ? hindContact * (i === 2 ? 1 : 1-.26*leaving)
          : Math.max(sprintContact * (1-leaving), wristBlend);
        if (pawWeight) {
          // Replace only height and forward travel. Keep lateral placement
          // from the rig, including any bank or skid.
          const phase = leg.rear ? stridePhase + 1 - hindLag
            : stridePhase + (i ? .118*catLaunchBlend((Math.abs(bank)-.126)/.05)
              : .145*catLaunchBlend((Math.abs(bank)-.126)/.086));
          const pad = catSprintPaw(phase % 1, i, frameState.gallopReach);
          const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
          const ahead = sin*(animated[0]-frameState.position[0]) + cos*(animated[2]-frameState.position[2]);
          // The last wrist to release has a shorter recovery. Carry it
          // forward as the bank advances its phase past toe-off.
          const lead = i === 0 ? wristBlend * .295 * catLaunchBlend((Math.abs(bank)-.135)/.05)
            * (1-catLaunchBlend((Math.abs(bank)-.224)/.032)) : 0;
          const advance = pawWeight * ((pad.forward+lead)*scale-ahead);
          animated[0] += sin*advance;
          animated[2] += cos*advance;
          animated[1] += pawWeight * (ground + pad.height*scale - animated[1]);
        }
        // Lead the inside hock into a sweeping bend before the first
        // low sample locks its position. Otherwise it runs out of reach
        // before the outside pad takes the load.
        if (leg.rear && cutting && openSprint && cornering && skid && !board && !skid.grip && i===(bank < 0 ? 2 : 3)) {
          const lead = .24*scale*catLaunchBlend((Math.abs(bank)-.09)/.09)*catLaunchBlend((.8-cutAngle)/.2);
          animated[0] += lead*Math.sin(frameState.heading);
          animated[2] += lead*Math.cos(frameState.heading);
        }
        if (braceCut && (i===1 || i===(bank < 0 ? 3 : 2))) {
          const height = Math.max(0,animated[1]-ground);
          animated[1] -= braceCut*Math.min(height,.085*scale);
        }
        if (slidingLoad && !leg.rear) {
          const outsideWrist = i === (skidYaw < 0 ? 1 : 0);
          animated[1] -= slidingLoad*(outsideWrist ? .76 : .48)*Math.max(0,animated[1]-ground-.025*scale);
        }
        // Fold the hocks under the hips while the wrists recover. Keep
        // the tracks narrow and taper the offset as the legs extend.
        if (collecting) {
          const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
          const ahead = ((animated[0]-frameState.position[0])*sin+(animated[2]-frameState.position[2])*cos)/scale;
          const crossing = leg.rear ? entering * catLaunchBlend((animated[1]-ground)/(.13*scale)) : 0;
          const pass = leg.rear ? (.125+.035*crossing) * (1-catLaunchBlend((-ahead-.35)/.48)) : -.05;
          const tuck = leg.rear ? -.13*catLaunchBlend((ahead+.68)/.44) : (.07+.20*entering)*(1-catLaunchBlend((ahead+.05)/.55));
          animated[0] += sin*scale*tuck*passWidth;
          animated[2] += cos*scale*tuck*passWidth;
          const side = (i%2 ? 1 : -1) * scale * pass * passWidth;
          animated[0] += cos*side;
          animated[2] -= sin*side;
        }
        if (launching) {
          // Begin holding at visible touchdown, even between authored keys.
          const step = catLaunchStep(frameState.launchPhase,launchProgress,i);
          if (!step.done && (step.progress < .5 || authored[1] > ground + .001*scale)) {
            // The first step owns this paw until it lands. A temporary
            // support from the last frame must not pull it back at touchdown.
            frameState.gaitContacts[i] = null;
            frameState.gaitSwings[i] = null;
            continue;
          }
        }
        const shoulder = transformManager.getWorldTransform(leg.upper).translation;
        const elbow = transformManager.getWorldTransform(leg.lower).translation;
        const maximum = Math.hypot(...elbow.map((v,k)=>v-shoulder[k])) + Math.hypot(...authored.map((v,k)=>v-elbow[k]));
        const previousAnchor = journey?.gait ? frameState.gaitContacts[i] ?? undefined : undefined;
        // Push from the loaded hind pair before transferring to the
        // leading wrist. A trailing hock must release at full extension,
        // a little farther back as the drive picks up speed.
        const driving = firstDrive && previousAnchor && (leg.rear
          ? Math.hypot(previousAnchor[0]-frameState.position[0],previousAnchor[2]-frameState.position[2]) < (.84+.12*catLaunchBlend((sprintSpeed-1.15)/.12))*scale
          : floorSprint && animated[1] < ground+.06*scale &&
            (previousAnchor[0]-frameState.position[0])*Math.sin(frameState.heading)
              +(previousAnchor[2]-frameState.position[2])*Math.cos(frameState.heading) > .15*scale);
        // The hips slide wide over a planted pad later in this frame.
        const socket = leg.rear && skidYaw ? [shoulder[0]+Math.cos(frameState.heading)*skidShift*scale,shoulder[1],
          shoulder[2]-Math.sin(frameState.heading)*skidShift*scale] : shoulder;
        // Keep the last loaded wrist down while the hinds gather in a
        // fast turn. Release before reaching the limit of the foreleg.
        const braceTurn = i===1 && floorSprint && trailSprint && bendLoad>.45 && previousAnchor
          && animated[1]<ground+.075*scale && Math.hypot(...previousAnchor.map((v,k)=>v-shoulder[k]))<maximum-.01*scale;
        // Carry both hinds into the slip. As soon as a wrist lands,
        // let the inside leg recover and the outside pad take the load.
        const slidingHind = leg.rear && floorSprint && trailSprint && cornering && skid && !board;
        const slidingPair = slidingHind && skid.grip>.04 && skid.grip<.26 && Math.abs(skidYaw)>.025
          && !frameState.gaitContacts[0] && !frameState.gaitContacts[1] && previousAnchor
          && Math.hypot(...previousAnchor.map((v,k)=>v-socket[k]))<maximum-.01*scale;
        // A quick drift step can lift again after a single slow frame.
        // Keep the outside pad loaded long enough to see it slip.
        const scrubbing = slidingHind && drifting && previousAnchor && i===(skidYaw < 0 ? 3 : 2)
          && frameState.skidLoad[i-2]<.03 && Math.hypot(...previousAnchor.map((v,k)=>v-socket[k]))<maximum-.01*scale;
        let anchor = driving || braceTurn || slidingPair || scrubbing ? previousAnchor
          : journey?.gait ? catGaitContact(animated, previousAnchor, ground, scale) : undefined;
        if (step?.slid && !step.to) anchor = [animated[0],ground,animated[2]];
        // Catch a brief hind contact and the first descending wrist in
        // a turn before the next sample can drag the pad across the floor.
        if (!anchor && (leg.rear || i===0 && cornering) && floorSprint && trailSprint && animated[1] <= ground+.0015*scale)
          anchor = [animated[0],ground,animated[2]];
        // Reach a little farther with the lead wrist so it can carry
        // the bank until the hind pair is ready to land.
        if (i===1 && anchor && !previousAnchor && floorSprint && trailSprint && bendLoad>.45) {
          const lead = (.14+.55*Math.abs(skidYaw))*scale*bendLoad;
          anchor = [anchor[0]+lead*Math.sin(frameState.heading),ground,anchor[2]+lead*Math.cos(frameState.heading)];
        }
        // The outside hind braces just ahead of the slide. Set the pad
        // down within a centimetre of its landing. On the second
        // contact catch only the last fraction of a descending step.
        if (!anchor && leg.rear && floorSprint && cornering && skid && i === (bank < 0 ? 3 : 2)
            && ((skid.grip > .04 && skid.grip < .13 && animated[1] < ground+.035*scale)
              || (skid.grip > .44 && skid.grip < .58 && animated[1] < ground+Math.min(.009,.42*deltaSeconds)*scale)))
          // A toe just starting to lift is still on the same scuff.
          // Reacquiring the clip here can pull it sideways before toe-off.
          anchor = previousAnchor ?? [animated[0],ground,animated[2]];
        // Give the inside hock room to extend through the shared slide.
        if (slidingHind && anchor && !previousAnchor && skid.grip>0 && skid.grip<.14 && i===(bank < 0 ? 2 : 3)) {
          // A pad landing earlier in the lean has further to travel.
          const lead = (.08+.13*(1-catLaunchBlend(skid.grip/.055)))*scale*bendLoad;
          anchor = [anchor[0]+lead*Math.sin(frameState.heading),ground,anchor[2]+lead*Math.cos(frameState.heading)];
        }
        const lastPad = previousGaitPads?.[i];
        // Changing the swing phase just as a wrist unloads can put its
        // first airborne target behind the planted pad. Preserve the
        // lateral step and let it rise there until the shoulder passes.
        if (!leg.rear && wristBlend > .1 && previousAnchor && !anchor) {
          const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
          const back = (previousAnchor[0]-animated[0])*sin + (previousAnchor[2]-animated[2])*cos;
          if (back > 0) {
            animated[0] += back*sin;
            animated[2] += back*cos;
          }
        }
        let swing = frameState.gaitSwings[i];
        if (!stopPads && (bendingStride || trailWalk) && anchor && !previousAnchor && !swing && lastPad
          && lastPad[1]-previousLift(i) <= ground+.0015*scale && animated[1] <= lastPad[1]-previousLift(i)) {
          // A shortened stride can turn several degrees between the last
          // descending sample and touchdown. Keep the pad's visible XZ if
          // it was already within catGaitContact's stance retention band.
          anchor = [lastPad[0],ground,lastPad[2]];
        }
        if (!stopPads && blendingGait && lastPad && animated[1] <= ground+.008*scale && lastPad[1]-previousLift(i) <= ground+.008*scale
          && (previousAnchor || animated[1] <= lastPad[1]-previousLift(i)+.0005*scale)) {
          // A crossfade can lower the pad before its release offset has
          // faded. Keep the visible touchdown instead of dragging it to the
          // incoming clip on the last frame of the swing.
          if (swing?.release) swing = null;
          anchor = previousAnchor ?? [lastPad[0],ground,lastPad[2]];
        }
        const releaseGap = frameState.gait === 'walk' && frameState.blend >= 1 && !onCurve ? .045 : .012;
        // A planted paw has more room outside its shoulder than between the two legs.
        const across = previousAnchor && onCurve ? ((previousAnchor[0]-socket[0])*Math.cos(frameState.heading) -
          (previousAnchor[2]-socket[2])*Math.sin(frameState.heading)) * (i % 2 ? 1 : -1) / scale : 0;
        // The procedural swing already covers the entire recovery.
        // A second adjustment would pull a landing back into the air.
        const scripted = pawWeight===1 || (!leg.rear && wristBlend>.1);
        if (scripted) swing = null;
        if (!scripted && !driving && !braceTurn && !slidingPair && !scrubbing && !stopPads && !swing && previousAnchor && (anchor && !launching && !frameState.preparation && (Math.hypot(...previousAnchor.map((v,k)=>v-socket[k])) > maximum-.004*scale
          || frameState.blend<1 && Math.hypot(animated[0]-previousAnchor[0],animated[2]-previousAnchor[2])>(leg.rear?.075:.04)*scale
          || onCurve && (across < -.12 || across > .18))
          || !anchor && Math.hypot(animated[0]-previousAnchor[0],animated[2]-previousAnchor[2]) > releaseGap*scale)) {
          const spec=CAT_GAITS[frameState.gait];
          const phase=((frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset-spec.offsets[i])%1+1)%1;
          const stroke = frameState.gallopReach ? catGallopStroke(frameState.gallopReach) : frameState.walkStride;
          const remaining=(frameState.walkStride+frameState.gallopReach-phase*stroke)/Math.max(.1,frameState.gaitSpeed);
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
          // A short walk to a wall never enters the gallop stop. Aim
          // the final hind adjustment at the resting hip before the
          // sideways travel carries the body past the planted toes.
          if (trailWalk && leg.rear && !swing.elapsed && !swing.release && finishLeft < .30) {
            const last = frameState.routeLegs[frameState.routeLegs.length-1];
            if (last.exitTurnTime && !last.supportId && last.exitHeading !== undefined) {
              const end = last.path[last.path.length-1];
              const sin = Math.sin(last.exitHeading), cos = Math.cos(last.exitHeading);
              const side = i % 2 ? .215 : -.215;
              swing.landing = [end[0]+scale*(side*cos-.43*sin),ground,end[2]-scale*(side*sin+.43*cos)];
              swing.earlyLift = false;
            }
          }
          swing.elapsed += deltaSeconds;
          // Commit the adjustment step's touchdown before the pad lowers.
          // Following the moving clip target all the way down drags the toes.
          const spec = CAT_GAITS[frameState.gait];
          const phase = ((time / clip.duration - spec.offsets[i]) % 1 + 1) % 1;
          if (!swing.earlyLift && !swing.release && !swing.landing && swing.elapsed >= .08 && animated[1] <= ground+.012*scale) {
            const supportLeft = (spec.stance-phase)*frameState.walkStride/Math.max(.1,frameState.gaitSpeed);
            if (supportLeft > .14-swing.elapsed+1/30) swing.landing = [animated[0], ground, animated[2]];
            // Too little support left to land on. Stay up into the scheduled
            // swing instead of brushing the floor for one frame.
            else if (phase >= spec.stance/2 && phase < (1+spec.stance)/2) swing.earlyLift = swing.carried = true;
          }
          // A late adjustment becomes the start of the scheduled swing. Fade
          // its extra lift by mid-swing so the authored paw lands just once.
          let clearance: number | undefined;
          if (swing.earlyLift) {
            const t = Math.max(0, Math.min(1, (phase - spec.stance) / ((1 - spec.stance) / 2)));
            clearance = phase >= spec.stance / 2 ? 1 - t * t * (3 - 2 * t) : 0;
            // A gait switch moves the phase, while the new clip's own arc only
            // has the weight of the crossfade. Hand the lift over at that same
            // weight, or the pad drops in one frame and skims the floor.
            if (swing.gait && swing.gait !== frameState.gait) swing.handover = swing.clearance;
            if (swing.handover !== undefined) {
              const weight = frameState.blend * frameState.blend * (3 - 2 * frameState.blend);
              clearance = swing.handover + (clearance - swing.handover) * weight;
            }
            swing.gait = frameState.gait;
            swing.clearance = clearance;
          }
          reach = catGaitSwing(swing.from,swing.landing ?? animated,swing.elapsed,scale,swing.release,clearance,swing.carried);
          // A held push can end partway through the authored swing.
          // Roll off the pad instead of jumping to the midair height.
          if (leg.rear && swing.release && floorSprint && trailSprint &&
              (sprintSpeed<1.95 && rawSpeed>priorSpeed || skid && skid.grip>.18 && skid.grip<.45 && cornering))
            reach[1]=ground+(reach[1]-ground)*catLaunchBlend(swing.elapsed/.055);
          // A braking stride can end mid-swing. Bring that pad down with the
          // crouch so both hind legs have support for the push.
          reach[1] += (ground-reach[1])*frameState.preparation;
          anchor = undefined;
          // A release can come down a fraction above the floor before its fade
          // ends, and a hop just before its time is up. Keep that touchdown
          // instead of sliding out the rest.
          // A descending wrist can finish its release in the stance
          // retention band. Lock the visible contact before the next
          // clip sample moves the toes across the threshold.
          const contactBand = !leg.rear && floorSprint && trailSprint && swing.release
            && swing.elapsed>=swing.release.duration ? .0015 : .001;
          const touchdown = swing.release
            ? reach[1] <= ground || reach[1] <= ground+contactBand*scale && (phase < spec.stance || phase > (1+spec.stance)/2)
            : swing.elapsed >= .07 && reach[1] <= ground+.0015*scale;
          if (touchdown || frameState.preparation>.5 && reach[1]<=ground+.001*scale) {
            // A release can be re-caught in the same frame at high FPS.
            // Keep the original contact until the toes actually lift.
            anchor = reach = swing.release && previousAnchor ? previousAnchor : [reach[0], ground, reach[2]];
            swing = null;
          } else if (swing.elapsed >= (swing.release?.duration??.14) && !clearance) {
            anchor = swing.landing;
            swing = null;
          }
        }
        // At gallop the last few millimetres of a landing can span a
        // whole frame. Keep the visible pad in place until it lifts or
        // takes weight. An intentional skid still owns its contact.
        if (sprintGrip && leg.rear && !stopPads && !board && lastPad &&
            lastPad[1]-previousLift(i) <= ground+.01*scale && (reach ?? animated)[1] <= ground+.01*scale) {
          if (anchor) anchor = reach = previousAnchor ?? [lastPad[0], ground, lastPad[2]];
          else reach = [lastPad[0], (reach ?? animated)[1], lastPad[2]];
        }
        frameState.gaitSwings[i] = swing ?? null;
        // In a rapid change of bank the hind can land before the wrist
        // releases. Shorten the incoming step before fixing its anchor.
        const wrist=leg.rear && collecting && !previousAnchor && !board && frameState.gaitContacts[i-2];
        if (wrist) {
          const toe=reach ?? animated;
          const dx=wrist[0]-toe[0], dz=wrist[2]-toe[2], dy=wrist[1]-toe[1];
          const spacing=.31*scale;
          if (dx*dx+dz*dz+dy*dy<spacing*spacing) {
            const sin=Math.sin(frameState.heading), cos=Math.cos(frameState.heading);
            const lateral=dx*cos-dz*sin;
            const gap=Math.sqrt(Math.max(0,spacing*spacing-lateral*lateral-dy*dy))-dx*sin-dz*cos;
            reach=[toe[0]-sin*gap,toe[1],toe[2]-cos*gap];
            if (anchor) anchor=reach;
          }
        }
        // Keep the pad, including its forward toe offset, inside a narrow
        // top while turning. Limit the target before solving the leg.
        if (board) {
          reach ??= animated;
          for (const k of [0,2]) {
            const inset = Math.min(.18 * scale, (board[1][k] - board[0][k]) / 2);
            reach[k] = Math.max(board[0][k] + inset, Math.min(board[1][k] - inset, reach[k]));
          }
        }
        let slipTurn = 0;
        if (leg.rear && (!anchor || anchor !== previousAnchor)) {
          frameState.skidTravel[i-2] = frameState.skidSpin[i-2] = frameState.skidLoad[i-2] = 0;
        } else if (leg.rear) frameState.skidLoad[i-2] += deltaSeconds;
        if (leg.rear && floorSprint && cornering && skidYaw && skid && !board && anchor) {
          // A short outside stance can fall entirely between frames.
          // Mark its first loaded frame, even before the full sideways yaw.
          const catches = outside && anchor !== previousAnchor && (drifting || cut > .5 && Math.abs(skidYaw) > .09);
          // A fast, slipping stance may last just one rendered frame.
          // Emit on touchdown, then move the pad only during support.
          const contactTime = anchor === previousAnchor ? deltaSeconds : 0;
          const slide = skidPawTravel(skid, i, contactTime, frameState.skidTravel[i-2],drifting) * scale;
          const spin = cutting && openSprint && Math.abs(skidYaw) > .21 && (drifting || rawSpeed > priorSpeed)
            ? skidPush(skid,contactTime,frameState.skidSpin[i-2],drifting) * scale : 0;
          if (slide || spin || catches) {
            frameState.skidSpin[i-2] += spin / scale;
            frameState.skidTravel[i-2] += Math.abs(slide) / scale;
            // A slipping pad pivots with the hips. It stops turning
            // as soon as the toes catch.
            slipTurn = -slide / scale;
            // On entry the pad coasts diagonally. Once the hips are
            // sideways the paw scrabbles back against the direction of
            // travel while still slipping outwards.
            const forward = (drifting ? 0 : 1.5 * Math.abs(slide)) - spin;
            const sin = Math.sin(frameState.heading), cos = Math.cos(frameState.heading);
            anchor = reach = [anchor[0] + cos*slide + sin*forward, ground, anchor[2] - sin*slide + cos*forward];
            if (apartmentOffset && journey?.apartment)
              anchor = reach = wallSafePaw(anchor,frameState.position,apartmentOffset,.33*scale);
            // Only a sliding, planted hind paw emits. No dust on the
            // approach, in flight, on a board or on a traffic diversion.
            if (smoking && drifting && outside && cutting && openSprint)
              kickDust(anchor,skidYaw,.83+.17*dive,.15-.06*catLaunchBlend((cutAngle-2.35)/.45),1-catLaunchBlend((cutAngle-1.6)/.65));
          }
        }
        frameState.gaitContacts[i] = anchor ?? null;
        // An adjustment swing releases the anchor before the pad clears
        // the floor. Keep its heading through catGaitContact's stance band.
        if (journey?.gait) {
          frameState.gaitPadHeadings ??= [];
          const heldHeading = (frameState.gaitPadHeadings[i] ?? frameState.heading) + slipTurn;
          const difference = heldHeading-frameState.heading;
          const planted = !!anchor || (reach ?? animated)[1] <= ground + .0015 * scale;
          const twist = Math.atan2(Math.sin(difference),Math.cos(difference))
            * (planted ? 1 : Math.exp(-deltaSeconds*24));
          frameState.gaitPadHeadings[i] = frameState.heading+twist;
          turnCatPaw(transformManager, leg, twist);
        }
        if (settle && !anchor && !swing && animated[1] > ground+.015*scale) {
          reach = [...animated];
          reach[1] -= (animated[1]-ground-.015*scale)*.40*settle*settle*(3-2*settle);
        }
        if (scrabble && leg.rear) {
          reach = skidScrabble(reach ?? animated,frameState.position,frameState.heading,scale,
            frameState.expressionTime,scrabble,i===3);
        }
        if (!reach && !along && !wide && animated[1]===authored[1]) continue;
        reach ??= animated;
        const sole = levelSoles[i] = transformManager.getWorldTransform(leg.paw).data;
        // A curving exit can still be releasing the last planted paw when
        // the launch clock ends. Keep the shoulder free until it clears.
        // A braking step has its own arc, so its sole cannot follow the clip:
        // flat on the floor, toes trailing at the push and raised to land.
        if (stopPads && frameState.turnSoles.length === 4) {
          const { to, since, lands } = frameState.stopPaws![i];
          const u = to ? Math.min(1,(since-finishLeft)/Math.max(1e-6,since-lands)) : 0;
          const pitch = .45*Math.sin(Math.PI*u)*Math.sin(2*Math.PI*Math.min(1,u*1.15)-.2), c = Math.cos(pitch), d = Math.sin(pitch);
          for (const column of [0,4]) {
            const start = column ? 3 : 0, axes = frameState.turnSoles[i];
            const axis = yawPawVector([axes[start],axes[start+1]*c-axes[start+2]*d,axes[start+2]*c+axes[start+1]*d],
              frameState.gaitPadHeadings[i] ?? frameState.heading);
            for (let k=0;k<3;k++) sole[column+k] = axis[k];
          }
        }
        if (scrabble && leg.rear || extended || launching || frameState.preparation || stopPads || swing?.earlyLift && !swing.carried && onCurve) {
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
          if(swing && !swing.release && (!swing.earlyLift || swing.carried)) {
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
            .rotate(level.angle,tailParentAxis(level.axis,transformManager.getWorldTransform(leg.distal).data)).translate(pivot));
        }
      }
      // Leave the gallop as the wrists load in front of the last flights.
      if (trailSprint && !sprintStop && frameState.gait === 'run' && !posingFeet && finishLeft < 1.05 && deltaSeconds > 0) {
        const pads = turningRig.legs.map(leg => transformManager.getWorldTransform(leg.paw).translation as Vec3), last = frameState.stopTrace;
        const phase = travelPhase-Math.floor(travelPhase);
        // At full speed the hind feet need the time to come under. A slower
        // gallop can finish the drive over its forelegs first.
        const ready = extended ? .15 : .08+.22*catLaunchBlend((2.6-frameState.gaitSpeed*scale)/.5);
        if (last && pads.some(p=>p[1]<=frameState.position[1]+.1015*scale) && finishLeft < .93 && finishLeft > .12 && frameState.gaitSpeed < priorSpeed && (phase > ready && phase < ready+.24 || finishLeft < .45 && !catGallopAirborne(phase))) {
          const paces = pads.map((pad,i) => pad.map((v,k) => (v-last[i][k])/deltaSeconds) as Vec3);
          frameState.stopPaws = startCatStop(pads, paces, frameState.position[1]+.10*scale, finishLeft, scale, stopRoot);
          frameState.stopFrom = finishLeft;
          // A wall finish brakes sideways even if the previous bend
          // was too short to produce smoke. Let the rear pads follow
          // the pelvis into the final stance on either approach.
          const lastLeg = frameState.routeLegs[frameState.routeLegs.length-1];
          const wallStop = !!lastLeg?.exitTurnTime && !lastLeg.supportId && onFloor;
          frameState.stopSlide = !request.reduceMotion && !avoiding &&
            (wallStop || frameState.expressionTime < frameState.slideUntil);
          frameState.gaitSwings = [];
        }
        frameState.stopTrace = pads;
      }
    } else { frameState.gaitContacts = []; frameState.gaitSwings = []; frameState.gaitPadHeadings = []; }
    // A crossfade or a pair of simultaneous reach corrections can release
    // the last stance paw. Transfer weight only after another pad lands.
    // Use the visible pad positions so the support also survives clip changes.
    if (needsSupport && turningRig && previousGaitPads) {
      const ground = frameState.position[1] + .10 * scale;
      let support = -1, best = Infinity;
      for (let i = 0; i < turningRig.legs.length; i++) {
        const pad = transformManager.getWorldTransform(turningRig.legs[i].paw).translation;
        if (!frameState.gaitSwings[i] && pad[1] <= ground + .0015 * scale) { support = -1; break; }
        const last = previousGaitPads[i];
        const gap = Math.max(0, last[1] - previousLift(i) - ground);
        // Prefer a loaded pad close to the next footfall. A transition
        // from airborne trot instead lands the lowest descending paw.
        const cost = gap <= .0015 * scale
          ? Math.hypot(pad[0] - last[0], pad[2] - last[2]) + pad[1] - ground
          : scale + 2 * (pad[1] - ground) - gap;
        if (cost < best) { best = cost; support = i; }
      }
      if (support >= 0) {
        const leg = turningRig.legs[support], last = previousGaitPads[support];
        const loaded = last[1] - previousLift(support) <= ground + .0015 * scale;
        if (loaded) {
          const fixed = supportHeadings?.[support] ?? previousHeading;
          turnCatPaw(transformManager, leg, fixed - (frameState.gaitPadHeadings[support] ?? frameState.heading));
          frameState.gaitPadHeadings[support] = fixed;
        }
        const sole = transformManager.getWorldTransform(leg.paw);
        const point = loaded ? last : sole.translation;
        const contact: Vec3 = [point[0], ground, point[2]];
        // An airborne paw caught in an adjustment hop lands flat. Its toes would
        // otherwise drop on the next frame, with the pad already planted.
        placeCatPaw(transformManager, leg, contact, loaded ? sole.data : levelSoles[support] ?? sole.data, frameState.heading, scale);
        frameState.gaitSwings[support] = null;
        frameState.gaitContacts[support] = contact;
      }
    }
    let renderedPosition = frameState.position;
    frameState.supportLift = 0;
    const floorLanding = hopPhase !== undefined
      && hopPhase >= CAT_JUMP_TOUCHDOWN && frameState.position[1] <= FLOOR_Y + .001;
    const floorPush = journey?.jump && segment.name === 'jumpOn' && hopPhase !== undefined
      && hopPhase <= CAT_JUMP_TAKEOFF && frameState.position[1] <= FLOOR_Y + .001;
    frameState.pawLifts = [];
    const onRugFloor = request.rugSurfaces?.length && frameState.position[1] <= FLOOR_Y + .001;
    // A landing can straddle the rug edge. Use the same support for each
    // pad from touchdown through the first stride, before capturing launchFeet.
    const upright = !journey?.jump && !journey?.bed && !journey?.bathroom
      && (walking || floorStop || steppingTurn || selectedClip === 'eating' || ['idle','idle2','blinkIdle'].includes(selectedClip));
    const separatePads = onRugFloor && turningRig && !crawling && (upright || floorLanding || (routeHop && phase <= CAT_JUMP_TAKEOFF));
    const inFlight = routeHop && phase > CAT_JUMP_TAKEOFF && phase < CAT_JUMP_TOUCHDOWN;
    if (!separatePads && !inFlight && request.rugSurfaces?.length && supportingPaws.length) {
      // Direct furniture takeoffs and reclining poses use the entire support plane.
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
      const enabled=!request.reduceMotion && (!crawling || crawlPush) && !journey?.bed && !journey?.bathroom;
      const bend=enabled ? steppingTurn ? catTurnPose(frameState.turnAngle,turnPhase??1).head : walking ? Math.max(-.22,Math.min(.22,turn)) : 0 : 0;
      const gaitPhase=frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset;
      const target=catSpinePose(gaitPhase,
        enabled && walking ? frameState.gaitSpeed : 0,bend,enabled ? jumpPose : undefined,
        enabled && segment.name==='batToy' && !posingFeet && turnPhase===undefined ? time/clip.duration : undefined);
      if(sprintCrawl) {
        // Follow the alternating supports of the low stride without
        // lifting the shoulders into the seat. The paw solve stays fixed.
        const weight=catLaunchBlend(frameState.elapsed/.18)*catLaunchBlend((leftToPush-1)/.75);
        // Lower the neck most at the centre of the passage and
        // unfold before the last stride, independently of foot phase.
        const span=frameState.distance/scale+leftToPush;
        duck=weight*(1+.46*Math.sin(Math.PI*frameState.distance/(span*scale))**2);
        const phase=2*Math.PI*travelPhase;
        const fore=weight*Math.sin(phase-.18*2*Math.PI),hind=weight*Math.sin(phase);
        const flexion=weight*Math.cos(2*phase-.36*Math.PI);
        target.chestRoll+=.112*fore;
        target.hipRoll-=.094*hind;
        target.chestYaw+=.062*fore;
        target.hipYaw-=.047*hind;
        target.scapula+=.060*fore;
        target.chestLift-=.052*fore*fore+.070*duck;
        target.hipLift-=.049*hind*hind+.025*duck;
        target.arch+=.048*flexion;
        target.chestPitch+=.058*flexion;
        target.hipPitch-=.042*flexion;
      }
      if(enabled && pushCompression) {
        target.arch+=.55*pushCompression;
        target.hipPitch-=.8*pushCompression;
        target.chestPitch+=.65*pushCompression;
      }
      if(enabled && dropBalance && hopPhase!==undefined) {
        // Look over the lip and lower the sternum as the wrists catch
        // the drop. Keep the pelvis up until the rear pads arrive.
        const peer=catLaunchBlend(hopPhase/.16)*(1-catLaunchBlend((hopPhase-.16)/.18));
        // A linked landing is already loaded for its next push.
        const catchLoad=expressionTo && expressionTo[1]<=FLOOR_Y+.01
          ? catLaunchBlend((hopPhase-.65)/.135)*(1-catLaunchBlend((hopPhase-.805)/.18)) : 0;
        target.chestLift-=.085*peer+.11*catchLoad;
        target.hipLift-=.127*catchLoad;
        target.chestPitch+=.12*peer+.08*catchLoad;
        target.chestRoll+=dropBalance*.085*catLaunchBlend((hopPhase-.17)/.18)*(1-catLaunchBlend((hopPhase-.39)/.25));
        target.arch+=.04*catchLoad;
        if(staggeredCatch) {
          // Collect the hindquarters while the shoulders tip down.
          // Open the hips again as the forelegs reach full extension.
          const fold=catLaunchBlend((hopPhase-.36)/.15)*(1-catLaunchBlend((hopPhase-.51)/.17));
          target.hipPitch-=.18*fold;
          target.arch+=.075*fold;
          // Carry the shoulders over the planted wrists until the rear
          // legs take the load, then settle back into the idle stance.
          const brace=catLaunchBlend((hopPhase-.705)/.08)*(1-catLaunchBlend((hopPhase-.785)/.115));
          const pass=catLaunchBlend((hopPhase-.76)/.115)*(1-catLaunchBlend((hopPhase-.875)/.125));
          // On a braking stride the moving root already carries the
          // shoulders. Let the hips follow without a second forward rock.
          transferForward+=(floorStride ? -.022 : .035)*pass-.066*brace;
        }
      }
      // Longer flights have time to gather the feet before the descent.
      // Keep short hops and the separate drop pose on their usual curves.
      const flightGather=highTransfer && !dropBalance && launch ? catLaunchBlend((launch.flightSeconds-.55)/.10) : 0;
      if(enabled && highTransfer && hopPhase!==undefined && !dropBalance) {
        // The lumbar spine opens during extension, then rounds as the
        // hind legs swing beneath the pelvis before the next catch.
        const open=catLaunchBlend((hopPhase-.18)/.16)*(1-catLaunchBlend((hopPhase-.34)/.17));
        const fold=catLaunchBlend((hopPhase-.41)/.16)*(1-catLaunchBlend((hopPhase-.57)/.15));
        const collect=flightGather*catLaunchBlend((hopPhase-.30)/.145)*(1-catLaunchBlend((hopPhase-.445)/.14));
        target.arch+=.095*fold-.067*open+.058*collect;
        target.hipPitch+=.14*open-.12*fold-.13*collect;
        target.chestPitch+=.075*(fold-open);
        if(flightGather && expressionTo && Math.abs(expressionTo[1]-expressionFrom[1])<.1*scale) {
          // A long leap between level supports gets little pitch from
          // the height difference. Uncoil at takeoff, then let the
          // forequarters yield while the hind feet are still in flight.
          const catchPhase=hopPhase-CAT_JUMP_TOUCHDOWN;
          const absorb=flightGather*catLaunchBlend(catchPhase/.06)*(1-catLaunchBlend((catchPhase-.06)/.105));
          target.arch+=flightGather*(.065*fold-.052*open);
          target.hipPitch+=flightGather*(.08*open-.075*fold);
          target.chestLift-=.082*absorb;
          target.chestPitch+=.08*absorb;
        }
      }
      // The lead wrist loads just after phase zero. Ease the bank as
      // the paws gather in flight, then reload on the next contact.
      const unload = cornering ? cornering * (.5 - .5 * Math.cos(2 * Math.PI * (gaitPhase - .1))) : 0;
      if(enabled && trailBend!==undefined) {
        // Steer from the route tangent, independently of the stance leg.
        // Steady the alternating gait yaw as the turn takes over. The
        // inside shoulder lowers first and the pelvis trails the chest.
        const curve=Math.min(1,Math.abs(steer)*3);
        target.chestYaw=target.chestYaw*(1-.82*curve)+.29*steer;
        target.hipYaw=target.hipYaw*(1-.82*curve)-.16*steer;
        const loading = .06*cornering-.16*unload;
        target.chestRoll=target.chestRoll*(1-.7*curve)-bank*(1+loading);
        target.hipRoll=target.hipRoll*(1-.7*curve)-bank*(.72+.5*loading);
        if(runningPhase!==undefined) {
          const t=runningPhase/CAT_JUMP_TAKEOFF;
          const gather=Math.sin(Math.PI*t)**2;
          target.hipLift-=.078*gather;
          target.chestLift+=.095*catLaunchBlend(t)-.05*gather;
          target.chestPitch-=.18*catLaunchBlend(t);
        }
      }
      if(enabled && sitBack) {
        // After the last push, sink behind the braced forepaws. Unload
        // before the idle handoff without lengthening the stopping steps.
        const brace = sprintStop ? sitBack*catLaunchBlend((frameState.stopFrom-finishLeft)/.14)
          *catLaunchBlend(finishLeft/.18) : 0;
        target.hipLift-=.095*sitBack + (frameState.stopSlide ? .161 : .115)*brace;
        target.chestLift-=.055*brace;
        target.hipPitch-=.10*brace;
        target.hipPitch-=.13*sitBack;
        // The back rounds once the hind feet brace, after the last push.
        if (frameState.gait!=='run') target.arch+=.030*sitBack*frameState.blend;
        target.chestPitch-=.06*sitBack;
      }
      // Let the shoulders yield over the last planted wrist. The spine
      // filter carries the weight through the handoff to standing.
      if (enabled && wallBrake && stopPads && frameState.stopSlide && finishLeft < .22) {
        const height = (Math.min(stopPads[0][1],stopPads[1][1])-frameState.position[1])/scale;
        const contact = 1-catLaunchBlend((height-.10)/.06);
        const load = contact * catLaunchBlend((.22-finishLeft)/.14);
        target.chestLift -= .145*load;
        target.chestPitch += .065*load;
      }
      if(enabled && toeOff) target.arch-=.05*toeOff;
      if(enabled && floorSprint) {
        // Coil the back as the four paws gather, then open it
        // from the hind push through the forepaw reach. The commands lead
        // the visible pose by the 45 ms response of the filter below.
        const wave=2*Math.PI*gaitPhase;
        const coil=sprintWeight*Math.max(0,Math.cos(wave-2*Math.PI*.53));
        // The hardest pushes are the ones still gathering speed.
        const open=catLaunchBlend((frameState.gaitSpeed*scale-1.6)/.54)*frameState.blend*Math.max(0,Math.cos(wave-2*Math.PI*.01));
        target.arch+=.085*coil-.066*open;
        target.hipPitch+=.10*open-.15*coil;
        target.chestPitch+=.09*coil-.08*open;
        // Sink over the braced forepaws while the hindquarters slide.
        const sink=Math.min(.21,Math.abs(skidYaw));
        target.arch-=.24*sink;
        target.chestPitch-=.08*foreLoad;
        // Keep the shoulders low until the rear pads regain grip,
        // even in the suspension phase of a fast hairpin.
        // In a sustained power slide keep the chest forward and the
        // hocks extended. Folding both ends under a collected stride
        // can put the rump below the elbows for an entire footfall.
        target.chestLift-=(.19+.23*slidingLoad)*sink + .13*foreLoad;
        target.hipLift-=(.57-.39*slidingLoad)*sink;
      }
      // Shift the load over the hind paws during the last step toward
      // a high shelf, and release with the measured takeoff pulse.
      if(enabled && shelfLoad) {
        // Keep the hocks folding through the second wrist swing instead
        // of reaching the launch crouch halfway across the bookcase.
        const compression=bookcaseTurn ? .20+.80*catLaunchBlend((contactPhase-.52)/.36) : 1;
        target.hipLift-=.105*shelfLoad*compression;
        target.chestLift-=.058*shelfLoad;
        target.arch+=.034*shelfLoad;
        target.hipPitch-=.075*shelfLoad;
      }
      if(enabled && landingLook)target.chestYaw+=.35*landingLook;
      if(enabled && landingTurn) {
        // The forequarters lead as the wrists load. Let the hips
        // catch up over the second diagonal before the hindlimb push.
        const bend=landingTurn*Math.sin(Math.PI*contactTravel);
        target.chestYaw+=.38*(jumpLook+dropLook)+.075*bend;
        if(stepTo)target.chestRoll-=.115*jumpLook;
        target.chestRoll-=.055*bend;
        target.side+=.026*bend;
        if(dropTurn || stepTo && Math.abs(landingTurn)<.85) {
          // Give at the shoulders over the planted wrists, then blend
          // into the existing crouch as the hind pads take the load.
          const peak=dropTurn ? .18 : .23;
          const absorb=catLaunchBlend(contactPhase/peak)*(1-catLaunchBlend((contactPhase-peak)/.44));
          target.chestLift-=(dropTurn ? .074 : .082)*absorb;
          target.chestPitch+=.065*absorb;
        }
      }
      // On a high finish the forelimbs absorb the landing before the
      // hindquarters fold, then recover while the tail still follows.
      if(enabled && hopPhase!==undefined && expressionTo && expressionTo[1]-expressionFrom[1]>1.55*scale
        && frameState.routeLegs.some(leg=>!!leg.trailLength)) {
        const load=Math.sin(Math.PI*catLaunchBlend((hopPhase-CAT_JUMP_TOUCHDOWN)/.27))**2;
        const tuck=Math.sin(Math.PI*catLaunchBlend((hopPhase-.28)/.4))**2;
        if(highTransfer && !linkedLanding && !landingTurn) {
          // Let the shoulders yield before the later, full-body settle.
          const catchPhase=hopPhase-CAT_JUMP_TOUCHDOWN;
          const absorb=catLaunchBlend(catchPhase/.05)*(1-catLaunchBlend((catchPhase-.05)/.085));
          target.chestLift-=.072*absorb;
          target.chestPitch+=.065*absorb;
        }
        target.chestLift-=.048*load;
        target.hipLift-=.035*load;
        target.chestPitch+=.065*load-.07*tuck;
        target.hipPitch+=.095*tuck;
        target.arch+=.052*tuck;
      }
      // Feedback from the last measured pose, applied before contact IK.
      const balance=enabled && frameState.body?.posture && (walking || steppingTurn || hopPhase!==undefined || settling)
        ? frameState.body : undefined;
      const drop=request.commandAttention?.fallenProp;
      if(enabled && drop && !linkedLanding && !posingFeet && (settling || hopPhase!==undefined && hopPhase>=CAT_JUMP_TOUCHDOWN)) {
        const {lean}=catPropReaction(frameState.noticeTime,drop.slide,drop.flight);
        const load=hopPhase!==undefined ? Math.sin(Math.PI*Math.min(1,(hopPhase-CAT_JUMP_TOUCHDOWN)/(1-CAT_JUMP_TOUCHDOWN)))**2 : 0;
        // The leg solver below keeps the toes on the board through both
        // the initial shoulder compression and the subsequent curious lean.
        target.chestLift-=.055*load+.064*lean;
        target.chestPitch+=.052*load+.115*lean;
        target.arch+=.018*lean;
        target.hipPitch-=.052*lean;
      }
      if (enabled && scrabble) {
        target.chestLift-=.065*scrabble;
        target.hipRoll+=.09*scrabble*Math.sin(2*Math.PI*3.6*frameState.expressionTime);
        target.arch+=.045*scrabble;
      }
      if (enabled && sprintDeparture && !request.reduceMotion && (turning || launching)) {
        // Load the forelegs as the head turns, then push through the
        // hind legs into the first stride without moving the paw anchors.
        const turnLoad = catLaunchBlend(frameState.turnElapsed/.11);
        const push = turnLoad * (1-catLaunchBlend((frameState.elapsed-.18)/.28));
        target.chestLift -= .15*push;
        target.hipLift -= (frameState.startArc ? .035 : .12)*turnLoad*(1-catLaunchBlend((frameState.elapsed-.12)/.20));
      }
      if(enabled && steppingTurn) {
        const pivot=catTurnPose(frameState.turnAngle,turnPhase??1,0,0,cushionTurn);
        // Retain a moving/interrupted torso's yaw while the next look begins.
        // Direct phase targets then preserve the explicit shoulder/hip delays.
        const seconds=(turnPhase??1)*catTurnDuration(frameState.turnAngle);
        const chest=Math.min(1,seconds/.10),hips=Math.min(1,seconds/.15);
        target.chestYaw=pivot.chestYaw+(frameState.turnSpineYaw?.[0]??0)*(1-chest*chest*(3-2*chest));
        target.hipYaw=pivot.hipYaw+(frameState.turnSpineYaw?.[1]??0)*(1-hips*hips*(3-2*hips));
        target.hipLift-=.10*Math.abs(pivotSkid);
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
        const rate=settling?8:key==='side'?8:key==='arch' && steppingTurn?10:key==='chestYaw'?10:key==='hipYaw'?7:22;
        const blend=request.reduceMotion || steppingTurn && (key==='chestYaw'||key==='hipYaw')?1:1-Math.exp(-deltaSeconds*rate);
        frameState.spinePose[key]+=(target[key]-frameState.spinePose[key])*blend;
      }
      const voluntary=frameState.spinePose;
      const firstStep=launching && !frameState.launchFromLanding;
      const follow=enabled && (walking || settling) && (!posingFeet || firstStep) && !frameState.preparation;
      const start=Math.max(0,Math.min(1,launchProgress/.6));
      const followWeight=firstStep?start*start*(3-2*start):1;
      // On a fast floor bend the support line stays under the paws.
      // Carry the trunk inward about that line, fading out as the stride
      // shortens. The braking trot still carries lateral momentum.
      // Let the filtered chest roll and speed unwind it through the stop.
      const bankRoll=follow && trailBend!==undefined && !crawling && !board && !runUp && (frameState.gait==='run' || sprintStop)
        ? voluntary.chestRoll*Math.max(braceCut,slidingLoad,catLaunchBlend((frameState.gaitSpeed*scale-1.6)/.8))*followWeight : 0;
      // A restrained neck response follows chest loading. The tail base
      // follows the hips, then passes that response down to the tip.
      // Keep that chain connected while the torso releases after the last step.
      for(const [key,value,rate] of [
        ['headPitch',follow?voluntary.chestPitch*.50*(1-sprintPose)*followWeight:0,settling?6:9],
        ['headYaw',follow?voluntary.chestYaw*.40*followWeight:0,settling?6:9],
        ['headRoll',follow?voluntary.chestRoll*(.25-.19*cornering)*followWeight+.28*(1-cornering)*bankRoll:0,settling?6:9],
        ['tailFollowYaw',follow?voluntary.hipYaw*1.4*followWeight:0,settling?6:8],
        ['tailFollowPitch',follow?(voluntary.hipPitch*1.1-voluntary.arch*.50)*followWeight:0,settling?6:8],
        ['tailTipYaw',follow?voluntary.tailFollowYaw:0,settling?4:6],
        ['tailTipPitch',follow?voluntary.tailFollowPitch:0,settling?4:6],
      ] as const) {
        const blend=enabled?1-Math.exp(-deltaSeconds*rate):1;
        voluntary[key]+=(value-voluntary[key])*blend;
      }
      // Keep postural recruitment separate from the voluntary head nod
      // and the outgoing gait pose. The neck cancels the added rotation.
      const flex=balancedSpine(voluntary,balance);
      // The trailing hind paw is still planted as the shoulders turn.
      // Let the pelvis follow it through its swing, finishing before
      // push-off. Use the actual pad cycle, without a second time filter.
      let hipLag=0;
      if(enabled && landingTurn && contactTravel>0) {
        const trailingHind=landingTurn>0 ? 3 : 2;
        const swing=catTurnPawOrientation(landingTurn,0,trailingHind,true,contactTravel);
        hipLag=.16*landingTurn*catLaunchBlend(contactTravel/.58)*(1-swing.settled);
      }
      // Interpolation between baked keys can carry a planted pad through
      // the cushion during compression. The cat root follows the support plane.
      const landingRoot = enabled && hopPhase !== undefined && hopPhase >= CAT_JUMP_TOUCHDOWN
        ? transformManager.getWorldTransform(entity).data : undefined;
      const cushionLanding = landingRoot && frameState.position[1] > FLOOR_Y+.05*scale;
      if (!floorLanding && !cushionLanding && frameState.landingFeet?.length) frameState.landingFeet = [];
      const pushRoot = enabled && hopPhase !== undefined && frameState.pushFeet?.length
        ? transformManager.getWorldTransform(entity).data : undefined;
      const leapPhase=hopPhase ?? runningPhase;
      const leap = enabled && leapPhase !== undefined && expressionTo && leapPhase > CAT_JUMP_PREPARE && leapPhase < CAT_JUMP_HIND_TOUCHDOWN
        ? catJumpBody(leapPhase, expressionFrom, expressionTo, scale, flightArc, runningJump || runningPhase!==undefined, !!floorStride) : undefined;
      if(sprintCrawl || skidYaw || sitBack || firstPads || lastStance || (crawlExit && frameState.blendApplied<1) || leap || pushRoot || landingRoot || balance || Object.values(flex).some(value=>Math.abs(value)>1e-6)) {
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
            .translate([pivot[0], pivot[1] + leap.lift + liftFirstCarry, pivot[2] + leap.forward]);
        }
        // About .56 rig units from the loaded pad to the middle of
        // the back. Lower the spine along the same arc before leg IK.
        const reach = trailSprint && sprintPose ? sprintPose * catLaunchBlend((frameState.gaitSpeed*scale-2.85)/.65) : 0;
        const compression = Math.max(reach,hindContact);
        const gather = bankRoll || compression || skidYaw ? .5 + .5*Math.cos(2*Math.PI*(gaitPhase-.54)) : 0;
        if (bankRoll || compression) {
          // Fold the legs under a low trunk in suspension. A banked
          // stride already has its own compression over the inside legs.
          const low = .049 * compression * (1-bendLoad) * gather*gather;
          spine=spine.translate([-.56*Math.sin(bankRoll),.56*(Math.cos(bankRoll)-1)-bendLoad*(.038+.055*gather)-low,0]);
        }
        // Pivot the slide at the shoulders. The hips travel furthest and
        // the forepaws keep carrying the cat along the line.
        if (skidYaw) {
          const [x,y,z]=spine.translation;
          // On a full cut let the shoulders steer past the sliding hips.
          // Move the pivot back so the hocks stay within their reach.
          const steer = catLaunchBlend((Math.abs(skidYaw)-.47)/.085);
          const pivot = .47-.19*steer;
          spine=spine.translate([-x,-y,-z-pivot]).rotate(skidYaw*(1+.22*steer),[0,1,0]).translate([x,y,z+pivot]);
        }
        // The forelegs brace out in front while the trunk stays behind.
        if (sitBack) {
          // Carry the shoulders behind the wrists through the final
          // two-paw plant, then rock forward into idle on the same pads.
          const planted = sprintStop && frameState.stopSlide
            ? catLaunchBlend((.48-finishLeft)/.18)*catLaunchBlend(finishLeft/.14) : 0;
          spine=spine.translate([0,-(.055+.055*planted)*sitBack,-(.105+.12*planted)*sitBack]);
        }

        // The end and beginning of the two authored clips each rise
        // into idle. Cancel that shared rise (measured on the posed GLB)
        // while the IK targets above stay at the same four contacts.
        if(rebound || transferSide || transferForward || pushCompression) {
          spine=spine.translate([transferSide,-.165*rebound-pushCompression,.028*rebound+transferForward]);
        }
        if(leap || bankRoll || compression || skidYaw || sitBack || rebound || transferSide || transferForward || pushCompression)
          transformManager.setTransform(turningRig.spine,spine);
        const neckTarget=transformManager.getWorldTransform(turningRig.neck).translation;
        const move=balance?.offset;
        const shift:Vec3=move ? [flex.side+move[0]/METRES_PER_RIG_UNIT,flex.arch+move[1]/METRES_PER_RIG_UNIT,
          move[2]/METRES_PER_RIG_UNIT] : [flex.side,flex.arch,0];
        // Flex through the first bounds and the last braking stride. Limit
        // the rise of the pelvis above the floor, keeping the pad targets.
        // Lower the back and tail base with the hips. Release the extra
        // compression before idle takes over, even on a short stop.
        if (trailSprint && onFloor && bendLoad < 1) {
          const loading = catLaunchBlend(sitBack/.65);
          // Give each pivot or jump its own final steps. The route may
          // continue long after this individual floor run has ended.
          const drive = runway*catLaunchBlend((strideLeft-.45)/.45)
            *catLaunchBlend((sprintSpeed-.15)/.75)*(1-catLaunchBlend((sprintSpeed-2.85)/.55));
          if (loading || drive) {
            const hip = (transformManager.getWorldTransform(turningRig.legs[2].torso).translation[1]-frameState.position[1])/scale;
            const rise = hip+flex.hipLift;
            shift[1] -= .75*catLaunchBlend(finishLeft/.3)*(1-bendLoad)*Math.max(loading,drive)*Math.max(0,rise-(.695-.08*loading));
          }
        }
        // Let the shoulders load behind the wrists and move through
        // the end of the first push without changing the route clock.
        if (firstBound) {
          const load=catLaunchBlend((frameState.elapsed-.07)/.14)*(1-catLaunchBlend((frameState.elapsed-.21)/.17));
          shift[2]-=.017*load*runway;
        }
        transformManager.setTransform(turningRig.spine,spine.translate(shift));
        const parent=transformManager.getWorldTransform(turningRig.spine).data;
        // Anchor both ends of the curve; translating the root alone just bobs
        // a rigid cat. The middle skin rises between the anchored endpoints.
        const up=tailParentAxis([0,1,0],parent),lateral=tailParentAxis(side,parent),longitudinal=tailParentAxis(forward,parent);
        const counter=up.map((v,k)=>-v*flex.arch-lateral[k]*flex.side) as Vec3;
        // The lateral axis is the derivative of the forward bearing.
        // Move the chest INTO the turn and trail the pelvis behind it.
        const lead=landingTurn*Math.sin(Math.PI*contactTravel)*(1-catLaunchBlend((contactTravel-.76)/.22));
        // Preserve space between the paws in collection. When braking,
        // lower the chest over the supporting wrist as its mate swings.
        // Catch with the shoulders and compress the hips over the push.
        const brace = stopPads ? Math.max(0,(Math.max(stopPads[0][1],stopPads[1][1])-frameState.position[1])/scale-.10) : 0;
        // Catch the last high bound over the wrists. As the hind
        // paws fold underneath, absorb the excess rise at both ends.
        const exitLoad = !sprintStop && trailSprint && skid
          ? sprintPose * catLaunchBlend((skid.grip-.18)/.12) * (1-catLaunchBlend((Math.abs(bank)-.09)/.14)) : 0;
        const catchHeight = stopHold || exitLoad
          ? (transformManager.getWorldTransform(turningRig.legs[0].torso).translation[1]-frameState.position[1])/scale : 0;
        const absorb = stopHold * Math.max(0,catchHeight-.70) + .58 * exitLoad * Math.max(0,catchHeight-.68);
        // A replay reversing off the flag spends the end of the turn in
        // a walk cycle. Reach over the supporting wrist until the first
        // gallop takes over, without moving the planted pads or the root.
        const arcDrive = frameState.startArc && sprintDeparture && !request.reduceMotion
          ? runway * catLaunchBlend((frameState.elapsed-.23)/.17) *
            (1-catLaunchBlend((frameState.elapsed-.47)/.18)) : 0;
        const lengthen = .026 * sprintPose * gather*gather + .036*extended*(1-gather) + .055*brace+.72*absorb+.060*toeOff + .052*arcDrive;
        // Lift the shoulders as the loaded hind pair extends. Fade out
        // before the travelling gallop takes over or the route turns.
        const pushLift = trailSprint && onFloor && !sprintStop && !launching && !stopPads
          ? runway*(1-bendLoad)*catLaunchBlend((rawSpeed-priorSpeed)*scale/.22)
            *catLaunchBlend((sprintSpeed-.58)/.64)*(1-catLaunchBlend((sprintSpeed-1.6)/.7)) : 0;
        const catchLift = .101*pushLift - .104*arcDrive + (extended ? .045*extended*Math.cos(2*Math.PI*(stridePhase-.30)) : 0);
        const crouch = firstBound ? catLaunchBlend(frameState.elapsed/.19)*(1-catLaunchBlend((frameState.elapsed-.22)/.16)) : 0;
        const driveLift = (extended ? .049*extended*Math.cos(2*Math.PI*(stridePhase-.04)) : 0) - .095*crouch;
        // As the back shortens the shoulder pivot loses leverage.
        // Carry the hips and tail base out through that beat.
        // In a sustained slide the hips coast through the stride.
        // Following every gather at full strength snaps the back straight
        // and out again while the paws are still losing traction.
        const hipCarry = gather + .60*slidingLoad*(.55-gather);
        const hipShift=-.24*hipLag+.045*bankRoll-(.36+.14*catLaunchBlend((Math.abs(skidYaw)-.44)/.1))*skidYaw*hipCarry;
        // Keep the pelvis following the slide between hind contacts. Tying
        // this to the gather would straighten it in the middle of the skid.
        const hipYaw=flex.hipYaw-hipLag+.39*skidYaw;
        // The forelegs brace into the bend. As the hind paws lose grip,
        // let the pelvis level out so its pitch cannot twist the back.
        const hipRoll=flex.hipRoll*(1-.72*catLaunchBlend(Math.abs(skidYaw)/.12));
        // Load the hip as the outside paw starts slipping, unload it in
        // flight, then flex again as the next footfall catches the slide.
        const catchLoad = skid && cornering ? Math.min(.21,Math.abs(skidYaw)) *
          (.97 * catLaunchBlend((skid.grip-.015)/.135) * (1-catLaunchBlend((skid.grip-.17)/.14))
            + .86 * catLaunchBlend((skid.grip-.46)/.095) * (1-catLaunchBlend((skid.grip-.565)/.095))) : 0;
        const chestShift=stepTo ? .077*lead : dropTurn ? .045*lead : -(.09+.043*(cornering-unload))*bankRoll;
        for(const [joint,pitch,yaw,lift,roll,shiftSide] of [
          [turningRig.legs[0].torso,flex.chestPitch,flex.chestYaw,flex.chestLift+catchLift-.19*brace-.052*crouch,flex.chestRoll,chestShift],
          [turningRig.legs[2].torso,flex.hipPitch,hipYaw,flex.hipLift+driveLift-Math.max(.52*catchLoad,.20*splay)-.052*braceCut,hipRoll,hipShift],
        ] as const) {
          const local=transformManager.getTransform(joint),origin=local.translation;
          transformManager.setTransform(joint,local.translate(origin.map(v=>-v) as Vec3)
            .rotate(pitch,lateral).rotate(yaw,up).rotate(roll,longitudinal).translate(origin).translate(counter).translate(up.map(v=>v*(lift-absorb)) as Vec3)
            .translate(longitudinal.map(v=>v*(joint===turningRig.legs[0].torso?lengthen:-lengthen)) as Vec3)
            .translate(lateral.map(v=>v*(steppingTurn?flex.side*.6:shiftSide)) as Vec3));
        }
        // Follow the filtered chest and hip headings on top of the baked stride.
        // These branches deform the skin without rotating the leg IK targets.
        for (const segment of turningRig.curve) {
          const { joint, parent: anchor, weight, rear } = segment;
          const yaw = weight * (rear ? hipYaw : flex.chestYaw);
          const roll = weight * (rear ? hipRoll * .35 : flex.chestRoll * .7);
          if (Math.abs(yaw) + Math.abs(roll) < 1e-6) continue;
          const basis = transformManager.getWorldTransform(anchor).data;
          const local = transformManager.getTransform(joint), pivot = local.translation;
          transformManager.setTransform(joint, local.translate(pivot.map(v => -v) as Vec3)
            .rotate(yaw, tailParentAxis([0,1,0], basis))
            .rotate(roll, tailParentAxis(forward, basis)).translate(pivot));
        }
        if(tail) {
          const local=transformManager.getTransform(tail.joints[0]);
          transformManager.setTransform(tail.joints[0],local.translate(hipShift ?
            counter.map((v,k)=>v+lateral[k]*hipShift) as Vec3 : counter));
        }
        // Stabilize the gaze, then allow a small delayed response to the
        // chest. The neck still follows part of its translation.
        const neck=turningRig.neck,neckParent=transformManager.getWorldTransform(turningRig.legs[0].torso).data;
        const neckLocal=transformManager.getTransform(neck),neckOrigin=neckLocal.translation;
        const neckWorld=transformManager.getWorldTransform(neck).translation;
        const headStep=follow && frameState.gait==='walk' && !settling && hopPhase===undefined
          ? catWalkHead(gaitPhase,frameState.gaitSpeed) : undefined;
        const neckDelta=neckTarget.map((v,k)=>(v-neckWorld[k])*.85) as Vec3;
        if(headStep) neckDelta[1]+=headStep.lift*scale*followWeight;
        // Bring the gaze back up with the hips. Hand the last few
        // centimetres to the idle pose as it fades in.
        frameState.stopLift = sprintStop ? .052*(1-catLaunchBlend(finishLeft/.31))
          : settling && !request.reduceMotion && frameState.stopLift
            ? Math.min(frameState.stopLift, .052 * (1-frameState.blendApplied)) : 0;
        neckDelta[1] += (frameState.stopLift-.05*crouch) * scale;
        // Lead the first push with the head. Sustain the reach as the
        // hind legs extend, then hand it to the gallop over one stride.
        if (arcDrive || (launchTail && !request.reduceMotion && frameState.elapsed < .8)) {
          const drive = launchTail ? runway * catLaunchBlend(frameState.elapsed/.2) * (1-catLaunchBlend((frameState.elapsed-.44)/.36)) : 0;
          neckDelta[1] -= (.078*drive + .072*arcDrive) * scale;
          for (const k of [0,2]) neckDelta[k] += (.084*drive + .060*arcDrive) * scale * forward[k];
        }
        // Smooth the vertical handoff between the final bound, the
        // braking clip and idle without filtering horizontal tracking.
        const level = neckWorld[1] + neckDelta[1] - frameState.position[1];
        if ((sprintStop || frameState.stopLift) && frameState.gazeHeight !== undefined) {
          neckDelta[1] += (frameState.gazeHeight - level) * Math.exp(-deltaSeconds/.028);
        }
        frameState.gazeHeight = trailSprint || sprintStop || frameState.stopLift
          ? neckWorld[1] + neckDelta[1] - frameState.position[1] : undefined;
        // Reach down the course as the shoulders load. Keep the gaze
        // level and fade the reach with the last stride before braking.
        if (trailSprint && sprintPose) {
          const extension = (reach + .28*bendLoad) * (1-gather);
          neckDelta[1] -= (.057*sprintPose+.043*reach+.034*extension)*scale;
          for (const k of [0,2]) neckDelta[k] += (.046*sprintPose+.018*reach+.045*extension+.021*extended*(1-gather))*scale*forward[k];
        }
        if (cornering || foreLoad) {
          neckDelta[1] -= scale * (.035*bendLoad + .24*Math.abs(skidYaw) + .07*foreLoad);
          for (const k of [0,2]) neckDelta[k] += scale * ((.07*bendLoad+.065*foreLoad)*forward[k] + .68*cornering*chestShift*side[k]);
        }
        if(duck) {
          // Relax vertical gaze stabilization under the seat. The neck
          // reaches forwards as it folds, then rises before toe-off.
          const fold=catLaunchBlend((frameState.elapsed-.14)/.31)*catLaunchBlend((leftToPush-1.24)/1.52);
          neckDelta[1]-=.19*fold*scale;
          for(const k of [0,2])neckDelta[k]+=.061*fold*scale*forward[k];
        }
        // Let the neck carry the gaze around the corner ahead of the
        // planted shoulders, instead of swivelling just the skull.
        if(stepTo || dropLook)for(let k=0;k<3;k++)neckDelta[k]+=(.086*(stepTo ? jumpLook : dropLook)+.78*chestShift)*scale*side[k];
        const neckDistance=Math.hypot(...neckDelta);
        const neckCorrection=neckDistance>1e-9?tailParentAxis(neckDelta,neckParent).map(v=>v*neckDistance/scale) as Vec3:[0,0,0] as Vec3;
        transformManager.setTransform(neck,neckLocal.translate(neckOrigin.map(v=>-v) as Vec3)
          .rotate(-flex.chestRoll,tailParentAxis(forward,neckParent))
          .rotate(-flex.chestYaw,tailParentAxis([0,1,0],neckParent))
          .rotate(-flex.chestPitch,tailParentAxis(side,neckParent))
          .rotate(flex.headPitch + sprintNeck + (leap?.neck ?? 0),tailParentAxis(side,neckParent))
          .rotate(flex.headYaw-skidYaw-.21*cornering*bankRoll+(stepTo ? .52*jumpLook : dropLook),tailParentAxis([0,1,0],neckParent))
          .rotate(flex.headRoll,tailParentAxis(forward,neckParent)).translate(neckOrigin).translate(neckCorrection));
        if(headStep) {
          const skull=transformManager.getTransform(turningRig.head),pivot=skull.translation;
          transformManager.setTransform(turningRig.head,skull.translate(pivot.map(v=>-v) as Vec3)
            .rotate(headStep.pitch*followWeight,tailParentAxis(side,transformManager.getWorldTransform(neck).data)).translate(pivot));
        }
        for(let i=0;i<turningRig.legs.length;i++) {
          const leg=turningRig.legs[i],sole=feet[i],reach=sole.slice(12,15) as Vec3;
          // Keep the trailing pad loaded while the other hind gathers.
          // The gait clip can already have moved its contact by toe-off.
          const launchPad = firstBound && leg.rear && frameState.elapsed<.31;
          let plant: Vec3 | undefined;
          if (launchPad) {
            const start=frameState.routePath[0], t=frameState.elapsed;
            const step=i===3 ? catLaunchBlend((t-.15)/.15) : 0;
            const release=i===3 ? catLaunchBlend((t-.235)/.075) : catLaunchBlend((t-.275)/.035);
            const width=(i===3 ? .215 : -.215)*scale, ground=frameState.position[1]+.10*scale;
            if (i===2) plant=[0,ground,0];
            for (const k of [0,2]) {
              const support=start[k]+(.39*step*step-.43)*scale*forward[k]+width*side[k];
              if (plant) plant[k]=support;
              reach[k]=support+(reach[k]-support)*release;
            }
            reach[1]=ground+(reach[1]-ground)*catLaunchBlend((t-(i===2 ? .275 : .147))/.09);
          }
          // Accelerating out of the walk, gather the trailing hind
          // under the projected pelvis for a paired push. Keep the
          // original clip as the phase reference during gait changes.
          if (leg.rear && trailSprint && onFloor && !stopPads && !launching && !frameState.preparation) {
            const from=frameState.gaitContacts[i];
            if (from && !frameState.driveStep && sprintSpeed>.38 && sprintSpeed<.63 && rawSpeed>priorSpeed && runway && Math.abs(bank)<.08) {
              const behind=(frameState.position[0]-from[0])*forward[0]+(frameState.position[2]-from[2])*forward[2];
              if (behind>.46*scale && behind<.66*scale) {
                const advance=behind-.23*scale+.14*openSpeed;
                // Use the original floor contact even when a long frame
                // has already blended part of the paw back to the clip.
                if (plant) plant[1]=from[1];
                frameState.driveStep={paw:i, from:plant ?? from, to:[from[0]+advance*forward[0],from[1],from[2]+advance*forward[2]],
                  time:plant ? frameState.elapsed-.285-deltaSeconds : 0, loaded:!!plant};
              }
            }
            const drive=frameState.driveStep;
            if (drive?.paw===i) {
              drive.time+=deltaSeconds;
              drive.reference=[...reach];
              // Spread the fast middle of the loaded recovery over the
              // whole swing. The timing correction vanishes at both ends.
              const stepTime=drive.loaded ? drive.time*1.35 : drive.time;
              const ramp=drive.loaded && stepTime>0 && stepTime<.14 ? .005*Math.sin(Math.PI*stepTime/.07) : 0;
              const target=catGaitSwing(drive.from,drive.to,stepTime+ramp,scale);
              const fade=catLaunchBlend((drive.time-(drive.loaded ? .195 : .235))/.085);
              for (let k=0;k<3;k++) reach[k]+=(target[k]-reach[k])*(1-fade);
              if (fade===1) frameState.driveStep=undefined;
            }
          }
          // A loaded hind can still float a few millimetres after the
          // torso banks. Use its ground anchor for the final hip solve.
          const planted = leg.rear && floorSprint && cornering && frameState.gaitContacts[i];
          if (planted && i === (bank < 0 ? 3 : 2)) {
            for (let k=0;k<3;k++) reach[k]=planted[k];
          }
          // Keep the hocks low as the leading wrist catches the skid.
          // Preserve toe clearance and free the legs for the next bound.
          if (leg.rear && floorSprint && cornering && skid && !board && !planted) {
            const low=catLaunchBlend((Math.abs(skidYaw)-.09)/.09)*Math.max(.7*cut,1-catLaunchBlend((skid.grip-.32)/.19));
            const ground=frameState.position[1]+.10*scale;
            // The outside hind sweeps wide after toe-off, then flicks
            // back under the hip. Leave every planted target untouched.
            if (splay && i === (skidYaw < 0 ? 3 : 2)) {
              const step = ((gaitPhase-CAT_GAITS.run.offsets[i])%1+1)%1;
              const free = catLaunchBlend((reach[1]-ground)/(.065*scale));
              const sweep = splay*free*scale*catLaunchBlend(Math.sin(Math.PI*step)/.64);
              for (const k of [0,2]) reach[k] -= sweep*(.32*Math.sign(skidYaw)*side[k]
                + .22*Math.sin(4*Math.PI*step)*forward[k]);
            }
            reach[1]-=.80*low*Math.max(0,reach[1]-ground-.016*scale);
          }
          // Share the remaining fore-aft clearance during collection.
          // An airborne paw takes the full correction if its partner
          // bears weight. Never move a contact to clear another paw.
          if ((collecting || stopPads) && !frameState.gaitContacts[i]) {
            const wrist=feet[i%2], hind=feet[2+i%2];
            const dx=wrist[12]-hind[12], dz=wrist[14]-hind[14];
            const along=dx*forward[0]+dz*forward[2];
            const gap=(.38-.063*entering*passWidth)*scale - along;
            if (gap>0) {
              const lateral=Math.hypot(dx*side[0]+dz*side[2], wrist[13]-hind[13])/scale;
              const lift=(reach[1]-frameState.position[1])/scale-.10;
              const otherLift=((leg.rear ? wrist : hind)[13]-frameState.position[1])/scale-.10;
              // Finish the sideways pass while the braking paw is
              // still clear of the floor. Lower it onto a fixed mark.
              const free=catLaunchBlend(stopPads ? (lift-.019)/.032 : lift/.054);
              const split=(stopPads ? 1 : collecting)*free/(1+catLaunchBlend(otherLift/.054))*(1-catLaunchBlend((lateral-.25)/.078));
              for (const k of [0,2]) reach[k]+=(leg.rear ? -1 : 1)*gap*split*forward[k];
            }
          }
          // Keep the outside hind skimming the floor after the spine
          // and pelvis corrections. Its next real contact still owns
          // the dust, and the opposite hind completes its full cycle.
          if (tracing && !planted && i === (skidYaw < 0 ? 3 : 2)) {
            reach[1] = Math.min(reach[1],frameState.position[1]+.13*scale);
            // Keep the recovering hock near the scuff. The planted
            // pad and its kick still use their actual contact points.
            if (skidMark) {
              const dx = reach[0]-skidMark[0], dz = reach[2]-skidMark[2];
              const span = Math.hypot(dx,dz);
              if (span > .14*scale) {
                reach[0] = skidMark[0] + dx*.14*scale/span;
                reach[2] = skidMark[2] + dz*.14*scale/span;
              }
              // Peel off the planted pad before chasing the moving scuff.
              // At high refresh rates the first recovery sample is still
              // at floor height and can be half a leg behind the mark.
              const last = previousGaitPads?.[i];
              if (last) {
                const x = reach[0]-last[0], z = reach[2]-last[2];
                const distance = Math.hypot(x,z);
                const stride = 18*scale*deltaSeconds;
                if (distance > stride) {
                  reach[0] = last[0]+x*stride/distance;
                  reach[2] = last[2]+z*stride/distance;
                  reach[1] = frameState.position[1]+.13*scale;
                }
              }
            }
          }
          // Let the toes trail the hock after push-off. Fade the pitch
          // with both clearance and extension so the paw lands level.
          if (leg.rear && collecting && !frameState.gaitContacts[i]) {
            const behind=((frameState.position[0]-reach[0])*forward[0]+(frameState.position[2]-reach[2])*forward[2])/scale;
            const pitch=.59*collecting*catLaunchBlend((behind-.46)/.56)
              *catLaunchBlend(((reach[1]-frameState.position[1])/scale-.12)/.16);
            if (pitch>0) {
              const c=Math.cos(pitch), s=Math.sin(pitch);
              for (const column of [0,4]) {
                const along=sole[column]*forward[0]+sole[column+2]*forward[2], up=sole[column+1];
                const change=along*(c-1)+up*s;
                sole[column]+=change*forward[0];
                sole[column+1]=up*c-along*s;
                sole[column+2]+=change*forward[2];
              }
            }
          }
          if (leg.rear && floorSprint && cornering && apartmentOffset && journey?.apartment) {
            const safe = wallSafePaw(reach,frameState.position,apartmentOffset,.33*scale);
            reach[0]=safe[0];
            reach[2]=safe[2];
          }
          if(!leg.rear) {
            const parent=transformManager.getWorldTransform(leg.torso).data;
            const glide = leg.blade ?? leg.upper;
            const stretch = extended ? .04*extended*Math.cos(2*Math.PI*(stridePhase-(i === 0 ? .12 : .045))) : 0;
            const slide=flex.scapula*(i===0?1:-1)+stretch;
            transformManager.setTransform(glide,transformManager.getTransform(glide)
              .translate(tailParentAxis(forward,parent).map(v=>v*slide) as Vec3));
          }
          let pushSize: number | undefined;
          if (pushRoot) {
            const liftOff = leg.rear ? CAT_JUMP_TAKEOFF : CAT_JUMP_FORE_LIFT;
            const foot = frameState.pushFeet[i];
            // A free hind paw finishes its swing under the hip before it
            // takes weight. An airborne forepaw can go straight into lift.
            const swinging = routeHop && foot[1] > .108;
            const releaseStart = routeHop && !leg.rear ? liftOff+.015 : liftOff;
            // A wrist can still be in the air as the tabletop stride
            // hands off to the jump. Ease out of its last visible pose
            // through forepaw lift instead of snapping to the new clip.
            const weight = swinging && !leg.rear
              ? boardLaunch ? 1-catLaunchBlend(phase/.10) : 0
              : 1-catLaunchBlend((phase-releaseStart)/.18);
            const axes = frameState.pushSoles[i];
            const yaw = frameState.pushHeading-frameState.heading;
            const target = axes ? yawPawVector(foot,yaw) : foot;
            if (swinging && leg.rear) {
              target[2] += (-.43-target[2])*catLaunchBlend(phase/.12);
              target[1] += (.10-target[1])*catLaunchBlend((phase-.07)/.09);
            }
            const planted = worldPawPoint(pushRoot, target);
            const soleWeight = swinging ? 1-catLaunchBlend(phase/.12) : weight;
            if (axes) {
              const size = Math.hypot(sole[0],sole[1],sole[2]);
              pushSize = size+(Math.hypot(axes[0],axes[1],axes[2])*scale-size)*soleWeight;
            }
            if (axes) for (const column of [0,4]) {
              const start = column === 0 ? 0 : 3;
              const axis = worldPawVector(pushRoot,yawPawVector([axes[start],axes[start+1],axes[start+2]],yaw));
              for (let k=0;k<3;k++) sole[column+k]+=(axis[k]-sole[column+k])*soleWeight;
            }
            // Let the toes rise before releasing the horizontal constraint.
            const height = reach[1];
            for (let k=0;k<3;k++) reach[k] += (planted[k]-reach[k])*weight;
            if (routeHop && !leg.rear && (swinging || phase > liftOff))
              reach[1] = Math.max(swinging ? reach[1] : height,frameState.position[1]+(swinging ? .11 : .10)*scale);
          }
          if(sprintCrawl && !lastStance) {
            const extra=catRunningCrawlOffset(travelPhase,frameState.distance/scale,i)*scale;
            reach[0]+=forward[0]*extra;
            reach[2]+=forward[2]*extra;
          }
          if(lastStance && gatheringFeet && (leg.rear || leftToPush<=finalStep ||
             Math.abs(gatheringFeet[i][2]-lastStance[i][2])>.25)) {
            // Recover the trailing hind first. Leave the opposite hind
            // planted until the first has reached its takeoff stance.
            const first=lastStance[2][2]<lastStance[3][2] ? 2 : 3;
            const bracing=!leg.rear && leftToPush>finalStep;
            const start=leg.rear || bracing ? lastStance[i] : gatheringFeet[i];
            const wrist=start[1]>.108 ? 0 : i+2===first ? .48 : .12;
            const t=leg.rear ? gatheringSwing(i===first ? (hindStep-leftToPush)/.445 : (.60-leftToPush)/.335)
              : bracing ? gatheringSwing((hindStep-leftToPush)/.42)
              : catLaunchBlend(1-leftToPush/(finalStep*(1-wrist)));
            const base=yawPawVector(start,frameState.heading);
            const brace=bracing ? yawPawVector(gatheringFeet[i],frameState.heading) : undefined;
            for(let k=0;k<3;k++) {
              const anchor=expressionFrom[k]+base[k]*scale;
              const target=leg.rear ? expressionFrom[k]+(k===1 ? .10 : side[k]*start[0]-.43*forward[k])*scale
                : brace ? expressionFrom[k]+brace[k]*scale : reach[k];
              reach[k]=anchor+(target-anchor)*t;
            }
            const lift=leg.rear ? .10 : bracing ? Math.min(.10,.12*Math.abs(gatheringFeet[i][2]-start[2])) : .035;
            reach[1]+=scale*lift*4*t*(1-t);
          }
          if(firstPads && !lastStance) {
            // Hind leads fore. Keep the opposite pair at their standing
            // anchors until their own swing clears the floor.
            const start=frameState.routeLegs[0].path[0], left=i===0 || i===2;
            const stride=travelPhase;
            const t=catLaunchBlend((frameState.elapsed-(leg.rear ? 0 : .047))/(sprintCrawl ? .076 : .054));
            const pad=firstPads[i], rest=leg.rear ? -.43 : .40;
            // The opposite hind lands half a stride after the first.
            const step=left ? catLaunchBlend((t-.01)/.98) : leg.rear ? gatheringSwing((stride-(sprintCrawl ? .215 : .175))/.27) : 0;
            const to=left ? pad[2] : firstPads[2][2]+.5*(sprintCrawl ? 1.2 : clipStride);
            const along=rest+(to-rest)*step;
            const lift=left ? (leg.rear ? .058 : .078)*4*t*(1-t) : 0;
            const release=left || leg.rear ? catLaunchBlend((stride-.35)/.09) : catLaunchBlend((stride-(sprintCrawl ? .28 : .30))/.13);
            if(!left) {
              const swing=catLaunchBlend((stride-(leg.rear ? .15 : .30))/.14);
              reach[1]=Math.max(reach[1],start[1]+scale*(.10+.035*4*swing*(1-swing)));
            }
            for(let k=0;k<3;k++) {
              const target=start[k]+scale*(k===1 ? .10+lift : side[k]*pad[0]+forward[k]*along);
              if(k===1 && !left)continue;
              reach[k]=target+(reach[k]-target)*release;
            }
          }
          if(crawlExit) {
            reach[1]=Math.max(reach[1],frameState.position[1]+.10*scale);
            // Fold the hock before solving the knee. Holding the toe
            // alone lets the low crawl hock dip through the floor.
            if(lastStance && leg.rear) {
              const flexion=catLaunchBlend((.83-leftToPush)/.19)*catLaunchBlend((leftToPush-.36)/.15);
              const hock=transformManager.getTransform(leg.distal),pivot=hock.translation;
              const axis=tailParentAxis(side,transformManager.getWorldTransform(leg.lower).data);
              transformManager.setTransform(leg.distal,hock.translate(pivot.map(v=>-v) as Vec3)
                .rotate(.48*flexion,axis).translate(pivot));
            }
          }
          if (leap) catJumpPaw(reach, i, leapPhase!, leap, frameState.position, frameState.heading, scale,highTransfer,flightGather);
          // The leading hind paw follows through in the air. On a
          // shallow turn both hind paws and the inside wrist can land
          // in their final stance, sharing the load during impact.
          // On a narrow board there is no forward step before the
          // drop. Angle the catching wrists into the turn in flight
          // and keep both loaded until the rear pair starts to settle.
          const shallow=stepTo && Math.abs(landingTurn)<.85;
          // On the bookcase both hinds can reach the push stance in
          // the air. Leave them braced through the two wrist swings.
          const earlyPad=(stepTo || dropTurn) && (leg.rear ? shallow || bookcaseTurn || i===(landingTurn>0 ? 2 : 3)
            : shallow && i===(landingTurn>0 ? 1 : 0));
          const settle=leg.rear ? CAT_JUMP_HIND_TOUCHDOWN : CAT_JUMP_TOUCHDOWN;
          // On a square corner, angle both wrists toward the exit
          // before impact, then finish the turn on the board.
          const inside=i===(landingTurn>0 ? 1 : 0);
          // Catch closer with the inside wrist on the bookcase so its
          // dewclaw clears the top as the elbow folds under load.
          const reachTurn=shallow ? .58 : bookcaseTurn ? (inside ? .48 : .64) : inside ? .45 : .54;
          const wrist=(stepTo || dropTurn) && !leg.rear && !earlyPad ? reachTurn : 0;
          const address=earlyPad ? 1 : wrist;
          if(address && !landingRoot && hopPhase!==undefined && expressionTo) {
            const t=address*catLaunchBlend((hopPhase-(settle-.17))/.17);
            const offset=yawPawVector(reach.map((v,k)=>v-frameState.position[k]) as Vec3,t*landingTurn);
            for(let k=0;k<3;k++)reach[k]=frameState.position[k]+offset[k]+(stepTo ? t*(stepTo[k]-expressionTo[k]) : 0);
            for(const column of [0,4]) {
              const axis=yawPawVector([sole[column],sole[column+1],sole[column+2]],t*landingTurn);
              for(let k=0;k<3;k++)sole[column+k]=axis[k];
            }
          }
          if (landingRoot) {
            // A blended hind paw can dip under the seat just before its
            // contact key. Respect the surface without pinning it early.
            const loaded = !leg.rear || hopPhase! >= CAT_JUMP_HIND_TOUCHDOWN;
            const height = localPawPoint(landingRoot, reach)[1];
            if(loaded || height<.10)for (let k=0;k<3;k++) reach[k] += landingRoot[4+k]*(.10-height);
            if (landingTurn && cushionLanding) {
              // Replant the diagonals as the body turns over this support.
              // Save local pad offsets only at impact. Retarget the trailing
              // legs while still in the air so they don't snap on contact.
              const local=localPawPoint(landingRoot,reach);
              // Stagger the outer hind behind its partner as the hocks
              // descend. Save that same stance for the departing push.
              if(bookcaseTurn && i===(landingTurn>0 ? 2 : 3))
                local[2]-=.24*catLaunchBlend((hopPhase!-CAT_JUMP_TOUCHDOWN)/(settle-CAT_JUMP_TOUCHDOWN));
              if(loaded && !frameState.landingFeet[i])frameState.landingFeet[i]=local;
              const foot=frameState.landingFeet[i]??local;
              const yaw=landingTurn*contactTravel;
              const swing=earlyPad ? catLaunchBlend((hopPhase!-(settle-.17))/.17) : undefined;
              // Transfer weight to the hind pair before releasing the
              // last wrist. Its shorter swing fits after peak impact.
              // During a wide step the hind pair is still in flight at
              // first contact. Catch with both wrists, then exchange them
              // over the last half of the supported turn.
              const travel=shallow && !earlyPad ? Math.max(0,1-(1-contactTravel)/.72) : contactTravel;
              // Keep both wrists down until the hinds take the load.
              // Allow the longer inside step more of the exchange on
              // the bookcase and use more of each swing for travel.
              const swap=bookcaseTurn ? .73 : .71;
              const exchange=wrist && !shallow ? (inside ? (contactPhase-.42)/(swap-.42)
                : (contactPhase-swap)/(1-swap)) : undefined;
              const margin=bookcaseTurn ? .025 : .06;
              const advance=exchange===undefined ? swing : gatheringSwing((exchange-margin)/(1-2*margin));
              const step=advance!==undefined ? yawPawVector(foot,landingTurn*advance)
                : catTurnPaw(foot,foot,landingTurn,0,i,true,travel);
              if(exchange!==undefined && exchange>0 && exchange<1)
                step[1]+=(dropTurn ? .11 : .082)*Math.sin(Math.PI*exchange)**2;
              const placement=advance!==undefined ? {heading:landingTurn*advance,settled:advance}
                : catTurnPawOrientation(landingTurn,0,i,true,travel);
              const lead=wrist*(1-placement.settled);
              const swivel=placement.heading+lead*landingTurn-yaw;
              const planted=worldPawPoint(landingRoot,yawPawVector(step,lead*landingTurn-yaw));
              for(let k=0;k<3;k++)reach[k]=planted[k];
              // The body advances continuously. Each pad advances only
              // during its own swing and stays fixed between contacts.
              if(stepTo && expressionTo)for(let k=0;k<3;k++)
                reach[k]+=(stepTo[k]-expressionTo[k])*(placement.settled+lead-stepTravel);
              for(const column of [0,4]) {
                const axis=yawPawVector([sole[column],sole[column+1],sole[column+2]],swivel);
                for(let k=0;k<3;k++)sole[column+k]=axis[k];
              }
            } else if (floorStride && expressionTo && floorLanding) {
              // Save the pad in the catch frame, independent of how far
              // the root travelled on the first frame after impact.
              const contact=frameState.landingFeet[i];
              if(contact)for(let k=0;k<3;k++)reach[k]=contact[k];
              else {
                for(let k=0;k<3;k++)reach[k]-=(floorStride[k]-expressionTo[k])*stepTravel;
                if(loaded)frameState.landingFeet[i]=[...reach];
              }
              catFloorStridePaw(reach,i,contactPhase,stepTravel,expressionTo,floorStride,scale);
            } else if (loaded && (floorLanding || cushionLanding)) {
              frameState.landingFeet ??= [];
              const contact = frameState.landingFeet[i];
              if (contact) {
                const planted = cushionLanding ? worldPawPoint(landingRoot, contact) : contact;
                for (let k=0;k<3;k++) reach[k] = planted[k];
              } else frameState.landingFeet[i] = cushionLanding ? localPawPoint(landingRoot, reach) : [...reach];
            }
          }
          // On a deep descent to open floor the second elbow stays
          // flexed until the first paw has begun carrying the chest.
          // Retain its final horizontal contact throughout the catch.
          if(i===1 && enabled && staggeredCatch && launch) {
            const impact=sinceTakeoff-launch.flightSeconds;
            const flex=catLaunchBlend((impact+.18)/.12)*(1-catLaunchBlend((impact+.012)/.05));
            reach[1]+=.145*scale*flex;
          }
          // The first gallop replaces the pivot stance while the rear
          // feet are leaving the ground. Limit the transfer by elapsed
          // time so a single high-refresh frame cannot take the whole step.
          const priorPad = frameState.startArc && leg.rear && previousGaitPads?.[i];
          if (priorPad && frameState.turnElapsed > .45*frameState.turnDuration) {
            // The trailing foot changes support during the handoff to
            // gallop. Keep the swing above the floor across both clips.
            const trailing = i === (frameState.turnAngle < 0 ? 2 : 3);
            const phase = frameState.turnElapsed/frameState.turnDuration;
            if (trailing) {
              const step = catLaunchBlend((phase-.60)/.28);
              reach[1] = Math.max(reach[1],frameState.position[1]+scale*(.10+.42*step*(1-step)));
            }
            const distance = Math.hypot(reach[0]-priorPad[0],reach[1]-priorPad[1],reach[2]-priorPad[2]);
            // The crossing foot still carries weight midway through the
            // turn. Let it accelerate only as the running clip takes over.
            const swing = trailing ? catLaunchBlend((phase-.58)/.13) : 1;
            const stride = scale*deltaSeconds*(7.5+5.5*swing);
            if (distance > stride) {
              for (let k=0;k<3;k++) reach[k]=priorPad[k]+(reach[k]-priorPad[k])*stride/distance;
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
        // Retain the animated carpal fold and the orientation of the pad.
        placeCatPaw(transformManager,leg,reach,sole,frameState.heading,scale,false);
        // The target may lift a paw that supported the baked pose. Close the
        // fingers only for the additional lift, leaving planted toes level.
        const lift = transformManager.getWorldTransform(leg.paw).translation[1] - paw[1];
        const grip = pawGripWeight(phase, i, lift / scale);
        if (grip > 0) {
          const lateral: Vec3 = [Math.cos(frameState.heading),0,-Math.sin(frameState.heading)];
          for (const {base,hinge} of leg.fingers) {
            const axis = tailParentAxis(lateral,transformManager.getWorldTransform(base).data);
            const joint = transformManager.getTransform(hinge), origin = joint.translation;
            transformManager.setTransform(hinge,joint.translate(origin.map(v=>-v) as Vec3)
              .rotate(.31*grip,axis).translate(origin));
          }
        }
      }
    }
    if(request.reduceMotion){frameState.restExpressionWeight=0;frameState.attentionYaw=0;frameState.attentionPitch=0;frameState.earYaw=0;frameState.earPitch=[0,0];frameState.travelHead=0;frameState.tailTurnRate=0;frameState.tailYaw=[0,0,0,0];frameState.tailPitch=[0,0,0,0];}
    if(!request.reduceMotion && turningRig) {
      const travelBlend=1-Math.exp(-deltaSeconds*10);
      const travelGaze=walking&&!steppingTurn&&!crawling&&gazeAhead
        ? catTravelGaze(frameState.position,frameState.heading,gazeAhead,scale) : landingLook;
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
      const following=!!request.commandAttention?.fallenProp;
      const noticeTarget=request.commandAttention && catAttentionTarget(request.commandAttention,frameState.noticeTime);
      const noticeAngle=noticeTarget?Math.atan2(noticeTarget[0]-head.translation[0],noticeTarget[2]-head.translation[2])-frameState.heading:0;
      const noticePitch=noticeTarget?-Math.atan2(noticeTarget[1]-head.translation[1],Math.max(.1*scale,Math.hypot(noticeTarget[0]-head.translation[0],noticeTarget[2]-head.translation[2]))):0;
      const notice=catCommandResponse(frameState.noticeTime,Math.atan2(Math.sin(noticeAngle),Math.cos(noticeAngle)),noticePitch,following);
      // Airborne balance, contact performances and supported turns own the
      // head. Ears can acknowledge a queued tap without disturbing those poses.
      const noticeHead=!posingFeet && !crawling && !(following && linkedLanding) && (resting || following && settling || walking || hopPhase!==undefined && hopPhase>=CAT_LANDING_WALK_PHASE);
      const yawLimit = guided ? .67 : watchedLeaf || watchingToy || food ? .38 : .16;
      const pitchLimit = guided ? .44 : watchedLeaf || watchingToy || food || perchWeight ? .24 : .07;
      const gazeYaw = Math.atan2(Math.sin(angle), Math.cos(angle));
      const gazePitch = target ? -Math.atan2(target[1] - (perchWeight ? frameState.position[1] : head.translation[1]),
        Math.hypot(target[0] - head.translation[0], target[2] - head.translation[2])) : 0;
      const finish=resting ? catTrailFinish(frameState.noticeTime,request.commandAttention?.trailFinish) : undefined;
      const acknowledge = noticeHead && notice.look > 0;
      const inviting = petClip && !stroke?.zone;
      const yaw = inviting ? .56 : acknowledge ? notice.yaw : Math.max(-yawLimit, Math.min(yawLimit, gazeYaw)) * gazeWeight;
      // A brief downward glance can acknowledge a brush without
      // steering the head away from the upcoming takeoff.
      const brush=following && linkedLanding && !landingTurn && hopPhase!==undefined
        ? catLaunchBlend((hopPhase-.68)/.075)*(1-catLaunchBlend((hopPhase-.79)/.16)) : 0;
      const pitch = inviting ? -.14 : acknowledge ? notice.pitch : Math.max(-pitchLimit, Math.min(pitchLimit, gazePitch)) * gazeWeight
        +brush*Math.min(.24,Math.max(0,noticePitch));
      const blend=1-Math.exp(-deltaSeconds*(stroke ? 9 : journey?.watchToy ? 7 : watchedLeaf ? 3.5 : noticeHead&&frameState.noticeTime<1.6?8:resting?7:35));
      frameState.attentionYaw+=(yaw-frameState.attentionYaw)*blend;
      frameState.attentionPitch+=(pitch-frameState.attentionPitch)*blend;
      const jump=jumpPose!==undefined&&expressionTo?catJumpExpression(jumpPose,expressionFrom,expressionTo,scale):undefined;
      const side:Vec3=[Math.cos(frameState.heading),0,-Math.sin(frameState.heading)];
      // Supported turns already capture the rendered head's initial yaw.
      // Applying the attention yaw again would double that first pose.
      for(const [angle,axis]of [[steppingTurn ? 0 : frameState.travelHead + (posingFeet ? 0 : frameState.attentionYaw),[0,1,0]],
        [frameState.attentionPitch+(jump?.headPitch??0)+(finish?.nod??0)-.16*shelfLoad+1.35*pushCompression+.18*duck-.7*sprintNeck,side],
        [rest.tilt*idleExpressionWeight+(finish?.tilt??0),[Math.sin(frameState.heading),0,Math.cos(frameState.heading)]]] as [number,Vec3][]) {
        if(Math.abs(angle)<1e-5)continue;
        const local=transformManager.getTransform(turningRig.head),origin=local.translation;
        transformManager.setTransform(turningRig.head,local.translate(origin.map(v=>-v) as Vec3)
          .rotate(angle,tailParentAxis(axis,transformManager.getWorldTransform(turningRig.neck).data)).translate(origin));
      }
      if(cornering) {
        // Pitching a skull that already looks into the bend also tips it.
        // Level the eyes about the line of sight, which stays unchanged.
        const skull=transformManager.getWorldTransform(turningRig.head).data;
        const tilt=Math.asin(Math.max(-1,Math.min(1,skull[1]/Math.hypot(skull[0],skull[1],skull[2]))));
        const local=transformManager.getTransform(turningRig.head),origin=local.translation;
        const sight=Math.hypot(skull[8],skull[9],skull[10]);
        transformManager.setTransform(turningRig.head,local.translate(origin.map(v=>-v) as Vec3)
          .rotate(-.9*cornering*tilt,tailParentAxis([skull[8]/sight,skull[9]/sight,skull[10]/sight],
            transformManager.getWorldTransform(turningRig.neck).data)).translate(origin));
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
      // Uncurl the tip before aiming the full chain behind the hips.
      tailMotion.pitch[3] -= (1.09 + .06*Math.min(1,frameState.tailBrace?.value ?? 0)) * sprintTail * (1-catLaunchBlend(tailRise));
      if(duck)tailMotion.pitch[1]-=.22*duck;
      if((walking || steppingTurn || settling || hopPhase!==undefined || segment.name==='idle') && frameState.body)
        tailMotion.yaw[0]+=frameState.body.tail;
      // Counter the supported turn. The tail tip keeps following as
      // the hips straighten into the next launch.
      if(landingTurn && contactTravel>0) {
        const counter=-.036*frameState.tailTurnRate;
        for(let i=0;i<4;i++)tailMotion.yaw[i]+=counter*(1-.14*i);
      }
      const fallingProp=request.commandAttention?.fallenProp;
      if (finish) {
        tailMotion.pitch[1]-=finish.lift;
        tailMotion.yaw[2]+=finish.tip;
        tailMotion.yaw[3]+=finish.tip*.75;
      }
      if (fallingProp && settling) {
        const {tip,lean}=catPropReaction(frameState.noticeTime,fallingProp.slide,fallingProp.flight);
        tailMotion.pitch[1]-=.18*lean;
        tailMotion.yaw[2]+=tip;
        tailMotion.yaw[3]+=tip*.65;
      }
      for(let i=0;i<4;i++) {
        const tailBlend=1-Math.exp(-deltaSeconds*(settling?6-i:10));
        frameState.tailYaw[i]+=(tailMotion.yaw[i]-frameState.tailYaw[i])*tailBlend;
        frameState.tailPitch[i]+=(tailMotion.pitch[i]-frameState.tailPitch[i])*tailBlend;
      }
      // Balance a steep descent around the forward axis, with the
      // tip following the base and settling before forefoot contact.
      const sweep: [number,number,Vec3][]=[];
      if(dropBalance && hopPhase!==undefined) {
        const forward:Vec3=[Math.sin(frameState.heading),0,Math.cos(frameState.heading)];
        for(let i=0;i<3;i++) {
          const phase=(hopPhase-CAT_JUMP_TAKEOFF-.035*i)/.43;
          if(phase>0 && phase<1)sweep.push([i,dropBalance*(.26-.046*i)*Math.sin(Math.PI*phase)**2,forward]);
        }
      }
      // The base leads the tip as the back gathers under a sprinting cat.
      const trail = extended * (1-bendLoad) * (1-(frameState.tailHold ?? 0));
      // Uncurl the tip during the first push, then hand it to the full
      // gallop as the tail falls into line with the spine.
      const uncurl = launchTail && frameState.elapsed<.8 ? runway*catLaunchBlend((frameState.elapsed-.14)/.34)
        * (1-catLaunchBlend((frameState.elapsed-.56)/.24)) : 0;
      const arch = trail * (.30-.16*Math.cos(2*Math.PI*stridePhase));
      if(tail)for(const [index,angle,axis]of [
        ...sweep,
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
        [0,.68*tailClearance+1.16*tailTuck,side],[1,.40*tailClearance-.32*tailTuck,side],
        [2,-.48*tailTuck,side],
        [0,arch,side],[1,-.60*arch,side],[2,-1.08*arch,side],[3,-.25*arch-.56*uncurl,side],
      ] as [number,number,Vec3][]) {
        if(Math.abs(angle)<1e-5)continue;
        const joint=tail.joints[index],parent=index?tail.joints[index-1]:tail.parent;
        const local=transformManager.getTransform(joint),origin=local.translation;
        transformManager.setTransform(joint,local.translate(origin.map(v=>-v) as Vec3)
          .rotate(angle,tailParentAxis(axis,transformManager.getWorldTransform(parent).data)).translate(origin));
      }
      // The hips turn first. The tail sweeps low across the old heading
      // and finishes outside the next stride before the push.
      // The baked gallop pumps the raised tail with the pelvis. On a
      // floor sprint trail it behind the hips and outside the bank. It
      // answers the lean and a sliding pelvis late, then swings past.
      // The bank already swings the tail. Adding the entire hip rotation
      // again on a hard cut folds the tip back across the sliding paws.
      const tailSwing = frameState.tailSwing = sprintTail>0 ? springTo(frameState.tailSwing ?? { value: 0, rate: 0 },
        -1.34*frameState.spinePose.chestRoll+.30*skidYaw, deltaSeconds, 110, 11) : undefined;
      // Raise it as a counterweight for as long as the lean lasts. With the
      // stop close ahead, carry it on up instead of lifting it twice.
      frameState.tailHold = Math.max(catLaunchBlend((bendLoad-.18)/.65), finishLeft < 2.2 && sprintTail>0 ? frameState.tailHold ?? 0 : 0);
      const tailBrace = frameState.tailBrace = sprintTail>0 ? springTo(frameState.tailBrace ?? { value: 0, rate: 0 },
        frameState.tailHold, deltaSeconds, 220, 27) : undefined;
      if(tail && (tailSweep>0 || sprintTail>0) && !request.reduceMotion) {
        const bearing=tailSweep ? tailBearing : frameState.heading+(tailSwing?.value ?? 0);
        // Ease out of the upright trot before its next bounce can lift
        // the tip back up over the accelerating pelvis.
        const lift = catLaunchBlend(tailRise) * (1 - .38*catLaunchBlend((sprintSpeed-1.26)/1.15));
        const brace = (tailBrace?.value ?? 0) * (1-lift);
        const counterbalance = .29 * brace + .22 * Math.abs(skidYaw) - .20*braceCut;
        // The tip follows the hips a little late. In the turn the paws
        // use the baked stride, so follow that clock through the bank.
        const bite = catLaunchBlend(((skid?.grip ?? 0)-.58)/.24);
        const flick = (1-lift) * (
          .09 * brace * (1-catLaunchBlend((finishLeft-.82)/.86)) +
          trail * (.065+.045*Math.cos(2*Math.PI*(stridePhase-.075))) +
          bendLoad * runway * (.048-.042*bite) * Math.cos(2*Math.PI*(travelPhase-.075))
        );
        const goal: Vec3 = [-Math.sin(bearing),tailSweep ? -.44 : Math.tan(-.09+1.17*lift+counterbalance+flick),-Math.cos(bearing)];
        if (floorSprint && journey?.apartment) {
          steerTailAtWall(goal,transformManager.getWorldTransform(tail.joints[0]).translation,apartmentOffset ?? [0,0,0],scale);
        }
        // The second pass steadies a raised tail against the pumping hips.
        for (const weight of [tailSweep ? 1 : sprintTail, tailSweep ? 0 : .8*sprintTail*Math.min(1,tailBrace?.value ?? 0)]) {
          if (weight < 1e-3) continue;
          const base=transformManager.getWorldTransform(tail.joints[0]).translation;
          const tip=transformManager.getWorldTransform(tail.joints[4]).translation;
          const aim=limbAim(tip.map((v,k)=>v-base[k]) as Vec3, goal);
          for(const [index,part] of [[0,.5],[1,.42],[2,.30]]) {
            const joint=tail.joints[index],parent=index?tail.joints[index-1]:tail.parent;
            const local=transformManager.getTransform(joint),origin=local.translation;
            const axis=tailParentAxis(aim.axis,transformManager.getWorldTransform(parent).data);
            transformManager.setTransform(joint,local.translate(origin.map(v=>-v) as Vec3)
              .rotate(aim.angle*weight*part,axis).translate(origin));
          }
        }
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
    // Carry the local support heights through liftoff and approach. Project
    // each pad onto its endpoint so an airborne toe crossing the rug edge
    // cannot switch the whole body to the highest support for one frame.
    const endpoint = inFlight && request.rugSurfaces?.length
      ? (phase < (CAT_JUMP_TAKEOFF+CAT_JUMP_TOUCHDOWN)/2 ? expressionFrom : expressionTo) : undefined;
    const carry = endpoint && endpoint[1] <= FLOOR_Y+.001
      ? 1-catLaunchBlend(Math.min(phase-CAT_JUMP_TAKEOFF,CAT_JUMP_TOUCHDOWN-phase)/.12) : 0;
    if ((separatePads || carry) && turningRig) {
      const lifts = turningRig.legs.map(leg => {
        const p = transformManager.getWorldTransform(leg.paw).translation;
        if (!endpoint) return rugPawLift(frameState.position[1],p,request.rugSurfaces,scale,true);
        const pad: Vec3 = [p[0]+endpoint[0]-frameState.position[0],endpoint[1]+.10*scale,p[2]+endpoint[2]-frameState.position[2]];
        return carry*rugPawLift(endpoint[1],pad,request.rugSurfaces,scale,true);
      });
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
      const airborne = hopPhase !== undefined && hopPhase > CAT_JUMP_TAKEOFF && hopPhase < CAT_JUMP_TOUCHDOWN;
      const seat = seatPressure(pressure.value, request.world.objects, frameState.position, pads, deltaSeconds, rearLoad, airborne);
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
      applyBowlMeal(transformManager, turningRig.legs[0].torso, turningRig.neck, turningRig.head, frameState.heading, pose);
    }
    if (tail && request.world) {
      const points = tail.joints.map(joint => transformManager.getWorldTransform(joint).translation);
      const bathroom = journey?.bathroom;
      const contactWorld = bathroom && ['enter', 'wash', 'use', 'exit'].includes(bathroom.phase)
        ? { ...request.world, objects: request.world.objects.filter(object => object.instanceId !== bathroom.instanceId) } : request.world;
      const body = turningRig ? {
        pelvis: transformManager.getWorldTransform(turningRig.legs[2].torso).translation,
        chest: transformManager.getWorldTransform(turningRig.legs[0].torso).translation,
        radius: .40 * contactWorld.catScale,
      } : undefined;
      frameState.tailContact = resolveTailContact(points, contactWorld, frameState.tailContact, deltaSeconds, body,
        floorSprint && journey?.apartment ? apartmentOffset ?? [0, 0, 0] : undefined);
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
    // Sample the final contact pose, including blended clips and moving
    // supports. Only the displayed pose receives the resulting compliance.
    if (muscles && turningRig && !request.reduceMotion && scale > 0) {
      const forcePhase=hopPhase ?? runningPhase;
      const flight = forcePhase !== undefined && expressionTo ? {
        phase: forcePhase, launch, sinceTakeoff, takeoffTime, pushWindow, landingWalk, landingTurn, staggeredCatch, crawlPush,
        duration: frameState.jumpDuration || frameState.routeDuration,
        arc: (flightArc ?? .35*scale)*METRES_PER_RIG_UNIT/scale,
        rise: (expressionTo[1]-expressionFrom[1])*METRES_PER_RIG_UNIT/scale,
      } : undefined;
      const groundMotion = walking && !crawling && !turning && deltaSeconds > 0 ? {
        speed: frameState.gaitSpeed*METRES_PER_RIG_UNIT,
        acceleration: (frameState.gaitSpeed-priorSpeed)*METRES_PER_RIG_UNIT/deltaSeconds,
        turnRate: frameState.tailTurnRate,
      } : undefined;
      const dynamics = simulateCatMuscles(transformManager, turningRig, muscles,
        frameState.muscleState ?? [], deltaSeconds, scale, frameState.heading,
        frameState.position[1] + (frameState.pawLifts.length ? 0 : frameState.supportLift),
        frameState.pawLifts, flight, !!nap || !!seatRest || /sleep|loaf|crescent|restSide/i.test(selectedClip), groundMotion,
        frameState.body, tail?.joints, frameState.cord, {
          gait:frameState.gait,
          sprint:extended>.5, phase:extended>.5 ? stridePhase : travelPhase,
          frequency:groundMotion ? frameState.gaitSpeed/(frameState.walkStride+frameState.gallopReach) : 0,
          turn:groundMotion && gazeAhead ? catTravelGaze(frameState.position,frameState.heading,gazeAhead,scale) : 0,
        }, crawlExit);
      frameState.cord=dynamics.cord;
      frameState.muscleState=dynamics.chains;
      frameState.body=dynamics.body;
    } else {
      frameState.muscleState=[];
      frameState.cord=undefined;
      frameState.body=undefined;
    }
    if (skidMark && skidTrack && turningRig) {
      // The stride and IK can move the toe after the hip sweep was
      // calculated. Keep the centreline within one pad of the final toe.
      const paw = turningRig.legs[skidYaw < 0 ? 3 : 2].paw;
      const pad = transformManager.getWorldTransform(paw).translation;
      const dx = skidMark[0]-pad[0], dz = skidMark[2]-pad[2];
      const factor = Math.min(1,.10*scale/Math.max(.001,Math.hypot(dx,dz)));
      const mark: Vec3 = [pad[0]+factor*dx,FLOOR_Y,pad[2]+factor*dz];
      // End the scuff on extension. The pad is no longer under load.
      if (pad[1] <= FLOOR_Y+.14*scale &&
          Math.hypot(mark[0]-frameState.position[0],mark[2]-frameState.position[2]) < 1.1*scale &&
          !rugPawLift(FLOOR_Y,mark,request.rugSurfaces,scale,true))
        skidTrack.value = scenePoint(mark);
    }
    if (request.captureTrailContacts && trailContacts && turningRig && !request.reduceMotion) {
      // Only the trail requests these additional colliders. Keep the two
      // forepaw channels used for ordinary toy interactions unchanged.
      const joints = [...turningRig.legs.map(leg=>leg.paw), turningRig.legs[0].torso,
        turningRig.spine, turningRig.legs[2].torso, turningRig.head];
      trailContacts.value=joints.map(joint=>scenePoint(transformManager.getWorldTransform(joint).translation));
    } else if (trailContacts && turningRig && !request.reduceMotion && frameState.nextPuff > 0 &&
        frameState.expressionTime < frameState.nextPuff + .22) {
      // A prop-free run only needs the four pads while smoke is visible.
      trailContacts.value = turningRig.legs.map(leg=>scenePoint(transformManager.getWorldTransform(leg.paw).translation));
    }
    animator.updateBoneMatrices();
    // One report at the physical gate instead of polling JS throughout
    // the replay. A resident may have delayed the approach.
    if (!frameState.joinedTrail && journey?.trailStart && !request.stopTrail) {
      const p = frameState.position, gate = journey.trailStart;
      if (Math.hypot(p[0]-gate[0],p[1]-gate[1],p[2]-gate[2]) < .25) {
        frameState.joinedTrail = true;
        notify('trailJoin', request.id);
      }
    }
    frameState.report += deltaSeconds;
    if (request.world && (request.reportPosition || petting && stroke) && frameState.report >= .05) {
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
          chest: projectWorld(transformManager.getWorldTransform(turningRig.legs[0].torso).translation, width),
          hips: projectWorld(transformManager.getWorldTransform(turningRig.legs[2].torso).translation, width),
          unit: width * scale / ROOM_SPAN,
        };
      }
      if (request.reportPosition) notify('position', [point.x, point.y, ...frameState.position, frameState.elapsed, request.id, ...(crown ? [crown.x, crown.y] : []), ...(crown && clipName === 'playPounce' ? [time / clip.duration] : [])]);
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
      && (trailCanStop || (frameState.elapsed >= (request.reduceMotion ? .6 : frameState.routeDuration)
        || !request.reduceMotion && request.travel.jump && request.travel.walkAfterLanding && frameState.jumpPhase >= CAT_LANDING_WALK_PHASE)
      && hasNativeArrived(frameState.position, request.travel.path[request.travel.path.length - 1]))) {
      frameState.roomComplete = true;
      notify('roomComplete', { key: request.activityKey, position: [frameState.position[0], frameState.position[1], frameState.position[2]],
        toy: request.travel.playTargetId ? floorTarget : undefined,
        motion:(request.travel.through || request.activityKey.startsWith('trail-')) && !request.reduceMotion ? {
          heading: frameState.heading,
          speed:!frameState.routeLegs.length && frameState.routeCost>0 ? (frameState.body?.pace??1)*frameState.routeEndRate*frameState.routeCost/((frameState.routePaces[frameState.routePaces.length-1]??1)*scale) : frameState.gaitSpeed,phase:frameState.distance/(frameState.walkStride*scale)+frameState.walkOffset,
          gait:frameState.gait,tailYaw:frameState.tailYaw.map(v=>v),tailPitch:frameState.tailPitch.map(v=>v),
          spinePose:{...frameState.spinePose},
        } : undefined });
    }
    if (request.travel?.apartment && request.activityKey?.startsWith('trail-') && frameState.routeLegs.length) {
      if (newCommand || rerouted || !savedRoute) {
        const { routeLegs, routePath } = frameState;
        // Reuse the JS payload only while the original leg is intact.
        // Rebasing or detouring can replace it before the very first frame.
        const original = routeLegs === request.travel.legs && snapshot.travel?.packed;
        const route = { id: request.id, routeLegs,
          routePath: routeLegs.length === 1 && routePath === routeLegs[0].path ? undefined : routePath,
          encodedLegs: original && original[0] === '[' ? original : JSON.stringify(routeLegs) };
        if (runtime) runtime.__brainPetCatRoute = route;
        trailRoute.value = route;
      }
      // The apartment player always starts a new command on replay. Keep
      // endpoints for ordinary transitions, and no duplicate pace tables.
      const path = frameState.routePath;
      frameState.routePath = [path[0], path[path.length - 1]];
      frameState.routeLegs = [];
      frameState.routeCosts = [];
      frameState.routePaces = [];
      frameState.sourcePath = [];
    }
    state.value = frameState;
  };
}
