import { ROOM_REFERENCE_HEIGHT, ROOM_REFERENCE_WIDTH } from "@/constants/room-scale";
import { normalizeFurnitureColor } from '@/utils/furniture-color';
import { grantCatPlanRewards } from "@/utils/cat-plan-rewards";
import { getCatPlanReward } from "@/constants/cat-plan-rewards";
import { lifetimePuzzleIds } from "@/utils/reset-puzzle-progress";
import { normalizeLearningEvidence } from "@/utils/learning-evidence";
import { PUZZLE_PATHS, mergePathAttempts, migratePathProgress } from "@/constants/puzzle-path";
import { PUZZLE_CONTENT_VERSION } from "@/constants/puzzles";
import { normalizePendingWalletPurchases } from "@/services/wallet/offline-orders";
import { grantRoomPackUpdates } from "@/services/wallet/orders";
import { isCatFeederDecorationId } from "@/constants/cat-supplies-decorations";
import { createWorldClock, normalizeWorldClock } from '@/utils/world-clock';
import { normalizeRotationDegrees } from "@/utils/room-rotation";
import { DEFAULT_HOME_ROOM_ID, isHomeRoomId, isRoomDoor } from "@/constants/home-rooms";
import { normalizeHomeRoomNames } from "@/utils/home-room-names";
import { captureHomeRoom, normalizeApartmentLayouts, type HomeRoomState } from "@/utils/home-rooms";
import { captureRoomLayout } from "@/utils/room-layout";
import { getCompletedPuzzleIds, getSolvedCounts } from "@/utils/game-operations";
import { normalizeChallengeAttempt, settleChallengeTimeout } from "@/utils/timed-challenge";
import { ROOM_PRODUCTS, ownedOverrides, ownsRoomProduct } from "@/utils/room-finishes";
import { DEFAULT_CAT_ROOM_ID, resolveCatRoomId } from "@/constants/cat-rooms";
import { CAT_SKIN_IDS, resolveCatSkinId } from "@/constants/cat-skins";
import { CAT_BED_IDS, DEFAULT_BED_SCALE, getBedPlacementScale, resolveCatBedId, canFlipBed, clampBedScale } from "@/constants/cat-beds";
import type { CatDecorationId } from "@/constants/cat-decorations";
import { CAT_TOY_IDS, getToyPlacementScale } from "@/constants/cat-toys";
import { getDecorationDefaultPlacementScale } from "@/constants/decoration-variants";
import {
  migrateLegacyPlacedDecorations,
  migrateLegacyPlacedToys,
} from "@/utils/room-placement";
import { normalizeRoomLayerOrder } from "@/utils/room-layer-order";
import {
  DEFAULT_PET,
  DEFAULT_PROGRESS,
  DEFAULT_WALLET,
  MAX_LIVES,
} from "@/constants/game";
import { resolveAsleepOnLoad } from "@/pet-display/engine/derive-mood";
import type {
  LivesState,
  PetProfile,
  PlacedDecoration,
  Progress,
} from "@/types/game";
import {
  GAME_SAVE_STORAGE_KEY,
  GAME_SAVE_VERSION,
  type GameSave,
} from "@/types/save";
import { applyLifeRegen, createDefaultLives } from "@/utils/lives";
import { applyPetTimeDecay } from "@/utils/pet-care";
import { unlockedItems } from "@/utils/store-inventory";
import { normalizeToyQuantities } from "@/utils/toy-store";
import {
  normalizeDecorationsUnlocked,
  normalizeDecorationQuantities,
} from "@/utils/decoration-store";
import { normalizeTopicStats } from "@/utils/topic-stats";
import { normalizeCoinTransactions } from "@/utils/coin-ledger";
import AsyncStorage from "@react-native-async-storage/async-storage";

function createStarterFoodBowl() {
  return { decorationId: "bowlBlue", instanceId: "starter-bowl", scale: getDecorationDefaultPlacementScale("bowlBlue"), offset: { x: 0.25, y: 0.15 } };
}

// Coordinates use the same reference frame as the furnished room packs.
// Keep the right side opposite the sofa free for a television.
function starterItem(decorationId: CatDecorationId, key: string, x: number, y: number, scale: number, rotationDegrees = 0): PlacedDecoration {
  return { decorationId, instanceId: `starter-${key}`, offset: { x, y }, scale, rotationDegrees };
}

