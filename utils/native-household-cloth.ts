import type { FilamentAsset, TransformManager } from 'react-native-filament';
import { smooth } from '@/utils/household-steps';
import type { householdLegs } from '@/utils/native-household-legs';

// Match the order of the shape keys built by garment_folds. The
// shoulder line stays on Chest while each thigh lifts its own hem.
export function householdGarment(asset: FilamentAsset, suffix: string, surface: string, release: number) {
  const mesh = asset.getFirstEntityByName(surface);
  const chest = asset.getFirstEntityByName('Chest' + suffix);
  if (!mesh || !chest) return;
  const count = asset.getMorphTargetCountAt(mesh);
  if (count !== 4 && count !== 5) return;
  const layer = asset.getFirstEntityByName('Night ' + surface);
  const shirt = layer && asset.getMorphTargetCountAt(layer) === count ? layer : undefined;
  return { mesh, chest, release, drape: count === 5, shirt };
}

export function garmentWeights(
  manager: TransformManager,
  garment: NonNullable<ReturnType<typeof householdGarment>>,
  legs: NonNullable<ReturnType<typeof householdLegs>>,
  previous: number[],
  seconds: number
) {
  'worklet';
  const chest = manager.getTransform(garment.chest).data;
  const pitch = Math.atan2(chest[6], chest[5]);
  const weights: number[] = [];
  for (const { hip } of legs.legs) {
    // Use the rendered joints, including shortened steps, turns and
    // post-blend foot placement. The rear leg doesn't push up the front.
    const thigh = manager.getTransform(hip).data;
    const bend = pitch - Math.atan2(thigh[6], thigh[5]);
    const lap = smooth((bend - 0.63) / 0.85);
    const stride = smooth((bend - 0.08) / 0.65) * (1 - lap);
    for (const target of [stride, lap]) {
      const was = previous[weights.length] ?? target;
      // Fabric catches the leg quickly and settles a little later.
      const lag = target > was ? 0.028 : garment.release;
      weights.push(target + (was - target) * Math.exp(-seconds / lag));
    }
    // A quick sit can engage the lap fold before the stride has relaxed.
    const i = weights.length - 2;
    weights[i] = Math.min(weights[i], 1 - weights[i + 1]);
  }
  if (garment.drape) {
    const target = smooth((pitch - 0.08) / 0.92);
    weights.push(target + ((previous[4] ?? target) - target) * Math.exp(-seconds / 0.045));
  }
  return weights;
}

// Only swap the mesh children. The underlying joint hierarchy, including
// the two wrists and all foot contacts, is shared between outfits.
export function nightLayers(asset: FilamentAsset, suffix: string, surface: string) {
  const eyes = asset.getFirstEntityByName('Night Eyes surface' + suffix);
  if (!eyes) return;
  const parts = [
    'Head',
    'Chest',
    'Sleeve1',
    'Sleeve-1',
    'Forearm1',
    'Forearm-1',
    'Thigh1',
    'Thigh-1',
    'Shin1',
    'Shin-1',
    'Foot1',
    'Foot-1',
  ];
  const pairs = [...parts, 'shirt'].flatMap((name) => {
    const day = asset.getFirstEntityByName(name === 'shirt' ? surface : name + suffix + ' surface');
    const night = asset.getFirstEntityByName('Night ' + (name === 'shirt' ? surface : name + ' surface' + suffix));
    return day && night ? [{ day, night, mask: name === 'Head' ? 1 : /^(Shin|Thigh|Foot)/.test(name) ? 2 : 4 }] : [];
  });
  if (pairs.length === parts.length + 1) return { eyes, pairs };
}
