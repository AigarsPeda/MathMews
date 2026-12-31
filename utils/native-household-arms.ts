import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import gaits from '@/constants/household-gaits.json';
import clips from '@/constants/household-clips.json';
import type { handTargets } from '@/utils/household-props';
import type { Playback } from '@/utils/household-motion';
import { driveShoulder, poseShoulder, shoulderBones, type ShoulderFrame } from '@/utils/native-household-girdle';
import { shoulderGirdle } from '@/utils/household-shoulders';
import { smooth, turnFeet, type Feet } from '@/utils/household-steps';
import { plantHouseholdFeet, type householdLegs } from '@/utils/native-household-legs';
import type { Vec3 } from '@/utils/native-room-geometry';

// Inner boundary of the wrist workspace. 152 degrees permits a deep
// grooming reach without letting a close target fold the arm onto itself.
export function elbowReach(a: number, b: number, distance: number) {
  'worklet';
  const inner = Math.sqrt(a * a + b * b + 2 * a * b * Math.cos((152 * Math.PI) / 180));
  return Math.max(inner, Math.min(distance, a + b - 0.01));
}

export function householdArms(asset: FilamentAsset, manager: TransformManager, suffix: string) {
  const chest = asset.getFirstEntityByName('Chest' + suffix);
  const head = asset.getFirstEntityByName('Head' + suffix);
  const arms = [-1, 1].flatMap((side) => {
    const shoulder = asset.getFirstEntityByName('Sleeve' + side + suffix);
    const elbow = asset.getFirstEntityByName('Forearm' + side + suffix);
    const palm = asset.getFirstEntityByName((side === 1 ? 'Cup' : 'Palm-1') + suffix);
    if (!shoulder || !elbow || !palm) return [];
    const upper = manager.getTransform(elbow).translation;
    const lower = manager.getTransform(palm).translation;
    const rest = manager.getTransform(shoulder).translation;
    const bones = shoulderBones(asset, manager, suffix, side);
    return [{ shoulder, elbow, palm, side, bones, rest, upper, lower, a: Math.hypot(...upper), b: Math.hypot(...lower) }];
  });
  const stance = turnFeet(suffix ? 'mia' : 'alex', { angle: 0, start: 0, t: 0 });
  return chest && head && arms.length === 2
    ? {
        chest,
        head,
        arms,
        mia: !!suffix,
        stance,
        palmOffset: suffix ? gaits.brace.mia : gaits.brace.alex,
        squatScale: suffix ? 0.61 : 0.76,
      }
    : undefined;
}

