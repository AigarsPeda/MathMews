/** Tension-only ligament bands for one resident. Sources, sign conventions and
 * what is left out are in docs/art/household-ligaments.md.
 *
 * Every band has one elongation, a weighted sum of joint angles. The same
 * weights (moment arms) turn its tension into joint moments, so a band that
 * spans several axes conserves work. Angles follow utils/household-dynamics.ts:
 * six axial axes, then mirrored limb and individual digit axes. */

import { SIDE_AXES as SIDE, TRUNK_AXES as TRUNK } from '@/utils/household-anatomy';
import { FINGER_BASE, FINGER_LIMITS, FINGER_NAMES } from '@/utils/household-fingers';
const COUNT = TRUNK + 2 * SIDE;
const DEGREE = Math.PI / 180;

// Local axis numbers. The comment gives the positive direction.
const X = 0; // flexion (axial rows)
const Y = 1; // turn
const Z = 2; // side bend, towards side -1
const HIP = 0; // extension
const HIP_TURN = 1; // external rotation
const HIP_OUT = 2; // abduction
const KNEE = 3; // flexion
const ANKLE = 4; // plantarflexion
const FOOT_TURN = 5; // toes outwards
const FOOT_ROLL = 6; // eversion
const ARM = 7; // extension
const ARM_TURN = 8; // external rotation
const ARM_OUT = 9; // abduction
const ELBOW = 10; // flexion
// The palm faces the thigh with the thumb forward, so X is deviation here.
const WRIST_SIDE = 11; // ulnar deviation
const FOREARM = 12; // supination
const WRIST = 13; // extension

/** [local axis, moment arm in mm per rad, angle in degrees of the taut pose]. */
type Span = [axis: number, arm: number, taut: number];
/** [id, stiffness N/mm, toe length mm, ceiling N, ...spans]. */
type Band = [id: string, stiffness: number, toe: number, ceiling: number, ...spans: Span[]];

// Midline structures appear once. Paired bands have an explicit side.
const trunk: Band[] = [
  ['supraspinous', 20, 10, 350, [X, 60, 75]],
  ['interspinous', 15, 8, 250, [X, 45, 75]],
  ['posterior-longitudinal', 60, 3, 300, [X, 12, 75]],
  ['anterior-longitudinal', 90, 5, 450, [X, -45, -32]],
  ...[-1, 1].flatMap((side): Band[] => [
    ['flavum.' + side, 25, 6, 300, [X, 28, 75], [Z, 10 * side, 0]],
    ['facet-capsule.' + side, 100, 4, 350, [Y, 26 * side, 55 * side], [X, 4, 0]],
    ['intertransverse.' + side, 30, 6, 250, [Z, 45 * side, 42 * side]],
    ['iliolumbar.' + side, 60, 4, 350, [Z, 35 * side, 42 * side], [X, 5, 0]],
  ]),
];
const neck: Band[] = [
  ['nuchal', 7, 6, 120, [X, 35, 55]],
  ['interspinous', 7, 5, 90, [X, 25, 55]],
  ['posterior-longitudinal', 20, 2, 120, [X, 6, 55]],
  ['tectorial-membrane', 25, 2, 100, [X, 8, 55]],
  ['anterior-longitudinal', 40, 4, 160, [X, -20, -55]],
  ['anterior-atlanto-occipital-membrane', 25, 3, 100, [X, -14, -55]],
  ...[-1, 1].flatMap((side): Band[] => [
    ['flavum.' + side, 13, 4, 130, [X, 14, 55], [Z, 5 * side, 0]],
    ['alar.' + side, 48, 2, 180, [Y, 12 * side, 70 * side], [Z, 4 * side, 0], [X, 2, 0]],
    ['facet-capsule.' + side, 30, 4, 180, [Y, 14 * side, 70 * side]],
    ['intertransverse.' + side, 25, 4, 100, [Z, 30 * side, 40 * side]],
  ]),
];

