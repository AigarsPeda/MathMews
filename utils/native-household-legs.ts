import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import gaits from '@/constants/household-gaits.json';
import { rugInset, type RugSurface } from '@/utils/native-ground-support';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';
import type { Playback } from '@/utils/household-motion';
import { smooth, type Feet } from '@/utils/household-steps';

function rugRise(p: Vec3, rugs: RugSurface[]) {
  'worklet';
  let rise = 0;
  for (const rug of rugs) {
    const cover = smooth(0.5 + rugInset(p, rug) * 5);
    rise = Math.max(rise, cover * (rug.height - FLOOR_Y));
  }
  return rise;
}

// Feet can stay on a thick rug after the pelvis has moved back onto a
// cushion. Fade only the pelvis support over the seated part of the arc.
export function residentRise(actor: Playback['actors']['alex'], p: Vec3, rugs: RugSurface[]) {
  'worklet';
  if (!actor.seated) return rugRise(p, rugs);
  return (1 - actor.seated) * rugRise(actor.position, rugs);
}

export function supportedFeet(feet: Feet, p: Vec3, heading: number, rise: number, rugs: RugSurface[]) {
  'worklet';
  if (!rugs.length) return feet;
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const result: Feet = [];
  for (const foot of feet) {
    const x = p[0] + (foot.x * c + foot.z * s) * gaits.unit;
    const z = p[2] + (foot.z * c - foot.x * s) * gaits.unit;
    const ground = rugRise([x, FLOOR_Y, z], rugs) * (1 - (foot.airborne ?? 0));
    result.push({ ...foot, lift: foot.lift + (ground - rise) / gaits.unit });
  }
  return result;
}

export function householdLegs(asset: FilamentAsset, manager: TransformManager, suffix: string) {
  const body = asset.getFirstEntityByName('Body' + suffix);
  const legs = [-1, 1].flatMap((side) => {
    const hip = asset.getFirstEntityByName('Thigh' + side + suffix);
    const knee = asset.getFirstEntityByName('Shin' + side + suffix);
    const shoe = asset.getFirstEntityByName('Foot' + side + suffix);
    if (!hip || !knee || !shoe) return [];
    const a = -manager.getTransform(knee).translation[1];
    const b = -manager.getTransform(shoe).translation[1];
    return [{ hip, knee, shoe, a, b }];
  });
  return body && legs.length === 2 ? { body, legs } : undefined;
}

// Solve after the clip blend so the displayed pelvis and animated hip
// offsets drive the knees. All coordinates here are unscaled glTF units.
export function plantHouseholdFeet(
  manager: TransformManager,
  identity: Mat4,
  rig: NonNullable<ReturnType<typeof householdLegs>>,
  feet: Feet
) {
  'worklet';
  const pelvis = manager.getTransform(rig.body).translation;
  let height = pelvis[1];
  const goals = rig.legs.map(({ hip, a, b }, i) => {
    const pivot = manager.getTransform(hip).translation;
    const { x, z, lift, roll, yaw } = feet[i];
    const edge = roll > 0 ? 47.55 : -13.9;
    const shift = edge * (1 - Math.cos(roll)) + 18 * Math.sin(roll);
    const dx = x + shift * Math.sin(yaw) - pivot[0] - pelvis[0];
    const dz = z + shift * Math.cos(yaw) - pivot[2] - pelvis[2];
    const y = lift + 18 * Math.cos(roll) + edge * Math.sin(roll) - pivot[1];
    // On the outside of a bend a leg can run out of reach. Lower both
    // hips together instead of stretching the shin or dragging the toe.
    height = Math.min(height, y + Math.sqrt(Math.max(0, (a + b) ** 2 - dx * dx - dz * dz)));
    return { pivot, dx, dz, y, roll, yaw };
  });
  if (height < pelvis[1]) manager.setTransform(rig.body, identity.translate([pelvis[0], height, pelvis[2]]));
  const X: Vec3 = [1, 0, 0],
    Y: Vec3 = [0, 1, 0],
    Z: Vec3 = [0, 0, 1];
  for (let i = 0; i < 2; i++) {
    const { hip, knee, shoe, a, b } = rig.legs[i];
    const { pivot, dx, dz, y, roll, yaw } = goals[i];
    const down = height - y;
    const cosine = (dx * dx + down * down + dz * dz - a * a - b * b) / (2 * a * b);
    const bend = Math.acos(Math.min(1, Math.max(-1, cosine)));
    const pitch = Math.atan2(-dz, Math.hypot(dx, down)) - Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
    const side = Math.atan2(dx, down);
    manager.setTransform(hip, identity.rotate(pitch, X).rotate(side, Z).translate(pivot));
    manager.setTransform(knee, identity.rotate(bend, X).translate([0, -a, 0]));
    manager.setTransform(
      shoe,
      identity
        .rotate(roll, X)
        .rotate(yaw, Y)
        .rotate(-side, Z)
        .rotate(-pitch - bend, X)
        .translate([0, -b, 0])
    );
  }
}