type Rig = NonNullable<ReturnType<typeof householdArms>>;
type Targets = NonNullable<ReturnType<typeof handTargets>>;
function difference(a: Vec3, b: Vec3): Vec3 {
  'worklet';
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function direction(m: number[], [x, y, z]: Vec3): Vec3 {
  'worklet';
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}
function freeSwing(clip: string) {
  'worklet';
  return clip === 'walk' || clip === 'turn' || clip === 'look' || clip === 'idle' || clip === 'wait';
}

// Guide the wrist around the dressed hip, in Chest coordinates. The
// envelope includes the fingers, trouser leg and moving jacket hem.
// Correct the entire swing at the shoulder before solving any grips.
export function clearWaist(manager: TransformManager, rig: Rig, actor: Playback['actors']['alex']) {
  'worklet';
  const blend = smooth(actor.fade);
  const weight = (freeSwing(actor.clip) ? blend : 0) + (freeSwing(actor.previousClip) ? 1 - blend : 0);
  if (!weight) return;
  for (const arm of rig.arms) {
    const shoulder = manager.getTransform(arm.shoulder);
    const [x, y, z] = shoulder.translation;
    const [a, b, c] = direction(manager.getTransform(arm.elbow).data, arm.lower);
    const [dx, dy, dz] = direction(shoulder.data, [arm.upper[0] + a, arm.upper[1] + b, arm.upper[2] + c]);
    // Keep gestures in front of the chest and above the waist free.
    const depth = Math.abs(z + dz);
    const near = smooth((42 - y - dy) / 52) * smooth((68 - depth) / 28);
    if (!near) continue;
    const width = (rig.mia ? 64 : 74) - 17 * smooth((depth - 10) / 50);
    const gap = width - arm.side * (x + dx);
    // Smooth maximum over the last few millimetres of clearance.
    const extra = 0.5 * (gap + Math.hypot(gap, 3));
    const roll = arm.side * weight * near * Math.min(0.13, extra / Math.max(1, -dy));
    manager.setTransform(arm.shoulder, shoulder.translate([-x, -y, -z]).rotate(roll, [0, 0, 1]).translate([x, y, z]));
  }
}

function inverse(m: number[], [x, y, z]: Vec3): Vec3 {
  'worklet';
  return [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z];
}
function swing([x, y, z]: Vec3, [u, v, w]: Vec3, weight: number) {
  'worklet';
  const a = y * w - z * v,
    b = z * u - x * w,
    c = x * v - y * u;
  const r = Math.hypot(a, b, c);
  const axis: Vec3 = r > 1e-6 ? [a / r, b / r, c / r] : [1, 0, 0];
  return { axis, angle: weight * Math.atan2(r, x * u + y * v + z * w) };
}

function wristVector(manager: TransformManager, arm: Rig['arms'][number], shoulder: Mat4): Vec3 {
  'worklet';
  const [a, b, c] = direction(manager.getTransform(arm.elbow).data, arm.lower);
  return direction(shoulder.data, [arm.upper[0] + a, arm.upper[1] + b, arm.upper[2] + c]);
}

// Swivel about the line from shoulder to wrist. The elbow can tuck
// inward without shortening the arm or moving the hand into the knee.
export function tuckElbow(manager: TransformManager, arm: Rig['arms'][number], radians: number) {
  'worklet';
  const shoulder = manager.getTransform(arm.shoulder);
  const [x, y, z] = wristVector(manager, arm, shoulder);
  const length = Math.hypot(x, y, z);
  if (length < 1e-5) return;
  const [a, b, c] = shoulder.translation;
  manager.setTransform(
    arm.shoulder,
    shoulder.translate([-a, -b, -c]).rotate(-arm.side * radians, [x / length, y / length, z / length]).translate([a, b, c])
  );
}

// Carry the shoulder joint on the clavicle and scapula towards a wrist goal in
// Chest space. A raised pivot baked into the clip counts towards the lift, so
// the two never add up. Small vertical movement there is breathing.
function girdleShoulder(
  manager: TransformManager,
  arm: Rig['arms'][number],
  shoulder: Mat4,
  goal: Vec3,
  weight: number,
  small: boolean,
  frame?: ShoulderFrame,
  confined = false
) {
  'worklet';
  if (!weight) return shoulder;
  const { rest, side } = arm;
  const wrist = difference(goal, rest);
  // Recruit from the moving wrist during the approach and release.
  // A nearly released grip must not keep commanding the full reach.
  let command = wrist;
  if (frame && weight < 1) {
    const free = wristVector(manager, arm, shoulder);
    command = [
      free[0] + weight * (wrist[0] - free[0]),
      free[1] + weight * (wrist[1] - free[1]),
      free[2] + weight * (wrist[2] - free[2]),
    ];
  }
  let { offset } = frame
    ? driveShoulder(frame, arm, command, small)
    : shoulderGirdle(wrist, side, arm.a + arm.b, Math.abs(rest[0]), small);
  // At a basin rim or swinging door the wrist and elbow must stay in
  // a narrow corridor. Limit transient socket drift to 1 mm around the
  // balanced reach. The underlying joint and muscle states keep evolving.
  if (frame && confined) {
    const target = shoulderGirdle(wrist, side, arm.a + arm.b, Math.abs(rest[0]), small).offset;
    const d = difference(offset, target);
    const scale = 1 / Math.sqrt(1 + (Math.hypot(...d) / 0.3) ** 2);
    offset = [target[0] + scale * d[0], target[1] + scale * d[1], target[2] + scale * d[2]];
  }
  const [, y, z] = difference(shoulder.translation, rest);
  // The seam follows only part of the lift. Keep the sleeve cap inside it.
  const height = 8 * Math.tanh(offset[1] / 8);
  const lift = Math.min(Math.max(0, height), Math.max(0, y - 1.7));
  const slide = Math.min(Math.max(0, offset[2]), Math.max(0, z));
  return shoulder.translate([offset[0] * weight, (height - lift) * weight, (offset[2] - slide) * weight]);
}

function raised(clip: string) {
  'worklet';
  return clip === 'wave' || clip === 'talkWave' || clip === 'stretch' || clip === 'jump' || clip === 'talk';
}

// Include the arm whose partner has a target. Walking and supported poses
// keep their authored sockets while the two blades continue to move.
export function finishShoulders(manager: TransformManager, identity: Mat4, rig: Rig, frame?: ShoulderFrame) {
  'worklet';
  for (let i = 0; i < 2; i++) {
    const arm = rig.arms[i];
    if (frame && !frame.next[i]) {
      const wrist = wristVector(manager, arm, manager.getTransform(arm.shoulder));
      driveShoulder(frame, arm, wrist, rig.mia);
    }
    poseShoulder(manager, identity, arm, frame?.next[i]);
  }
}

function secondWave(sample: number) {
  'worklet';
  const [start, end] = clips.wave;
  const t = (sample * 60 - start) / (end - start);
  return smooth((t - 0.36) / 0.14) * smooth((0.76 - t) / 0.16);
}

function speechWeight(clip: string, sample: number) {
  'worklet';
  if (clip !== 'talk') return 0;
  // The talkWave clip opens with a complete standalone wave.
  return sample < clips.talkWave[0] / 60 ? 1 : smooth((sample - clips.talkWave[0] / 60 - 2.4) / 0.43);
}

// Free gestures have no grip to hold, so the whole arm rides on the girdle.
// Call after yieldUpperBody and clearWaist, without hand targets or a brace.
// Walking keeps its measured swing and clips that hold a prop are left alone.
export function carryFreeShoulders(
  manager: TransformManager,
  rig: Rig,
  actor: Playback['actors']['alex'],
  frame?: ShoulderFrame
) {
  'worklet';
  const blend = smooth(actor.fade);
  // When a new gesture starts before the last one settles, the hand
  // may still be overhead. Let the outgoing pose supply its correction
  // while the new gesture begins at the hip.
  const handoff = actor.fade < 1 && (actor.previousClip === 'wave' || actor.previousClip === 'stretch');
  const incoming =
    handoff && (actor.clip === 'wave' || actor.clip === 'stretch') ? blend * smooth(actor.elapsed / 0.3) : blend;
  const weight = (raised(actor.clip) ? incoming : 0) + (raised(actor.previousClip) ? 1 - blend : 0);
  if (!weight) return;
  const greeting = actor.clip === 'wave' ? incoming : 0;
  const outgoing = actor.previousClip === 'wave' ? 1 - blend : 0;
  const wave = greeting + outgoing;
  const speech = speechWeight(actor.clip, actor.sample) * blend +
    speechWeight(actor.previousClip, actor.previous) * (1 - blend);
  // Both samples can be waves. Keep the smaller second greeting
  // visible until the incoming wave takes its place.
  const second = wave
    ? ((greeting && greeting * secondWave(actor.sample)) + (outgoing && outgoing * secondWave(actor.previous))) / wave
    : 0;
  const stretch = (actor.clip === 'stretch' ? incoming : 0) + (actor.previousClip === 'stretch' ? 1 - blend : 0);
  for (const arm of rig.arms) {
    let shoulder = manager.getTransform(arm.shoulder);
    const upper = direction(shoulder.data, arm.upper);
    const lift = smooth((upper[1] / arm.a + 0.93) / 0.94);
    let wavePhase: number | undefined,
      reachAngle: number | undefined,
      reachLag = 0,
      reachHold = 0,
      reachCurl = 0,
      holdRate = 0,
      trail = 0;
    // The prop IK in the authored clip keeps the fingers pointing down.
    // In conversation let the hand follow the forearm instead, with a
    // softer wrist on Mia's two smaller beats. Keep the cuff anchored.
    if (speech) {
      const palm = manager.getTransform(arm.palm);
      const [x, y, z] = arm.lower;
      const align = swing(direction(palm.data, [0, -1, 0]), arm.lower, speech * (rig.mia ? 0.82 : 0.9));
      manager.setTransform(
        arm.palm,
        palm.translate([-x, -y, -z]).rotate(align.angle, align.axis).translate(arm.lower)
      );
    }
    // The upper arm carries part of the greeting forward. Let the elbow
    // follow the wave and keep the last part of the swing at the wrist.
    if (wave && lift) {
      const elbow = manager.getTransform(arm.elbow);
      const palm = manager.getTransform(arm.palm);
      const [x, y, z] = shoulder.translation;
      const [u, v, w] = arm.upper;
      const [a, b, c] = arm.lower;
      const lateral = Math.atan2(-arm.side * elbow.data[4], elbow.data[5]);
      const phase = Math.tanh((lateral - 1.84) / 0.52);
      const amount = wave * lift * smooth((lateral - 0.6) / 0.95);
      // Share a little more of the tightest turn with the upper arm so
      // the inside sleeve does not close into a sharp V at the reversal.
      const ease = rig.mia ? 0.082 * smooth((phase + 0.12) / 0.8) : 0;
      const soften = second * smooth((phase + 0.5) / 1.15);
      // Start with an open palm. Let the little and ring fingers
      // close first as the second, smaller greeting turns back.
      reachCurl = amount * second * (0.19 + 0.18 * smooth((phase + 0.45) / 1.1));
      const transfer = arm.side * (0.175 + 0.215 * phase + ease + 0.135 * soften) * amount;
      // Let the wrist trail changes of direction by about 45 ms. Fade
      // the correction with the gesture, including on an interruption.
      const last = frame?.previous?.[arm.side === 1 ? 1 : 0]?.wavePhase ?? phase;
      const dt = frame?.seconds ?? 1;
      wavePhase = phase + (last - phase) * Math.exp(-Math.max(dt, 0) / 0.045);
      trail = amount * (phase - wavePhase);
      // Keep the palm aligned with the forearm on the way down.
      const support = wave * smooth(lift / 0.08) * (1 - smooth((lateral - 0.84) / 0.76));
      const aligned = swing(direction(palm.data, [0, -1, 0]), arm.lower, support);
      const follow = -arm.side * (0.23 + 0.1 * second) * trail;
      shoulder = shoulder
        .translate([-x, -y, -z])
        .rotate(-arm.side * (0.245 * wave * lift - (0.045 * phase + 0.55 * ease - 0.095 * second) * amount), [0, 0, 1])
        .rotate(-arm.side * amount * (0.265 + 0.09 * phase), [0, 1, 0])
        .translate([x, y, z]);
      manager.setTransform(arm.elbow, elbow.translate([-u, -v, -w]).rotate(-transfer, [0, 0, 1]).translate(arm.upper));
      manager.setTransform(
        arm.palm,
        palm
          .translate([-a, -b, -c])
          .rotate(aligned.angle, aligned.axis)
          .rotate(transfer * 0.68 + follow, [0, 0, 1])
          .translate(arm.lower)
      );
    }
    // In a side stretch extend the elbow along the reach direction. Share
    // the correction between the two segments to keep the wrist on its arc.
    if (lift && stretch) {
      const elbow = manager.getTransform(arm.elbow);
      const turn = swing(direction(elbow.data, arm.lower), arm.upper, 1);
      // Leave a little more flexion on the way up and down than
      // at full extension. Follow the reach, including during blends.
      const extension = smooth((upper[1] / arm.a - 0.2) / 0.68);
      const previous = frame?.previous?.[arm.side === 1 ? 1 : 0];
      // Unwind the last bit of extension once the stretch has settled.
      // Measure time spent overhead, including when a blend starts mid-clip.
      // Sample both ends of each interval to avoid a half-frame timing bias.
      holdRate = smooth((extension - 0.4) / 0.35);
      const meanRate = (holdRate + (previous?.holdRate ?? holdRate)) * 0.5;
      const raisedTime = frame ? Math.max(0, Math.min(0.1, frame.seconds)) * meanRate : 0;
      reachHold = Math.min(2, (previous?.reachHold ?? 0) + raisedTime);
      const settle = smooth((reachHold - 0.38) / 1.55);
      // Deepen the side bend after the arm reaches the top. Ease out
      // through the ribs before lowering the hand. The planted pelvis
      // stays in the clip and the neck partially steadies the gaze.
      const deepen = stretch * extension * smooth((reachHold - 0.35) / 0.78) * smooth((2 - reachHold) / 0.87);
      if (deepen) {
        const lean = arm.side * 0.083 * deepen;
        const chest = manager.getTransform(rig.chest);
        const [cx, cy, cz] = chest.translation;
        manager.setTransform(
          rig.chest,
          chest.translate([-cx, -cy, -cz]).rotate(lean, [0, 0, 1]).translate([cx, cy, cz])
        );
        const head = manager.getTransform(rig.head);
        const [hx, hy, hz] = head.translation;
        manager.setTransform(
          rig.head,
          head
            .translate([-hx, -hy, -hz])
            .rotate(-0.56 * lean, [0, 0, 1])
            .translate([hx, hy, hz])
        );
      }
      // Reach past the crown, then unwind towards the outside before
      // the main descent. Keep the elbow and wrist on the same arc.
      const arc = stretch * extension * (0.083 * smooth(reachHold / 0.76) - 0.166 * settle);
      // Keep the elbow soft as the arm passes shoulder height, then
      // let it straighten under the weight of the hanging forearm.
      const elevation = Math.atan2(Math.hypot(upper[0], upper[2]), -upper[1]) + arc;
      const lowering = settle * (1 - extension) * smooth((elevation - 0.39) / 0.78);
      const soft = 0.285 - (0.105 - 0.235 * settle) * extension + 0.19 * lowering;
      // The baked elbow is already nearly straight here. Allow up to
      // 8.6 degrees of extra bend in its existing plane on the return.
      const open = Math.max(-0.15 * lowering, turn.angle - soft) * Math.max(lift, lowering) * stretch;
      // Let the hand soften as the arm passes back through shoulder
      // height. The wrist follows the forearm without changing reach.
      const palm = manager.getTransform(arm.palm);
      const [a, b, c] = arm.lower;
      const relax = swing(
        direction(palm.data, [0, -1, 0]),
        arm.lower,
        lift * stretch * (0.62 * (1 - extension) + 0.56 * settle * extension)
      );
      let hand = palm.translate([-a, -b, -c]).rotate(relax.angle, relax.axis);
      const [u, v, w] = arm.upper;
      const [x, y, z] = shoulder.translation;
      // Roll the forearm about the elbow-to-wrist axis as the palm opens
      // overhead. The bracelet follows the wrist without displacing
      // either joint. Unwind before the arm descends.
      const roll = stretch * extension * smooth((reachHold - 0.22) / 0.75) * smooth((1.89 - reachHold) / 0.92);
      let extended = elbow.translate([-u, -v, -w]).rotate(open, turn.axis);
      if (roll) {
        const axis = direction(extended.data, arm.lower);
        extended = extended.rotate(-arm.side * 0.78 * roll, [axis[0] / arm.b, axis[1] / arm.b, axis[2] / arm.b]);
      }
      extended = extended.translate(arm.upper);
      manager.setTransform(arm.elbow, extended);
      shoulder = shoulder
        .translate([-x, -y, -z])
        .rotate((-open * arm.b) / (arm.a + arm.b), direction(shoulder.data, turn.axis))
        .rotate(arm.side * arc, [0, 0, 1])
        .translate([x, y, z]);
      if (frame) {
        // A falling reach leads with the arm. Integrate the change in
        // elevation as a ramp so the lag is independent of frame duration.
        const dt = frame.seconds;
        const change = (previous?.reachAngle ?? elevation) - elevation;
        const tau = 0.065;
        reachAngle = elevation;
        if (dt === 0) reachLag = previous?.reachLag ?? 0;
        if (dt > 0 && dt <= 0.1) {
          const decay = Math.exp(-dt / tau);
          reachLag = (previous?.reachLag ?? 0) * decay + change * (tau / dt) * (1 - decay);
        }
        const release = smooth((elevation - 0.39) / 0.96);
        // Let the fingers soften before the wrist falls, then return
        // to the relaxed mesh as the hand comes alongside the hip.
        reachCurl += stretch * release * (0.11 * settle + 0.09 * smooth(reachLag / 0.16));
        const follow = stretch * release * 0.22 * Math.tanh(Math.max(0, reachLag) / 0.22);
        if (follow) {
          // Rotate about the chest's forward axis in forearm space.
          const axis = inverse(extended.data, inverse(shoulder.data, [0, 0, 1]));
          hand = hand.rotate(arm.side * follow, axis);
        }
      }
      manager.setTransform(arm.palm, hand.translate(arm.lower));
    }
    const [x, y, z] = wristVector(manager, arm, shoulder);
    const goal: Vec3 = [arm.rest[0] + x, arm.rest[1] + y, arm.rest[2] + z];
    const moved = girdleShoulder(manager, arm, shoulder, goal, weight, rig.mia, frame);
    if (frame && reachAngle !== undefined && frame.seconds > 0) {
      const state = frame.next[arm.side === 1 ? 1 : 0];
      state.reachAngle = reachAngle;
      state.reachLag = reachLag;
      state.reachHold = reachHold;
      state.holdRate = holdRate;
    }
    if (frame && wavePhase !== undefined && frame.seconds > 0) {
      const state = frame.next[arm.side === 1 ? 1 : 0];
      state.wavePhase = wavePhase;
      state.trail = trail;
    }
    if (frame && frame.seconds > 0 && (wavePhase !== undefined || reachAngle !== undefined)) {
      frame.next[arm.side === 1 ? 1 : 0].reachCurl = reachCurl;
    }
    // The exported sleeve pivot lies on the upper seam. Seat the raised
    // humerus below that seam so it rotates inside the deltoid.
    const inset = weight * arm.a * lift;
    manager.setTransform(arm.shoulder, moved.translate([arm.side * 0.04 * inset, -0.14 * inset, 0]));
  }
}

// Solve in chest space. Rotate each animated segment onto the two sides
// of the elbow triangle, cancelling the parent rotation in the child so
// the authored orientation of the hand survives the reach.
function reach(
  manager: TransformManager,
  arm: Rig['arms'][number],
  shoulder: Mat4,
  goal: Vec3,
  weight: number,
  clearance = 0,
  guide?: Vec3
) {
  'worklet';
  if (!weight) return;
  const { side, upper, lower, a, b } = arm;
  const delta = difference(goal, shoulder.translation);
  // At the shoulder itself the target has no direction. Prefer the
  // forward half-space so that the pole can still define a bend plane.
  if (Math.hypot(...delta) < 0.001) delta[2] = 0.001;
  const distance = Math.hypot(...delta);
  const length = elbowReach(a, b, distance);
  // When the wrist approaches the shoulder, let the shoulder girdle
  // retract rather than closing the elbow beyond its flexion limit.
  const retreat = Math.min(13, Math.max(0, length - distance)) * weight;
  if (retreat) shoulder = shoulder.translate(delta.map((v) => -v * retreat / distance) as Vec3);
  const [x, y, z] = delta;
  const along = (a * a - b * b + length * length) / (2 * length);
  // Project the outward, downward elbow guide onto the swing plane.
  // A low elbow can pass through a basin or a tall drawer front.
  // Lift the guide outwards on approach, then relax it near the face.
  const [out, up, back] = guide ?? [side * 0.8, -1 + 0.62 * clearance, -0.18 + 0.08 * clearance];
  const dot = (out * x + up * y + back * z) / (distance * distance);
  const u = out - dot * x,
    v = up - dot * y,
    w = back - dot * z;
  const h = Math.sqrt(Math.max(0, a * a - along * along)) / Math.max(1e-6, Math.hypot(u, v, w));
  const joint: Vec3 = [(x * along) / distance + h * u, (y * along) / distance + h * v, (z * along) / distance + h * w];
  const end: Vec3 = [(x * length) / distance, (y * length) / distance, (z * length) / distance];
  const elbow = manager.getTransform(arm.elbow);
  const palm = manager.getTransform(arm.palm);
  const s = shoulder.data,
    e = elbow.data;
  const first = swing(direction(s, upper), joint, weight);
  const second = swing(direction(e, lower), inverse(s, difference(end, joint)), weight);
  const pivot = shoulder.translation;
  manager.setTransform(
    arm.shoulder,
    shoulder.translate([-pivot[0], -pivot[1], -pivot[2]]).rotate(first.angle, first.axis).translate(pivot)
  );
  manager.setTransform(
    arm.elbow,
    elbow
      .translate([-upper[0], -upper[1], -upper[2]])
      .rotate(second.angle, second.axis)
      .rotate(-first.angle, inverse(s, first.axis))
      .translate(upper)
  );
  manager.setTransform(
    arm.palm,
    palm.translate([-lower[0], -lower[1], -lower[2]]).rotate(-second.angle, inverse(e, second.axis)).translate(lower)
  );
}

// Unlike furniture, the hair and cuffs move with the torso. Target
// the temple in head space, and the opposite sleeve in chest space.
export function adjustClothing(
  manager: TransformManager,
  rig: Rig,
  mia: boolean,
  action: 'hair' | 'cuff' | 'hands',
  time: number,
  weight: number,
  atCounter = 0,
  frame?: ShoulderFrame
) {
  'worklet';
  const [left, right] = rig.arms;
  if (action === 'hair') {
    const head = manager.getTransform(rig.head);
    const nudge = Math.sin(Math.PI * smooth((time - 0.98) / 0.83));
    const size = gaits.head.pivotBelowEyes / 23;
    const offset = direction(head.data, [40 * size, (27 + 6 * nudge) * size, (26 - 5 * nudge) * size]);
    const [x, y, z] = head.translation;
    const temple: Vec3 = [x + offset[0], y + offset[1], z + offset[2]];
    const shoulder = girdleShoulder(manager, right, manager.getTransform(right.shoulder), temple, weight, mia, frame);
    reach(manager, right, shoulder, temple, weight);
    return;
  }
  const cuff = action === 'cuff';
  const slide = 0.5 - 0.5 * Math.cos(5.3 * time);
  const height = (mia ? 75 : 89) + (cuff ? 7 : 3) * Math.sin(time * 1.76);
  const depth = (mia ? 79 : 92) - 25 * smooth(atCounter);
  const x = cuff ? 6 : 5 * Math.sin(time * 1.57);
  const a: Vec3 = [x - 10, height, depth];
  const b: Vec3 = cuff
    ? [x - 24 - 9 * slide, height + 18, depth - 5 - 8 * slide]
    : [x + 10, height + 5 * Math.sin(6 * time), depth + 6];
  const second = weight * smooth((time - 0.16) / 0.86);
  reach(manager, left, girdleShoulder(manager, left, manager.getTransform(left.shoulder), a, weight, mia, frame), a, weight);
  reach(manager, right, girdleShoulder(manager, right, manager.getTransform(right.shoulder), b, second, mia, frame), b, second);
}

// Let the fingers follow the forearm, then turn the palm towards the
// thigh. Both rotations keep the wrist fixed to the cuff.
export function restHand(manager: TransformManager, arm: Rig['arms'][number], weight: number) {
  'worklet';
  const palm = manager.getTransform(arm.palm);
  const [x, y, z] = arm.lower;
  const align = swing(direction(palm.data, [0, -1, 0]), arm.lower, 0.72 * weight);
  const hand = palm.translate([-x, -y, -z]).rotate(align.angle, align.axis);
  const fingers = direction(hand.data, [0, -1, 0]);
  manager.setTransform(arm.palm, hand.rotate(arm.side * 0.95 * weight, fingers).translate(arm.lower));
}

function flattenPalm(manager: TransformManager, arm: Rig['arms'][number], chest: Mat4, weight: number) {
  'worklet';
  const shoulder = manager.getTransform(arm.shoulder);
  const elbow = manager.getTransform(arm.elbow);
  const palm = manager.getTransform(arm.palm);
  const fingers = inverse(elbow.data, inverse(shoulder.data, inverse(chest.data, [0, -0.05, 1])));
  const turn = swing(direction(palm.data, [0, -1, 0]), fingers, weight);
  const p = palm.translation;
  manager.setTransform(arm.palm, palm.translate([-p[0], -p[1], -p[2]]).rotate(turn.angle, turn.axis).translate(p));
}

// On a two-sided grip keep the palm facing the object, but let the
// fingers follow the forearm instead of hanging vertically from it.
// The palm's X axis is its normal. Turning about it preserves both the
// contact plane and the exact IK pivot. Ease off close to the torso.
function alignGrip(manager: TransformManager, arm: Rig['arms'][number], weight: number) {
  'worklet';
  if (!weight) return;
  const palm = manager.getTransform(arm.palm);
  const [, y, z] = inverse(palm.data, arm.lower);
  // Fade out when the forearm points across the palm, where its
  // projection no longer defines a reliable direction for the fingers.
  const forward = smooth(z / (0.5 * arm.b));
  if (!forward) return;
  const angle = -0.8 * Math.atan2(z, -y) * weight * forward;
  const p = palm.translation;
  manager.setTransform(
    arm.palm,
    palm.translate([-p[0], -p[1], -p[2]]).rotate(angle, direction(palm.data, [1, 0, 0])).translate(p)
  );
}

export function reachHouseholdProps(
  manager: TransformManager,
  identity: Mat4,
  rig: Rig,
  legs: NonNullable<ReturnType<typeof householdLegs>>,
  targets: Targets,
  origin: Vec3,
  heading: number,
  stance?: Feet,
  frame?: ShoulderFrame
) {
  'worklet';
  const { weight, leftWeight, squat } = targets;
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const local = (point: Vec3): Vec3 => {
    'worklet';
    const [x, y, z] = difference(point, origin);
    return [(c * x - s * z) / gaits.unit, y / gaits.unit, (s * x + c * z) / gaits.unit];
  };
  const goals = [local(targets.left), local(targets.right)];
  let hip = manager.getTransform(legs.body).translation;
  // Deep shelves need a little more knee flexion than the standard squat.
  // Change the pelvis before solving the arms and replant both feet.
  const shift = 'shift' in targets ? targets.shift : undefined;
  if (squat || shift) {
    const drop = squat * rig.squatScale;
    hip = [
      hip[0] + (shift?.[0] ?? 0) / gaits.unit,
      hip[1] - drop / gaits.unit,
      hip[2] - 13 * squat + (shift?.[1] ?? 0) / gaits.unit,
    ];
    manager.setTransform(legs.body, identity.translate(hip));
    plantHouseholdFeet(manager, identity, legs, stance ?? rig.stance);
    hip = manager.getTransform(legs.body).translation;
  }
  const chest = manager.getTransform(rig.chest);
  const relative = goals.map((goal) => difference(difference(goal, hip), chest.translation));
  // Let the collarbone and shoulder blade carry the joint before solving
  // the elbow. A planted palm supporting the body keeps its authored pivot.
  // Judge the reach from the leaning torso. Leaning in to the hand leaves
  // little for the shoulder to add.
  const lean = 'lean' in targets ? Math.max(0, targets.lean ?? 0) : 0;
  const c0 = Math.cos(lean),
    s0 = Math.sin(lean);
  const shoulders = rig.arms.map((arm, i) => {
    const shoulder = manager.getTransform(arm.shoulder);
    const influence = i ? weight : leftWeight;
    if (!influence || ('bracing' in targets && targets.bracing)) return shoulder;
    const goal = inverse(chest.data, relative[i]);
    if ('lying' in targets) {
      // Roll the reaching shoulder off the mattress near full extension.
      // Keep the back and the supporting shoulder on the mattress.
      if (!('quilt' in targets)) return shoulder;
      const [x, y, z] = difference(goal, shoulder.translation);
      const span = arm.a + arm.b;
      const travel = 0.029 * influence * smooth((Math.hypot(x, y, z) / span - 0.89) / 0.11);
      return shoulder.translate([x * travel, y * travel, z * travel]);
    }
    const [rx, ry, rz] = relative[i];
    const leaning = inverse(chest.data, [rx, c0 * ry + s0 * rz, c0 * rz - s0 * ry]);
    return girdleShoulder(manager, arm, shoulder, leaning, influence, rig.mia, frame, 'raised' in targets || 'pullFrom' in targets);
  });
  // The shoulder travels on an arc about the waist. Find the smallest
  // extra chest pitch that brings both targets into the arms' reach.
  // Keep the torso inclined while the hands clear a drawer. Solving
  // only for arm length would straighten the back between both reaches.
  let pitch = 'lean' in targets ? (targets.lean ?? 0) : 0;
  if (!('lying' in targets))
    for (let i = 0; i < 2; i++) {
      const influence = i ? weight : leftWeight;
      if (!influence) continue;
      const [px, py, pz] = direction(chest.data, shoulders[i].translation);
      const radius = Math.hypot(py, pz);
      const span = rig.arms[i].a + rig.arms[i].b - 3;
      const requiredPitch = ([x, y, z]: Vec3) => {
        'worklet';
        const distance = Math.hypot(y, z);
        const cosine =
          (radius * radius + distance * distance + (x - px) ** 2 - span * span) / Math.max(1, 2 * radius * distance);
        return Math.atan2(z, y) - Math.atan2(pz, py) - Math.acos(Math.max(-1, Math.min(1, cosine)));
      };
      pitch = Math.max(pitch, requiredPitch(relative[i]) * influence);
      if ('pullFrom' in targets && targets.pullFrom && targets.pullLean) {
        const closed = difference(difference(local(targets.pullFrom), hip), chest.translation);
        pitch = Math.max(pitch, requiredPitch(closed) * targets.pullLean);
      }
    }
  const axis: Vec3 = [1, 0, 0];
  // Keep the head outside a low shelf. Allow a little more lean after
  // the hands have drawn the item clear of the board.
  const stoop = 'stoop' in targets && targets.stoop;
  const limit = squat && !shift && !stoop ? (0.28 + 0.12 * Math.max(0, 1 - 2.25 * squat)) * weight : 1.28;
  pitch = Math.min(pitch, limit, Math.max(0, 1.28 - Math.atan2(chest.data[6], chest.data[5])));
  let torso = chest;
  if (pitch > 0) {
    const p = chest.translation;
    torso = chest.translate([-p[0], -p[1], -p[2]]).rotate(pitch, axis).translate(p);
    manager.setTransform(rig.chest, torso);
    const head = manager.getTransform(rig.head),
      neck = head.translation;
    manager.setTransform(
      rig.head,
      head
        .translate([-neck[0], -neck[1], -neck[2]])
        .rotate(-0.75 * pitch, axis)
        .translate(neck)
    );
  }
  for (let i = 0; i < 2; i++) {
    let influence = i ? weight : leftWeight;
    let wrist = relative[i];
    if ('shelf' in targets && influence > 0 && influence < 1) {
      // Fold the forearm beside the chest before extending to the shelf.
      // A circular swing from the shoulder goes straight through the board.
      const extend = smooth((influence - 0.42) / 0.58);
      wrist = [wrist[0], wrist[1] - 62 * (1 - extend), wrist[2] * (0.25 + 0.75 * extend)];
      influence = smooth(influence / 0.71);
    } else if ('overEdge' in targets && targets.overEdge && influence > 0 && influence < 1) {
      // Bend the elbow first, slide over the edge, then lower the palm.
      // Work in the resident's upright frame so a leaning chest doesn't
      // tilt the arc into the table. Play the same path on withdrawal.
      const extend = smooth((influence - 0.18) / 0.82);
      const retreat = 1 - extend;
      const raised = 'raised' in targets && targets.raised && i === 1;
      // Spread the lift to a high shelf over the reach. The wrist still
      // clears the edge before the object starts to move.
      const high = 'tuck' in targets ? smooth((goals[i][1] - hip[1] - 50) / 50) : 0;
      // On the tall basin fold the hand up beside the hip before
      // extending over the rim. Use the same arc when releasing the tap.
      const reachIn = Math.max(0, wrist[2] - (raised ? 0 : 53 - high * 14));
      wrist = [
        wrist[0] + (rig.arms[i].side * 57 - wrist[0]) * retreat,
        wrist[1] + (22 + 15 * extend + 12 * high) * retreat,
        wrist[2] - reachIn * retreat,
      ];
      influence = smooth(influence / (0.56 + high * 0.24));
    }
    reach(
      manager,
      rig.arms[i],
      shoulders[i],
      inverse(torso.data, wrist),
      influence,
      'clearance' in targets ? targets.clearance : 0,
      // During the pull the chest turns from upright to supine.
      // Keep the elbow above the binding until the hand has cleared it.
      'quilt' in targets
        ? inverse(torso.data, [rig.arms[i].side * 0.94, 0.27, -0.48])
        : 'tuck' in targets && targets.tuck
          ? [rig.arms[i].side * (0.8 - 0.39 * targets.tuck), -1, -0.18]
          : undefined
    );
    if ('shaft' in targets && targets.shaft && targets.wrists) {
      // The baked palm is vertical in a relaxed stance. After arm IK,
      // align its thumb axis with the shaft and roll the fingers around it.
      const arm = rig.arms[i];
      const upper = manager.getTransform(arm.shoulder);
      const lower = manager.getTransform(arm.elbow);
      const localAxis = ([x, y, z]: Vec3) => {
        'worklet';
        const axis: Vec3 = [c * x - s * z, y, s * x + c * z];
        return inverse(lower.data, inverse(upper.data, inverse(torso.data, axis)));
      };
      const palm = manager.getTransform(arm.palm);
      const p = palm.translation;
      const tilt = swing(direction(palm.data, [0, 0, 1]), localAxis(targets.shaft), influence);
      const tilted = palm.translate([-p[0], -p[1], -p[2]]).rotate(tilt.angle, tilt.axis);
      const turn = swing(direction(tilted.data, [0, 1, 0]), localAxis(targets.wrists[i]), influence);
      manager.setTransform(arm.palm, tilted.rotate(turn.angle, turn.axis).translate(p));
    } else if ('tuck' in targets || 'mugGrip' in targets) {
      // The generic prop pass includes carrying, putting down, and
      // releasing one side. Preserve dedicated shaft and support poses.
      const away = smooth(wrist[2] / 78);
      alignGrip(manager, rig.arms[i], influence * away);
    }
    if (i === 0 && 'wipe' in targets && targets.wipe) flattenPalm(manager, rig.arms[i], torso, leftWeight);
    if ('bracing' in targets && targets.bracing) flattenPalm(manager, rig.arms[i], torso, weight);
  }
}

export function climbPosture(manager: TransformManager, rig: Rig, weight: number) {
  'worklet';
  // The ordinary sitting clip leans forward. For the push keep the
  // shoulders above the palms, then ease back into the authored pose.
  const source = manager.getTransform(rig.chest);
  const pivot = source.translation;
  const pitch = Math.atan2(source.data[6], source.data[5]);
  const chest = source
    .translate([-pivot[0], -pivot[1], -pivot[2]])
    .rotate(-Math.max(0, pitch - 0.055) * weight, [1, 0, 0])
    .translate(pivot);
  manager.setTransform(rig.chest, chest);
}

// Press down at a fixed point on the cushion, even as the hips move
// backwards. With a book the right arm keeps its grip throughout.
export function braceOnSeat(
  manager: TransformManager,
  rig: Rig,
  legs: NonNullable<ReturnType<typeof householdLegs>>,
  origin: Vec3,
  heading: number,
  support: Vec3,
  inset: number,
  weight: number,
  book: boolean
) {
  'worklet';
  const [x, y, z] = difference(support, origin);
  const c = Math.cos(heading),
    s = Math.sin(heading);
  const hip = manager.getTransform(legs.body).translation;
  const chest = manager.getTransform(rig.chest);
  for (const arm of rig.arms) {
    if (book && arm.side === 1) continue;
    const target: Vec3 = [
      (c * x - s * z + arm.side * rig.palmOffset) / gaits.unit,
      (y + gaits.brace.height) / gaits.unit,
      (s * x + c * z + inset - gaits.brace.setback) / gaits.unit,
    ];
    // Carry the hand around the hip and over the edge before lowering it.
    const start = manager.getTransform(arm.shoulder);
    const forearm = manager.getTransform(arm.elbow);
    const delta = direction(start.data, arm.upper);
    const wrist = direction(start.data, direction(forearm.data, arm.lower));
    const arc = 4 * weight * (1 - weight);
    const goal = inverse(chest.data, difference(difference(target, hip), chest.translation));
    for (let i = 0; i < 3; i++)
      goal[i] = goal[i] * weight + (start.translation[i] + delta[i] + wrist[i]) * (1 - weight);
    goal[0] += arm.side * 19 * arc;
    goal[1] += 24 * arc;
    goal[2] += 21 * arc;
    reach(manager, arm, start, goal, Math.min(1, weight * 2));
    flattenPalm(manager, arm, chest, weight);
  }
}
