import { unprojectApartmentFloor } from "@/utils/native-room-camera";
import { apartmentRoute } from '@/utils/apartment-route';
import { apartmentOffset, translated } from '@/utils/apartment-world';
import type { CatSeating } from '@/components/pet/household-menu';
import { homeRoomName } from '@/utils/home-room-names';
import { FurnitureFinish } from '@/components/pet/FurnitureFinish';
import type { SofaBallRoll } from '@/utils/sofa-ball-roll';
import { isOpenableDecorationId, isDecorationOpen, itemInteraction } from '@/constants/item-interactions';
import { setSpotlightAim } from '@/utils/native-spotlight-aim';
import { ROOM_COMMANDS, getRoomCommands, roomCommandLabel } from "@/constants/room-commands";
import { CAT_FACES, resolveCatSkinId } from "@/constants/cat-skins";
import { FLOOR_Y, ballSwipeImpulse, isFree, sharedSofaSeat, projectWorld, unprojectFloor, nativeObjectPlacementOffset, nativeRoomEdge, type Vec3 } from "@/utils/native-room-world";
import { roomItemAnchor } from '@/utils/room-item-placement';
import { DEFAULT_HOME_ROOM_ID, HOME_ROOM_ICONS, isRoomDoor } from "@/constants/home-rooms";
import { roomOffsetToPoint, type GroupSeat, type RoomActivityKind } from "@/utils/room-activities";
import { useRoomActivity, type BlockedRoomActivity } from "@/hooks/use-room-activity";
import { isFridgeDecorationId, isCurtainDecorationId, isPoweredDecorationId, isWallSpotlightDecorationId, normalizeSpotlightAngle, normalizeSpotlightSwivel } from "@/constants/decoration-motion";
import { DecorationSpriteImage } from "@/components/pet/DecorationSpriteImage";
import type { RoomItemMenuAction } from "@/components/pet/RoomActionMenu";
import { ToySpriteImage } from "@/components/pet/ToySpriteImage";
import { getCatBedSource } from "@/constants/cat-beds";
import type { CatToyId } from "@/constants/cat-toys";
import { getPlacedDecorationDragSize, getPlacedDecorationSpriteId, getPlacedDecorationWallFlipped } from "@/constants/decoration-variants";
import { roomObjectScale } from "@/constants/room-scale";
import type { RoomLayerItem } from "@/types/game";
import { moderateScale } from "@/utils/scale";
import { getRoomObjectDepthAnchor } from "@/utils/room-depth";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDerivedValue } from "react-native-reanimated";
import { Image, View, type GestureResponderEvent } from "react-native";
import { roomItemId, type PetStageProps, type useStageRoom } from '@/hooks/use-stage-room';
import type { useStagePlacement } from '@/hooks/use-stage-editor';

