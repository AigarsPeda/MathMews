import { sofaBallPosition, SOFA_BALL_ROLL_SECONDS, type SofaBallRoll } from '@/utils/sofa-ball-roll';
import type { PawObjectTarget } from '@/utils/native-paw-contact';
import type { CatCommandAttention } from '@/utils/native-cat-expression';
import type { CatTravelMotion } from '@/utils/native-cat-locomotion';
import { trailDismount } from '@/utils/apartment-route';
import type { WorldPeriod } from '@/utils/world-clock';
import type { HomeRoomId } from "@/constants/home-rooms";
import {
  FLOOR_Y, projectWorld, nativeRoomEdge, catFloorPoint, catScreenPoint, hasNativeArrived, isFree,
  mergeNativeRoomWorld, pathLength, planLandingWalk, prepareNativeStep, updateNativeObjectPosition,
  type NativeRoomWorld, type NativeTravel, type Vec3,
} from "@/utils/native-room-world";
import { useAnimationActivity } from "@/hooks/use-animation-activity";
import { getCatJumpMotion, getCatWalkMotion, isCatJump, isCatWalk } from "@/constants/cat-room-motion";
import {
  buildRoomActivity,
  buildSparkChase,
  buildRoomReturn,
  buildRoomExit,
  buildRoomEntry,
  continueFurnitureExploration,
  nextToyBeats,
  routeToSofa,
  roomOffsetToPoint,
  roomActivityStepKey,
  ROOM_MEAL_CONTACT_MS,
  mealProgressAt,
  roomMealBiteCount,
  roomMealBiteSize,
  roomIdleDelay,
  type RoomMealProgress,
  type GroupSeat,
  type RoomActivityCommand,
  type RoomActivityKind,
  type RoomActivityOptions,
  type RoomActivityPlan,
  type RoomActivityStep,
} from "@/utils/room-activities";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelAnimation, Easing, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from "react-native-reanimated";

type ActivityState = { plan: RoomActivityPlan; stepIndex: number; startedAt: number };
interface SchedulerOptions extends RoomActivityOptions {
  navigationWorld?: (world: NativeRoomWorld) => NativeRoomWorld;
  apartmentRoute?: (destination: HomeRoomId, start: Vec3, localAction?: RoomActivityCommand['nextAction']) => NativeTravel;
}
export type BlockedRoomActivity = { kind: RoomActivityPlan['kind']; instanceId?: string };
type ActivityRequest = { id: number; groupSeat?: GroupSeat; impulse?: Vec3; spark?: Vec3; kind: RoomActivityKind | "returnHome" | "stop"; instanceId?: string; interactionAt?: number; ambientPeriod?: WorldPeriod };

function finishStepFirst(step: RoomActivityStep, reduceMotion: boolean, nativeCompletion?: boolean) {
  return !step.hold && ('trailExit' in step || step.native?.jump || isCatJump(step.animation) || step.animation === 'playPounce'
      || step.spontaneous && ['sideHop', 'chaseTail', 'playTumble', 'bellyPlay', 'peekBox'].includes(step.animation ?? '')
      || step.native?.legs?.some(leg => leg.kind === 'hop' || leg.animation === 'crawl')
      || step.native?.brushSide !== undefined
      || step.enteringRoom && (reduceMotion || nativeCompletion === false));
}

