/* Filament's rendering thread owns the ripple clock. */
/* eslint-disable react-hooks/immutability */
import { FURNISHED } from '@/constants/apartment-layout';
import { corniceScale } from '@/utils/apartment-walls';
import type { WallMotion } from './use-apartment-walls';
import { memo, useMemo } from 'react';
import { RenderCallbackContext, useEntityInScene, useFilamentContext, useModel, useWorkletEffect, type Entity, type Float3 } from 'react-native-filament';
import { useSharedValue } from 'react-native-worklets-core';
import source from '@/assets/3d/native/wall-weather.glb';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import type { WorldClock } from '@/utils/world-clock';
import { worldWeather } from '@/utils/world-weather';
import { useModelShadows } from './use-model-shadows';

// The same shell fits every wall/floor combination. Mount only the active
// weather layer, even in rooms without a window. Store previews stay dry.
export const NativeWallWeather = memo(function NativeWallWeather({ clock, active, reduceMotion, motion }: {
  motion?: WallMotion;
  clock?: WorldClock; active: boolean; reduceMotion: boolean;
}) {
  const { scene, transformManager } = useFilamentContext();
  const model = useModel(source, { addToScene: false });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset);
  const now = useWorldClockNow(5000, active && !!clock && (clock.weather ?? 'auto') === 'auto');
  const weather = clock ? worldWeather(clock, Math.max(now, clock.realMs)) : 'clear';
  const trim = useMemo(() => asset?.getFirstEntityByName('Wall trim'), [asset]);
  const layer = useMemo(() => weather === 'clear' ? undefined : asset?.getFirstEntityByName(weather), [asset, weather]);
  // Capture the authored centres once. Re-entering rain must not reuse a sunken ring.
  const rings = useMemo(() => Array.from({ length: 5 }, (_, i) => asset?.getFirstEntityByName('Ripple ' + i))
    .flatMap(entity => entity ? [{ entity, origin: transformManager.getTransform(entity).translation }] : []),
  [asset, transformManager]);
  // The trim and its weather form one L. Unroll both legs from the corner.
  const prior = useSharedValue({ x: 1, z: 1, id: -1 });
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!asset?.isValid) return;
    const extent = motion && (motion.left || motion.back) ? corniceScale(motion.progress.value) : 1;
    const x = motion?.onlyWall === 0 ? .045 : extent * (motion?.backWidth ?? FURNISHED) / FURNISHED;
    const z = motion?.onlyWall === 2 ? .045 : extent;
    const root = asset.getRoot(), last = prior.value;
    if (last.x === x && last.z === z && last.id === root.id) return;
    prior.value = { x, z, id: root.id };
    transformManager.setTransform(root, transformManager.createIdentityMatrix()
      .scaling([x, 1, z]).translate([-2.46 * (1 - x), 0, -2.46 * (1 - z)]));
  }, [asset, motion, prior, transformManager]);
  useEntityInScene(scene, trim);
  useEntityInScene(scene, layer);
  return rings.length > 0 && weather === 'rain' && active && !reduceMotion ? <RainRipples rings={rings}/> : null;
});

function RainRipples({ rings }: { rings: { entity: Entity; origin: Float3 }[] }) {
  const { scene, transformManager } = useFilamentContext();
  const identity = useMemo(() => transformManager.createIdentityMatrix(), [transformManager]);
  useWorkletEffect(() => {
    'worklet';
    const entities = rings.map(ring => ring.entity);
    scene.addEntities(entities);
    return () => { 'worklet'; scene.removeEntities(entities); };
  });
  const seconds = useSharedValue(0);
  RenderCallbackContext.useRenderCallback(({ timeSinceLastFrame }) => {
    'worklet';
    const time = seconds.value + Math.min(.1, timeSinceLastFrame);
    seconds.value = time;
    for (let i = 0; i < rings.length; i++) {
      const { entity, origin: [x, y, z] } = rings[i];
      const phase = (time / (1.3 + i * .12) + .38 * i) % 1;
      const scale = .05 + .95 * phase;
      // Let the expanding ring sink just below the puddle before the next drop.
      transformManager.setTransform(entity, identity.scaling([scale, 1, scale]).translate([x, y - .016 * phase ** 3, z]));
    }
  }, [identity, rings, seconds, transformManager]);
  return null;
}
