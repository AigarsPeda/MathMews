import gaits from '@/constants/household-gaits.json';
import type { ConversationBeat } from '@/utils/household-conversation';
import type { Person } from '@/utils/household-day';
import type { Entity, FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import type { Playback } from '@/utils/household-motion';
import { smooth, turnDuration } from '@/utils/household-steps';
import {
  stepVertebrae,
  TRUNK_JOINTS,
  vertebralSpan,
  type VertebralInput,
  type VertebralState,
} from '@/utils/household-vertebrae';
import type { Vec3 } from '@/utils/native-room-geometry';

type Actor = Playback['actors']['alex'];
type Joint = { entity: Entity; rest: Vec3 };

// The original chest and skull remain endpoint controls. Bind once, before
// playback, so an outfit with a legacy skeleton still uses its authored pose.
export function householdPosture(asset: FilamentAsset, manager: TransformManager, suffix: string) {
  function joint(name: string): Joint | undefined {
    const entity = asset.getFirstEntityByName(name + suffix);
    return entity && { entity, rest: manager.getTransform(entity).translation };
  }
  const lumbar = joint('Lumbar');
  const thorax = joint('Thoracic');
  const cervical = joint('Cervical');
  const atlas = joint('Atlas');
  const left = joint('Eye-1');
  const right = joint('Eye1');
  const head = joint('Head');
  const chest = joint('Chest');
  const a = joint('Thigh-1');
  const b = joint('Thigh1');
  return lumbar && thorax && cervical && atlas && left && right && head && chest && a && b
    ? { lumbar, thorax, cervical, atlas, left, right, head, chest, a, b }
    : undefined;
}

type Spine = NonNullable<ReturnType<typeof householdPosture>>;

function limit(x: number, max: number) {
  'worklet';
  return Math.max(-max, Math.min(max, x));
}

// Yaw about +Y, then pitch about local +X (positive looks down),
// then roll about local +Z. Extract and reconstruct in the same order.
function orient(identity: Mat4, at: Vec3, yaw: number, pitch: number, roll: number) {
  'worklet';
  return identity.rotate(roll, [0, 0, 1]).rotate(pitch, [1, 0, 0]).rotate(yaw, [0, 1, 0]).translate(at);
}

export function neckAngles(m: number[]): Vec3 {
  'worklet';
  const yaw = Math.atan2(m[8], m[10]);
  const pitch = Math.atan2(-m[9], Math.hypot(m[8], m[10]));
  const roll = Math.atan2(m[1], m[5]);
  return [limit(yaw, 1.22), limit(pitch, 0.96), limit(roll, 0.7)];
}

// Skin controls sit at L3, T7, the collar and C2. Shares of the end-to-end
// rotation, [flexion, turn, side], approved for the unloaded pose. The first
// two are measured from the chest down, the last two from the chest up.
const L3 = 3;
const T7 = 11;
const C2 = 23;
const shares = [
  [0.22, 0.52, 0.31],
  [0.0924, 0.1976, 0.124],
  [0.32, 0.32, 0.36],
  [0.39, 0.53, 0.4],
];
const none: Vec3 = [0, 0, 0];
const small: Vec3 = [0.01, 0.01, 0.01];
// Upright trunk, then a level skull, so that no weight bends the chain.
const settledTrunk = stepVertebrae(undefined, { trunk: small, neck: none, lean: [0, 0] }, false, 0).angles;
const settledNeck = stepVertebrae(undefined, { trunk: none, neck: small, lean: [-0.01, -0.01] }, false, 0).angles;
// The shirt and neck skins follow only part of the bone rotation.
const skin = [
  vertebralSpan(settledTrunk, L3, TRUNK_JOINTS),
  vertebralSpan(settledTrunk, T7, TRUNK_JOINTS),
  vertebralSpan(settledNeck, TRUNK_JOINTS, C2),
  vertebralSpan(settledNeck, C2, C2 + 1),
].map((span, i) => span.map((angle, axis) => (shares[i][axis] * 0.01) / angle));

/** Joint state carried between frames, with optional loads for this frame. */
export type SpineChain = {
  previous?: VertebralState;
  seconds: number;
  small: boolean;
  loads?: Pick<VertebralInput, 'hands' | 'moments' | 'strength' | 'muscleScale' | 'bandScale' | 'fatigue'>;
};

// Sample the final leg sockets, including the contact and balance passes.
// The shirt is authored in the moving chest frame. Rotate its lower rings
// back toward the pelvis, then unwind progressively up to the shoulder seam.
// Without `chain` the joints settle at once. Store the returned state as
// `chain.previous` to give them their own timing.
export function articulateSpine(
  manager: TransformManager,
  identity: Mat4,
  rig: Spine,
  chain?: SpineChain
): VertebralState {
  'worklet';
  const l = manager.getTransform(rig.a.entity).translation;
  const r = manager.getTransform(rig.b.entity).translation;
  const chest = manager.getTransform(rig.chest.entity).data;
  const yaw = limit(Math.atan2(l[2] - r[2], r[0] - l[0]) - Math.atan2(chest[8], chest[10]), 0.35);
  const roll = limit(Math.atan2(r[1] - l[1], r[0] - l[0]) - Math.atan2(chest[1], chest[5]), 0.2);
  const pitch = Math.atan2(-chest[9], Math.hypot(chest[8], chest[10]));
  // The lying pose rotates the entire torso onto the bed. The pelvis
  // controls then describe leg placement, not spinal torsion.
  const upright = 1 - smooth((Math.abs(pitch) - 0.35) / 0.64);
  const skull = manager.getTransform(rig.head.entity);
  const [turn, nod, tilt] = neckAngles(skull.data);
  const p = skull.translation;
  if (Math.abs(turn) === 1.22 || Math.abs(nod) === 0.96 || Math.abs(tilt) === 0.7) {
    manager.setTransform(rig.head.entity, orient(identity, p, turn, nod, tilt));
  }
  const trunk: Vec3 = [limit(pitch, 0.23) * upright, -yaw * upright, -roll * upright];
  const neck: Vec3 = [nod, turn, tilt];
  const state =
    chain?.previous && chain.seconds === 0
      ? chain.previous
      : stepVertebrae(
          chain?.previous,
          {
            trunk,
            neck,
            // A bed carries the weight of a lying body.
            lean: [pitch * upright, Math.atan2(chest[1], chest[5]) * upright],
            ...chain?.loads,
          },
          chain?.small ?? false,
          chain?.seconds ?? 0
        );
  const spans = [
    vertebralSpan(state.angles, L3, TRUNK_JOINTS),
    vertebralSpan(state.angles, T7, TRUNK_JOINTS),
    vertebralSpan(state.angles, TRUNK_JOINTS, C2),
    vertebralSpan(state.angles, C2, C2 + 1),
  ];
  // Keep each skin control within 3 degrees of the approved garment pose.
  const [low, mid, collar, axis] = spans.map((span, i) =>
    span.map((angle, a) => {
      const usual = shares[i][a] * (i < 2 ? trunk : neck)[a];
      return usual + limit(skin[i][a] * angle - usual, 0.052);
    })
  );
  manager.setTransform(rig.lumbar.entity, orient(identity, rig.lumbar.rest, -low[1], -low[0], -low[2]));
  manager.setTransform(
    rig.thorax.entity,
    orient(identity, rig.thorax.rest, low[1] - mid[1], low[0] - mid[0], low[2] - mid[2])
  );

  // The low cervical joints carry more flexion than twist. C1–C2
  // supplies the larger share of yaw. Aim the lower segment along the
  // changing collar-to-skull axis without displacing the mouth target.
  const base = rig.cervical.rest;
  const lean = limit(Math.atan2(p[2] - rig.head.rest[2], p[1] - base[1]), 0.29);
  const bend = collar[0] + 0.56 * lean;
  const side = collar[2] + 0.06 * turn;
  manager.setTransform(rig.cervical.entity, orient(identity, base, collar[1], bend, side));
  manager.setTransform(
    rig.atlas.entity,
    orient(identity, rig.atlas.rest, axis[1], axis[0] - 0.4 * lean, axis[2] - 0.1 * turn)
  );
  return state;
}

// Capture both partners before updating either actor. The previous
// rendered frame includes leaning, seat height and the live neck pose.
export function eyeCentre(manager: TransformManager, rig: Spine): Vec3 {
  'worklet';
  const m = manager.getWorldTransform(rig.head.entity).data;
  const [, y, z] = rig.left.rest;
  return [m[12] + y*m[4] + z*m[8], m[13] + y*m[5] + z*m[9], m[14] + y*m[6] + z*m[10]];
}

export function partnerGaze(
  manager: TransformManager,
  rig: Spine,
  peer: Person,
  position: Vec3,
  rise: number,
  beat: ConversationBeat,
  eyes?: Vec3
) {
  'worklet';
  const m = manager.getWorldTransform(rig.head.entity).data;
  const height = position[1] + rise + gaits.head[peer].eyes * gaits.unit;
  // A cut, first frame or a culled actor has no usable previous pose.
  const live = eyes && Math.hypot(eyes[0]-position[0], eyes[1]-height, eyes[2]-position[2]) < 0.26;
  const x = (live ? eyes[0] : position[0]) - m[12];
  const y = (live ? eyes[1] : height) - m[13];
  const z = (live ? eyes[2] : position[2]) - m[14];
  // Project onto the three skull axes, removing the shared model scale.
  const scale = Math.hypot(m[0], m[1], m[2]);
  const right = x * m[0] + y * m[1] + z * m[2];
  const up = x * m[4] + y * m[5] + z * m[6] - scale * scale * rig.left.rest[1];
  const forward = x * m[8] + y * m[9] + z * m[10] - scale * scale * rig.left.rest[2];
  if (forward <= 0) return;
  return {
    weight: beat.contact * smooth(forward / (0.25 * scale)),
    yaw: Math.atan2(right, forward) + beat.aside,
    pitch: Math.atan2(-up, Math.hypot(right, forward)) + beat.down,
  };
}

export function eyeDirection(
  actor: Actor, previous: number[], seconds: number, partner?: ReturnType<typeof partnerGaze>
): number[] {
  'worklet';
  const { focus, turn, clip } = actor;
  const walking = clip === 'walk' || clip === 'carry';
  const look = walking ? smooth((1.85 - focus.age) / 0.58) : smooth(actor.relaxed);
  const track = focus.index >= 0 ? look : 0;
  let yaw = track * (0.46 * focus.eyeYaw - 0.33 * focus.gaze);
  let pitch = track * (0.48 * focus.eyePitch - 0.31 * focus.down);
  if (turn) {
    const secondsIn = turn.t * turnDuration(turn.angle);
    const acquire = smooth(secondsIn / 0.07);
    // Acquire the new bearing, then recenter as head and trunk catch up.
    yaw =
      0.23 * (turn.preview ?? 0) * (1 - acquire) +
      limit(turn.angle * 0.38, 0.25) * acquire * smooth((0.58 - turn.t) / 0.47);
    pitch *= 1 - acquire;
  } else if (walking) {
    const curve = limit(actor.preview + actor.bend, 1);
    yaw = yaw * (1 - Math.abs(curve)) + 0.22 * curve;
  } else if (!actor.relaxed && (clip === 'read' || clip === 'sketch' || clip === 'work')) {
    pitch = 0.15;
  }
  if (partner && !turn && !walking) {
    yaw += (limit(partner.yaw, 0.25) - yaw) * partner.weight;
    pitch += (limit(partner.pitch, 0.17) - pitch) * partner.weight;
  }
  const weight = 1 - Math.exp(-Math.max(0, seconds) / 0.035);
  const x = previous[0] ?? 0,
    y = previous[1] ?? 0;
  return [x + weight * (limit(yaw, 0.25) - x), y + weight * (limit(pitch, 0.17) - y)];
}

export function aimEyes(manager: TransformManager, identity: Mat4, rig: Spine, gaze: number[], blink: number) {
  'worklet';
  // During a blink the corneas retract along the neutral axis. Keep the
  // iris behind the lid and the eyelashes fixed to the skull.
  const open = 1 - smooth(blink);
  const rotation = identity.rotate(open * gaze[1], [1, 0, 0]).rotate(open * gaze[0], [0, 1, 0]);
  manager.setTransform(rig.left.entity, rotation.translate(rig.left.rest));
  manager.setTransform(rig.right.entity, rotation.translate(rig.right.rest));
}
