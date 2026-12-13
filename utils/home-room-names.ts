import { HOME_ROOM_IDS, isHomeRoomId, type HomeRoomId } from '@/constants/home-rooms';
import type { PetProfile } from '@/types/game';

export type HomeRoomNames = Partial<Record<HomeRoomId, string>>;
export const ROOM_NAME_LIMIT = 24;

export function cleanRoomName(value: string) {
  return value.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, ROOM_NAME_LIMIT)
    .replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}

export function normalizeHomeRoomNames(value: unknown): HomeRoomNames | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const names: HomeRoomNames = {};
  for (const id of HOME_ROOM_IDS) {
    const raw = (value as Record<string, unknown>)[id];
    const name = typeof raw === 'string' ? cleanRoomName(raw) : '';
    if (name) names[id] = name;
  }
  return Object.keys(names).length ? names : undefined;
}

// Only overrides are saved. Unnamed rooms always follow the current language.
export function homeRoomName(id: string, names: HomeRoomNames | undefined, t: (key: string) => string) {
  return (isHomeRoomId(id) && names?.[id]) || t(`home.rooms.${id}`);
}

export function renameHomeRoom(pet: PetProfile, id: HomeRoomId, name: string): PetProfile {
  if (!isHomeRoomId(id)) return pet;
  const homeRoomNames = normalizeHomeRoomNames({ ...pet.homeRoomNames, [id]: name });
  if (homeRoomNames?.[id] === pet.homeRoomNames?.[id]) return pet;
  return { ...pet, homeRoomNames };
}
