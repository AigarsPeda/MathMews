import type { Entity, TransformManager } from 'react-native-filament';
import clips from '@/constants/household-clips.json';
import { LEAF_REACTION_SECONDS } from '@/utils/household-attention';
import { bedTime } from '@/utils/household-bedtime';
import type { handTargets } from '@/utils/household-props';
import type { Person } from '@/utils/household-day';
import { INVITATION_DURATION, type Reply } from '@/utils/household-invitation';
import { mealTiming, type Playback } from '@/utils/household-motion';
import type { Vec3 } from '@/utils/native-room-geometry';
import type { Trip } from '@/utils/household';
import { smooth, stepEffort, type Turn } from '@/utils/household-steps';
import { adjustClothing, type householdArms } from '@/utils/native-household-arms';

type UpperBody = NonNullable<ReturnType<typeof householdArms>>;

function aim(manager: TransformManager, joint: Entity, yaw: number, pitch: number, roll = 0) {
  'worklet';
  const base = manager.getTransform(joint);
  const p = base.translation;
  manager.setTransform(
    joint,
    base
      .translate([-p[0], -p[1], -p[2]])
      .rotate(roll, [0, 0, 1])
      .rotate(pitch, [1, 0, 0])
      .rotate(yaw, [0, 1, 0])
      .translate(p)
  );
}

