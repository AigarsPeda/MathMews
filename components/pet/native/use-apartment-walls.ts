/* eslint-disable react-hooks/immutability -- Native transforms and the last pose live on the render thread. */
import { createContext, useContext, useMemo } from 'react';
import { RenderCallbackContext, useFilamentContext, type FilamentAsset } from 'react-native-filament';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { FURNISHED, type ApartmentFloor, type PLAN_ROOMS } from '@/constants/apartment-layout';
import { FLOOR_Y } from '@/utils/native-room-geometry';
import { cutawayForWall, cutawayStops, hasApartmentWall, wallHeight } from '@/utils/apartment-walls';

export type WallMotion = {
  left?: ISharedValue<number>;
  back?: ISharedValue<number>;
  onlyWall?: 0 | 2;
  spans: typeof PLAN_ROOMS[number]['wallSpans'];
};

export function useCutaways(origin?: ApartmentFloor) {
  return useMemo(() => origin ? cutawayStops(origin, true).map(stop => ({
    ...stop, progress: Worklets.createSharedValue(stop.target === origin.id || stop.span?.id === origin.id ? 0 : 1),
  })) : [], [origin]);
}

export type Cutaways = ReturnType<typeof useCutaways>;
export const PartitionScaleContext = createContext<ISharedValue<number> | undefined>(undefined);
export const CutawayContext = createContext<Cutaways>([]);

export function foregroundMotion(cuts: Cutaways, room: typeof PLAN_ROOMS[number]): WallMotion {
  return {
    spans: room.wallSpans, onlyWall: room.onlyWall,
    left: cutawayForWall(cuts, room.id, 'W')?.progress,
    back: cutawayForWall(cuts, room.id, 'N')?.progress,
  };
}

// Keep the authored matrices for the asset's lifetime. Applying each pose
// from the original avoids accumulated scale error after repeated visits.
export function useApartmentWalls(asset?: FilamentAsset, motion?: WallMotion) {
  const { transformManager } = useFilamentContext();
  const enabled = !!motion;
  const parts = useMemo(() => {
    if (!asset?.isValid || !enabled) return [];
    return (['Left', 'Back'] as const).flatMap(side =>
      [' wall', ' skirting', ' skirting bead'].flatMap(suffix => {
        const entity = asset.getFirstEntityByName(side + suffix);
        return entity ? [{ entity, left: side === 'Left', panel: suffix === ' wall',
          original: transformManager.getTransform(entity) }] : [];
      }));
  }, [asset, transformManager, enabled]);
  const last = useSharedValue({ left: 1, back: 1, plane: -1, width: 1, depth: 1, entity: -1 });
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!motion || !parts.length || !asset?.isValid) return;
    const entity = parts[0].entity.id;
    const left = motion.left?.value ?? 1, back = motion.back?.value ?? 1, plane = motion.onlyWall ?? -1;
    const width = motion.spans.back / FURNISHED, depth = motion.spans.left / FURNISHED;
    const prior = last.value;
    if (prior.left === left && prior.back === back && prior.plane === plane &&
        prior.width === width && prior.depth === depth && prior.entity === entity) return;
    last.value = { left, back, plane, width, depth, entity };
    for (const part of parts) {
      // Move the entire missing side, including both skirting strips,
      // outside the near and far planes. Keep the original mesh loaded.
      if (!hasApartmentWall(motion.onlyWall, part.left ? 0 : 2)) {
        transformManager.setTransform(part.entity, part.original.translate([0, -100, 0]));
        continue;
      }
      const rise = part.panel ? wallHeight(part.left ? left : back, part.left ? 0 : 2) : 1;
      // Scale only along the run, keeping the inside corner and thickness fixed.
      const sx = part.left ? 1 : width, sz = part.left ? depth : 1;
      transformManager.setTransform(part.entity, part.original.scaling([sx, rise, sz])
        .translate([(sx - 1) * FURNISHED / 2, .068 * (1 - rise), (sz - 1) * FURNISHED / 2]));
    }
  }, [parts, transformManager, last, motion, asset]);
}

// Each movable section is a separate mesh in the shared apartment shell.
// The facade retracts into its sill. Interior steps rise from the half-wall.
export function useShellCutaways(asset: FilamentAsset | undefined, cuts: Cutaways) {
  const { transformManager } = useFilamentContext();
  const chase = useContext(PartitionScaleContext);
  const partitions = useMemo(() => asset?.isValid ? asset.getFirstEntityByName('Partitions') : undefined, [asset]);
  const lastScale = useSharedValue({ id: -1, scale: 1 });
  const parts = useMemo(() => cuts.flatMap(({ mesh, progress, side, exterior }) => {
    const entity = mesh && asset?.getFirstEntityByName(mesh);
    const pivot = mesh === 'Cut-trail' ? FLOOR_Y : exterior ? .16 : 1.16;
    return entity ? [{ entity, progress, side, exterior, pivot, last: Worklets.createSharedValue(-1) }] : [];
  }), [asset, cuts]);
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!asset?.isValid) return;
    const scale = chase?.value ?? 1;
    const lastScaleChanged = lastScale.value.scale !== scale;
    if (partitions && (lastScale.value.id !== partitions.id || lastScaleChanged)) {
      transformManager.setTransform(partitions, transformManager.createIdentityMatrix()
        .scaling([1, scale, 1]).translate([0, FLOOR_Y * (1 - scale), 0]));
      lastScale.value = { id: partitions.id, scale };
    }
    for (const { entity, progress, side, exterior, pivot, last } of parts) {
      const height = wallHeight(progress.value, side === 'N' ? 2 : 0);
      // Scale the riser about the top of its partition, then lower both
      // about the floor. Exterior panels remain on their own sills.
      const rise = exterior ? height : Math.max(.001, (1 - height) / .975);
      const factor = exterior ? 1 : scale;
      const y = rise * factor;
      if (last.value === y && (exterior || !lastScaleChanged)) continue;
      last.value = y;
      const offset = pivot * (1 - rise) * factor + FLOOR_Y * (1 - factor);
      transformManager.setTransform(entity, transformManager.createIdentityMatrix()
        .scaling([1, y, 1]).translate([0, offset, 0]));
    }
  }, [asset, parts, transformManager, partitions, chase, lastScale]);
}