export function useStageCat(props: PetStageProps,
  stage: ReturnType<typeof useStageRoom>,
  layout: ReturnType<typeof useStagePlacement>) {
  const {
    onCommitRoomEdit, decorationEntry, onDecorationEntryConsumed, homeRoomId = DEFAULT_HOME_ROOM_ID,
    onVisitHomeRoom, roomVisible = true, roomEntry, sceneSlide, onSendCatToRoom, roomCommand, onRoomCommandAccepted,
    stats, roomPetOffset, bedId, roomBedOffset, placedToys, ownedToyIds, lastInteractionAt,
    onRoomInteraction, onRoomActivityChange, onFeed, onRoomActivityCompleted,
    compact = false, onPlacedToyOffsetChange, onPlacedDecorationOffsetChange,
  } = props;
  const {
    roomActivityBlocked,
    usesNativeCat, graphicsMode, nativeRendering, nativeHitPositions, setNativeHitPositions, catPresent,
    reduceMotion, topDown, viewport, roomPlacedDecorations, decorationsById, toysById, decorating, getSceneStatus,
    setDecorating, setWaitingToDecorate, setEditorTab, setSelectedMoveItem, setPlacementFeedback,
    setGroupIds, setOverlapChoices, setTapToMove, setEditNotice, setRotationOrigin,
    setSpotlightPreview, setRotationPreview, displayWidth, ballHit, bindBallSwipe, careView, petSceneX, petSceneY,
    hungry, asleep, period,
  } = stage;
  const { nativeWorld } = layout;
  const apartment = nativeRendering ? props.apartmentStore : undefined;

  const nextAction = roomCommand?.nextAction;
  const awaitingEntryCommand = !!roomEntry?.motion?.apartmentEntry && !!roomCommand && !nextAction;
  const activityOptions = useMemo(() => ({
    nativeWorld, nativeStepCompletion: nativeRendering,
    homeRoomId, entry: roomEntry, awaitingEntryCommand,
    navigationWorld: apartment ? (world: typeof nativeWorld) => apartment.navigationWorld(homeRoomId, world) : undefined,
    apartmentRoute: apartment ? (to: typeof homeRoomId, start: Vec3, action = nextAction) => {
      return apartmentRoute(apartment.navigationWorlds(), homeRoomId, to, start, action, apartment.read().rooms[to]?.activity);
    } : undefined,
    width: viewport.width, height: viewport.height, petSize: displayWidth,
    sizeScale: roomObjectScale(viewport.width),
    homeOffset: roomPetOffset ?? { x: 0, y: 0.12 },
    decorations: roomPlacedDecorations,
    toys: placedToys ?? [], ownedToyIds: ownedToyIds ?? [],
    bedId, bedOffset: roomBedOffset, hungry, asleep, period,
  }), [apartment, nextAction, awaitingEntryCommand, bedId, roomBedOffset, nativeRendering, homeRoomId, roomEntry, nativeWorld, displayWidth, ownedToyIds, placedToys, asleep, hungry, period, roomPetOffset, roomPlacedDecorations, viewport.height, viewport.width]);
  const entryPosition = useMemo(() => roomEntry ? apartment ? roomEntry.motion?.apartmentEntry ?? nativeWorld.home : nativeRoomEdge(nativeWorld, roomEntry.direction === 1 ? -1 : 1) : undefined, [apartment, nativeWorld, roomEntry]);
  const handleReadyToDecorate = useCallback(() => {
    setWaitingToDecorate(false);
    const status = getSceneStatus();
    if (status.roomVisible) setDecorating(true);
  }, [setWaitingToDecorate, setDecorating, getSceneStatus]);
  const blockedActivityHandler = useRef<((failure: BlockedRoomActivity) => void) | null>(null);
  const bindBlockedActivity = useCallback((handler: (failure: BlockedRoomActivity) => void) => {
    blockedActivityHandler.current = handler;
  }, []);
  const saveReleasedBall = useCallback((roll: SofaBallRoll) => {
    const ball = nativeWorld.objects.find(item => item.instanceId === roll.ballId);
    if (!roomVisible || decorating || !catPresent || !ball || ball.supportId !== roll.sofaId
      || ball.min.some((v,i) => Math.abs((v+ball.max[i])/2-roll.start[i]) > .001)) return false;
    const offset = nativeObjectPlacementOffset(nativeWorld,ball,roll.end);
    return onCommitRoomEdit?.([{ instanceId: ball.instanceId, offset, support: undefined }]) ?? false;
  }, [nativeWorld,roomVisible,decorating,catPresent,onCommitRoomEdit]);
  const { nativePosition, interruptHere, activity: roomActivity, mealProgress, sparkCaught, commandAttention, blockedActivity, clearBlockedActivity, scale: activityScale, facing: activityFacing,
    objectX, objectY, chaseSpark, swipeBall, startActivity, returnHome, stopActivity, updateNativeHeight, updateObjectPosition, completeNativeStep, releaseSofaBall } = useRoomActivity(activityOptions, stats.hunger,
    compact && usesNativeCat && graphicsMode !== "loading" && catPresent && !decorating && !roomActivityBlocked,
    lastInteractionAt, petSceneX, petSceneY, (instanceId, motion) => {
      const door = roomPlacedDecorations.find(item => item.instanceId === instanceId);
      if (door?.doorDestination) {
        if(onSendCatToRoom)onSendCatToRoom(door.doorDestination,undefined,motion);
        else onVisitHomeRoom?.(door.doorDestination);
      }
    }, onFeed, onSendCatToRoom, roomVisible || (!!apartment && catPresent), decorating || !!apartment, handleReadyToDecorate, onRoomActivityCompleted,
    failure => blockedActivityHandler.current?.(failure), saveReleasedBall);
  // Activity actions capture the current visibility/travel guards. Menus only
  // need their latest implementation when pressed, not a rebuild on navigation.
  const menuActivity = useRef({ startActivity, returnHome });
  useLayoutEffect(() => { menuActivity.current = { startActivity, returnHome }; }, [startActivity, returnHome]);
  const startMenuActivity = useCallback<typeof startActivity>((...args) => menuActivity.current.startActivity(...args), []);
  const returnFromMenuActivity = useCallback(() => menuActivity.current.returnHome(), []);
  // Release the promised cushion once the cat leaves it, unless the next
  // command has already promised it another one.
  const household = apartment?.household;
  const sofaId = roomActivity?.plan.kind === 'sofaSit' ? roomActivity.plan.targetInstanceId : undefined;
  useEffect(() => {
    if (!household || !sofaId) return;
    const seat = household.catSeat();
    return () => { if (household.catSeat() === seat) household.reserveCat(); };
  }, [household, sofaId]);
  const sofaApproach = roomActivity?.plan.steps[roomActivity.stepIndex]?.sofaApproach;
  const handledRoomCommand = useRef(0);
  useEffect(() => {
    if (!roomCommand || handledRoomCommand.current === roomCommand.id || !compact || !usesNativeCat || !catPresent
      || decorating || roomActivityBlocked || graphicsMode === 'loading'
      || viewport.width <= displayWidth || viewport.height <= displayWidth) return;
    handledRoomCommand.current = roomCommand.id;
    startActivity(roomCommand.kind, roomCommand.instanceId, roomCommand.interactionAt, roomCommand.ambientPeriod, roomCommand.groupSeat);
    onRoomCommandAccepted?.(roomCommand.id);
  }, [catPresent, compact, decorating, displayWidth, graphicsMode, onRoomCommandAccepted,
    roomActivityBlocked, roomCommand, startActivity, usesNativeCat, viewport.height, viewport.width]);
  useEffect(() => {
    if (!decorationEntry || decorationEntry.roomId !== homeRoomId || !roomVisible) return;
    // Consume a one-shot navigation command and synchronize the native activity exit.
    setGroupIds([]);
    setOverlapChoices([]);
    setEditNotice(undefined);
    setTapToMove(false);
    setRotationOrigin(undefined);
    setSelectedMoveItem(decorationEntry.item ?? null);
    setEditorTab(null);
    setPlacementFeedback(undefined);
    setRotationPreview(null);
    setSpotlightPreview(null);
    if (roomActivity) {
      setWaitingToDecorate(true);
      stopActivity();
    } else {
      setDecorating(true);
    }
    onDecorationEntryConsumed?.();
  }, [decorationEntry, homeRoomId, roomVisible, roomActivity, stopActivity, onDecorationEntryConsumed, setDecorating, setSelectedMoveItem, setEditorTab, setPlacementFeedback, setRotationPreview, setSpotlightPreview, setWaitingToDecorate,
    setGroupIds, setOverlapChoices, setTapToMove, setEditNotice, setRotationOrigin]);
  const sofaGroundY = sofaApproach ? roomPlacedDecorations
    .filter(item => /^sofa[AB]$/.test(getPlacedDecorationSpriteId(item)))
    .map(item => {
      const size = getPlacedDecorationDragSize(item) * roomObjectScale(viewport.width);
      const center = roomOffsetToPoint(item.offset, viewport.width, viewport.height, size);
      return { ground: center.y + size * getRoomObjectDepthAnchor(getPlacedDecorationSpriteId(item)),
        distance: Math.hypot(center.x - sofaApproach.x, center.y + size * .4 - displayWidth * .31 - sofaApproach.y) };
    }).sort((a,b) => a.distance-b.distance)[0]?.ground : undefined;
  const catDepthY = useDerivedValue(() => Math.max(petSceneY.get() + displayWidth * .30 * activityScale.get(),
    sofaGroundY === undefined ? -Infinity : sofaGroundY + .5));
  useEffect(() => {
    onRoomActivityChange?.(Boolean(roomActivity), returnHome);
  }, [onRoomActivityChange, roomActivity, returnHome]);
  const handleRoomTouch = useCallback(() => {
    if (!catPresent || roomActivity?.plan.kind === "roomTravel") return;
    returnHome();
    if (roomActivity?.plan.kind === "returnHome") return;
    onRoomInteraction?.();
  }, [catPresent, onRoomInteraction, returnHome, roomActivity]);
  const handleFloorTap = useCallback(({ nativeEvent }: GestureResponderEvent) => {
    // The pressable is inside the pan/pinch transform. Location is already
    // in the unscaled room, with the origin at its top left.
    if (!roomActivityBlocked && !decorating && !sceneSlide && !reduceMotion && roomVisible && catPresent
      && !asleep && (!roomActivity || roomActivity.plan.kind === 'wander')) {
      const focus = careView.get();
      const spark = topDown ? unprojectApartmentFloor(nativeEvent.locationX, nativeEvent.locationY,
        focus, viewport.width, viewport.height, true) : unprojectFloor({
        x: (nativeEvent.locationX - viewport.width / 2 - focus.x) / focus.scale,
        y: (nativeEvent.locationY - viewport.height / 2 - focus.y) / focus.scale,
      }, FLOOR_Y, viewport.width);
      if (isFree(spark, { ...nativeWorld, radius: .15 * nativeWorld.catScale })) {
        const at = onRoomInteraction?.();
        chaseSpark(spark, typeof at === 'number' ? at : undefined);
        return;
      }
    }
    handleRoomTouch();
  }, [asleep, careView, catPresent, chaseSpark, decorating, handleRoomTouch, nativeWorld, onRoomInteraction,
    reduceMotion, roomActivity, roomActivityBlocked, roomVisible, sceneSlide, topDown, viewport]);
  const playingId = roomActivity?.plan.targetInstanceId;
  const activeBall = roomActivity?.plan.kind === 'toyPlay' && !decorating && !sceneSlide && roomVisible && catPresent
    && nativeRendering && !reduceMotion && !roomActivityBlocked && !asleep && !roomActivity.plan.steps[roomActivity.stepIndex].native?.blocked
    ? nativeWorld.objects.find(o => o.instanceId === playingId && o.movable && !o.supportId && /^toy-(orange|blue|pink)Ball$/.test(o.modelId))
    : undefined;
  useEffect(() => {
    const hit = activeBall && nativeHitPositions[activeBall.instanceId];
    const point = activeBall && (hit ? topDown
      ? projectWorld(unprojectFloor(hit, activeBall.position[1], viewport.width), viewport.width, true)
      : hit : roomItemAnchor(activeBall, viewport.width, topDown));
    ballHit.set(activeBall && point ? { id: activeBall.instanceId, x: point.x, y: point.y } : undefined);
  }, [activeBall, ballHit, nativeHitPositions, topDown, viewport.width]);
  useEffect(() => {
    bindBallSwipe((id, dx, dy, speed) => {
      if (id !== activeBall?.instanceId) return;
      const impulse = ballSwipeImpulse(dx, dy, speed);
      if (!impulse) return;
      const at = onRoomInteraction?.();
      swipeBall(id, impulse, typeof at === 'number' ? at : undefined);
    });
    return () => bindBallSwipe();
  }, [activeBall, onRoomInteraction, swipeBall, bindBallSwipe]);
  const handleNativeObjectPosition = useCallback((id: string, point: { x: number; y: number }, center?: Vec3, settled?: boolean) => {
    if (center) updateObjectPosition?.(id, center);
    setNativeHitPositions(current => current[id]?.x === point.x && current[id]?.y === point.y
      ? current : { ...current, [id]: point });
    if (id === playingId) { objectX.set(point.x); objectY.set(point.y); }
    const status = getSceneStatus();
    if (settled && center && status.roomVisible && !status.decorating) {
      const object = nativeWorld.objects.find(entry => entry.instanceId === id);
      const toy = toysById.get(id);
      const decoration = decorationsById.get(id);
      const placed = toy ?? decoration;
      if (object?.movable && placed) {
        const offset = nativeObjectPlacementOffset(nativeWorld, object, center);
        if (Math.hypot(offset.x - placed.offset.x, offset.y - placed.offset.y) > .001) {
          if (toy) onPlacedToyOffsetChange?.(id, offset);
          else onPlacedDecorationOffsetChange?.(id, offset);
        }
      }
    }
  }, [updateObjectPosition, setNativeHitPositions, playingId, getSceneStatus, objectX, objectY, nativeWorld, toysById, decorationsById, onPlacedToyOffsetChange, onPlacedDecorationOffsetChange]);

  return {
    activityOptions, nativePosition, entryPosition, bindBlockedActivity, roomActivity, clearBlockedActivity, blockedActivity,
    mealProgress, activityScale, activityFacing, sparkCaught, commandAttention, stopActivity, objectX, objectY,
    completeNativeStep, releaseSofaBall, updateNativeHeight, startMenuActivity, returnFromMenuActivity, catDepthY,
    handleRoomTouch, handleFloorTap, interruptHere, playingId, activeBall, handleNativeObjectPosition,
  };
}

