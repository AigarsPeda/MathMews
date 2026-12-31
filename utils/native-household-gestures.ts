import type { ConversationBeat } from '@/utils/household-conversation';
import type { Entity, TransformManager } from 'react-native-filament';
import clips from '@/constants/household-clips.json';
import { LEAF_REACTION_SECONDS } from '@/utils/household-attention';
import { bedTime } from '@/utils/household-bedtime';
import type { handTargets } from '@/utils/household-props';
import type { Person } from '@/utils/household-day';
import { INVITATION_DURATION, type Reply } from '@/utils/household-invitation';
import { coffeeTiming, deskTiming, mealTiming, type Playback } from '@/utils/household-motion';
import type { Vec3 } from '@/utils/native-room-geometry';
import type { Trip } from '@/utils/household';
import { baseWalkSpeed, smooth, stepEffort, type Turn } from '@/utils/household-steps';
import type { ShoulderFrame } from '@/utils/native-household-girdle';
import { adjustClothing, restHand, tuckElbow, type householdArms } from '@/utils/native-household-arms';

type UpperBody = NonNullable<ReturnType<typeof householdArms>>;

function aim(manager: TransformManager, joint: Entity, yaw: number, pitch: number, roll = 0, retract = 0) {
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
      .translate(retract ? [p[0], p[1], p[2] - retract] : p)
  );
}

// The two accents in Mia's talk clip (household_motion.py). The free
// arm echoes the speaking hand after the emphasis has already begun.
function replyAccent(t: number) {
  'worklet';
  return smooth((t - 4.48) / 0.43) * smooth((5.48 - t) / 0.57)
    + 0.72 * smooth((t - 6.11) / 0.38) * smooth((7.22 - t) / 0.73);
}

function talkingGesture(
  manager: TransformManager,
  rig: UpperBody,
  t: number,
  sample: number,
  wave: boolean,
  weight: number
) {
  'worklet';
  // Let the sternum turn into the speaking arm, with a quieter
  // counterturn and a single free-hand adjustment while listening.
  const live = weight * (wave ? smooth((t - 2.4) / 0.6) : smooth(t / 0.5));
  const voice = rig.mia
    ? smooth((t - 3.78) / 1.03) * smooth((7.73 - t) / 1.44)
    : smooth(t / 1.39) * smooth((3.91 - t) / 1.72);
  const reply = rig.mia
    ? smooth((t - 0.93) / 0.73) * smooth((3.49 - t) / 1.27)
    : smooth((t - 4.77) / 0.94) * smooth((7.38 - t) / 1.09);
  const side = rig.mia ? -1 : 1;
  const turn = live * side * (0.068 * voice - 0.047 * reply);
  aim(manager, rig.chest, turn, 0, 0.026 * side * reply * live);
  aim(manager, rig.head, -0.57 * turn, 0);
  const arm = rig.arms[rig.mia ? 1 : 0];
  const adjust = reply * live;
  aim(manager, arm.shoulder, 0, -0.062 * adjust, -side * 0.056 * adjust);
  aim(manager, arm.elbow, 0, (rig.mia ? -0.19 : -0.107) * adjust);
  if (rig.mia) {
    // Answer with a lower, compact gesture. Keep both of the authored
    // accents and the wrist's alignment with the forearm.
    const answer = weight * smooth((t - 3.97) / 0.78) * smooth((7.38 - t) / 1.16);
    const speaking = rig.arms[0];
    aim(manager, speaking.shoulder, 0, 0.13 * answer, 0);
    aim(manager, speaking.elbow, 0, 0.21 * answer);
    const source = sample - clips[wave ? 'talkWave' : 'talk'][0] / 60;
    const echo = weight * (replyAccent(source) - replyAccent(source - 0.19));
    aim(manager, arm.shoulder, 0, 0.17 * echo);
    aim(manager, arm.elbow, 0, 0.34 * echo);
  }
}