export function createDefaultGameSave(): GameSave {
  const livingRoom = [
    createStarterFoodBowl(),
    // One step wider than the store loveseat so an adult can lie down.
    starterItem("sofaA", "sofa", -.51, -.085, 1.2, 90),
    starterItem("shelfWood", "shelf", -.02, -.343, 1.6, 90),
    starterItem("carpetTile", "rug", 0, .35, 1.4),
    starterItem("plantSmall", "plant", .79, .11, 1.1),
  ];
  const bedroom = [
    starterItem("bedroomBedRose", "double-bed", -.44, -.14, 1.9, 90),
    starterItem("windowPlain", "window", .58, -.52, 1.5),
  ];
  const office = [starterItem("deskWoodA", "desk", .41, -.045, 1.0)];
  const decorationsUnlocked = normalizeDecorationsUnlocked([...livingRoom, ...bedroom, ...office].map(item => item.decorationId));
  return {
    version: GAME_SAVE_VERSION,
    worldClock: createWorldClock(),
    pet: {
      ...DEFAULT_PET, lastCareAt: Date.now(), lastInteractionAt: Date.now(),
      roomLayoutAspect: ROOM_REFERENCE_HEIGHT / ROOM_REFERENCE_WIDTH,
      homeRoomId: DEFAULT_HOME_ROOM_ID,
      homeRooms: {
        bedroom: { roomId: DEFAULT_CAT_ROOM_ID, placedDecorations: bedroom, placedToys: [] },
        office: { roomId: DEFAULT_CAT_ROOM_ID, placedDecorations: office, placedToys: [] },
      },
      bedId: "brown", bedScale: getBedPlacementScale("brown"), roomBedOffset: { x: -.42, y: .39 },
      placedDecorations: livingRoom,
      placedToys: [{ toyId: "orangeBall", instanceId: "starter-ball", scale: getToyPlacementScale("orangeBall"), offset: { x: .23, y: .41 } }],
    },
    wallet: { ...DEFAULT_WALLET },
    progress: {
      ...DEFAULT_PROGRESS, starterSuggestions: true,
      bedsUnlocked: ["brown"], toysUnlocked: ["orangeBall"], toyQuantities: { orangeBall: 1 },
      decorationsUnlocked, decorationQuantities: Object.fromEntries(decorationsUnlocked.map(id => [id, 1])),
      completedPuzzleIds: [], processedAttemptIds: [],
    },
    hasCompletedOnboarding: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function clampOffsetAxis(value: number) {
  return Math.max(-1, Math.min(1, value));
}

function normalizeRoomOffset(
  value: unknown,
): { x: number; y: number } | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.x !== "number" || typeof value.y !== "number") {
    return undefined;
  }
  return {
    x: clampOffsetAxis(value.x),
    y: clampOffsetAxis(value.y),
  };
}

const normalizeRoomPetOffset = normalizeRoomOffset;
const normalizeRoomBedOffset = normalizeRoomOffset;

function filterPlacedToysForUnlocked(
  placedToys: PetProfile["placedToys"],
  toysUnlocked: string[],
): PetProfile["placedToys"] {
  return (placedToys ?? []).filter((item) => toysUnlocked.includes(item.toyId));
}

function filterPlacedDecorationsForUnlocked(
  placedDecorations: PetProfile["placedDecorations"],
  decorationsUnlocked: string[],
): PetProfile["placedDecorations"] {
  return (placedDecorations ?? []).filter((item) =>
    decorationsUnlocked.includes(item.decorationId) || (isRoomDoor(item.decorationId) && isHomeRoomId(item.doorDestination)),
  );
}

function normalizeRoomLayouts(value: unknown): PetProfile["roomLayouts"] {
  if (!isRecord(value)) return undefined;
  return Object.fromEntries(Object.entries(value).filter(([id]) => resolveCatRoomId(id) === id).map(([id, layout]) => {
    const normalized = normalizePetProfile({ ...(isRecord(layout) ? layout : {}), type: "cat", roomLayouts: undefined, savedRoomLayouts: undefined });
    return [id, captureRoomLayout(normalized)];
  }));
}

