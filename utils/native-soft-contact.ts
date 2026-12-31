import { isRockingChair } from '@/constants/sofa-decorations';
import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';

export type SeatPressure = { id: string; depths: number[]; age: number; loaded: boolean; release?: number[] };

// GLB node order follows the seat from local -X to +X, including the chaise.
export function cushionNames(model: string) {
  'worklet';
  if (isRockingChair(model)) return [model === 'chairRockingNursery' ? 'Nursery seat pad' : 'Soft sage seat pad'];
  if (model === 'sofaCornerSage') return ['Corner sofa seat cushion', 'Corner sofa seat cushion.001', 'Long chaise cushion'];
  if (model === 'sofaCreamCloud') return ['Seat cushion', 'Seat cushion.001', 'Seat cushion.002'];
  return model.startsWith('sofa') && model !== 'sofaPillow' ? ['Seat cushion', 'Seat cushion.001'] : [];
}

export function seatIndex(sofa: NativeRoomObject, point: Vec3, count: number) {
  'worklet';
  if (count === 1) return 0;
  const angle = sofa.heading + (sofa.modelId === 'sofaB' ? Math.PI / 2 : 0);
  const x = ((point[0] - sofa.position[0]) * Math.cos(angle) - (point[2] - sofa.position[2]) * Math.sin(angle)) / sofa.scale;
  return count === 2 ? Number(x >= 0) : x < -.31 ? 0 : x > .36 ? 2 : 1;
}

/** Displacements are in sofa-local units. Keep navigation on the unloaded plane. */
export function seatPressure(previous: SeatPressure | undefined, objects: NativeRoomObject[], position: Vec3,
  paws: Vec3[], dt: number, rearLoad = 1, airborne = false) {
  'worklet';
  const support = airborne ? undefined : objects.find(o => o.seat && (isRockingChair(o.modelId) || o.modelId.startsWith('sofa') && o.modelId !== 'sofaPillow')
    && Math.abs(position[1] - o.seat[1]) < .018 * o.scale
    && position[0] >= o.min[0] && position[0] <= o.max[0] && position[2] >= o.min[2] && position[2] <= o.max[2]);
  const sofa = support ?? (previous && objects.find(o => o.instanceId === previous.id));
  if (!sofa) return;
  const prior = previous?.id === sofa.instanceId ? previous : undefined;
  const loaded = !!support;
  const age = (prior?.loaded === loaded ? prior.age : 0) + dt;
  if (!loaded && age > .65) return;
  const count = cushionNames(sofa.modelId).length;
  const pads = paws.map(paw => seatIndex(sofa, paw, count));
  const center = seatIndex(sofa, position, count);
  const depths = Array.from({ length: count }, (_, i) => {
    const contacts = pads.reduce((sum, p, k) => sum + (p === i ? k < 2 ? 1 : rearLoad : 0), 0);
    const load = loaded ? Math.min(1, (i === center ? .32 * rearLoad : 0) + contacts * .42) : 0;
    const goal = load * (count === 1 ? .45 : 1) * (.042 + .036 * Math.exp(-age * 9));
    const old = prior?.depths[i] ?? 0;
    // Load the pile progressively as the wrists flex after first contact.
    const rate = loaded ? 30 * Math.min(1, age / .04) : 10;
    return old + (goal - old) * (1 - Math.exp(-dt * rate));
  });
  // Leave from the compressed pad heights. The foam rebounds on its own
  // clock, while the cat releases its original offset with zero end slopes.
  const release = airborne && prior && age < .12
    ? prior.loaded ? pads.map(i => -prior.depths[i] * sofa.scale) : prior.release : undefined;
  const motion = { id: sofa.instanceId, depths, age, loaded, release };
  const t = Math.min(1, age / .12);
  const offsets = pads.map((i, k) => loaded ? -depths[i] * sofa.scale : (release?.[k] ?? 0) * (1 - t*t*(3-2*t)));
  return { motion, offsets, lift: offsets.reduce((a, b) => a + b, 0) / Math.max(1, offsets.length) };
}

export function lampFootRadius(lamp: NativeRoomObject) {
  'worklet';
  return .30 * lamp.scale;
}

/** Top centre of the round foot, under the vertical section of the stem. */
export function lampFoot(lamp: NativeRoomObject): Vec3 {
  'worklet';
  return [lamp.position[0] - lampFootRadius(lamp) * Math.cos(lamp.heading), lamp.position[1] + .12 * lamp.scale,
    lamp.position[2] + lampFootRadius(lamp) * Math.sin(lamp.heading)];
}

export type ShadeSwing = { age: number; strength: number; touching: boolean };
export const STILL_SHADE: ShadeSwing = { age: 2, strength: 0, touching: false };

/** A single impulse on contact, even if the paw stays against the base. */
export function shadeSwing(previous: ShadeSwing, lamp: NativeRoomObject, paws: Vec3[], radius: number, dt: number) {
  'worklet';
  const center = lampFoot(lamp);
  const hit = paws.find(paw => {
    const radial = Math.hypot(paw[0] - center[0], paw[2] - center[2]);
    const gap = Math.max(0, radial - lampFootRadius(lamp));
    return Math.hypot(gap, Math.max(0, paw[1] - center[1])) < radius ||
      radial < radius + .026 * lamp.scale && paw[1] < center[1] + .9 * lamp.scale;
  });
  const impulse = hit && !previous.touching && previous.age > .28;
  const age = impulse ? 0 : Math.min(2, previous.age + dt);
  const strength = impulse ? (hit[0] < lamp.position[0] ? .115 : -.115) : previous.strength;
  const angle = age === 2 ? 0 : strength * Math.sin(age * 11) * Math.exp(-3.1 * age);
  return { motion: { age, strength, touching: !!hit }, angle };
}
