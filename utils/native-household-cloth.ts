import type { FilamentAsset, Mat4, TransformManager } from 'react-native-filament';
import { solveHem, quiltMotion, type FabricMotion } from '@/utils/household-fabric';
import { smooth } from '@/utils/household-steps';
import type { householdLegs } from '@/utils/native-household-legs';
import type { Vec3 } from '@/utils/native-room-geometry';

// Match the order of garment_folds. Older outfits can have just the
// four leg shapes, or those shapes plus the back panel.
export function householdGarment(
  asset: FilamentAsset,
  suffix: string,
  surface: string,
  release: number,
  manager: TransformManager
) {
  const mesh = asset.getFirstEntityByName(surface);
  const chest = asset.getFirstEntityByName('Chest' + suffix);
  if (!mesh || !chest) return;
  const count = asset.getMorphTargetCountAt(mesh);
  if (count !== 4 && count !== 5 && count !== 9 && count !== 11 && count !== 16) return;
  const layer = asset.getFirstEntityByName('Night ' + surface);
  const shirt = layer && asset.getMorphTargetCountAt(layer) === count ? layer : undefined;
  const shoulders = count >= 9 ? [-1, 1].map((s) => asset.getFirstEntityByName('Sleeve' + s + suffix)) : undefined;
  const bends = ['Forearm-1', 'Forearm1', 'Shin-1', 'Shin1'].flatMap((name) => {
    const joint = asset.getFirstEntityByName(name + suffix);
    const fold = asset.getFirstEntityByName('Fold ' + name + suffix);
    const knee = name.startsWith('Shin');
    const link = fold ? name.replace('Shin', 'Thigh').replace('Forearm', 'Sleeve') : name;
    const day = asset.getFirstEntityByName(link + suffix + ' surface');
    const night = asset.getFirstEntityByName('Night ' + link + ' surface' + suffix);
    const shapes = day && asset.getMorphTargetCountAt(day);
    if (
      !joint ||
      !day ||
      !night ||
      (fold ? shapes !== 2 && shapes !== 3 && (knee || (shapes !== 5 && shapes !== 6)) : shapes !== 1) ||
      asset.getMorphTargetCountAt(night) !== shapes
    )
      return [];
    const side = name.endsWith('-1') ? '-1' : '1';
    const cuff = !knee && fold ? asset.getFirstEntityByName('Cuff' + side + suffix) : undefined;
    const palm = cuff && asset.getFirstEntityByName((side === '1' ? 'Cup' : 'Palm-1') + suffix);
    const lower = palm && manager.getTransform(palm).translation;
    const upper = shapes >= 5 ? asset.getFirstEntityByName(link + suffix) : undefined;
    return [
      {
        joint,
        fold,
        cuff,
        lower,
        upper,
        knit: surface === 'Pullover surface',
        overhead: shapes === 6,
        day,
        night,
        compress: shapes >= 3,
        mask: knee ? 2 : 4,
      },
    ];
  });
  return {
    mesh,
    chest,
    release,
    drape: count >= 5,
    gather: count >= 11,
    loose: count === 16,
    knit: surface === 'Pullover surface',
    shirt,
    shoulders,
    bends,
  };
}

// Local -Y runs along the segment. Its projection onto the parent
// measures flexion without counting a turn about the limb's own axis.
export function bendWeight(cosine: number) {
  'worklet';
  const fold = smooth((0.965 - cosine) / 1.24);
  // Shallow elbow bends barely change the cosine. Use the chord of
  // the bend for the first crease, then join the authored deep fold
  // before pressure starts to squeeze the inside of the joint.
  const chord = Math.sqrt(Math.max(0, 2 * (1 - cosine)));
  const crease = 0.17 * smooth((chord - 0.18) / 0.64);
  return fold + crease * (1 - smooth(fold / 0.48));
}

type Joint = NonNullable<ReturnType<typeof householdGarment>>['bends'][number];