// Follow the ball down to the dog, lean towards the pot while pouring,
// and follow the tilt of the mug. Only the head and free joints can
// move independently of the object during contact.
export function followAction(
  manager: TransformManager,
  rig: UpperBody,
  actor: Playback['actors'][Person],
  item?: Vec3
) {
  'worklet';
  const action = actor.clip;
  const t = actor.elapsed;
  const focus = actor.focus;
  if (actor.glance > 0.001) {
    aim(manager, rig.head, focus.gaze * actor.glance, focus.down * actor.glance);
  }
  // A leaf must actually come loose in sight. Follow the cat first, then
  // shake the head once. Keep both hands on whatever is being carried.
  if (focus.warning > 0 && (action === 'walk' || action === 'carry' || actor.relaxed)) {
    const age = LEAF_REACTION_SECONDS - focus.warning;
    const warning =
      smooth(age / 0.36) *
      smooth(focus.warning / 0.52) *
      smooth(Math.max(actor.relaxed, actor.walking ? actor.fade : 0));
    const shake = Math.sin((age - 0.36) * 8.5) * smooth((age - 0.36) / 0.2) * smooth((1.62 - age) / 0.38);
    aim(manager, rig.head, warning * 0.22 * shake, warning * 0.048, warning * 0.06);
  }
  if (action === 'turn') {
    const move = actor.walking && actor.walk?.close ? actor.walk : undefined;
    if (move) {
      const shift = actor.preview * smooth(actor.fade);
      aim(manager, rig.head, 0.22 * actor.bend + 0.13 * shift, 0.046 * Math.abs(shift));
      aim(manager, rig.chest, 0.075 * actor.bend, 0.03 * Math.abs(shift), -0.035 * shift);
    }
    // Let the shoulders move into the turn while the hands trail the
    // weight transfer. Leave occupied arms to the two-handed grip.
    if (actor.sample < clips.turnCarry[0] / 60 && (actor.turn || move)) {
      const progress = move ? move.distance / move.length : (actor.turn?.t ?? 0);
      const strength = stepEffort(actor.turn, move);
      const transfer = Math.sin(Math.PI * progress) ** 2 * strength;
      const beat = actor.phase * 2 * Math.PI;
      const travel = move?.close?.travel ?? 0;
      const weight = Math.sin(beat) * smooth(actor.fade);
      const lateral = Math.sin(travel);
      // The torso starts the transfer. On a side step the arms balance
      // across the body rather than pumping as if walking forwards.
      const drive = strength * (1 - 0.68 * Math.abs(lateral));
      const wind = actor.turn?.angle ?? move?.close?.yaw ?? 0;
      const arc = Math.max(-1, Math.min(1, wind)) * transfer;
      aim(
        manager,
        rig.chest,
        -0.045 * weight * drive,
        (move ? 0.042 * Math.cos(travel) : 0.055) * transfer,
        0.032 * weight * strength
      );
      for (const arm of rig.arms) {
        const side = arm.side;
        const trail = side * Math.sin(beat - (rig.mia ? 0.57 : 0.43));
        const pull = 0.086 * side * weight * (drive - 1);
        const open = side * (-0.018 + 0.066 * Math.abs(lateral)) * transfer;
        aim(
          manager,
          arm.shoulder,
          -0.09 * arc,
          pull + (0.066 + 0.055 * trail) * transfer - 0.052 * side * arc,
          open - 0.044 * lateral * transfer
        );
        aim(manager, arm.elbow, 0.065 * arc, (-0.15 + 0.061 * side * Math.sin(beat - 0.93)) * transfer);
        aim(manager, arm.palm, 0.07 * arc, -0.085 * side * Math.sin(beat - 1.24) * transfer);
      }
    }
  } else if (action === 'walk' || action === 'carry') {
    // Keep a glance at a passing pet short. Give the bend priority and
    // let the shoulders follow the head at the start of a stride.
    const preview = (actor.preview ?? 0) * smooth(actor.fade);
    const lead = smooth(actor.fade) * Math.min(1, Math.max(-1, actor.bend));
    const weight = smooth(actor.fade) * smooth(actor.speed / 0.51);
    aim(manager, rig.head, 0.37 * lead + 0.24 * preview, 0.035 * Math.abs(lead), 0.035 * lead);
    const carrying = action === 'carry';
    // Lead the first step with the chest and ease upright during braking.
    // Carrying uses the authored level grip and the prop solver.
    const lean =
      !carrying && actor.walk
        ? weight *
          (0.045 * (1 - smooth(actor.walk.distance / 0.48)) -
            0.033 * (1 - smooth((actor.walk.length - actor.walk.distance) / 0.42)))
        : 0;
    aim(manager, rig.chest, (carrying ? 0.065 : 0.15) * lead + 0.06 * preview, lean, -0.074 * lead);
    if (!carrying && actor.walk) {
      // The baked cycle is a full stride. Soften arm swing on a short
      // approach or when stopping with both feet at a counter.
      const stride = actor.walk.length / actor.walk.steps;
      const remaining = actor.walk.length - actor.walk.distance;
      const moving = smooth(actor.fade) * smooth(remaining / 0.095);
      const drive = smooth((stride - 0.16) / 0.31) * smooth(actor.speed / 0.84);
      const beat = 2 * Math.PI * actor.phase;
      const lag = rig.mia ? 0.36 : 0.26;
      // Let the shoulder lead the elbow, with a shorter backswing in
      // tight quarters. Unwind the correction before the path is cleared.
      const rhythm = moving * (0.52 + 0.48 * drive);
      const twist = 0.023 * Math.sin(beat - lag) * rhythm - 0.042 * Math.cos(beat - lag) * (moving - rhythm);
      aim(manager, rig.chest, twist, 0, (rig.mia ? 0.012 : 0.009) * Math.sin(beat - 0.74) * rhythm);
      aim(manager, rig.head, -0.74 * twist, 0);
      for (const arm of rig.arms) {
        const side = arm.side;
        const swing = side * Math.cos(beat - lag);
        const slow = moving * (1 - drive);
        const trailing = Math.max(0, swing);
        const cross = side * (rig.mia ? 0.09 : 0.067) * rhythm;
        const upper = -0.154 * swing * slow - 0.043 * trailing * rhythm;
        const lower = -0.065 * side * Math.cos(beat - lag - 0.53) * slow;
        aim(manager, arm.shoulder, -cross * swing, upper, side * (0.018 + 0.042 * swing) * rhythm);
        aim(manager, arm.elbow, -cross, lower - (rig.mia ? 0.068 : 0.043) * rhythm);
        aim(manager, arm.palm, cross, 0.074 * side * Math.sin(beat - lag - 1.1) * rhythm);
      }
    }
  } else if (action === 'sweep' && item) {
    const [start, end] = clips.sweep;
    const phase = (actor.sample * 60 - start) / (end - start);
    const loaded = smooth(phase * 6) * smooth((1 - phase) * 6);
    const side =
      (item[0] - actor.position[0]) * Math.cos(actor.heading) - (item[2] - actor.position[2]) * Math.sin(actor.heading);
    // Rotate from the ribs so the lower hand can guide the brush
    // across the body without locking the elbow. Track the floor.
    aim(manager, rig.chest, 0.62 * side * loaded, 0.14 * loaded, -0.16 * side * loaded);
    aim(manager, rig.head, (0.36 * side - 0.26 * Math.sin(phase * Math.PI * 6)) * loaded, 0.17 * loaded);
  } else if (action === 'take' && actor.fridge) {
    // Let the idle arm follow the weight shift. The handle solver owns
    // the reaching hand during the pull, then both hands take the bowl.
    const weight = smooth(t / 0.46) * (1 - smooth(actor.fridge.pickup / 0.42));
    for (const arm of rig.arms) {
      const sway = arm.side * Math.sin(actor.fridge.step * Math.PI * 2);
      aim(manager, arm.shoulder, 0, (0.075 + 0.09 * sway) * weight);
      aim(manager, arm.elbow, 0, -(0.152 + 0.048 * sway) * weight);
    }
  } else if (item && (action === 'take' || action === 'put') && !actor.fridge) {
    // Track the prop on its actual shelf, including the lateral offset.
    const dx = item[0] - actor.position[0],
      dz = item[2] - actor.position[2];
    const c = Math.cos(actor.heading),
      s = Math.sin(actor.heading);
    const yaw = Math.atan2(c * dx - s * dz, Math.max(0.15, s * dx + c * dz));
    const [start, end] = actor.sample * 60 >= clips.lower[0] - 0.01 ? clips.lower : clips.take;
    const phase = (actor.sample * 60 - start) / (end - start);
    const look = smooth(phase / 0.19) * smooth((1 - phase) / 0.22) * smooth(actor.fade);
    aim(manager, rig.head, look * Math.max(-0.51, Math.min(0.51, yaw)) * 0.7, look * 0.09);
  } else if (action === 'book' || action === 'read' || action === 'work' || action === 'sketch') {
    // Pause on a line of print before returning to the start of the next.
    const reading = action === 'read' || action === 'book';
    const scan = (actor.clock * (reading ? 0.55 : 0.32)) % 1;
    const shift = smooth(scan / 0.79) - smooth((scan - 0.83) / 0.17) - 0.5;
    const [start, end] = clips[action];
    const look =
      smooth(actor.fade) *
      smooth((end / 60 - actor.sample) / 0.6) *
      (action === 'book' ? actor.seated : smooth((actor.sample - start / 60) / 0.74));
    aim(
      manager,
      rig.head,
      (reading ? 0.21 : 0.12) * shift * look,
      0.029 * Math.sin(2.4 * t) * look,
      0.027 * shift * look
    );
  } else if (action === 'throw') {
    const watch = smooth((t - 1.21) / 0.96) * smooth((4.64 - t) / 0.78);
    const back = smooth((t - 3.38) / 0.87);
    aim(manager, rig.head, (0.08 - back * 0.27) * watch, (0.13 + back * 0.29) * watch);
    aim(manager, rig.chest, 0, 0.075 * watch);
    aim(manager, rig.arms[1].elbow, 0, -0.23 * watch);
  } else if (action === 'coffee' || action === 'water' || action === 'bath') {
    const [start, end] = clips[action];
    const phase = (actor.sample * 60 - start) / (end - start);
    const use = smooth((phase - 0.15) / 0.21) * smooth((0.85 - phase) / 0.21);
    if (action === 'coffee') {
      aim(manager, rig.head, 0, -0.115 * Math.sin(Math.PI * phase) ** 6, 0.035 * use);
    } else if (action === 'water') {
      aim(manager, rig.head, 0.11 * Math.sin(8 * phase) * use, 0.15 * use);
      aim(manager, rig.chest, 0.06 * use, 0.087 * use);
    } else {
      const breath = Math.sin(t * 1.51);
      aim(manager, rig.chest, 0, 0.027 * breath * use);
      aim(manager, rig.head, 0.22 * Math.sin(0.84 * t) * use, 0.047 * breath * use, -0.086 * use);
    }
  }
}

