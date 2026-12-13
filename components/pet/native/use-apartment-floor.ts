import floorSource from '@/assets/3d/apartment-floor.glb';
import type { ApartmentFloor } from '@/constants/apartment-layout';
import { FURNISHED } from '@/constants/apartment-layout';
import { useFilamentContext, useModel, useWorkletEffect, type FilamentAsset } from 'react-native-filament';

// A zone may have more space in front of the furniture, beside it, or both.
// Keep the camera and the saved item positions anchored to the furnishing frame.
export function useApartmentFloor(asset: FilamentAsset | undefined, area?: ApartmentFloor) {
  const { transformManager } = useFilamentContext();
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || !area) return;
    const floor = asset.getFirstEntityByName('Cream floor');
    if (!floor) return;
    const { width, depth, left, top, x, z } = area;
    const original = transformManager.getTransform(floor);
    transformManager.setTransform(floor, original.scaling([width / FURNISHED, 1, depth / FURNISHED])
      .translate([left + width / 2 - x, area.social ? -.012 : 0, top + depth / 2 - z]));
    return () => { 'worklet'; if (asset.isValid) transformManager.setTransform(floor, original); };
  });
}

// An open zone uses the same finish as the editable room. Its UVs follow
// the whole apartment, avoiding the painted shadows of the two removed walls.
export function OpenFloor({ asset, area, hidden, x = 0, z = 0 }: {
  asset?: FilamentAsset; area: ApartmentFloor; hidden?: boolean; x?: number; z?: number;
}) {
  const { scene, transformManager, renderableManager } = useFilamentContext();
  const model = useModel(floorSource, { addToScene: false });
  const panels = model.state === 'loaded' ? model.asset : undefined;
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || !panels?.isValid || hidden) return;
    const floor = asset.getFirstEntityByName('Cream floor');
    const panel = panels.getFirstEntityByName(area.id);
    if (!floor || !panel) return;
    transformManager.setTransform(panels.getRoot(), transformManager.createIdentityMatrix()
      .translate([x - area.x, 0, z - area.z]));
    const original = renderableManager.getMaterialInstanceAt(panel, 0);
    renderableManager.setMaterialInstanceAt(panel, 0, renderableManager.getMaterialInstanceAt(floor, 0));
    scene.addEntity(panel);
    return () => {
      'worklet';
      if (!panels.isValid) return;
      scene.removeEntity(panel);
      renderableManager.setMaterialInstanceAt(panel, 0, original);
    };
  });
  return null;
}