function normalizeHomeRooms(value: unknown): PetProfile["homeRooms"] {
  if (!isRecord(value)) return undefined;
  return Object.fromEntries(Object.entries(value).filter(([id, room]) => isHomeRoomId(id) && isRecord(room)).map(([id, room]) => {
    const normalized = normalizePetProfile({ ...room as Record<string, unknown>, type: "cat", homeRooms: undefined });
    return [id, captureHomeRoom(normalized)];
  }));
}

function fallenProps(value: unknown): PetProfile['fallenProps'] {
  if (!Array.isArray(value)) return;
  const seen = new Set<string>();
  const result: NonNullable<PetProfile['fallenProps']> = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || seen.has(item.id)
      || !Array.isArray(item.from) || item.from.length !== 3 || !item.from.every(Number.isFinite)
      || typeof item.dx !== 'number' || typeof item.dz !== 'number' || !Number.isFinite(item.dx + item.dz)) continue;
    const [x, y, z] = item.from;
    if (Math.abs(x) > 30 || Math.abs(z) > 30 || y < 0 || y > 3) continue;
    result.push({ id: item.id, from: [x, y, z], dx: item.dx, dz: item.dz });
    seen.add(item.id);
  }
  return result.length ? result : undefined;
}

function normalizePetProfile(pet: Record<string, unknown>): PetProfile {
  const stats = isRecord(pet.stats) ? pet.stats : {};
  const type = pet.type === "cat" ? "cat" : "dog";
  return {
    type,
    fallenProps: fallenProps(pet.fallenProps),
    roomLayoutAspect: typeof pet.roomLayoutAspect === "number" && pet.roomLayoutAspect > 0 &&
      Number.isFinite(pet.roomLayoutAspect) ? pet.roomLayoutAspect : undefined,
    homeRoomId: isHomeRoomId(pet.homeRoomId) ? pet.homeRoomId : DEFAULT_HOME_ROOM_ID,
    homeRoomNames: normalizeHomeRoomNames(pet.homeRoomNames),
    catHomeRoomId: isHomeRoomId(pet.catHomeRoomId) ? pet.catHomeRoomId
      : isHomeRoomId(pet.homeRoomId) ? pet.homeRoomId : DEFAULT_HOME_ROOM_ID,
    homeRooms: normalizeHomeRooms(pet.homeRooms),
    name: typeof pet.name === "string" ? pet.name : DEFAULT_PET.name,
    stats: {
      hunger:
        typeof stats.hunger === "number"
          ? stats.hunger
          : DEFAULT_PET.stats.hunger,
      happiness:
        typeof stats.happiness === "number"
          ? stats.happiness
          : DEFAULT_PET.stats.happiness,
      cleanliness:
        typeof stats.cleanliness === "number"
          ? stats.cleanliness
          : DEFAULT_PET.stats.cleanliness,
      level:
        typeof stats.level === "number" ? stats.level : DEFAULT_PET.stats.level,
    },
    lastCareAt:
      typeof pet.lastCareAt === "number" ? pet.lastCareAt : Date.now(),
    lastInteractionAt:
      typeof pet.lastInteractionAt === "number"
        ? pet.lastInteractionAt
        : typeof pet.lastCareAt === "number"
          ? pet.lastCareAt
          : Date.now(),
    isAsleep: pet.isAsleep === true,
    roomId:
      typeof pet.roomId === "string"
        ? resolveCatRoomId(pet.roomId)
        : DEFAULT_CAT_ROOM_ID,
    wallId: typeof pet.wallId === "string" ? pet.wallId : undefined,
    floorId: typeof pet.floorId === "string" ? pet.floorId : undefined,
    roomLayouts: normalizeRoomLayouts(pet.roomLayouts),
    savedRoomLayouts: normalizeRoomLayouts(pet.savedRoomLayouts),
    roomPetOffset: normalizeRoomPetOffset(pet.roomPetOffset),
    bedId: resolveCatBedId(
      typeof pet.bedId === "string" ? pet.bedId : undefined,
    ),
    roomBedOffset: normalizeRoomBedOffset(pet.roomBedOffset),
    bedFlipped:
      canFlipBed(typeof pet.bedId === "string" ? pet.bedId : undefined) &&
      pet.bedFlipped === true
        ? true
        : undefined,
    bedColor: typeof pet.bedId === 'string' ? normalizeFurnitureColor('bed-' + pet.bedId, pet.bedColor) : undefined,
    bedRotationDegrees: normalizeRotationDegrees(pet.bedRotationDegrees),
    bedScale:
      typeof pet.bedScale === "number" && Number.isFinite(pet.bedScale)
        ? (() => {
            const scaled = clampBedScale(pet.bedScale);
            return scaled !== DEFAULT_BED_SCALE ? scaled : undefined;
          })()
        : undefined,
    placedToys: migrateLegacyPlacedToys(pet),
    placedDecorations: migrateLegacyPlacedDecorations(pet),
    roomLayerOrder: normalizeRoomLayerOrder({
      bedId: resolveCatBedId(
        typeof pet.bedId === "string" ? pet.bedId : undefined,
      ),
      placedToys: migrateLegacyPlacedToys(pet),
      placedDecorations: migrateLegacyPlacedDecorations(pet),
      roomLayerOrder: Array.isArray(pet.roomLayerOrder)
        ? (pet.roomLayerOrder as PetProfile["roomLayerOrder"])
        : undefined,
    }),
    catSkinId: resolveCatSkinId(
      typeof pet.catSkinId === "string" ? pet.catSkinId : undefined,
    ),
  };
}

