import { householdMenu } from '@/components/pet/household-menu';
import type { HouseholdLine } from '@/components/pet/native/NativeHousehold';
import { APARTMENT_ORIGIN, apartmentOffset, translated } from '@/utils/apartment-world';
import { ApartmentRoom, ApartmentTouches } from '@/components/home/ApartmentViewport';
import { canPlaceInRoom } from '@/utils/apartment-windows';
import { homeRoomName } from '@/utils/home-room-names';
import { FurnitureFinish } from '@/components/pet/FurnitureFinish';
import { furnitureSurfaces } from '@/utils/furniture-color';
import { storedModelRows } from '@/utils/furniture-models';
import { CatPettingSurface } from '@/components/pet/CatPettingSurface';
import { FeatherDragSurface } from '@/components/pet/FeatherDragSurface';
import { ambiguousRoomItems } from '@/utils/room-selection';
import { setRoomPreview } from '@/utils/native-room-preview';
import { apartmentFrame, clampRoomEditingCamera, frameCatCare } from '@/utils/room-camera';
import { setSpotlightAim } from '@/utils/native-spotlight-aim';
import { ROOM_COMMANDS } from "@/constants/room-commands";
import { getCatRoomSource } from "@/constants/cat-rooms";
import { CAT_PLAY_ACTIVITIES } from "@/constants/cat-play";
import { GestureDetector } from "react-native-gesture-handler";
import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { ApartmentSurroundings } from '@/components/pet/native/NativeApartment';
import { NativeRoomScene } from "@/components/pet/native/NativeRoomScene";
import { RoomPlacementOverlay } from '@/components/pet/RoomPlacementOverlay';
import { roomSupportGroup } from '@/utils/room-support';
import { RoomActivityNotice } from '@/components/pet/RoomActivityNotice';
import { NativePlantTargets } from '@/components/pet/NativePlantTargets';
import { NativeRoomEditor } from "@/components/pet/NativeRoomEditor";
import { catScreenPoint, FLOOR_Y, projectWorld, unprojectFloor, ROOM_SPAN, NATIVE_MODEL_CATALOG, type NativeRoomObject } from "@/utils/native-room-world";
import { roomPlacementStatus, roomItemAnchor } from '@/utils/room-item-placement';
import { lampSwitchPosition } from '@/utils/native-lamp-light';
import { fireplaceLightPosition } from '@/utils/native-fireplace';
import { RoomActionMenu } from '@/components/pet/RoomActionMenu';
import { DEFAULT_HOME_ROOM_ID, HOME_ROOM_IDS, HOME_ROOM_ICONS } from "@/constants/home-rooms";
import { RoomEditorSheet, RoomOverlapChooser } from "@/components/pet/RoomEditorSheet";
import { RoomToolTransition } from "@/components/pet/RoomToolTransition";
import { RoomControlsTransition } from "@/components/pet/RoomControlsTransition";
import { RoomItemMoveControls } from "@/components/pet/RoomItemMoveControls";
import { RoomSpotlightControls } from "@/components/pet/RoomSpotlightControls";
import { RoomRotationControls } from "@/components/pet/RoomRotationControls";
import { getRoomItemRotation } from "@/utils/room-rotation";
import { AppIcon } from "@/components/ui/AppIcon";
import { roomActivityStepKey } from "@/utils/room-activities";
import { createRoomActivitySegment } from "@/pet-display/registry/cat-model-registry";
import { getPetMediaRegistry } from "@/pet-display/registry/media-registry";
import { fitToViewport } from "@/utils/window-sizing";
import { DecorationSpriteImage } from "@/components/pet/DecorationSpriteImage";
import { SimpleLampLight } from '@/components/pet/SimpleLampLight';
import { RoomFloorOverlay, WorldRoomTint } from '@/components/pet/WorldRoomTint';
import { DraggableRoomPet } from "@/components/pet/DraggableRoomPet";
import { PetSpeechBubble } from "@/components/pet/PetSpeechBubble";
import type { RoomItemMenuAction } from "@/components/pet/RoomActionMenu";
import { ToySpriteImage } from "@/components/pet/ToySpriteImage";
import { PetStatsPanel } from "@/components/pet/PetStatsPanel";
import { MEAL_RING_SIZE, MealProgressRing } from "@/components/pet/MealProgressRing";
import { getCatBedSource } from "@/constants/cat-beds";
import { isWindowDecorationId } from "@/constants/window-decorations";
import type { CatDecorationId } from "@/constants/cat-decorations";
import type { CatToyId } from "@/constants/cat-toys";
import { getPlacedToyDisplaySize } from "@/constants/cat-toys";
import { canScaleDecorationDown, canScaleDecorationUp, getPlacedDecorationDragSize, getPlacedDecorationHitSize, getPlacedDecorationSpriteId, getPlacedDecorationWallFlipped, supportsWallFit } from "@/constants/decoration-variants";
import { GameColors } from "@/constants/game";
import { roomObjectScale } from "@/constants/room-scale";
import { PetDisplay } from "@/pet-display/components/PetDisplay";
import type { PetPlaybackState } from "@/pet-display/types";
import type { PetType } from "@/types/game";
import { isSameRoomLayerItem, roomLayerItemKey, ROOM_MENU_OPEN_Z_INDEX, ROOM_PET_LAYER_Z_INDEX } from "@/utils/room-layer-order";
import { moderateScale } from "@/utils/scale";
import { getRoomObjectDepthAnchor, isRoomBackgroundDecoration } from "@/utils/room-depth";
import { cloneElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Animated, { type SharedValue, cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { roomItemId, useStageRoom, type PetStageProps } from '@/hooks/use-stage-room';
import { useStagePlacement, useStageEditing, canTurnItem, defaultRoomItemScale } from '@/hooks/use-stage-editor';
import { useStageCat, useStageCommands } from '@/hooks/use-stage-cat';

export type { RoomActivityFailureNotice } from '@/hooks/use-stage-room';

function RoomSpark({ x, y, caught }: { x: number; y: number; caught?: SharedValue<number> }) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 450 }), -1, true));
    return () => cancelAnimation(pulse);
  }, [pulse]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - (caught?.get() ?? 0),
    transform: [{ scale: (.80 + pulse.get() * .28) * (1 - (caught?.get() ?? 0)) }, { rotate: `${pulse.get() * 18 - 9}deg` }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 11, top: y - 11 }, style]}>
    <AppIcon name="sparkle" size={22}/>
  </Animated.View>;
}

const COMPACT_STAGE_RADIUS = moderateScale(16);
const COMPACT_STAGE_INSET = moderateScale(12);
const COMPACT_PET_MIN = 200;
const COMPACT_PET_MAX = 300;
const SPEECH_WIDTH = moderateScale(170);
const SPEECH_TAIL_X = moderateScale(23);
/** Worklets cannot call moderateScale, so the ring's lift above the ears is fixed here. */
const MEAL_RING_LIFT = moderateScale(2) + MEAL_RING_SIZE;
/** The renderer reports the head 20 times a second; the ring glides between reports. */
const HEAD_REPORT_GLIDE_MS = 50;
const SPEECH_ANCHOR_X = moderateScale(30) + SPEECH_TAIL_X;

function avatarDisplayWidth(
  petType: PetType,
  avatarWidth: number,
  displayWidth: number,
) {
  const usesNativeCat = petType === "cat";
  return usesNativeCat ? displayWidth : avatarWidth;
}

