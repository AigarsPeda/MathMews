import { normalizeQuantities } from "@/utils/store-inventory";
import { isCatToyId, type CatToyId } from "@/constants/cat-toys";
import type { PlacedToy, Progress } from "@/types/game";
import { countPlacedToys } from "@/utils/room-placement";

export function getToyOwnedCount(
  toyId: CatToyId,
  progress: Pick<Progress, "toysUnlocked" | "toyQuantities">,
): number {
  if (!progress.toysUnlocked.includes(toyId)) {
    return 0;
  }

  const saved = progress.toyQuantities?.[toyId];
  return typeof saved === "number" && saved > 0 ? saved : 1;
}

export function normalizeToyQuantities(
  value: unknown,
  toysUnlocked: CatToyId[],
  placedToys: PlacedToy[] = [],
): Record<string, number> {
  return normalizeQuantities(value, toysUnlocked, id => isCatToyId(id) ? id : undefined,
    id => countPlacedToys(id, placedToys));
}