// Skin the middle ring at half the final angle, after IK. Only the swing
// towards the wrist belongs to the sleeve. The hand can rotate a mug
// through a half turn without wringing the fabric around the elbow.
export function drapeJoint(manager: TransformManager, identity: Mat4, part: Joint) {
  'worklet';
  const joint = manager.getTransform(part.joint);
  const m = joint.data;
  if (!part.fold) return bendWeight(m[5]);
  const pivot = joint.translation;
  if (part.lower && part.cuff) {
    const [x, y, z] = part.lower;
    const u = m[0] * x + m[4] * y + m[8] * z;
    const v = m[1] * x + m[5] * y + m[9] * z;
    const w = m[2] * x + m[6] * y + m[10] * z;
    const a = y * w - z * v,
      b = z * u - x * w,
      c = x * v - y * u;
    const length = Math.hypot(a, b, c);
    const axis: [number, number, number] = length > 1e-5 ? [a / length, b / length, c / length] : [1, 0, 0];
    const swing = Math.atan2(length, x * u + y * v + z * w);
    // Round the cloth centreline on the inside of a bend. A ring
    // centred exactly at the hinge bulges past both adjoining panels.
    const upper = Math.hypot(...pivot);
    const lower = Math.hypot(x, y, z);
    // The inside of a waving sleeve needs a wider turn than a forward bend.
    const across = smooth((Math.abs(m[4]) - 0.55) / 0.4);
    const inset = upper * (0.038 + (part.knit ? 0.008 : 0.032) * across) * smooth((swing - 0.25) / 1.65);
    const centre: Vec3 = [
      pivot[0] + inset * (u / lower - pivot[0] / upper),
      pivot[1] + inset * (v / lower - pivot[1] / upper),
      pivot[2] + inset * (w / lower - pivot[2] / upper),
    ];
    manager.setTransform(part.fold, identity.rotate(swing * 0.5, axis).translate(centre));
    manager.setTransform(part.cuff, identity.rotate(swing, axis).translate(pivot));
    return bendWeight(Math.cos(swing));
  }
  // Carry the middle trouser ring into the back of a bent knee.
  // The crease alone otherwise leaves a deep notch between the panels.
  const half = 0.5 * Math.atan2(m[6], m[5]);
  const tuck = part.mask === 2 ? 7.5 * smooth((half - 0.19) / 0.65) : 0;
  const centre: Vec3 = [pivot[0], pivot[1] + tuck * Math.sin(half), pivot[2] - tuck * Math.cos(half)];
  manager.setTransform(part.fold, identity.rotate(half, [1, 0, 0]).translate(centre));
  return bendWeight(m[5]);
}

// The first crease catches the moving limb. The second travels up the
// fabric and relaxes after release. Both filters use elapsed seconds.
export function jointFolds(
  target: number,
  previous: number[],
  seconds: number,
  release: number,
  compress = true,
  transverse = 0,
  compressionScale = 1
) {
  'worklet';
  // Scale the *goal* of each filter once. Multiplying its stored output
  // on every frame also damps the next step, especially at 120 Hz.
  const pressure = compressionScale * smooth((target - 0.48) / 0.52) * (1 - 0.62 * transverse * transverse);
  target *= 1 - 0.66 * transverse;
  const was = previous[0] ?? target;
  const bend = target + (was - target) * Math.exp(-seconds / (target > was ? 0.018 : release));
  // A crease travels up the sleeve as the elbow opens. Over a stationary
  // bend leave only the fold supported by the joint itself.
  const gather = 0.54 * target + 0.46 * smooth(Math.abs(target - bend) * 3);
  const lag = previous[1] ?? gather;
  const weights = [bend, gather + (lag - gather) * Math.exp(-seconds / (release * 1.3))];
  // The inside of a tight bend must clear the joint immediately. The
  // compressed fold takes a little longer to open when the limb extends.
  if (compress) {
    const residual = Math.max(0, (previous[2] ?? pressure) - pressure);
    weights.push(pressure + residual * Math.exp(-seconds / (release * 0.65)));
  }
  return weights;
}

