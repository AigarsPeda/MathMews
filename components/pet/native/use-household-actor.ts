/* eslint-disable @typescript-eslint/no-require-imports */
import { useEffect, useMemo } from 'react';
import { useAnimator, useFilamentContext, useModel } from 'react-native-filament';
import { Worklets } from 'react-native-worklets-core';
import type { SofaPose } from '@/utils/native-household-gestures';
import type { Person, Resident } from '@/utils/household-day';
import { householdHair, type HairState } from '@/utils/native-household-hair';
import { householdDetail, type Breathing } from '@/utils/native-household-detail';
import { householdPosture } from '@/utils/native-household-posture';
import { householdArms } from '@/utils/native-household-arms';
import { householdLegs } from '@/utils/native-household-legs';
import { householdFingers } from '@/utils/native-household-fingers';
import type { GirdleState } from '@/utils/household-shoulders';
import type { VertebralState } from '@/utils/household-vertebrae';
import type { ResidentDynamics } from '@/utils/household-dynamics';
import type { FabricState } from '@/utils/household-fabric';
import { householdGarment, nightLayers } from '@/utils/native-household-cloth';
import { useModelShadows } from './use-model-shadows';

// Both the apartment and a standalone performance use the same timeline
// and joint names. An outfit can provide its own compatible model variant.
export type HouseholdOutfit = { person: Person; source: number; surface: string; release: number };

const outfits: Record<Person, HouseholdOutfit> = {
  alex: {
    person: 'alex',
    source: require('@/assets/3d/household/cafe/alex.glb'),
    surface: 'Blazer surface',
    release: 0.068,
  },
  mia: { person: 'mia', source: require('@/assets/3d/household/cafe/mia.glb'), surface: 'Pullover surface', release: 0.094 },
};

export type RegisterResident = (id: string, entities: { id: number }[]) => () => void;

export function useHouseholdActor(id: Resident, outfit?: HouseholdOutfit, register?: RegisterResident) {
  const suffix = id === 'maple' ? undefined : id === 'mia' ? '.001' : '';
  const look = id === 'maple' ? undefined : outfit?.person === id ? outfit : outfits[id];
  const source = look ? look.source : require('@/assets/3d/household/maple.glb');
  const { transformManager } = useFilamentContext();
  const model = useModel(source);
  const asset = model.state === 'loaded' ? model.asset : undefined;
  const root = model.state === 'loaded' ? model.rootEntity : undefined;
  const animator = useAnimator(asset);
  useModelShadows(asset);
  useEffect(() => asset && register?.('resident:' + id, asset.getRenderableEntities()), [asset, id, register]);
  return useMemo(() => {
    const detail = (name: string, count: number) => {
      const mesh = asset?.getFirstEntityByName(name);
      return asset && mesh && asset.getMorphTargetCountAt(mesh) === count ? mesh : undefined;
    };
    return {
      root,
      animator,
      hidden: Worklets.createSharedValue(false),
      dynamics: Worklets.createSharedValue<ResidentDynamics | undefined>(undefined),
      bodyTime: Worklets.createSharedValue<number | undefined>(0),
      layers: asset && look && suffix !== undefined ? nightLayers(asset, suffix, look.surface) : undefined,
      wearing: Worklets.createSharedValue(0),
      garment:
        asset && look && suffix !== undefined
          ? householdGarment(asset, suffix, look.surface, look.release, transformManager)
          : undefined,
      hem: Worklets.createSharedValue<{ speed: number; state?: FabricState }>({ speed: 0 }),
      quilt: Worklets.createSharedValue<FabricState | undefined>(undefined),
      folds: Worklets.createSharedValue<number[]>([]),
      bends: Worklets.createSharedValue<number[][]>([]),
      shoulders: Worklets.createSharedValue<GirdleState[] | undefined>(undefined),
      spineState: Worklets.createSharedValue<VertebralState | undefined>(undefined),
      hands: asset && suffix !== undefined ? householdFingers(asset, transformManager, suffix) : undefined,
      fingers: look && asset && [detail('Palm-1' + suffix + ' surface', 2), detail('Cup' + suffix + ' surface', 2)],
      grip: Worklets.createSharedValue<number[][]>([]),
      faces: look && asset && [detail('Head' + suffix + ' surface', 6), detail('Night Head surface' + suffix, 6)],
      eyes: look && asset && (detail('Night Eyes surface' + suffix, 2) ?? detail('Night Eyes surface' + suffix, 1)),
      expression: Worklets.createSharedValue<number[]>([]),
      detail: asset && suffix !== undefined ? householdDetail(asset, transformManager, suffix) : undefined,
      breathing: Worklets.createSharedValue<Breathing | undefined>(undefined),
      hair: asset && suffix !== undefined ? householdHair(asset, transformManager, suffix) : undefined,
      hairState: Worklets.createSharedValue<HairState | undefined>(undefined),
      posture: asset && suffix !== undefined ? householdPosture(asset, transformManager, suffix) : undefined,
      gaze: Worklets.createSharedValue<number[]>([]),
      sofaPose: Worklets.createSharedValue<SofaPose | undefined>(undefined),
      arms: asset && suffix !== undefined ? householdArms(asset, transformManager, suffix) : undefined,
      legs: asset && suffix !== undefined ? householdLegs(asset, transformManager, suffix) : undefined,
    };
  }, [root, animator, asset, transformManager, suffix, look]);
}