export function useStageCommands(props: PetStageProps,
  stage: ReturnType<typeof useStageRoom>,
  layout: ReturnType<typeof useStagePlacement>,
  cat: ReturnType<typeof useStageCat>) {
  const {
    homeRoomId = DEFAULT_HOME_ROOM_ID, homeRoomNames, onRequestRoomCommand, bedId, roomActivityBlocked = false, onRoomInteraction,
    onFeed, onRoomActivityFailure, onTogglePlacedDecorationPower, onTogglePlacedCurtain, onTogglePlacedFridge,
    onTogglePlacedDecorationOpen, onFlipPlacedFridgeHinge, onAimPlacedSpotlight,
  } = props;
  const {
    t, catPresent, clearRoomPreview, spotlightAim, viewport, roomPlacedDecorations, decorationsById, layerOrder,
    apartmentStore, decorating, setDecorating, setWaitingToDecorate, setEditorTab, setSelectedMoveItem, setPlacementFeedback,
    setSpotlightPreview, setRotationPreview, displayWidth, canFeed, canSendCatToRoom,
  } = stage;
  const { nativeWorld } = layout;
  const {
    bindBlockedActivity, roomActivity, clearBlockedActivity, blockedActivity, stopActivity, startMenuActivity,
    returnFromMenuActivity,
  } = cat;

  const roomCommands = useMemo(() => {
    const byItem = new Map<RoomLayerItem, ReturnType<typeof getRoomCommands>>();
    const targets = new Map<RoomActivityKind, RoomLayerItem>();
    if (!decorating && (catPresent || onRequestRoomCommand) && viewport.width > displayWidth && viewport.height > displayWidth) {
      for (const item of layerOrder) {
        const commands = getRoomCommands(item, bedId);
        byItem.set(item, commands);
        for (const { kind } of commands) if (!targets.has(kind)) targets.set(kind, item);
      }
    }
    return { byItem, targets };
  }, [decorating, catPresent, onRequestRoomCommand, viewport.width, viewport.height, displayWidth, layerOrder, bedId]);

  const [pendingCloseId, setPendingCloseId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingCloseId || roomActivity) return;
    const timer = setTimeout(() => {
      setPendingCloseId(null);
      const placed = decorationsById.get(pendingCloseId);
      if (placed && isDecorationOpen(placed)) onTogglePlacedDecorationOpen?.(pendingCloseId);
    }, 0);
    return () => clearTimeout(timer);
  }, [pendingCloseId, roomActivity, decorationsById, onTogglePlacedDecorationOpen]);

  const toggleItemOpen = useCallback((instanceId: string) => {
    const placed = decorationsById.get(instanceId);
    if (placed && isDecorationOpen(placed) && roomActivity?.plan.targetInstanceId === instanceId
      && (roomActivity.plan.kind === 'drawerHide' || roomActivity.plan.kind === 'cupboardHide' || roomActivity.plan.kind === 'returnHome')) {
      setPendingCloseId(instanceId);
      returnFromMenuActivity();
    } else onTogglePlacedDecorationOpen?.(instanceId);
  }, [decorationsById, roomActivity, returnFromMenuActivity, onTogglePlacedDecorationOpen]);

  const startRoomCommand = useCallback((kind: RoomActivityKind, instanceId?: string, groupSeat?: GroupSeat) => {
    clearBlockedActivity();
    const hide = kind === 'drawerHide' || kind === 'cupboardHide';
    if (hide || kind === 'doorTravel') {
      const item = instanceId === undefined ? undefined : decorationsById.get(instanceId);
      if (hide) {
        if (!item || !onTogglePlacedDecorationOpen) return;
        setPendingCloseId(null);
      }
      if (item && !isDecorationOpen(item)) onTogglePlacedDecorationOpen?.(item.instanceId);
    }
    if (kind === 'fridgeInvestigate') {
      const fridge = roomPlacedDecorations.find(item => isFridgeDecorationId(item.decorationId)
        && (!instanceId || item.instanceId === instanceId));
      if (!fridge || !onTogglePlacedFridge) return;
      instanceId = fridge.instanceId;
      if (fridge.fridgeOpen !== true) onTogglePlacedFridge(instanceId, 'full');
    }
    const interactionAt = onRoomInteraction?.();
    if (onRequestRoomCommand) onRequestRoomCommand(homeRoomId, kind, instanceId, interactionAt ?? undefined, groupSeat);
    else startMenuActivity(kind, instanceId, interactionAt ?? undefined, undefined, groupSeat);
    // Promise the cushion already now. The cat may have to cross the apartment first.
    apartmentStore?.household.reserveCat(groupSeat && translated(groupSeat.seatPosition, apartmentOffset(homeRoomId)));
  }, [apartmentStore, clearBlockedActivity, homeRoomId, onRequestRoomCommand, roomPlacedDecorations, decorationsById, onTogglePlacedFridge, onTogglePlacedDecorationOpen, onRoomInteraction, startMenuActivity]);

  const describeCommand = useCallback((
    { kind, icon, section }: typeof ROOM_COMMANDS[number], target: RoomLayerItem, fromCat: boolean,
  ) => {
    const id = roomItemId(target);
    const label = roomCommandLabel(kind, target.kind === "decoration" ? target.decorationId : undefined);
    const disabled = roomActivityBlocked
      || (kind === "cupboardHide" && !nativeWorld.objects.find(object => object.instanceId === id)?.cupboardFits)
      || ((kind === "drawerHide" || kind === "cupboardHide") && !onTogglePlacedDecorationOpen)
      || (kind === "fridgeInvestigate" && !onTogglePlacedFridge)
      || (kind === "bowlEat" && (!onFeed || !canFeed || roomActivity?.plan.kind === "bowlEat"));
    // The cat menu can choose another reachable bowl or seat. Tapping furniture always pins its ID.
    const needsTarget = target.kind === "decoration" &&
      (kind === "fridgeInvestigate" || kind === "drawerHide" || kind === "cupboardHide" || kind === "investigate");
    return {
      label: t(`home.catCommands.${label}`), icon, disabled,
      ...(fromCat && { section }),
      instanceId: !fromCat || needsTarget ? id : undefined,
    };
  }, [roomActivityBlocked, nativeWorld, onTogglePlacedDecorationOpen, onTogglePlacedFridge, onFeed,
    canFeed, roomActivity?.plan.kind, t]);

  const catPortrait = useMemo(() => ({
    label: t('home.residents.cat'), tone: 'sky' as const, faces: [CAT_FACES[resolveCatSkinId(props.catSkinId)]],
  }), [props.catSkinId, t]);
  const canSit = useCallback((item: RoomLayerItem | undefined) =>
    !!item && !!roomCommands.byItem.get(item)?.some(command => command.kind === 'sofaSit'), [roomCommands]);
  // Settle beside whoever is already sitting there. When the sofa is full,
  // hop onto another free seat in the room.
  const seatCat = useCallback((id: string, screenId?: string) => {
    const offset = apartmentOffset(homeRoomId);
    const taken = (apartmentStore?.household.current?.seats() ?? []).map(p => translated(p, offset, -1));
    const free = (point?: Vec3) => !!point && taken.every(p => Math.hypot(p[0] - point[0], p[2] - point[2]) > .5);
    const seat = sharedSofaSeat(nativeWorld, id, screenId, taken);
    const target = nativeWorld.objects.find(object => object.instanceId === id);
    if (seat || !target?.seat || free(target.seat)) return startRoomCommand('sofaSit', id, seat);
    for (const item of layerOrder) {
      const other = roomItemId(item);
      if (other === id || !canSit(item)) continue;
      const place = sharedSofaSeat(nativeWorld, other, undefined, taken);
      if (place || free(nativeWorld.objects.find(object => object.instanceId === other)?.seat)) return startRoomCommand('sofaSit', other, place);
    }
    startRoomCommand('sofaSit', id);
  }, [apartmentStore, canSit, homeRoomId, layerOrder, nativeWorld, startRoomCommand]);
  const catSeating = useMemo<CatSeating>(() => ({
    join(sofaId, screenId) {
      if (roomActivityBlocked || !canSit(layerOrder.find(entry => roomItemId(entry) === sofaId))) return;
      return { ...catPortrait, onPress: () => seatCat(sofaId, screenId) };
    },
    // A cat in the middle of a small sofa moves over for the next person.
    makeRoom(id) {
      const plan = roomActivity?.plan;
      if (roomActivityBlocked || plan?.targetInstanceId !== id || (plan.kind !== 'sofaSit' && plan.kind !== 'sofaSleep')) return;
      const seat = sharedSofaSeat(nativeWorld, id), cushion = nativeWorld.objects.find(object => object.instanceId === id)?.seat;
      const at = plan.steps[roomActivity!.stepIndex]?.seatPosition ?? cushion;
      if (seat && at && cushion && Math.hypot(seat.seatPosition[0] - cushion[0], seat.seatPosition[2] - cushion[2]) > .05
        && Math.hypot(at[0] - cushion[0], at[2] - cushion[2]) < .05) seatCat(id);
    },
  }), [canSit, catPortrait, layerOrder, nativeWorld, roomActivity, roomActivityBlocked, seatCat]);
  const buildRoomItemMenuActions = useCallback(
    (item: RoomLayerItem, commands: ReturnType<typeof getRoomCommands> = []) => {
      const actions: RoomItemMenuAction[] = [];
      for (const command of commands) {
        const { instanceId, ...action } = describeCommand(command, item, false);
        actions.push({ ...action, actor: catPortrait, catCommand: command.kind, onPress: () => command.kind === 'sofaSit' && instanceId
          ? seatCat(instanceId) : startRoomCommand(command.kind, instanceId) });
      }
      if (item.kind !== 'decoration') return actions;
      const { decorationId, instanceId } = item;
      const placed = decorationsById.get(instanceId);
      if (!placed) return actions;
      if (!decorating && isRoomDoor(decorationId) && canSendCatToRoom && (catPresent || onRequestRoomCommand) && placed.doorDestination) {
        const room = placed.doorDestination;
        actions.push({
          label: t('home.goToRoom', { room: homeRoomName(room, homeRoomNames, t) }), icon: HOME_ROOM_ICONS[room],
          actor: catPortrait, disabled: roomActivityBlocked, onPress: () => startRoomCommand('doorTravel', instanceId),
        });
      }
      if (isOpenableDecorationId(decorationId) && onTogglePlacedDecorationOpen) {
        const open = isDecorationOpen(placed);
        actions.push({
          label: t(open ? 'home.closeItem' : 'home.openItem', { name: t(`store.decorationName.${decorationId}`) }),
          icon: open ? 'arrow-right' : 'arrow-left',
          onPress: () => toggleItemOpen(instanceId),
        });
      }
      if (isFridgeDecorationId(decorationId) && onTogglePlacedFridge) {
        actions.push({
          label: t(placed.fridgeOpen ? "home.closeFridge" : "home.openFridge"),
          icon: placed.fridgeOpen ? "arrow-right" : "arrow-left",
          onPress: () => onTogglePlacedFridge(instanceId),
        });
        actions.push({
          label: t(placed.fridgeOpen === "ajar" ? "home.openFridge" : "home.openFridgeAjar"),
          icon: "arrow-left",
          onPress: () => onTogglePlacedFridge(instanceId, placed.fridgeOpen === "ajar" ? "full" : "ajar"),
        });
        if (decorating && onFlipPlacedFridgeHinge) {
          const side = placed.fridgeHingeSide ?? (placed.decorationId === 'kitchenFridge' ? 'right' : 'left');
          actions.push({ label: t(side === 'left' ? 'home.fridgeHingeRight' : 'home.fridgeHingeLeft'), icon: 'rotate',
            onPress: () => onFlipPlacedFridgeHinge(instanceId) });
        }
      }
      if (isCurtainDecorationId(decorationId) && onTogglePlacedCurtain) {
        actions.push({
          label: t(placed.curtainOpen === false ? "home.openCurtains" : "home.closeCurtains"),
          icon: placed.curtainOpen === false ? "arrow-left" : "arrow-right",
          onPress: () => onTogglePlacedCurtain(instanceId),
        });
      }
      if (decorating && isWallSpotlightDecorationId(decorationId) && onAimPlacedSpotlight) {
        actions.push({ label: t("home.aimSpotlight", { name: t(`store.decorationName.${decorationId}`) }), icon: "rotate",
          onPress: () => {
            clearRoomPreview();
            setPlacementFeedback(undefined);
            setSelectedMoveItem(item);
            setRotationPreview(null);
            const aim = { instanceId, angle: normalizeSpotlightAngle(placed.spotlightAngle), swivel: normalizeSpotlightSwivel(placed.spotlightSwivel) };
            setSpotlightAim(spotlightAim, aim);
            setSpotlightPreview(aim);
          },
        });
      }
      if (isPoweredDecorationId(decorationId) && onTogglePlacedDecorationPower) {
        let label = placed.poweredOn ? "home.turnOffDecoration" : "home.turnOnDecoration";
        if (placed.decorationId === "livingFireplaceCream") label = placed.poweredOn ? "home.extinguishFire" : "home.lightFire";
        else if (itemInteraction(placed.decorationId)?.power === "water") label = placed.poweredOn ? "home.stopWater" : "home.runWater";
        const power: RoomItemMenuAction = {
          label: t(label), icon: "power", onPress: () => onTogglePlacedDecorationPower(instanceId),
        };
        if (decorating) actions.unshift(power);
        else actions.push(power);
      }
      return actions;
    },
    [decorating, describeCommand, catPortrait, catPresent, homeRoomNames, canSendCatToRoom, onRequestRoomCommand,
      roomActivityBlocked, seatCat, startRoomCommand, onTogglePlacedDecorationPower, toggleItemOpen,
      onTogglePlacedCurtain, onTogglePlacedFridge, onTogglePlacedDecorationOpen, onFlipPlacedFridgeHinge,
      onAimPlacedSpotlight, spotlightAim, setSpotlightPreview, setRotationPreview, setPlacementFeedback,
      setSelectedMoveItem, clearRoomPreview, decorationsById, t],
  );

  const itemLabel = useCallback((item: RoomLayerItem) => {
    if (item.kind === "decoration" && isRoomDoor(item.decorationId)) {
      const door = decorationsById.get(item.instanceId);
      return door?.doorDestination ? t("home.doorToRoom", { room: homeRoomName(door.doorDestination, homeRoomNames, t) }) : t("home.chooseDoorDestination");
    }
    return t(item.kind === "bed" ? `store.bedName.${bedId}` : item.kind === "toy" ? `store.toyName.${item.toyId}` : `store.decorationName.${item.decorationId}`).replace(/\n/g, " ");
  }, [bedId, decorationsById, homeRoomNames, t]);
  const blockedItem = blockedActivity?.instanceId ? layerOrder.find(item =>
    roomItemId(item) === blockedActivity.instanceId) : undefined;
  const moveBlockedFurniture = useCallback((item?: RoomLayerItem) => {
    clearBlockedActivity();
    setSelectedMoveItem(item ?? blockedItem ?? null);
    setEditorTab(null);
    setPlacementFeedback(undefined);
    setRotationPreview(null);
    setSpotlightPreview(null);
    if (roomActivity) { setWaitingToDecorate(true); stopActivity(); }
    else setDecorating(true);
  }, [blockedItem, clearBlockedActivity, roomActivity, setDecorating, setSelectedMoveItem,
    setEditorTab, setPlacementFeedback, setRotationPreview, setSpotlightPreview, setWaitingToDecorate, stopActivity]);
  const notifyBlockedActivity = useCallback((failure: BlockedRoomActivity) => {
    const item = layerOrder.find(item => roomItemId(item) === failure.instanceId);
    onRoomActivityFailure?.({ roomId: homeRoomId, target: item ? itemLabel(item) : undefined,
      onMove: () => moveBlockedFurniture(item), onDismiss: clearBlockedActivity });
  }, [clearBlockedActivity, homeRoomId, itemLabel, layerOrder, moveBlockedFurniture, onRoomActivityFailure]);
  useEffect(() => bindBlockedActivity(notifyBlockedActivity), [bindBlockedActivity, notifyBlockedActivity]);
  const itemPicture = (item: RoomLayerItem, pictureSize = 64) => {
    const size = moderateScale(pictureSize);
    if (item.kind === "bed") return <View style={{ width: size, height: size }}>
      <Image source={getCatBedSource(bedId)} style={{ width: size, height: size }} resizeMode="contain" />
      {props.bedColor && <FurnitureFinish model={'bed-' + bedId} size={size} color={props.bedColor}/>}
    </View>;
    if (item.kind === "toy") return <ToySpriteImage toyId={item.toyId as CatToyId} size={size} still />;
    const placed = decorationsById.get(item.instanceId);
    if (!placed) return null;
    return <DecorationSpriteImage decorationId={getPlacedDecorationSpriteId(placed)} color={placed.furnitureColor} size={size} still
      flipHorizontal={getPlacedDecorationWallFlipped(placed)} />;
  };
  // The item, its drag target and its light switch share the same actions.
  const roomItemMenus = useMemo(() => {
    const menus = new Map<RoomLayerItem, RoomItemMenuAction[]>();
    if (decorating || roomActivityBlocked) return menus;
    for (const item of layerOrder) {
      const commands = roomCommands.byItem.get(item);
      let enabled = !!commands?.length;
      if (item.kind === 'decoration') {
        const id = item.decorationId;
        if (isOpenableDecorationId(id) && onTogglePlacedDecorationOpen) enabled = true;
        else if (isRoomDoor(id)) enabled = canSendCatToRoom && !!decorationsById.get(item.instanceId)?.doorDestination;
        else if (isFridgeDecorationId(id)) enabled = !!onTogglePlacedFridge;
        else if (isCurtainDecorationId(id)) enabled = !!onTogglePlacedCurtain;
        else if (isPoweredDecorationId(id)) enabled = !!onTogglePlacedDecorationPower;
      }
      // Menu callbacks read drag refs only when pressed.
      if (enabled) menus.set(item, buildRoomItemMenuActions(item, commands));
    }
    return menus;
  }, [decorating, roomActivityBlocked, layerOrder, roomCommands, canSendCatToRoom, decorationsById,
    onTogglePlacedDecorationOpen, onTogglePlacedFridge, onTogglePlacedCurtain, onTogglePlacedDecorationPower, buildRoomItemMenuActions]);

  return {
    roomCommands, startRoomCommand, catSeating, describeCommand, buildRoomItemMenuActions, itemLabel, blockedItem,
    moveBlockedFurniture, itemPicture, roomItemMenus,
  };
}
