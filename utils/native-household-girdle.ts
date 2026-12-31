import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import { GIRDLE_MUSCLES, stepGirdle, type GirdleState } from '@/utils/household-shoulders';
import { bedPhase, type NightTask } from '@/utils/household-bedtime';
import type { handTargets } from '@/utils/household-props';
import { MUSCLES } from '@/utils/household-anatomy';
import type { ResidentDynamics } from '@/utils/household-dynamics';
import type { householdArms } from '@/utils/native-household-arms';
import type { Vec3 } from '@/utils/native-room-geometry';

type Rig = NonNullable<ReturnType<typeof householdArms>>;
type Arm = Rig['arms'][number];

export function shoulderBones(asset: FilamentAsset, manager: TransformManager, suffix: string, side: number) {
  const clavicle = asset.getFirstEntityByName('Clavicle' + side + suffix);
  const blade = asset.getFirstEntityByName('Scapula' + side + suffix);
  if (!clavicle || !blade) return;
  const sternum = manager.getTransform(clavicle).translation;
  const link = manager.getTransform(blade).translation;
  const length = Math.hypot(...link);
  const axis = link.map((v) => v / length) as Vec3;
  return { clavicle, blade, sternum, link, axis };
}

// At about 78 degrees of recline the mattress carries the upper back.
// The two clips have different timing. During a nap the second half
// uses the wake clip even though the task is still marked as sleep.
export function shoulderSupport(
  job: NightTask | undefined,
  elapsed: number,
  braced: boolean,
  targets?: ReturnType<typeof handTargets>
): boolean | boolean[] {
  'worklet';
  if (braced || (targets && 'bracing' in targets && targets.bracing)) return true;
  if (!job || (job.kind !== 'sleep' && job.kind !== 'wake')) return false;
  const waking = job.kind === 'wake' || (!!job.nap && elapsed >= 8 + job.nap);
  if (bedPhase(job, elapsed) > (waking ? 1.3 : 0.6)) return false;
  if (targets && 'quilt' in targets) return [targets.leftWeight <= 0, targets.weight <= 0];
  return true;
}

// All passes start from the last displayed state. A late IK override replaces
// an earlier gesture on that side without advancing the muscle clock twice.
// Hand follow-through is local to gesture playback and does not
// contribute to muscle command, fatigue or a constrained reach.
type GestureState = GirdleState & {
  wavePhase?: number;
  trail?: number;
  reachAngle?: number;
  reachLag?: number;
  reachHold?: number;
  reachCurl?: number;
  holdRate?: number;
};
export type ShoulderFrame = {
  previous?: GestureState[];
  next: GestureState[];
  seconds: number;
  kg: number[];
  supported: boolean | boolean[];
};

export function shoulderFrame(
  previous: GirdleState[] | undefined,
  seconds: number,
  kg: number[],
  supported: boolean | boolean[]
): ShoulderFrame {
  'worklet';
  return { previous, next: [], seconds, kg, supported };
}

export function driveShoulder(frame: ShoulderFrame, arm: Arm, wrist: Vec3, small: boolean) {
  'worklet';
  const i = arm.side === 1 ? 1 : 0;
  const state = stepGirdle(
    frame.previous?.[i],
    wrist,
    arm.side,
    arm.a + arm.b,
    Math.abs(arm.rest[0]),
    small,
    frame.seconds,
    frame.kg[i],
    typeof frame.supported === 'boolean' ? frame.supported : frame.supported[i]
  );
  frame.next[i] = state;
  return state;
}

const X: Vec3 = [1, 0, 0],
  Y: Vec3 = [0, 1, 0],
  Z: Vec3 = [0, 0, 1];

// The clavicle rolls about its own shaft. The blade angles are measured on
// the thorax. Undo the parent rotation at the AC joint, retaining its travel.
export function poseShoulder(manager: TransformManager, I: Mat4, arm: Arm, state?: GirdleState) {
  'worklet';
  if (!arm.bones) return;
  const { clavicle, blade, sternum, link, axis } = arm.bones;
  if (!state) {
    manager.setTransform(clavicle, I.translate(sternum));
    manager.setTransform(blade, I.translate(link));
    return;
  }
  const [protract, lift, roll, up, tilt, internal] = state.angles;
  const s = arm.side;
  manager.setTransform(
    clavicle,
    I.rotate(-s * roll, axis)
      .rotate(s * lift, Z)
      .rotate(-s * protract, Y)
      .translate(sternum)
  );
  manager.setTransform(
    blade,
    I.rotate(-tilt, X)
      .rotate(s * up, Z)
      .rotate(-s * internal, Y)
      .rotate(s * protract, Y)
      .rotate(-s * lift, Z)
      .rotate(s * roll, axis)
      .translate(link)
  );
}

const shared = [-1, 1].map((side) =>
  GIRDLE_MUSCLES.map((name) => MUSCLES.findIndex((m) => m.id === name + '.' + side))
);

// The shoulder and whole-body representations can both recruit one muscle.
// Share the greater of their two fatigue estimates, never sum the same load.
export function shareShoulderFatigue(body: ResidentDynamics, shoulders: GirdleState[]) {
  'worklet';
  const muscles = body.muscles;
  for (let i = 0; i < 2; i++) {
    const local = shoulders[i];
    for (let k = 0; k < shared[i].length; k++) {
      const j = shared[i][k];
      const tired = j < 0 ? local.fatigue[k] : Math.max(muscles.fatigue[j], local.fatigue[k]);
      muscles.armFatigue = Math.max(muscles.armFatigue, tired);
      if (j < 0) continue;
      muscles.fatigue[j] = local.fatigue[k] = tired;
      muscles.activation[j] = Math.min(muscles.activation[j], 1 - tired);
      local.activation[k] = Math.min(local.activation[k], 1 - tired);
    }
  }
}
