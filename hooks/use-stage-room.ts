import { fitApartment, visibleHome } from '@/utils/apartment-world';
import type { PetAreas, PetStroke } from '@/utils/cat-petting';
import { PLAN_ROOMS } from '@/constants/apartment-layout';
import { publishRoom, type FloorPlanRooms } from '@/utils/home-floor-plan';
import type { HomeRoomNames } from '@/utils/home-room-names';
import type { FeatherTouch } from '@/utils/guided-feather';
import { registerRoomDragLatency } from '@/utils/room-drag-latency';
import { IDLE_ROOM_DRAG, roomDragAnchor, type RoomDragBase, type RoomDragMotion } from '@/utils/room-drag-motion';
import { markDecorationTiming } from '@/utils/decoration-timing';
import { resetRoomPreview } from '@/utils/native-room-preview';
import { APARTMENT_ZOOM, clampRoomCamera, roomEditingFrame, type CareView } from '@/utils/room-camera';
import type { CatTravelMotion } from '@/utils/native-cat-locomotion';
import type { RoomDecorationEntry, RoomDecorationTarget } from "@/utils/room-decoration-entry";
import { type SpotlightAim } from '@/utils/native-spotlight-aim';
import { useGraphicsMode } from "@/lib/graphics-mode";
import { canFeedForEffect } from "@/utils/pet-care";
import { type CatPlayActivity } from "@/constants/cat-play";
import { useRoomCamera, type BallHit, type BallSwipe } from "@/hooks/use-room-camera";
import { measureHomeRoom } from '@/hooks/use-home-room-viewport';
import { type NativeRoomPicker } from "@/components/pet/native/NativeRoomScene";
import type { RoomObjectEdit, RoomPlacementDraft, storedRoomItems } from '@/utils/room-edit';
import { projectWorld, buildNativeRoomWorld, type NativeRoomObject } from "@/utils/native-room-world";
import { type RoomPlacementFeedback } from '@/utils/room-item-placement';
import { useSharedValue as useDrawingSharedValue, type ISharedValue } from 'react-native-worklets-core';
import type { PuzzleClock } from '@/utils/household-invitation';
import type { RoomSceneSlide } from "@/hooks/use-room-transition";
import { DEFAULT_HOME_ROOM_ID, type HomeRoomId, type RoomEntry } from "@/constants/home-rooms";
import { type RoomEditorControls } from "@/components/pet/RoomEditorSheet";
import { type RoomActivityCommand, type RoomActivityKind } from "@/utils/room-activities";
import type { WorldClock, WorldPeriod } from '@/utils/world-clock';
import { useWorldPeriod } from '@/hooks/use-world-period';
import { getBedDisplaySize, getCatBedSource, getEquippedBedScale } from "@/constants/cat-beds";
import { ROOM_CAT_SIZE, ROOM_OBJECT_SCALE } from "@/constants/room-scale";
import { ROOM_NAVIGATION_HEIGHT } from "@/components/pet/RoomNavigation";
import type { PetPlaybackState } from "@/pet-display/types";
import type { PetStats, PetType, PlacedDecoration, PlacedToy, RoomItemOffset, RoomLayerItem } from "@/types/game";
import { isSameRoomLayerItem, normalizeRoomLayerOrder } from "@/utils/room-layer-order";
import { moderateScale } from "@/utils/scale";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useDerivedValue, useReducedMotion, useSharedValue } from "react-native-reanimated";


export const roomItemId = (item: RoomLayerItem) => item.kind === 'bed' ? 'bed' : item.instanceId;

export function byInstance<T extends { instanceId: string }>(items: readonly T[]) {
  const index = new Map<string, T>();
  for (const item of items) if (!index.has(item.instanceId)) index.set(item.instanceId, item);
  return index;
}

function compactPetWidth(petType: PetType, compact: boolean) {
  const usesNativeCat = petType === "cat";
  if (compact && usesNativeCat) {
    return moderateScale(ROOM_CAT_SIZE);
  }
  return moderateScale(compact ? 260 : 200);
}

export type RoomActivityFailureNotice = {
  roomId: HomeRoomId;
  target?: string;
  onMove: () => void;
  onDismiss: () => void;
};

