/** Keep valid IDs once, in catalog order, including items already in use by older saves. */
export function unlockedItems<T extends string>(
  catalog: readonly T[],
  saved: unknown,
  inUse: readonly (string | undefined)[],
): T[] {
  const owned = new Set<unknown>(Array.isArray(saved) ? saved : []);
  for (const id of inUse) owned.add(id);
  return catalog.filter(id => owned.has(id));
}

/** Older saves may omit quantities. Every owned copy already in the room must be retained. */
export function normalizeQuantities<T extends string>(
  saved: unknown,
  unlocked: readonly T[],
  resolveId: (raw: string) => T | undefined,
  placedCount: (id: T) => number,
): Record<string, number> {
  const quantities: Record<string, number> = {};
  if (saved && typeof saved === "object") {
    for (const [raw, count] of Object.entries(saved)) {
      const id = resolveId(raw);
      // Old furniture packs listed several orientations of the same item.
      if (id && typeof count === "number" && count > 0) quantities[id] = (quantities[id] ?? 0) + count;
    }
  }
  for (const id of unlocked) {
    quantities[id] = Math.max(1, quantities[id] ?? 0, placedCount(id));
  }
  return quantities;
}
