/* Filament owns the texture coordinates and light levels on the drawing thread. */
import { memo, useMemo } from 'react';
import { RenderCallbackContext, useEntityInScene, useFilamentContext, useModel, useWorkletEffect, type Entity, type Float4 } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import source from '@/assets/3d/native/floor-weather.glb';
import type { ApartmentFloor } from '@/constants/apartment-layout';
import { curtainLightTransmission, type CurtainCoverage, type CurtainProgress } from '@/utils/native-curtains';
import type { RugSurface } from '@/utils/native-ground-support';
import type { NativeRoomObject } from '@/utils/native-room-geometry';
import { nativeRoomPreview } from '@/utils/native-room-preview';
import { windowFloorPose, windowGlass } from '@/utils/native-window-light';
import type { WeatherKind } from '@/utils/world-weather';
import type { Daylight } from './NativeWorldLighting';

type Opening = { object: NativeRoomObject; curtains: CurtainCoverage[] };
type Props = {
  origin: ApartmentFloor; weather: WeatherKind; daylight: Daylight; lightning?: ISharedValue<number>;
  active: boolean; reduceMotion: boolean;
  curtainProgress?: ISharedValue<CurtainProgress>; rugs?: RugSurface[];
  editingObject?: ISharedValue<NativeRoomObject | undefined>;
};
const NO_RUGS: RugSurface[] = [];

// One set of textures for the entire apartment. Instance zero contains
// the fixed bays, each placed window has its own pose and curtain opacity.
export const NativeFloorWeather = memo(function NativeFloorWeather({
  windows, ...props
}: Props & { windows: Opening[] }) {
  const { nameComponentManager } = useFilamentContext();
  const model = useModel(source, { addToScene: false, instanceCount: windows.length + 1 });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  const instances = useMemo(() => asset?.getAssetInstances().map(instance => ({
    root: instance.getRoot(),
    entities: new Map(instance.getEntities().map(e => [nameComponentManager.getEntityName(e), e])),
  })), [asset, nameComponentManager]);
  return <>{instances?.slice(0, windows.length + 1).map(({ root, entities }, i) => {
    const opening = i === 0 ? undefined : windows[i - 1];
    return <Projection key={root.id + ':' + (opening?.object.modelId ?? 'fixed')}
      root={root} entities={entities} opening={opening} phase={i * 17} {...props}/>;
  })}</>;
});

