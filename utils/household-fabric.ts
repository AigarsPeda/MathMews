import type { Mat4 } from 'react-native-filament';

// Distances in metres, velocities in m/s. Each node represents the loose
// material above the fitted surface. The four edges form a ring. On the
// duvet a fifth node connects the middle of the sheet to all four edges.
export type FabricState = {
  anchor: number[];
  rate: number[];
  offset: number[];
  speed: number[];
};

export type FabricMotion = { state?: FabricState };

function track(motion: FabricMotion, anchor: number[], dt: number) {
  'worklet';
  const last = motion.state;
  const reset = !last || dt <= 0 || dt > 0.1 || anchor.some((v, i) => Math.abs(v - last.anchor[i]) > 0.45);
  const rate: number[] = [];
  const acceleration: number[] = [];
  // Filter the attachment velocity before differentiating it. A single
  // quantised animation sample should not throw the loose edge outward.
  const blend = 1 - Math.exp(-dt / 0.048);
  for (let i = 0; i < anchor.length; i++) {
    if (reset) {
      rate.push(0);
      acceleration.push(0);
    } else {
      const v = (anchor[i] - last.anchor[i]) / dt;
      const change = (v - last.rate[i]) * blend;
      rate.push(last.rate[i] + change);
      acceleration.push(Math.max(-18, Math.min(18, change / dt)));
    }
  }
  const state = { anchor, rate, offset: reset ? [] : [...last.offset], speed: reset ? [] : [...last.speed] };
  motion.state = state;
  return { state, acceleration };
}

function integrate(
  state: FabricState,
  force: number[],
  dt: number,
  frequency: number,
  limit: number,
  backLimit = limit
) {
  'worklet';
  const { offset, speed } = state;
  const count = force.length;
  const stiffness = frequency * frequency;
  const tension = 0.26 * stiffness;
  const damping = 1.18 * frequency;
  // Start at equilibrium after culling, a wardrobe swap or a long pause.
  const fresh = !offset.length;
  if (fresh) {
    for (let i = 0; i < count; i++) {
      offset.push(0);
      speed.push(0);
    }
  }
  const steps = fresh ? 6 : Math.max(1, Math.ceil(dt * 180));
  const h = dt / steps;
  for (let step = 0; step < steps; step++) {
    // Update all velocities before moving any node, keeping left and
    // right symmetric on a simultaneous landing.
    const sum = offset[0] + offset[1] + offset[2] + offset[3];
    for (let i = 0; i < count; i++) {
      const neighbors = i === 4 ? sum : offset[(i + 1) % 4] + offset[(i + 3) % 4] + (offset[4] ?? 0);
      const k = stiffness + (i === 4 ? 4 : count - 2) * tension;
      const pull = force[i] + tension * neighbors;
      if (fresh) {
        offset[i] = Math.max(0, Math.min(i === 2 ? backLimit : limit, pull / k));
      } else {
        speed[i] += h * (pull - k * offset[i] - damping * speed[i]);
      }
    }
    if (!fresh) {
      for (let i = 0; i < count; i++) {
        const free = offset[i] + h * speed[i];
        // Unilateral contact. Remove only velocity into the body or
        // beyond the available slack, so the cloth can lift again.
        offset[i] = Math.max(0, Math.min(i === 2 ? backLimit : limit, free));
        if (free !== offset[i]) speed[i] = 0;
      }
    }
  }
  return offset.map((x) => x / limit);
}