// Quiet poses use their own clock. The head leads a shift of the
// shoulders and the free arm settles a little later. Keep the pelvis
// planted and let the existing grip solver own both hands when busy.
export function quietPosture(
  manager: TransformManager,
  rig: UpperBody,
  id: Person,
  actor: Playback['actors'][Person],
  trip: Trip,
  side: number
) {
  'worklet';
  if (actor.clip === 'eat' && !actor.relaxed) {
    const { pause } = mealTiming(trip, actor.elapsed);
    if (pause > 0 && pause < 1) {
      const glance = smooth(pause / 0.35) * smooth((1 - pause) / 0.38);
      const nod = smooth((pause - 0.28) / 0.17) * smooth((0.7 - pause) / 0.25);
      aim(manager, rig.head, side * 0.69 * glance, -0.37 * glance + 0.105 * nod, side * 0.074 * glance);
    }
    return;
  }
  const w = smooth(actor.relaxed);
  if (!w) return;
  const room = 1 - 0.72 * smooth(actor.atCounter);
  const mia = id === 'mia';
  const t = actor.clock * (mia ? 1.06 : 0.96) + (mia ? 2.7 : 0);
  const breath = Math.sin(t * 1.63 + 0.28 * Math.sin(t * 0.57));
  const shift = Math.sin(0.82 * t + 0.54 * Math.sin(0.66 * t));
  const warning = actor.focus.warning;
  const notice = Math.max(
    smooth(Math.min(warning, LEAF_REACTION_SECONDS - warning) / 0.41),
    smooth(0.78 + 0.68 * Math.sin(1.13 * t + 0.57 * shift))
  );
  const glance = notice * actor.focus.gaze + (1 - notice) * 0.34 * Math.sin(t * 0.62);
  const down = notice * actor.focus.down + (1 - notice) * (0.18 + 0.08 * Math.cos(t));
  const holding =
    actor.clip === 'carry' ||
    (trip.activity === 'take' ? actor.done : trip.carrying && !(trip.activity === 'put' && actor.done));
  aim(manager, rig.chest, 0.21 * w * glance, w * (0.02 + 0.016 * breath), 0.043 * w * shift);
  aim(
    manager,
    rig.head,
    w * (0.7 * glance + 0.05 * shift),
    w * (down - (holding ? 0.19 : 0) - 0.02 * breath),
    -0.06 * w * shift
  );
  if (!holding) {
    const hand = rig.arms[mia ? 0 : 1];
    const gesture = room * smooth((Math.sin(t * 0.77) - 0.42) / 0.57);
    const reply = gesture * (0.16 + smooth(actor.focus.attention) * (0.26 + 0.53 * notice));
    aim(manager, hand.shoulder, 0, w * (0.07 * shift - 0.25 * reply), hand.side * 0.12 * w * gesture);
    aim(manager, hand.elbow, -hand.side * 0.21 * w * gesture, -w * (0.15 + 0.89 * reply));
  }
  const pause = actor.pastime;
  if (pause) {
    const { action, weight, time } = pause;
    const focus = w * weight;
    if (action === 'notice') {
      // Acknowledge the nearby pet or partner that caught our eye.
      // Look first, then nod and turn an open forearm towards them.
      const nod = smooth((time - 0.53) / 0.33) * smooth((1.37 - time) / 0.51);
      const reply = room * smooth((time - 0.32) / 0.68) * smooth((2.3 - time) / 0.8) * focus;
      const arm = rig.arms[mia ? 0 : 1];
      aim(
        manager,
        rig.head,
        (actor.focus.gaze - glance) * 0.66 * focus,
        (actor.focus.down - down + 0.16 * nod) * focus
      );
      aim(manager, rig.chest, 0.14 * actor.focus.gaze * focus, 0.09 * reply);
      aim(manager, arm.shoulder, 0, -0.26 * reply, 0.19 * arm.side * reply);
      aim(manager, arm.elbow, -arm.side * 0.29 * reply, -0.62 * reply);
    } else if (action === 'shoulders') {
      const loosen = Math.sin(1.8 * time) * focus;
      aim(manager, rig.head, 0.18 * loosen, -0.13 * focus, 0.29 * loosen);
      aim(manager, rig.chest, 0.14 * loosen, -0.057 * focus);
      for (const arm of rig.arms)
        aim(manager, arm.shoulder, 0, 0.25 * arm.side * loosen * room, 0.17 * arm.side * focus * room);
    } else {
      aim(manager, rig.head, -glance * 0.61 * focus, (action === 'glasses' ? 0.08 : 0.4 - down) * focus);
      if (action !== 'inspect' && !holding) {
        // The hand already has its own release. Fading it with the
        // chest a second time snapped it down from the glasses.
        adjustClothing(manager, rig, mia, action, time, weight, actor.atCounter);
      }
    }
  }
}

