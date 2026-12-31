import { isWindowFixture } from '@/utils/apartment-windows';
import { sameRoomDragFeedback } from '@/utils/room-drag-feedback';
import { createRoomDragPlacement } from '@/utils/room-drag-placement';
import { createRoomFurnitureDrag } from '@/utils/room-furniture-drag';
import { roomSlideTargets } from '@/utils/room-drag-slides';
import { roomDragAnchor, snapshotRoomDragObject, type RoomDragMotion, type RoomDragPreview } from '@/utils/room-drag-motion';
import { selectedRoomItemAtPoint } from '@/utils/room-selection';
import { roomPlacementAccess } from '@/utils/room-placement-access';
import { markDecorationTiming } from '@/utils/decoration-timing';
import { setRoomPreview } from '@/utils/native-room-preview';
import { setSpotlightAim } from '@/utils/native-spotlight-aim';
import { curtainAtWindow } from '@/utils/native-curtains';
import { fitToViewport, wallScaleLimit } from '@/utils/window-sizing';
import { isWindowLightSource } from '@/utils/native-window-light';
import type { RoomPlacementDraft } from '@/utils/room-edit';
import { transformRoomObject, moveRoomSupportGroup, roomSupport, roomSupportGroup } from '@/utils/room-support';
import { catFloorPoint, catScreenPoint, hasRoomItemSupport, isSurfacePlaceable, buildNativeRoomWorld, ROOM_SPAN, NATIVE_MODEL_CATALOG, type NativeRoomObject, type Vec3 } from "@/utils/native-room-world";
import { createRoomPlacementResolver, createRoomPlacementResolverCache, roomPlacementStatus, roomItemAnchor, type RoomPlacementFeedback } from '@/utils/room-item-placement';
import { getRoomItemRotation } from "@/utils/room-rotation";
import { isCurtainDecorationId } from "@/constants/decoration-motion";
import { getBedPlacementScale, canFlipBed, canScaleBedDown, canScaleBedUp, getEquippedBedScale } from "@/constants/cat-beds";
import { isWindowDecorationId } from "@/constants/window-decorations";
import type { CatDecorationId } from "@/constants/cat-decorations";
import { isPosterDecorationId } from "@/constants/cat-decorations";
import { getToyPlacementScale, getPlacedToyScale } from "@/constants/cat-toys";
import { canFlipWallDecoration, canRotateDecoration, canScaleDecorationDown, canScaleDecorationUp, getDecorationDefaultPlacementScale, getDecorationDefaultScale, getPlacedDecorationScale, scaleDecorationBy, supportsWallFit, usesStyleVariantMenu } from "@/constants/decoration-variants";
import type { RoomLayerItem } from "@/types/game";
import { canMoveRoomLayerItem, isSameRoomLayerItem } from "@/utils/room-layer-order";
import { isRoomBackgroundDecoration } from "@/utils/room-depth";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";
import { byInstance, roomItemId, type PetStageProps, type useStageRoom } from '@/hooks/use-stage-room';
import type { useStageCommands } from '@/hooks/use-stage-cat';

function rotateRoomSelection(item: RoomLayerItem, degrees: number, origin: NativeRoomObject | undefined,
  saved: ReturnType<typeof buildNativeRoomWorld>, options: Parameters<typeof buildNativeRoomWorld>[0], groupIds: string[], topDown: boolean) {
  const id = roomItemId(item);
  const before = saved.objects.find(object => object.instanceId === id);
  if (!before) return { world: saved, allowed: false };
  const base = origin?.instanceId === id ? origin : before.supportId ? before : undefined;
  let rotated: NativeRoomObject | undefined;
  if (base) {
    // A drag or a supported object already has a world-space pivot.
    const current = getRoomItemRotation({ bedId: options.bedId, bedRotationDegrees: options.bedRotationDegrees,
      placedDecorations: options.decorations, placedToys: options.toys }, item);
    rotated = transformRoomObject(base, base.position, before.heading + degrees * Math.PI / 180 - current * Math.PI / 180);
  } else {
    // Saved wall anchors and floor offsets depend on the oriented model bounds.
    const preview = buildNativeRoomWorld({ ...options,
      bedRotationDegrees: item.kind === "bed" ? degrees : options.bedRotationDegrees,
      decorations: item.kind === "decoration" ? options.decorations.map(entry => entry.instanceId === id ? { ...entry, rotationDegrees: degrees } : entry) : options.decorations,
      toys: item.kind === "toy" ? options.toys.map(entry => entry.instanceId === id ? { ...entry, rotationDegrees: degrees } : entry) : options.toys,
    });
    rotated = preview.objects.find(object => object.instanceId === id);
  }
  const ids = roomSupportGroup(saved.objects, [id, ...groupIds]).map(object => object.instanceId);
  const resolver = createRoomPlacementResolver(saved, ids, topDown);
  const adjusted = rotated && options.width > 0 ? resolver.rotate(base ?? before, rotated) : rotated;
  if (!adjusted) return { world: saved, allowed: false };
  const objects = moveRoomSupportGroup(saved.objects, before, adjusted, groupIds);
  const moved = byInstance(objects);
  const world = { ...saved, objects: saved.objects.map(object => moved.get(object.instanceId) ?? object) };
  const allowed = objects.every(object => resolver.canPlace(object) && hasRoomItemSupport(object, world.objects));
  return { world, allowed, objects };
}

export function canTurnItem(item: RoomLayerItem) {
  return item.kind !== 'decoration' || !(isWindowDecorationId(item.decorationId) || isPosterDecorationId(item.decorationId));
}

export function defaultRoomItemScale(item: RoomLayerItem, bedId?: string) {
  if (item.kind === 'bed') return getBedPlacementScale(bedId);
  if (item.kind === 'toy') return getToyPlacementScale(item.toyId);
  const id = item.decorationId as CatDecorationId;
  return getDecorationDefaultPlacementScale(id) ?? getDecorationDefaultScale(id);
}

