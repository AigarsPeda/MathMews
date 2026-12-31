// Named contractile paths on the joints the apartment can actually move.
// See docs/art/household-anatomy.md for provenance, axis signs and omissions.
// Each row holds peak force (N), optimal fibre and slack tendon lengths (mm),
// then pairs of axis and signed moment arm (mm). A positive arm shortens
// the muscle with increasing angle. A path has ONE state across all joints.
import { FINGER_BASE, FINGER_LIMITS } from '@/utils/household-fingers';
export const SIDE_AXES = FINGER_BASE + FINGER_LIMITS.length;
export const TRUNK_AXES = 6;
const back = 0,
  twist = 1,
  lean = 2,
  nod = 3,
  turn = 4,
  tilt = 5;
const hip = 6,
  rotate = 7,
  abduct = 8,
  knee = 9,
  ankle = 10,
  toeOut = 11,
  evert = 12;
const shoulder = 13,
  spin = 14,
  raise = 15,
  elbow = 16,
  ulnar = 17,
  supinate = 18,
  extend = 19,
  index = TRUNK_AXES + FINGER_BASE,
  little = index + 9,
  thumb = index + 12;
type Path = [string, number, number, number, ...number[]];

// The first 40 leg paths use rounded OpenSim Rajagopal2016 parameters.
// Arms on our stylised rig are estimated, including the heel and toe levers.
const leg: Path[] = [
  ['adductor brevis', 626, 103, 36, abduct, -35, hip, -13],
  ['adductor longus', 917, 108, 132, abduct, -43, hip, -18, rotate, 8],
  ['adductor magnus distal', 597, 177, 87, abduct, -57, hip, 21],
  ['adductor magnus ischial', 597, 156, 216, abduct, -27, hip, 48],
  ['adductor magnus middle', 597, 138, 47, abduct, -49, hip, 16],
  ['adductor magnus proximal', 597, 106, 40, abduct, -34, hip, 9],
  ['biceps femoris long head', 1313, 98, 325, hip, 48, knee, 32, rotate, 9],
  ['biceps femoris short head', 557, 110, 106, knee, 29],
  ['extensor digitorum longus', 604, 69, 369, ankle, -30, evert, 10, toeOut, 10],
  ['extensor hallucis longus', 286, 75, 327, ankle, -32, evert, -6],
  ['flexor digitorum longus', 423, 45, 379, ankle, 22, evert, -14, toeOut, -13],
  ['flexor hallucis longus', 908, 53, 354, ankle, 24, evert, -10, toeOut, -6],
  ['gastrocnemius lateral', 1575, 59, 376, ankle, 46, knee, 18, evert, 3],
  ['gastrocnemius medial', 3116, 51, 399, ankle, 49, knee, 20, evert, -4],
  ['gluteus maximus superior', 984, 147, 49, hip, 51, abduct, 24, rotate, 26],
  ['gluteus maximus middle', 1406, 157, 68, hip, 59, rotate, 31],
  ['gluteus maximus inferior', 948, 167, 70, hip, 63, abduct, -12, rotate, 23],
  ['gluteus medius anterior', 1094, 73, 56, abduct, 52, hip, -14, rotate, -22],
  ['gluteus medius middle', 765, 73, 65, abduct, 56, rotate, -4],
  ['gluteus medius posterior', 871, 73, 45, abduct, 44, hip, 23, rotate, 15],
  ['gluteus minimus anterior', 374, 68, 16, abduct, 39, hip, -15, rotate, -25],
  ['gluteus minimus middle', 395, 56, 26, abduct, 42, rotate, -15],
  ['gluteus minimus posterior', 447, 38, 51, abduct, 33, hip, 10, rotate, 5],
  ['gracilis', 281, 228, 172, abduct, -47, knee, 24],
  ['iliacus', 1021, 107, 96, hip, -42, rotate, 6],
  ['fibularis brevis', 521, 45, 148, ankle, 17, evert, 22, toeOut, 14],
  ['fibularis longus', 1115, 51, 332, ankle, 22, evert, 24, toeOut, 18],
  ['piriformis', 1030, 26, 115, rotate, 25, abduct, 18, hip, 14],
  ['psoas major', 1427, 117, 100, hip, -46, back, 15, lean, -20],
  ['rectus femoris', 2192, 76, 449, hip, -32, knee, -41],
  ['sartorius', 249, 403, 124, hip, -40, knee, 27, abduct, 32, rotate, 15],
  ['semimembranosus', 2201, 69, 348, hip, 52, knee, 31, rotate, -8],
  ['semitendinosus', 591, 193, 247, hip, 48, knee, 36, rotate, -12],
  ['soleus', 6195, 44, 277, ankle, 49],
  ['tensor fasciae latae', 411, 95, 450, hip, -34, abduct, 39, rotate, -24],
  ['tibialis anterior', 1228, 68, 241, ankle, -37, evert, -21, toeOut, -13],
  ['tibialis posterior', 1730, 38, 281, ankle, 22, evert, -25, toeOut, -16],
  ['vastus intermedius', 1697, 99, 202, knee, -43],
  ['vastus lateralis', 5149, 99, 221, knee, -44],
  ['vastus medialis', 2748, 97, 200, knee, -41],
  ['pectineus', 330, 90, 42, abduct, -32, hip, -26],
  ['gemellus superior', 90, 35, 20, rotate, 22, abduct, 6],
  ['gemellus inferior', 105, 38, 19, rotate, 24, abduct, 4],
  ['obturator internus', 310, 72, 44, rotate, 30, abduct, 12],
  ['obturator externus', 280, 65, 35, rotate, 21, abduct, -12],
  ['quadratus femoris', 320, 61, 23, rotate, 27, abduct, -18, hip, 14],
  ['popliteus', 210, 44, 34, knee, 14],
  ['fibularis tertius', 130, 61, 162, ankle, -24, evert, 13, toeOut, 8],
];