/** One scheduler owns idle choices, commands, and the visible journey home. */
export function useRoomActivity(
  options: SchedulerOptions,
  fullness: number,
  enabled: boolean,
  lastInteractionAt: number | undefined,
  petX: SharedValue<number>,
  petY: SharedValue<number>,
  onDoorArrival?: (instanceId: string, motion?: CatTravelMotion) => void,
  onFeed?: (finished: boolean, amount: number) => void,
  onRoomArrival?: (roomId: HomeRoomId, ambientPeriod?: WorldPeriod, motion?: CatTravelMotion) => void,
  roomVisible = true,
  preservePositionWhenDisabled = false,
  onStopped?: () => void,
  onCompleted?: (kind: RoomActivityKind, instanceId?: string) => void,
  onBlocked?: (failure: BlockedRoomActivity) => void,
  onReleaseBall?: (roll: SofaBallRoll) => boolean,
) {
  const { active: screenActive, reduceMotion } = useAnimationActivity();
  const wasRoomVisible = useRef(roomVisible);
  const hiddenActivity = useRef(false);
  const scale = useSharedValue(1);
  const facing = useSharedValue(1);
  const objectX = useSharedValue(0);
  const objectY = useSharedValue(0);
  const objectRotation = useSharedValue(0);
  const turn = useRef(0);
  const napTurn = useRef(0);
  const playTurn = useRef(0);
  const sparkTurn = useRef(0);
  const sparkCaught = useSharedValue(0);
  const nativeHeight = useRef(FLOOR_Y);
  const nativePosition = useRef<Vec3 | undefined>(undefined);
  const nativeElapsed = useRef(0);
  const running = useRef<ActivityState | null>(null);
  const feedBite = useRef(onFeed);
  const latestFullness = useRef(fullness);
  useEffect(() => { latestFullness.current = fullness; }, [fullness]);
  const meal = useRef<RoomMealProgress & { remaining: number } | null>(null);
  const [mealProgress, setMealProgress] = useState<RoomMealProgress | null>(null);
  const cancelMeal = useCallback(() => {
    meal.current = null;
    setMealProgress(null);
  }, []);
  const awardMealBites = useCallback((count: number) => {
    const current = meal.current;
    if (!current) return;
    const target = Math.min(current.total, Math.max(0, Math.floor(count)));
    if (target <= current.bites) return;
    while (current.bites < target && meal.current === current) {
      current.bites++;
      const amount = roomMealBiteSize(100 - current.remaining);
      current.remaining -= amount;
      feedBite.current?.(current.bites === current.total, amount);
    }
    if (meal.current === current) setMealProgress({ bites: current.bites, total: current.total });
  }, []);
  const updateNativeHeight = useCallback((position: readonly number[], elapsed?: number, activityKey?: string, catchPhase?: number) => {
    // A new step can start before React publishes it to the drawing thread.
    // Reports still arriving from the old step cannot set its resume clock.
    if (activityKey && (!running.current || roomActivityStepKey(running.current) !== activityKey)) return;
    nativeHeight.current = position[1];
    nativePosition.current = [position[0], position[1], position[2]];
    if (elapsed !== undefined) nativeElapsed.current = elapsed;
    const current = running.current;
    const step = current?.plan.steps[current.stepIndex];
    if (activityKey && elapsed !== undefined && current && step?.native?.awaitCompletion) {
      if (current.plan.spark && catchPhase !== undefined) {
        // The forepaws close on the spark at 62% of the actual pounce.
        sparkCaught.set(Math.max(0, Math.min(1, (catchPhase - .59) / .09)));
      }
      const helping = mealProgressAt(current.plan, step, elapsed * 1000);
      if (helping) awardMealBites(helping.offset + helping.eaten);
    }
  }, [awardMealBites, sparkCaught]);
  const exitMotion = useRef<CatTravelMotion | undefined>(undefined);
  const nativeAdvance = useRef<((key: string, position: Vec3, motion?: CatTravelMotion, toy?: PawObjectTarget) => void) | null>(null);
  const completeNativeStep = useCallback((key: string, position: Vec3, motion?: CatTravelMotion, toy?: PawObjectTarget) => nativeAdvance.current?.(key, position, motion, toy), []);
  const queuedPlan = useRef<RoomActivityPlan | null>(null);
  const latestOptions = useRef(options);
  const liveWorld = useRef(options.nativeWorld);
  const spriteRoll = useRef<{ roll: SofaBallRoll; startedAt: number } | undefined>(undefined);
  const releaseCallback = useRef(onReleaseBall);
  useEffect(() => { releaseCallback.current = onReleaseBall; }, [onReleaseBall]);
  const releaseSofaBall = useCallback((key: string, roll: SofaBallRoll) => {
    const current = running.current, world = liveWorld.current;
    if (!current || !world || roomActivityStepKey(current) !== key) return false;
    const step = current.plan.steps[current.stepIndex];
    const beat = step.sofaBallRoll;
    const ball = world.objects.find(o => o.instanceId === roll.ballId);
    if (!beat || step.native?.blocked || beat.sofaId !== roll.sofaId || beat.ballId !== roll.ballId || ball?.supportId !== roll.sofaId || !releaseCallback.current?.(roll)) return false;
    const moved = updateNativeObjectPosition(world,roll.ballId,roll.end);
    liveWorld.current = { ...moved, objects: moved.objects.map(o => o.instanceId === roll.ballId
      ? { ...o, supportId: undefined, movable: true } : o) };
    return true;
  }, []);
  const [navigationVersion, setNavigationVersion] = useState(0);
  const wasActive = useRef(screenActive && roomVisible);
  useEffect(() => {
    const previousWorld = latestOptions.current.nativeWorld;
    latestOptions.current = options;
    if (previousWorld !== options.nativeWorld) liveWorld.current = options.nativeWorld && previousWorld && liveWorld.current
      ? mergeNativeRoomWorld(options.nativeWorld, previousWorld, liveWorld.current) : options.nativeWorld;
  }, [options]);
  const updateObjectPosition = useCallback((id: string, center: Vec3) => {
    const world = liveWorld.current;
    if (!world) return;
    const updated = updateNativeObjectPosition(world, id, center);
    if (updated === world) return;
    liveWorld.current = updated;
    const current = running.current;
    const step = current?.plan.steps[current.stepIndex];
    if (!current || !isCatWalk(step?.animation)) return;
    const moved = updated.objects.find(o => o.instanceId === id);
    if (!moved) return;
    if (moved.solid) setNavigationVersion(value => value + 1);
    else if (current.plan.kind === 'toyPlay' && current.plan.targetInstanceId === id && !step?.returnHome) {
      // Tiny roll reports must not continuously restart a planted turning
      // step. Keep tracking the live object while the first turn finishes.
      const previous = step?.native?.targetPosition;
      const shift = previous ? pathLength([previous, moved.position]) : Infinity;
      if (nativeElapsed.current > .08 && shift > .14 * updated.catScale)
        setNavigationVersion(value => value + 1);
    }
  }, []);
  const [commandAttention, setCommandAttention] = useState<CatCommandAttention | undefined>(undefined);
  const attentionSequence = useRef(0);
  const pendingCommand = useRef<Omit<ActivityRequest, "id"> | null>(null);
  const doorArrival = useRef(onDoorArrival);
  const stopComplete = useRef(onStopped);
  const activityComplete = useRef(onCompleted);
  const activityBlocked = useRef(onBlocked);
  const roomArrival = useRef(onRoomArrival);
  useEffect(() => {
    doorArrival.current = onDoorArrival;
    stopComplete.current = onStopped;
    feedBite.current = onFeed;
    activityComplete.current = onCompleted;
    activityBlocked.current = onBlocked;
    roomArrival.current = onRoomArrival;
  }, [onDoorArrival, onStopped, onFeed, onRoomArrival, onCompleted, onBlocked]);
  const previousInteraction = useRef({ at: lastInteractionAt, enabled });
  const handledRequest = useRef(0);
  const handledEntry = useRef<number | null>(null);
  const [request, setRequest] = useState<ActivityRequest | null>(null);
  const [state, setState] = useState<ActivityState | null>(null);
  const [blockedActivity, setBlockedActivity] = useState<BlockedRoomActivity | null>(null);
  const failureReported = useRef(false);
  const clearBlockedActivity = useCallback(() => setBlockedActivity(null), []);
  // Game activities continue while browsing. Only rendering is paused.
  const activity = enabled ? state : null;
  // Petting and drawing take over the current pose. A flight must publish
  // its exact landing before either action reads the cat's position.
  const afterLanding = useRef<(() => void) | null>(null);
  const interruptHere = useCallback((action: () => void) => {
    const current = running.current;
    const step = current?.plan.steps[current.stepIndex];
    const interrupt = () => {
      running.current = null;
      queuedPlan.current = null;
      nativeAdvance.current = null;
      cancelMeal();
      setCommandAttention(undefined);
      setBlockedActivity(null);
      setState(null);
      action();
    };
    pendingCommand.current = null;
    if (step && finishStepFirst(step, reduceMotion, latestOptions.current.nativeStepCompletion)) {
      afterLanding.current = interrupt;
    } else {
      afterLanding.current = null;
      interrupt();
    }
  }, [cancelMeal, reduceMotion]);
  const requestActivity = useCallback((kind: ActivityRequest["kind"], instanceId?: string, interactionAt?: number, ambientPeriod?: WorldPeriod,
    { spark, impulse, groupSeat }: Pick<ActivityRequest, 'spark' | 'impulse' | 'groupSeat'> = {}) => {
    // A cross-room walk owns its current floor position until handoff.
    // Local activities cannot safely replan from outside their room.
    const current = running.current;
    const step = current?.plan.steps[current.stepIndex];
    if (step?.native?.apartment && !('trailExit' in step)) return;
    afterLanding.current = null;
    cancelMeal();
    setBlockedActivity(null);
    const waitForLanding = step && finishStepFirst(step, reduceMotion, latestOptions.current.nativeStepCompletion);
    const target = instanceId && liveWorld.current?.objects.find(object => object.instanceId === instanceId);
    const attention = spark ?? (target ? target.seat ?? target.position : undefined);
    if (attention && !ambientPeriod && roomVisible && enabled && screenActive && !reduceMotion && kind !== 'stop' && kind !== 'returnHome') {
      setCommandAttention({ id: ++attentionSequence.current, target: [...attention], issuedAt: Date.now(),
        queuedSparkFor: spark && current && waitForLanding ? roomActivityStepKey(current) : undefined });
    } else setCommandAttention(undefined);
    const command = { kind, instanceId, interactionAt, ambientPeriod, spark, impulse, groupSeat };
    if (waitForLanding) {
      pendingCommand.current = command;
      return;
    }
    setRequest(current => ({ ...command, id: (current?.id ?? 0) + 1 }));
  }, [cancelMeal, enabled, reduceMotion, roomVisible, screenActive]);
  const chaseSpark = useCallback((spark: Vec3, interactionAt?: number) => {
    if (enabled && roomVisible && screenActive && !reduceMotion)
      requestActivity('wander', undefined, interactionAt, undefined, { spark });
  }, [enabled, requestActivity, roomVisible, screenActive, reduceMotion]);
  const startActivity = useCallback((kind: RoomActivityKind, instanceId?: string, interactionAt?: number, ambientPeriod?: WorldPeriod, groupSeat?: GroupSeat) =>
    requestActivity(kind, instanceId, interactionAt, ambientPeriod, { groupSeat }), [requestActivity]);
  const swipeBall = useCallback((instanceId: string, impulse: Vec3, interactionAt?: number) => {
    const current = running.current;
    const ball = liveWorld.current?.objects.find(item => item.instanceId === instanceId);
    if (!enabled || !screenActive || !roomVisible || reduceMotion || current?.plan.kind !== 'toyPlay'
      || current.plan.targetInstanceId !== instanceId || !ball?.movable || ball.supportId
      || !/^toy-(orange|blue|pink)Ball$/.test(ball.modelId)) return;
    requestActivity('toyPlay', instanceId, interactionAt, undefined, { impulse });
  }, [enabled, requestActivity, roomVisible, screenActive, reduceMotion]);
  const stopActivity = useCallback(() => requestActivity("stop"), [requestActivity]);
  useEffect(() => {
    if (options.period === undefined || options.period === 'night' || running.current?.plan.ambientPeriod !== 'night') return;
    if (pendingCommand.current || request && request.id !== handledRequest.current) return;
    // Normal command routing stands up and jumps down; an airborne cat lands first.
    requestActivity('returnHome');
  }, [options.period, request, requestActivity]);
  const returnHome = useCallback(() => {
    const current = running.current;
    if (!enabled || !current) return;
    const {plan,stepIndex} = current;
    if (plan.kind === "returnHome" && !(plan.steps[stepIndex].animation === "wakeStretch"
      && plan.steps[stepIndex+1]?.animation === "jumpOff")) return;
    requestActivity("returnHome");
  }, [enabled, requestActivity]);

  useEffect(() => {
    const previous = previousInteraction.current;
    previousInteraction.current = { at: lastInteractionAt, enabled };
    // Opening and closing the trail both record a tap. The scheduler
    // already stops or resumes below, with no activity to send home.
    if (previous.at === lastInteractionAt || !enabled || !previous.enabled) return;
    // Taps in another room do not interrupt the cat's activity here.
    if (!roomVisible) return;
    // Saving a room arrival records an interaction. Let its entry finish.
    if ((options.entry && options.entry.id !== handledEntry.current)
      || running.current?.plan.steps[running.current.stepIndex].native?.apartment
      || running.current?.plan.steps[running.current.stepIndex].enteringRoom) return;
    // Context state can publish the command's interaction after its request has
    // already started. Match the timestamp so that delayed render cannot cancel it.
    if (lastInteractionAt === request?.interactionAt || lastInteractionAt === pendingCommand.current?.interactionAt) return;
    // Menu taps also record an interaction. Keep their explicit command,
    // including one queued during a jump, instead of replacing it with home.
    if ((request && request.id !== handledRequest.current) || pendingCommand.current) return;
    requestActivity("returnHome");
  }, [enabled, lastInteractionAt, options.entry, request, requestActivity, roomVisible]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const stepTimers: ReturnType<typeof setTimeout>[] = [];
    let stopped = false;
    function clearStepTimers() {
      for (const handle of stepTimers) clearTimeout(handle);
      stepTimers.length = 0;
    }
    function stopScheduler() {
      stopped = true;
      nativeAdvance.current = null;
      clearTimeout(timer);
      clearStepTimers();
    }
    function scheduleIdle(room: RoomActivityOptions) {
      timer = setTimeout(startIdle, roomIdleDelay(room) + (turn.current % 5) * 700);
    }

    // Scheduler refs are read after commit. They must not determine render
    // output or dependency arrays, which React Compiler cannot track.
    const pendingEntry = !reduceMotion && options.nativeStepCompletion !== false
      && options.entry && options.entry.id !== handledEntry.current;
    const continueActivity = enabled && (pendingEntry || running.current !== null || queuedPlan.current !== null
      || request !== null && request.id !== handledRequest.current);
    const backgroundActivity = !roomVisible && continueActivity;
    const active = screenActive && (roomVisible || continueActivity);
    const resumingRoom = !wasRoomVisible.current && roomVisible;
    const wasHiddenActivity = hiddenActivity.current;
    const interruptedMeal = (running.current?.plan.kind === 'bowlEat' || queuedPlan.current?.kind === 'bowlEat')
      && (!screenActive || !enabled || wasRoomVisible.current && !roomVisible);
    if (interruptedMeal) {
      cancelMeal();
      const current = running.current;
      if (current) running.current = { ...current, plan: buildRoomReturn(options, current.plan, current.stepIndex,
        { x: petX.get(), y: petY.get() }), stepIndex: 0, startedAt: Date.now() };
      queuedPlan.current = null;
      nativeElapsed.current = 0;
    }
    hiddenActivity.current = backgroundActivity;
    wasRoomVisible.current = roomVisible;
    const continuing = wasActive.current && active;
    const resumingActivity = !wasActive.current && active;
    wasActive.current = active;
    const home = roomOffsetToPoint(options.homeOffset, options.width, options.height, options.petSize);
    const runStep = (plan: RoomActivityPlan, stepIndex: number, elapsed = 0, replanned = false) => {
      if (stopped) return;
      let step = plan.steps[stepIndex];
      if (!step) {
        const completed = running.current;
        running.current = null;
        facing.set(1);
        setState(null);
        if (plan.stopForEditing) { stopComplete.current?.(); return; }
        if (plan.kind === "doorTravel" && plan.targetInstanceId && !completed?.plan.steps.at(-1)?.native?.blocked) {
          doorArrival.current?.(plan.targetInstanceId,exitMotion.current);
          return;
        }
        if (plan.kind === "roomTravel" && plan.destination && !completed?.plan.steps.some(step => step.native?.blocked)) {
          if (plan.ambientPeriod !== 'night' || latestOptions.current.period === 'night')
            roomArrival.current?.(plan.destination, plan.ambientPeriod,exitMotion.current);
          return;
        }
        // Ambient play keeps the room lively; care boosts require a player command.
        if (completed && plan.userRequested && plan.kind !== "returnHome" && !completed.plan.steps.some(step => step.native?.blocked)) activityComplete.current?.(plan.kind, plan.targetInstanceId);
        if (roomVisible) scheduleIdle(latestOptions.current);
        return;
      }
      const room = latestOptions.current;
      // A missed or interrupted swat still gets a safe dismount. Only a loose
      // ball can start the floor chase or complete a play reward.
      if (step.chaseReleasedBall && !liveWorld.current?.objects.some(o => o.instanceId === plan.targetInstanceId && o.movable)) {
        runStep({ ...plan, userRequested: false }, plan.steps.length - 1);
        return;
      }
      // Refreshing a room can rebind the scheduler while the native rig
      // is still walking. Keep its exact command and completion key.
      const trailExit = 'trailExit' in step;
      const inFlight = continuing && !reduceMotion && roomVisible && room.nativeStepCompletion
        && (step.native?.apartment || trailExit) && step.native?.awaitCompletion && running.current?.plan === plan
        && running.current.stepIndex === stepIndex ? running.current : undefined;
      const startedAt = inFlight?.startedAt ?? Date.now() - elapsed * 1000;
      const world = liveWorld.current && (room.navigationWorld?.(liveWorld.current) ?? liveWorld.current);
      if (world) {
        // A resumed swat keeps the identity of any impulse it already delivered.
        const contactKey = step.toyBeat === 'firstSwat'
          ? step.native?.contactKey ?? roomActivityStepKey({ plan, stepIndex, startedAt }) : undefined;
        const crossing = step.leavingRoom || (plan.kind === 'doorTravel' && stepIndex === plan.steps.length - 1);
        if (trailExit) {
          // Keep the checked takeoff or corridor path on refresh and after a pause.
          step = { ...step };
        } else if (crossing && plan.destination && room.apartmentRoute) {
          const native = step.native?.apartment ? step.native :
            room.apartmentRoute(plan.destination, nativePosition.current ?? world.home);
          step = { ...step, native, position: catScreenPoint(native.path.at(-1)!, world),
            moveMs: native.duration * 1000, durationMs: native.duration * 1000 };
        } else step = step.native?.blocked || step.native && (reduceMotion || elapsed && (isCatJump(step.animation) || step.native.legs?.length || step.native.brushSide !== undefined)) ? { ...step } :
          prepareNativeStep(plan, step, room.nativeStepCompletion && nativePosition.current
            ? catScreenPoint(nativePosition.current, world) : { x: petX.get(), y: petY.get() },
            world, nativeHeight.current, { x: objectX.get(), y: objectY.get() });
        const waitForPlayback = !(reduceMotion && (plan.kind === 'bowlEat' || step.sofaBallRoll))
          && roomVisible && room.nativeStepCompletion;
        step.native = inFlight ? step.native! : { ...step.native!, contactKey, elapsed, replanned, walkAfterLanding: !!step.native?.jump && isCatWalk(plan.steps[stepIndex+1]?.animation), awaitCompletion: waitForPlayback && !step.hold };
        const nextStep=plan.steps[stepIndex+1];
        if(step.native.walkAfterLanding && nextStep && !reduceMotion && !elapsed && !trailExit) {
          const landing=step.native.path[step.native.path.length-1];
          const next=prepareNativeStep(plan,nextStep,catScreenPoint(landing,world),world,landing[1]);
          step.native = planLandingWalk(step.native, next.native, world, step.targetInstanceId ?? plan.targetInstanceId);
          step.moveMs = step.durationMs = step.native.duration * 1000;
        }
        nativeElapsed.current = elapsed;
        if(step.enteringRoom && !step.entryFromCurrent && !elapsed && !reduceMotion) {
          nativePosition.current=step.native.path[0];nativeHeight.current=nativePosition.current[1];
          const edge=catScreenPoint(nativePosition.current,world);petX.set(edge.x);petY.set(edge.y);
        }
        if (step.native?.blocked) {
          if (plan.userRequested && !failureReported.current && !pendingCommand.current) {
            failureReported.current = true;
            const failure = { kind: plan.kind, instanceId: plan.targetInstanceId };
            setBlockedActivity(failure);
            activityBlocked.current?.(failure);
          }
          plan = { ...plan, steps: plan.steps.slice(0, stepIndex + 1) };
          // A failed interaction cannot hold a sleep/use pose at the floor.
          const position = room.nativeStepCompletion && nativePosition.current ? nativePosition.current : step.native.path[0];
          // A failed apartment search returns a stationary path. Retain the
          // apartment bounds so floor recovery cannot pull it out of a corridor.
          const apartment = room.apartmentRoute && (crossing || trailExit) && !isFree(position, world)
            ? room.homeRoomId : step.native.apartment;
          step = { ...step, position: catScreenPoint(position, world), animation: "idle", mood: "idle", hold: false,
            sofaApproach: undefined, bedPhase: undefined, bathroomPhase: undefined, durationMs: 200, moveMs: 0,
            native: { ...step.native, apartment, path: [position], distance: 0, duration: .2, jump: false, awaitCompletion: waitForPlayback } };
        }
        if (reduceMotion) step.native = { ...step.native!, path: [step.native!.path.at(-1)!], legs: undefined, distance: 0, jump: false };
      }
      const duration = reduceMotion ? 0 : step.moveMs ?? 0;
      let visibleStep = step;
      if (!reduceMotion && isCatWalk(step.animation)) {
        const motion = getCatWalkMotion({ x: petX.get(), y: petY.get() }, step.position, room.petSize);
        facing.set(motion.facing);
        visibleStep = { ...step, animation: motion.animation, animationFps: Math.max(12, Math.min(60, 24 * motion.cycles / Math.max(.1, duration / 1000))) };
      }
      const timing = { duration, easing: isCatWalk(step.animation) ? Easing.linear : Easing.inOut(Easing.quad) };
      if (!roomVisible) {
        // Hidden activities use step deadlines, with no drawing-thread movement.
      } else if (liveWorld.current && room.nativeStepCompletion !== false) {
        // Filament owns the visible motion; these values are only native UI anchors.
      } else if (!reduceMotion && isCatJump(step.animation)) {
        facing.set(1);
        const jump = getCatJumpMotion(petY.get(), step.position.y, room.petSize, duration);
        // Keep the paws planted during the crouch, then rise and fall onto
        // the cushion/floor. Landing recovery happens before walking/resting.
        petX.set(withDelay(jump.prepareMs, withTiming(step.position.x, { duration: jump.flightMs, easing: Easing.linear })));
        petY.set(withDelay(jump.prepareMs, withSequence(
          withTiming(jump.apexY, { duration: jump.riseMs, easing: Easing.out(Easing.quad) }),
          withTiming(step.position.y, { duration: jump.fallMs, easing: Easing.in(Easing.quad) }),
        )));
      } else {
        petX.set(withTiming(step.position.x, timing));
        petY.set(withTiming(step.position.y, timing));
      }
      if (step.objectPosition && (!liveWorld.current || room.nativeStepCompletion === false)) {
        // The mouse gets a head start; balls/yarn roll just after a paw contact.
        const objectDuration = step.objectMoveMs ?? (plan.kind === "mouseChase" ? duration * 0.6 : Math.min(duration, 700));
        const delay = step.objectDelayMs ?? 0;
        objectX.set(withDelay(delay, withTiming(step.objectPosition.x, { duration: objectDuration })));
        objectY.set(withDelay(delay, withTiming(step.objectPosition.y, { duration: objectDuration })));
        objectRotation.set(withDelay(delay, withTiming(step.objectRotation ?? 0, { duration: objectDuration })));
      }
      if (reduceMotion) {
        petX.set(step.position.x); petY.set(step.position.y); scale.set(1);
        if (step.objectPosition) { objectX.set(step.objectPosition.x); objectY.set(step.objectPosition.y); }
        visibleStep = { ...step, animation: undefined };
      }
      const next = inFlight ?? { plan: { ...plan, steps: plan.steps.map((item, index) => index === stepIndex ? visibleStep : item) }, stepIndex, startedAt };
      running.current = next;
      setState(next);
      const swat = step.sofaBallRoll;
      const followsSwat = step.chaseReleasedBall || plan.steps[stepIndex - 1]?.sofaBallRoll;
      const rolling = followsSwat && spriteRoll.current?.roll.ballId === plan.targetInstanceId ? spriteRoll.current : undefined;
      const roll = swat ?? rolling?.roll;
      if (roll && !step.native?.blocked && roomVisible && (reduceMotion || room.nativeStepCompletion === false)) {
        const animateRoll = (elapsedSeconds: number) => {
          const progress = Math.min(1, Math.max(0, elapsedSeconds / SOFA_BALL_ROLL_SECONDS));
          const phases = [progress, ...[.1, .19, .28, .55, .8, 1].filter(t => t > progress)];
          const points = phases.map(t => projectWorld(sofaBallPosition(roll, t), room.width));
          for (const [axis, value] of [['x', objectX], ['y', objectY]] as const) {
            value.set(points[0][axis]);
            const tail = phases.slice(1).map((t, i) => withTiming(points[i + 1][axis], {
              duration: (t - phases[i]) * SOFA_BALL_ROLL_SECONDS * 1000, easing: Easing.linear,
            }));
            if (reduceMotion) value.set(points.at(-1)![axis]);
            else if (tail.length) value.set(withSequence(...tail));
          }
        };
        const supported = liveWorld.current?.objects.find(o => o.instanceId === roll.ballId)?.supportId === roll.sofaId;
        if (swat && supported) {
          spriteRoll.current = undefined;
          const start = projectWorld(roll.start, room.width);
          objectX.set(start.x); objectY.set(start.y);
          const delay = Math.max(0, (reduceMotion ? 200 : 600) - elapsed * 1000);
          stepTimers.push(setTimeout(() => {
            if (!stopped && running.current === next && releaseSofaBall(roomActivityStepKey(next), roll)) {
              spriteRoll.current = { roll, startedAt: Date.now() };
              animateRoll(0);
            }
          }, delay));
        } else if (spriteRoll.current?.roll.ballId === roll.ballId) {
          animateRoll((Date.now() - spriteRoll.current.startedAt) / 1000);
        }
      }
      const stepDuration = reduceMotion ? 600 : step.durationMs;
      const elapsedMs = elapsed * 1000;
      const helping = mealProgressAt(plan, step, elapsedMs, reduceMotion ? stepDuration : undefined);
      if (helping) {
        const { offset, count, eaten } = helping;
        awardMealBites(offset + eaten);
        if (!step.native?.awaitCompletion) {
          for (let bite = eaten + 1; bite <= count; bite++) {
            const deadline = reduceMotion ? stepDuration * bite / count : ROOM_MEAL_CONTACT_MS[bite - 1];
            if (deadline > elapsedMs) stepTimers.push(setTimeout(() => {
              if (!stopped && running.current === next) awardMealBites(offset + bite);
            }, deadline - elapsedMs));
          }
        }
      }
      const advanceStep = (toy?: PawObjectTarget) => {
        if (stopped || running.current !== next) return;
        clearStepTimers();
        if (helping) awardMealBites(helping.offset + helping.count);
        if ((reduceMotion || !roomVisible || room.nativeStepCompletion === false) && step.native) {
          nativePosition.current = step.native.path.at(-1)!;
          nativeHeight.current = nativePosition.current[1];
          petX.set(step.position.x); petY.set(step.position.y);
        }
        const interrupt = afterLanding.current;
        if (interrupt) {
          afterLanding.current = null;
          interrupt();
          return;
        }
        const kind = pendingCommand.current;
        if (kind) {
          pendingCommand.current = null;
          // Continue from the landed or entered pose. A queued touch after
          // jump-down must not start a second jump off the sofa.
          const landedStep = { ...step, animation: undefined,
            bathroomPhase: step.animation === "jumpOff" ? undefined : step.bathroomPhase,
            sofaApproach: step.animation === "jumpOff" && !step.jumpFromInstanceId ? undefined : step.sofaApproach };
          if (trailExit) {
            running.current = null;
            setState(null);
          } else running.current = { plan: { ...next.plan, steps: next.plan.steps.map((item, index) => index === stepIndex ? landedStep : item) }, stepIndex, startedAt: Date.now() };
          setRequest(current => ({ ...kind, id: (current?.id ?? 0) + 1 }));
        } else if (trailExit && !step.native?.blocked) {
          // Keep the command's first step at index zero for the spark and mouse.
          runStep({ ...next.plan, steps: next.plan.steps.slice(1) }, 0);
        } else {
          const world = liveWorld.current;
          if (plan.spark && step.animation === 'playPounce') sparkTurn.current++;
          // A ball can finish rolling while the cat is turning, before
          // the first walk update. Recheck that the paw can still reach it.
          if (plan.kind === 'toyPlay' && isCatWalk(step.animation) && !step.returnHome && !step.native?.blocked
            && toy && toy.instanceId === plan.targetInstanceId && world && nativePosition.current
            && !reduceMotion && roomVisible && next.plan.steps[stepIndex+1]?.animation === 'batToy'
            && Math.hypot(toy.position[0]-nativePosition.current[0], toy.position[2]-nativePosition.current[2]) > toy.radius + .98 * world.catScale
            && step.native?.targetPosition && step.native.distance > .025) {
            liveWorld.current = updateNativeObjectPosition(world, toy.instanceId, toy.position);
            const target = liveWorld.current.objects.find(o => o.instanceId === toy.instanceId);
            // A stationary ball beside an obstacle cannot be reached by
            // repeating the same route. Retry only after it actually moved.
            if (target?.movable && pathLength([step.native.targetPosition, target.position]) > .02) {
              runStep(next.plan, stepIndex, 0, true);
              return;
            }
          }
          if (step.toyBeat && !reduceMotion && roomVisible && world && nativePosition.current
            && toy && toy.instanceId === plan.targetInstanceId && world.objects.some(o => o.instanceId === toy.instanceId && o.movable)) {
            liveWorld.current = updateNativeObjectPosition(world, toy.instanceId, toy.position);
            const extra = nextToyBeats(step, step.native?.contactKey ?? roomActivityStepKey(next), toy, nativePosition.current, liveWorld.current, room.petSize);
            const steps = [...next.plan.steps.slice(0, stepIndex + 1), ...extra, ...next.plan.steps.slice(stepIndex + 1)];
            runStep({ ...next.plan, steps }, stepIndex + 1);
            return;
          }
          const exploration = !reduceMotion && roomVisible && nativePosition.current
            ? continueFurnitureExploration({ ...latestOptions.current, nativeWorld: liveWorld.current }, next,
              nativePosition.current, turn.current) : null;
          if (exploration) { turn.current++; startPlan(exploration); }
          else runStep(next.plan, stepIndex + 1);
        }
      };
      nativeAdvance.current = step.native?.awaitCompletion ? (key, position, motion, toy) => {
        if (stopped || !running.current || roomActivityStepKey(running.current) !== key) return;
        if (!hasNativeArrived(position, step.native!.path.at(-1)!)) return;
        // Use the exact rendered arrival, rather than the last throttled UI anchor.
        const point = catScreenPoint(position, liveWorld.current!);
        petX.set(point.x); petY.set(point.y); nativeHeight.current = position[1];
        // Reanimated writes from JS reach the UI thread asynchronously. Keep the
        // rendered arrival synchronously so the next step cannot read the old home.
        nativePosition.current = position;
        exitMotion.current = motion && step.native!.apartmentEntry
          ? { ...motion, apartmentEntry: step.native!.apartmentEntry } : motion;
        nativeAdvance.current = null;
        advanceStep(toy);
      } : null;
      if (!step.hold && !step.native?.awaitCompletion)
        timer = setTimeout(advanceStep, reduceMotion && plan.kind !== 'bowlEat' ? 600 : Math.max(0, stepDuration - elapsedMs));
    };
    const startPlan = (plan: RoomActivityPlan) => {
      if (plan.kind === 'bowlEat' && !meal.current) {
        meal.current = { bites: 0, total: plan.mealTotal!, remaining: Math.max(0, Math.min(100, 100 - latestFullness.current)) };
        setMealProgress({ bites: 0, total: plan.mealTotal! });
      }
      queuedPlan.current = null;
      exitMotion.current=undefined;
      if (plan.ambientPeriod && plan.ambientPeriod !== latestOptions.current.period) {
        const current = running.current;
        if (current) runStep(buildRoomReturn(latestOptions.current, current.plan, current.stepIndex,
          { x: petX.get(), y: petY.get() }), 0);
        else { running.current = null; setState(null); }
        return;
      }
      if (plan.objectStart) {
        objectX.set(plan.objectStart.x);
        objectY.set(plan.objectStart.y);
        objectRotation.set(0);
      }
      // Without a previous activity, a trail may have left the cat on a
      // support or beyond the local floor. Get to walkable floor first.
      const room = latestOptions.current, start = nativePosition.current;
      const world = liveWorld.current && (room.navigationWorld?.(liveWorld.current) ?? liveWorld.current);
      if (!running.current && start && world && room.nativeStepCompletion && room.apartmentRoute
        && plan.kind !== 'returnHome' && !plan.steps[0]?.enteringRoom) {
        const native = start[1] > FLOOR_Y + .01 ? trailDismount(start, world, room.homeRoomId, plan.kind === 'bowlEat' ? plan.targetInstanceId : undefined)
          : !plan.destination && room.homeRoomId && !isFree(start, world)
            ? room.apartmentRoute(room.homeRoomId, start, { kind: plan.kind, instanceId: plan.targetInstanceId })
            : undefined;
        if (native) {
          const exit = { trailExit: true, native, position: catScreenPoint(native.path.at(-1)!, world),
            animation: native.jump ? 'jumpOff' as const : 'walk' as const, mood: 'idle' as const,
            durationMs: native.duration * 1000, moveMs: native.duration * 1000 };
          plan = { ...plan, steps: [exit, ...plan.steps] };
        }
      }
      runStep(plan, 0);
    };
    const planActivity = (room: RoomActivityOptions, kind?: RoomActivityKind, instanceId?: string, spark?: Vec3) => {
      if (spark) {
        sparkCaught.set(0);
        return reduceMotion ? null : buildSparkChase(room, spark, sparkTurn.current % 2 === 1);
      }
      const mealBudget = kind === 'bowlEat' ? meal.current ?? { bites: 0, total: roomMealBiteCount(latestFullness.current) } : undefined;
      const plan = buildRoomActivity({ ...room, napTurn: napTurn.current, playTurn: playTurn.current }, turn.current++, kind, instanceId, mealBudget);
      if (plan?.steps.some(step => step.spontaneous)) playTurn.current++;
      if (plan?.steps.some(step => step.animation === 'curlSleep')) {
        const current = running.current, step = current?.plan.steps[current.stepIndex];
        const repeating = current?.plan.kind === plan.kind && current.plan.targetInstanceId === plan.targetInstanceId
          && (step?.animation === 'curlSleep' || step?.animation === 'curlUp' && !step.reverse);
        if (!repeating) napTurn.current++;
      }
      return plan;
    };
    const startIdle = () => {
      if (reduceMotion || !roomVisible) return;
      const plan = planActivity(latestOptions.current);
      if (plan) startPlan({ ...plan, userRequested: false });
      else scheduleIdle(latestOptions.current);
    };
    const current = running.current;
    if (!active || !roomVisible && !pendingEntry && !current && !queuedPlan.current
      && !(request && request.id !== handledRequest.current)) {
      // Cleanup stops travel and timers. Preserve the current pose so focus
      // can resume with a visible journey home, including getting off a sofa.
      return;
    }
    if (!enabled) {
      running.current = null;
      queuedPlan.current = null;
      pendingCommand.current = null;
      afterLanding.current = null;
      if (!preservePositionWhenDisabled) { petX.set(home.x); petY.set(home.y); }
      scale.set(1); facing.set(1);
      if (request) handledRequest.current = request.id;
      timer = setTimeout(() => { setState(null); setBlockedActivity(null); }, 0);
    } else {
      const entry = options.entry && handledEntry.current !== options.entry.id ? buildRoomEntry(options) : null;
      if (entry) {
        // The command is dispatched by the stage after this effect. Avoid
        // starting a trip home in the single render before it arrives.
        if (options.awaitingEntryCommand && (!request || request.id === handledRequest.current)) return stopScheduler;
        const entryPoint = options.apartmentRoute ? options.entry!.motion?.apartmentEntry ?? liveWorld.current?.home : undefined;
        setBlockedActivity(null);
        handledEntry.current = options.entry!.id;
        if (request && request.id !== handledRequest.current && !reduceMotion && options.nativeStepCompletion!==false
          && request.kind!=='returnHome' && request.kind!=='stop') {
          const edgeOptions=liveWorld.current ? {...options,nativeWorld:{...liveWorld.current,
            home:entryPoint ?? nativeRoomEdge(liveWorld.current,options.entry!.direction===1?-1:1)}} : options;
          const task=planActivity({ ...edgeOptions, groupSeat: request.groupSeat },request.kind,request.instanceId,request.spark);
          if(task && isCatWalk(task.steps[0]?.animation)) {
            handledRequest.current=request.id;pendingCommand.current=null;
            startPlan({...task,userRequested:!request.ambientPeriod,ambientPeriod:request.ambientPeriod,
              steps:task.steps.map((step,index)=>index?step:{...step,enteringRoom:true,
                entryPoint, travelDirection:options.entry!.direction,entryMotion:options.entry!.motion})});
            return stopScheduler;
          }
        }
        if (request && request.id !== handledRequest.current) {
          handledRequest.current = request.id;
          pendingCommand.current = request;
        }
        startPlan(entry);
        return stopScheduler;
      }
      const newRequest = request && request.id !== handledRequest.current ? request : null;
      if (newRequest) {
        handledRequest.current = newRequest.id;
        queuedPlan.current = null;
        failureReported.current = false;
      }
      const position = options.nativeStepCompletion && nativePosition.current && liveWorld.current
        ? catScreenPoint(nativePosition.current, liveWorld.current) : { x: petX.get(), y: petY.get() };
      const returning = current ? buildRoomReturn(options, current.plan, current.stepIndex, position) : null;
      const sofaCommand = newRequest?.kind === "sofaSit" || newRequest?.kind === "sofaSleep";
      let commandOptions: RoomActivityOptions = options;
      if (newRequest && liveWorld.current) {
        const world = options.navigationWorld?.(liveWorld.current) ?? liveWorld.current;
        const contact = options.nativeStepCompletion && options.apartmentRoute && !current && nativePosition.current;
        // Check target availability from valid floor. The actual approach
        // is solved from the reported landing when that step begins.
        const origin = contact || catFloorPoint(position, world);
        const home = contact && (origin[1] > FLOOR_Y + .01 || !isFree(origin, world)) ? world.home : origin;
        commandOptions = { ...options, nativeWorld: { ...world, home } };
      }
      let next = newRequest && (!newRequest.ambientPeriod || newRequest.ambientPeriod === options.period)
        && newRequest.kind !== "returnHome" && newRequest.kind !== "stop"
        ? planActivity({ ...commandOptions, groupSeat: newRequest.groupSeat }, newRequest.kind,
            newRequest.instanceId ?? (sofaCommand ? current?.plan.targetInstanceId : undefined), newRequest.spark) : null;
      // Let the ball get clear of the paws. The subsequent approach is
      // solved from its actual position and follows later physics reports.
      if (next?.kind === 'toyPlay' && newRequest?.impulse && !reduceMotion) {
        next = { ...next, objectStart: undefined, steps: [
          { position, mood: 'playBall', animation: 'idle', durationMs: 260,
            ballPush: { id: newRequest.id, impulse: newRequest.impulse } },
          ...next.steps.map(step => step.toyBeat === 'firstSwat' ? { ...step, catchBall: true } : step),
        ] };
      }
      if (next) next = { ...next, userRequested: !newRequest?.ambientPeriod };
      // A cupboard/chair exit can land inside its coarse floor bounds. Keep
      // the detailed collision geometry for the next journey in this room.
      if (next && current?.plan.steps[current.stepIndex].kitchenNavigation)
        next = { ...next, steps: next.steps.map(step => ({ ...step, kitchenNavigation: true })) };
      if (next && newRequest?.ambientPeriod) next = { ...next, ambientPeriod: newRequest.ambientPeriod };
      // A refresh can cancel the start timer after a command was accepted.
      // Start that queued plan before considering the previous activity.
      if (!newRequest && queuedPlan.current) {
        const queued = queuedPlan.current;
        timer = setTimeout(() => startPlan(queued), 0);
      } else if (current && !newRequest && (liveWorld.current || current.plan.kind === 'bowlEat') && (continuing || resumingRoom || resumingActivity)) {
        const step = current.plan.steps[current.stepIndex];
        const target = liveWorld.current?.objects.find(o => o.instanceId === current.plan.targetInstanceId);
        if ((liveWorld.current && !target && current.plan.targetInstanceId && current.plan.kind !== 'returnHome'
          || current.plan.kind === 'fridgeInvestigate' && !target?.fridgeOpen
          || (current.plan.kind === 'drawerHide' || current.plan.kind === 'cupboardHide') && !target?.opened) && returning) {
          timer = setTimeout(() => runStep(returning, 0), 0);
        } else if (step.mood === 'eating' && target && step.native?.targetPosition
          && pathLength([target.position, step.native.targetPosition]) > .05) {
          const relocatedMeal = planActivity(options, 'bowlEat', target.instanceId);
          if (relocatedMeal) timer = setTimeout(() => startPlan(relocatedMeal), 0);
        } else {
          const replanWalk = isCatWalk(step.animation) && !step.native?.apartment && !step.native?.legs?.length && step.native?.brushSide === undefined;
          const useClock = wasHiddenActivity || (reduceMotion && current.plan.kind === 'bowlEat');
          let elapsed = Math.max(0, (Date.now() - current.startedAt) / 1000);
          if (!useClock && replanWalk) elapsed = 0;
          else if (!useClock && options.nativeStepCompletion) elapsed = nativeElapsed.current;
          runStep(current.plan, current.stepIndex, elapsed, Boolean(replanWalk));
        }
      } else if (newRequest?.kind === "stop") {
        const exit = current ? buildRoomExit(options, current.plan, current.stepIndex, position) : { kind: "returnHome" as const, steps: [] };
        timer = setTimeout(() => startPlan({ ...exit, stopForEditing: true }), 0);
      } else if (next) {
        const entering=current?.plan.steps[current.stepIndex];
        if(entering?.enteringRoom && !reduceMotion && options.nativeStepCompletion!==false && isCatWalk(next.steps[0]?.animation)) {
          next={...next,steps:next.steps.map((step,index)=>index?step:{...step,enteringRoom:true,
            entryFromCurrent:true,travelDirection:entering.travelDirection,entryMotion:options.entry?.motion})};
        }
        const plan = next.sofaApproach && next.steps[1]?.animation === 'jumpOn'
          ? routeToSofa({ ...options,nativeWorld:liveWorld.current ?? undefined }, next, position, current,nativePosition.current ?? undefined)
          : current ? { ...next, steps: [...buildRoomExit(options, current.plan, current.stepIndex, position).steps, ...next.steps] } : next;
        queuedPlan.current = plan;
        timer = setTimeout(() => startPlan(plan), 0);
      } else if (returning) {
        timer = setTimeout(() => runStep(returning, 0), 0);
      } else {
        const idle = options.apartmentRoute && options.nativeStepCompletion && nativePosition.current ? position : home;
        petX.set(idle.x); petY.set(idle.y); scale.set(1); facing.set(1);
        scheduleIdle(options);
      }
    }
    return () => {
      stopScheduler();
      for (const value of [petX, petY, scale, objectX, objectY, objectRotation]) cancelAnimation(value);
    };
  }, [sparkCaught, releaseSofaBall, awardMealBites, cancelMeal, screenActive, enabled, facing, navigationVersion, objectRotation, objectX, objectY, options, petX, petY, preservePositionWhenDisabled, reduceMotion, request, roomVisible, scale]);
  return { activity, mealProgress: screenActive && activity?.plan.kind === 'bowlEat'
    && activity.plan.steps[activity.stepIndex].mood === 'eating' ? mealProgress : null,
    nativePosition, interruptHere, sparkCaught, commandAttention, blockedActivity, clearBlockedActivity, scale, facing, objectX, objectY, objectRotation, chaseSpark, swipeBall, startActivity, returnHome, stopActivity, updateNativeHeight, updateObjectPosition, completeNativeStep, releaseSofaBall };
}