export function useStagePlacement(props: PetStageProps,
  stage: ReturnType<typeof useStageRoom>) {
  const {
    placementDraft, onCancelPlacementDraft, onCommitRoomEdit, roomVisible = true, bedId, roomBedOffset,
    bedRotationDegrees, bedScale, placedToys, placedDecorations, onRoomPetOffsetChange,
  } = props;
  const {
    t, setLivePositions, editingObject, clearRoomPreview, dragMotion, dragBase, dragLastAnchor, setReleasedRoomDrag,
    spotlightAim, clearLivePosition, viewport, decorationsById, toysById, layerOrder, decorating, snap,
    setSelectedMoveItem, selectedMoveItem, placementFeedback, setPlacementFeedback, setEditNotice, setPendingMove,
    pendingMove, setDraggingRoomItem, draggingRoomItem, setTapToMove, tapToMove, groupIds, setSpotlightPreview,
    spotlightPreview, rotationPreview, setRotationPreview, rotationOrigin, setRotationOrigin, movingItem,
    displayWidth, zoom, topDown, petSceneX, petSceneY, nativeWorldOptions, savedNativeWorld,
  } = stage;

  // A saved pose can reach React before the drawing thread installs its new transform.
  // Keep the accepted preview until a later edit replaces it.
  const committedPreview = useRef<{ objects: NativeRoomObject[]; settled: boolean } | undefined>(undefined);
  const [pendingVisualObjects, setPendingVisualObjects] = useState<NativeRoomObject[] | undefined>();
  const dragPlacement = useRef<{ session: number; id: string; resolve: ReturnType<typeof createRoomDragPlacement>;
    arrange: ReturnType<typeof createRoomFurnitureDrag> } | undefined>(undefined);
  const dragFeedback = useRef<RoomPlacementFeedback | undefined>(undefined);
  useLayoutEffect(() => { dragFeedback.current = placementFeedback; }, [placementFeedback]);
  const heldSnap = useRef<NativeRoomObject | undefined>(undefined);
  const selectedId = movingItem && roomItemId(movingItem);
  useLayoutEffect(() => {
    const committed = committedPreview.current;
    if (!committed) return;
    const matches = committed.objects.every(object => {
      const saved = savedNativeWorld.objects.find(item => item.instanceId === object.instanceId);
      return saved && Math.hypot(...saved.position.map((value, index) => value - object.position[index])) < .01
        && Math.abs(saved.heading - object.heading) < .001 && Math.abs(saved.scale - object.scale) < .001
        && saved.supportId === object.supportId;
    });
    if (matches) {
      committed.settled = true;
      setPendingVisualObjects(undefined);
    }
    else if (committed.settled) {
      committedPreview.current = undefined;
      setPendingVisualObjects(undefined);
      clearRoomPreview();
    }
  }, [savedNativeWorld, clearRoomPreview]);
  const resolveRotation = useCallback((item: RoomLayerItem, degrees: number, origin = rotationOrigin) =>
    rotateRoomSelection(item, degrees, origin, savedNativeWorld, nativeWorldOptions, groupIds, topDown),
  [rotationOrigin, savedNativeWorld, nativeWorldOptions, groupIds, topDown]);
  const rotationPlacement = useMemo(() => rotationPreview
    ? resolveRotation(rotationPreview.item, rotationPreview.degrees)
    : { world: savedNativeWorld, allowed: true, objects: undefined }, [resolveRotation, rotationPreview, savedNativeWorld]);
  const nativeWorld = rotationPlacement.world;
  const visualNativeWorld = useMemo(() => {
    if (!pendingVisualObjects?.length) return nativeWorld;
    const accepted = new Map(pendingVisualObjects.map(object => [object.instanceId, object]));
    const savedIds = new Set(nativeWorld.objects.map(object => object.instanceId));
    return { ...nativeWorld, objects: [
      ...nativeWorld.objects.map(object => accepted.get(object.instanceId) ?? object),
      ...pendingVisualObjects.filter(object => !savedIds.has(object.instanceId)),
    ] };
  }, [nativeWorld, pendingVisualObjects]);
  const suggestionAbort = useRef<AbortController | undefined>(undefined);
  const openRotation = useCallback((item: RoomLayerItem) => {
    suggestionAbort.current?.abort();
    const pose = editingObject.value;
    const id = roomItemId(item);
    const saved = savedNativeWorld.objects.find(object => object.instanceId === id);
    const delta = pose?.instanceId === id && saved ? (pose.heading - saved.heading) * 180 / Math.PI : 0;
    setRotationOrigin(pose);
    clearRoomPreview();
    setPlacementFeedback(undefined);
    setSelectedMoveItem(item);
    setSpotlightPreview(null);
    setRotationPreview({ item, degrees: getRoomItemRotation({ bedId, bedRotationDegrees, placedDecorations, placedToys }, item) + delta });
  }, [savedNativeWorld, bedId, bedRotationDegrees, editingObject, clearRoomPreview, placedDecorations, placedToys, setSelectedMoveItem, setRotationPreview, setSpotlightPreview, setPlacementFeedback, setRotationOrigin]);

  useEffect(() => {
    if (!spotlightPreview) setSpotlightAim(spotlightAim);
  }, [spotlightPreview, spotlightAim]);
  const editingIds = useMemo(() => roomSupportGroup(nativeWorld.objects, [
    ...(selectedMoveItem ? [roomItemId(selectedMoveItem)] : []), ...groupIds,
  ]).map(object => object.instanceId), [nativeWorld, selectedMoveItem, groupIds]);
  const resolvePlacement = useMemo(() => createRoomPlacementResolverCache(), []);
  // Every apartment room stays mounted during a run. Build its detailed
  // collision index only when an edit actually queries this layout.
  const getPlacement = useMemo(() => {
    let resolver: ReturnType<typeof resolvePlacement> | undefined;
    return () => resolver ??= resolvePlacement(nativeWorld, editingIds, topDown);
  }, [resolvePlacement, nativeWorld, editingIds, topDown]);
  const suggestionStarted = useRef<RoomPlacementDraft | undefined>(undefined);
  useEffect(() => {
    // A covered room clears its preview and cat-access feedback. Rebuild
    // both when the store closes, even if the draft identity is unchanged.
    if (!placementDraft || !movingItem || !roomVisible || viewport.width <= 0) {
      suggestionStarted.current = undefined;
      return;
    }
    if (suggestionStarted.current?.item === placementDraft.item) return;
    const id = roomItemId(placementDraft.item);
    const object = nativeWorld.objects.find(object => object.instanceId === id);
    if (!object) return;
    suggestionStarted.current = placementDraft;
    markDecorationTiming('roomMounted');
    const controller = new AbortController(); suggestionAbort.current = controller;
    const frame = requestAnimationFrame(() => {
      setPendingMove(true);
      setRoomPreview(editingObject, object);
      // The starting pose can overlap another item until the search finishes.
      setPlacementFeedback({ candidate: object, blockers: [], boundaries: [], access: 'searching' });
      markDecorationTiming('initialPreviewReady');
      void (async () => {
      const window = isCurtainDecorationId(object.modelId) && nativeWorld.objects.find(other => isWindowLightSource(other.modelId) && other.wallAxis === object.wallAxis);
      const fitted = window ? curtainAtWindow(object, window) : undefined;
      const placement = getPlacement();
      const suggestion = fitted && placement.canPlace(fitted) ? fitted : await placement.nearestFreeAsync(object, controller.signal, true);
      if (controller.signal.aborted) return;
      markDecorationTiming('suggestionReady');
      controller.abort();
      const candidate = suggestion ?? object;
      setRoomPreview(editingObject, { ...candidate, position: [...candidate.position] });
      setPlacementFeedback(placement.feedback(candidate));
    })(); });
    return () => { if (!controller.signal.aborted) suggestionStarted.current = undefined; controller.abort(); cancelAnimationFrame(frame); };
  }, [placementDraft, roomVisible, viewport.width, nativeWorld, getPlacement, editingObject, movingItem, setPendingMove, setPlacementFeedback]);
  const cancelMove = useCallback(() => {
    dragPlacement.current = undefined;
    committedPreview.current = undefined;
    setPendingVisualObjects(undefined);
    dragBase.set(undefined); setDraggingRoomItem(false);
    setReleasedRoomDrag(undefined);
    suggestionAbort.current?.abort(); heldSnap.current = undefined;
    clearRoomPreview();
    setPendingMove(false); setTapToMove(false); setPlacementFeedback(undefined); setEditNotice(undefined);
    setRotationPreview(null); setSpotlightPreview(null);
    onCancelPlacementDraft?.();
  }, [dragBase, setDraggingRoomItem, setReleasedRoomDrag, clearRoomPreview, setPendingMove, setTapToMove, setPlacementFeedback, setEditNotice, setRotationPreview, setSpotlightPreview, onCancelPlacementDraft]);
  const accessCache = useRef<{ key: string; optional: boolean; result: ReturnType<typeof roomPlacementAccess> } | undefined>(undefined);
  const checkAccess = useCallback((objects: NativeRoomObject[], remove: string[] = [], includeOptional = false) => {
    const start = catFloorPoint({ x: petSceneX.get(), y: petSceneY.get() }, nativeWorld);
    const key = JSON.stringify([start, placementDraft?.item, nativeWorld.objects.map(object => [object.instanceId, object.position, object.heading, object.scale]),
      objects.map(object => [object.instanceId, object.position, object.heading, object.scale]), remove]);
    if (accessCache.current?.key === key && (!includeOptional || accessCache.current.optional)) return accessCache.current.result;
    const changes = byInstance(objects);
    const after = { ...nativeWorld, objects: nativeWorld.objects.filter(object => !remove.includes(object.instanceId))
      .map(object => changes.get(object.instanceId) ?? object) };
    // A suggested starting pose is not part of the player's saved layout.
    const before = placementDraft ? { ...nativeWorld,
      objects: nativeWorld.objects.filter(object => object.instanceId !== roomItemId(placementDraft.item)) } : nativeWorld;
    const result = roomPlacementAccess(before, after, start, includeOptional);
    accessCache.current = { key, result, optional: includeOptional };
    return result;
  }, [nativeWorld, petSceneX, petSceneY, placementDraft]);
  const itemScale = useCallback((item: RoomLayerItem) => {
    if (item.kind === 'bed') return getEquippedBedScale(bedScale);
    if (item.kind === 'toy') return getPlacedToyScale(toysById.get(item.instanceId)!);
    return getPlacedDecorationScale(fitToViewport(decorationsById.get(item.instanceId)!, viewport.width, nativeWorldOptions.sizeScale, nativeWorldOptions.backWallEnd, nativeWorldOptions.leftWindowEnd));
  }, [bedScale, toysById, decorationsById, viewport.width, nativeWorldOptions.sizeScale, nativeWorldOptions.backWallEnd, nativeWorldOptions.leftWindowEnd]);

  const commitObjects = useCallback((objects: NativeRoomObject[], remove: string[] = [], motion?: RoomDragMotion) => {
    if (!onCommitRoomEdit) return false;
    const access = checkAccess(objects, remove);
    if (access.blockedExit) {
      setPlacementFeedback(current => current ? { ...current, access: 'blocked' } : current);
      setEditNotice(t('home.catExitWarning')); setPendingMove(true); return false;
    }
    const edits = objects.map(object => {
      const original = savedNativeWorld.objects.find(item => item.instanceId === object.instanceId)!;
      const item = layerOrder.find(item => roomItemId(item) === object.instanceId);
      // Offsets always use the original room projection, independent of the editing camera.
      const point = roomItemAnchor(object, viewport.width);
      const size = object.scale * viewport.width * NATIVE_MODEL_CATALOG[object.modelId].renderScale / ROOM_SPAN;
      const parent = object.supportId && (objects.find(item => item.instanceId === object.supportId)
        ?? nativeWorld.objects.find(item => item.instanceId === object.supportId));
      return { instanceId: object.instanceId,
        offset: { x: point.x / Math.max(1, (viewport.width - size) / 2), y: point.y / Math.max(1, (viewport.height - size) / 2) },
        rotationDegrees: (item ? getRoomItemRotation({ bedId, bedRotationDegrees, placedDecorations, placedToys }, item) : 0)
          + (object.heading - original.heading) * 180 / Math.PI,
        support: parent ? roomSupport(object, parent) : undefined,
        scale: (item ? itemScale(item) : 1) * object.scale / original.scale };
    });
    const root = objects[0];
    committedPreview.current = root ? { objects, settled: false } : undefined;
    setPendingVisualObjects(root ? objects : undefined);
    const committedPose: RoomDragPreview | undefined = root ? { ...root, editingChildren: objects.slice(1), releaseSession: motion?.session,
      dragSample: motion?.measure ? { session: motion.session, sequence: motion.sequence, inputAt: motion.at, phase: 'release' } : undefined } : undefined;
    setRoomPreview(editingObject, committedPose);
    const accepted = onCommitRoomEdit(edits, remove);
    if (!accepted) {
      committedPreview.current = undefined;
      setPendingVisualObjects(undefined);
      clearRoomPreview();
      setEditNotice(t('home.layoutChanged'));
    } else {
      heldSnap.current = undefined; setPendingMove(false); setPlacementFeedback(undefined); setTapToMove(false);
    }
    return accepted;
  }, [onCommitRoomEdit, savedNativeWorld, nativeWorld, layerOrder, viewport, bedId, bedRotationDegrees, placedDecorations, placedToys, editingObject, clearRoomPreview, itemScale, setPendingMove, setPlacementFeedback, setTapToMove, checkAccess, setEditNotice, t]);
  const previewPlacement = useCallback((id: string, point: { x: number; y: number }, snapping = true, session?: number) => {
    const captured = dragPlacement.current;
    const resolved = captured?.id === id && captured.session === session ? captured.resolve(point) : undefined;
    const previous = editingObject.value?.instanceId === id ? editingObject.value : undefined;
    const preview = resolved ? { object: resolved.object, point, snapped: false,
      feedback: { ...getPlacement().feedback(resolved.object), unsupportedSurfaceId: resolved.unsupportedSurfaceId } }
      : getPlacement().preview(id, point, zoom, heldSnap.current, snapping, previous);
    const original = nativeWorld.objects.find(object => object.instanceId === id);
    if (!preview || !original) return undefined;
    const plan = resolved && captured?.arrange?.(preview.object, preview.feedback);
    if (plan) {
      const object = plan.objects[0];
      return { ...plan, object, point, accepted: true,
        feedback: { candidate: object, snapped: plan.snapped, rearranging: !!plan.displaced.length, blockers: [], boundaries: [] } };
    }
    if (!resolved) heldSnap.current = preview.snapped ? preview.object : undefined;
    const objects = moveRoomSupportGroup(nativeWorld.objects, original, preview.object, groupIds);
    const details = objects.map(object => object === preview.feedback.candidate ? preview.feedback : getPlacement().feedback(object));
    const feedback = { candidate: preview.object, snapped: preview.snapped, unsupportedSurfaceId: preview.feedback.unsupportedSurfaceId, boundaries: [...new Set(details.flatMap(detail => detail.boundaries))],
      blockers: [...new Map(details.flatMap(detail => detail.blockers).map(blocker => [blocker.instanceId, blocker])).values()] };
    return { ...preview, objects, displaced: [], feedback, accepted: !feedback.boundaries.length && !feedback.blockers.length && !feedback.unsupportedSurfaceId };
  }, [getPlacement, nativeWorld, groupIds, zoom, editingObject]);
  const resizeSelection = useCallback((item: RoomLayerItem, direction: 'up' | 'down' | 'default' | 'fit') => {
    const id = roomItemId(item);
    const original = nativeWorld.objects.find(object => object.instanceId === id);
    if (!original) return;
    const before = editingObject.value?.instanceId === id ? editingObject.value : original;
    suggestionAbort.current?.abort();
    const currentScale = itemScale(item);
    const previewScale = currentScale * before.scale / original.scale;
    const limit = supportsWallFit(before.modelId) ? wallScaleLimit(before.modelId, nativeWorld.width, nativeWorldOptions.sizeScale, before.wallEnd) : Infinity;
    let adjusted: NativeRoomObject | undefined;
    if (direction === 'fit') {
      adjusted = getPlacement().fitWall(before, previewScale, limit);
    } else {
      const scale = direction === 'default' ? defaultRoomItemScale(item, bedId)
        : scaleDecorationBy(previewScale, direction, item.kind === 'decoration' ? item.decorationId : undefined);
      if (scale <= limit + .001) {
        const next = transformRoomObject(before, before.position, before.heading, original.scale * scale / currentScale);
        adjusted = getPlacement().resize(before, next);
      }
    }
    if (!adjusted) { setEditNotice(t('home.resizeBlocked')); return; }
    const objects = moveRoomSupportGroup(nativeWorld.objects, original, adjusted);
    const arrangement = [...nativeWorld.objects.filter(entry => !editingIds.includes(entry.instanceId)), ...objects];
    if (!objects.every(object => getPlacement().canPlace(object) && hasRoomItemSupport(object, arrangement))) {
      setEditNotice(t('home.resizeBlocked')); return;
    }
    setEditNotice(undefined);
    if (pendingMove || placementDraft) {
      setRoomPreview(editingObject, { ...adjusted, editingChildren: objects.slice(1) });
      setPendingMove(true); setPlacementFeedback(getPlacement().feedback(adjusted));
    } else commitObjects(objects);
  }, [nativeWorld, nativeWorldOptions.sizeScale, editingObject, itemScale, bedId, getPlacement, editingIds, pendingMove, placementDraft, commitObjects, t, setEditNotice, setPendingMove, setPlacementFeedback]);
  const livePosition = useCallback((id: string, point: { x: number; y: number }, motion?: RoomDragMotion) => {
    if (id === 'cat') { setLivePositions(current => ({ ...current, [id]: point })); return point; }
    suggestionAbort.current?.abort();
    markDecorationTiming('firstMove');
    const moved = previewPlacement(id, point, true, motion?.session);
    if (!moved) return point;
    const object = { ...moved.object, position: [...moved.object.position] as Vec3,
      editingChildren: moved.objects.filter(object => object.instanceId !== id) };
    if (motion) {
      dragBase.set({ session: motion.session, version: motion.sequence + 1, x: motion.x, y: motion.y,
        width: viewport.width, topDown, anchor: roomItemAnchor(object, viewport.width, topDown), object,
        shifts: roomSlideTargets(nativeWorld.objects, moved.displaced) });
    } else setRoomPreview(editingObject, object);
    if (!motion || !sameRoomDragFeedback(dragFeedback.current, moved.feedback)) {
      dragFeedback.current = moved.feedback;
      setEditNotice(undefined); setPlacementFeedback(moved.feedback); setPendingMove(true);
    }
    return moved.point;
  }, [dragBase, viewport.width, topDown, nativeWorld.objects, editingObject, previewPlacement, setPlacementFeedback, setPendingMove, setLivePositions, setEditNotice]);
  const finishPlacement = useCallback((id: string, point: { x: number; y: number }, motion?: RoomDragMotion,
    resolved?: ReturnType<typeof previewPlacement>) => {
    setEditNotice(undefined);
    const drop = resolved ?? previewPlacement(id, point, true, motion?.session);
    if (!drop) return point;
    const preview: RoomDragPreview = { ...drop.object, editingChildren: drop.objects.filter(object => object.instanceId !== id),
      releaseSession: motion?.session,
      dragSample: motion?.measure ? { session: motion.session, sequence: motion.sequence, inputAt: motion.at, phase: 'release' } : undefined };
    setRoomPreview(editingObject, preview);
    setPlacementFeedback(drop.feedback);
    if (drop.accepted) commitObjects([...drop.objects, ...drop.displaced], [], motion);
    else setPendingMove(true);
    return drop.point;
  }, [editingObject, previewPlacement, commitObjects, setPendingMove, setPlacementFeedback, setEditNotice]);
  useEffect(() => {
    if (!decorating || !roomVisible || (!movingItem && !draggingRoomItem && !committedPreview.current)) {
      committedPreview.current = undefined;
      setPendingVisualObjects(undefined);
      clearRoomPreview();
      heldSnap.current = undefined;
      suggestionAbort.current?.abort();
    }
  }, [decorating, roomVisible, movingItem, draggingRoomItem, clearRoomPreview]);
  const nudgeItem = (item: RoomLayerItem, direction: "left" | "right" | "up" | "down") => {
    setEditNotice(undefined);
    const offset = item.kind === "bed" ? roomBedOffset ?? { x: -0.15, y: 0.3 }
      : item.kind === "toy" ? toysById.get(item.instanceId)?.offset
      : decorationsById.get(item.instanceId)?.offset;
    if (!offset) return;
    const id = roomItemId(item);
    const object = nativeWorld.objects.find(object => object.instanceId === id);
    if (!object) return;
    const previous = editingObject.value?.instanceId === id ? editingObject.value : object;
    const anchor = roomItemAnchor(previous, viewport.width, topDown), step = 8 / zoom;
    heldSnap.current = undefined;
    const point = { x: anchor.x + (direction === 'left' ? -step : direction === 'right' ? step : 0),
      y: anchor.y + (direction === 'up' ? -step : direction === 'down' ? step : 0) };
    const preview = previewPlacement(id, point, false);
    if (!preview) return;
    suggestionAbort.current?.abort();
    setRoomPreview(editingObject, { ...preview.object, editingChildren: preview.objects.slice(1) });
    setPlacementFeedback(preview.feedback); setPendingMove(true);
    if (!tapToMove && !placementDraft && preview.accepted) commitObjects(preview.objects);

  };

  const prepareNativeDrag = (id: string, anchor: { x: number; y: number }, motion: RoomDragMotion) => {
    if (id === 'cat' || tapToMove) return;
    const object = editingObject.value?.instanceId === id ? editingObject.value : nativeWorld.objects.find(item => item.instanceId === id);
    if (!object) return;
    dragFeedback.current = undefined;
    committedPreview.current = undefined;
    setPendingVisualObjects(undefined);
    setReleasedRoomDrag(undefined);
    const group = selectedId === id ? groupIds : [];
    const children = roomSupportGroup(nativeWorld.objects, [id, ...group]).filter(item => item.instanceId !== id);
    // A previous release also included the neighbor that yielded. It is not
    // attached to the selection and must never follow the next drag.
    const captured = snapshotRoomDragObject({ ...object, editingChildren: children.map(child =>
      object.editingChildren?.find(pose => pose.instanceId === child.instanceId) ?? child) });
    dragPlacement.current = { session: motion.session, id,
      arrange: group.length ? undefined : createRoomFurnitureDrag(nativeWorld, captured),
      resolve: createRoomDragPlacement(captured, nativeWorld.objects, viewport.width, zoom, children.map(child => child.instanceId), topDown) };
    heldSnap.current = undefined;
    dragLastAnchor.set(anchor);
    dragBase.set({ session: motion.session, version: 0, x: 0, y: 0, width: viewport.width, topDown, anchor,
      object: captured });
    setDraggingRoomItem(true);
  };
  const stopNativeDrag = (anchor?: { x: number; y: number }) => {
    dragLastAnchor.set(anchor ?? roomDragAnchor(dragBase.get(), dragMotion.get(), dragLastAnchor.get()));
    dragBase.set(undefined); setDraggingRoomItem(false);
  };
  const moveNativeItem = (id: string, point: { x: number; y: number }, motion?: RoomDragMotion) => {
    if (id !== 'cat') return livePosition(id, point, motion);
    // Both livePositions and the controller's eventual commit use the saved projection.
    if (topDown) point = catScreenPoint(catFloorPoint(point, nativeWorld, undefined, true), nativeWorld);
    const maxX = Math.max(0, (viewport.width - displayWidth) / 2), maxY = Math.max(0, (viewport.height - displayWidth) / 2);
    return livePosition(id, { x: Math.max(-maxX, Math.min(maxX, point.x)), y: Math.max(-maxY, Math.min(maxY, point.y)) });
  };
  const discardNativeDrag = (id: string) => {
    dragPlacement.current = undefined;
    committedPreview.current = undefined;
    setPendingVisualObjects(undefined);
    setReleasedRoomDrag(undefined);
    stopNativeDrag();
    if (editingObject.value?.instanceId === id) {
      // Drawing-thread previews are mutable shared values.
      clearRoomPreview();
    }
    heldSnap.current = undefined; setPlacementFeedback(undefined); setPendingMove(!!placementDraft);
    clearLivePosition(id);
  };
  const commitNativeDrag = (id: string, point: { x: number; y: number }, motion?: RoomDragMotion) => {
    if (id !== 'cat') {
      if (snap) {
        const captured = dragPlacement.current;
        const support = captured?.id === id && captured.session === motion?.session
          ? captured.resolve(point).object.supportId : getPlacement().move(id, point)?.object.supportId;
        if (!support) {
          point = { x: Math.round(point.x / (12 / zoom)) * (12 / zoom), y: Math.round(point.y / (12 / zoom)) * (12 / zoom) };
          livePosition(id, point);
        }
      }
      const drop = previewPlacement(id, point, true, motion?.session);
      const released = finishPlacement(id, point, motion, drop);
      stopNativeDrag(released);
      setReleasedRoomDrag(drop?.accepted && editingObject.value?.instanceId !== id
        ? { id, anchor: released, topDown } : undefined);
      dragPlacement.current = undefined;
      return;
    }
    stopNativeDrag();
    const maxX = Math.max(1, (viewport.width - displayWidth) / 2), maxY = Math.max(1, (viewport.height - displayWidth) / 2);
    onRoomPetOffsetChange?.({ x: point.x / maxX, y: point.y / maxY });
    clearLivePosition(id);
  };

  return {
    selectedId, resolveRotation, rotationPlacement, nativeWorld, visualNativeWorld, suggestionAbort, openRotation,
    editingIds, getPlacement, cancelMove, checkAccess, itemScale, commitObjects, resizeSelection, livePosition,
    finishPlacement, nudgeItem, prepareNativeDrag, stopNativeDrag, moveNativeItem, discardNativeDrag,
    commitNativeDrag,
  };
}

