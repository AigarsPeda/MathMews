import { BlendColor, Canvas, Group, Image, Skia, useImage } from '@shopify/react-native-skia';
import { getCatRoomSource } from '@/constants/cat-rooms';
import { useWorldClockNow } from '@/hooks/use-world-clock-now';
import { worldDaylight, type WorldClock } from '@/utils/world-clock';
import { weatherTransmission, worldWeather } from '@/utils/world-weather';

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

export function WorldRoomTint({ clock, roomId, size, top }: { clock: WorldClock; roomId?: string; size: number; top: number }) {
  const now = useWorldClockNow(5000);
  const image = useImage(getCatRoomSource(roomId));
  const daylight = worldDaylight(clock, Math.max(now, clock.realMs));
  const transmission = weatherTransmission(worldWeather(clock, Math.max(now, clock.realMs)));
  return <Canvas pointerEvents="none" style={{ position: 'absolute', width: size, height: size, top, opacity: (1 - daylight * transmission) * .48 }}>
    {image && <Image image={image} x={0} y={0} width={size} height={size} fit="contain">
      <BlendColor color="#183057" mode="srcIn"/>
    </Image>}
  </Canvas>;
}