// Sample four points attached to the lower ribs in world space. A turn
// accelerates them differently even with the pelvis stationary.
export function solveHem(
  chest: Mat4,
  motion: FabricMotion,
  dt: number,
  knit: boolean,
  night: boolean,
  lap: number,
  mattress?: number
) {
  'worklet';
  const m = chest.data;
  const scale = 1 / Math.hypot(m[4], m[5], m[6]);
  // Project the back edge onto a horizontal support plane. Its hem lies
  // 77 mm below the hip and 132 mm behind it in the pyjama rest pose.
  const back = m[9] * scale;
  const down = Math.max(0, m[5] * scale);
  const height = mattress === undefined ? Infinity : m[13] - mattress;
  const gap = height - (0.132 * back + 0.077 * down + 0.005);
  const contact = back > 0.35 ? Math.min(1, Math.max(0, -gap / (0.03 * back + 0.008 * down))) : 0;
  // Constrain the rear node at every substep so it cannot pull on the
  // side panels through the mattress, even in a static sleeping pose.
  const backLimit = back > 0.35 ? Math.min(0.035, Math.max(0, gap / back)) : 0.035;
  const anchor: number[] = [];
  const directions: number[] = [];
  const width = 0.16, depth = 0.12;
  for (let i = 0; i < 4; i++) {
    const axis = i % 2 ? 0 : 8;
    const radius = i % 2 ? width : depth;
    for (let j = 0; j < 3; j++) {
      const direction = (i < 2 ? 1 : -1) * m[axis + j] * scale;
      directions.push(direction);
      anchor.push(m[12 + j] + 0.14 * m[4 + j] * scale + radius * direction);
    }
  }
  const { state, acceleration } = track(motion, anchor, dt);
  const force: number[] = [];
  // Resolve the tangential acceleration separately from the radial lift.
  // Opposite attachments cancel translation. Sum r × a about local +Y
  // and divide by the ring's sum of squared radii to get rad/s².
  let torque = 0;
  const upright = Math.max(0, Math.min(1, (down - 0.6) / 0.3)) * (1 - lap);
  for (let i = 0; i < 4; i++) {
    const radius = i % 2 ? width : depth;
    const tangent = 3 * ((i + 1) % 4);
    let push = -9.81 * directions[3 * i + 1];
    let normalSpeed = 0;
    for (let j = 0; j < 3; j++) {
      const k = 3 * i + j;
      push -= acceleration[k] * (directions[k] + 0.28 * m[4 + j] * scale);
      normalSpeed += state.rate[k] * directions[k];
      torque += radius * acceleration[k] * directions[tangent + j];
    }
    // Air opposes travel along each panel normal. Bound the load so
    // a short correction of the root cannot blow the hem out.
    const drag = Math.min(1.5, 0.65 * normalSpeed * normalSpeed);
    push -= upright * Math.sign(normalSpeed) * drag;
    // A seat pins the rear panel. The front already rides over the legs.
    const free = 1 - lap * (i === 2 ? 1 : i === 0 ? 0.68 : 0.35);
    force.push(free * Math.max(-12, Math.min(12, push)));
  }
  const weights = integrate(state, force, dt, night ? 15 : knit ? 17 : 22, 0.035, backLimit);
  weights.push(contact);
  return { weights, angularAcceleration: upright * torque / (2 * (depth ** 2 + width ** 2)) };
}

export function hemMotion(...args: Parameters<typeof solveHem>) {
  'worklet';
  return solveHem(...args).weights;
}

// The hand and toes set the fitted surface. Relative to that surface,
// the filling lags the pull and settles under gravity. Keep this motion
// off the grip and the three seams pinned in duvet_folds.
export function quiltMotion(weights: number[], mia: boolean, motion: FabricMotion, dt: number) {
  'worklet';
  const [folded, lift, draw, trail, sweep, breath, tuck] = weights;
  const across = 1 - folded;
  const inner = 0.22 * across + 0.18 * lift + 0.12 * sweep;
  const outer = 0.13 * across + 0.075 * sweep + 0.04 * tuck;
  const anchor = [
    0.25 * across + 0.17 * lift + 0.05 * tuck + 0.009 * breath,
    mia ? outer : inner,
    0.21 * (across - trail) + 0.15 * sweep,
    mia ? inner : outer,
    0.19 * across + 0.12 * lift + 0.07 * sweep + 0.04 * draw,
    0.67 * across,
    0.67 * (across - trail),
  ];
  const { state, acceleration } = track(motion, anchor, dt);
  const force: number[] = [];
  for (let i = 0; i < 5; i++) {
    const speed = state.rate[i === 2 ? 6 : 5];
    const drag = i === 2 ? 4 : i === 4 ? 6 : i === (mia ? 3 : 1) ? 5 : 2;
    force.push(drag * speed * speed - acceleration[i] - 1.45);
  }
  return integrate(state, force, dt, 12, 0.07);
}
