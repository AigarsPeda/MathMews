import AsyncStorage from '@react-native-async-storage/async-storage';
import { createSaveId } from '@/utils/save-id';
import { isSavedTrailRoute, type SavedTrailRoute } from '@/utils/cat-trail/saved-trail';
import { TRAIL_LIMIT, trailKeys } from '@/utils/cat-trail/trail-keys';

export type TrailEntry = { id: string; name: string; slot: number };
export const TRAIL_NAME_LIMIT = 30;
export const trailName = (name: string) => name.trim().replace(/\s+/g, ' ');
export const sameTrailName = (a: string, b: string) => trailName(a).toLocaleLowerCase() === trailName(b).toLocaleLowerCase();

function isEntry(value: unknown): value is TrailEntry {
  const entry = value as TrailEntry | null;
  return typeof entry?.id === 'string' && typeof entry.name === 'string' &&
    !!trailName(entry.name) && entry.name.length <= TRAIL_NAME_LIMIT &&
    Number.isInteger(entry.slot) && entry.slot >= 0 && entry.slot < TRAIL_LIMIT;
}

// Serialize saves and deletes, even when the dialog is closed and reopened.
let changes: Promise<unknown> = Promise.resolve();
function change<T>(work: () => Promise<T>): Promise<T> {
  const next = changes.then(work, work);
  changes = next.catch(() => {});
  return next;
}

export function trailLibrary(userId: string | null) {
  const [index, ...slots] = trailKeys(userId);

  async function listTrails(): Promise<TrailEntry[]> {
    const raw = await AsyncStorage.getItem(index);
    if (raw === null) return [];
    // Never overwrite an unreadable index with an empty list.
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list) || list.length > TRAIL_LIMIT || !list.every(isEntry) ||
        new Set(list.map(e => e.id)).size !== list.length ||
        new Set(list.map(e => e.slot)).size !== list.length) throw new Error('Unreadable trail list');
    return list;
  }

  const saveTrail = (input: string, route: SavedTrailRoute) => change(async () => {
    const list = await listTrails();
    const name = trailName(input);
    const slot = slots.findIndex((_, i) => !list.some(entry => entry.slot === i));
    if (slot < 0 || !name || name.length > TRAIL_NAME_LIMIT || list.some(e => sameTrailName(e.name, name)) ||
        !isSavedTrailRoute(route)) throw new Error('Invalid trail or name');
    const entry = { id: createSaveId(), name, slot };
    const trails = [entry, ...list];
    await AsyncStorage.setItem(slots[slot], JSON.stringify({ id: entry.id, route }));
    await AsyncStorage.setItem(index, JSON.stringify(trails));
    return { entry, trails };
  });

  const deleteTrail = (id: string) => change(async () => {
    const list = await listTrails();
    const entry = list.find(e => e.id === id);
    if (!entry) return list;
    const trails = list.filter(e => e !== entry);
    await AsyncStorage.setItem(index, JSON.stringify(trails));
    await AsyncStorage.multiRemove([slots[entry.slot]]).catch(() => {});
    return trails;
  });

  async function readTrail(entry: TrailEntry): Promise<SavedTrailRoute> {
    const record = JSON.parse(await AsyncStorage.getItem(slots[entry.slot]) ?? 'null');
    if (record?.id !== entry.id || !isSavedTrailRoute(record.route)) throw new Error('Unreadable saved trail');
    return record.route;
  }

  return { listTrails, saveTrail, readTrail, deleteTrail };
}