export type PetStageProps = {
  placementDraft?: RoomPlacementDraft;
  onCancelPlacementDraft?: () => void;
  onCommitRoomEdit?: (edits: RoomObjectEdit[], remove?: string[]) => boolean;
  storedItems?: ReturnType<typeof storedRoomItems>;
  onPlaceStoredItem?: (target: RoomDecorationTarget) => void;
  roomToolbar?: { decorating: boolean; onDecoratingChange: (roomId: HomeRoomId, active: boolean) => void };
  decorationEntry?: RoomDecorationEntry | null;
  onDecorationEntryConsumed?: () => void;
  worldClock?: WorldClock;
  roomEditor?: RoomEditorControls;
  homeRoomId?: HomeRoomId;
  homeRoomNames?: HomeRoomNames;
  onRenameHomeRoom?: (roomId: HomeRoomId, name: string) => void;
  apartmentStore?: import("@/components/home/ApartmentViewport").ApartmentStore;
  floorPlanRef?: RefObject<FloorPlanRooms>;
  onVisitHomeRoom?: (roomId: HomeRoomId) => void;
  catHomeRoomId?: HomeRoomId;
  roomVisible?: boolean;
  puzzleInvite?: { clock: ISharedValue<PuzzleClock>; play: () => void };
  nativeSceneMounted?: boolean;
  roomEntry?: RoomEntry;
  sceneSlide?: RoomSceneSlide;
  onSceneReady?: (roomId: HomeRoomId) => void;
  onSendCatToRoom?: (roomId: HomeRoomId, ambientPeriod?: WorldPeriod, motion?: CatTravelMotion) => void;
  roomCommand?: RoomActivityCommand;
  onRequestRoomCommand?: (roomId: HomeRoomId, kind: RoomActivityKind, instanceId?: string, interactionAt?: number) => void;
  onRoomCommandAccepted?: (id: number) => void;
  onOpenStore?: () => void;
  name: string;
  petType: PetType;
  catSkinId?: string;
  stats: PetStats;
  wisdom: number;
  roomId?: string;
  floorId?: string;
  roomPetOffset?: { x: number; y: number };
  bedId?: string;
  roomBedOffset?: { x: number; y: number };
  bedFlipped?: boolean;
  bedColor?: import('@/utils/furniture-color').FurnitureColor;
  bedRotationDegrees?: number;
  bedScale?: number;
  placedToys?: PlacedToy[];
  placedDecorations?: PlacedDecoration[];
  roomLayerOrder?: RoomLayerItem[];
  ownedToyIds?: string[];
  lastInteractionAt?: number;
  roomActivityBlocked?: boolean;
  onRoomInteraction?: () => number | void;
  onRoomActivityChange?: (active: boolean, returnHome: () => void) => void;
  onFeed?: (finished: boolean, amount: number) => void;
  onRoomActivityCompleted?: (kind: RoomActivityKind, instanceId?: string) => void;
  onRoomActivityFailure?: (notice: RoomActivityFailureNotice) => void;
  onPlay?: (activity: CatPlayActivity) => void;
  speechMessage?: string | null;
  playback: PetPlaybackState;
  compact?: boolean;
  onPetPress?: () => void;
  onRoomPetOffsetChange?: (offset: { x: number; y: number }) => void;
  onRoomBedOffsetChange?: (offset: { x: number; y: number }) => void;
  onPlacedToyOffsetChange?: (instanceId: string, offset: RoomItemOffset) => void;
  onPlacedDecorationOffsetChange?: (
    instanceId: string,
    offset: RoomItemOffset,
  ) => void;
  onPlacedDecorationRemove?: (instanceId: string) => void;
  onRotatePlacedDecoration?: (instanceId: string) => void;
  onRotatePlacedToy?: (instanceId: string) => void;
  onSetFurnitureColor?: (instanceId: string, color?: import('@/utils/furniture-color').FurnitureColor) => void;
  onSetRoomItemRotation?: (item: RoomLayerItem, degrees: number, offset?: RoomItemOffset) => void;
  onFlipPlacedDecorationWall?: (instanceId: string) => void;
  onAimPlacedSpotlight?: (instanceId: string, angle: number, swivel?: number) => void;
  onTogglePlacedDecorationOpen?: (instanceId: string, roomId?: HomeRoomId) => void;
  onTogglePlacedCurtain?: (instanceId: string, roomId?: HomeRoomId) => void;
  onTogglePlacedFridge?: (instanceId: string, opening?: "full" | "ajar", roomId?: HomeRoomId) => void;
  onFlipPlacedFridgeHinge?: (instanceId: string) => void;
  onTogglePlacedDecorationPower?: (instanceId: string, roomId?: HomeRoomId) => void;
  onScalePlacedDecoration?: (
    instanceId: string,
    direction: "up" | "down",
    offset?: RoomItemOffset,
  ) => void;
  onMoveRoomLayerItem?: (item: RoomLayerItem, direction: "up" | "down") => void;
  onBedRemove?: () => void;
  onFlipBed?: () => void;
  onScaleBed?: (direction: "up" | "down", offset?: RoomItemOffset) => void;
  onPlacedToyRemove?: (instanceId: string) => void;
  onScalePlacedToy?: (instanceId: string, direction: "up" | "down", offset?: RoomItemOffset) => void;
  onOpenMathStats?: () => void;
  onAnimationComplete?: () => void;
  onStepComplete?: (stepIndex: number) => void;
};

