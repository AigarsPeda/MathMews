import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';
import { startSlide, slidePose, type Pose, type Slide } from '@/utils/room-furniture-slide';
import { roomSupportGroup } from '@/utils/room-support';
import { kitchenUnits } from '@/utils/room-item-placement';

const quarter = Math.PI / 2;
const poseOf = (item: NativeRoomObject): Pose => ({
  x: item.position[0], z: item.position[2], turn: item.heading / quarter,
});
export type RoomSlideTarget = {
  home: Pose; goal: Pose; root: NativeRoomObject; children: NativeRoomObject[];
  homeY: number; kitchen: boolean; width: number; depth: number;
};
export type RoomSlide = { target: RoomSlideTarget; pose: Pose; y: number; startY: number; slide?: Slide };

/** Only the displaced roots slide. Their contents follow the same rigid transform. */
export function roomSlideTargets(original: NativeRoomObject[], displaced: NativeRoomObject[]) {
  if (!displaced.length) return;
  return displaced.filter(object => !object.supportId).map(root => {
    const before = original.find(object => object.instanceId === root.instanceId)!;
    const side = Math.abs(Math.sin(root.heading)) > .7 ? 2 : 0;
    return { home: poseOf(before), goal: poseOf(root), root, homeY: before.position[1],
      kitchen: kitchenUnits.has(root.modelId), width: root.max[side] - root.min[side],
      depth: root.max[2 - side] - root.min[2 - side],
      children: roomSupportGroup(displaced, [root.instanceId]).filter(child => child !== root) };
  });
}

// Keep the model, lighting and contact shadow on the same interpolated pose.
// The gesture mailbox always holds the unanimated selection in room coordinates.
export function stepRoomSlides(prior: RoomSlide[], targets: RoomSlideTarget[] | undefined,
  selection: NativeRoomObject | undefined, dt: number, reduced: boolean) {
  'worklet';
  const active: RoomSlide[] = [], shown: NativeRoomObject[] = [];
  const step = (target: RoomSlideTarget, last?: RoomSlide, returning = false) => {
    'worklet';
    const { root, home, goal } = target;
    if (selection?.instanceId === root.instanceId ||
      selection?.editingChildren?.some(child => child.instanceId === root.instanceId)) return;
    const to = returning ? home : goal;
    const endY = returning ? target.homeY : root.position[1];
    let slide = last?.slide, startY = last?.startY ?? target.homeY;
    if (!last || !slide || slide.to.x !== to.x || slide.to.z !== to.z || slide.to.turn !== to.turn) {
      startY = last?.y ?? target.homeY;
      slide = startSlide(last?.pose ?? home, to, target.kitchen ? 'kitchen' : returning ? 'shift' : 'push', target.width, target.depth);
    }
    const elapsed = slide ? slide.elapsed + Math.min(dt, 1 / 15) : 0;
    const moving = !reduced && slide && elapsed < slide.duration ? slide : undefined;
    const pose = moving ? slidePose(moving, elapsed) : to;
    const y = moving ? startY + (endY - startY) * elapsed / moving.duration : endY;
    if (moving || !returning) active.push({ target, pose, y, startY,
      slide: moving && { ...moving, elapsed } });
    const angle = (pose.turn - goal.turn) * quarter, c = Math.cos(angle), s = Math.sin(angle);
    const position: Vec3 = [pose.x, y, pose.z];
    shown.push({ ...root, position, heading: pose.turn * quarter });
    for (const child of target.children) {
      const dx = child.position[0] - goal.x, dz = child.position[2] - goal.z;
      shown.push({ ...child, heading: child.heading + angle, position: [
        pose.x + dx * c + dz * s, y + child.position[1] - root.position[1], pose.z - dx * s + dz * c,
      ] });
    }
  };
  if (targets) for (const target of targets) {
    step(target, prior.find(entry => entry.target.root.instanceId === target.root.instanceId));
  }
  for (const last of prior) {
    if (!targets?.some(t => t.root.instanceId === last.target.root.instanceId)) step(last.target, last, true);
  }
  const preview = !shown.length ? selection : selection
    ? { ...selection, editingChildren: [...(selection.editingChildren ?? []), ...shown] }
    : { ...shown[0], editingChildren: shown.slice(1) };
  return { active, preview };
}