// The apartment camera looks from +X, +Z. Glance up at the player
// and nod, leaving the hands on their current task.
export function invitePlayer(
  manager: TransformManager,
  rig: UpperBody,
  actor: Playback['actors'][Person],
  time: number,
  reply?: Reply
) {
  'worklet';
  const delta = Math.PI / 4 - actor.heading;
  const yaw = Math.sin(delta) * 0.76;
  const look = smooth(time / 0.53) * smooth((INVITATION_DURATION * 0.6 - time) / 0.88);
  const nod = smooth((time - 0.67) / 0.29) * smooth((1.41 - time) / 0.45);
  const again = reply === 'correct' ? smooth((time - 1.24) / 0.28) * smooth((2.02 - time) / 0.5) : 0;
  const tilt = reply === 'retry' ? 0.19 : -0.07;
  // Ease the existing idle gaze back towards the camera. Keep the
  // hands free for props and fade before the next task takes over.
  const w = look * (actor.walk || actor.turn ? 1 - smooth(actor.fade) : 1);
  const redirect = smooth(actor.relaxed);
  aim(
    manager,
    rig.head,
    (yaw - 0.66 * actor.focus.gaze * redirect) * w,
    (-0.38 - 0.71 * actor.focus.down * redirect + 0.17 * nod + 0.14 * again) * w,
    tilt * w
  );
}