export function useStageEditing(props: PetStageProps,
  stage: ReturnType<typeof useStageRoom>,
  layout: ReturnType<typeof useStagePlacement>,
  actions: ReturnType<typeof useStageCommands>) {
  const {
    placementDraft, onCommitRoomEdit, storedItems = [], roomVisible = true, bedId, bedRotationDegrees, bedScale,
    placedToys, placedDecorations, onPlacedDecorationRemove, onRotatePlacedDecoration, onRotatePlacedToy,
    onSetRoomItemRotation, onFlipPlacedDecorationWall, onScalePlacedDecoration, onMoveRoomLayerItem, onBedRemove,
    onFlipBed, onScaleBed, onPlacedToyRemove, onScalePlacedToy,
  } = props;
  const {
    t, editingObject, pickNativeItem, viewport, decorationsById, toysById, layerOrder, decorating,
    snap, setSelectedMoveItem, setPlacementFeedback, placementFeedback, setEditNotice, pendingMove,
    draggingRoomItem, tapToMove, groupIds, setGroupIds, setSpotlightPreview, setRotationPreview, movingItem, sceneX,
    sceneY, zoom, topDown, petSceneX, petSceneY, savedNativeWorld,
  } = stage;
  const {
    selectedId, resolveRotation, nativeWorld, suggestionAbort, openRotation, editingIds, getPlacement, cancelMove,
    checkAccess, itemScale, commitObjects, resizeSelection, livePosition, finishPlacement,
  } = layout;
  const { buildRoomItemMenuActions, itemLabel, roomItemMenus } = actions;

  const selectedObject = movingItem && nativeWorld.objects.find(object => object.instanceId === selectedId);
  const canUseSurface = !!selectedObject && isSurfacePlaceable(selectedObject.modelId);
  const targetsSurface = useCallback((targetId: string, point: { x: number; y: number }) => {
    if (!canUseSurface || !selectedId || targetId === selectedId) return false;
    const pose = editingObject.value?.instanceId === selectedId ? editingObject.value : undefined;
    const preview = getPlacement().preview(selectedId, point, zoom, undefined, false, pose);
    return preview?.object.supportId === targetId || preview?.feedback.unsupportedSurfaceId === targetId;
  }, [canUseSurface, selectedId, getPlacement, zoom, editingObject]);
  const roomItemDragProps = useCallback(
    (item: RoomLayerItem, layerZIndex: number) => {
      const menuActions = roomItemMenus.get(item);
      const select = () => {
        setPlacementFeedback(undefined);
        setRotationPreview(null);
        setSpotlightPreview(null);
        setSelectedMoveItem(item);
      };
      return {
        accessibilityLabel: itemLabel(item),
        selected: Boolean(movingItem && isSameRoomLayerItem(movingItem, item)),
        snapToGrid: snap,
        layerZIndex,
        allowDrag: decorating,
        dragScale: zoom,
        interactive: decorating || !!menuActions,
        onPetTap: decorating ? (point?: { x: number; y: number }) => {
          const id = roomItemId(item);
          if (point && selectedId && (placementDraft && id !== selectedId || targetsSurface(id, point))) {
            livePosition(selectedId, point); return;
          }
          select();
        } : undefined,
        onDragStart: decorating ? select : undefined,
        onDragEnd: (point: { x: number; y: number }) => finishPlacement(roomItemId(item), point),
        menuActions,
      };
    },
    [roomItemMenus, decorating, zoom, snap, itemLabel, movingItem, selectedId, placementDraft, targetsSurface, livePosition, setSelectedMoveItem, finishPlacement, setPlacementFeedback, setRotationPreview, setSpotlightPreview],
  );

  const pickEditingItem = async (point: { x: number; y: number }) => {
    if (tapToMove) return undefined;
    const selected = editingObject.value?.instanceId === selectedId ? editingObject.value : selectedObject;
    const local = { x: point.x - viewport.width / 2, y: point.y - viewport.height / 2 };
    const within = selected && selectedRoomItemAtPoint(selected, local, viewport.width, zoom, false, topDown);
    if (placementDraft) return within ? selected.instanceId : undefined;
    // Keep an occluded selection grabbable at its center. At the edges a
    // visible neighboring chair takes precedence over the table's outline.
    if (within && selectedRoomItemAtPoint(selected, local, viewport.width, zoom, true, topDown)) return selected.instanceId;
    const picked = await pickNativeItem(point);
    if (picked && targetsSurface(picked, local)) return undefined;
    return picked ?? (within ? selected.instanceId : undefined);
  };
  const nativeDragAnchor = (id: string) => {
    if (editingObject.value?.instanceId === id) return roomItemAnchor(editingObject.value, viewport.width, topDown);
    if (id === 'cat') {
      const point = { x: petSceneX.get(), y: petSceneY.get() };
      return topDown ? catScreenPoint(catFloorPoint(point, nativeWorld), nativeWorld, true) : point;
    }
    const object = nativeWorld.objects.find(object => object.instanceId === id);
    return object ? roomItemAnchor(object, viewport.width, topDown) : undefined;
  };
  const panOrigin = useRef({ x: 0, y: 0 });
  const selectNativeItem = (id: string | undefined) => {
    panOrigin.current = { x: sceneX.get(), y: sceneY.get() };
    if (tapToMove || (!id && movingItem)) return;
    if (id !== selectedId) { cancelMove(); if (!id || !groupIds.includes(id)) setGroupIds([]); }
    setRotationPreview(null); setSpotlightPreview(null);
    setSelectedMoveItem(layerOrder.find(item => roomItemId(item) === id) ?? null);
  };
  const tapDestination = (x: number, y: number) => {
    if (!movingItem) return;
    livePosition(roomItemId(movingItem), { x: x - viewport.width / 2, y: y - viewport.height / 2 });
  };
  const placePreview = () => {
    const object = editingObject.value;
    if (!object || !placementFeedback || roomPlacementStatus(placementFeedback) !== 'ready') return;
    const objects = [object, ...(object.editingChildren ?? [])];
    if (objects.every(candidate => getPlacement().canPlace(candidate))) commitObjects(objects);
  };
  const putAwaySelection = () => {
    if (placementDraft) { cancelMove(); setSelectedMoveItem(null); return; }
    if (!movingItem) return;
    const id = roomItemId(movingItem);
    const ids = roomSupportGroup(nativeWorld.objects, [id, ...groupIds]).map(object => object.instanceId);
    const remove = () => { if (onCommitRoomEdit?.([], ids)) { cancelMove(); setSelectedMoveItem(null); setGroupIds([]); } };
    if (ids.length > 1) Alert.alert(t('home.storeGroupTitle', { count: ids.length }), t('home.storeGroupHint'), [
      { text: t('common.cancel'), style: 'cancel' }, { text: t('home.putAway'), onPress: remove },
    ]);
    else remove();
  };
  const replaceBlockers = () => {
    const candidate = editingObject.value;
    if (!candidate || !placementFeedback || placementFeedback.boundaries.length) return;
    const removeIds = roomSupportGroup(nativeWorld.objects, placementFeedback.blockers.map(blocker => blocker.instanceId))
      .map(object => object.instanceId).filter(id => !editingIds.includes(id));
    const objects = [candidate, ...(candidate.editingChildren ?? [])];
    const resolver = createRoomPlacementResolver(nativeWorld, [...editingIds, ...removeIds]);
    const remaining = [...nativeWorld.objects.filter(entry => !editingIds.includes(entry.instanceId) && !removeIds.includes(entry.instanceId)), ...objects];
    if (!objects.every(object => resolver.canPlace(object) && hasRoomItemSupport(object, remaining))) return;
    const names = layerOrder.filter(item => removeIds.includes(roomItemId(item))).map(itemLabel);
    Alert.alert(t('home.replaceTitle'), t('home.replaceReview', { names: names.join(', ') }), [
      { text: t('common.cancel'), style: 'cancel' }, { text: t('home.replaceAction'), onPress: () => {
        // Check the latest rendered layout again before committing the complete operation.
        if (objects.every(object => resolver.canPlace(object))) commitObjects(objects, removeIds);
      } },
    ]);
  };
  useEffect(() => {
    if (draggingRoomItem || !pendingMove || !placementFeedback || placementFeedback.access || placementFeedback.unsupportedSurfaceId || placementFeedback.blockers.length || placementFeedback.boundaries.length) return;
    const timer = setTimeout(() => {
      const root = editingObject.value;
      if (!root) return;
      const access = checkAccess([root, ...(root.editingChildren ?? [])], [], true);
      setPlacementFeedback(current => current === placementFeedback ? { ...current, access: access.blockedExit ? 'blocked' : 'clear' } : current);
      const target = layerOrder.find(item => roomItemId(item) === access.unreachable[0]);
      setEditNotice(access.blockedExit ? t('home.catExitWarning') : target ? t('home.catAccessWarning', { name: itemLabel(target) }) : undefined);
    }, 250);
    return () => clearTimeout(timer);
  }, [draggingRoomItem, pendingMove, placementFeedback, editingObject, checkAccess, layerOrder, itemLabel, t, setPlacementFeedback, setEditNotice]);
  const activeFeedback = decorating && roomVisible && movingItem && placementFeedback
    && selectedId === placementFeedback.candidate.instanceId
    ? placementFeedback : undefined;
  const preparedFeedback = useMemo(() => decorating && roomVisible && selectedObject
    ? { candidate: selectedObject, blockers: [], boundaries: [] } : undefined, [decorating, roomVisible, selectedObject]);
  const overlayFeedback = activeFeedback ?? preparedFeedback;
  const blockingNames = activeFeedback?.blockers.flatMap(hit => {
    const item = layerOrder.find(entry => roomItemId(entry) === hit.instanceId);
    return item ? [itemLabel(item)] : [];
  });
  const placementMessage = draggingRoomItem && activeFeedback?.rearranging ? t('home.placementShift') : activeFeedback ? [
    activeFeedback.access === 'blocked' ? t('home.catExitWarning') : activeFeedback.unsupportedSurfaceId ? t('home.surfaceDoesNotFit') : roomPlacementStatus(activeFeedback) === 'blocked' ? t('home.placementNotSaved') : roomPlacementStatus(activeFeedback) === 'checking' ? t('home.placementChecking') : t(activeFeedback.snapped ? 'home.placementAligned' : 'home.placementReady'),
    activeFeedback.candidate.supportId ? t('home.onSupport', { name: layerOrder.filter(item => roomItemId(item) === activeFeedback.candidate.supportId).map(itemLabel).join('') }) : '',
    blockingNames?.length ? t('home.placementBlocked', { names: blockingNames.join(', ') }) : '',
    activeFeedback.boundaries.length ? t('home.placementOutside', {
      edges: activeFeedback.boundaries.map(edge => t(`home.placementEdge.${edge}`)).join(', '),
    }) : '',
  ].filter(Boolean).join(' · ') : undefined;

  const quickTurn = (item: RoomLayerItem) => {
    const id = roomItemId(item);
    const saved = savedNativeWorld.objects.find(object => object.instanceId === id);
    if (!saved) return;
    suggestionAbort.current?.abort();
    const pose = editingObject.value?.instanceId === id ? editingObject.value : saved;
    const angle = getRoomItemRotation({ bedId, bedRotationDegrees, placedDecorations, placedToys }, item)
      + (pose.heading - saved.heading) * 180 / Math.PI;
    const result = resolveRotation(item, (angle + 450) % 360, pose);
    const { objects } = result;
    if (!result.allowed || !objects?.length) { setEditNotice(t('home.itemNeedsSpace', { name: itemLabel(item) })); return; }
    setEditNotice(undefined);
    const [root] = objects;
    if (placementDraft || pendingMove) {
      setRoomPreview(editingObject, { ...root, editingChildren: objects.slice(1) });
      setPlacementFeedback(getPlacement().feedback(root));
    } else commitObjects(objects);
  };
  const selectedType = movingItem?.kind === 'bed' ? bedId : movingItem?.kind === 'toy' ? movingItem.toyId : movingItem?.decorationId;
  const spare = movingItem && !placementDraft
    ? storedItems.find(({ target }) => target.kind === movingItem.kind && target.id === selectedType)?.target : undefined;
  const selectedScale = movingItem && selectedObject ? itemScale(movingItem) *
    ((activeFeedback?.candidate.scale ?? selectedObject.scale) / selectedObject.scale) : undefined;
  const wallLimit = selectedObject && supportsWallFit(selectedObject.modelId)
    ? wallScaleLimit(selectedObject.modelId, nativeWorld.width, stage.nativeWorldOptions.sizeScale, selectedObject.wallEnd) : undefined;
  function editingActions() {
    const item = movingItem;
    if (!item) return [];
    const actions = [...buildRoomItemMenuActions(item)];
    const placed = item.kind === "decoration"
      ? decorationsById.get(item.instanceId) : undefined;
    const addSizeActions = (canGrow: boolean, canShrink: boolean) => {
      actions.push(
        { id: "size-up", label: t("home.makeBigger"), icon: "zoom-in", disabled: !canGrow, onPress: () => resizeSelection(item, "up") },
        { id: "size-down", label: t("home.makeSmaller"), icon: "zoom-out", disabled: !canShrink, onPress: () => resizeSelection(item, "down") },
      );
    };
    if (onSetRoomItemRotation && canTurnItem(item)) actions.push({ id: "turn", label: t("home.rotateItem"), icon: "rotate", onPress: () => openRotation(item) });
    if (onMoveRoomLayerItem && item.kind === "decoration" && isRoomBackgroundDecoration(item.decorationId)) {
      for (const direction of ["up", "down"] as const) {
        actions.push({
          label: direction === "up" ? t("home.moveLayerUp") : t("home.moveLayerDown"),
          icon: direction === "up" ? "arrow-up" : "arrow-down",
          onPress: () => onMoveRoomLayerItem(item, direction),
          disabled: !canMoveRoomLayerItem(layerOrder, item, direction),
        });
      }
    }
    if (item.kind === "decoration") {
      if (!placed) return actions;
      const decorationId = item.decorationId as CatDecorationId;
      const isPoster = isPosterDecorationId(decorationId);
      const canSwitchWall = !isWindowFixture(decorationId) || (stage.nativeWorldOptions.windowSides?.length ?? 2) === 2;
      if (canSwitchWall && stage.nativeWorldOptions.onlyWall === undefined && onFlipPlacedDecorationWall && canFlipWallDecoration(decorationId) && !isPoster) {
        actions.push({
          id: "face-wall", label: t("home.flipWall"),
          icon: "rotate",
          onPress: () => onFlipPlacedDecorationWall(item.instanceId),
        });
      }
      const styleVariant = usesStyleVariantMenu(decorationId);
      if ((!isPoster || stage.nativeWorldOptions.onlyWall === undefined) && onRotatePlacedDecoration && !isWindowDecorationId(decorationId) && canRotateDecoration(decorationId)
        && (!onSetRoomItemRotation || isPoster || styleVariant)) {
        actions.push({
          id: isPoster ? "face-wall" : undefined,
          label: isPoster ? t("home.flipWall") : styleVariant ? t("home.changeLook") : t("home.rotateItem"),
          icon: styleVariant && !isPoster ? "palette" : "rotate",
          onPress: () => onRotatePlacedDecoration(item.instanceId),
        });
      }
      if (onScalePlacedDecoration) {
        const scale = selectedScale ?? getPlacedDecorationScale(placed);
        addSizeActions(canScaleDecorationUp(scale, decorationId) && (wallLimit === undefined || scale < wallLimit - .001), canScaleDecorationDown(scale, decorationId));
      }
    }
    if (item.kind === "toy" && onRotatePlacedToy && !onSetRoomItemRotation) {
      actions.push({ id: "turn", label: t("home.rotateItem"), icon: "rotate",
        onPress: () => onRotatePlacedToy(item.instanceId) });
    }
    if (item.kind === "toy" && onScalePlacedToy) {
      const toy = toysById.get(item.instanceId);
      if (toy) {
        const scale = getPlacedToyScale(toy);
        addSizeActions(canScaleDecorationUp(scale), canScaleDecorationDown(scale));
      }
    }
    if (item.kind === "bed" && onFlipBed && canFlipBed(bedId)) {
      actions.push({ label: t("home.flipBed"), icon: "rotate", onPress: () => onFlipBed() });
    }
    if (item.kind === "bed" && onScaleBed && bedId) {
      const scale = getEquippedBedScale(bedScale);
      addSizeActions(canScaleBedUp(scale), canScaleBedDown(scale));
    }
    const removable = item.kind === 'bed' ? onBedRemove : item.kind === 'toy' ? onPlacedToyRemove : onPlacedDecorationRemove;
    if (removable) actions.push({ id: "put-away", label: t("home.putAway"), icon: "box", onPress: putAwaySelection });
    return placementDraft ? actions.filter(action => ['turn', 'size-up', 'size-down', 'put-away', 'face-wall'].includes(action.id ?? '')) : actions;
  }
  // Creating an event handler does not read the shared drag state.
  const selectedItemActions = editingActions();

  return {
    selectedObject, canUseSurface, roomItemDragProps, pickEditingItem, nativeDragAnchor, panOrigin,
    selectNativeItem, tapDestination, placePreview, replaceBlockers, activeFeedback, overlayFeedback,
    placementMessage, quickTurn, spare, selectedScale, wallLimit, selectedItemActions,
  };
}
