/* Filament's rendering thread owns the ripple clock. */
/* eslint-disable react-hooks/immutability */
import { FURNISHED, PLAN_ROOMS, type ApartmentFloor } from '@/constants/apartment-layout';
import { corniceScale, hasApartmentWall } from '@/utils/apartment-walls';
import { CutawayContext, foregroundMotion, type WallMotion } from './use-apartment-walls';
import { memo, useContext, useMemo } from 'react';
import { RenderCallbackContext, useEntityInScene, useFilamentContext, useModel, useWorkletEffect, type Entity, type Float3 } from 'react-native-filament';
import { useSharedValue } from 'react-native-worklets-core';
import source from '@/assets/3d/native/wall-weather.glb';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import type { WorldClock } from '@/utils/world-clock';
import { worldWeather } from '@/utils/world-weather';
import { useModelShadows } from './use-model-shadows';

type Cornice = {
  x: number; z: number; motion?: WallMotion;
  get: (name: string) => Entity | undefined;
};

// Every camera sees the same wall caps. Instances share one mesh and texture
// set, and only the active room animates rain ripples.
export const NativeWallWeather = memo(function NativeWallWeather({ clock, active, reduceMotion, origin, showNeighbors }: {
  origin?: ApartmentFloor; showNeighbors?: boolean;
  clock?: WorldClock; active: boolean; reduceMotion: boolean;
}) {
  const { nameComponentManager } = useFilamentContext();
  const cuts = useContext(CutawayContext);
  const model = useModel(source, { addToScene: false, instanceCount: origin ? PLAN_ROOMS.length : 1 });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset);
  const now = useWorldClockNow(5000, active && !!clock && (clock.weather ?? 'auto') === 'auto');
  const weather = clock ? worldWeather(clock, Math.max(now, clock.realMs)) : 'clear';
  const rooms = useMemo(() => {
    if (!asset) return [];
    if (!origin) return [{ id: undefined, x: 0, z: 0, get: (name: string) => asset.getFirstEntityByName(name) }];
    return asset.getAssetInstances().map((instance, i) => {
      const room = PLAN_ROOMS[i];
      const entities = new Map(instance.getEntities().map(e => [nameComponentManager.getEntityName(e), e]));
      return {
        id: room.id, x: room.x - origin.x, z: room.z - origin.z,
        motion: { ...foregroundMotion(cuts, room), onlyWall: room.onlyWall, backWidth: room.backWidth },
        get: (name: string) => entities.get(name),
      };
    });
  }, [asset, origin, cuts, nameComponentManager]);
  return <>{rooms.map(room => (showNeighbors || room.id === origin?.id) &&
    <WallCap key={room.id ?? 'preview'} room={room} weather={weather}
      ripples={room.id === origin?.id && active && !reduceMotion && weather === 'rain'}/>)}</>;
});

function WallCap({ room: { get, x, z, motion }, weather, ripples }: {
  room: Cornice; weather: string; ripples: boolean;
}) {
  const { scene, transformManager } = useFilamentContext();
  const north = hasApartmentWall(motion?.onlyWall, 2), west = hasApartmentWall(motion?.onlyWall, 0);
  const nodes = useMemo(() => ({
    back: get('Cornice N'), left: get('Cornice W'),
    trimN: get('Wall trim N'), trimW: get('Wall trim W'),
  }), [get]);
  const layers = useMemo(() => weather === 'clear' ? undefined :
    { back: get(weather + ' N'), left: get(weather + ' W') }, [get, weather]);
  useEntityInScene(scene, north ? nodes.trimN : undefined);
  useEntityInScene(scene, west ? nodes.trimW : undefined);
  useEntityInScene(scene, north ? layers?.back : undefined);
  useEntityInScene(scene, west ? layers?.left : undefined);
  // Capture the authored centres once, before the first ripple is animated.
  const rings = useMemo(() => Array.from({ length: 5 }, (_, i) =>
    (i < 2 ? north : west) ? get('Ripple ' + i) : undefined)
    .flatMap(entity => entity ? [{ entity, origin: transformManager.getTransform(entity).translation }] : []),
  [get, transformManager, north, west]);
  return <>
    {motion && nodes.back && nodes.left &&
      <CapPose x={x} z={z} motion={motion} back={nodes.back} left={nodes.left}/>}
    {ripples && rings.length > 0 && <RainRipples rings={rings}/>}
  </>;
}

function CapPose({ x, z, motion, back, left }: {
  x: number; z: number; motion: WallMotion; back: Entity; left: Entity;
}) {
  const { transformManager } = useFilamentContext();
  const prior = useSharedValue({ w: -1, n: -1, id: -1 });
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    const n = corniceScale(motion.back?.value ?? 1) * (motion.backWidth ?? FURNISHED) / FURNISHED;
    const w = corniceScale(motion.left?.value ?? 1);
    const last = prior.value;
    if (last.n === n && last.w === w && last.id === back.id) return;
    prior.value = { n, w, id: back.id };
    // Each half has its own parent. Moving the left wall must never change
    // the thickness or the finish of the perpendicular wall.
    transformManager.setTransform(back, transformManager.createIdentityMatrix()
      .scaling([n, 1, 1]).translate([x - 2.46 * (1 - n), n <= .001 ? -100 : 0, z]));
    transformManager.setTransform(left, transformManager.createIdentityMatrix()
      .scaling([1, 1, w]).translate([x, w <= .001 ? -100 : 0, z - 2.46 * (1 - w)]));
  }, [x, z, back, left, motion, prior, transformManager]);
  return null;
}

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