const limb: Band[] = [
  // Hip capsule
  ['hip.iliofemoral-medial', 80, 4, 500, [HIP, 38, 35], [HIP_TURN, 5, 0]],
  ['hip.iliofemoral-lateral', 80, 4, 450, [HIP_TURN, 26, 50], [HIP, 12, 0], [HIP_OUT, -10, 0]],
  ['hip.superior-capsule', 70, 4, 350, [HIP_OUT, -30, -35]],
  ['hip.pubofemoral', 60, 4, 300, [HIP_OUT, 34, 56], [HIP_TURN, 10, 0]],
  ['hip.ischiofemoral-superior', 70, 4, 350, [HIP_TURN, -26, -50], [HIP, 5, 0]],
  ['hip.ischiofemoral-inferior', 50, 4, 300, [HIP, -20, -110], [HIP_TURN, -16, -25]],
  ['hip.ligamentum-teres', 30, 3, 150, [HIP, -8, -90], [HIP_TURN, 14, 35], [HIP_OUT, -12, -20]],
  ['hip.anterior-capsule', 40, 4, 250, [HIP_TURN, 20, 50]],
  ['hip.inferior-capsule', 40, 4, 250, [HIP_OUT, 24, 56]],
  ['hip.posteroinferior-capsule', 70, 4, 400, [HIP, -30, -130]],
  // Knee. Rotation, varus, valgus and sliding are not rig axes.
  ['knee.acl-anteromedial', 90, 2, 450, [KNEE, -4, -4]],
  ['knee.acl-posterolateral', 90, 2, 350, [KNEE, -12, -4]],
  ['knee.pcl-anterolateral', 120, 2.5, 600, [KNEE, 14, 150]],
  ['knee.pcl-posteromedial', 60, 2, 250, [KNEE, 6, 150]],
  ['knee.superficial-mcl-anterior', 70, 2, 350, [KNEE, 6, 150]],
  ['knee.superficial-mcl-posterior', 60, 2, 300, [KNEE, -8, -4]],
  ['knee.posterior-oblique', 60, 2, 250, [KNEE, -14, -4]],
  ['knee.fibular-collateral', 60, 2, 300, [KNEE, -10, -4]],
  ['knee.anterolateral', 30, 2, 150, [KNEE, 6, 150]],
  ['knee.oblique-popliteal', 60, 2, 300, [KNEE, -24, -4]],
  ['knee.arcuate', 40, 2, 200, [KNEE, -20, -4]],
  ['knee.posterior-capsule', 80, 2, 400, [KNEE, -26, -4]],
  // Ankle and hindfoot
  ['ankle.anterior-talofibular', 100, 2, 200, [ANKLE, 10, 40], [FOOT_ROLL, -12, -15], [FOOT_TURN, -4, 0]],
  ['ankle.calcaneofibular', 100, 2, 280, [FOOT_ROLL, -20, -30], [ANKLE, -4, 0]],
  ['ankle.posterior-talofibular', 100, 2, 350, [ANKLE, -12, -28], [FOOT_TURN, 6, 0]],
  ['ankle.tibionavicular', 40, 2, 180, [ANKLE, 12, 55], [FOOT_ROLL, 8, 0], [FOOT_TURN, 5, 0]],
  ['ankle.tibiospring', 60, 2, 330, [FOOT_ROLL, 16, 36], [FOOT_TURN, 5, 0]],
  ['ankle.tibiocalcaneal', 60, 2, 160, [FOOT_ROLL, 18, 36]],
  ['ankle.anterior-tibiotalar', 80, 2, 250, [ANKLE, 14, 55], [FOOT_ROLL, 5, 0]],
  ['ankle.posterior-tibiotalar', 120, 2, 400, [ANKLE, -18, -28], [FOOT_ROLL, 4, 0]],
  ['ankle.anterior-tibiofibular', 80, 2, 280, [FOOT_TURN, 14, 32], [ANKLE, -3, 0]],
  ['ankle.posterior-tibiofibular', 80, 2, 280, [ANKLE, -8, -28], [FOOT_TURN, -4, 0]],
  ['ankle.cervical-talocalcaneal', 70, 2, 250, [FOOT_TURN, -12, -32], [FOOT_ROLL, -6, 0]],
  ['ankle.bifurcate', 50, 2, 200, [FOOT_TURN, -11, -32]],
  ['ankle.anterior-capsule', 60, 2, 250, [ANKLE, 18, 55]],
  ['ankle.posterior-capsule', 60, 2, 300, [ANKLE, -24, -28]],
  // Shoulder, taken as one ball joint between chest and upper arm
  ['shoulder.superior-glenohumeral', 30, 4, 120, [ARM_TURN, 14, 90], [ARM_OUT, -10, 0]],
  ['shoulder.middle-glenohumeral', 35, 4, 180, [ARM_TURN, 18, 90], [ARM_OUT, 2, 0]],
  ['shoulder.inferior-glenohumeral-anterior', 45, 5, 250, [ARM_TURN, 16, 60], [ARM_OUT, 12, 110]],
  ['shoulder.inferior-glenohumeral-posterior', 40, 5, 220, [ARM_TURN, -16, -60], [ARM_OUT, 10, 110]],
  ['shoulder.axillary-pouch', 45, 5, 250, [ARM_OUT, 24, 175]],
  ['shoulder.coracohumeral-anterior', 40, 4, 250, [ARM, 24, 60], [ARM_TURN, 6, 0], [ARM_OUT, -5, 0]],
  ['shoulder.coracohumeral-posterior', 40, 4, 250, [ARM_OUT, -26, -42]],
  ['shoulder.anterior-capsule', 40, 4, 200, [ARM, 20, 60]],
  ['shoulder.posterior-capsule', 40, 4, 200, [ARM_TURN, -18, -90], [ARM, -3, 0]],
  ['shoulder.posteroinferior-capsule', 50, 5, 250, [ARM, -22, -168]],
  // Elbow
  ['elbow.ulnar-collateral-anterior-band', 80, 2, 260, [ELBOW, -5, -3]],
  ['elbow.ulnar-collateral-posterior-band', 60, 2, 260, [ELBOW, 8, 152]],
  ['elbow.ulnar-collateral-posterior-bundle', 60, 2, 160, [ELBOW, 14, 152]],
  ['elbow.radial-collateral', 60, 2, 220, [ELBOW, -4, -3]],
  ['elbow.lateral-ulnar-collateral', 60, 2, 220, [ELBOW, 5, 152]],
  ['elbow.anterior-capsule', 60, 2, 250, [ELBOW, -18, -3]],
  ['elbow.posterior-capsule', 50, 2, 250, [ELBOW, 16, 152]],
  // Forearm rotation
  ['forearm.dorsal-radioulnar', 40, 2, 120, [FOREARM, -8, -90]],
  ['forearm.palmar-radioulnar', 40, 2, 120, [FOREARM, 8, 90]],
  ['forearm.interosseous-central-band', 50, 2, 250, [FOREARM, -7, -90]],
  ['forearm.oblique-cord', 30, 2, 100, [FOREARM, 7, 90]],
  ['forearm.quadrate-posterior', 30, 2, 80, [FOREARM, -6, -90]],
  ['forearm.quadrate-anterior', 30, 2, 80, [FOREARM, 6, 90]],
  // Wrist
  ['wrist.radial-collateral', 40, 2, 120, [WRIST_SIDE, 14, 38]],
  ['wrist.ulnar-collateral', 40, 2, 120, [WRIST_SIDE, -14, -38]],
  ['wrist.radioscaphocapitate', 24, 2, 140, [WRIST, 12, 78], [WRIST_SIDE, 2, 0]],
  ['wrist.long-radiolunate', 21, 2, 110, [WRIST, 11, 78], [WRIST_SIDE, 1, 0]],
  ['wrist.short-radiolunate', 21, 2, 110, [WRIST, 10, 78]],
  ['wrist.ulnolunate', 18, 2, 100, [WRIST, 9, 78], [WRIST_SIDE, -1, 0]],
  ['wrist.ulnotriquetral', 18, 2, 100, [WRIST, 8, 78], [WRIST_SIDE, -2, 0]],
  ['wrist.dorsal-radiocarpal', 40, 2, 140, [WRIST, -13, -78], [WRIST_SIDE, -2, 0]],
  ['wrist.dorsal-intercarpal', 35, 2, 120, [WRIST, -11, -78]],
  // Volar restraint in extension, paired collateral bands in flexion.
  // CMC is an opposition coordinate with a separate capsular restraint.
  ...FINGER_LIMITS.flatMap(([low, high, capacity], i): Band[] => {
    const axis = FINGER_BASE + i;
    const id = FINGER_NAMES[i].replace(/([a-z])([A-Z])/, '$1.$2').toLowerCase();
    const r = [5, 4, 3][i % 3];
    // Choose toe and ceiling relative to joint capacity so the much
    // smaller distal hinges don't inherit a whole hand's resistance.
    const toe = r * 0.125;
    const peak = (capacity * 340) / r;
    const stiffness = (capacity * 100) / (r * toe);
    const cmc = id === 'thumb.cmc';
    return [
      [id + (cmc ? '-dorsoradial' : '-volar-plate'), stiffness, toe, peak, [axis, -r, low]],
      [id + (cmc ? '-anterior-oblique' : '-radial-collateral'), stiffness / 2, toe, peak / 2, [axis, r, high]],
      [id + (cmc ? '-posterior-oblique' : '-ulnar-collateral'), stiffness / 2, toe, peak / 2, [axis, r, high]],
    ];
  }),
];

