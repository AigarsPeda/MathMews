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
function followContact(offset: number, slope: number, span: number, runningLaunch = false) {
  'worklet';
  const flight = jump.touchdown - jump.takeoff;
  // On a running launch the shoulders can start rising as the forepaws
  // release. Spread the velocity change across the remaining hind push.
  const window = runningLaunch ? jump.takeoff - jump.foreLift : .064;
  // Limit travel to .13 rig units by tightening the window on steep
  // trajectories. Clamping the displacement would reintroduce a stop.
  const width = Math.min(window, .13 * 6 * flight / Math.max(1, Math.abs(slope), span));
  const t = Math.max(0, 1 - Math.abs(offset) / width);
  return t * t * t * width / (6 * flight);
}

/** Shape the in-place clip to the actual jump. Distances are in rig units.
 * A climb starts chest first. On a drop the front reaches down while the
 * hips are still high. The nose rotates less than the trunk in both cases. */
export function catJumpBody(phase: number, from: Vec3, to: Vec3, scale: number, arc?: number, running = false, braking = false) {
  'worklet';
  const rise = (to[1] - from[1]) / scale;
  const span = Math.hypot(to[0] - from[0], to[2] - from[2]) / scale;
  const climb = ease(0, 1.25, rise);
  const drop = ease(0, 1.25, -rise);
  const deepDrop = ease(2.1, 3.6, -rise);
  const reach = ease(.3, 2.4, span);
  const takeoff = jump.takeoff, touch = jump.touchdown;
  // Direct arcs switch between zero support velocity and a parabola.
  // Obstacle hops already ease their travel and keep the original timing.
  const slope = 4 * (arc ?? 0) / scale;
  const launch = arc === undefined ? 0 : followContact(phase - takeoff, rise + slope, span, running);
  const land = arc === undefined ? 0 : followContact(phase - touch, slope - rise, span);
  const carry = launch * (rise + slope) + land * (slope - rise);
  const load = ease(.08, .135, phase) * (1 - ease(.135, takeoff, phase));
  const push = ease(.096, takeoff + .058, phase) * (1 - ease(.30, .56, phase));
  const dive = ease(.11, .38, phase) * (1 - ease(.57, .81, phase));
  const stretch = ease(.38, .60, phase) * (1 - ease(.67, .81, phase));
  // The shoulders still have forward speed at forefoot contact. Let them
  // pass over the loaded wrists as the elbows fold, then brake over the hips.
  const braceAt = braking ? touch : touch - .012;
  const brace = ease(.42, braceAt, phase) * (1 - ease(braceAt, touch + .095, phase));
  const tip = deepDrop * ease(.37, .52, phase) * (1 - ease(.52, .66, phase));
  const pitch = -.33 * climb * push + .36 * drop * dive + .095 * stretch * reach + .145 * tip;
  // Sight over the obstacle during the crouch on a high, level leap.
  // Release the chin as the shoulders rise past the obstacle.
  const lookUp = ease(3, 4, span) * ease(1.2, 1.7, (arc ?? 0) / scale) *
    (1 - ease(.05, .5, Math.abs(rise))) * ease(.075, .155, phase) * (1 - ease(takeoff, .35, phase));
  return {
    pitch, neck: -.72 * pitch - .12 * lookUp,
    lift: carry - .026 * climb * load + .11 * climb * push + .055 * reach * stretch,
    forward: span * ((running ? 0 : launch) - (braking ? 0 : land)) + reach * (-.018 * load + .040 * push - .115 * brace),
    drop, deepDrop, climb, reach,
  };
}

/** A straight braking step. The hind paws reach the final stance on
 * their first contact. Exchange the wrists once each, after loading. */