function normalizeLives(value: unknown): LivesState {
  if (!isRecord(value) || typeof value.current !== "number" || !Number.isFinite(value.current)) {
    return createDefaultLives();
  }

  const nextRegenAt =
    value.nextRegenAt === null || typeof value.nextRegenAt === "number" && Number.isFinite(value.nextRegenAt)
      ? value.nextRegenAt
      : null;

  return { current: Math.min(MAX_LIVES, Math.max(0, Math.floor(value.current))), nextRegenAt };
}

function parseGameSave(
  raw: string,
): { save: GameSave; awayMsAtSessionStart: number } | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== GAME_SAVE_VERSION) return null;
    if (typeof parsed.hasCompletedOnboarding !== "boolean") return null;
    if (!isRecord(parsed.pet) || typeof parsed.pet.name !== "string") {
      return null;
    }
    if (!isRecord(parsed.wallet) || typeof parsed.wallet.coins !== "number") {
      return null;
    }
    if (!isRecord(parsed.progress)) return null;
    if (typeof parsed.progress.streak !== "number") return null;
    delete parsed.progress.guidedAttemptIds;

    const currentCurriculum = parsed.progress.puzzleContentVersion === PUZZLE_CONTENT_VERSION;
    const completedPuzzleIds = currentCurriculum
      ? getCompletedPuzzleIds({ completedPuzzleIds: Array.isArray(parsed.progress.completedPuzzleIds) ? parsed.progress.completedPuzzleIds.filter((id): id is string => typeof id === "string") : [] })
      : [];
    // Older saves can have completions without history. Keep those before known attempts.
    const attemptedPuzzleIds = currentCurriculum && Array.isArray(parsed.progress.attemptedPuzzleIds)
      ? getCompletedPuzzleIds({ completedPuzzleIds: mergePathAttempts(completedPuzzleIds, parsed.progress.attemptedPuzzleIds) })
      : [...completedPuzzleIds];
    const lifetimeCompletedPuzzleIds = Array.isArray(parsed.progress.lifetimeCompletedPuzzleIds) ? getCompletedPuzzleIds({ completedPuzzleIds: parsed.progress.lifetimeCompletedPuzzleIds.filter((id): id is string => typeof id === "string") }) : [];
    const puzzlesSolved = getSolvedCounts(completedPuzzleIds);
    const difficultyStats = currentCurriculum && isRecord(parsed.progress.topicStatsByDifficulty) ? parsed.progress.topicStatsByDifficulty : {};
    const timed = settleChallengeTimeout({ lives: normalizeLives(parsed.progress.lives),
      challengeAttempt: currentCurriculum ? normalizeChallengeAttempt(parsed.progress.challengeAttempt) : undefined });
    const lives = applyLifeRegen(timed.lives);
    const visualHelpsUnlocked = Array.isArray(
      parsed.progress.visualHelpsUnlocked,
    )
      ? parsed.progress.visualHelpsUnlocked.filter(
          (id): id is string => typeof id === "string",
        )
      : [];
    const rawLastCareAt =
      isRecord(parsed.pet) && typeof parsed.pet.lastCareAt === "number"
        ? parsed.pet.lastCareAt
        : Date.now();
    const awayMs = Math.max(0, Date.now() - rawLastCareAt);
    const normalizedPet = normalizePetProfile(parsed.pet);
    const equippedRoomId = resolveCatRoomId(normalizedPet.roomId);
    const equippedBedId = resolveCatBedId(normalizedPet.bedId);
    const equippedSkinId = resolveCatSkinId(normalizedPet.catSkinId);
    const roomsUnlocked = unlockedItems(ROOM_PRODUCTS, parsed.progress.roomsUnlocked, [DEFAULT_CAT_ROOM_ID]);
    // Pre-inventory saves may carry only their active set. A pair of separate
    // purchases already covers it and must not gain a third permanent receipt.
    if (!ownsRoomProduct(roomsUnlocked, equippedRoomId)) roomsUnlocked.push(equippedRoomId);
    const bedsUnlocked = unlockedItems(CAT_BED_IDS, parsed.progress.bedsUnlocked, [equippedBedId]);
    const skinsUnlocked = unlockedItems(CAT_SKIN_IDS, parsed.progress.skinsUnlocked, [equippedSkinId]);
    const toysUnlocked = unlockedItems(CAT_TOY_IDS, parsed.progress.toysUnlocked,
      (normalizedPet.placedToys ?? []).map(item => item.toyId));
    const placedDecorationIds = (normalizedPet.placedDecorations ?? []).map(
      (item) => item.decorationId,
    ) as CatDecorationId[];
    const decorationsUnlocked = normalizeDecorationsUnlocked(
      parsed.progress.decorationsUnlocked,
      placedDecorationIds,
    );
    // Existing players receive a free bowl if they do not own a feeding item.
    if (normalizedPet.type === "cat" && !decorationsUnlocked.some(isCatFeederDecorationId)) {
      decorationsUnlocked.push("bowlBlue");
      normalizedPet.placedDecorations = [...normalizedPet.placedDecorations ?? [], createStarterFoodBowl()];
    }
    const toyQuantities = normalizeToyQuantities(
      parsed.progress.toyQuantities,
      toysUnlocked,
      normalizedPet.placedToys ?? [],
    );
    const decorationQuantities = normalizeDecorationQuantities(
      parsed.progress.decorationQuantities,
      decorationsUnlocked,
      normalizedPet.placedDecorations ?? [],
    );
    const pet = resolveAsleepOnLoad(
      applyPetTimeDecay(
        {
          ...normalizedPet,
          homeRooms: normalizedPet.homeRooms && Object.fromEntries(Object.entries(normalizedPet.homeRooms).map(([id, room]) => [id, {
            ...room, ...ownedOverrides(room, roomsUnlocked),
            roomId: ownsRoomProduct(roomsUnlocked, resolveCatRoomId(room.roomId)) ? resolveCatRoomId(room.roomId) : DEFAULT_CAT_ROOM_ID,
            bedId: room.bedId && bedsUnlocked.includes(resolveCatBedId(room.bedId)!) ? resolveCatBedId(room.bedId) : undefined,
            placedToys: filterPlacedToysForUnlocked(room.placedToys, toysUnlocked),
            placedDecorations: filterPlacedDecorationsForUnlocked(room.placedDecorations, decorationsUnlocked),
          } satisfies HomeRoomState])),
          ...ownedOverrides(normalizedPet, roomsUnlocked),
          roomId: equippedRoomId,
          bedId:
            equippedBedId && bedsUnlocked.includes(equippedBedId)
              ? equippedBedId
              : undefined,
          catSkinId: skinsUnlocked.includes(equippedSkinId)
            ? equippedSkinId
            : skinsUnlocked[0] ?? equippedSkinId,
          placedToys: filterPlacedToysForUnlocked(
            normalizedPet.placedToys,
            toysUnlocked,
          ),
          placedDecorations: filterPlacedDecorationsForUnlocked(
            normalizedPet.placedDecorations,
            decorationsUnlocked,
          ),
        },
        Date.now(),
      ),
      awayMs,
    );

    return {
      save: grantRoomPackUpdates(grantCatPlanRewards({
        ...(parsed as GameSave),
        accountOwnerId: typeof parsed.accountOwnerId === 'string' ? parsed.accountOwnerId : undefined,
        worldClock: normalizeWorldClock(parsed.worldClock),
        pet: normalizeApartmentLayouts({ ...pet, stats: { ...pet.stats, level: 1 + Math.floor(lifetimePuzzleIds({ ...parsed.progress as Progress, completedPuzzleIds, lifetimeCompletedPuzzleIds }).length / 10) } }),
        wallet: { coins: Math.max(0, Math.floor(parsed.wallet.coins)) },
        pendingWalletPurchases: normalizePendingWalletPurchases(parsed.pendingWalletPurchases),
        walletNotices: Array.isArray(parsed.walletNotices) ? parsed.walletNotices.filter(n => isRecord(n) && typeof n.id==='string' && typeof n.itemId==='string' && ['room','bed','toy','decoration','skin','life','pack'].includes(String(n.kind)) && ['insufficient_funds','price_changed','already_owned','not_for_sale'].includes(String(n.reason))) as GameSave['walletNotices'] : [],
        appliedWalletOrderIds: Array.isArray(parsed.appliedWalletOrderIds) ? [...new Set(parsed.appliedWalletOrderIds.filter((id): id is string => typeof id === 'string'))] : [],
        pendingCoinRewards: Array.isArray(parsed.pendingCoinRewards) ? parsed.pendingCoinRewards.filter(r => isRecord(r)
          && typeof r.userId==='string' && typeof r.puzzleId==='string' && typeof r.attemptId==='string'
          && (r.challengeLevelId===undefined || typeof r.challengeLevelId==='string')
          && (r.environment==='sandbox' || r.environment==='production') && (r.amount===undefined || typeof r.amount==='number' && Number.isSafeInteger(r.amount) && r.amount>=0) && (r.at===undefined || typeof r.at==='number' && Number.isFinite(r.at))) as GameSave['pendingCoinRewards'] : [],
        walletAuthority: isRecord(parsed.walletAuthority) && typeof parsed.walletAuthority.user_id==='string'
          && typeof parsed.walletAuthority.balance==='number' && Number.isFinite(parsed.walletAuthority.balance)
          && typeof parsed.walletAuthority.revision==='number' && Number.isFinite(parsed.walletAuthority.revision)
          && (parsed.walletAuthority.environment==='sandbox' || parsed.walletAuthority.environment==='production')
          ? parsed.walletAuthority as GameSave['walletAuthority'] : undefined,
        coinTransactions: normalizeCoinTransactions(parsed.coinTransactions),
        creditedPurchaseIds: [...new Set([...(Array.isArray(parsed.creditedPurchaseIds) ? parsed.creditedPurchaseIds.filter((id): id is string => typeof id === "string") : []), ...normalizeCoinTransactions(parsed.coinTransactions).filter(tx => tx.kind === "iap_purchase" && tx.transactionId).map(tx => tx.transactionId!)])],
        progress: {
          ...(parsed.progress as Progress),
          lifetimeCompletedPuzzleIds,
          puzzleContentVersion: PUZZLE_CONTENT_VERSION,
          ...migratePathProgress(currentCurriculum ? parsed.progress : { pathVersion: 1 }, completedPuzzleIds),
          streak: currentCurriculum ? parsed.progress.streak : 0,
          puzzleStreak:
            currentCurriculum && typeof parsed.progress.puzzleStreak === "number"
              ? parsed.progress.puzzleStreak
              : 0,
          puzzlesSolved,
        completedPuzzleIds,
        attemptedPuzzleIds,
        processedAttemptIds: currentCurriculum && Array.isArray(parsed.progress.processedAttemptIds) ? parsed.progress.processedAttemptIds.filter((id): id is string => typeof id === "string").slice(-200) : [],
        challengeAttempt: timed.challengeAttempt,
        lastPuzzleDay: currentCurriculum && typeof parsed.progress.lastPuzzleDay === "string" ? parsed.progress.lastPuzzleDay : undefined,
          lives,
          visualHelpsUnlocked: currentCurriculum ? visualHelpsUnlocked : [],
          roomsUnlocked,
          packsOwned: Array.isArray(parsed.progress.packsOwned) ? [...new Set(parsed.progress.packsOwned.filter((id): id is string => typeof id === "string"))] : [],
          bedsUnlocked,
          toysUnlocked,
          toyQuantities,
          decorationsUnlocked,
          decorationQuantities,
          catPlanRewardsClaimed: Array.isArray(parsed.progress.catPlanRewardsClaimed) ? [...new Set(parsed.progress.catPlanRewardsClaimed.filter((id): id is string => typeof id === "string" && !!getCatPlanReward(id)))] : [],
          skinsUnlocked,
          learningEvidence: normalizeLearningEvidence(currentCurriculum ? parsed.progress.learningEvidence : {}, new Map(PUZZLE_PATHS.filter(l => l.skillId).map(l => [l.skillId!, new Set(l.levels.flatMap(v => v.puzzleIds))]))),
          learningSupportIds: currentCurriculum && Array.isArray(parsed.progress.learningSupportIds) ? getCompletedPuzzleIds({ completedPuzzleIds: parsed.progress.learningSupportIds.filter((id): id is string => typeof id === "string") }) : [],
          reviewAttemptKeys: currentCurriculum && Array.isArray(parsed.progress.reviewAttemptKeys) ? parsed.progress.reviewAttemptKeys.filter((id): id is string => typeof id === "string").slice(-200) : [],
          topicStats: normalizeTopicStats(currentCurriculum ? parsed.progress.topicStats : {}),
          topicStatsByDifficulty: Object.fromEntries((["easy", "medium", "hard"] as const).map(tier => [tier, normalizeTopicStats(difficultyStats[tier])])),
        },
      })),
      awayMsAtSessionStart: awayMs,
    };
  } catch {
    return null;
  }
}