function Projection({
  origin, weather, daylight, lightning, active, reduceMotion, opening, root, entities, phase,
  curtainProgress, editingObject, rugs = NO_RUGS,
}: Props & { root: Entity; entities: Map<string | undefined, Entity>; opening?: Opening; phase: number }) {
  const { scene, transformManager, renderableManager } = useFilamentContext();
  const object = opening?.object, curtains = opening?.curtains;
  const instanceId = object?.instanceId, modelId = object?.modelId;
  const glass = useMemo(() => modelId ? windowGlass(modelId) : undefined, [modelId]);
  const prefix = glass ? 'glass ' : '';
  const layers = useMemo(() => {
    const layer = (name: string) => {
      const entity = entities.get(prefix + name)!;
      return { entity, material: renderableManager.getMaterialInstanceAt(entity, 0) };
    };
    return { frame: layer('frame'), rain: layer('rain'), snow: layer('snow'), leaves: layer('leaves') };
  }, [entities, prefix, renderableManager]);
  const frame = layers.frame;
  const pattern = weather === 'clear' ? undefined : layers[weather];
  const last = useSharedValue({ light: -1, transmission: -1, time: 0, applied: -1, id: -1, pattern: -1, preview: false });
  const identity = useMemo(() => transformManager.createIdentityMatrix(), [transformManager]);
  const saved = useMemo(() => {
    if (!object || !glass) return identity.translate([-origin.x, 0, -origin.z]);
    const pose = windowFloorPose(object, glass, rugs);
    return identity.scaling(pose.scale).rotate(pose.heading, [0, 1, 0]).translate(pose.position);
  }, [identity, origin, glass, object, rugs]);
  useWorkletEffect(() => {
    'worklet';
    transformManager.setTransform(root, saved);
    if (glass) {
      const { u, v, du, dv } = glass.region;
      layers.frame.material.setMat3fParameter('baseColorUvMatrix', [du, 0, u, 0, dv, v, 0, 0, 1]);
    }
    for (const { entity } of [layers.frame, layers.rain, layers.snow, layers.leaves]) {
      renderableManager.setCastShadow(entity, false);
      renderableManager.setReceiveShadow(entity, false);
    }
  });
  useEntityInScene(scene, frame.entity);
  useEntityInScene(scene, pattern?.entity);
  RenderCallbackContext.useRenderCallback(({ timeSinceLastFrame }) => {
    'worklet';
    if (!active) return;
    const previous = last.value;
    const preview = instanceId ? nativeRoomPreview(editingObject?.value, instanceId) : undefined;
    if (preview && glass) {
      const pose = windowFloorPose(preview, glass, rugs);
      transformManager.setTransform(root, identity.scaling(pose.scale).rotate(pose.heading, [0, 1, 0]).translate(pose.position));
    } else if (previous.preview) transformManager.setTransform(root, saved);
    const transmission = (glass?.transmission ?? 1) *
      (curtains?.length ? curtainLightTransmission(curtains, curtainProgress?.value ?? {}) : 1);
    const id = frame.entity.id, kind = pattern?.entity.id ?? -1;
    const changed = previous.id !== id || previous.pattern !== kind || previous.transmission !== transmission;
    const flash = lightning?.value ?? 0;
    const sun = daylight.value.daylight;
    const light = sun + 2 * flash;
    const moving = !!pattern && !reduceMotion;
    if (!changed && !moving && !!preview === previous.preview && Math.abs(light - previous.light) < .001) return;
    const time = moving ? previous.time + Math.min(.1, timeSinceLastFrame) : 0;
    const fps = weather === 'rain' ? 15 : weather === 'snow' ? 17 : 13;
    const applied = (Math.floor(time * fps) + phase) % 64;
    let sampled = previous.light;
    if (changed || Math.abs(light - previous.light) >= .001) {
      sampled = light;
      const brightness = .09 + .91 * sun;
      const color: Float4 = weather === 'rain' ? [.45, .72, 1, .17]
        : weather === 'snow' ? [.69, .86, 1, .24]
        : weather === 'leaves' ? [1, .67, .27, .27]
        : glass ? [1, .92, .68, .47] : [1, .82, .46, .33];
      frame.material.setFloat4Parameter('baseColorFactor', [
        color[0] * brightness + .4 * flash, color[1] * brightness + .6 * flash,
        color[2] * brightness + .8 * flash, (color[3] * (.6 + .4 * sun) + .18 * flash) * transmission,
      ]);
      if (pattern) {
        const value = .065 + .935 * sun + .55 * flash;
        const alpha = weather === 'rain' ? .34 : weather === 'snow' ? .70 : .47;
        const exposure = Math.min(1, .54 + .46 * sun + .3 * flash);
        pattern.material.setFloat4Parameter('baseColorFactor', [value, value, value, alpha * exposure * transmission ** 2]);
      }
    }
    if (pattern && (changed || previous.applied !== applied)) {
      // Filament's glTF shader multiplies the UV row vector on the left.
      const { u, v, du, dv } = glass?.region ?? { u: 0, v: 0, du: 1, dv: 1 };
      pattern.material.setMat3fParameter('baseColorUvMatrix',
        [du/8, 0, (applied%8+u)/8, 0, dv/8, (Math.floor(applied/8)+v)/8, 0, 0, 1]);
    }
    // eslint-disable-next-line react-hooks/immutability -- This state belongs to the Filament worklet.
    last.value = { id, pattern: kind, light: sampled, time, applied, transmission, preview: !!preview };
  }, [active, frame, pattern, last, lightning, daylight, reduceMotion, weather, phase, instanceId, glass, curtains,
    curtainProgress, editingObject, identity, saved, root, transformManager, rugs]);
  return null;
}
