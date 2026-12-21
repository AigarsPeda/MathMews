import { MAX, MIN, type Item } from '@/utils/room-floor-layout';

export type Pose = Pick<Item, 'x' | 'z' | 'turn'>;
export type Motion = 'kitchen' | 'shift' | 'push';

// Only the rendered pose is interpolated. The editor always works with complete slots.
export function startSlide(from: Pose, to: Pose, motion: Motion = 'kitchen', width = 1.104, depth = .672) {
  'worklet';
  const dx = to.x - from.x, dz = to.z - from.z;
  const angle = to.turn - from.turn;
  const turn = angle - 4 * Math.round(angle / 4);
  const distance = Math.hypot(dx, dz);
  if (distance < .0001 && Math.abs(turn) < .0001) return;

  // On a long swap, pass in front of the intervening cabinets so the returning
  // cabinet remains visible. Short shifts travel straight along the worktop.
  const vertical = to.turn % 2 === 1;
  const cross = vertical ? to.x : to.z;
  const sign = to.turn < 2 ? 1 : -1;
  const space = (sign === 1 ? MAX - cross : cross - MIN) - depth / 2;
  const pass = motion === 'kitchen' && turn === 0 && distance > width + .05 && Math.abs(vertical ? dx : dz) < .01
    ? sign * Math.max(0, Math.min(space, depth + .04)) : 0;
  // Follow the inside of an L: leave along the old front's normal first,
  // then approach along the new one. Both coordinates stay between the slots.
  const outgoing = (vertical ? dz : dx) * (from.turn < 2 ? 1 : -1);
  const incoming = (vertical ? dx : dz) * sign;
  const bend = motion === 'kitchen' && Math.abs(turn) === 1 && outgoing > 0 && incoming < 0 ? (vertical ? -1 : 1) : 0;
  const duration = motion === 'push' ? .14 + Math.min(.14, distance * .18) : .24 + Math.min(.18, distance * .065);
  return { from, to, dx, dz, turn, duration, vertical, pass, bend, motion, elapsed: 0 };
}
export type Slide = NonNullable<ReturnType<typeof startSlide>>;

export function slidePose(slide: Slide, elapsed: number): Pose {
  'worklet';
  if (elapsed >= slide.duration) return slide.to;
  const t = elapsed / slide.duration;
  // A push receives a new endpoint at every finger sample. Start moving at
  // once so frequent retargeting doesn't keep restarting a slow ease-in.
  const progress = slide.motion === 'push' ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
  const bend = slide.bend * progress * (1 - progress);
  const ramp = Math.min(1, Math.min(t, 1 - t) * 4);
  const offset = slide.pass * ramp * ramp * (3 - 2 * ramp);
  return {
    x: slide.from.x + slide.dx * (progress + bend) + (slide.vertical ? offset : 0),
    z: slide.from.z + slide.dz * (progress - bend) + (slide.vertical ? 0 : offset),
    turn: slide.from.turn + slide.turn * progress,
  };
}
