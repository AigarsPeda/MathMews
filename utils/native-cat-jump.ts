import jump from '@/constants/cat-jump.json';
import type { Vec3 } from '@/utils/native-room-world';

export const CAT_JUMP_FORE_LIFT = jump.foreLift;

function ease(start: number, end: number, phase: number) {
  'worklet';
  const t = Math.max(0, Math.min(1, (phase - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

/** Round a velocity corner over a short interval on either side of contact.
 * At the center the change of slope is -1. Multiplying by the velocity
 * change of the root cancels its kink for the torso only. */
function followContact(offset: number, slope: number, span: number) {
  'worklet';
  const flight = jump.touchdown - jump.takeoff;
  // Limit travel to .13 rig units by tightening the window on steep
  // trajectories. Clamping the displacement would reintroduce a stop.
  const width = Math.min(.064, .13 * 6 * flight / Math.max(1, Math.abs(slope), span));
  const t = Math.max(0, 1 - Math.abs(offset) / width);
  return t * t * t * width / (6 * flight);
}

/** Shape the in-place clip to the actual jump. Distances are in rig units.
 * A climb starts chest first. On a drop the front reaches down while the
 * hips are still high. The nose rotates less than the trunk in both cases. */
export function catJumpBody(phase: number, from: Vec3, to: Vec3, scale: number, arc?: number) {
  'worklet';
  const rise = (to[1] - from[1]) / scale;
  const span = Math.hypot(to[0] - from[0], to[2] - from[2]) / scale;
  const climb = ease(0, 1.25, rise);
  const drop = ease(0, 1.25, -rise);
  const reach = ease(.3, 2.4, span);
  const takeoff = jump.takeoff, touch = jump.touchdown;
  // Direct arcs switch between zero support velocity and a parabola.
  // Obstacle hops already ease their travel and keep the original timing.
  const slope = 4 * (arc ?? 0) / scale;
  const launch = arc === undefined ? 0 : followContact(phase - takeoff, rise + slope, span);
  const land = arc === undefined ? 0 : followContact(phase - touch, slope - rise, span);
  const carry = launch * (rise + slope) + land * (slope - rise);
  const load = ease(.08, .135, phase) * (1 - ease(.135, takeoff, phase));
  const push = ease(.096, takeoff + .058, phase) * (1 - ease(.30, .56, phase));
  const dive = ease(.11, .38, phase) * (1 - ease(.57, .81, phase));
  const stretch = ease(.38, .60, phase) * (1 - ease(.67, .81, phase));
  // The shoulders still have forward speed at forefoot contact. Let them
  // pass over the loaded wrists as the elbows fold, then brake over the hips.
  const brace = ease(.42, touch - .012, phase) * (1 - ease(touch - .012, touch + .095, phase));
  const pitch = -.33 * climb * push + .36 * drop * dive + .095 * stretch * reach;
  return {
    pitch, neck: -.72 * pitch,
    lift: carry - .026 * climb * load + .11 * climb * push + .055 * reach * stretch,
    forward: span * (launch - land) + reach * (-.018 * load + .040 * push - .115 * brace),
    drop, climb, reach,
  };
}

/** Retarget the airborne pads before the existing contact solve. Keep the
 * trailing pair behind during extension, then bring them through under the
 * pelvis. The lead paw opens first, both forefeet arrive on the same beat. */
export function catJumpPaw(point: Vec3, index: number, phase: number, pose: ReturnType<typeof catJumpBody>,
  root: Vec3, heading: number, scale: number) {
  'worklet';
  const rear = index >= 2, lead = index % 2 === 0;
  const { drop, climb, reach } = pose;
  const liftOff = rear ? jump.takeoff : CAT_JUMP_FORE_LIFT;
  const contact = rear ? jump.hindTouchdown : jump.touchdown;
  if (phase <= liftOff || phase >= contact) return;
  const s = Math.sin(heading), c = Math.cos(heading);
  const delay = lead ? 0 : .038;
  const opening = ease(liftOff + (rear ? 0 : .035) + delay, (rear ? .34 : .28) + delay, phase);
  const extension = opening * (1 - ease(.43, rear ? .70 : .61, phase));
  const passing = opening * (1 - ease(.50, contact, phase));
  const stagger = (lead ? 1 : -1) * passing * reach;
  let forward = .057 * stagger;
  let lift = -.035 * stagger;
  if (rear) {
    // Delay the tuck after liftoff. A descending cat trails its hocks
    // longer and the toes clear the seat edge before folding forward.
    forward -= (.15 * climb + .27 * drop) * extension;
    // Slow the trailing hocks as the forelegs take the load. Maintain
    // clearance for the seat edge during the first half of the drop.
    lift += drop * (.080 * passing + .075 * ease(.52, .68, phase) * (1 - ease(.68, contact, phase)));
  } else {
    // Replace the deep midair tuck of the base clip with a downward
    // reach on a drop. The original contact position owns the last frame.
    const height = (point[1] - root[1]) / scale;
    const along = ((point[0] - root[0]) * s + (point[2] - root[2]) * c) / scale;
    const open = drop * opening * (1 - ease(.54, contact, phase));
    forward += (.65 - along) * open + .14 * climb * extension;
    // Peel up from the support before reaching beyond its edge.
    const peel = ease(liftOff + delay, .17 + delay, phase) * (1 - ease(.18 + delay, .32 + delay, phase));
    lift += (.105 - height) * open + .15 * climb * extension + .052 * peel;
  }
  point[0] += forward * s * scale;
  point[1] += lift * scale;
  point[2] += forward * c * scale;
}
