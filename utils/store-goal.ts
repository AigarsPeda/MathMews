import { getStoreCoinPrice } from "@/utils/store-catalog";
import type { Progress } from "@/types/game";

export function getStoreGoalDetails(goal: Progress["storeGoal"], coins: number, t: (key: string, options?: Record<string, unknown>) => string,
  amount = goal ? getStoreCoinPrice(goal.kind, goal.id) : undefined) {
  if (!goal) return null;
  if (amount === undefined) return null;
  const name = goal.kind === "room" ? t(`store.roomStyles.${goal.id}.name`)
    : t(`store.${goal.kind === "skin" ? "skin" : goal.kind}Name.${goal.id}`).replace(/\n/g, " ");
  return { name, amount, remaining: Math.max(0, amount - coins) };
}

// A suggestion is never a saved goal or an order. The player can pick any
// item instead, and a personal goal always has priority over the starter path.
export function starterSuggestion(progress: Progress) {
  if (!progress.starterSuggestions || progress.storeGoal) return;
  const items = progress.decorationsUnlocked;
  if (!items.some(id => /^(tvBig|tvDvd|officeTv)/.test(id)))
    return { kind: 'decoration', id: 'tvBigAniA', room: 'livingRoom' } as const;
  if (!items.some(id => /^bathroom(Bath(Ani|Oval|Clawfoot|Spa)|Jacuzzi|Shower(Cabin|Spa))/.test(id)))
    return { kind: 'decoration', id: 'bathroomBathAni', room: 'bathroom' } as const;
  if (!progress.packsOwned?.some(id => /kitchen/i.test(id)))
    return { kind: 'pack', id: 'suiteModernKitchen', room: 'kitchen' } as const;
}