export function useStageRoom(props: PetStageProps) {
  const {
    placementDraft, roomToolbar, worldClock, homeRoomId = DEFAULT_HOME_ROOM_ID, onVisitHomeRoom,
    catHomeRoomId = homeRoomId, roomVisible = true, sceneSlide, onSceneReady, onSendCatToRoom,
    nativeSceneMounted = true, petType, stats, roomPetOffset, bedId, roomBedOffset, bedFlipped, bedColor, bedRotationDegrees,
    bedScale, placedToys, placedDecorations, roomLayerOrder, playback, compact = false,
  } = props;

  const { t } = useTranslation();
  const usesNativeCat = petType === "cat";
  const graphicsMode = useGraphicsMode();
  const nativeRendering = graphicsMode === "3d";
  const simpleGraphics = graphicsMode === "simple";
  const [nativeHitPositions, setNativeHitPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [livePositions, setLivePositions] = useState<Record<string, { x: number; y: number }>>({});
  const catPresent = catHomeRoomId === homeRoomId;
  const reduceMotion = useReducedMotion();
  const featherTouch = useDrawingSharedValue<FeatherTouch | undefined>(undefined);
  const editingObject = useDrawingSharedValue<NativeRoomObject | undefined>(undefined);
  const previewReset = useDrawingSharedValue(0);
  const clearRoomPreview = useCallback(() => resetRoomPreview(editingObject, previewReset), [editingObject, previewReset]);
  const dragMotion = useSharedValue<RoomDragMotion>(IDLE_ROOM_DRAG);
  const dragBase = useSharedValue<RoomDragBase | undefined>(undefined);
  const dragLastAnchor = useSharedValue({ x: 0, y: 0 });
  const [releasedRoomDrag, setReleasedRoomDrag] = useState<{ id: string; anchor: { x: number; y: number } } | undefined>();
  const measureDrag = useSharedValue(false);
  useEffect(() => registerRoomDragLatency(measureDrag), [measureDrag]);
  const dragX = useDerivedValue(() => roomDragAnchor(dragBase.get(), dragMotion.get(), dragLastAnchor.get()).x);
  const dragY = useDerivedValue(() => roomDragAnchor(dragBase.get(), dragMotion.get(), dragLastAnchor.get()).y);
  const dragPosition = useMemo(() => ({ x: dragX, y: dragY }), [dragX, dragY]);
  const spotlightAim = useDrawingSharedValue<SpotlightAim | undefined>(undefined);
  const nativePicker = useRef<NativeRoomPicker | undefined>(undefined);
  const pickNativeItem = useCallback((point: { x: number; y: number }) =>
    nativePicker.current?.pick(point.x, point.y) ?? Promise.resolve(undefined), []);
  const clearLivePosition = useCallback((id: string) => setLivePositions(current => {
    if (!(id in current)) return current;
    const next = { ...current }; delete next[id]; return next;
  }), []);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const bedScaleMultiplier = getEquippedBedScale(bedScale);
  const bedSize = moderateScale(getBedDisplaySize(bedId) * bedScaleMultiplier * ROOM_OBJECT_SCALE);
  const bedSource = usesNativeCat ? getCatBedSource(bedId) : undefined;
  const roomPlacedToys = useMemo(
    () => usesNativeCat ? (placedToys ?? []) : [],
    [placedToys, usesNativeCat],
  );
  const roomPlacedDecorations = useMemo(
    () => usesNativeCat ? (placedDecorations ?? []) : [],
    [placedDecorations, usesNativeCat],
  );
  const decorationsById = useMemo(() => byInstance(roomPlacedDecorations), [roomPlacedDecorations]);
  const toysById = useMemo(() => byInstance(roomPlacedToys), [roomPlacedToys]);
  const layerOrder = useMemo(() => normalizeRoomLayerOrder({
    bedId,
    placedDecorations: roomPlacedDecorations,
    placedToys: roomPlacedToys,
    roomLayerOrder,
  }), [bedId, roomPlacedDecorations, roomPlacedToys, roomLayerOrder]);
  const [avatarWidth, setAvatarWidth] = useState(
    compactPetWidth(petType, compact),
  );
  const [localDecorating, setLocalDecorating] = useState(false);
  const decorating = roomToolbar?.decorating ?? localDecorating;
  const guidingFeather = compact && usesNativeCat && !decorating && nativeRendering && nativeSceneMounted && catPresent && roomVisible && !reduceMotion
    && playback.kind === 'segment' && playback.mood === 'playFeather';
  const petMode = compact && usesNativeCat && !decorating && nativeRendering && nativeSceneMounted && catPresent && roomVisible && !sceneSlide
    && playback.kind === 'segment' && playback.mood === 'petLean';
  const petTouch = useDrawingSharedValue<PetStroke | 'done' | undefined>(undefined);
  const petAreas = useDrawingSharedValue<PetAreas | undefined>(undefined);
  const petControls = useMemo(() => ({ touch: petTouch, areas: petAreas }), [petTouch, petAreas]);
  const sceneStatus = useRef({ roomVisible, decorating });
  useLayoutEffect(() => { sceneStatus.current = { roomVisible, decorating }; }, [roomVisible, decorating]);
  const getSceneStatus = useCallback(() => sceneStatus.current, []);
  const handleSceneReady = useCallback(() => { if (placementDraft && sceneStatus.current.roomVisible) markDecorationTiming('scenePainted'); onSceneReady?.(homeRoomId); }, [homeRoomId, onSceneReady, placementDraft]);
  const onDecoratingChange = roomToolbar?.onDecoratingChange;
  const setDecorating = useCallback((active: boolean) => {
    if (onDecoratingChange) onDecoratingChange(homeRoomId, active);
    else setLocalDecorating(active);
  }, [homeRoomId, onDecoratingChange]);
  const [waitingToDecorate, setWaitingToDecorate] = useState(false);
  const [editorTab, setEditorTab] = useState<'placed' | 'stored' | null>(null);
  const [snap, setSnap] = useState(false);
  const [selectedMoveItem, setSelectedMoveItem] = useState<RoomLayerItem | null>(null);
  const [placementFeedback, setPlacementFeedback] = useState<RoomPlacementFeedback>();
  const [editNotice, setEditNotice] = useState<string>();
  const [pendingMove, setPendingMove] = useState(false);
  const [draggingRoomItem, setDraggingRoomItem] = useState(false);
  const [tapToMove, setTapToMove] = useState(false);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [overlapChoices, setOverlapChoices] = useState<string[]>([]);
  const [spotlightPreview, setSpotlightPreview] = useState<{ instanceId: string; angle: number; swivel: number } | null>(null);
  const [rotationPreview, setRotationPreview] = useState<{ item: RoomLayerItem; degrees: number } | null>(null);
  const [rotationOrigin, setRotationOrigin] = useState<NativeRoomObject>();
  const movingItem = decorating && selectedMoveItem
    ? layerOrder.find(item => isSameRoomLayerItem(item, selectedMoveItem))
    : undefined;
  if ((!decorating || !roomVisible || !movingItem) && (pendingMove || placementFeedback || tapToMove)) {
    setPendingMove(false); setPlacementFeedback(undefined); setTapToMove(false);
  }
  // Clear transient previews when their room or selection disappears.
  if ((rotationPreview || spotlightPreview) && (!decorating || !roomVisible || !movingItem)) {
    setRotationPreview(null);
    setSpotlightPreview(null);
  }
  const displayWidth = avatarWidth;
  const hasRoomNavigation = compact && usesNativeCat && !!onVisitHomeRoom;
  useLayoutEffect(() => {
    if (hasRoomNavigation && roomVisible) measureHomeRoom(viewport.width, viewport.height);
  }, [hasRoomNavigation, roomVisible, viewport.width, viewport.height]);
  const editingDockHeight = Math.min(moderateScale(260), Math.max(160, viewport.height * .55));
  const editingToolbarHeight = moderateScale(roomToolbar ? 66 : 116);
  const editingFrame = decorating && compact && usesNativeCat
    ? roomEditingFrame(editingDockHeight, moderateScale(74), hasRoomNavigation ? ROOM_NAVIGATION_HEIGHT : 0, editingToolbarHeight)
    : { overlap: 0, scale: 1, y: 0 };
  const ballHit = useSharedValue<BallHit | undefined>(undefined);
  const ballHandler = useRef<BallSwipe | undefined>(undefined);
  const bindBallSwipe = useCallback((handler?: BallSwipe) => { ballHandler.current = handler; }, []);
  const handleBallSwipe = useCallback<BallSwipe>((...args) => ballHandler.current?.(...args), []);
  const careView = useSharedValue<CareView>({ x: 0, y: 0, scale: 1 });
  const explore = hasRoomNavigation && nativeRendering && roomVisible && !!props.floorPlanRef
    && !props.roomActivityBlocked && !decorating && !sceneSlide && !guidingFeather && !petMode;
  const stops = useMemo(() => {
    if (!explore || !viewport.width) return;
    const active = PLAN_ROOMS.find(room => room.id === homeRoomId)!;
    return PLAN_ROOMS.map(({ id, x, z }) => {
      const offset = projectWorld([active.x - x, .9, active.z - z], viewport.width);
      return { id, x: offset.x * APARTMENT_ZOOM, y: offset.y * APARTMENT_ZOOM };
    });
  }, [explore, homeRoomId, viewport.width]);
  const fit = useMemo(() => stops && props.apartmentStore && viewport.height > 0
    ? fitApartment(homeRoomId, viewport.width, viewport.height) : undefined,
  [stops, props.apartmentStore, homeRoomId, viewport.width, viewport.height]);
  const { apartmentStore } = props;
  const arrive = useCallback((id: HomeRoomId, zoom: number) => {
    // The incoming room is already mounted and may still have the detail
    // zoom and pan from an earlier visit. Match the last frame of the swipe.
    apartmentStore?.read().rooms[id]?.centerAtZoom(zoom);
    onVisitHomeRoom?.(id);
  }, [apartmentStore, onVisitHomeRoom]);
  const { x: sceneX, y: sceneY, scale: sceneScale, zoom: cameraZoom, gesture: roomGesture, centerAtZoom } = useRoomCamera(
    viewport.width, viewport.height, compact && usesNativeCat && !guidingFeather && !petMode, reduceMotion, !decorating,
    editingFrame.scale, editingFrame.y, careView, ballHit, handleBallSwipe, stops, arrive, fit);
  const zoom = cameraZoom * editingFrame.scale;
  useEffect(() => {
    if (!decorating) {
      const camera = clampRoomCamera(sceneX.get(), sceneY.get(), sceneScale.get(), viewport.width, viewport.height);
      sceneX.set(camera.x); sceneY.set(camera.y);
    }
  }, [decorating, sceneX, sceneY, sceneScale, viewport.width, viewport.height]);
  const petSceneX = useSharedValue(0);
  const petSceneY = useSharedValue(0);
  const speechHeight = useSharedValue(0);
  const hungry = stats.hunger < 30;
  const asleep = playback.kind === "segment" && playback.mood === "sleeping";
  const canFeed = canFeedForEffect(stats, asleep);
  const canSendCatToRoom = !!onSendCatToRoom;
  const period = useWorldPeriod(worldClock, (roomVisible || catPresent) && !decorating);
  const slot = hasRoomNavigation && props.floorPlanRef && nativeRendering
    ? PLAN_ROOMS.find(room => room.id === homeRoomId) : undefined;
  const nativeWorldOptions = useMemo(() => ({
      onlyWall: slot?.onlyWall, backWallEnd: slot?.backWallEnd, leftWindowEnd: slot?.leftWindowEnd, windowSides: slot?.windowSides,
      width: viewport.width, height: viewport.height, petSize: displayWidth, sizeScale: moderateScale(100) / 100 * ROOM_OBJECT_SCALE,
      homeOffset: roomPetOffset, bedId, bedOffset: roomBedOffset, bedColor, bedFlipped, bedScale,
      bedRotationDegrees, decorations: roomPlacedDecorations, toys: roomPlacedToys, livePositions, layerOrder: roomLayerOrder,
    }), [slot, bedFlipped, bedColor, bedRotationDegrees, bedId, bedScale, displayWidth, livePositions, roomBedOffset, roomPetOffset, roomPlacedDecorations, roomPlacedToys, roomLayerOrder, viewport.height, viewport.width]);
  const savedNativeWorld = useMemo(() => {
    const world = buildNativeRoomWorld(nativeWorldOptions);
    return props.apartmentStore ? visibleHome(world) : world;
  }, [nativeWorldOptions, props.apartmentStore]);
  // All stages already resolve placement, including the 2D fallback.
  // Share the results without rebuilding navigation or re-rendering sibling rooms.
  const { floorPlanRef, floorId, roomId } = props;
  useLayoutEffect(() => {
    if (!floorPlanRef || !viewport.width || !viewport.height) return;
    publishRoom(floorPlanRef, homeRoomId, { wallId: roomId, floorId: floorId ?? roomId, objects: savedNativeWorld.objects, home: savedNativeWorld.home });
  }, [floorPlanRef, homeRoomId, floorId, roomId, savedNativeWorld, viewport.width, viewport.height]);
  useLayoutEffect(() => () => {
    if (floorPlanRef) publishRoom(floorPlanRef, homeRoomId);
  }, [floorPlanRef, homeRoomId]);

  return {
    t, usesNativeCat, graphicsMode, nativeRendering, simpleGraphics, nativeHitPositions, setNativeHitPositions,
    setLivePositions, catPresent, reduceMotion, featherTouch, editingObject, previewReset, clearRoomPreview,
    dragMotion, dragBase, dragLastAnchor, setReleasedRoomDrag, releasedRoomDrag, measureDrag, dragPosition,
    spotlightAim, nativePicker, pickNativeItem, clearLivePosition, viewport, setViewport, bedSize, bedSource,
    roomPlacedDecorations, decorationsById, toysById, layerOrder, avatarWidth,
    setAvatarWidth, decorating, guidingFeather, petMode, petControls, getSceneStatus, handleSceneReady, setDecorating,
    setWaitingToDecorate, waitingToDecorate, setEditorTab, editorTab, snap, setSnap, setSelectedMoveItem,
    selectedMoveItem, placementFeedback, setPlacementFeedback, setEditNotice, editNotice, setPendingMove,
    pendingMove, setDraggingRoomItem, draggingRoomItem, setTapToMove, tapToMove, groupIds, setGroupIds,
    setOverlapChoices, overlapChoices, setSpotlightPreview, spotlightPreview, rotationPreview, setRotationPreview,
    rotationOrigin, setRotationOrigin, movingItem, displayWidth, hasRoomNavigation, editingDockHeight,
    editingToolbarHeight, editingFrame, ballHit, bindBallSwipe, careView, sceneX, sceneY, sceneScale, roomGesture, centerAtZoom,
    cameraZoom, zoom, petSceneX, petSceneY, speechHeight, hungry, asleep, canFeed, canSendCatToRoom, period,
    nativeWorldOptions, savedNativeWorld,
  };
}