export function catFloorStridePaw(point:Vec3,index:number,phase:number,travel:number,
  from:Vec3,to:Vec3,scale:number) {
  'worklet';
  const rear=index>=2;
  const swing=rear ? 0 : index===0 ? ease(.41,.71,phase) : ease(.72,.98,phase);
  // The second wrist is still off the floor for the first 38 ms.
  // Match the root's entry speed, then stop before the pad loads.
  const t=index===1 ? Math.min(1,phase/.10) : 0;
  const lead=t*(.50+t*(.20-.30*t));
  const advance=rear ? travel+(1-travel)*ease(.16,.38,phase) : lead+(1-lead)*swing;
  point[0]+=(to[0]-from[0])*advance;
  point[2]+=(to[2]-from[2])*advance;
  point[1]+=scale*(index===0 ? .095 : .072)*4*swing*(1-swing);
}

/** Retarget the airborne pads before the existing contact solve. Keep the
 * trailing pair behind during extension, then bring them through under the
 * pelvis. The lead paw opens first, both forefeet arrive on the same beat. */
export function catJumpPaw(point: Vec3, index: number, phase: number, pose: ReturnType<typeof catJumpBody>,
  root: Vec3, heading: number, scale: number, highTransfer = false, gather = 0) {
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
    if(highTransfer) {
      // Extend the hip through push-off, flex the hocks under the belly
      // at the apex, then let the landing pose open them again.
      const kick=ease(jump.takeoff,.29,phase)*(1-ease(.31,.43,phase));
      const tuck=ease(.37,.51,phase)*(1-ease(.52,.67,phase));
      forward+=reach*(.115*tuck-.14*kick);
      lift+=reach*(.105*tuck-.055*kick);
      // The baked hocks already rise to belly height. Sweep the feet
      // forward under the hips while keeping the pads below the fur.
      const swing=gather*reach*ease(.29,.455,phase)*(1-ease(.455,.615,phase));
      forward+=.215*swing;
      lift-=.095*swing;
    }
    if(pose.deepDrop) {
      const collect=pose.deepDrop*ease(.38,.535,phase)*(1-ease(.535,.70,phase));
      forward+=.045*collect;
      lift+=.16*collect;
    }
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
    if(pose.deepDrop) {
      // One wrist reaches over the edge first. The second catches up
      // during descent, before either paw takes the landing load.
      const lean=ease(.23+delay,.32+delay,phase)*(1-ease(.32+delay,.555+delay,phase));
      // Draw both wrists back briefly as the hind feet leave the edge.
      // Unfold the elbows through the apex, then reach for the floor.
      const tuck=pose.deepDrop*ease(.17,.30,phase)*(1-ease(.30,.54,phase));
      lift+=.142*tuck;
      forward-=.115*tuck;
      const fold=pose.deepDrop*lean;
      lift+=(lead ? -.025 : .205)*fold;
      forward+=(lead ? .045 : -.105)*fold;
      // Keep reaching down while the chest tips forward. Open the
      // elbow before contact and let the authored pad own touchdown.
      const extend=pose.deepDrop*ease(.545,.65,phase)*(1-ease(.682,contact,phase));
      lift-=.12*extend;
      forward+=.035*extend;
      const spread=pose.deepDrop*ease(.34,.54,phase)*(1-ease(.54,contact,phase))*(lead ? 1 : -1)*.067;
      point[0]+=spread*c*scale;
      point[2]-=spread*s*scale;
    }
    // On a long climb open the elbows on the way up. The shoulder
    // solver still limits reach, and the original wrist target takes
    // over before either pad touches the ledge.
    if(highTransfer) {
      const stretch=ease(.275+delay,.44+delay,phase)*(1-ease(.49,.635,phase))*reach;
      forward+=(lead ? .27 : .24)*stretch;
      lift-=.085*stretch;
      // Open the leading elbow as the hocks come through. The other
      // wrist follows while the lead starts reaching down for the rim.
      const reachOut=gather*reach*ease(.235+delay,.395+delay,phase)*(1-ease(.415,.56,phase));
      forward+=(lead ? .165 : .105)*reachOut;
      lift-=.055*reachOut;
      // On a long, shallow transfer let the second wrist stay folded
      // through the apex. Both paws still reach the authored contact.
      if(!lead) {
        const fold=stretch*(1-climb)*(1-drop);
        forward-=.085*fold;
        lift+=.07*fold;
      }
    }
  }
  point[0] += forward * s * scale;
  point[1] += lift * scale;
  point[2] += forward * c * scale;
}
