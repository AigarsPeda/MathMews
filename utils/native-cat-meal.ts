import type { Entity, TransformManager } from 'react-native-filament';
import { CAT_ANIMATION_CLIPS } from '@/constants/cat-animation-clips';
import meal from '@/constants/cat-meal.json';
import { tailParentAxis } from '@/utils/native-cat-contact';
import { ROOM_VIEW_HEADING, type Vec3 } from '@/utils/native-room-geometry';

const frames = CAT_ANIMATION_CLIPS.eating[0];
const { biteFrames, bowlLevels } = meal;

function ease(frame: number, from: number, to: number) {
  'worklet';
  const t = Math.max(0, Math.min(1, (frame - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Follow the placed food with the neck and skull, leaving the planted body
 * and the authored jaw, whisker, ear and eyelid animation intact. */
export function bowlMealPose(phase: number, size: number, distance: number, floorOffset: number, heading: number) {
  'worklet';
  const frame = phase * frames;
  const first = biteFrames[0], last = biteFrames[biteFrames.length - 1];
  const lean = ease(frame, 3, first - 2) * (1 - ease(frame, last + 2, frames - 2));
  let level = bowlLevels[0], lift = 0, tilt = 0, search = 0, nibble = 0;
  for (let i = 0; i < biteFrames.length; i++) {
    const bite = biteFrames[i], since = frame - bite;
    if (i) level += (bowlLevels[i] - bowlLevels[i-1]) * ease(frame, biteFrames[i-1] + 1, bite - 2);
    // A quick opening nibble, then lift the chin for the longer chews.
    const chew = ease(since, 0, i === 0 ? 2.8 : 4) * (1 - ease(since, 4, i === 0 ? 7 : 12));
    const side = i % 2 ? 1 : -1;
    nibble += ease(since, -4, 0) * (1 - ease(since, 0, 4));
    lift += chew * (i === 0 ? .045 : i === 2 ? .18 : .12);
    tilt += side * chew * .075;
    search += side * .045 * ease(since, -6, -1) * (1 - ease(since, 0, 5));
  }
  // The authored mouth closes .22 units above the paws. Share the height
  // adjustment between lifting the neck and tipping the chin up.
  const height = Math.max(-.12, Math.min(1, level * size + floorOffset - .22)) * lean;
  // Reach over the near lip, then draw back while chewing. Large bowls
  // are sampled near the edge to stay within the neck's range.
  const nearEdge = Math.min(.79, Math.max(.32, distance - .88 - .14 * size));
  const reach = Math.min(nearEdge, Math.max(0, distance - .97 - .045 * size)) * (.68 * lean + .32 * nibble);
  // Tip the muzzle down over a tall rim. Raise the skull around the bite
  // so the cheek and collar clear the ceramic even on the last layer.
  const overRim = ease(size, 2.4, 5) * lean;
  const glance = ease(frame, biteFrames[2] + 1, 49) * (1 - ease(frame, 50, biteFrames[3] - 2));
  const savour = ease(frame, last + 1, 86) * (1 - ease(frame, 88, frames));
  const towardCamera = Math.sin(ROOM_VIEW_HEADING - heading);
  return {
    up: .78 * height + .6 * lift + .28 * overRim,
    forward: reach - .26 * height - .35 * lift + .25 * overRim,
    pitch: -.46 * height - lift + .66 * overRim,
    yaw: search + towardCamera * (.84 * glance + .62 * savour),
    roll: tilt + .085 * savour,
  };
}

export function applyBowlMeal(manager: TransformManager, chest: Entity, neck: Entity, head: Entity,
  heading: number, pose: ReturnType<typeof bowlMealPose>) {
  'worklet';
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const ahead: Vec3 = [sin, 0, cos], side: Vec3 = [cos, 0, -sin], up: Vec3 = [0, 1, 0];
  // Each transform is parent-local. Split the displacement down the neck
  // so the collar follows the skull and the shoulders keep their footing.
  for (const [joint, parent] of [[neck, chest], [head, neck]]) {
    const basis = manager.getWorldTransform(parent).data;
    const local = manager.getTransform(joint), pivot = local.translation;
    const rise = tailParentAxis(up, basis), forward = tailParentAxis(ahead, basis);
    const offset = rise.map((v, k) => (v * pose.up + forward[k] * pose.forward) * .5) as Vec3;
    if (joint === neck) manager.setTransform(joint, local.translate(offset));
    else manager.setTransform(joint, local.translate(pivot.map(v => -v) as Vec3)
      .rotate(pose.pitch, tailParentAxis(side, basis)).rotate(pose.yaw, rise).rotate(pose.roll, forward)
      .translate(pivot.map((v, k) => v + offset[k]) as Vec3));
  }
}
