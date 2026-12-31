import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NativeRoomScene } from './NativeRoomScene';
import { buildNativeRoomWorld, placeNativePreview } from '@/utils/native-room-world';
import { getPetMediaRegistry } from '@/pet-display/registry/media-registry';
import { roomCatSize, roomObjectScale } from '@/constants/room-scale';
import { isCarpetDecorationId } from '@/constants/cat-decorations';
import { getPlacedDecorationDragSize } from '@/constants/decoration-variants';
import { createRoomPlacementResolver } from '@/utils/room-item-placement';
import { roomOffsetToPoint } from '@/utils/room-coordinates';
import { useHomeRoomViewport } from '@/hooks/use-home-room-viewport';
import type { WorldClock } from '@/utils/world-clock';
import type { RoomLayout } from '@/utils/room-layout';
import type { PackFrame } from '@/utils/room-pack';
import type { PlacedDecoration, PlacedToy } from '@/types/game';
import type { PetPlaybackState } from '@/pet-display/types';
type Props = {
  pet: RoomLayout;
  frame?: PackFrame;
  worldClock?: WorldClock;
  roomId?: string;
  floorId?: string;
  bedId?: string;
  skinId?: string;
  decorations: PlacedDecoration[];
  toys: PlacedToy[];
};

function previewLayout(decorations: PlacedDecoration[], width: number, height: number, sizeScale: number) {
  const sample = decorations.find(d => d.instanceId === 'preview-decoration');
  if (!sample || !isCarpetDecorationId(sample.decorationId)) return { decorations };

  // An existing rug can completely cover a new one. Keep the largest rug's
  // visible anchor and layer, even when the new sample has a different size.
  const placed = decorations.filter(d => d !== sample);
  const main = placed.filter(d => isCarpetDecorationId(d.decorationId))
    .sort((a, b) => getPlacedDecorationDragSize(b) - getPlacedDecorationDragSize(a))[0];
  if (!main) return { decorations, livePositions: { [sample.instanceId]: { x: 0, y: height * .08 } } };
  const anchor = roomOffsetToPoint(main.offset, width, height, getPlacedDecorationDragSize(main) * sizeScale);
  return {
    decorations: placed.map(d => d === main ? { ...d, decorationId: sample.decorationId, scale: sample.scale } : d),
    livePositions: { [main.instanceId]: anchor },
  };
}

export function NativeRoomPreview({ pet, frame, worldClock, roomId, floorId, bedId, skinId, decorations, toys }: Props) {
  const home = useHomeRoomViewport();
  const [size, setSize] = useState({ width: 0, height: 0 });
  // Saved offsets and model sizes are relative to the playable viewport.
  // Filament fits that world to the preview surface using its own aspect ratio.
  const { width, height } = frame ?? home ?? size;
  const sizeScale = frame?.sizeScale ?? roomObjectScale(width);
  const world = useMemo(() => {
    const result = buildNativeRoomWorld({
      width, height, petSize: roomCatSize(width), sizeScale,
      homeOffset: pet.roomPetOffset, bedId, bedOffset: pet.roomBedOffset, bedScale: pet.bedScale,
      bedColor: pet.bedColor, bedFlipped: pet.bedFlipped, bedRotationDegrees: pet.bedRotationDegrees,
      ...previewLayout(decorations, width, height, sizeScale), toys, layerOrder: pet.roomLayerOrder,
    });
    // Keep the suggested viewing angle and position if the floor is free.
    const screen = result.objects.find(o => o.instanceId === 'preview-decoration' && o.modelId === 'tvBigAniA');
    if (!screen || !createRoomPlacementResolver(result, [screen.instanceId]).canPlace(screen)) {
      placeNativePreview(result, 'preview-decoration');
    }
    placeNativePreview(result, 'preview-toy');
    return result;
  }, [bedId, decorations, pet.bedColor, pet.bedFlipped, pet.bedRotationDegrees, pet.bedScale, pet.roomBedOffset, pet.roomLayerOrder, pet.roomPetOffset, width, height, sizeScale, toys]);
  const playback = useMemo<PetPlaybackState>(() => ({ kind: 'segment', mood: 'idle', segment: getPetMediaRegistry('cat').getSegment('idle') }), []);
  return <View style={StyleSheet.absoluteFill} onLayout={frame || home ? undefined : event => setSize(event.nativeEvent.layout)}>
    <NativeRoomScene world={world} worldClock={worldClock} roomId={roomId} floorId={floorId} skinId={skinId} playback={playback}/>
  </View>;
}