// A reluctant nod and slow blink while sitting up. Leave the hands
// free to press into the mattress and don't add a wait before the walk.
function sleepyNod(actor: Playback['actors'][Person], trip: Trip) {
  'worklet';
  const wake = trip.errand?.night;
  if (wake?.kind !== 'wake' || !wake.quick) return 0;
  const left = wake.duration - actor.elapsed;
  return wake.person === 'mia'
    ? smooth((2.12 - left) / 0.38) * smooth((left - 0.96) / 0.56)
    : smooth((2.45 - left) / 0.68) * smooth((left - 0.86) / 0.74);
}

// Follow the ball down to the dog, lean towards the pot while pouring,
// and follow the tilt of the mug. Only the head and free joints can
// move independently of the object during contact.
export function followAction(
  manager: TransformManager,
  rig: UpperBody,
  actor: Playback['actors'][Person],
  item?: Vec3,
  trip?: Trip
) {
  'worklet';
  const action = actor.clip;
  const t = actor.elapsed;
  const focus = actor.focus;
  const nod = trip && sleepyNod(actor, trip);
  if (actor.previousClip === 'talk' && actor.fade < 1 && actor.talkTime) {
    // Match the frozen outgoing sample, including the listener's twist.
    const wave = actor.previous >= clips.talkWave[0] / 60;
    talkingGesture(manager, rig, actor.talkTime, actor.previous, wave, 1 - actor.fade);
  }
  if (action === 'rest' && trip?.sit?.cushion && !trip.errand?.night && !trip.sit.mug && !actor.brace) {
    // Let one hand clear the thigh before the other, while the hips
    // and both shoes remain on the common seat solver.
    const u = actor.sample - clips.rest[0] / 60;
    // On reversal, the source pose continues through the braking phase.
    // Apply that same blend to the offsets added after the animator.
    const before = actor.previous - clips.rest[0] / 60;
    const blending = trip.rise && actor.previousClip === 'rest' && actor.fade < 1;
    const rise = u <= 4 ? 0 : blending && before <= 4 ? actor.fade : 1;
    const time = blending
      ? (1 - actor.fade) * Math.min(before, 8 - before) + actor.fade * (8 - u)
      : Math.min(u, 8 - u);
    const lead = rig.mia ? -1 : 1;
    // Let the shoulders counter the two small steps to and from the
    // cushion. The motion fades before either hand is used for support.
    if (time > 0 && time < 0.86) {
      // Match the difference between the two step phases in seatPose.
      const step = smooth(time / 0.43) - smooth((time - 0.43) / 0.43);
      for (const arm of rig.arms) {
        const swing = -arm.side * (rig.mia ? 0.074 : 0.093) * step;
        aim(manager, arm.shoulder, 0, swing);
        aim(manager, arm.elbow, 0, -0.32 * Math.abs(swing));
      }
    }
    // Sweep past the knees before dropping the arms beside the hips.
    if (time > 0.63 && time < 2.13) {
      const clear = smooth((time - 0.63) / 0.5) * smooth((2.13 - time) / 0.68);
      for (const arm of rig.arms) {
        const open = rig.mia ? 0.105 : arm.side < 0 ? 0.21 - 0.1 * rise : 0.08 + 0.16 * rise;
        aim(manager, arm.shoulder, 0, 0, arm.side * open * clear);
      }
    }
    // Relax the elbows and let the hands settle at different depths.
    // Leave room for the raised knees on low cushions.
    if (time > 1.53 && !trip.sit.climb) {
      const height = trip.support?.[1] ?? 0.622;
      const lower = smooth((time - 1.53) / 0.68);
      const lap = lower * smooth((height - 0.49) / 0.13);
      const adjustment = (height - 0.622) * (height < 0.622 ? 2.45 : 2.18);
      for (const arm of rig.arms) {
        const side = arm.side;
        const rest = rig.mia
          ? lower * Math.max(0, Math.min(0.58, 0.39 + 2.36 * (height - 0.622)))
          : lower * Math.max(-0.15, Math.min(0.27, 0.121 - side * 0.015 + adjustment));
        aim(manager, arm.shoulder, 0, 0.24 * rest, -side * lap * (rig.mia ? 0.15 : 0.043));
        aim(manager, arm.elbow, 0, 0.76 * rest);
      }
    }
    // Release the prop clip's downward wrist lock before the elbow bends.
    // The hand leading the motion opens first and settles last.
    if (!trip.sit.climb && time > 0.56) {
      for (const arm of rig.arms) {
        const first = arm.side === lead;
        const open = smooth((time - (first ? 0.56 : 0.69)) / (first ? 0.56 : 0.65));
        restHand(manager, arm, open);
      }
    }
    const ease = smooth((time - 0.62) / 0.59) * smooth((2.12 - time) / 0.82);
    const entering = rig.mia
      ? smooth((time - 0.81) / 0.51) * smooth((2.37 - time) / 0.92)
      : smooth((time - 0.64) / 0.49) * smooth((1.89 - time) / 0.69);
    const leaving = -0.63 * smooth((time - 0.82) / 0.71) * smooth((2.05 - time) / 0.56);
    // Keep a little momentum in the leading wrist as the torso brakes.
    const wrist = trip.riseMomentum ? rise * rise * (2 - rise) : rise;
    const reach = entering + (leaving - entering) * wrist;
    const twist = (1 - 2 * rise) * lead * ease;
    aim(manager, rig.chest, 0.081 * twist, (rig.mia ? -0.084 : 0.018) * ease, 0.047 * twist);
    aim(manager, rig.head, -0.04 * twist, (rig.mia ? 0.052 : -0.014) * ease);
    const delay = rig.mia ? 0.18 : 0.13;
    if (time > 0.86 && time < 1.7 + delay) {
      // Offset the lift rather than fading the whole joint to identity.
      // Even at the start of the lift the hanging shoulder is rotated.
      const lag = smooth((time - 0.86) / 0.84) - smooth((time - 0.86 - delay) / 0.84);
      const second = rig.arms[rig.mia ? 1 : 0];
      aim(manager, second.shoulder, 0, 0.22 * lag);
      aim(manager, second.elbow, 0, 0.85 * lag);
    }
    const first = rig.arms[rig.mia ? 0 : 1];
    aim(manager, first.shoulder, 0.062 * lead * reach, -0.105 * reach, 0.053 * lead * reach);
    aim(manager, first.elbow, 0, (rig.mia ? -0.262 : -0.161) * reach);
    // Keep the trailing forearm forward while the other clears the hip.
    // Release the leading elbow first, then let the opposite arm swing out.
    if (rise && time > 0.68 && time < 2.12) {
      const early = rig.arms[rig.mia ? 1 : 0];
      const trail = rig.arms[rig.mia ? 0 : 1];
      const wait = smooth((2.12 - time) / 0.48) * smooth((time - 1.07) / 0.65) * rise;
      const lift = smooth((1.86 - time) / 0.47) * smooth((time - 0.68) / 0.62) * rise;
      const amount = (rig.mia ? 0.64 : 1) * (trip.riseMomentum ? 0.4 : 1);
      const release = smooth((1.96 - time) / 0.48) * smooth((time - 0.91) / 0.35) * rise;
      aim(manager, early.shoulder, 0, 0, -early.side * 0.114 * release * amount);
      aim(manager, early.elbow, early.side * 0.23 * release * amount, 0);
      aim(manager, trail.shoulder, 0, -0.07 * lift * amount, -trail.side * 0.32 * wait * amount);
      aim(manager, trail.elbow, trail.side * 0.33 * wait * amount, -0.29 * lift * amount);
    }
    // Alex keeps a soft bend through knee extension and releases
    // the trailing hand into the first step, after the leading arm.
    if (!rig.mia && rise && time > 0.14 && time < 1.3) {
      const follow = smooth((1.3 - time) / 0.44) * smooth((time - 0.14) / 0.68);
      aim(manager, rig.arms[1].elbow, 0, -0.215 * rise * follow);
    }
    // Alex folds the near elbow in first on descent. Keep the swivel
    // through braking, then release it as he transfers back to his feet.
    if (!rig.mia && time > 0.82 && time < 1.94 && rise < 1) {
      const tuck = smooth((time - 0.82) / 0.58) * smooth((1.94 - time) / 0.4) * (1 - rise);
      tuckElbow(manager, rig.arms[0], 0.55 * tuck);
      tuckElbow(manager, rig.arms[1], 0.18 * tuck);
    }
  }
  if (nod) {
    aim(manager, rig.head, (rig.mia ? -0.08 : 0.07) * nod, (rig.mia ? 0.23 : 0.29) * nod, (rig.mia ? 0.09 : -0.13) * nod);
    aim(manager, rig.chest, 0, 0.08 * nod);
  } else if (action === 'talk') {
    talkingGesture(manager, rig, t, actor.sample, !!trip?.wave, 1);
  } else if (action === 'hug') {
    const held = t - 8;
    const nestle = rig.mia
      ? smooth((held - 1.07) / 0.68) * smooth((3.27 - held) / 0.76)
      : smooth((held - 1.59) / 0.85) * smooth((3.02 - held) / 0.42);
    aim(manager, rig.head, 0, (rig.mia ? -0.057 : 0.084) * nestle, (rig.mia ? 0.078 : -0.051) * nestle);
  } else if (trip?.errand?.gaze && action === 'look') {
    const w = smooth(t / 0.6) * smooth((5.1 - t) / 0.65);
    aim(manager, rig.head, w * 0.3 * Math.sin(1.7 * t), w * (0.19 * Math.cos(t * 1.5) - 0.15));
  } else if (actor.glance > 0.001) {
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
          (0.06 * (1 - smooth(actor.walk.distance / 0.48)) +
            0.022 * (1 - smooth((actor.walk.length - actor.walk.distance) / 0.42)))
        : 0;
    aim(manager, rig.chest, (carrying ? 0.065 : 0.15) * lead + 0.06 * preview, lean, -0.074 * lead);
    if (!carrying && actor.walk) {
      aim(manager, rig.head, 0, -0.75 * lean);
      // The baked cycle is a full stride. Ease out its rotation on a
      // short approach, and keep the slower swing centred farther back.
      const { distance, length, steps } = actor.walk;
      const stride = length / steps;
      const remaining = length - distance;
      const moving = smooth(actor.fade) * smooth(remaining / 0.095);
      const drive = smooth((stride - 0.16) / 0.31) * smooth(actor.speed / 0.84);
      const beat = 2 * Math.PI * actor.phase;
      const compact = moving * (1 - drive);
      const swing = Math.cos(beat - (rig.mia ? 0.18 : 0.12));
      const twist = -0.052 * swing * compact;

      // Mix the two swings by the planned pace and any sustained
      // slowdown. Suppress the speed signal during launch and braking.
      const free = moving * smooth(distance / 0.34) * smooth(remaining / 0.36);
      const steady = smooth((distance - 0.14) / 0.23) * smooth((remaining - 0.16) / 0.23);
      const pace = actor.speed / baseWalkSpeed(actor.walk.id);
      // Paired routes slow the nearer walker to as little as 82% of their usual pace.
      const planned = smooth((1 - (trip?.paceScale ?? 1)) / 0.18);
      const relaxed = free * Math.max(planned, steady * smooth((1 - pace) / 0.18));
      const normal = free - relaxed;
      const passing = Math.sin(beat - 0.1) ** 2;
      // Stand more upright at a slow pace. Read the chest before applying
      // this correction so it cannot feed back into the neck.
      const settle = 0.076 * relaxed + (0.024 - 0.004 * passing) * normal;
      const chest = manager.getTransform(rig.chest).data;
      const pitch = Math.atan2(chest[6], chest[5]);
      aim(manager, rig.chest, twist, -settle);

      // Absorb part of the stride's forward sway at the neck. The baked
      // walk oscillates around 0.073 rad. Bound the correction in blends
      // with turns and idle, and scale the displacement in local rig units.
      const sway = Math.max(-0.035, Math.min(0.035, pitch - 0.073));
      const headBack = (rig.mia ? 0.85 : 1) * (3.6 * relaxed + ((rig.mia ? 3.82 : 3.76) + 85 * sway) * normal);
      aim(manager, rig.head, -0.85 * twist, settle - 0.062 * free, 0, headBack);

      // Fit the upper arm and forearm in the travel frame (CMU 37_01
      // and 35_01). The elbow opens after contact, then folds as the
      // wrist comes forward. Subtract the pitch inherited from the shoulder.
      const recovery = Math.sin(beat);
      const reversal = Math.cos(2 * beat + 0.95);
      const lag = Math.cos(beat - 0.52);
      const stepWave = Math.sin(2 * beat);
      const upperBias = (rig.mia ? -0.12 : -0.114) - 0.029 * swing + 0.022 * recovery - 0.02 * reversal;
      const lowerBias = (rig.mia ? -0.049 : -0.043) + 0.081 * passing + 0.035 * stepWave;
      const spread = (rig.mia ? 0.084 : 0.08) - 0.014 * stepWave;
      const release = Math.cos(beat - 1);
      // At walking speed rotate both segments together as the hand
      // passes the hip. The shared pitch cancels out of the elbow bend.
      const passPitch = 0.037 * passing - 0.014 * stepWave;
      for (const { side, shoulder, elbow, a, b } of rig.arms) {
        // Just after heel strike, bring the trailing elbow in and back.
        // This keeps part of the bend visible in profile as the wrist returns.
        const back = Math.max(0, side * release) ** 2;
        const upper =
          relaxed * (upperBias - side * (0.062 + 0.035 * recovery + 0.009 * swing) + 0.029 * back) +
          normal * (passPitch - 0.082 - 0.017 * side + 0.006 * side * swing);
        const lower =
          relaxed * (lowerBias - side * (0.021 * (recovery + swing) + 0.019) - 0.055 * back) +
          normal * (passPitch - 0.074 + 0.006 * swing - side * (0.004 + 0.029 * swing));
        // Release the shoulders over the rib cage as the hands pass
        // the hips. Limit reach with the arm angles as well so the
        // sleeve line stays under the head throughout the stride.
        const retract =
          b * ((rig.mia ? 0.149 : 0.143) + 0.024 * side) * relaxed +
          b * (0.117 - 0.018 * passing - side * (0.019 + 0.004 * swing)) * normal;
        // Leave room for the elbows beside the torso. Counter the
        // shoulder roll so the wrists still pass close to the hips.
        const roll = side * (relaxed * (spread + 0.03 * (side - back)) + normal * (0.045 * side - 0.032));
        const forearmRoll = -roll * (1 + a / b) + side * (0.084 * relaxed + (0.06 + 0.045 * side) * normal);
        aim(manager, shoulder, 0, -0.065 * side * swing * compact + settle + upper, roll, retract);
        aim(manager, elbow, 0, -0.056 * side * lag * compact + lower - upper, forearmRoll);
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
  } else if (trip?.desk && (action === 'work' || action === 'sketch')) {
    const { reach } = deskTiming(t);
    const draw = action === 'sketch';
    const glance = draw ? 0.2 : -0.34 + 0.14 * Math.sin(1.7 * t) ** 8;
    aim(manager, rig.head, reach * 0.08 * Math.cos((draw ? 3.2 : 1.2) * t), reach * glance, 0.23 * reach);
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
  } else if (action === 'coffee' && trip?.sit?.mug) {
    // Undo the relaxed head tilt as the cup rises. The drinking angle
    // is measured from vertical, including the breathing chest.
    const { lift, breath, nod } = coffeeTiming(t, rig.mia);
    aim(manager, rig.head, 0, (nod - 0.435 + 0.009 * breath) * lift, 0.25 * actor.seated);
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
  side: number,
  frame?: ShoulderFrame
) {
  'worklet';
  if (trip.screen && trip.support && actor.seated) {
    const screen = trip.screen.center;
    const dx = screen[0] - trip.support[0],
      dz = screen[2] - trip.support[2];
    const delta = Math.atan2(dx, dz) - actor.heading;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const yaw = Math.max(-1.12, Math.min(1.12, turn));
    const pitch = Math.atan2(trip.support[1] + (id === 'alex' ? 0.85 : 0.74) - screen[1], Math.hypot(dx, dz));
    const w = actor.seated;
    const t = id === 'mia' ? actor.clock * 1.07 + 1.31 : actor.clock;
    aim(manager, rig.chest, w * 0.26 * yaw, -0.05 * w);
    aim(
      manager,
      rig.head,
      w * (0.74 * yaw + 0.052 * Math.sin(1.7 * t)),
      w * (pitch - 0.46 + 0.032 * Math.sin(2.1 * t)),
      0.24 * w
    );
    return;
  }
  if (actor.clip === 'eat' && !actor.relaxed) {
    if (trip.dining && trip.sit) {
      const t = mealTiming(trip, actor.elapsed).phase;
      const bite = smooth((t - 0.18) * 4) * smooth((0.82 - t) * 4);
      aim(manager, rig.head, 0, -0.33 * bite, 0.24 * actor.seated);
    }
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
      aim(manager, rig.head, -glance * 0.61 * focus, (action === 'hair' ? 0.08 : 0.4 - down) * focus);
      if (action !== 'inspect' && !holding) {
        // The hand already has its own release. Fading it with the
        // chest a second time snapped it down from the temple.
        adjustClothing(manager, rig, mia, action, time, weight, actor.atCounter, frame);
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
  const start = smooth((turn.t - 0.045) / (Math.abs(turn.angle) > 1.65 ? 0.185 : 0.295));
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
  peerTime: number,
  seated: number,
  amount = 1,
  height = 0.622
) {
  'worklet';
  // Eyes lead, then the neck, then the torso. Hold the look through
  // the last syllable. Returning early left Mia speaking to the floor.
  const alex = id === 'alex';
  const face = alex
    ? smooth((t - 1.94) / 0.91) * smooth((7.03 - t) / 0.91)
    : smooth((t - 2.03) / 1.05) * smooth((7.57 - t) / 1.06);
  const torso = alex
    ? smooth((t - 2.09) / 0.99) * smooth((7.17 - t) / 0.89)
    : smooth((t - 2.21) / 1.03) * smooth((7.68 - t) / 1.01);
  // The rest pose also serves reading and prop contacts. Unwind its
  // downward tilt only while sharing the sofa, including long stays.
  // The arriving partner can still cross the seat centre before
  // sitting down. Do not follow a changing side until both have arrived.
  const rest = amount * seated * (1 - face) * smooth((t - 0.4) / 0.72);
  if (rest) {
    const clock = alex ? 0.77 * t : 0.96 * t + 2.4;
    const orient = (alex ? 0.12 : 0.23) + 0.093 * Math.sin(clock);
    aim(manager, rig.head, side * orient * rest, (alex ? -0.19 : -0.32) * rest,
      ((alex ? 0.15 : 0.31) + 0.036 * Math.sin(clock * 1.52)) * rest);
  }
  if (!face && !torso) return;
  const speech = t - (alex ? 2.3 : 4.12);
  const answer = peerTime - (alex ? 4.62 : 3.16);
  const nod = alex
    ? smooth(answer / 0.33) * smooth((0.79 - answer) / 0.46)
    : smooth(answer / 0.18) * smooth((0.5 - answer) / 0.32);
  const listen = smooth((answer + 0.92) / 0.96) * smooth((1.32 - answer) / 0.86);
  const gesture = alex
    ? smooth(speech / 0.51) * smooth((1.76 - speech) / 0.76)
    : smooth(speech / 0.55) * smooth((1.53 - speech) / 0.95);
  const lean = (alex ? 0.054 : 0.076) * listen;
  const turn = (alex ? 0.424 : 0.395) + 0.045 * gesture;
  aim(manager, rig.chest, side * turn * torso * amount, (-0.035 + lean) * torso * amount);
  const incline = alex ? -0.23 : -0.58;
  const pitch = incline + (alex ? 0.125 : 0.09) * nod - 0.65 * lean + 0.045 * gesture;
  const tilt = side * (alex ? -0.062 : 0.095) * listen;
  // A brief glance at the speaker's hand interrupts the fixed profile.
  // Leave time to return to the face before the end of each line.
  const glance = alex
    ? smooth((peerTime - 4.19) / 0.46) * smooth((5.24 - peerTime) / 0.59)
    : smooth((peerTime - 3.24) / 0.42) * smooth((4.08 - peerTime) / 0.42);
  const yaw = 1.413 - turn - 0.052 * listen - (alex ? 0.33 : 0.24) * glance;
  aim(manager, rig.head, side * yaw * face * amount, (pitch + 0.117 * glance) * face * amount, (0.21 + tilt) * face * amount);
  const outside = rig.arms[side > 0 ? 0 : 1];
  const arm = rig.arms[side > 0 ? 1 : 0];
  // The outside hand bears weight through the turn. The speaking
  // hand returns closer to the hip, where seat height has less effect.
  const support = torso * amount * seated;
  const settle = support * (1 - gesture);
  const heightDelta = Math.max(-0.08, Math.min(0.07, height - 0.622));
  if (alex) {
    aim(manager, outside.shoulder, -side * turn * support, 0, -0.035 * side * support);
    aim(manager, outside.elbow, 0, (0.161 - 0.018 * side - 0.037 * listen) * support);
    aim(manager, arm.shoulder, -side * turn * settle, 0, 0.035 * side * settle);
    aim(manager, arm.elbow, 0, (-0.01 + 0.018 * side - 0.037 * listen - 0.78 * heightDelta) * settle);
  } else {
    aim(manager, outside.shoulder, -side * (turn - 0.028 * listen) * support, -0.018 * listen * support);
    aim(manager, outside.elbow, 0, (0.134 + 0.46 * heightDelta - 0.045 * listen) * support);
    aim(manager, arm.shoulder, -side * turn * 0.65 * settle, 0);
    aim(manager, arm.elbow, 0, -(0.04 + 0.075 * listen + 0.54 * heightDelta) * settle);
  }
  if (gesture) {
    aim(manager, arm.shoulder, 0.18 * side * gesture * amount, -0.19 * gesture * amount);
    aim(manager, arm.elbow, 0.12 * side * gesture * amount, -0.27 * gesture * amount);
  }
}

export type SofaPose = { side: number; t: number; peerTime: number; seated: number; height?: number; release: number };

// An order can end a conversation while a resident is still looking
// sideways. Ease out the last additive pose over the continuing base clip.
export function applySofaPose(manager: TransformManager, rig: UpperBody, id: Person, pose: SofaPose, dt: number) {
  'worklet';
  const release = pose.release + dt / (id === 'alex' ? 0.74 : 0.86);
  if (release >= 1) return;
  seatedConversation(manager, rig, id, pose.side, pose.t, pose.peerTime, pose.seated, 1 - smooth(release), pose.height);
  return dt ? { ...pose, release } : pose;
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
    if (targets && 'mugGrip' in targets && targets.mugGrip) return [0.87 * targets.mugGrip[right ? 1 : 0], 0];
    if (item === 'Phone') return [0, 0.52 * contact];
    if (item === 'Broom') return [contact, 0];
    if (item === 'Mug' || item === 'Can') return [0.87 * contact, 0];
    if (item === 'Bowl' || item === 'Ball' || item === 'Loose') return [0.62 * contact, 0];
    return [0.33 * contact, 0];
  }
  const pause = actor.pastime;
  if (right && pause && (pause.action === 'hair' || pause.action === 'cuff'))
    return [0, 0.65 * pause.weight * smooth(actor.relaxed)];
  return [action === 'walk' ? 0.18 + 0.06 * Math.sin(2 * Math.PI * actor.phase + (right ? 0 : Math.PI)) : 0, 0];
}

// The lids and lashes close together. Use the same blink for both outfits
// and ease into the lasting closure on the pillow.
export function eyelids(id: Person, actor: Playback['actors'][Person], trip: Trip) {
  'worklet';
  const job = trip.errand?.night;
  const sleepy = job ? smooth((bedTime(job, actor.elapsed) - 4.85) / 0.4) : 0;
  const t = (actor.clock + (id === 'alex' ? 2.8 : 0.6)) % (id === 'alex' ? 9.3 : 8.67);
  const x = t > 2.4 ? t - (id === 'alex' ? 3.64 : 4.87) : t;
  return Math.max(sleepy, sleepyNod(actor, trip), smooth(x / 0.078) * smooth((0.225 - x) / 0.135));
}

// Keep the order of the four Head targets in household_motion.export.
// The cheek follows the mouth with a small delay. The lower lid follows
// the same weight until a blink takes over the whole lid.
export function facialPose(
  actor: Playback['actors'][Person],
  speaking: boolean,
  invited: boolean,
  asleep: boolean,
  reduced: boolean,
  previous: number[],
  seconds: number,
  invitationTime?: number,
  conversation?: ConversationBeat
) {
  'worklet';
  const clip = actor.clip;
  const contact = clip === 'coffee' || clip === 'eat' || clip === 'bath';
  const rest = asleep || clip === 'lie' || clip === 'wake' || contact;
  const greeting = invited || clip === 'wave' || clip === 'hug';
  const social = greeting || speaking || clip === 'talk' || clip === 'photo' || clip === 'jump';
  // The brow leads the smile, then relaxes. Invitations can begin while
  // a resident is already several seconds into another activity.
  const listening = !speaking && !greeting && !rest && !reduced ? conversation : undefined;
  const beat = actor.elapsed;
  const surprise = 1 - smooth(((invitationTime ?? beat) - 0.21) / 0.66);
  const smile = rest ? 0 : reduced ? 0.2 : greeting ? 0.6 + 0.15 * surprise : social ? 0.48 : 0.2;
  const expression = smile + (listening ? 0.23 * listening.smile - listening.ease * listening.contact : 0);
  const cheek = expression * 0.85;
  // A phrase has unequal syllables and a real pause for lip closure.
  const voice = speaking && conversation ? Math.max(0, conversation.age) : beat;
  const phrase = voice % 1.72;
  const envelope = smooth(phrase / 0.085) * smooth((1.47 - phrase) / 0.115);
  const stress = 0.5 + 0.5 * Math.sin(8.7 * beat);
  const vowel = 0.5 + 0.5 * Math.sin(21 * beat + 0.83 * Math.sin(7 * beat));
  const finish = conversation ? smooth(conversation.remaining / 0.12) : 1;
  const speech = finish * envelope * (0.63 + 0.35 * stress) * smooth(vowel / 0.92);
  const brow = rest || reduced ? 0 : greeting ? 0.2 + 0.34 * surprise :
    speaking ? 0.22 + 0.17 * envelope * stress : social ? 0.24 : 0.1;
  const opening = rest || reduced ? 0 : speaking ? speech : greeting ? 0.54 * surprise : 0;
  const pose = [expression, cheek, brow + 0.27 * (listening?.brow ?? 0), opening];
  if (!previous.length || reduced || rest) return pose;
  for (let i = 0; i < pose.length; i++) {
    const delta = previous[i] - pose[i];
    if (Math.abs(delta) < 0.001) continue;
    const duration = i === 3 ? 0.034 : i === 1 ? 0.144 : i === 2 ? 0.078 : 0.106;
    pose[i] += delta * Math.exp(-Math.max(0, seconds) / duration);
  }
  return pose;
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
