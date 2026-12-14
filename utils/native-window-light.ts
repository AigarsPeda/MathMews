import { FLOOR_Y, NATIVE_MODEL_CATALOG, type NativeRoomObject, type Vec3 } from '@/utils/native-room-world';
import paneData from '@/constants/window-weather-panes.json';
import { rugInset, type RugSurface } from '@/utils/native-ground-support';
export { isWindowFrame as isWindowLightSource } from '@/constants/window-decorations';

const WINDOW_SLOPE = .65;
function glassTransmission(id: string) {
  return /Blinds|Japanese/.test(id) ? .45 : /^window(?:7|8|11)/.test(id) ? .7 : 1;
}

// The 7 and 8 series share the plain sash. Colour variants share one cutout.
const profile = (id: string) => /^window[78]/.test(id) ? 'windowPlain' : /^window11/.test(id) ? 'window11A' : id;
export const GLASS_PROFILES = [...new Set(Object.keys(paneData).map(profile))].sort();

// Each atlas tile dedicates the top half to the fixed glass bays. The two
// remaining rows hold the actual silhouettes of the placeable windows.
export function glassRegion(id: string) {
  const columns = Math.ceil(GLASS_PROFILES.length / 2);
  const i = GLASS_PROFILES.indexOf(profile(id));
  return { u: i % columns / columns, v: .5 + Math.floor(i / columns) * .25, du: 1 / columns, dv: .25 };
}

// Use the outdoor weather panes, excluding the sill and the curtain rod.
export function windowGlass(id: string) {
  const panes = paneData[id as keyof typeof paneData];
  const left = Math.min(...panes.map(p => p.min[0])), right = Math.max(...panes.map(p => p.max[0]));
  return {
    region: glassRegion(id),
    center: (left + right) / 2, width: right - left, z: panes[0].z,
    bottom: Math.min(...panes.map(p => p.min[1])), top: Math.max(...panes.map(p => p.max[1])),
    transmission: glassTransmission(id),
  };
}

/** Project the sill and lintel along the same inward ray as the window light. */
export function windowFloorPose({ position, heading, scale }: Pick<NativeRoomObject, 'position' | 'heading' | 'scale'>,
  glass: ReturnType<typeof windowGlass>, rugs: RugSurface[]) {
  'worklet';
  const c = Math.cos(heading), s = Math.sin(heading);
  // The atlas has a 7% blur margin on either side of the actual glass.
  const width = glass.width * scale / .86;
  const depth = (glass.top - glass.bottom) * scale / (WINDOW_SLOPE * .86);
  const near = Math.max(.02, (position[1] + glass.bottom * scale - FLOOR_Y) / WINDOW_SLOPE + glass.z * scale - depth * .07);
  const x = position[0] + c * glass.center * scale + s * near;
  const z = position[2] - s * glass.center * scale + c * near;
  // A soft print may straddle a rug edge. Keep it just above the pile.
  const middle: Vec3 = [x + s * depth / 2, FLOOR_Y, z + c * depth / 2];
  let height = FLOOR_Y;
  for (const rug of rugs) {
    if (rugInset(middle, rug) > -.45 * Math.min(width, depth)) height = Math.max(height, rug.height);
  }
  return { position: [x, height + .005, z] as Vec3, heading, scale: [width, 1, depth] as Vec3 };
}

/** Emit just inside the room, beyond the opaque glass and frame. */
export function windowLightConfig(object: NativeRoomObject) {
  const model = NATIVE_MODEL_CATALOG[object.modelId];
  const local: Vec3 = [(model.min[0] + model.max[0]) / 2, (model.min[1] + model.max[1]) / 2, model.max[2] + .06];
  const c = Math.cos(object.heading), s = Math.sin(object.heading);
  const position: Vec3 = [object.position[0] + (c * local[0] + s * local[2]) * object.scale,
    object.position[1] + local[1] * object.scale,
    object.position[2] + (-s * local[0] + c * local[2]) * object.scale];
  const length = Math.hypot(1, WINDOW_SLOPE);
  const direction: Vec3 = [s / length, -WINDOW_SLOPE / length, c / length];
  const width = (model.max[0] - model.min[0]) * object.scale;
  const height = (model.max[1] - model.min[1]) * object.scale;
  // Curtains, blinds and shoji panels transmit less light than clear glass.
  return { position, direction, width, area: Math.min(3, width * height * .55) * glassTransmission(object.modelId) };
}

/** Dark night sky, independent of the moonlight falling into the room. */
export function windowPaneColor(daylight: number, flash = 0): [number, number, number, number] {
  'worklet';
  const base = [.025 + .345 * daylight, .045 + .525 * daylight, .09 + .67 * daylight];
  return [base[0] + (.7 - base[0]) * flash, base[1] + (.84 - base[1]) * flash, base[2] + (1 - base[2]) * flash, 1];
}

export function windowLightIntensity(area: number, daylight: number, flash = 0) {
  'worklet';
  return area * (600_000 + 600_000 * daylight + 6_000_000 * flash);
}

export function windowLightColor(daylight: number, flash = 0): Vec3 {
  'worklet';
  const base = [.52 + .48 * daylight, .70 + .27 * daylight, 1 - .13 * daylight];
  return [base[0] + (.72 - base[0]) * flash, base[1] + (.86 - base[1]) * flash, base[2] + (1 - base[2]) * flash];
}

/** A faint reflection on the frame; the glass remains the source of room light. */
export function windowFrameEmission(daylight: number, flash = 0): [number, number, number, number] {
  'worklet';
  const color = windowLightColor(daylight, flash), strength = .035 + .035 * daylight + 1.4 * flash;
  return [color[0] * strength, color[1] * strength, color[2] * strength, 1];
}