// Let the head lead the next foot, easing back as the trailing foot joins.
export function lookIntoTurn(manager: TransformManager, rig: UpperBody, turn: Turn) {
  'worklet';
  const arc = Math.max(-1.85, Math.min(1.85, turn.angle));
  // Acquire the new direction before planting the leading foot. Use
  // the first pair for the glance even on a four-step reversal.
  const start = smooth(turn.t / (Math.abs(turn.angle) > 1.65 ? 0.23 : 0.34));
  const lead = start * smooth((1 - turn.t) / 0.79);
  const preview = (turn.preview ?? 0) * (1 - start);
  const follow = smooth((turn.t - 0.08) / 0.41) * smooth((1 - turn.t) / 0.48);
  aim(manager, rig.head, 0.24 * preview + 0.27 * arc * lead, 0.033 * Math.abs(arc) * lead);
  aim(manager, rig.chest, 0.06 * preview + 0.115 * arc * follow, 0, -0.026 * arc * follow);
}

// A seated exchange overlays the rest clip. The support hands are free
// before the first gesture and return to the lap before either person rises.
export function seatedConversation(
  manager: TransformManager,
  rig: UpperBody,
  id: Person,
  side: number,
  t: number,
  peerTime: number
) {
  'worklet';
  const face = smooth((t - 2.06) / 0.57) * smooth((5.94 - t) / 0.52);
  if (!face) return;
  const speech = t - (id === 'alex' ? 2.3 : 4.12);
  const answer = peerTime - (id === 'alex' ? 4.74 : 3.28);
  const nod = smooth(answer / 0.24) * smooth((0.55 - answer) / 0.31);
  const gesture = smooth(speech / 0.45) * smooth((1.46 - speech) / 0.65);
  aim(manager, rig.chest, side * 0.23 * face, -0.035 * face);
  aim(manager, rig.head, side * 0.78 * face, -0.46 * face + 0.14 * nod * face + 0.045 * gesture, 0.21 * face);
  if (gesture) {
    const arm = rig.arms[side > 0 ? 1 : 0];
    aim(manager, arm.shoulder, 0.18 * side * gesture, -0.19 * gesture);
    aim(manager, arm.elbow, 0.12 * side * gesture, -0.27 * gesture);
  }
}

