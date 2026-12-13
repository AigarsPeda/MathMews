import { CAT_GAITS } from '@/utils/native-cat-gaits';
import type { Vec3 } from '@/utils/native-room-world';

export function catLaunchBlend(progress: number) {
  'worklet';
  const t = Math.max(0, Math.min(1, progress));
  return t * t * (3 - 2 * t);
}

/** A nearby target needs one placement per pad. The diagonal pairs take
 * turns supporting the torso, with the hind pad following slightly later. */
export function catRepositionPaw(initial: Vec3, neutral: Vec3, end: Vec3,
  heading: number, scale: number, time: number, paw: number) {
  'worklet';
  const starts = (paw === 0 || paw === 3 ? 0 : .5) + (paw >= 2 ? .035 : 0);
  const t = Math.max(0, Math.min(1, (time - starts) / .465));
  const blend = catLaunchBlend(t);
  const c = Math.cos(heading), s = Math.sin(heading);
  const dx = end[0] + scale * (neutral[0] * c + neutral[2] * s) - initial[0];
  const dz = end[2] + scale * (neutral[2] * c - neutral[0] * s) - initial[2];
  const lift = Math.min(.09 * scale, .26 * Math.hypot(dx, dz)) * 16 * t * t * (1 - t) ** 2;
  const point: Vec3 = [initial[0] + dx * blend,
    initial[1] + (end[1] + neutral[1] * scale - initial[1]) * blend + lift,
    initial[2] + dz * blend];
  return { point, blend };
}

/** Match cat_gaits.py's lateral walk: fore L/R, hind L/R. A paw already in
 * swing finishes that step; grounded paws wait for their own lift-off.
 */
export function catLaunchStep(phase: number, distance: number, paw: number) {
  'worklet';
  const { offsets, stance } = CAT_GAITS.walk;
  const gait = ((phase - offsets[paw]) % 1 + 1) % 1;
  const start = gait < stance - 1e-6 ? Math.min(.32, stance - gait) : 0;
  const contact = 1 - gait;
  // A nearly finished authored swing still needs time to lift this formerly
  // planted foot. It can join the following stance after touchdown.
  const end = Math.max(contact, .18);
  return { progress: catLaunchBlend((distance - start) / (end - start)),
    done: distance >= end, start, end, contact };
}

/** First-step contacts are world anchored. Only airborne feet approach the
 * walking pose, so moving the torso cannot drag a planted paw along the floor.
 */
export function catLaunchPaw(initial: Vec3, neutral: Vec3, animated: Vec3, root: Vec3,
  heading: number, scale: number, stride: number, phase: number, distance: number, paw: number): Vec3 {
  'worklet';
  const step = catLaunchStep(phase, distance, paw);
  if (step.done) return animated;
  const c = Math.cos(heading), s = Math.sin(heading);
  const forward = neutral[2] + stride * (CAT_GAITS.walk.stance / 2 + step.contact - distance);
  const target: Vec3 = [root[0] + (neutral[0] * c + forward * s) * scale,
    root[1] + neutral[1] * scale, root[2] + (forward * c - neutral[0] * s) * scale];
  const swing = Math.max(0, Math.min(1, (distance-step.start)/(step.end-step.start)));
  const lift = (.065 + .03 * Math.max(0, Math.min(1, (stride - .36) / .44))) * 16*swing*swing*(1-swing)**2 * scale;
  return [initial[0] + (target[0] - initial[0]) * step.progress,
    initial[1] + (target[1] - initial[1]) * step.progress + lift,
    initial[2] + (target[2] - initial[2]) * step.progress];
}

/** Carry the current crouch into the walk. A landing recovers after the hind
 * paws can step; it must not add the second dip used for a turning push-off. */
export function catLaunchSpine(initial: number, walking: number, distance: number, stride: number, landing = false) {
  'worklet';
  const settle = catLaunchBlend(landing ? (distance - .35) / .55 : distance / .20);
  return (initial - walking) * (1 - settle)
    - (landing ? 0 : .08) * Math.min(1, stride / CAT_GAITS.walk.stride) * settle * (1 - catLaunchBlend((distance - .50) / .40));
}