// The top of the hanging sleeve turns into the shirt. As the arm rises,
// round it out around the socket, including any IK added after the clip.
// A lag here would open the seam during a quick wave.
export function garmentJointWeights(
  manager: TransformManager,
  identity: Mat4,
  part: Joint,
  previous: number[],
  seconds: number,
  release: number
) {
  'worklet';
  const bend = drapeJoint(manager, identity, part);
  if (!part.fold) return [bend];
  if (!part.upper) {
    return jointFolds(bend, previous, seconds, release, part.compress, 0, part.mask === 2 ? 0.45 : 1);
  }
  const joint = manager.getTransform(part.joint);
  const forearm = joint.data;
  const m = manager.getTransform(part.upper).data;
  const [x, y, z] = joint.translation;
  const down = -(m[1] * x + m[5] * y + m[9] * z) / Math.hypot(x, y, z);
  const raised = smooth((0.93 - down) / 0.79);
  const direction = -Math.sign(x) * forearm[4];
  const lateral = Math.max(0, direction) / Math.max(0.01, Math.hypot(forearm[4], forearm[6]));
  // A nearly straight arm still has a small lateral rotation from its
  // bind pose. Reserve the deep-bend correction for actual flexion.
  const angle = Math.acos(Math.max(-1, Math.min(1, forearm[5])));
  // The lateral knit shape already gathers the inner elbow. Blending
  // in the forward compression crease as well pinches the two panels.
  const across = lateral * smooth((angle - 0.4) / 0.85);
  // The wider blazer needs the compression shape to retain its section.
  const pressure = part.knit ? 1 - across * across : 1;
  const weights = jointFolds(bend, previous, seconds, release, part.compress, Math.abs(forearm[4]), pressure);
  weights.push(raised, across * Math.min(1, angle / (part.knit ? 1.93 : 2.45)));
  if (part.overhead) {
    // At shoulder height a straight sleeve is already in tension.
    // Keep the side-bend folds for a flexed elbow at the same height.
    const straight = 1 - smooth((angle - 0.42) / 0.64);
    weights.push(Math.max(smooth((0.2 - down) / 0.94), 0.76 * straight * raised));
  }
  return weights;
}

