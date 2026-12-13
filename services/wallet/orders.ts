import { getStorePack, type StorePackItem } from '@/constants/store-packs';
import type { GameSave } from '@/types/save';
import { equipRoomProduct, isRoomProduct } from '@/utils/room-finishes';
import { getToyOwnedCount } from '@/utils/toy-store';
import { getDecorationOwnedCount } from '@/utils/decoration-store';
import { buyOneLife } from '@/utils/lives';
import type { CatToyId } from '@/constants/cat-toys';
import type { CatDecorationId } from '@/constants/cat-decorations';
import { decorationInventoryId } from '@/constants/decoration-variants';

export type WalletOrder = {
  id: string;
  request_payload: { save_id: string; kind: string; item_id: string };
};

function grantDecoration(progress: GameSave['progress'], itemId: CatDecorationId) {
  const id = decorationInventoryId(itemId);
  progress.decorationQuantities = { ...progress.decorationQuantities, [id]: getDecorationOwnedCount(id, progress) + 1 };
  if (!progress.decorationsUnlocked.includes(id)) progress.decorationsUnlocked = [...progress.decorationsUnlocked, id];
  if (progress.storeGoal?.kind === 'decoration' && progress.storeGoal.id === id) progress.storeGoal = undefined;
}

// Original receipts have already been applied. Give those owners just the two
// additions, even when a separately purchased copy is in use in another room.
export function grantGraphiteKitchenLighting(save: GameSave): GameSave {
  if (!save.progress.packsOwned.includes('suiteGraphiteKitchen') || save.progress.graphiteKitchenLightingGranted) return save;
  const progress = { ...save.progress, graphiteKitchenLightingGranted: true };
  grantDecoration(progress, 'windowOakWide');
  grantDecoration(progress, 'bathroomLightLedge');
  return { ...save, progress };
}

// Delivery is replayed from immutable server receipts after a crash or restore.
// Keep every applied receipt ID, independently of the bounded history UI.
export function applyWalletOrder(save: GameSave, order: WalletOrder): GameSave {
  if (save.appliedWalletOrderIds?.includes(order.id)) return save;
  const { kind, item_id: id } = order.request_payload;
  const progress = { ...save.progress };
  let pet = save.pet;
  const add = (ids: string[]) => [...new Set([...ids, id])];
  function grantFurniture(kind: StorePackItem['kind'], id: string) {
    const add = (ids: string[]) => ids.includes(id) ? ids : [...ids, id];
    switch (kind) {
      case 'room':
        progress.roomsUnlocked = add(progress.roomsUnlocked);
        break;
      case 'bed':
        progress.bedsUnlocked = add(progress.bedsUnlocked);
        break;
      case 'toy':
        progress.toyQuantities = { ...progress.toyQuantities, [id]: getToyOwnedCount(id as CatToyId, progress) + 1 };
        progress.toysUnlocked = add(progress.toysUnlocked);
        break;
      case 'decoration': return grantDecoration(progress, id as CatDecorationId);
    }
    if (progress.storeGoal?.kind === kind && progress.storeGoal.id === id) progress.storeGoal = undefined;
  }
  switch (kind) {
    case 'room':
      progress.roomsUnlocked = add(progress.roomsUnlocked);
      if (isRoomProduct(id)) pet = equipRoomProduct(pet, id);
      break;
    case 'skin': progress.skinsUnlocked = add(progress.skinsUnlocked); pet = { ...pet,catSkinId:id }; break;
    case 'bed':
    case 'toy':
    case 'decoration': grantFurniture(kind, id); break;
    case 'pack': {
      const pack = getStorePack(id);
      if (!pack) throw new Error('Unknown store pack');
      if (!progress.packsOwned?.includes(id)) {
        for (const { kind, itemId, count = 1 } of pack.items) {
          for (let i = 0; i < count; i++) grantFurniture(kind, itemId);
        }
        progress.packsOwned = [...(progress.packsOwned ?? []), id];
        if (id === 'suiteGraphiteKitchen') progress.graphiteKitchenLightingGranted = true;
      }
      break;
    }
    case 'life': progress.lives = buyOneLife(progress.lives); break;
    default: throw new Error('Unknown wallet order');
  }
  if (progress.storeGoal?.kind === kind && progress.storeGoal.id === id) progress.storeGoal = undefined;
  return { ...save,pet,progress,appliedWalletOrderIds:[...(save.appliedWalletOrderIds ?? []),order.id] };
}