export function PetStage(props: PetStageProps) {
  // Native drag anchors and support depths can change without a new object identity.
  'use no memo';
  const stage = useStageRoom(props);
  const layout = useStagePlacement(props, stage);
  const cat = useStageCat(props, stage, layout);
  const actions = useStageCommands(props, stage, layout, cat);
  const editor = useStageEditing(props, stage, layout, actions);
  const {
    placementDraft, onCommitRoomEdit, storedItems = [], onPlaceStoredItem, roomToolbar, worldClock, roomEditor,
    homeRoomId = DEFAULT_HOME_ROOM_ID, homeRoomNames, onVisitHomeRoom, catHomeRoomId = homeRoomId, roomVisible = true, roomEntry,
    sceneSlide, onOpenStore, nativeSceneMounted = true, name, petType, catSkinId, stats, wisdom, roomId, floorId,
    roomPetOffset, bedId, roomBedOffset, bedRotationDegrees, placedToys, placedDecorations,
    onFeed, onRoomActivityFailure, onPlay, speechMessage, playback, compact = false,
    onPetPress, onRoomPetOffsetChange, onRoomBedOffsetChange, onPlacedToyOffsetChange,
    onPlacedDecorationOffsetChange, onSetRoomItemRotation, onFlipPlacedDecorationWall,
    onTogglePlacedDecorationPower, onAimPlacedSpotlight, onOpenMathStats, onAnimationComplete, onStepComplete,
  } = props;
  const {
    roomActivityBlocked,
    petSceneX, petSceneY, displayWidth, reduceMotion, catPresent, decorating, usesNativeCat, nativeRendering,
    topDown, petMode, viewport, careView, sceneX, sceneY, sceneScale, editingFrame, speechHeight, zoom, avatarWidth,
    setAvatarWidth, simpleGraphics, handleSceneReady, t, canSendCatToRoom, snap, clearLivePosition, layerOrder,
    bedSource, bedSize, nativeHitPositions, decorationsById, toysById, movingItem, releasedRoomDrag, editingObject,
    draggingRoomItem, dragPosition, roomGesture, setViewport, petControls, featherTouch,
    guidingFeather, nativePicker, previewReset, dragMotion, dragBase, spotlightAim, measureDrag, tapToMove,
    groupIds, setOverlapChoices, cameraZoom, editingToolbarHeight, waitingToDecorate, setSelectedMoveItem,
    setEditorTab, setRotationPreview, setSpotlightPreview, setWaitingToDecorate, setDecorating, spotlightPreview,
    setGroupIds, editingDockHeight, rotationPreview, pendingMove, rotationOrigin, setPlacementFeedback,
    setRotationOrigin, editNotice, setTapToMove, overlapChoices, editorTab, setSnap,
  } = stage;
  const {
    nativeWorld, livePosition, visualNativeWorld, prepareNativeDrag, stopNativeDrag, moveNativeItem,
    commitNativeDrag, discardNativeDrag, cancelMove, rotationPlacement, getPlacement, resolveRotation, commitObjects,
    editingIds, openRotation, resizeSelection, nudgeItem,
  } = layout;
  const {
    mealProgress, roomActivity, activityScale, activityFacing, playingId, nativePosition, interruptHere, handleRoomTouch, catDepthY,
    objectX, objectY, handleFloorTap, entryPosition, activityOptions, sparkCaught, commandAttention, completeNativeStep,
    releaseSofaBall, handleNativeObjectPosition, updateNativeHeight, activeBall, stopActivity, blockedActivity,
    clearBlockedActivity,
  } = cat;
  const {
    roomCommands, describeCommand, startRoomCommand, catSeating, roomItemMenus, itemLabel, blockedItem, moveBlockedFurniture,
    itemPicture,
  } = actions;
  const {
    roomItemDragProps, selectedObject, nativeDragAnchor, tapDestination, overlayFeedback, activeFeedback,
    pickEditingItem, selectNativeItem, panOrigin, placementMessage, canUseSurface, selectedScale, wallLimit, quickTurn,
    placePreview, replaceBlockers, spare, selectedItemActions,
  } = editor;

  // The meal ring rides on the rendered head. NaN hides it until the first report.
  const catHeadX = useSharedValue(Number.NaN);
  const catHeadY = useSharedValue(Number.NaN);
  const headTracking = useRef<'off' | 'waiting' | 'following'>('off');
  const eating = mealProgress != null;
  useEffect(() => {
    if (!eating) return;
    headTracking.current = 'waiting';
    return () => {
      headTracking.current = 'off';
      cancelAnimation(catHeadX); cancelAnimation(catHeadY);
      catHeadX.set(Number.NaN); catHeadY.set(Number.NaN);
    };
  }, [catHeadX, catHeadY, eating]);
  const catHeight = useSharedValue(FLOOR_Y);
  const handleNativePetPosition = useCallback((point: { x: number; y: number; height?: number; headX?: number; headY?: number }) => {
    petSceneX.set(point.x); petSceneY.set(point.y);
    catHeight.set(point.height ?? FLOOR_Y);
    if (headTracking.current === 'off') return;
    // A model without a head joint keeps the ring over the body.
    const x = point.headX ?? point.x, y = point.headY ?? point.y - displayWidth * .2;
    const glide = headTracking.current === 'following' && !reduceMotion
      ? { duration: HEAD_REPORT_GLIDE_MS, easing: Easing.linear } : undefined;
    headTracking.current = 'following';
    catHeadX.set(glide ? withTiming(x, glide) : x);
    catHeadY.set(glide ? withTiming(y, glide) : y);
  }, [catHeadX, catHeadY, catHeight, displayWidth, petSceneX, petSceneY, reduceMotion]);
  const activityPlayback = useMemo<PetPlaybackState | null>(() => {
    const step = roomActivity?.plan.steps[roomActivity.stepIndex];
    if (!step) return null;
    const registry = getPetMediaRegistry("cat");
    return { kind: "segment", mood: step.mood, segment: step.animation ? createRoomActivitySegment(step.animation, step.reverse, step.animationFps) : registry.getSegment(step.mood) };
  }, [roomActivity]);
  const catActivityStyle = useAnimatedStyle(() => ({
    transform: [{ scale: activityScale.get() }, { scaleX: activityFacing.get() }],
  }));
  const mealReturning = roomActivity?.plan.kind === 'bowlEat' && roomActivity.plan.steps[roomActivity.stepIndex].returnHome;
  const visibleSpeech = !catPresent || roomActivity && !mealReturning || decorating ? null : speechMessage;
  const canFocus = compact && usesNativeCat && nativeRendering && nativeSceneMounted && roomVisible
    && catPresent && !decorating && !sceneSlide && !reduceMotion;
  const petting = petMode && !roomActivity;
  const care = petting || (canFocus && eating);
  const apartmentStore = nativeSceneMounted ? stage.apartmentStore : undefined;
  const apartment = !!apartmentStore && !decorating && !guidingFeather && !care;
  const apartmentArea = apartment ? PLAN_ROOMS.find(slot => slot.id === homeRoomId) : undefined;
  const surroundings = useMemo<React.ComponentProps<typeof NativeRoomScene>['surroundings']>(() => {
    if (!apartmentStore) return;
    return function renderSurroundings(onReady, onProgress) {
      return <ApartmentSurroundings store={apartmentStore}
        id={APARTMENT_ORIGIN} onReady={onReady} onProgress={onProgress}/>;
    };
  }, [apartmentStore]);
  const feeder = eating ? nativeWorld.objects.find(object => object.instanceId === playingId) : undefined;
  const bowlPoint = feeder && projectWorld(feeder.position, viewport.width);
  const bowlX = bowlPoint?.x, bowlY = bowlPoint?.y;
  useEffect(() => {
    const wide = apartment
      ? apartmentFrame(viewport.width, viewport.height)
      : { x: 0, y: 0, scale: 1 };
    // Park even an empty room at its own center before pausing its renderer.
    if (!roomVisible || (!canFocus && !petting)) { careView.set(wide); return; }
    // The first petting frame can precede the new room's screen report.
    const contact = petting && nativePosition.current;
    const focus = care ? frameCatCare(viewport.width, viewport.height, displayWidth,
      { x: sceneX.get(), y: sceneY.get(), scale: sceneScale.get() },
      contact ? catScreenPoint(contact, { width: viewport.width, catScale: nativeWorld.catScale }) : { x: petSceneX.get(), y: petSceneY.get() },
      bowlX !== undefined && bowlY !== undefined ? { x: bowlX, y: bowlY } : undefined) : wide;
    careView.set(reduceMotion ? focus : withTiming(focus, { duration: care ? 540 : 420 }));
  }, [apartment, roomVisible, bowlX, bowlY, canFocus, care, careView, displayWidth, petting, reduceMotion, petSceneX, petSceneY,
    nativePosition, nativeWorld.catScale, sceneScale, sceneX, sceneY, viewport.height, viewport.width]);
  const careOverlayStyle = useAnimatedStyle(() => {
    const focus = careView.get();
    return { transform: [{ translateX: focus.x }, { translateY: focus.y }, { scale: focus.scale }] };
  });
  const sceneZoomStyle = useAnimatedStyle(() => {
    return { transform: [
      { translateX: sceneX.get() },
      { translateY: sceneY.get() + editingFrame.y },
      { scale: sceneScale.get() * editingFrame.scale },
    ] };
  });
  const handlePetPositionChange = useCallback((position: { x: number; y: number }) => {
    if (roomActivity) return;
    petSceneX.set(position.x);
    petSceneY.set(position.y);
  }, [petSceneX, petSceneY, roomActivity]);
  const handleSpeechLayout = useCallback((event: LayoutChangeEvent) => {
    speechHeight.set(event.nativeEvent.layout.height);
  }, [speechHeight]);
  // The lens and manual pan are composed in this order on screen. Project
  // labels once and draw them at native resolution outside both transforms.
  const projectedCamera = useDerivedValue(() => {
    const focus = careView.get(), zoom = sceneScale.get();
    return { x: viewport.width / 2 + sceneX.get() + focus.x * zoom,
      y: viewport.height / 2 + sceneY.get() + focus.y * zoom, scale: focus.scale * zoom };
  });
  const [dialogue, setDialogue] = useState<HouseholdLine>();
  const lineKey = useRef<string | undefined>(undefined);
  const speakerX = useSharedValue(0);
  const speakerY = useSharedValue(0);
  const receiveLine = useCallback((line: HouseholdLine | undefined) => {
    const changed = lineKey.current !== line?.key;
    if (line) {
      const p = projectWorld(translated(line.point, apartmentOffset(homeRoomId), -1), viewport.width, topDown);
      speakerX.set(changed ? p.x : withTiming(p.x, { duration: 67, easing: Easing.linear }));
      speakerY.set(changed ? p.y : withTiming(p.y, { duration: 67, easing: Easing.linear }));
    }
    if (changed) {
      lineKey.current = line?.key;
      setDialogue(line);
    }
  }, [homeRoomId, speakerX, speakerY, viewport.width, topDown]);
  const dialogueHeight = useSharedValue(0);
  const measureDialogue = useCallback((event: LayoutChangeEvent) => {
    dialogueHeight.set(event.nativeEvent.layout.height);
  }, [dialogueHeight]);
  const invite = roomVisible && !sceneSlide && !decorating && !reduceMotion && !petting && !guidingFeather
    && !roomActivityBlocked && !roomActivity?.plan.userRequested && !visibleSpeech ? props.puzzleInvite : undefined;
  const conversation = roomVisible && !decorating && !reduceMotion && (!dialogue?.puzzle || invite) ? dialogue : undefined;
  const dialogueBox = useDerivedValue(() => {
    if (!conversation) return;
    const camera = projectedCamera.get();
    const x = camera.x + speakerX.get() * camera.scale;
    const y = camera.y + speakerY.get() * camera.scale;
    if (x <= 0 || x >= viewport.width || y <= 0 || y >= viewport.height) return;
    const height = dialogueHeight.get();
    return {
      left: Math.max(4, Math.min(viewport.width - SPEECH_WIDTH - 4, x - SPEECH_WIDTH / 2)),
      top: Math.max(4, y - height - 3),
      height,
    };
  });
  const dialogueStyle = useAnimatedStyle(() => {
    const box = dialogueBox.get();
    return box && box.height > 0
      ? { opacity: 1, transform: [{ translateX: box.left }, { translateY: box.top }] }
      : { opacity: 0, transform: [{ translateX: -2 * SPEECH_WIDTH }, { translateY: 0 }] };
  });
  const catCentre = .94 * nativeWorld.catScale;
  const overhead = topDown && !guidingFeather && !care;
  const speechPositionStyle = useAnimatedStyle(() => {
    const camera = projectedCamera.get();
    const x = camera.x + petSceneX.get() * camera.scale
      + (SPEECH_ANCHOR_X - displayWidth / 2) * sceneScale.get() - SPEECH_TAIL_X;
    const anchorY = overhead ? projectWorld(unprojectFloor({ x: petSceneX.get(), y: petSceneY.get() },
      catHeight.get() + catCentre, viewport.width), viewport.width, true).y : petSceneY.get();
    const y = camera.y + (anchorY - displayWidth * .2) * camera.scale
      - displayWidth * .22 * (camera.scale - sceneScale.get()) - speechHeight.get();
    const close = careView.get().scale > 1.1;
    const left = close ? Math.max(4, Math.min(viewport.width - SPEECH_WIDTH - 4, x)) : x;
    const top = close ? Math.max(4, y) : y;
    const box = dialogueBox.get();
    // A passing cat can still speak without cutting a reply in half.
    const overlaps = box && Math.abs(box.left - left) < SPEECH_WIDTH &&
      top < box.top + box.height && top + speechHeight.get() > box.top;
    return { opacity: speechHeight.get() > 0 && !overlaps ? 1 : 0,
      transform: [{ translateX: left }, { translateY: top }] };
  });
  const mealRingStyle = useAnimatedStyle(() => {
    const headX = catHeadX.get(), headY = catHeadY.get(), tracked = !Number.isNaN(headX) && !Number.isNaN(headY);
    const fallback = !nativeRendering || reduceMotion;
    const x = tracked ? headX : petSceneX.get(), y = tracked ? headY : petSceneY.get() - displayWidth * .2;
    const camera = projectedCamera.get();
    return { opacity: tracked || fallback ? 1 : 0, transform: [
      { translateX: camera.x + x * camera.scale - MEAL_RING_SIZE / 2 },
      { translateY: camera.y + y * camera.scale - MEAL_RING_LIFT },
    ] };
  });
  const petDisplayWidth = avatarDisplayWidth(
    petType,
    avatarWidth,
    displayWidth,
  );

  const handleAvatarLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (!compact || usesNativeCat) return;

      const { width } = event.nativeEvent.layout;
      const clamped = Math.max(
        moderateScale(COMPACT_PET_MIN),
        Math.min(moderateScale(COMPACT_PET_MAX), Math.round(width)),
      );

      setAvatarWidth(clamped);
    },
    [compact, usesNativeCat, setAvatarWidth],
  );

  const petCluster = useMemo(() => (
    <View
      style={[
        compact ? styles.petCenterSlot : styles.avatarCluster,
        !compact && { width: petDisplayWidth },
      ]}
    >
      {visibleSpeech && !(compact && usesNativeCat) ? (
        <View collapsable={false} pointerEvents="none" style={compact ? styles.speechAbovePet : styles.speechAnchor}>
          <PetSpeechBubble message={visibleSpeech} />
        </View>
      ) : null}
      <Animated.View style={catActivityStyle}>
        <PetDisplay
          petType={petType}
          catSkinId={catSkinId}
          playback={activityPlayback ?? playback}
          loop={Boolean(roomActivity && !["curlUp", "jumpOn", "jumpOff"].includes(roomActivity.plan.steps[roomActivity.stepIndex].animation ?? ""))}
          width={displayWidth}
          transparentBackground={usesNativeCat}
          onPress={compact && usesNativeCat || !onPetPress ? undefined : () => onPetPress()}
          onAnimationComplete={roomActivity ? undefined : onAnimationComplete}
          onStepComplete={roomActivity ? undefined : onStepComplete}
        />
      </Animated.View>
    </View>
  ), [compact, petDisplayWidth, visibleSpeech, usesNativeCat, catActivityStyle, petType, catSkinId,
    activityPlayback, playback, roomActivity, displayWidth, onPetPress, onAnimationComplete, onStepComplete]);

  useEffect(() => {
    if (simpleGraphics && nativeSceneMounted && viewport.width > 0) handleSceneReady();
  }, [handleSceneReady, nativeSceneMounted, simpleGraphics, viewport.width]);
  const { onCreateTrail } = props;
  const catCommandActions = useMemo<RoomItemMenuAction[]>(() => {
    if (!compact || !usesNativeCat || !catPresent || decorating) return [];
    const actions: RoomItemMenuAction[] = [];
    const essentials = "essentials", travel = "travel", play = "play";
    if (onPetPress) actions.push({ label: t("home.pet"), icon: "paw", section: essentials,
      onPress: () => apartmentStore ? interruptHere(() => onPetPress(nativePosition.current ?? nativeWorld.home)) : onPetPress(),
      disabled: roomActivityBlocked || (!apartmentStore && !!roomActivity) });
    const canDraw = apartmentStore && onCreateTrail;
    if (canDraw) actions.push({
      label: t("home.trail.create"), icon: "play", section: essentials,
      disabled: roomActivityBlocked,
      onPress: () => interruptHere(() => onCreateTrail(homeRoomId, nativeWorld, nativePosition.current ?? nativeWorld.home)),
    });
    const commands = ROOM_COMMANDS.flatMap(command => {
      // These destinations are drawn on the trail. Keep the commands
      // on the furniture itself and in modes without a trail editor.
      if (canDraw && (command.kind === "sofaSit" || command.kind === "islandSit")) return [];
      const target = roomCommands.targets.get(command.kind);
      if (!target || (command.kind === "bowlEat" && !onFeed)) return [];
      const { instanceId, ...action } = describeCommand(command, target, true);
      return [{ ...action, onPress: () => startRoomCommand(command.kind, instanceId) }];
    });
    actions.push(...commands.filter(action => action.section === essentials));
    if (canSendCatToRoom && !canDraw) actions.push(...HOME_ROOM_IDS.filter(id => id !== catHomeRoomId).map(id => ({
      label: t("home.goToRoom", { room: homeRoomName(id, homeRoomNames, t) }), icon: HOME_ROOM_ICONS[id],
      section: travel,
      disabled: roomActivityBlocked || roomActivity?.plan.kind === "roomTravel",
      onPress: () => startRoomCommand("roomTravel", id),
    })));
    if (roomActivity) actions.push({
      label: t("home.catCommands.returnHome"), icon: "home", section: travel, onPress: handleRoomTouch,
    });
    actions.push(...commands.filter(action => action.section === play));
    if (onPlay) actions.push(...CAT_PLAY_ACTIVITIES.map(activity => ({
      label: t(`home.playStyle.${activity.id}`), icon: activity.icon,
      section: play,
      disabled: roomActivityBlocked || Boolean(roomActivity),
      onPress: () => onPlay(activity),
    })));
    return actions;
  }, [roomCommands, compact, catPresent, catHomeRoomId, homeRoomNames, canSendCatToRoom,
    decorating, interruptHere, handleRoomTouch, onFeed, onPetPress, onPlay, roomActivity, roomActivityBlocked,
    apartmentStore, onCreateTrail, homeRoomId, nativeWorld, nativePosition,
    describeCommand, startRoomCommand, t, usesNativeCat]);

  const roomPetLayer = useMemo(() =>
    compact && usesNativeCat && !catPresent ? null : compact && usesNativeCat ? (
      <DraggableRoomPet
        testID="room-cat"
        accessibilityLabel={t("home.a11yCatOptions")}
        snapToGrid={snap}
        allowDrag={decorating}
        dragScale={zoom}
        animatedPosition={{ x: petSceneX, y: petSceneY }}
        petSize={displayWidth}
        hitSize={Math.max(44, displayWidth * 0.65)}
        initialOffset={roomPetOffset}
        onOffsetChange={offset => { onRoomPetOffsetChange?.(offset); clearLivePosition("cat"); }}
        onPositionChange={handlePetPositionChange}
        onDragPositionChange={point => livePosition("cat", point)}
        menuActions={decorating ? undefined : catCommandActions}
        layerZIndex={ROOM_PET_LAYER_Z_INDEX}
        depthAnchor={.30}
        depthScale={activityScale}
        depthY={decorating ? undefined : catDepthY}
      >
        {simpleGraphics ? petCluster : <View style={{ width: displayWidth, height: displayWidth }} />}
      </DraggableRoomPet>
    ) : (
      <View style={styles.petStack}>{petCluster}</View>
    ), [compact, usesNativeCat, catPresent, t, snap, decorating, zoom, petSceneX, petSceneY, displayWidth,
    roomPetOffset, onRoomPetOffsetChange, clearLivePosition, handlePetPositionChange, livePosition,
    catCommandActions, activityScale, catDepthY, simpleGraphics, petCluster]);

  // Stationary hit targets keep their saved anchors while a selected item moves.
  const editingAnchors = useMemo(() => decorating ? Object.fromEntries(nativeWorld.objects.map(object =>
    [object.instanceId, roomItemAnchor(object, viewport.width, topDown)])) : undefined, [decorating, nativeWorld, viewport.width, topDown]);
  // Flat sprites use the furniture's draw depth so a sofa cannot hide its ball.
  const supportDepth = useCallback((object?: NativeRoomObject) => {
    if (!simpleGraphics || !object?.supportId) return undefined;
    let depth = -Infinity, ownerId: string | undefined = object.supportId;
    const visited = new Set<string>();
    while (ownerId && !visited.has(ownerId)) {
      visited.add(ownerId);
      const owner = nativeWorld.objects.find(entry => entry.instanceId === ownerId);
      if (!owner) break;
      const size = owner.scale * viewport.width * NATIVE_MODEL_CATALOG[owner.modelId].renderScale / ROOM_SPAN;
      depth = Math.max(depth, roomItemAnchor(owner, viewport.width, topDown).y + size * getRoomObjectDepthAnchor(owner.modelId) + visited.size * .5);
      ownerId = owner.supportId;
    }
    return depth;
  }, [simpleGraphics, nativeWorld, viewport.width, topDown]);
  const currentBeat = roomActivity?.plan.steps[roomActivity.stepIndex];
  const spark = roomActivity?.plan.spark && currentBeat && !currentBeat.native?.blocked && !reduceMotion
    && !currentBeat.returnHome && (roomActivity.stepIndex === 0 || currentBeat.animation === 'playPounce')
    ? projectWorld(roomActivity.plan.spark, viewport.width, topDown) : undefined;
  const queuedSpark = !reduceMotion && roomActivity && commandAttention?.queuedSparkFor === roomActivityStepKey(roomActivity)
    ? projectWorld(commandAttention.target, viewport.width, topDown) : undefined;
  const followsSwat = currentBeat?.chaseReleasedBall || (roomActivity && roomActivity.plan.steps[roomActivity.stepIndex - 1]?.sofaBallRoll);
  const spriteRollId = simpleGraphics && (currentBeat?.sofaBallRoll?.ballId || (followsSwat && roomActivity?.plan.targetInstanceId));
  const rollingSprite = useMemo(() => ({ x: objectX, y: objectY }), [objectX,objectY]);
  const roomItemLayers = useMemo(() => layerOrder.map((item, layerIndex) => {
    const layerZIndex = layerIndex + 1;

    if (item.kind === "bed") {
      if (!compact || !usesNativeCat || !bedSource) return null;

      return (
        <DraggableRoomPet
          externalPosition={editingAnchors?.bed}
          testID="room-object:bed"
          key="bed"
          depthAnchor={getRoomObjectDepthAnchor(`bed-${bedId}`)}
          petSize={bedSize}
          initialOffset={roomBedOffset ?? { x: -0.15, y: 0.3 }}
          onOffsetChange={offset => { if (!onCommitRoomEdit) onRoomBedOffsetChange?.(offset); clearLivePosition("bed"); }}
          onDragPositionChange={point => livePosition("bed", point)}
          {...roomItemDragProps(item, layerZIndex)}
        >
          {simpleGraphics ? <View style={{ width: bedSize, height: bedSize }}>
            <Image source={bedSource} style={StyleSheet.absoluteFill} resizeMode="contain"/>
            {props.bedColor && <FurnitureFinish model={'bed-' + bedId} size={bedSize} color={props.bedColor}/>}
          </View> : undefined}
        </DraggableRoomPet>
      );
    }

    const object = nativeWorld.objects.find(entry => entry.instanceId === item.instanceId);
    const anchor = editingAnchors?.[item.instanceId] ?? (object?.supportId ? roomItemAnchor(object, viewport.width, topDown) : nativeHitPositions[item.instanceId]);
    if (item.kind === "decoration") {
      const saved = decorationsById.get(item.instanceId);
      if (!saved) return null;
      const placed = fitToViewport(saved, viewport.width, stage.nativeWorldOptions.sizeScale, stage.nativeWorldOptions.backWallEnd);

      const spriteId = getPlacedDecorationSpriteId(placed);
      const decorationSize = getPlacedDecorationDragSize(placed) * roomObjectScale(viewport.width);
      const hitSize = getPlacedDecorationHitSize(placed) * roomObjectScale(viewport.width);

      return (
        <DraggableRoomPet
          externalPosition={anchor} supportDepth={supportDepth(object)}
          testID={`room-object:${item.instanceId}`}
          key={`decoration:${item.instanceId}`}
          depthAnchor={isRoomBackgroundDecoration(spriteId) ? undefined : getRoomObjectDepthAnchor(spriteId)}
          petSize={decorationSize}
          constrainToRoom={!supportsWallFit(spriteId)}
          hitSize={hitSize}
          initialOffset={object?.placementOffset ?? placed.offset}
          onOffsetChange={(offset) =>
            { if (!onCommitRoomEdit) onPlacedDecorationOffsetChange?.(item.instanceId, offset); clearLivePosition(item.instanceId); }
          }
          onDragPositionChange={point => livePosition(item.instanceId, point)}
          {...roomItemDragProps(item, layerZIndex)}
        >
          {simpleGraphics ? <DecorationSpriteImage decorationId={spriteId} color={placed.furnitureColor} size={decorationSize} still flipHorizontal={getPlacedDecorationWallFlipped(placed)}/> : undefined}
        </DraggableRoomPet>
      );
    }

    const placed = toysById.get(item.instanceId);
    if (!placed) return null;

    const toyId = item.toyId as CatToyId;
    const toySize = getPlacedToyDisplaySize(placed) * roomObjectScale(viewport.width);

    return (
      <DraggableRoomPet
        testID={`room-object:${item.instanceId}`}
        key={`toy:${item.instanceId}`}
        depthAnchor={getRoomObjectDepthAnchor(`toy-${toyId}`)}
        externalPosition={anchor} supportDepth={supportDepth(object)}
        animatedPosition={spriteRollId === item.instanceId ? rollingSprite : undefined}
        petSize={toySize}
        initialOffset={placed.offset}
        onOffsetChange={(offset) =>
          { if (!onCommitRoomEdit) onPlacedToyOffsetChange?.(item.instanceId, offset); clearLivePosition(item.instanceId); }
        }
        onDragPositionChange={point => livePosition(item.instanceId, point)}
        {...roomItemDragProps(item, layerZIndex)}
      >
        {simpleGraphics ? <ToySpriteImage toyId={toyId} size={toySize} still/> : undefined}
      </DraggableRoomPet>
    );
  }), [layerOrder, compact, usesNativeCat, bedSource, editingAnchors, bedId, props.bedColor, bedSize, roomBedOffset,
    onCommitRoomEdit, onRoomBedOffsetChange, clearLivePosition, livePosition, roomItemDragProps,
    simpleGraphics, decorationsById, topDown, nativeHitPositions, nativeWorld, onPlacedDecorationOffsetChange,
    toysById, onPlacedToyOffsetChange, supportDepth, viewport.width, stage.nativeWorldOptions.sizeScale, stage.nativeWorldOptions.backWallEnd, spriteRollId, rollingSprite]);

  // Only the selected target needs a fresh preview anchor. Reuse the other JSX
  // nodes so drag feedback does not rebuild every item's gestures and children.
  const visibleRoomItemLayers = decorating && movingItem ? roomItemLayers.map((layer, index) => {
    if (!layer || !isSameRoomLayerItem(layerOrder[index], movingItem)) return layer;
    const id = roomItemId(movingItem);
    const savedPoint = selectedObject ? roomItemAnchor(selectedObject, viewport.width, topDown) : undefined;
    const releasedAnchor = releasedRoomDrag?.id === id && releasedRoomDrag.topDown === topDown
      && editingObject.value?.instanceId !== id && savedPoint
      && Math.hypot(savedPoint.x - releasedRoomDrag.anchor.x, savedPoint.y - releasedRoomDrag.anchor.y) > .5
      ? releasedRoomDrag.anchor : undefined;
    return cloneElement(layer, {
      supportDepth: supportDepth(editingObject.value?.instanceId === id ? editingObject.value : selectedObject),
      externalPosition: releasedAnchor ?? nativeDragAnchor(id),
      animatedPosition: draggingRoomItem ? dragPosition : undefined,
    });
  }) : roomItemLayers;

  const menuFor = useCallback((id: string) => {
    if (id === 'cat' && catPresent) return { label: t('home.a11yCatOptions'), actions: catCommandActions };
    const item = layerOrder.find(entry => roomItemId(entry) === id);
    const actions = item && roomItemMenus.get(item);
    const tasks = apartment && !roomActivityBlocked ? householdMenu(apartmentStore?.household, homeRoomId, id, t, actions, catSeating) : undefined;
    if (!item) return tasks?.label ? { label: tasks.label, actions: tasks.actions } : undefined;
    if (tasks) return { label: itemLabel(item), actions: tasks.actions };
    return actions && { label: itemLabel(item), actions };
  }, [apartment, apartmentStore, homeRoomId, roomActivityBlocked, catPresent, catCommandActions, layerOrder, roomItemMenus, itemLabel, catSeating, t]);
  const lampSwitches = useMemo(() => !compact || !nativeRendering || decorating || !onTogglePlacedDecorationPower ? null : nativeWorld.objects.map(object => {
    const fireplace = object.modelId === 'livingFireplaceCream';
    const position = fireplace ? fireplaceLightPosition(object) : lampSwitchPosition(object);
    const item = layerOrder.find(entry => entry.kind === "decoration" && entry.instanceId === object.instanceId);
    const actions = item && roomItemMenus.get(item);
    if (!position || !item || !actions) return null;
    const point = projectWorld(position, viewport.width, topDown);
    const size = Math.max(32, Math.min(56, viewport.width * .07 * object.scale));
    return <RoomActionMenu key={`lamp-switch:${object.instanceId}`} label={fireplace ? itemLabel(item) : t('home.lampSwitch', { name: itemLabel(item) })}
      actions={actions} size={{ width: size, height: size }}
      style={{ position: 'absolute', left: viewport.width / 2 + point.x - size / 2, top: viewport.height / 2 + point.y - size / 2 }}>
      <View pointerEvents="none" style={{ width: size, height: size }}/>
    </RoomActionMenu>;
  }), [compact, nativeRendering, decorating, onTogglePlacedDecorationPower, nativeWorld, layerOrder, roomItemMenus, viewport.width, viewport.height, topDown, itemLabel, t]);

  const showEditor = editorTab !== null;
  const quickPick = decorating && roomVisible && !movingItem && !showEditor && !!onPlaceStoredItem;
  const choices = useMemo(() => {
    if (!showEditor && !quickPick) return [];
    const available = storedModelRows(storedItems).filter(({ target }) =>
      target.kind !== 'decoration' || canPlaceInRoom(target.id, homeRoomId)).reverse();
    const size = showEditor ? 72 : 54;
    return (showEditor ? available : available.slice(0, 8)).map(entry => {
      const { kind, id } = entry.target;
      return { ...entry,
        label: t(`store.${kind}Name.${id}`).replace(/\n/g, ' '),
        picture: kind === 'bed' ? <Image source={getCatBedSource(id)} style={{ width: size, height: size }} resizeMode="contain"/>
          : kind === 'toy' ? <ToySpriteImage toyId={id as CatToyId} size={size} still/>
            : <DecorationSpriteImage decorationId={id as CatDecorationId} size={size} still/>,
      };
    });
  }, [showEditor, quickPick, storedItems, homeRoomId, t]);
  return (
    <View style={[styles.stage, compact && styles.stageCompact, (sceneSlide || apartmentStore) && styles.transparentScene]}>
      {!compact ? (
        <View style={styles.nameHeader}>
          <Text style={styles.nameText}>{name}</Text>
          <Text style={styles.levelText}>
            {t("pet.level", { level: stats.level })}
          </Text>
        </View>
      ) : null}

      <View style={styles.petColumnMeasure} onLayout={handleAvatarLayout}>
        <View style={[styles.petColumn, compact && styles.petColumnCompact]}>
          <GestureDetector gesture={roomGesture}>
          <View collapsable={false}
            style={[
              styles.avatarWrap,
              compact && styles.avatarWrapCompact,
              (sceneSlide || apartmentStore) && styles.transparentScene,
            ]}
          >
            <Animated.View style={[compact ? StyleSheet.absoluteFill : { width: "100%", minHeight: displayWidth }, !apartmentStore && { backgroundColor: GameColors.background }]}
              onLayout={event => {
                const { width, height } = event.nativeEvent.layout;
                setViewport({ width, height });
              }}>
            <View style={compact ? [StyleSheet.absoluteFill, { bottom: editingFrame.overlap, overflow: 'hidden' }] : { width: '100%' }}>
            <Animated.View style={[compact ? [StyleSheet.absoluteFill, { bottom: -editingFrame.overlap }] : { width: "100%", minHeight: displayWidth, alignItems: "center" }, compact && usesNativeCat ? sceneZoomStyle : undefined]}>
            {usesNativeCat && compact && simpleGraphics ? <>
              <Image source={getCatRoomSource(roomId)} resizeMode="contain" style={{ position: 'absolute', width: viewport.width, height: viewport.width, top: (viewport.height - viewport.width) / 2 }}/>
              {floorId && floorId !== roomId && <RoomFloorOverlay floorId={floorId} size={viewport.width} top={(viewport.height - viewport.width) / 2} />}
              {worldClock && <WorldRoomTint clock={worldClock} roomId={roomId} size={viewport.width} top={(viewport.height - viewport.width) / 2}/>}
              <SimpleLampLight world={nativeWorld}/>
              {movingItem && <Pressable style={StyleSheet.absoluteFill} accessible={false}
                onPress={({ nativeEvent }) => tapDestination(nativeEvent.locationX, nativeEvent.locationY)} />}
              <Text pointerEvents="none" style={styles.graphicsHint}>{t('recovery.graphicsHint')}</Text>
            </> : null}
            {usesNativeCat && compact && nativeRendering && nativeSceneMounted ? <Pressable style={StyleSheet.absoluteFill} onPress={handleFloorTap} accessible={false}>
              <ApartmentRoom store={apartmentStore} puzzleClock={invite?.clock} topDown={overhead} activity={activityOptions} editingY={editingFrame.y}
                x={sceneX} y={sceneY} centerAtZoom={stage.centerAtZoom} menu={menuFor}>
              <NativeRoomScene onHouseholdLine={receiveLine} petting={petting ? petControls : undefined} careView={careView} manualScale={sceneScale} featherTouch={guidingFeather ? featherTouch : undefined} homeRoomId={homeRoomId} pickerRef={nativePicker} worldClock={worldClock} editingObject={editingObject} previewReset={previewReset} dragMotion={dragMotion} dragBase={dragBase} spotlightAim={spotlightAim} entryId={roomEntry?.id} initialCatPosition={entryPosition} onSceneReady={handleSceneReady} world={visualNativeWorld} roomId={roomId} floorId={floorId} skinId={catSkinId} catPresent={catPresent} paused={!roomVisible} transitioning={!!sceneSlide} editing={decorating}
              apartmentArea={apartmentArea}
              surroundings={surroundings}
              followCat={!!roomActivity?.plan.userRequested && !roomActivity.plan.ambientPeriod}
              hungry={activityOptions.hungry}
              commandAttention={roomVisible && catPresent ? commandAttention : undefined} playback={activityPlayback ?? playback} travel={roomActivity?.plan.steps[roomActivity.stepIndex].native}
              activityKey={roomActivity ? roomActivityStepKey(roomActivity) : undefined}
              onRoomStepComplete={completeNativeStep}
              playingId={roomActivity?.plan.targetInstanceId} playContact={roomActivity?.plan.steps[roomActivity.stepIndex].animation === "batToy"}
              onReleaseBall={releaseSofaBall} onObjectPosition={handleNativeObjectPosition}
              onPosition={handleNativePetPosition}
              onContactPosition={updateNativeHeight}
              onAnimationComplete={roomActivity ? undefined : onAnimationComplete} onStepComplete={roomActivity ? undefined : onStepComplete} /></ApartmentRoom></Pressable> : null}
            <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, careOverlayStyle]}>
            {queuedSpark && <RoomSpark x={viewport.width / 2 + queuedSpark.x} y={viewport.height / 2 + queuedSpark.y}/>}
            {spark && <RoomSpark caught={sparkCaught} x={viewport.width / 2 + spark.x} y={viewport.height / 2 + spark.y}/>}
            {visibleRoomItemLayers}
            {compact ? roomPetLayer : petCluster}
            {guidingFeather && <FeatherDragSurface touch={featherTouch} width={viewport.width} height={viewport.height}/>}
            {overlayFeedback && <RoomPlacementOverlay topDown={topDown} visible={!!activeFeedback && !(draggingRoomItem && activeFeedback.rearranging)}
              world={nativeWorld} feedback={overlayFeedback} dragMotion={dragMotion} dragBase={dragBase}/>}
            {usesNativeCat && compact && nativeRendering && nativeSceneMounted && decorating && roomVisible &&
              <NativeRoomEditor zoom={zoom} cameraGesture={roomGesture} base={dragBase} motion={dragMotion} measure={measureDrag} prepare={prepareNativeDrag} stop={stopNativeDrag} pick={pickEditingItem} anchor={nativeDragAnchor}
                select={selectNativeItem} move={moveNativeItem} commit={commitNativeDrag} discard={discardNativeDrag}
                tap={(point, id) => {
                  if (!tapToMove && id) {
                    if (!placementDraft && groupIds.length < 2) setOverlapChoices(ambiguousRoomItems(nativeWorld, id,
                      { x: point.x - viewport.width / 2, y: point.y - viewport.height / 2 }, zoom, topDown));
                    return;
                  }
                  tapDestination(point.x, point.y);
                }}
                pan={(dx, dy) => {
                  if (tapToMove) return;
                  const camera = clampRoomEditingCamera(panOrigin.current.x + dx * zoom, panOrigin.current.y + dy * zoom,
                    cameraZoom, viewport.width, viewport.height, editingFrame.overlap, editingToolbarHeight);
                  sceneX.set(camera.x); sceneY.set(camera.y);
                }}/>}
            {compact && nativeRendering && !decorating && onTogglePlacedDecorationPower && <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: ROOM_MENU_OPEN_Z_INDEX }]}>
              {lampSwitches}
            </View>}
            {compact && usesNativeCat && nativeRendering && nativeSceneMounted && roomVisible && !sceneSlide &&
              !decorating && !guidingFeather && !petting && !roomActivityBlocked &&
              <NativePlantTargets key={homeRoomId} world={nativeWorld} careView={careView} pick={stage.pickNativeItem}
                menuFor={menuFor}/>}
            </Animated.View>
            {apartment && apartmentStore && roomVisible && !sceneSlide && !roomActivityBlocked &&
              <ApartmentTouches store={apartmentStore} room={homeRoomId} onFloor={handleFloorTap}
                onVisit={onVisitHomeRoom} reduceMotion={reduceMotion}/>}
            </Animated.View>
            </View>
            {roomVisible && !decorating && mealProgress != null ? <Animated.View testID="meal-progress" pointerEvents="none"
              accessible accessibilityRole="progressbar" accessibilityLabel={t('home.mealProgress')}
              accessibilityValue={{ min: 0, max: mealProgress.total, now: mealProgress.bites,
                text: t('home.mealBites', { count: mealProgress.bites, total: mealProgress.total }) }}
              style={[styles.mealProgress, mealRingStyle]}>
              <MealProgressRing bites={mealProgress.bites} total={mealProgress.total} />
            </Animated.View> : null}
            {conversation ? (
              <Animated.View collapsable={false} pointerEvents={conversation.puzzle ? 'box-none' : 'none'} onLayout={measureDialogue} style={[styles.speechOverlay, { alignItems: 'center' }, dialogueStyle]}>
                {conversation.puzzle && invite ? (
                  <Pressable testID="household-puzzle" accessibilityRole="button" hitSlop={6}
                    accessibilityLabel={t('home.conversation.' + conversation.key)} accessibilityHint={t('home.solvePuzzle')}
                    onPress={invite.play} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                    <PetSpeechBubble centered puzzle message={t('home.conversation.' + conversation.key)} />
                  </Pressable>
                ) : <PetSpeechBubble centered key={conversation.key} message={t('home.conversation.' + conversation.key)} />}
              </Animated.View>
            ) : null}
            {compact && usesNativeCat && visibleSpeech ? (
              <Animated.View collapsable={false} pointerEvents="none" onLayout={handleSpeechLayout} style={[styles.speechOverlay, speechPositionStyle]}>
                <PetSpeechBubble message={visibleSpeech} />
              </Animated.View>
            ) : null}
            </Animated.View>
            {activeBall && <View pointerEvents="none" style={styles.ballHint} testID="ball-swipe-hint">
              <AppIcon name="paw" size={18}/><Text style={styles.ballHintText}>{t('home.ballSwipeHint')}</Text>
            </View>}
            {petting && <CatPettingSurface petting={petControls} camera={projectedCamera} reduceMotion={reduceMotion} />}
            {compact && usesNativeCat && !petting && !sceneSlide?.outgoing && !roomToolbar ? (
              onOpenStore && !decorating ? <Pressable style={styles.decorateButton}
                disabled={!!sceneSlide || waitingToDecorate}
                accessibilityRole="button" accessibilityLabel={t("home.a11yStore")}
                onPress={onOpenStore}>
                  <AppIcon name="store" size={moderateScale(22)} />
                  <Text style={styles.decorateLabel}>{t("home.shop")}</Text>
              </Pressable> :
              <Pressable style={[styles.decorateButton, decorating && styles.decorateButtonActive]}
                disabled={!!sceneSlide || waitingToDecorate || roomActivity?.plan.kind === "roomTravel"}
                onPress={() => {
                  setSelectedMoveItem(null); setEditorTab(null); setRotationPreview(null); setSpotlightPreview(null);
                  if (!decorating && roomActivity) { setWaitingToDecorate(true); stopActivity(); }
                  else setDecorating(!decorating);
                }}
                accessibilityRole="button" accessibilityLabel={t(decorating ? "home.finishDecorating" : "home.decorateRoom")}
                accessibilityState={{ selected: decorating, disabled: waitingToDecorate }}>
                <AppIcon name={decorating ? "check" : "sofa"} size={moderateScale(22)} />
                <Text style={styles.decorateLabel}>{t(decorating ? "home.finishDecorating" : "home.decorateRoom")}</Text>
              </Pressable>
            ) : null}
            {blockedActivity && !onRoomActivityFailure && roomVisible && catPresent && !decorating && !roomActivityBlocked && !sceneSlide &&
              <View style={styles.activityNotice}>
                <RoomActivityNotice name={name} target={blockedItem ? itemLabel(blockedItem) : undefined}
                  onMove={() => moveBlockedFurniture(blockedItem)} onDismiss={clearBlockedActivity} />
              </View>}
            <RoomControlsTransition visible={decorating} instant={reduceMotion || !roomVisible || (compact && usesNativeCat)} offsetY={-6}
              style={[styles.editorToolbar, { top: moderateScale(roomToolbar ? 10 : 60) }]}>
              {onOpenStore && !roomToolbar && <Pressable style={styles.editorToolbarButton} disabled={!!sceneSlide}
                onPress={onOpenStore} accessibilityRole="button" accessibilityLabel={decorating ? t("home.a11yStore") : undefined}>
                <AppIcon name="store" size={22} /><Text style={styles.decorateLabel}>{t("home.shop")}</Text>
              </Pressable>}
              {roomEditor && <Pressable style={styles.editorToolbarButton}
                disabled={!roomEditor.canUndo || !!spotlightPreview}
                accessibilityRole="button" accessibilityLabel={t("home.undo")}
                accessibilityState={{ disabled: !roomEditor.canUndo || !!spotlightPreview }}
                onPress={() => { cancelMove(); setGroupIds([]); roomEditor.undo(); }}>
                <AppIcon name="undo" size={22} style={{ opacity: roomEditor.canUndo && !spotlightPreview ? 1 : .35 }} />
                <Text style={[styles.decorateLabel, (!roomEditor.canUndo || !!spotlightPreview) && { color: GameColors.textMuted }]}>{t("home.undoShort")}</Text>
              </Pressable>}
              <Pressable style={styles.editorToolbarButton} onPress={() => setEditorTab('placed')}
                accessibilityRole="button" accessibilityLabel={decorating ? t("home.roomTools") : undefined}>
                <AppIcon name="chair" size={21}/><Text numberOfLines={1} adjustsFontSizeToFit style={styles.decorateLabel}>{t("home.placedItems")}</Text>
              </Pressable>
              <Pressable style={styles.editorToolbarButton} onPress={() => setEditorTab('stored')}
                accessibilityRole="button" accessibilityLabel={decorating ? t("home.storedItems") : undefined}>
                <AppIcon name="box" size={21}/><Text numberOfLines={1} adjustsFontSizeToFit style={styles.decorateLabel}>{t("home.storedItems")}</Text>
              </Pressable>
            </RoomControlsTransition>
          </View>
          </GestureDetector>

          <View style={[styles.roomControls, compact && usesNativeCat && styles.roomControlsSlot,
            compact && usesNativeCat && decorating && { height: editingDockHeight, marginTop: moderateScale(74) - editingDockHeight },
            sceneSlide?.outgoing && styles.hiddenStats]}>
          {compact ? <View pointerEvents="none" style={styles.roomBottomShadowClip}>
            <View style={styles.roomBottomShadow} />
          </View> : null}
          <RoomControlsTransition visible={!decorating} instant={reduceMotion || !roomVisible || (compact && usesNativeCat)} offsetY={6}
            style={[styles.stats, compact && styles.statsCompact]}>
            <PetStatsPanel stats={stats} wisdom={wisdom} compact={compact} visible={roomVisible && !decorating} onOpenMathStats={onOpenMathStats} />
          </RoomControlsTransition>
          <RoomControlsTransition visible={decorating} instant={reduceMotion || !roomVisible || (compact && usesNativeCat)} offsetY={8}
            style={[styles.moveControlsSlot, compact && styles.moveControlsSlotCompact, compact && usesNativeCat && { height: editingDockHeight }]}>
          <ScrollView style={compact && usesNativeCat ? { height: editingDockHeight } : undefined}
            bounces={false} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          <RoomToolTransition panelKey={rotationPreview ? "turn" : spotlightPreview ? "spotlight" : movingItem ? roomLayerItemKey(movingItem) : "welcome"}>
          {rotationPreview ? <RoomRotationControls key={roomItemId(rotationPreview.item)}
            placementAllowed={rotationPlacement.allowed} name={itemLabel(rotationPreview.item)}
            degrees={rotationPreview.degrees} simpleGraphics={simpleGraphics}
            onPreview={degrees => setRotationPreview(current => current ? { ...current, degrees } : null)}
            onClose={() => {
              if (pendingMove || placementDraft) {
                const group = rotationPlacement.allowed ? rotationPlacement.objects : undefined;
                const root = group?.[0] ?? rotationOrigin;
                if (root) {
                  setRoomPreview(editingObject, { ...root, editingChildren: group ? group.slice(1) : root.editingChildren });
                  setPlacementFeedback(getPlacement().feedback(root));
                }
              }
              setRotationPreview(null); setRotationOrigin(undefined);
            }} onCommit={degrees => {
              // Validate the released angle itself, including a tap before preview rerenders.
              const result = resolveRotation(rotationPreview.item, degrees);
              if (result.allowed && !pendingMove && !placementDraft) {
                const id = roomItemId(rotationPreview.item);
                commitObjects(roomSupportGroup(result.world.objects, [id, ...groupIds]));
              }
            }} /> : spotlightPreview ? <RoomSpotlightControls key={spotlightPreview.instanceId} simpleGraphics={simpleGraphics}
            name={t(`store.decorationName.${decorationsById.get(spotlightPreview.instanceId)?.decorationId}`)}
            angle={spotlightPreview.angle} swivel={spotlightPreview.swivel}
            onPreview={(angle, swivel) => {
              // Updating a native preview never rebuilds the room or its physics.
              setSpotlightAim(spotlightAim, { instanceId: spotlightPreview.instanceId, angle, swivel });
            }}
            onClose={() => setSpotlightPreview(null)} onApply={(angle, swivel) => {
              onAimPlacedSpotlight?.(spotlightPreview.instanceId, angle, swivel);
              setSpotlightPreview(null);
            }} /> : movingItem ? <RoomItemMoveControls key={roomLayerItemKey(movingItem)} name={groupIds.length > 1 ? t('home.selectedGroup', { count: editingIds.length }) : itemLabel(movingItem)} picture={itemPicture(movingItem, 44)} feedback={editNotice ?? placementMessage} feedbackError={activeFeedback ? roomPlacementStatus(activeFeedback) === 'blocked' : !!editNotice}
            color={movingItem.kind === 'bed' ? props.bedColor : movingItem.kind === 'decoration' ? decorationsById.get(movingItem.instanceId)?.furnitureColor : undefined}
            onColor={groupIds.length <= 1 && props.onSetFurnitureColor &&
              (movingItem.kind === 'bed' || (movingItem.kind === 'decoration' && furnitureSurfaces(movingItem.decorationId)))
              ? value => props.onSetFurnitureColor?.(roomItemId(movingItem), value) : undefined}
            rotationDegrees={getRoomItemRotation({ bedId, bedRotationDegrees, placedDecorations, placedToys }, movingItem)}
            onRotate={onSetRoomItemRotation && canTurnItem(movingItem) ? () => openRotation(movingItem) : undefined}
            onFaceWall={stage.nativeWorldOptions.onlyWall === undefined && movingItem.kind === "decoration" && isWindowDecorationId(movingItem.decorationId) && onFlipPlacedDecorationWall
              ? () => { setPlacementFeedback(undefined); onFlipPlacedDecorationWall(movingItem.instanceId); } : undefined}
            draft={!!placementDraft} externalHint={!!placementDraft && !!roomToolbar && !canUseSurface} canUseSurface={canUseSurface}
            sizePercent={movingItem && selectedScale !== undefined ? Math.round(100 * selectedScale / defaultRoomItemScale(movingItem, bedId)) : undefined}
            onDefaultSize={() => resizeSelection(movingItem, 'default')}
            onFitWall={wallLimit === undefined ? undefined : () => resizeSelection(movingItem, 'fit')}
            canGrow={selectedScale === undefined ? undefined : wallLimit !== undefined ? selectedScale < wallLimit - .001
              : canScaleDecorationUp(selectedScale, movingItem.kind === 'decoration' ? movingItem.decorationId : undefined)}
            canShrink={selectedScale === undefined ? undefined : canScaleDecorationDown(selectedScale, movingItem.kind === "decoration" ? movingItem.decorationId : undefined)}
            onQuickTurn={onSetRoomItemRotation ? () => quickTurn(movingItem) : undefined}
            pending={pendingMove || !!placementDraft} placementAllowed={!!activeFeedback && roomPlacementStatus(activeFeedback) === 'ready'}
            onPlace={placePreview} onCancel={cancelMove} onTapMove={nativeRendering ? () => setTapToMove(current => !current) : undefined} tapToMove={tapToMove}
            onReplace={activeFeedback?.blockers.length && !activeFeedback.boundaries.length && !activeFeedback.unsupportedSurfaceId ? replaceBlockers : undefined}
            onPlaceAnother={spare ? () => onPlaceStoredItem?.(spare) : undefined}
            actions={selectedItemActions}
            onMove={direction => nudgeItem(movingItem, direction)} onDone={() => { cancelMove(); setSelectedMoveItem(null); setGroupIds([]); }} />
            : <View style={styles.editorWelcome}>
              {quickPick && choices.length ? <View style={styles.quickPick}>
                <Pressable style={styles.quickHeading} onPress={() => setEditorTab('stored')} accessibilityRole="button">
                  <Text style={styles.editorWelcomeTitle}>{t('home.storedItems')}</Text>
                  <AppIcon name="chevron-right" size={16}/>
                </Pressable>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
                  {choices.map(({ target, label, picture }) => <Pressable key={target.kind + ':' + target.id}
                    accessibilityRole="button" accessibilityLabel={t('home.placeStoredItem', { name: label })}
                    style={({ pressed }) => [styles.quickItem, pressed && styles.quickPressed]}
                    onPress={() => onPlaceStoredItem?.(target)}>
                    <View pointerEvents="none">{picture}</View>
                  </Pressable>)}
                </ScrollView>
                <Text style={styles.editorWelcomeHint}>{t('home.quickPickHint')}</Text>
              </View> : <>
              <AppIcon name="chair" size={30} />
              <View style={{ flex: 1, gap: 4 }}><Text style={styles.editorWelcomeTitle}>{t("home.decorateStart")}</Text>
              <Text style={styles.editorWelcomeHint}>{t("home.decorateHint")}</Text></View></>}
            </View>}
          </RoomToolTransition>
          </ScrollView>
          </RoomControlsTransition>
          </View>
          {decorating && overlapChoices.length > 1 && <RoomOverlapChooser
            items={layerOrder.filter(item => overlapChoices.includes(roomItemId(item))).map(item => ({ item, label: itemLabel(item), picture: itemPicture(item, 44) }))}
            onSelect={item => { cancelMove(); setGroupIds([]); setSelectedMoveItem(item); setOverlapChoices([]); }} onClose={() => setOverlapChoices([])}/>}
          <RoomEditorSheet tab={editorTab ?? 'placed'} setTab={setEditorTab} storedItems={showEditor ? choices : []}
            onPlaceStoredItem={target => { cancelMove(); setEditorTab(null); onPlaceStoredItem?.(target); }}
            onSelectGroup={items => { cancelMove(); setGroupIds(items.map(roomItemId)); setSelectedMoveItem(items[0]); setEditorTab(null); }}
            visible={showEditor} onClose={() => setEditorTab(null)} controls={roomEditor}
            onOpenStore={onOpenStore ? () => { setEditorTab(null); onOpenStore(); } : undefined}
            items={showEditor ? layerOrder.filter(item => !placementDraft || !isSameRoomLayerItem(item, placementDraft.item)).map(item => ({ item, label: itemLabel(item), picture: itemPicture(item) })) : []}
            onSelect={item => { cancelMove(); setGroupIds([]); setSelectedMoveItem(item); setEditorTab(null); }}
            snap={snap} onSnap={() => setSnap(current => !current)} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mealProgress: { position: 'absolute', left: 0, top: 0, zIndex: ROOM_PET_LAYER_Z_INDEX + 1, width: MEAL_RING_SIZE, height: MEAL_RING_SIZE },
  graphicsHint: { position: "absolute", bottom: 8, alignSelf: "center", color: GameColors.textMuted, fontSize: 12 },
  transparentScene: { backgroundColor: 'transparent' },
  // Hidden stats keep the viewport identical in play and decoration mode.
  roomControls: { width: "100%" },
  // Clip the shadow to the gap beneath the room, excluding its top and sides.
  roomBottomShadowClip: {
    position: "absolute", top: -moderateScale(8),
    left: -COMPACT_STAGE_INSET, right: -COMPACT_STAGE_INSET,
    height: moderateScale(8), overflow: "hidden",
  },
  roomBottomShadow: {
    position: "absolute", bottom: moderateScale(8), left: 0, right: 0,
    height: COMPACT_STAGE_RADIUS * 2, borderRadius: COMPACT_STAGE_RADIUS,
    backgroundColor: GameColors.background,
    boxShadow: [{ offsetX: 0, offsetY: 2, blurRadius: 6, color: "rgba(45, 52, 54, 0.08)" }],
  },
  roomControlsSlot: { minHeight: moderateScale(74), flexShrink: 0 },
  moveControlsSlot: { position: "absolute", bottom: 0, left: 0, right: 0, minHeight: moderateScale(104), backgroundColor: GameColors.card, borderRadius: COMPACT_STAGE_RADIUS, overflow: "hidden" },
  // Align the dock's rounded edge with the stage instead of covering its
  // inset room corners with an opaque square. Keep the scene viewport stable.
  moveControlsSlotCompact: { left: -COMPACT_STAGE_INSET, right: -COMPACT_STAGE_INSET, paddingHorizontal: COMPACT_STAGE_INSET },
  hiddenStats: { opacity: 0 },
  ballHint: { position: 'absolute', top: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    gap: 6, maxWidth: '70%', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, backgroundColor: GameColors.background },
  ballHintText: { flexShrink: 1, fontSize: 13, fontWeight: '700', color: GameColors.text },
  decorateButton: {
    position: "absolute", top: moderateScale(10), left: moderateScale(10),
    zIndex: ROOM_MENU_OPEN_Z_INDEX + 4,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: moderateScale(6),
    width: moderateScale(112), height: moderateScale(44), paddingHorizontal: moderateScale(12),
    borderRadius: moderateScale(20), backgroundColor: GameColors.card,
    borderWidth: 1, borderColor: GameColors.cardBorder,
  },
  activityNotice: { position: 'absolute', top: moderateScale(10), left: moderateScale(10), right: moderateScale(10), zIndex: ROOM_MENU_OPEN_Z_INDEX + 4 },
  editorToolbar: { position: "absolute", left: moderateScale(10), right: moderateScale(10), zIndex: ROOM_MENU_OPEN_Z_INDEX + 4, flexDirection: "row", gap: 8 },
  editorToolbarButton: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2, minHeight: 50, paddingHorizontal: 4, paddingVertical: 5, backgroundColor: GameColors.card, borderRadius: 16, borderWidth: 1, borderColor: GameColors.cardBorder },
  quickPick: { flex: 1, gap: 8 },
  quickHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  quickRow: { gap: 8 },
  quickItem: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', backgroundColor: GameColors.background, borderRadius: 16 },
  quickPressed: { backgroundColor: GameColors.cardBorder },
  editorWelcome: { flexDirection: "row", alignItems: "center", padding: 14, gap: 10, minHeight: 104 },
  editorWelcomeTitle: { fontSize: moderateScale(17), fontWeight: "700", color: GameColors.text },
  editorWelcomeHint: { fontSize: moderateScale(14), color: GameColors.textMuted },
  decorateButtonActive: { backgroundColor: GameColors.cardBorder },
  decorateLabel: { fontSize: moderateScale(13), fontWeight: "700", color: GameColors.text },
  stage: {
    backgroundColor: GameColors.card,
    borderRadius: moderateScale(20),
    paddingVertical: moderateScale(20),
    paddingHorizontal: moderateScale(20),
    alignItems: "center",
    gap: moderateScale(8),
    width: "100%",
  },
  stageCompact: {
    flex: 1,
    borderRadius: COMPACT_STAGE_RADIUS,
    paddingTop: 0,
    paddingBottom: moderateScale(10),
    paddingHorizontal: COMPACT_STAGE_INSET,
  },
  nameHeader: {
    alignItems: "center",
    gap: moderateScale(2),
  },
  nameText: {
    fontSize: moderateScale(22),
    fontWeight: "700",
    color: GameColors.text,
  },
  levelText: {
    fontSize: moderateScale(14),
    fontWeight: "600",
    color: GameColors.textMuted,
    marginTop: 2,
  },
  petColumnMeasure: {
    width: "100%",
    flex: 1,
  },
  petColumn: {
    width: "100%",
    alignItems: "center",
    gap: moderateScale(8),
  },
  petColumnCompact: {
    flex: 1,
    paddingBottom: moderateScale(2),
  },
  avatarWrap: {
    minHeight: moderateScale(120),
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    position: "relative",
    overflow: "hidden",
  },
  avatarWrapCompact: {
    flex: 1,
    width: undefined,
    alignSelf: "stretch",
    marginHorizontal: -COMPACT_STAGE_INSET,
    minHeight: moderateScale(260),
    backgroundColor: GameColors.background,
    borderRadius: COMPACT_STAGE_RADIUS,
    overflow: "hidden",
  },
  petStack: {
    width: "100%",
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  petCenterSlot: {
    alignItems: "center",
    justifyContent: "center",
  },
  speechAbovePet: {
    position: "absolute",
    bottom: "85%",
    left: moderateScale(30),
    alignItems: "flex-start",
    zIndex: 2,
  },
  speechOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    zIndex: ROOM_PET_LAYER_Z_INDEX + 1,
    width: SPEECH_WIDTH,
    alignItems: "flex-start",
  },
  avatarCluster: {
    position: "relative",
    alignItems: "center",
  },
  speechAnchor: {
    position: "absolute",
    bottom: "62%",
    left: moderateScale(20),
    alignItems: "flex-start",
    zIndex: 2,
  },
  stats: {
    width: "100%",
    gap: moderateScale(12),
  },
  statsCompact: {
    flexShrink: 0,
    gap: moderateScale(5),
    paddingTop: moderateScale(6),
  },
});
