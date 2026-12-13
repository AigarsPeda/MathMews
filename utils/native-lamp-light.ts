import { LAMP_LIGHT_ORIGINS, isBathroomLightDecorationId, isPendantLamp, isWallSpotlightDecorationId, normalizeSpotlightAngle, normalizeSpotlightSwivel, SPOTLIGHT_PIVOT } from '@/constants/decoration-motion';
import type { NativeRoomObject, Vec3 } from '@/utils/native-room-world';

// Widths match the model diffusers. Each segment receives an equal share of the total light.
type LinearLamp = { width: number; count: number; intensity: number; radius: number };
export const LINEAR_LAMP_DIFFUSERS: Partial<Record<string, LinearLamp>> = {
  kitchenGraphiteHood: { width: .981, count: 3, intensity: 1_150_000, radius: 7 },
  bathroomLightLedge: { width: 2.968, count: 5, intensity: 1_350_000, radius: 7 },
  bathroomLightStrip: { width: 1.80, count: 7, intensity: 200_000, radius: 4 },
  kitchenModernWallCabinetSage: { width: 1.55, count: 3, intensity: 230_000, radius: 3 },
  bathroomLightVanity: { width: 1.01, count: 5, intensity: 170_000, radius: 4 },
};

/** Light origins are measured inside the shade or bottle in model coordinates. */
export function lampLightPose(object: Pick<NativeRoomObject, 'modelId' | 'spotlightAngle' | 'spotlightSwivel' | 'heading' | 'position' | 'scale'>, offsetX = 0) {
  'worklet';
  // Keep the pose usable on the drawing thread without JS-side classification.
  const wall = object.modelId.startsWith('wallSpot');
  const angle = (object.spotlightAngle ?? -25) * Math.PI / 180;
  const turn = (object.spotlightSwivel ?? 0) * Math.PI / 180;
  // Match the head's tilt, then its swivel around the vertical pivot axis.
  const direction: Vec3 = wall ? [-Math.sin(angle) * Math.sin(turn), -Math.cos(angle), -Math.sin(angle) * Math.cos(turn)] : [0, -1, 0];
  const local = wall ? [SPOTLIGHT_PIVOT[0] + direction[0] * .16,
    SPOTLIGHT_PIVOT[1] + direction[1] * .16, SPOTLIGHT_PIVOT[2] + direction[2] * .16] : LAMP_LIGHT_ORIGINS[object.modelId];
  const c = Math.cos(object.heading), s = Math.sin(object.heading);
  const x = local[0] + offsetX;
  return {
    position: [object.position[0] + (c * x + s * local[2]) * object.scale,
      object.position[1] + local[1] * object.scale,
      object.position[2] + (-s * x + c * local[2]) * object.scale] as Vec3,
    direction: [c * direction[0] + s * direction[2], direction[1], -s * direction[0] + c * direction[2]] as Vec3,
  };
}

export function lampLightConfig(object: NativeRoomObject) {
  const local = LAMP_LIGHT_ORIGINS[object.modelId];
  if (!local || !object.poweredOn) return undefined;
  const wall = isWallSpotlightDecorationId(object.modelId);
  const { position, direction } = lampLightPose({ ...object, spotlightAngle: normalizeSpotlightAngle(object.spotlightAngle), spotlightSwivel: normalizeSpotlightSwivel(object.spotlightSwivel) });
  const lava = object.modelId === 'lavaLampOff' || object.modelId === 'lavaLampAni';
  const lantern = object.modelId === 'halloweenGhostLantern' || object.modelId === 'lampCloud';
  const bathroom = isBathroomLightDecorationId(object.modelId);
  const pendant = isPendantLamp(object.modelId);
  const diffuser = LINEAR_LAMP_DIFFUSERS[object.modelId];
  const bathroomIntensity = object.modelId === 'bathroomMirrorBacklit' ? 130_000 : 170_000;
  const intensity = diffuser?.intensity ?? (pendant ? 325_000 : bathroom ? bathroomIntensity
    : lava ? 160_000 : lantern || wall ? 95_000 : 230_000);
  const radius = diffuser?.radius ?? (lava || pendant ? 5 : bathroom ? 4 : 3);
  return {
    type: lava || lantern || bathroom ? 'point' as const : 'spot' as const,
    position,
    direction,
    colorKelvin: pendant ? 3400 : lava ? 2200 : wall || bathroom ? 3000 : 2700,
    // The room's daylight is bright; enough power makes the warm pool visible.
    intensity: intensity * object.scale * object.scale,
    // Keep light volumes bounded; attenuation fades before their outer limit.
    falloffRadius: Math.max(3, radius * object.scale),
    // The shallow pendant spreads light across the island and neighbouring counters.
    spotLightCone: (pendant ? [.98, 1.55] : wall ? [.30, .85] : lava ? [.35, .85] : [.65, 1.45]) as [number, number],
    // Keep local lights inexpensive when several lamps are placed in a room.
    castShadows: false,
  };
}

/** A focused shade target remains tappable when a sofa overlaps the lamp's bounds. */
export function lampSwitchPosition(object: NativeRoomObject): Vec3 | undefined {
  const light = lampLightConfig({ ...object, poweredOn: true });
  return light ? [light.position[0], light.position[1] + .25 * object.scale, light.position[2]] : undefined;
}
