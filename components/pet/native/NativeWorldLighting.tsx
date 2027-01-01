import { windowCurtains, type CurtainProgress } from '@/utils/native-curtains';
/* Filament's render callback owns native light updates. */
/* eslint-disable react-hooks/immutability */
import { EnvironmentalLight, RenderCallbackContext, useEntityInScene, useFilamentContext, useLightEntity } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import { useEffect, useMemo } from 'react';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import { worldDaylight, type WorldClock } from '@/utils/world-clock';
import { weatherTransmission, worldWeather } from '@/utils/world-weather';
import { isWindowLightSource } from '@/utils/native-window-light';
import type { NativeRoomObject } from '@/utils/native-room-world';
import type { RugSurface } from '@/utils/native-ground-support';
import type { RoomViewport } from '@/utils/native-room-camera';
import type { ApartmentFloor } from '@/constants/apartment-layout';
import { DINING_SKYLIGHT, GLASS_BAYS, relativePoint } from '@/utils/apartment-lighting';
import { NativeFloorWeather } from './NativeFloorWeather';
import { NativeWindowLight } from './NativeWindowLight';

const ENVIRONMENT = { uri: 'RNF_default_env_ibl.ktx' };

export type Daylight = ISharedValue<{ daylight: number; transmission?: number }>;
type Props = {
  overheadLight?: boolean;
  clock: WorldClock; active: boolean; lightning?: ISharedValue<number>;
  curtainProgress?: ISharedValue<CurtainProgress>; objects?: NativeRoomObject[];
  editingObject?: ISharedValue<NativeRoomObject | undefined>;
  viewport?: ISharedValue<RoomViewport & { roomWeight?: number }>;
  origin?: ApartmentFloor; reduceMotion?: boolean; rugs?: RugSurface[];
  renderSurroundings?: (level: Daylight) => React.ReactNode;
};

export function NativeWorldLighting({ overheadLight = false, viewport, clock, active, objects = [], editingObject, curtainProgress, lightning, origin, rugs, reduceMotion = false, renderSurroundings }: Props) {
  const bays = useMemo(() => origin ? [...GLASS_BAYS, DINING_SKYLIGHT].map(bay => ({
    ...bay, position: relativePoint(bay.position, origin),
  })) : [], [origin]);
  const windows = useMemo(() => objects.filter(object => isWindowLightSource(object.modelId)).map(object => ({ object, curtains: windowCurtains(object, objects) })), [objects]);
  const now = useWorldClockNow(5000, active);
  const target = worldDaylight(clock, Math.max(now, clock.realMs));
  const weather = worldWeather(clock, Math.max(now, clock.realMs));
  const transmission = weatherTransmission(weather);
  const level = useSharedValue({ daylight: target, transmission, applied: -1, appliedTransmission: -1, follow: 0 });
  const { lightManager, scene } = useFilamentContext();
  // In the apartment, light enters through the windows and skylight.
  // Use the directional light as fill instead of casting a second set of
  // shadows across every room. Standalone previews keep their sun map.
  // A steeper key and diffuse fill soften the airborne silhouette on
  // the two walls behind the shelf exercise.
  const sun = useLightEntity(lightManager, { type: 'directional', intensity: 1000,
    direction: origin ? [-.22, -1, -.92] : overheadLight ? [-.68, -1, -.68] : [-1, -1, -1], castShadows: !origin && lightManager.shadowMapsSupported === true });
  // One broad skylight in a fixed position above the plan. A room-local
  // fill would follow the player and brighten the floor after every snap.
  const fillScale = origin ? 6 : 1;
  const fill = useLightEntity(lightManager, { type: 'point', intensity: 10_000,
    position: origin ? relativePoint([7, 14, 8], origin) : [3.5, 4, 3.5],
    falloffRadius: origin ? 34 : 14, castShadows: false });
  useEntityInScene(scene, sun);
  useEntityInScene(scene, fill);
  useEffect(() => { level.value = { ...level.value, applied: -1 }; }, [level, sun, fill, active]);
  RenderCallbackContext.useRenderCallback(({ timeSinceLastFrame }) => {
    'worklet';
    if (!active) return;
    const current = level.value;
    // Fade in a little of the existing skylight with the chase lens.
    // Leave the actual sky, windows, lamps and ordinary room unchanged.
    const follow = origin && target < .1 ? 1 - (viewport?.value.roomWeight ?? 1) : 0;
    if (current.follow === follow && current.daylight === target && current.transmission === transmission && Math.abs(current.applied - target) < .001) return;
    const delta = target - current.daylight;
    // Initialize/resume at the current time; only an already visible room fades.
    const next = current.applied < 0 || Math.abs(delta) < .0001 ? target
      : current.daylight + delta * (1 - Math.exp(-Math.min(.1, timeSinceLastFrame) * 3));
    const clouds = current.applied < 0 || Math.abs(transmission - current.transmission) < .0001 ? transmission
      : current.transmission + (transmission - current.transmission) * (1 - Math.exp(-Math.min(.1, timeSinceLastFrame) * 1.5));
    const changed = current.follow !== follow || Math.abs(next - current.applied) >= .001 || Math.abs(clouds - current.appliedTransmission) >= .001;
    level.value = { daylight: next, transmission: clouds, follow, applied: changed ? next : current.applied,
      appliedTransmission: changed ? clouds : current.appliedTransmission };
    if (!changed) return;
    const warmth = Math.max(0, 1 - Math.abs(next - .35) / .35);
    const color: [number, number, number] = [.48 + .52 * next + .1 * warmth, .58 + .38 * next - .12 * warmth, 1 - .1 * next - .38 * warmth];
    // Clouds scatter direct sunlight. Keep the furniture legible under
    // overcast skies while reducing the contrast of directional shadows.
    const diffuse = origin ? 1 - clouds : overheadLight ? .18 : 0;
    lightManager.setIntensity(sun, (1000 + 99_000 * next) * clouds * (1 - 1.38 * diffuse));
    const fillDaylight = next + .094 * follow * Math.max(0, 1 - next * 10);
    lightManager.setIntensity(fill, (10_000 + 5_000_000 * fillDaylight) * clouds * fillScale * (1 + 1.6 * diffuse));
    lightManager.setColor(sun, color);
    lightManager.setColor(fill, color);
  }, [active, target, transmission, level, lightManager, sun, fill, fillScale, origin, overheadLight, viewport]);
  // Load the environment once. Changing its intensity would reload native textures.
  return <>
    <EnvironmentalLight source={ENVIRONMENT} intensity={overheadLight ? 18500 : 2200}/>
    {origin && <NativeFloorWeather origin={origin} weather={weather} daylight={level} lightning={lightning}
      windows={windows} rugs={rugs} editingObject={editingObject} curtainProgress={curtainProgress}
      active={active} reduceMotion={reduceMotion}/>}
    {/* One map per fixed opening. The corner fill shares its two adjacent windows. */}
    {bays.map(bay => <NativeWindowLight viewport={viewport} key={bay.id} bay={bay} daylight={level} active={active} lightning={lightning}
      castShadows={bay.id !== 'livingRoom-SE'}/>)}
    {renderSurroundings?.(level)}
    {windows.map(({ object, curtains }) =>
      <NativeWindowLight viewport={viewport} key={object.instanceId} object={object} castShadows={!!origin} curtains={curtains} curtainProgress={curtainProgress} lightning={lightning} editingObject={editingObject} daylight={level} active={active}/>)}
  </>;
}