export type Ligament = {
  /** Region and structure. Suffix .-1 or .1 is the side used by the rig. */
  id: string;
  /** -1, 1 or 0 on the midline. */
  side: number;
  /** [index into the resident axes, signed moment arm in m for the larger resident]. */
  arms: [number, number][];
  /** Elongation at which the band starts to pull, mm. */
  slack: number;
  stiffness: number;
  toe: number;
  ceiling: number;
};

function build(band: Band, prefix: string, suffix: string, side: number, offset: number): Ligament {
  const [id, stiffness, toe, ceiling, ...spans] = band;
  const taut = spans.reduce((sum, [, arm, angle]) => sum + arm * angle * DEGREE, 0);
  return {
    id: prefix + id + suffix,
    side,
    arms: spans.map(([axis, arm]) => [axis + offset, arm / 1000]),
    slack: taut - toe,
    stiffness,
    toe,
    ceiling,
  };
}
const ownSide = (id: string) => (id.endsWith('.-1') ? -1 : id.endsWith('.1') ? 1 : 0);

/** Same order as `tensions`. */
export const LIGAMENTS: Ligament[] = [
  ...trunk.map((band) => build(band, 'trunk.', '', ownSide(band[0]), 0)),
  ...neck.map((band) => build(band, 'neck.', '', ownSide(band[0]), 3)),
  ...[-1, 1].flatMap((side, i) => limb.map((band) => build(band, '', '.' + side, side, TRUNK + SIDE * i))),
];

