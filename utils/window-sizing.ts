import { isWindowFixture } from '@/utils/apartment-windows';
import { getDecorationDisplaySize } from '@/constants/cat-decorations';
import { DECORATION_SCALE_MIN, DECORATION_SCALE_STEP, getPlacedDecorationScale, getPlacedDecorationSpriteId, getPlacedDecorationWallFlipped, supportsWallFit, WINDOW_SCALE_MAX } from '@/constants/decoration-variants';
import { WALL_PLACEMENT_BOTTOM, WALL_PLACEMENT_MAX, WALL_PLACEMENT_MIN, WALL_PLACEMENT_TOP } from '@/constants/room-geometry';
import type { PlacedDecoration } from '@/types/game';
import { NATIVE_MODEL_CATALOG, ROOM_SPAN } from '@/utils/native-room-geometry';

/** Convert the physical frame (including sill or rod) to whole editor steps.
 * A saved room can be opened on a narrower screen than the one it was made on. */
export function wallScaleLimit(id: string, width: number, sizeScale: number, wallEnd = WALL_PLACEMENT_MAX) {
  const model = NATIVE_MODEL_CATALOG[id];
  const unit = getDecorationDisplaySize(id) * sizeScale * ROOM_SPAN / (Math.max(1, width) * model.renderScale);
  const max = Math.min(WINDOW_SCALE_MAX,
    (wallEnd - WALL_PLACEMENT_MIN) / ((model.max[0] - model.min[0]) * unit),
    (WALL_PLACEMENT_TOP - WALL_PLACEMENT_BOTTOM) / ((model.max[1] - model.min[1]) * unit));
  return Math.max(DECORATION_SCALE_MIN, Math.floor(max / DECORATION_SCALE_STEP + 1e-6) * DECORATION_SCALE_STEP);
}

export function fitToViewport(item: PlacedDecoration, width: number, sizeScale: number, backWallEnd?: number, leftWindowEnd?: number): PlacedDecoration {
  if (!width || !supportsWallFit(item.decorationId)) return item;
  const leftEnd = isWindowFixture(item.decorationId) ? leftWindowEnd : undefined;
  const limit = wallScaleLimit(getPlacedDecorationSpriteId(item), width, sizeScale, getPlacedDecorationWallFlipped(item) ? leftEnd : backWallEnd);
  return getPlacedDecorationScale(item) > limit ? { ...item, scale: limit } : item;
}
