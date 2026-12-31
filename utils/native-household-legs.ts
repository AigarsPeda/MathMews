import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import gaits from '@/constants/household-gaits.json';
import { rugInset, type RugSurface } from '@/utils/native-ground-support';
import { FLOOR_Y, type Vec3 } from '@/utils/native-room-geometry';
import type { Playback } from '@/utils/household-motion';
import { closingStep, firstStepSway, smooth, stepEffort, transferSway, walkFit, type Feet } from '@/utils/household-steps';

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

// Keep the two separate support heights after a walk or pivot ends.
// Averaging them at the root on the first standing frame straightens
// the higher knee instantly when only one shoe is on the rug.
export function feetForPose(
  actor: Playback['actors']['alex'],
  p: Vec3,
  rise: number,
  rugs: RugSurface[],
  stance?: Feet
) {
  'worklet';
  if (actor.feet) return supportedFeet(actor.feet, p, actor.heading, rise, rugs);
  if (!stance || !rugs.length || actor.seated || actor.fridge) return;
  const clip = actor.clip;
  if (clip === 'jump' || clip === 'bath' || clip === 'hug' || clip === 'throw') return;
  const feet = supportedFeet(stance, p, actor.heading, rise, rugs);
  if (Math.abs(feet[0].lift) + Math.abs(feet[1].lift) > 0.0001) return feet;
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
  return body && legs.length === 2
    ? { body, legs, small: !!suffix, standing: manager.getTransform(body).translation[1] }
    : undefined;
}

// Adjust the blended pose before solving either leg. A few centimetres
// at a counter shouldn't load the knees like a full quarter turn. Keep
// a little flexion through the middle of a four-step reversal.
function balance(rig: NonNullable<ReturnType<typeof householdLegs>>, p: Vec3, actor: Playback['actors']['alex']): Vec3 {
  'worklet';
  const { turn, walk, phase } = actor;
  if (actor.clip !== 'turn') {
    if (!walk || walk.close) return p;
    const fit = walkFit(walk, phase, actor.fade, actor.speed);
    const y = p[1] + fit.height / gaits.unit;
    return [
      p[0] * (1 - 0.18 * fit.compact),
      y + (rig.standing - y) * (0.34 * fit.compact + fit.launch),
      p[2] * fit.forward,
    ];
  }
  if (!turn && !walk?.close) return p;
  const effort = stepEffort(turn, walk);
  const t = turn ? turn.t : walk && walk.close ? walk.distance / walk.length : 0;
  const active = smooth(actor.fade);
  const transfer = Math.sin(2 * Math.PI * phase);
  // The clip sways five units either way. Add the rest of the shift this
  // particular step has time for, so the standing leg takes the weight.
  const sway = transferSway(rig.small ? 'mia' : 'alex', turn, walk) / gaits.unit;
  const shift = (sway - 5) * transfer;
  const through = Math.sin(Math.PI * t) ** 2;
  const drop = (rig.standing - p[1]) * (0.66 - 0.62 * effort);
  const offset = (rig.small ? 2.2 : 2.6) * through * effort;
  return [p[0] - active * shift, p[1] + active * (drop - offset), p[2]];
}

// Solve after the clip blend so the displayed pelvis and animated hip
// offsets drive the knees. All coordinates here are unscaled glTF units.
export function plantHouseholdFeet(
  manager: TransformManager,
  identity: Mat4,
  rig: NonNullable<ReturnType<typeof householdLegs>>,
  feet: Feet,
  actor?: Playback['actors']['alex']
) {
  'worklet';
  const base = manager.getTransform(rig.body).translation;
  const fitted = actor && (actor.walking || actor.turn) ? balance(rig, base, actor) : base;
  const stop = actor && closingStep(actor, rig.small ? 'mia' : 'alex');
  const sway = actor ? firstStepSway(actor, rig.small ? 'mia' : 'alex') / gaits.unit : 0;
  const pelvis: Vec3 =
    stop || sway
      ? [
          fitted[0] + sway,
          fitted[1] + (stop?.height ?? 0) / gaits.unit,
          fitted[2] - (stop?.back ?? 0) / gaits.unit,
        ]
      : fitted;
  let ceiling = Infinity;
  // Reserve about eight degrees of flexion through a travelling step.
  // Ease into the limit rather than snapping the knee straight and
  // bending it again as soon as the heel passes the hip.
  // At rest the rig has straight legs. The knee angle is roughly
  // proportional to the square root of the shortening near extension.
  // Ramp that angle in and out, including the last frame of a pivot.
  const flex = Math.max(feet[0].flex ?? 0, feet[1].flex ?? 0);
  const reserve = flex * flex;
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
    const span = (a + b) * (1 - 0.0026 * reserve);
    const limit = y + Math.sqrt(Math.max(0, span * span - dx * dx - dz * dz));
    ceiling = Math.min(ceiling, limit);
    // Let the knee follow the toes through a turn. Solve in this plane,
    // then remove its yaw at the shoe to preserve the room-space contact.
    const plane = flex ? 0.68 * yaw : 0;
    const c = Math.cos(plane),
      s = Math.sin(plane);
    return { pivot, dx: dx * c - dz * s, dz: dx * s + dz * c, y, roll, yaw, plane };
  });
  const overlap = reserve ? Math.max(0, 1 - Math.abs(pelvis[1] - ceiling) / (2.8 * reserve)) : 0;
  const height = Math.min(pelvis[1], ceiling) - 0.7 * reserve * overlap * overlap;
  if (pelvis !== base || height < pelvis[1])
    manager.setTransform(rig.body, identity.translate([pelvis[0], height, pelvis[2]]));
  const X: Vec3 = [1, 0, 0],
    Y: Vec3 = [0, 1, 0],
    Z: Vec3 = [0, 0, 1];
  for (let i = 0; i < 2; i++) {
    const { hip, knee, shoe, a, b } = rig.legs[i];
    const { pivot, dx, dz, y, roll, yaw, plane } = goals[i];
    const down = height - y;
    const cosine = (dx * dx + down * down + dz * dz - a * a - b * b) / (2 * a * b);
    const bend = Math.acos(Math.min(1, Math.max(-1, cosine)));
    const pitch = Math.atan2(-dz, Math.hypot(dx, down)) - Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
    const side = Math.atan2(dx, down);
    const thigh = identity.rotate(pitch, X).rotate(side, Z);
    manager.setTransform(hip, (plane ? thigh.rotate(plane, Y) : thigh).translate(pivot));
    manager.setTransform(knee, identity.rotate(bend, X).translate([0, -a, 0]));
    manager.setTransform(
      shoe,
      identity
        .rotate(roll, X)
        .rotate(yaw - plane, Y)
        .rotate(-side, Z)
        .rotate(-pitch - bend, X)
        .translate([0, -b, 0])
    );
  }
}