// Numbers only, so the worklet does not copy names to the UI runtime.
// [slack, stiffness, toe, ceiling, axis, arm (mm), axis, arm, axis, arm].
// Unused spans have a zero arm.
const rows = LIGAMENTS.map(({ slack, stiffness, toe, ceiling, arms }) => {
  const row = [slack, stiffness, toe, ceiling];
  for (let i = 0; i < 3; i++) row.push(arms[i]?.[0] ?? 0, (arms[i]?.[1] ?? 0) * 1000);
  return row;
});
// Mia is shorter with thinner bands. Moments scale by about 0.73.
const LENGTH = 0.92;
const STIFFNESS = 0.87;

/** Restoring moment (Nm) on each axis and tension (N) in each band. Stateless,
 * so the result does not depend on the frame rate. */
export function ligamentResponse(
  angles: number[],
  velocity: number[],
  small: boolean,
  bandScale?: number[]
): { moments: number[]; tensions: number[] } {
  'worklet';
  const q: number[] = [];
  const v: number[] = [];
  const moments: number[] = [];
  const tensions: number[] = [];
  for (let i = 0; i < COUNT; i++) {
    const a = angles[i],
      b = velocity[i];
    q.push(Number.isFinite(a) ? Math.max(-4, Math.min(4, a)) : 0);
    v.push(Number.isFinite(b) ? Math.max(-18, Math.min(18, b)) : 0);
    moments.push(0);
  }
  const length = small ? LENGTH : 1;
  const strength = small ? LENGTH * STIFFNESS : 1;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    // Millimetres at full size. A smaller body stretches in proportion.
    const stretch = r[5] * q[r[4]] + r[7] * q[r[6]] + r[9] * q[r[8]] - r[0];
    if (stretch <= 0) {
      tensions.push(0);
      continue;
    }
    // Quadratic toe, then linear. The ceiling is approached smoothly.
    const toe = r[2];
    const elastic = r[1] * (stretch < toe ? (stretch * stretch) / (2 * toe) : stretch - toe / 2);
    const rate = r[5] * v[r[4]] + r[7] * v[r[6]] + r[9] * v[r[8]];
    const factor = Math.min(1, Math.max(0, bandScale?.[i] ?? 1));
    const tension = factor * strength * r[3] * Math.tanh(elastic / r[3]) * (1 + 0.15 * Math.tanh(rate / 100));
    tensions.push(tension);
    const pull = (tension * length) / 1000;
    moments[r[4]] -= pull * r[5];
    moments[r[6]] -= pull * r[7];
    moments[r[8]] -= pull * r[9];
  }
  return { moments, tensions };
}