const arm: Path[] = [
  // OpenSim Arm26, see attribution in the study.
  ['triceps brachii long head', 799, 134, 143, elbow, -24, shoulder, 21, raise, -10],
  ['triceps brachii lateral head', 624, 114, 98, elbow, -22],
  ['triceps brachii medial head', 624, 114, 91, elbow, -20],
  ['biceps brachii long head', 624, 116, 272, elbow, 38, shoulder, -16, supinate, 13],
  ['biceps brachii short head', 436, 132, 192, elbow, 36, shoulder, -19, supinate, 12],
  ['brachialis', 987, 86, 54, elbow, 28],
  ['deltoid anterior', 950, 115, 56, shoulder, -37, raise, 21, spin, -13],
  ['deltoid middle', 1180, 103, 50, raise, 39, shoulder, -5],
  ['deltoid posterior', 850, 124, 52, shoulder, 31, spin, 18, raise, 19],
  ['pectoralis major clavicular', 710, 133, 66, shoulder, -34, raise, -21, spin, -15],
  ['pectoralis major sternocostal', 1060, 156, 71, raise, -41, spin, -25, shoulder, -9],
  ['pectoralis minor', 265, 107, 27, shoulder, -12, raise, -10],
  ['subclavius', 84, 66, 18, raise, -6],
  ['latissimus dorsi', 1230, 242, 86, shoulder, 41, raise, -36, spin, -27, back, -18, twist, 11],
  ['coracobrachialis', 260, 105, 68, shoulder, -26, raise, -21],
  ['teres major', 440, 118, 53, shoulder, 28, spin, -21, raise, -26],
  ['teres minor', 265, 80, 40, spin, 22, shoulder, 13],
  ['supraspinatus', 455, 72, 42, raise, 25, spin, 3],
  ['infraspinatus', 820, 93, 42, spin, 26, shoulder, 7],
  ['subscapularis', 1020, 91, 46, spin, -26, raise, -7],
  ['serratus anterior superior', 240, 115, 28, shoulder, -9, raise, 6, twist, -12],
  ['serratus anterior inferior', 540, 165, 44, raise, 17, shoulder, -12, twist, -16],
  ['trapezius superior', 390, 111, 55, raise, 14, nod, -19, turn, -28, tilt, -24],
  ['trapezius middle', 340, 158, 43, shoulder, 13, twist, 10],
  ['trapezius inferior', 430, 189, 39, raise, 11, shoulder, 9, back, -13],
  ['rhomboid major', 280, 128, 19, shoulder, 11, raise, -9, twist, 11],
  ['rhomboid minor', 155, 79, 22, shoulder, 9, raise, -4, turn, 5],
  ['levator scapulae', 265, 119, 35, raise, 7, nod, -17, tilt, -26, turn, 15],
  ['brachioradialis', 315, 156, 112, elbow, 49],
  ['anconeus', 117, 38, 12, elbow, -18],
  ['pronator teres', 275, 67, 82, supinate, -17, elbow, 13],
  ['pronator quadratus', 220, 36, 16, supinate, -14],
  ['supinator', 255, 44, 24, supinate, 16],
  // OpenSim WristModel, pre-surgery ECU. Thumb axes are CMC, MCP and IP.
  ['flexor carpi radialis', 60, 63, 219, extend, -15, ulnar, -11],
  ['flexor carpi ulnaris', 103, 51, 242, extend, -16, ulnar, 16],
  ['extensor carpi ulnaris', 117, 62, 231, extend, 10, ulnar, 17],
  ['extensor digiti minimi', 29, 68, 347, extend, 8, little, -7, little + 1, -4, little + 2, -3],
  ['extensor carpi radialis brevis', 123, 59, 221, extend, 15, ulnar, -8],
  ['extensor carpi radialis longus', 66, 94, 203, extend, 12, ulnar, -14, elbow, 7],
  ['flexor pollicis longus', 62, 55, 199, extend, -11, thumb + 1, 10, thumb + 2, 8],
  ['abductor pollicis longus', 58, 71, 125, ulnar, -18, thumb, -6],
  ['extensor pollicis brevis', 14, 68, 110, extend, 5, thumb, -4, thumb + 1, -7],
  ['extensor pollicis longus', 44, 54, 220, extend, 9, thumb + 1, -8, thumb + 2, -6],
  ['extensor indicis', 25, 59, 248, extend, 10, index, -8, index + 1, -5, index + 2, -3],
  ['palmaris longus', 21, 64, 236, extend, -13],
  ['abductor pollicis brevis', 54, 38, 14, thumb, -4],
  ['flexor pollicis brevis', 75, 41, 16, thumb + 1, 8],
  ['opponens pollicis', 67, 36, 13, thumb, 9],
  ['adductor pollicis oblique', 88, 40, 18, thumb, 7, thumb + 1, 4],
  ['adductor pollicis transverse', 83, 35, 16, thumb, 6],
  ['abductor digiti minimi', 45, 47, 23, little, 3],
  ['flexor digiti minimi brevis', 38, 35, 18, little, 6],
  ['opponens digiti minimi', 39, 38, 16, little, 5],
];
const fingers = ['index', 'middle', 'ring', 'little'];
for (let i = 0; i < 4; i++) {
  const name = fingers[i];
  const mcp = index + 3 * i,
    pip = mcp + 1,
    dip = mcp + 2;
  // Approximate central moment arms within Franko et al. (2011) ranges.
  // FDS terminates on the middle phalanx. FDP continues to the distal one.
  arm.push(
    [
      'flexor digitorum superficialis ' + name,
      [51, 76, 48, 12][i],
      [84, 75, 74, 52][i],
      [338, 354, 354, 343][i],
      extend,
      -12,
      mcp,
      15,
      pip,
      8,
    ],
    [
      'flexor digitorum profundus ' + name,
      [53, 67, 52, 66][i],
      [75, 84, 80, 75][i],
      [322, 320, 314, 304][i],
      extend,
      -10,
      mcp,
      14,
      pip,
      10,
      dip,
      7.8,
    ],
    [
      'extensor digitorum ' + name,
      [23, 46, 39, 18][i],
      [70, 72, 63, 65][i],
      [385, 390, 390, 350][i],
      extend,
      11,
      mcp,
      -9,
      pip,
      -5,
      dip,
      -4,
    ],
    ['lumbrical ' + name, 22 + 2 * i, 44 - i, 26, mcp, 4, pip, -3, dip, -2],
    ['dorsal interosseous ' + (i + 1), 52 - i * 4, 34 + i, 22, mcp, 4.5, pip, -3, dip, -2]
  );
  if (i !== 1) arm.push(['palmar interosseous ' + name, 39 + i * 2, 36 - i, 18, mcp, 4, pip, -3, dip, -2]);
}

