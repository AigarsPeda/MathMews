import { BlendColor, Canvas, Group, Image, Skia, useImage } from '@shopify/react-native-skia';
import { getCatRoomSource } from '@/constants/cat-rooms';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import { worldDaylight, type WorldClock } from '@/utils/world-clock';
import { weatherTransmission, worldWeather, type WeatherKind } from '@/utils/world-weather';

// All room renders use the same orthographic camera. Clip just below the
// skirting so the second sprite contributes only the floor to simple graphics.
export function RoomFloorOverlay({ floorId, size, top }: { floorId: string; size: number; top: number }) {
  const image = useImage(getCatRoomSource(floorId));
  if (!image) return null;
  const path = Skia.Path.Make();
  path.moveTo(.5 * size, .389 * size);
  path.lineTo(.941 * size, .599 * size);
  path.lineTo(.5 * size, .809 * size);
  path.lineTo(.059 * size, .599 * size);
  path.close();
  return <Canvas pointerEvents="none" style={{ position: 'absolute', width: size, height: size, top }}>
    <Group clip={path}><Image image={image} x={0} y={0} width={size} height={size} fit="contain" /></Group>
  </Canvas>;
}

// Static renders of the same trim and weather as the native room. Simple
// graphics only decodes the selected overlay and never starts a particle loop.
const wallOverlays: Record<WeatherKind, number> = {
  clear: require('@/assets/3d/wall-weather/clear.webp'),
  snow: require('@/assets/3d/wall-weather/snow.webp'),
  rain: require('@/assets/3d/wall-weather/rain.webp'),
  leaves: require('@/assets/3d/wall-weather/leaves.webp'),
};

export function WorldRoomTint({ clock, roomId, size, top }: { clock: WorldClock; roomId?: string; size: number; top: number }) {
  const now = useWorldClockNow(5000);
  const image = useImage(getCatRoomSource(roomId));
  const time = Math.max(now, clock.realMs);
  const weather = worldWeather(clock, time);
  const trim = useImage(wallOverlays[weather]);
  const darkness = (1 - worldDaylight(clock, time) * weatherTransmission(weather)) * .48;
  const tint = `rgba(24, 48, 87, ${darkness})`;
  return <Canvas pointerEvents="none" style={{ position: 'absolute', width: size, height: size, top }}>
    {image && <Image image={image} x={0} y={0} width={size} height={size} fit="contain">
      <BlendColor color={tint} mode="srcIn"/>
    </Image>}
    {trim && <Image image={trim} x={0} y={0} width={size} height={size} fit="contain">
      <BlendColor color={tint} mode="srcATop"/>
    </Image>}
  </Canvas>;
}