export type LoadedGameSave = {
  save: GameSave;
  awayMsAtSessionStart: number;
};

const GAME_SAVE_UPDATED_AT_KEY = `${GAME_SAVE_STORAGE_KEY}-updated-at`;

export function parseGameSaveFromValue(value: unknown): LoadedGameSave | null {
  if (value === null || value === undefined) return null;
  try {
    const raw = typeof value === "string" ? value : JSON.stringify(value);
    return parseGameSave(raw);
  } catch {
    return null;
  }
}

export async function getLocalSaveUpdatedAt(): Promise<number> {
  const raw = await AsyncStorage.getItem(GAME_SAVE_UPDATED_AT_KEY);
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function loadGameSave(): Promise<LoadedGameSave | null> {
  const raw = await AsyncStorage.getItem(GAME_SAVE_STORAGE_KEY);
  if (!raw) return null;
  return parseGameSave(raw);
}

let persistQueue: Promise<void> = Promise.resolve();
let lastQueuedAt = 0;
export function saveGameSave(save: GameSave): Promise<number> {
  const updatedAt = Math.max(Date.now(), lastQueuedAt + 1);
  lastQueuedAt = updatedAt;
  const raw = JSON.stringify(save);
  const write = persistQueue.catch(() => undefined).then(() => AsyncStorage.multiSet([
    [GAME_SAVE_STORAGE_KEY, raw], [GAME_SAVE_UPDATED_AT_KEY, String(updatedAt)],
  ]));
  persistQueue = write;
  return write.then(() => updatedAt);
}

/** Binding or restoring an account snapshot is not a gameplay edit. Preserve
 * its original timestamp so a newer cloud save can still win the merge. */
export function restoreGameSaveSnapshot(save: GameSave, updatedAt: number): Promise<void> {
  const raw = JSON.stringify(save);
  const write = persistQueue.catch(() => undefined).then(() => AsyncStorage.multiSet([
    [GAME_SAVE_STORAGE_KEY, raw], [GAME_SAVE_UPDATED_AT_KEY, String(updatedAt)],
  ]));
  persistQueue = write;
  return write;
}

export function clearGameSave(): Promise<void> {
  const write = persistQueue.catch(() => undefined).then(() => AsyncStorage.multiRemove([
    GAME_SAVE_STORAGE_KEY,
    GAME_SAVE_UPDATED_AT_KEY,
  ]));
  persistQueue = write;
  return write;
}
