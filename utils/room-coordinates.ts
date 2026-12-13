import type { RoomItemOffset } from '@/types/game';

export type RoomPoint = { x: number; y: number };

export function roomOffsetToPoint(offset: RoomItemOffset, width: number, height: number, size: number): RoomPoint {
  // Mirror the saved anchor denominator even on short viewports with large windows.
  return { x: offset.x * Math.max(1, (width - size) / 2), y: offset.y * Math.max(1, (height - size) / 2) };
}