export function garmentWeights(
  manager: TransformManager,
  garment: NonNullable<ReturnType<typeof householdGarment>>,
  legs: NonNullable<ReturnType<typeof householdLegs>>,
  previous: number[],
  seconds: number,
  momentum: FabricMotion & { speed: number; night?: boolean; mattress?: number }
) {
  'worklet';
  const chest = manager.getTransform(garment.chest).data;
  const pitch = Math.atan2(chest[6], chest[5]);
  const release = momentum.night ? 0.105 : garment.release;
  const weights: number[] = [];
  let span = 0,
    lead = 0,
    tilt = 0;
  for (const { hip } of legs.legs) {
    // Use the rendered joints, including shortened steps, turns and
    // post-blend foot placement. The rear leg doesn't push up the front.
    const thigh = manager.getTransform(hip).data;
    span += Math.abs(thigh[12]);
    lead += thigh[12] > 0 ? thigh[14] : -thigh[14];
    tilt += thigh[12] > 0 ? thigh[13] : -thigh[13];
    // Measure the thigh in the shirt's frame. With the foot facing
    // across the body, local hip pitch alone lifts the wrong hem.
    const front = -(chest[8] * thigh[4] + chest[9] * thigh[5] + chest[10] * thigh[6]);
    const down = chest[4] * thigh[4] + chest[5] * thigh[5] + chest[6] * thigh[6];
    const bend = Math.atan2(front, down);
    const lap = smooth((bend - 0.63) / 0.85);
    const stride = smooth((bend - 0.08) / 0.65) * (1 - lap);
    for (const target of [stride, lap]) {
      const was = previous[weights.length] ?? target;
      // Fabric catches the leg quickly and settles a little later.
      const lag = target > was ? 0.028 + 0.14 * release * (1 - lap) : release;
      weights.push(target + (was - target) * Math.exp(-seconds / lag));
    }
    // A quick sit can engage the lap fold before the stride has relaxed.
    const i = weights.length - 2;
    weights[i] = Math.min(weights[i], 1 - weights[i + 1]);
  }
  if (garment.drape) {
    const target = smooth((pitch - 0.08) / 0.92);
    weights.push(target + ((previous[4] ?? target) - target) * Math.exp(-seconds / 0.045));
  }
  const hem = garment.loose
    ? solveHem(
        manager.getWorldTransform(garment.chest), momentum, seconds, garment.knit, !!momentum.night,
        0.5 * (weights[1] + weights[3]), momentum.mattress
      )
    : undefined;
  if (garment.shoulders) {
    // Measure the final reach, including props and crossfades. The collar
    // stays centred while the seam follows the lifting arm.
    for (const shoulder of garment.shoulders) {
      const arm = shoulder && manager.getTransform(shoulder).data;
      const target = arm ? Math.min(1, 0.78 * smooth((1 - arm[5]) / 1.24) + 0.49 * smooth((arm[14] - 4) / 6)) : 0;
      const was = previous[weights.length] ?? target;
      weights.push(target + (was - target) * Math.exp(-seconds / (target > was ? 0.024 : 0.062)));
    }
    // Drive both directions from one signed angle. Filtering separately
    // would leave two opposing twists active when the lead leg changes.
    const yaw = Math.atan2(lead, span) - Math.atan2(chest[2], chest[0]);
    // Positive world yaw leaves the right edge trailing towards +Z.
    // The exported hip shape rotates the hem by 0.117 or 0.138 rad.
    // Feed part of the angular load into the existing spring (k = 2r²),
    // leaving room for the authored hip lead even on a sharp pivot.
    const rate = 1.08 / release;
    const radians = garment.knit ? 0.138 : 0.117;
    const inertia = 0.38 * (hem?.angularAcceleration ?? 0) / (2 * rate * rate * radians);
    const turn = Math.max(-1, Math.min(1, yaw / 0.27 + Math.max(-0.32, Math.min(0.32, inertia))));
    const prior = previous.length >= 9 ? previous[8] - previous[7] : turn;
    // Damped torsion of the hem. Solve the oscillator over the whole
    // interval so a slow frame cannot add energy. Keep the two opposing
    // shapes mutually exclusive, including on an interrupted turn.
    const phase = rate * seconds;
    const decay = Math.exp(-phase);
    const offset = prior - turn;
    const velocity = previous.length >= 9 ? momentum.speed : 0;
    const response = (offset + velocity / rate) * Math.sin(phase) + offset * Math.cos(phase);
    const twist = Math.max(-1, Math.min(1, turn + decay * response));
    momentum.speed =
      Math.abs(twist) === 1
        ? 0
        : decay * (velocity * Math.cos(phase) - (velocity + 2 * rate * offset) * Math.sin(phase));
    weights.push(Math.max(0, -twist), Math.max(0, twist));
    if (garment.gather) {
      // Measure how much each side shortens between the waistband and
      // rib cage. A raised arm pulls its own side taut.
      const roll = Math.atan2(tilt, span) - Math.atan2(chest[1], chest[0]);
      for (let j = 0; j < 2; j++) {
        const leg = weights[2 * j] + weights[2 * j + 1];
        const slack = (j ? roll : -roll) / 0.20 + 0.43 * leg + 0.38 * weights[4];
        const gather = smooth(slack) * (1 - 0.78 * weights[5 + j]);
        const before = previous[9 + j] ?? gather;
        const lag = gather > before ? 0.028 + 0.32 * release : release * 1.45;
        weights.push(gather + (before - gather) * Math.exp(-seconds / lag));
      }
    }
  }
  if (hem) weights.push(...hem.weights);
  return weights;
}

