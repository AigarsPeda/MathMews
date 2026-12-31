import { PetStage } from '@/components/pet/PetStage';
import type { useGame } from '@/contexts/GameProvider';
import type { RoomActivityKind } from '@/utils/room-activities';
import { roomFurnitureVersion } from '@/utils/room-edit';
import type { RoomLayout } from '@/utils/room-layout';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, type ComponentProps } from 'react';

// Rest/spread props can invalidate the compiler's JSX cache even when the
// forwarded values are unchanged (for example another room's Undo controls).
const MemoPetStage = memo(PetStage);

/** Keep per-room edit and reward callbacks independent of pet-stat updates. */
export function HomeRoomStage({ savedRoom, commitRoomEdit, completeRoomActivity, ...props }: Omit<ComponentProps<typeof PetStage>,
  'onCommitRoomEdit' | 'onRoomActivityCompleted'> & {
  savedRoom: RoomLayout;
  commitRoomEdit: ReturnType<typeof useGame>['commitRoomEdit'];
  completeRoomActivity: (kind: RoomActivityKind, modelId?: string) => void;
}) {
  const { bedId, bedColor, roomBedOffset, bedFlipped, bedScale, bedRotationDegrees, placedToys, placedDecorations, roomLayerOrder } = savedRoom;
  const version = useMemo(() => roomFurnitureVersion({ bedId, bedColor, roomBedOffset, bedFlipped, bedScale,
    bedRotationDegrees, placedToys, placedDecorations, roomLayerOrder }),
  [bedId, bedColor, roomBedOffset, bedFlipped, bedScale, bedRotationDegrees, placedToys, placedDecorations, roomLayerOrder]);
  const { homeRoomId, placedToys: stagedToys, placedDecorations: stagedDecorations } = props;
  // A visible object can belong to a room outside the current camera stop.
  const { onTogglePlacedDecorationPower, onTogglePlacedCurtain, onTogglePlacedDecorationOpen, onTogglePlacedFridge } = props;
  const toggleDecorationPower = useCallback((instanceId: string) =>
    onTogglePlacedDecorationPower?.(instanceId, homeRoomId), [homeRoomId, onTogglePlacedDecorationPower]);
  const toggleCurtain = useCallback((instanceId: string) =>
    onTogglePlacedCurtain?.(instanceId, homeRoomId), [homeRoomId, onTogglePlacedCurtain]);
  const toggleDecorationOpen = useCallback((instanceId: string) =>
    onTogglePlacedDecorationOpen?.(instanceId, homeRoomId), [homeRoomId, onTogglePlacedDecorationOpen]);
  const toggleFridge = useCallback((instanceId: string, opening?: "full" | "ajar") =>
    onTogglePlacedFridge?.(instanceId, opening, homeRoomId), [homeRoomId, onTogglePlacedFridge]);
  const decorating = props.roomToolbar?.decorating;
  const onDecoratingChange = props.roomToolbar?.onDecoratingChange;
  const roomToolbar = useMemo(() => onDecoratingChange && decorating !== undefined
    ? { decorating, onDecoratingChange } : undefined, [decorating, onDecoratingChange]);
  // Moving one item refreshes Home's removal lookup. Existing room menus should
  // keep their handlers while still consulting that latest lookup when pressed.
  const { onPlacedToyRemove, onPlacedDecorationRemove, onBedRemove } = props;
  const removals = useRef({ onPlacedToyRemove, onPlacedDecorationRemove, onBedRemove });
  useLayoutEffect(() => { removals.current = { onPlacedToyRemove, onPlacedDecorationRemove, onBedRemove }; },
    [onPlacedToyRemove, onPlacedDecorationRemove, onBedRemove]);
  const removeToy = useCallback((id: string) => removals.current.onPlacedToyRemove?.(id), []);
  const removeDecoration = useCallback((id: string) => removals.current.onPlacedDecorationRemove?.(id), []);
  const removeBed = useCallback(() => removals.current.onBedRemove?.(), []);
  // Home's navigation closures follow the current room and pending transition.
  // Keep their latest behavior without invalidating every hidden room's menus.
  // Opening a trail follows the cat's last landing in the same way.
  const { onVisitHomeRoom, onSendCatToRoom, onCreateTrail, onPetPress } = props;
  const navigation = useRef({ onVisitHomeRoom, onSendCatToRoom, onCreateTrail, onPetPress });
  useLayoutEffect(() => { navigation.current = { onVisitHomeRoom, onSendCatToRoom, onCreateTrail, onPetPress }; },
    [onVisitHomeRoom, onSendCatToRoom, onCreateTrail, onPetPress]);
  const visitRoom = useCallback<NonNullable<typeof onVisitHomeRoom>>(
    (...args) => navigation.current.onVisitHomeRoom?.(...args), []);
  const sendCat = useCallback<NonNullable<typeof onSendCatToRoom>>(
    (...args) => navigation.current.onSendCatToRoom?.(...args), []);
  const petHere = useCallback<NonNullable<typeof onPetPress>>(
    (...args) => navigation.current.onPetPress?.(...args), []);
  const createTrail = useCallback<NonNullable<typeof onCreateTrail>>(
    (...args) => navigation.current.onCreateTrail?.(...args), []);
  const onCommitRoomEdit = useCallback<NonNullable<ComponentProps<typeof PetStage>['onCommitRoomEdit']>>(
    (edits, remove) => commitRoomEdit(homeRoomId ?? 'livingRoom', edits, remove, version),
    [commitRoomEdit, homeRoomId, version]);
  const onRoomActivityCompleted = useCallback((kind: RoomActivityKind, id?: string) => completeRoomActivity(kind,
    stagedToys?.find(item => item.instanceId === id)?.toyId
      ?? stagedDecorations?.find(item => item.instanceId === id)?.decorationId),
  [completeRoomActivity, stagedToys, stagedDecorations]);
  return <MemoPetStage {...props} roomToolbar={roomToolbar} roomEditor={decorating === false ? undefined : props.roomEditor}
    onTogglePlacedDecorationPower={onTogglePlacedDecorationPower ? toggleDecorationPower : undefined}
    onTogglePlacedCurtain={onTogglePlacedCurtain ? toggleCurtain : undefined}
    onTogglePlacedDecorationOpen={onTogglePlacedDecorationOpen ? toggleDecorationOpen : undefined}
    onTogglePlacedFridge={onTogglePlacedFridge ? toggleFridge : undefined}
    storedItems={decorating === false ? undefined : props.storedItems}
    onVisitHomeRoom={onVisitHomeRoom ? visitRoom : undefined}
    onSendCatToRoom={onSendCatToRoom ? sendCat : undefined}
    onPetPress={onPetPress ? petHere : undefined}
    onCreateTrail={onCreateTrail ? createTrail : undefined}
    onBedRemove={onBedRemove ? removeBed : undefined}
    onPlacedToyRemove={onPlacedToyRemove ? removeToy : undefined}
    onPlacedDecorationRemove={onPlacedDecorationRemove ? removeDecoration : undefined}
    onCommitRoomEdit={onCommitRoomEdit} onRoomActivityCompleted={onRoomActivityCompleted} />;
}
