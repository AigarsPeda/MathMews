import type { Entity, TransformManager } from 'react-native-filament';
import clips from '@/constants/household-clips.json';
import type { Person } from '@/utils/household-day';
import { mealTiming, type Playback } from '@/utils/household-motion';
import type { Trip } from '@/utils/household';
import { smooth, type Turn } from '@/utils/household-steps';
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
export function followAction(manager: TransformManager, rig: UpperBody, actor: Playback['actors'][Person]) {
  'worklet';
  const action = actor.clip;
  const t = actor.elapsed;
  if (action === 'throw') {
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
  const mia = id === 'mia';
  const t = actor.clock * (mia ? 1.06 : 0.96) + (mia ? 2.7 : 0);
  const breath = Math.sin(t * 1.63 + 0.28 * Math.sin(t * 0.57));
  const shift = Math.sin(0.82 * t + 0.54 * Math.sin(0.66 * t));
  const notice = smooth(0.78 + 0.68 * Math.sin(1.13 * t + 0.57 * shift));
  const glance = notice * actor.gaze + (1 - notice) * 0.34 * Math.sin(t * 0.62);
  const down = notice * actor.glanceDown + (1 - notice) * (0.18 + 0.08 * Math.cos(t));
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
    const gesture = smooth((Math.sin(t * 0.77) - 0.42) / 0.57);
    const reply = gesture * (0.42 + 0.53 * notice);
    aim(manager, hand.shoulder, 0, w * (0.07 * shift - 0.25 * reply), hand.side * 0.12 * w * gesture);
    aim(manager, hand.elbow, -hand.side * 0.21 * w * gesture, -w * (0.15 + 0.89 * reply));
  }
  const pause = actor.pastime;
  if (pause) {
    const { action, weight, time } = pause;
    const focus = w * weight;
    if (action === 'shoulders') {
      const loosen = Math.sin(1.8 * time) * focus;
      aim(manager, rig.head, 0.18 * loosen, -0.13 * focus, 0.29 * loosen);
      aim(manager, rig.chest, 0.14 * loosen, -0.057 * focus);
      for (const arm of rig.arms) aim(manager, arm.shoulder, 0, 0.25 * arm.side * loosen, 0.17 * arm.side * focus);
    } else {
      aim(manager, rig.head, -glance * 0.61 * focus, (action === 'glasses' ? 0.08 : 0.4 - down) * focus);
      if (action !== 'inspect' && !holding) {
        adjustClothing(manager, rig, mia, action, time, focus);
      }
    }
  }
}

// Let the head lead the next foot, easing back as the trailing foot joins.
export function lookIntoTurn(manager: TransformManager, rig: UpperBody, turn: Turn) {
  'worklet';
  const yaw = Math.sin(Math.PI * Math.pow(turn.t, 0.75)) * turn.angle;
  aim(manager, rig.head, 0.22 * yaw, 0);
  aim(manager, rig.chest, 0.075 * yaw, 0);
}

// A seated exchange overlays the rest clip. The support hands are free
// before the first gesture and return to the lap before either person rises.
export function seatedConversation(manager: TransformManager, rig: UpperBody, id: Person, side: number, t: number) {
  'worklet';
  const face = smooth((t - 2.06) / 0.57) * smooth((5.94 - t) / 0.52);
  if (!face) return;
  const speech = t - (id === 'alex' ? 2.3 : 4.12);
  const answer = t - (id === 'alex' ? 4.74 : 3.28);
  const nod = smooth(answer / 0.24) * smooth((0.55 - answer) / 0.31);
  const gesture = smooth(speech / 0.45) * smooth((1.46 - speech) / 0.65);
  aim(manager, rig.chest, side * 0.23 * face, -0.035 * face);
  aim(manager, rig.head, side * 0.78 * face, -0.46 * face + 0.14 * nod + 0.045 * gesture, 0.21 * face);
  if (gesture) {
    const arm = rig.arms[side > 0 ? 1 : 0];
    aim(manager, arm.shoulder, 0.18 * side * gesture, -0.19 * gesture);
    aim(manager, arm.elbow, 0.12 * side * gesture, -0.27 * gesture);
  }
}
