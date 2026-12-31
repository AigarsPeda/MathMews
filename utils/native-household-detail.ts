import type { Entity, FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import type { Feet } from '@/utils/household-steps';
import { smooth } from '@/utils/household-steps';
import type { Vec3 } from '@/utils/native-room-geometry';

type Joint = { entity: Entity; rest: Vec3 };
export type Breathing = { phase: number; effort: number; recline: number };

export function householdDetail(asset: FilamentAsset, manager: TransformManager, suffix: string) {
  function joint(name: string): Joint | undefined {
    const entity = asset.getFirstEntityByName(name + suffix);
    return entity && { entity, rest: manager.getTransform(entity).translation };
  }
  const soles = [-1, 1].flatMap((side) => {
    const arch = joint('Arch' + side);
    const hallux = joint('Hallux' + side);
    const toes = joint('Toes' + side);
    return arch && hallux && toes ? [{ arch, hallux, toes }] : [];
  });
  const upper = joint('UpperRibs');
  const lower = joint('LowerRibs');
  const jaw = joint('Mandible');
  const chest = joint('Chest');
  return upper && lower && jaw && chest && soles.length === 2 ? { upper, lower, jaw, chest, soles } : undefined;
}
type Rig = NonNullable<ReturnType<typeof householdDetail>>;

// Only the loaded forefoot flattens against the floor. Release the plantar
// fascia as the shoe leaves it. The entire chain is downstream of leg IK.
export function footBend(roll: number, lift: number) {
  'worklet';
  const load = 1 - smooth(Math.max(0, lift) / 13);
  const flex = Math.min(0.61, Math.max(0, roll) * 0.96) * (0.16 + 0.84 * load);
  return flex;
}

function bendSole(manager: TransformManager, identity: Mat4, joint: Joint, angle: number) {
  'worklet';
  // Slide the hinge back relative to the rising rear foot by exactly the
  // amount needed to keep the leg solver's contact point invariant.
  const dz = joint.rest[2] - 47.55;
  manager.setTransform(
    joint.entity,
    identity.rotate(-angle, [1, 0, 0]).translate([0, -18 + dz * Math.sin(angle), 47.55 + dz * Math.cos(angle)])
  );
}

export function flexFeet(manager: TransformManager, identity: Mat4, rig: Rig, feet?: Feet) {
  'worklet';
  for (let i = 0; i < 2; i++) {
    const { arch, hallux, toes } = rig.soles[i];
    const foot = feet?.[i];
    const angle = foot ? footBend(foot.roll, foot.lift) : 0;
    bendSole(manager, identity, arch, angle * 0.19);
    bendSole(manager, identity, hallux, angle);
    bendSole(manager, identity, toes, angle * 0.9);
  }
}

function air(phase: number) {
  'worklet';
  return phase < 0.4 ? smooth(phase / 0.4) : smooth((1 - phase) / 0.6);
}

// Keep breathing through activity and outfit changes. Recover more slowly
// than the initial rise in ventilation. No second rotation of the spine.
export function breathe(
  manager: TransformManager,
  identity: Mat4,
  rig: Rig,
  previous: Breathing | undefined,
  seconds: number,
  speed: number,
  small: boolean,
  reduced: boolean
): Breathing | undefined {
  'worklet';
  if (reduced) {
    manager.setTransform(rig.upper.entity, identity);
    manager.setTransform(rig.lower.entity, identity);
    return undefined;
  }
  const dt = Math.min(0.1, Math.max(0, seconds));
  const effort0 = previous?.effort ?? 0;
  const target = smooth(Math.abs(speed) / 1.6);
  const effort = target + (effort0 - target) * Math.exp(-dt / (target > effort0 ? 1.6 : 4.5));
  const tilt = smooth((Math.abs(manager.getTransform(rig.chest.entity).data[9]) - 0.35) / 0.55);
  const recline = tilt + ((previous?.recline ?? tilt) - tilt) * Math.exp(-dt / 0.3);
  const rate = (small ? 0.26 : 0.24) + 0.14 * effort - 0.038 * recline;
  const phase = ((previous?.phase ?? (small ? 0.34 : 0)) + dt * rate) % 1;
  const upper = air(phase) * (1 + effort * 0.52) * (1 - 0.58 * recline);
  const lower = air((phase + 0.024) % 1) * (1 + effort * 0.64) * (1 + 0.2 * recline);
  // Upper ribs lift forward. Lower ribs swing outward as the diaphragm descends.
  manager.setTransform(
    rig.upper.entity,
    identity.scaling([1 + 0.012 * upper, 1, 1 + 0.019 * upper]).translate([0, 0.54 * upper, 0.46 * upper])
  );
  manager.setTransform(
    rig.lower.entity,
    identity.scaling([1 + 0.021 * lower, 1, 1 + 0.015 * lower]).translate([0, 0.23 * lower, 0.52 * lower])
  );
  return { phase, effort, recline };
}

export function moveJaw(manager: TransformManager, identity: Mat4, rig: Rig, opening: number) {
  'worklet';
  // The authored lip target already supplies most of the opening. Let
  // the chin follow wide vowels without displacing the upper teeth.
  const angle = 0.041 * smooth((opening - 0.08) / 0.85);
  manager.setTransform(rig.jaw.entity, identity.rotate(angle, [1, 0, 0]).translate(rig.jaw.rest));
}
