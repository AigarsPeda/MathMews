import { useMemo } from 'react';
import { useFilamentContext, useWorkletEffect, type FilamentAsset } from 'react-native-filament';
import { furnitureSurfaces, linearFurnitureColor, type FurnitureColor } from '@/utils/furniture-color';

/** Each placed model owns its materials. Restore the exact GLB values on
 * reset. Never tint the light, glass, contents or other primitives on a mesh. */
export function useFurnitureColor(asset: FilamentAsset | undefined, modelId: string, color?: FurnitureColor) {
  const { renderableManager } = useFilamentContext();
  const parts = useMemo(() => {
    if (!asset) return [];
    return furnitureSurfaces(modelId)?.flatMap(({ tint, slots }) => slots.flatMap(slot => {
      const entity = asset.getFirstEntityByName(typeof slot === 'string' ? slot : String(slot[0]));
      if (!entity) return [];
      const material = renderableManager.getMaterialInstanceAt(entity, typeof slot === 'string' ? 0 : Number(slot[1]));
      return [{ material, tint, original: material.getFloat4Parameter('baseColorFactor') }];
    })) ?? [];
  }, [asset, modelId, renderableManager]);
  const rgb = useMemo(() => color && linearFurnitureColor(color), [color]);
  useWorkletEffect(() => {
    'worklet';
    for (const { material, tint, original } of parts) {
      material.setFloat4Parameter('baseColorFactor', rgb
        ? [rgb[0] / tint[0], rgb[1] / tint[1], rgb[2] / tint[2], original[3]] : original);
    }
  });
}