// Blend in the wrist's local space after the palm has reached its
// target. A narrow handle leaves the index finger and thumb opposed.
export function fingerWeights(
  actor: Playback['actors'][Person],
  trip: Trip,
  targets: ReturnType<typeof handTargets>,
  right: boolean
): number[] {
  'worklet';
  const action = actor.clip;
  const job = trip.errand?.night;
  const weight = targets ? (right ? targets.weight : targets.leftWeight) : 0;
  const contact = smooth((weight - 0.53) / 0.47);
  if (actor.brace || (targets && 'bracing' in targets && targets.bracing)) return [0, 0];
  if (targets && 'quilt' in targets && targets.quilt !== undefined) return [0, 0.68 * contact * targets.quilt];
  if (actor.fridge?.hand) return [0.83 * contact, 0];
  if (job?.kind === 'brush') return right ? [0.14 * contact, 0] : [0, 0.98 * contact];
  if (job) return [0, (job.kind === 'change' || job.kind === 'dress' ? 0.46 : 0.68) * contact];
  if (action === 'throw') {
    const t = actor.elapsed;
    const grip = right ? 1 - smooth((t - 1.14) / 0.19) + smooth((t - 5.29) / 0.32) : contact;
    return [0.62 * grip, 0];
  }
  if (action === 'work') return [0, contact * (0.22 + 0.12 * Math.sin(actor.elapsed * 13 + (right ? 0 : 2)))];
  if (
    right &&
    (action === 'sketch' || action === 'eat' || action === 'cook' || action === 'serve' || action === 'tidy')
  )
    return [0, 0.92 * contact];
  if (contact > 0) {
    const item = trip.errand?.item;
    if (item === 'Phone') return [0, 0.52 * contact];
    if (item === 'Broom') return [contact, 0];
    if (item === 'Mug' || item === 'Can') return [0.87 * contact, 0];
    if (item === 'Bowl' || item === 'Ball') return [0.62 * contact, 0];
    return [0.33 * contact, 0];
  }
  const pause = actor.pastime;
  if (right && pause && (pause.action === 'glasses' || pause.action === 'cuff'))
    return [0, 0.65 * pause.weight * smooth(actor.relaxed)];
  return [action === 'walk' ? 0.18 + 0.06 * Math.sin(2 * Math.PI * actor.phase + (right ? 0 : Math.PI)) : 0, 0];
}

// The closed lashes live on the night head. Lower the visible eyes
// briefly behind them, then ease into the lasting closure on the pillow.
export function eyelids(id: Person, actor: Playback['actors'][Person], trip: Trip) {
  'worklet';
  const job = trip.errand?.night;
  const sleepy = job ? smooth((bedTime(job, actor.elapsed) - 4.85) / 0.4) : 0;
  const t = (actor.clock + (id === 'alex' ? 2.8 : 0.6)) % (id === 'alex' ? 9.3 : 8.67);
  const x = t > 2.4 ? t - (id === 'alex' ? 3.64 : 4.87) : t;
  return Math.max(sleepy, smooth(x / 0.078) * smooth((0.225 - x) / 0.135));
}

// Keep both curls on the same timeline when a grip becomes a pinch.
export function blendFingers(weights: number[], previous: number[], seconds: number) {
  'worklet';
  const keep = Math.exp(-Math.max(0, seconds) / 0.049);
  return weights.map((goal, i) => {
    const delta = (previous[i] ?? goal) - goal;
    return Math.abs(delta) < 0.001 ? goal : goal + delta * keep;
  });
}
