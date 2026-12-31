import { useFilamentContext, useWorkletEffect, type FilamentAsset } from 'react-native-filament';

// Each window redraws these silhouettes. Keep four dominant pieces per
// apartment item, while all pieces still receive light and shadows.
const FURNITURE_CASTERS = 4;

/** Configure once per loaded asset; movement and animation reuse its shadow geometry. */
export function useModelShadows(asset: FilamentAsset | undefined, kind: 'full' | 'cat' | 'furniture' = 'full') {
  'use no memo'; // Keep the sort and map callbacks inside the drawing worklet.
  const { lightManager, renderableManager, transformManager } = useFilamentContext();
  // Older native binaries retain contact shadows until the next native rebuild.
  const supported = lightManager.shadowMapsSupported === true;
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || !supported) return;
    let entities = asset.getRenderableEntities();
    // The animated body includes ears, paws and tail. Fur, face details and
    // hidden props need no separate shadow pass. Keep unknown rigs intact.
    const body = kind === 'cat' ? asset.getFirstEntityByName('Game cat skin') : undefined;
    if (kind === 'furniture' && entities.length > FURNITURE_CASTERS) {
      // Rank silhouette contributors by box surface area, so a thin tabletop
      // still beats a knob. Fetch each bound just once, outside the comparator.
      entities = entities.map(entity => {
        const bounds = renderableManager.getAxisAlignedBoundingBox(entity).halfExtent;
        const scale = transformManager.getTransform(entity).scale;
        const x = bounds[0] * scale[0], y = bounds[1] * scale[1], z = bounds[2] * scale[2];
        return { entity, area: x * y + x * z + y * z };
      }).sort((a, b) => b.area - a.area).map(part => part.entity);
    }
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      // The native binding excludes transparent glass and unlit effects.
      const cast = body ? entity.id === body.id : kind !== 'furniture' || i < FURNITURE_CASTERS;
      renderableManager.setCastShadow(entity, cast);
      renderableManager.setReceiveShadow(entity, true);
    }
  });
}
