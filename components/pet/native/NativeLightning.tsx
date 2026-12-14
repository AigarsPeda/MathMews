/* One drawing-thread storm clock synchronizes every window in the room. */
/* eslint-disable react-hooks/immutability */
import { RenderCallbackContext } from 'react-native-filament';
import type { ISharedValue } from 'react-native-worklets-core';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import { weatherLightning, worldWeather } from '@/utils/world-weather';
import type { WorldClock } from '@/utils/world-clock';

export function NativeLightning({ clock, active, reduceMotion, flash }: {
  clock: WorldClock; active: boolean; reduceMotion: boolean; flash: ISharedValue<number>;
}) {
  const now = useWorldClockNow(5000, active);
  const weather = worldWeather(clock, Math.max(now, clock.realMs));
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!active) return;
    // Room stages sleep independently. Align flashes to one real-time
    // timeline so a freshly focused room cannot restart or miss a storm.
    const next = weather === 'rain' && !reduceMotion ? weatherLightning(weather, Date.now() / 1000) : 0;
    if (next !== flash.value) flash.value = next;
  }, [active, reduceMotion, weather, flash]);
  return null;
}
