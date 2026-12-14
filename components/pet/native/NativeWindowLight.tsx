import { curtainLightTransmission, type CurtainCoverage, type CurtainProgress } from '@/utils/native-curtains';
import { nativeRoomPreview } from '@/utils/native-room-preview';
/* Filament's render callback owns native light updates. */
/* eslint-disable react-hooks/immutability */
import { RenderCallbackContext, useEntityInScene, useFilamentContext, useLightEntity, type Float3 } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import { useEffect, useMemo } from 'react';
import { effectBounds, effectInView, type RoomViewport } from '@/utils/native-room-camera';
import type { NativeRoomObject } from '@/utils/native-room-world';
import { windowLightColor, windowLightConfig, windowLightIntensity } from '@/utils/native-window-light';

type Source = Pick<ReturnType<typeof windowLightConfig>, 'position' | 'direction' | 'area'> & {
  spotLightCone?: [number, number];
};
type Props = {
  viewport?: ISharedValue<RoomViewport>;
  castShadows?: boolean;
  lightning?: ISharedValue<number>;
  curtains?: CurtainCoverage[]; curtainProgress?: ISharedValue<CurtainProgress>;
  editingObject?: ISharedValue<NativeRoomObject | undefined>;
  daylight: ISharedValue<{ daylight: number; transmission?: number }>; active: boolean;
} & ({ object: NativeRoomObject; bay?: never } | { object?: never; bay: Source });

export function NativeWindowLight({ viewport, object, bay, daylight, active, editingObject, curtains = [], curtainProgress, lightning, castShadows }: Props) {
  const { lightManager, scene } = useFilamentContext();
  const source = bay ?? windowLightConfig(object);
  const instanceId = object?.instanceId;
  const original = object?.position ?? source.position;
  const light = useLightEntity(lightManager, { type: 'spot',
    intensity: 0, falloffRadius: 7, spotLightCone: bay?.spotLightCone ?? [.55, 1],
    castShadows: !!castShadows && lightManager.shadowMapsSupported === true });
  useEntityInScene(scene, light);
  const applied = useSharedValue<{ key: number; preview?: Float3 }>({ key: -1 });
  const [x, y, z] = source.position, [dx, dy, dz] = source.direction;
  // Project the illuminated floor and the volume between it and the
  // opening. Test the whole receiving area, not the position of the bulb.
  const region = useMemo(() => {
    const roof = dy < -.9;
    const cx = x + (roof ? 0 : dx * 2.4), cz = z + (roof ? 0 : dz * 2.4);
    const radius = roof ? 2.7 : 2.05;
    return effectBounds({ min: [cx - radius, 0, cz - radius], max: [cx + radius, y, cz + radius] });
  }, [x, y, z, dx, dy, dz]);
  const mapped = useSharedValue(true);
  useEffect(() => { mapped.value = true; }, [light, mapped]);
  useEffect(() => { applied.value = { key: -1 }; }, [applied, light, source.area, x, y, z, dx, dy, dz]);
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!active) return;
    const level = daylight.value;
    const next = level.daylight;
    const flash = lightning?.value ?? 0;
    const transmission = (level.transmission ?? 1) * (curtains.length ? curtainLightTransmission(curtains, curtainProgress?.value ?? {}) : 1);
    const key = next + 2 * transmission + 4 * flash;
    const preview = instanceId && editingObject ? nativeRoomPreview(editingObject.value, instanceId)?.position : undefined;
    if (viewport && castShadows && lightManager.setShadowCaster) {
      const visible = !!preview || effectInView(region, viewport.value);
      if (visible !== mapped.value) {
        lightManager.setShadowCaster(light, visible);
        mapped.value = visible;
      }
    }
    const prior = applied.value;
    const moved = prior.key < 0 || (preview ? preview.some((v, i) => v !== prior.preview?.[i]) : !!prior.preview);
    if (!moved && Math.abs(key - prior.key) < .001) return;
    applied.value = { key, preview };
    // Clouds and curtain motion change the light without moving its shadow camera.
    if (moved) {
      const position = preview ? source.position.map((v, i) => v + preview[i] - original[i]) : source.position;
      // These native setters take flat vectors despite their TS declarations.
      lightManager.setPosition(light, position as unknown as Float3[]);
      lightManager.setDirection(light, source.direction as unknown as Float3[]);
    }
    lightManager.setIntensity(light, windowLightIntensity(source.area, next, flash) * transmission);
    const color = windowLightColor(next, flash);
    lightManager.setColor(light, color);
  }, [viewport, castShadows, mapped, region, active, daylight, lightning, curtains, curtainProgress, applied, editingObject, instanceId, original, light, lightManager, source.area, x, y, z, dx, dy, dz]);
  return null;
}
