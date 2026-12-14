import type { SpotlightAim } from '@/utils/native-spotlight-aim';
/* Native positions are updated on Filament's drawing thread. */
/* eslint-disable react-hooks/immutability */
import { memo, useEffect, useMemo } from 'react';
import { RenderCallbackContext, useEntityInScene, useFilamentContext, useLightEntity, useWorkletEffect, type Float3 } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import { lampLightConfig, lampLightPose, LINEAR_LAMP_DIFFUSERS } from '@/utils/native-lamp-light';
import { nativeRoomPreview } from '@/utils/native-room-preview';
import type { NativeRoomObject } from '@/utils/native-room-world';

type Props = { castShadows?: boolean; spotlightPose?: ISharedValue<SpotlightAim | undefined>; object: NativeRoomObject; active: boolean; editingObject?: ISharedValue<NativeRoomObject | undefined> };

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
    // Keep a single shadow map per fixture even when the beam is split.
    return <>{segments.map(({ offsetX, config }, index) => {
      return <MovingLampLight key={index} object={object} active={drawing} editingObject={editingObject}
        castShadows={castShadows && config.type === 'spot' && index === Math.floor(segments.length / 2)}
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
  const applied = useSharedValue<number[] | undefined>(undefined);
  // Capture numbers, not JS array iterators, across the native runtime boundary.
  const px = config.position[0], py = config.position[1], pz = config.position[2];
  const dx = config.direction[0], dy = config.direction[1], dz = config.direction[2];
  // An empty array records the saved pose. Invalidate on a move or a new light.
  useEffect(() => { applied.value = undefined; }, [applied, light, px, py, pz, dx, dy, dz]);
  // Most lamps only need their saved pose on mount and after a drag.
  // Keep the same native light handle when the editor opens and closes.
  const spot = object.modelId.startsWith('wallSpot');
  const live = !!editingObject || (spot && !!spotlightPose);
  useWorkletEffect(() => {
    'worklet';
    if (live) return;
    lightManager.setPosition(light, [px, py, pz] as unknown as Float3[]);
    if (spot) lightManager.setDirection(light, [dx, dy, dz] as unknown as Float3[]);
  });
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!active.value) return;
    const preview = nativeRoomPreview(editingObject?.value, object.instanceId);
    const aim = spotlightPose?.value;
    const aimed = aim?.instanceId === object.instanceId;
    const prior = applied.value;
    if (!preview && !aimed && prior?.length === 0) return;
    const { position, direction } = preview || aimed ? lampLightPose({ ...object, ...preview,
      spotlightAngle: aimed ? aim.angle : object.spotlightAngle, spotlightSwivel: aimed ? aim.swivel : object.spotlightSwivel }, offsetX)
      : { position: [px, py, pz], direction: [dx, dy, dz] };
    if (preview || aimed) {
      const values = [...position, ...direction];
      if (prior?.length && values.every((v, i) => v === prior[i])) return;
      applied.value = values;
    } else applied.value = [];
    lightManager.setPosition(light, position as unknown as Float3[]);
    if (spot) lightManager.setDirection(light, direction as unknown as Float3[]);
  }, [active, px, py, pz, dx, dy, dz, offsetX, editingObject, spotlightPose, object, applied, lightManager, light, spot], live);
  return null;
});