// The first seven shapes animate the pull and release. After release the ankle positions
// select a relaxed surface in bed space. Independent knee heights lift
// just the fabric above the bent leg, even during an animation blend.
export function duvetWeights(
  manager: TransformManager,
  legs: ReturnType<typeof householdLegs>,
  pose: { p: Vec3; yaw: number; stretch?: Vec3; settle?: number },
  folds: number[],
  mia: boolean,
  motion: FabricMotion,
  seconds: number
) {
  'worklet';
  const fit = pose.settle ?? 0;
  if (folds[0] === 1 && folds[1] === 0) {
    motion.state = undefined;
    return [...folds, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  const loft = quiltMotion(folds, mia, motion, seconds);
  if (!fit || !legs || !pose.stretch) return [...folds, 0, 0, 0, 0, ...loft];
  const c = Math.cos(pose.yaw),
    s = Math.sin(pose.yaw);
  const lift: number[] = [];
  let ankle = 0;
  for (const leg of legs.legs) {
    const [x, , z] = manager.getWorldTransform(leg.shoe).translation;
    ankle += (s * (x - pose.p[0]) + c * (z - pose.p[2])) / (2 * pose.stretch[2]);
    const knee = manager.getWorldTransform(leg.knee).translation[1] - pose.p[1];
    lift.push(fit * Math.max(0, Math.min(1, (knee - 0.134) / 0.055)));
  }
  // These distances match the support profiles baked in duvet_folds.
  const reach = Math.max(0, Math.min(1, mia ? (ankle - 0.25) / 0.09 : (ankle - 0.42) / 0.045));
  return [...folds, fit * (1 - reach), fit * reach, ...lift, ...loft];
}

// Only swap the mesh children. The underlying joint hierarchy, including
// the two wrists and all foot contacts, is shared between outfits.
export function nightLayers(asset: FilamentAsset, suffix: string, surface: string) {
  const eyes = asset.getFirstEntityByName('Night Eyes surface' + suffix);
  if (!eyes) return;
  const parts = [
    'Head',
    'Chest',
    'Sleeve1',
    'Sleeve-1',
    'Forearm1',
    'Forearm-1',
    'Thigh1',
    'Thigh-1',
    'Shin1',
    'Shin-1',
    'Foot1',
    'Foot-1',
  ];
  const spine = !!asset.getFirstEntityByName('Cervical' + suffix);
  const pairs = [...parts, 'shirt'].flatMap((name) => {
    const day = asset.getFirstEntityByName(name === 'shirt' ? surface : name + suffix + ' surface');
    const night = asset.getFirstEntityByName('Night ' + (name === 'shirt' ? surface : name + ' surface' + suffix));
    const skinned =
      (name === 'Head' && !!asset.getFirstEntityByName('Mandible' + suffix)) ||
      (name.startsWith('Foot') && !!asset.getFirstEntityByName('Arch' + name.slice(4) + suffix)) ||
      (spine && (name === 'Chest' || name === 'shirt')) ||
      (/^(Sleeve|Thigh)/.test(name) &&
        !!asset.getFirstEntityByName('Fold ' + name.replace('Thigh', 'Shin').replace('Sleeve', 'Forearm') + suffix));
    return day && night
      ? [{ day, night, skinned, mask: name === 'Head' ? 1 : /^(Shin|Thigh|Foot)/.test(name) ? 2 : 4 }]
      : [];
  });
  if (pairs.length !== parts.length + 1) return;
  const waist = asset.getFirstEntityByName('Waist' + suffix + ' surface');
  const pyjamas = asset.getFirstEntityByName('Night Waist surface' + suffix);
  if (waist && pyjamas) pairs.push({ day: waist, night: pyjamas, skinned: false, mask: 2 });
  return { eyes, pairs, seat: waist && pyjamas ? { day: waist, night: pyjamas } : undefined };
}

// The trouser seat hangs vertically between the legs when standing.
// As both thighs come forward, gather it against the cushion. The hip
// sockets, leg skins and hidden outfit must keep their own transforms.
export function fitTrouserSeat(
  manager: TransformManager,
  identity: Mat4,
  legs: NonNullable<ReturnType<typeof householdLegs>>,
  layers: NonNullable<ReturnType<typeof nightLayers>>,
  night: boolean,
  seated: number
) {
  'worklet';
  if (!layers.seat) return;
  const panel = night ? layers.seat.night : layers.seat.day;
  let fold = smooth(seated);
  if (fold) {
    // At bedtime the actor remains supported even when lying flat.
    // Use the shared bend so one lifted knee cannot fold the whole seat.
    for (const { hip } of legs.legs) {
      fold = Math.min(fold, smooth((-manager.getTransform(hip).data[6] - 0.18) / 0.65));
    }
  }
  // The waist pivot is 3 rig units below the hips. Leave about 24
  // units of fabric below it at full support (90 mm from the hips).
  const depth = legs.small ? 41 : 57.4;
  const belt = 39;
  const scale = 1 - (fold * (depth - 24)) / (depth + belt);
  // Anchor the waistband and leave room under the narrower sleep shirt.
  const taper = night ? 1 - fold : 0;
  const fit = identity.scaling([1 - 0.09 * taper, scale, 1 - 0.06 * taper]);
  manager.setTransform(panel, fit.translate([0, (1 - scale) * belt, 0]));
}