const trunk: Path[] = [
  ['rectus abdominis', 730, 264, 75, back, 91],
  ['external oblique', 706, 203, 62, back, 50, twist, -79, lean, -52],
  ['internal oblique', 645, 151, 73, back, 39, twist, 73, lean, -55],
  ['transversus abdominis', 325, 162, 63, twist, 15, back, 7],
  ['quadratus lumborum', 432, 107, 38, lean, -76, back, -29],
  ['iliocostalis lumborum', 650, 143, 89, back, -61, lean, -58],
  ['iliocostalis thoracis', 332, 148, 92, back, -44, lean, -41],
  ['iliocostalis cervicis', 110, 72, 47, nod, -21, tilt, -24],
  ['longissimus thoracis', 871, 141, 83, back, -64, lean, -38, twist, 15],
  ['longissimus cervicis', 167, 88, 45, nod, -30, tilt, -22],
  ['longissimus capitis', 144, 92, 54, nod, -27, turn, 14, tilt, -21],
  ['spinalis thoracis', 210, 114, 69, back, -47, lean, -13],
  ['spinalis cervicis', 76, 59, 31, nod, -27, tilt, -9],
  ['semispinalis thoracis', 222, 128, 67, back, -45, twist, -19],
  ['semispinalis cervicis', 216, 95, 46, nod, -26, turn, -11],
  ['semispinalis capitis', 290, 113, 55, nod, -41, turn, -12, tilt, -14],
  ['multifidus lumbar', 538, 82, 41, back, -42, twist, -17, lean, -19],
  ['multifidus thoracic', 230, 68, 31, back, -28, twist, -15],
  ['multifidus cervical', 138, 53, 21, nod, -23, turn, -11],
  ['splenius capitis', 310, 105, 41, nod, -39, turn, 23, tilt, -23],
  ['splenius cervicis', 144, 103, 43, nod, -29, turn, 18, tilt, -18],
  ['sternocleidomastoid sternal', 212, 149, 49, nod, 31, turn, -24, tilt, -37],
  ['sternocleidomastoid clavicular', 182, 135, 40, nod, 24, turn, -17, tilt, -41],
  ['longus colli', 126, 77, 21, nod, 20, tilt, -9],
  ['longus capitis', 97, 82, 27, nod, 27, tilt, -14],
  ['anterior scalene', 136, 91, 25, nod, 22, tilt, -28],
  ['middle scalene', 182, 99, 33, nod, 8, tilt, -32],
  ['posterior scalene', 96, 83, 23, nod, -9, tilt, -31],
  ['rectus capitis anterior', 42, 31, 14, nod, 17],
  ['rectus capitis lateralis', 51, 28, 10, tilt, -16],
  ['rectus capitis posterior major', 80, 48, 19, nod, -24, turn, 14],
  ['rectus capitis posterior minor', 48, 32, 16, nod, -18, tilt, -4],
  ['obliquus capitis superior', 54, 41, 18, nod, -16, tilt, -13],
  ['obliquus capitis inferior', 65, 38, 11, turn, 21],
];

export const MUSCLES = [-1, 1].flatMap((side, index) =>
  [...leg, ...arm, ...trunk].map(([name, force, fibre, tendon, ...levers]) => {
    const axes: number[] = [],
      arms: number[] = [];
    for (let k = 0; k < levers.length; k += 2) {
      const j = levers[k];
      const mirror = j === twist || j === lean || j === turn || j === tilt;
      axes.push(j < TRUNK_AXES ? j : j + index * SIDE_AXES);
      arms.push(levers[k + 1] * (mirror ? side : 1) * 0.001);
    }
    return { id: name + '.' + side, side, force, fibre: fibre * 0.001, tendon: tendon * 0.001, axes, arms };
  })
);
