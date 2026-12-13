import type { SpotlightAim } from '@/utils/native-spotlight-aim';
/* Native positions are updated on Filament's drawing thread. */
/* eslint-disable react-hooks/immutability */
import { memo, useEffect, useMemo } from 'react';
import { RenderCallbackContext, useEntityInScene, useFilamentContext, useLightEntity, type Float3 } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import { lampLightConfig, lampLightPose } from '@/utils/native-lamp-light';
import { nativeRoomPreview } from '@/utils/native-room-preview';
import type { NativeRoomObject } from '@/utils/native-room-world';

type Props = { castShadows?: boolean; spotlightPose?: ISharedValue<SpotlightAim | undefined>; object: NativeRoomObject; active: boolean; editingObject?: ISharedValue<NativeRoomObject | undefined> };
// Equal segments cover the authored opal diffusers, including both ends.
const LINEAR_LAMP_DIFFUSERS: Record<string, { width: number; count: number }> = {
  bathroomLightStrip: { width: 1.80, count: 7 },
  kitchenModernWallCabinetSage: { width: 1.55, count: 3 },
  bathroomLightVanity: { width: 1.01, count: 5 },
};
export function NativeLampLight({ object, active, editingObject, spotlightPose, castShadows }: Props) {
  // Numeric properties avoid sending native light handles through shared-value listeners.
  const light = useMemo(() => lampLightConfig(object), [object]);
  const drawing = useSharedValue(active);
  useEffect(() => { drawing.value = active; }, [drawing, active]);
  const segments = useMemo(() => {
    const diffuser = LINEAR_LAMP_DIFFUSERS[object.modelId];
    if (!light || !diffuser) return undefined;
    const { width, count } = diffuser;
    return Array.from({ length: count }, (_, index) => {
      const offsetX = ((index + .5) / count - .5) * width;
      const config = { ...light, position: lampLightPose(object, offsetX).position, intensity: light.intensity / count };
      return { offsetX, config };
    });
  }, [light, object]);
  if (segments) {
    return <>{segments.map(({ offsetX, config }, index) => {
      return <MovingLampLight key={index} object={object} active={drawing} editingObject={editingObject}
        config={config} offsetX={offsetX}/>;
    })}</>;
  }
  return light ? <MovingLampLight object={object} castShadows={castShadows} active={drawing} editingObject={editingObject} spotlightPose={spotlightPose} config={light}/> : null;
}

const MovingLampLight = memo(function MovingLampLight({ object, active, editingObject, config, spotlightPose, castShadows = false, offsetX = 0 }: Omit<Props, 'active'> & { active: ISharedValue<boolean>; config: NonNullable<ReturnType<typeof lampLightConfig>>; offsetX?: number }) {
  'use no memo';
  const { lightManager, scene } = useFilamentContext();
  // Pose changes update the same light handle, including slider previews.
  const light = useLightEntity(lightManager, { ...config, castShadows: castShadows && lightManager.shadowMapsSupported === true,
    position: [0, 0, 0], direction: [0, -1, 0] });
  useEntityInScene(scene, light);
  const applied = useSharedValue<number[]>([]);
  // Refresh and light recreation replace the native entity, even at the same pose.
  useEffect(() => { applied.value = []; }, [applied, light]);
  // Capture numbers, not JS array iterators, across the native runtime boundary.
  const px = config.position[0], py = config.position[1], pz = config.position[2];
  const dx = config.direction[0], dy = config.direction[1], dz = config.direction[2];
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!active.value) return;
    const preview = nativeRoomPreview(editingObject?.value, object.instanceId);
    const aim = spotlightPose?.value;
    const aimed = aim?.instanceId === object.instanceId;
    const { position, direction } = preview || aimed ? lampLightPose({ ...object, ...preview,
      spotlightAngle: aimed ? aim.angle : object.spotlightAngle, spotlightSwivel: aimed ? aim.swivel : object.spotlightSwivel }, offsetX)
      : { position: [px, py, pz], direction: [dx, dy, dz] };
    const values = [position[0], position[1], position[2], direction[0], direction[1], direction[2]];
    let changed = false;
    for (let i = 0; i < 6; i++) if (values[i] !== applied.value[i]) changed = true;
    if (!changed) return;
    applied.value = values;
    lightManager.setPosition(light, position as unknown as Float3[]);
    if (object.modelId.startsWith('wallSpot')) lightManager.setDirection(light, direction as unknown as Float3[]);
  }, [active, px, py, pz, dx, dy, dz, offsetX, editingObject, spotlightPose, object, applied, lightManager, light]);
  return null;
});
