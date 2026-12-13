/* eslint-disable react-hooks/immutability -- Native transforms and the last pose live on the render thread. */
import { useMemo } from 'react';
import { RenderCallbackContext, useFilamentContext, type FilamentAsset } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import { FURNISHED } from '@/constants/apartment-layout';
import { hasApartmentWall, wallHeight } from '@/utils/apartment-walls';

export type WallMotion = {
  progress: ISharedValue<number>;
  left: boolean;
  back: boolean;
  onlyWall?: 0 | 2;
  backWidth?: number;
};

// Keep the authored matrices for the asset's lifetime. Applying each pose
// from the original avoids accumulated scale error after repeated visits.
export function useApartmentWalls(asset?: FilamentAsset, motion?: WallMotion, backWidth = motion?.backWidth) {
  const { transformManager } = useFilamentContext();
  const parts = useMemo(() => {
    if (!asset?.isValid || (!motion && !backWidth)) return [];
    return (['Left', 'Back'] as const).flatMap(side =>
      [' wall', ' skirting', ' skirting bead'].flatMap(suffix => {
        const entity = asset.getFirstEntityByName(side + suffix);
        return entity ? [{ entity, left: side === 'Left', panel: suffix === ' wall',
          original: transformManager.getTransform(entity) }] : [];
      }));
  }, [asset, transformManager, motion, backWidth]);
  const last = useSharedValue({ progress: 1, plane: -1, span: 1, entity: -1 });
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!parts.length || !asset?.isValid) return;
    const entity = parts[0].entity.id;
    const progress = motion?.progress.value ?? 1, plane = motion?.onlyWall ?? -1;
    const span = (backWidth ?? FURNISHED) / FURNISHED;
    const prior = last.value;
    if (prior.progress === progress && prior.plane === plane && prior.span === span && prior.entity === entity) return;
    last.value = { progress, plane, span, entity };
    for (const part of parts) {
      // Move the entire missing side, including both skirting strips,
      // outside the near and far planes. Keep the original mesh loaded.
      if (!hasApartmentWall(motion?.onlyWall, part.left ? 0 : 2)) {
        transformManager.setTransform(part.entity, part.original.translate([0, -100, 0]));
        continue;
      }
      const rise = part.panel && (part.left ? motion?.left : motion?.back)
        ? wallHeight(progress, part.left ? 0 : 2) : 1;
      // Anchor the short return at the inside corner, including both mouldings.
      const width = part.left ? 1 : span;
      transformManager.setTransform(part.entity, rise === 1 && width === 1 ? part.original :
        part.original.scaling([width, rise, 1]).translate([(width - 1) * FURNISHED / 2, .068 * (1 - rise), 0]));
    }
  }, [parts, transformManager, last, motion, asset, backWidth]);
}
