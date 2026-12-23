import { canPlaceInRoom, windowSides, isWindowFixture } from '@/utils/apartment-windows';
import { normalizeFurnitureColor, paintDecoration, type FurnitureColor } from '@/utils/furniture-color';
import { furnishRoom, type PackFrame } from '@/utils/room-pack';
import type { RoomPackId, StorePackId } from '@/constants/store-packs';
import { roomFurnitureVersion, applyRoomObjectEdits, createRoomPlacementDraft, houseFurnitureInventory, storedRoomItems, type RoomObjectEdit, type RoomPlacementDraft } from '@/utils/room-edit';
import { applyLearningReview } from "@/utils/learning-review";
import type { LearningAttemptContext } from "@/types/learning";
import { isOpenableDecorationId } from '@/constants/item-interactions';
import { projectedWalletCoins, type WalletNotice } from "@/services/wallet/offline-orders";
import { useServerWallet, type ServerWallet } from "@/hooks/use-server-wallet";
import { getWalletEnvironment } from "@/services/wallet/environment";
import { DEFAULT_HOME_ROOM_ID, type HomeRoomId } from "@/constants/home-rooms";
import { roomDecorationEntry, type RoomDecorationEntry, type RoomDecorationTarget } from '@/utils/room-decoration-entry';
import { changeWorldClock, createWorldClock, normalizeWorldClock, normalizeWeather, worldClockReading, type WorldClock, type WeatherMode } from '@/utils/world-clock';
import { normalizeApartmentLayouts, restCatInViewedRoom, sendCatToRoom as moveCatToRoom, switchHomeRoom } from "@/utils/home-rooms";
import { canPurchaseRoomProduct, equipRoomProduct, isRoomProduct, ownsRoomProduct, type RoomProductId } from "@/utils/room-finishes";
import { setRoomItemRotation } from "@/utils/room-rotation";
import { applyPuzzleAnswer, applyFeed, applyFeedBite, currentPuzzleStreak } from "@/utils/game-operations";
import type { Puzzle } from "@/types/puzzle";
import { isFridgeDecorationId, isCurtainDecorationId, isPoweredDecorationId, isWallSpotlightDecorationId } from "@/constants/decoration-motion";
import {
  DEFAULT_BED_SCALE,
  resolveCatBedId,
  type CatBedId,
  canFlipBed,
  canScaleBedDown,
  canScaleBedUp,
  getEquippedBedScale,
  scaleBedBy,
} from "@/constants/cat-beds";
import { getPlacedToyScale, getPlacedToyRotationIndex, TOY_ROTATION_COUNT, resolveCatToyId, type CatToyId } from "@/constants/cat-toys";
import { resolveCatDecorationId,
  type CatDecorationId,
} from "@/constants/cat-decorations";
import {
  canRotateDecoration,
  canScaleDecorationDown,
  canScaleDecorationUp,
  canFlipWallDecoration,
  getDecorationRotationCount,
  getNextRotationIndex,
  getPlacedDecorationScale,
  getPlacedDecorationWallFlipped,
  resolveDecorationPlacement,
  scaleDecorationBy,
} from "@/constants/decoration-variants";
import { resolveCatSkinId, type CatSkinId } from "@/constants/cat-skins";
import { resolveAsleepOnLoad } from "@/pet-display/engine/derive-mood";
import type { PetProfile, PlacedDecoration, Progress, RoomItemOffset, RoomLayerItem, Wallet } from "@/types/game";
import type {
  BedPurchaseResult,
  RoomPurchaseResult,
  ToyPurchaseResult,
  DecorationPurchaseResult,
  SkinPurchaseResult,
  StorePurchaseResult,
} from "@/types/store";
import type { GameSave } from "@/types/save";
import {
  findPlacedDecorationByInstance,
  findPlacedToyByInstance,
  removeOnePlacedDecoration,
  removeOnePlacedToy,
  removePlacedDecorationByInstance,
  removePlacedToyByInstance,
  togglePlacedDecorationPowerByInstance,
  togglePlacedDecorationOpenByInstance,
  togglePlacedCurtainByInstance,
  togglePlacedFridgeByInstance,
  flipPlacedFridgeHingeByInstance,
  aimPlacedSpotlightByInstance,
  updatePlacedDecorationRotationByInstance,
  updatePlacedDecorationScaleByInstance,
  updatePlacedToyScaleByInstance,
  updatePlacedToyRotationByInstance,
  updatePlacedDecorationWallFlipByInstance,
} from "@/utils/room-placement";
import {
  moveRoomLayerItem as shiftRoomLayerItem,
  normalizeRoomLayerOrder,
  syncPetLayerOrder,
} from "@/utils/room-layer-order";
import { PET_NAME_MAX_LENGTH } from "@/types/save";
import { useAuth } from "@/contexts/AuthProvider";
import { clearAccountGameArchives } from '@/services/cloud-save/account-game';
import { useCloudSaveSync } from "@/hooks/use-cloud-save-sync";
import { pullRemoteSave, pushRemoteSave, listRemoteSaveSnapshots } from "@/services/cloud-save/cloud-save";
import type { CloudSaveSummary } from "@/services/cloud-save/merge-game-save";
import { listRestorableCloudSaves, listSwitchableCloudSaves } from "@/services/cloud-save/restorable-cloud-save";
import type { CoinTransaction } from "@/types/coin-transaction";
import { deleteRemoteUserData } from "@/services/cloud-save/delete-user-data";
import { clearDeletionReceipt, loadDeletionReceipt } from '@/services/cloud-save/deletion-receipt';
import { acquireAccountOperation } from '@/services/auth/account-operation';
import { clearBackedUpSession } from "@/lib/auth-session-backup";
import { supabase } from "@/lib/supabase";
import {
  clearActiveSaveId,
  createSaveId,
  getActiveSaveId,
  setActiveSaveId,
} from "@/utils/save-id";
import {
  clearGameSave,
  createDefaultGameSave,
  getLocalSaveUpdatedAt,
  loadGameSave,
  saveGameSave,
} from "@/utils/game-storage";
import { applyLifeRegen, canBuyLife } from "@/utils/lives";
import { getLearningLevelLocation } from "@/constants/curriculum";
import { beginTimedChallenge, settleChallengeTimeout } from "@/utils/timed-challenge";
import { applyPetTimeDecay, isPetHungry } from "@/utils/pet-care";
import { reuseShallowEqual } from "@/utils/reuse-shallow-equal";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, type AppStateStatus } from "react-native";

const CARE_TICK_MS = 60_000;

type GameContextValue = {
  lastPuzzleAnswer?: { attemptId: string; correct: boolean };
  worldClock: WorldClock;
  setWorldClock: (speed: number, minuteOfDay?: number) => void;
  setWorldWeather: (weather: WeatherMode) => void;
  answerLearningReview: (lessonId: string, day: number, selected: number) => boolean | null;
  recordLearningHelp: (puzzleId: string) => void;
  answerPuzzle: (puzzle: Puzzle, correct: boolean, attemptId: string, context?: LearningAttemptContext) => number | null;
  beginChallenge: (levelId: string, mode?: "timed" | "untimed") => boolean;
  expireChallenge: (attemptId: string) => void;
  feedPet: () => boolean;
  feedPetBite: (finished: boolean, amount?: number) => boolean;
  isReady: boolean;
  catRestedAt?: number;
  hasCompletedOnboarding: boolean;
  pet: PetProfile;
  wallet: Wallet;
  progress: Progress;
  coinTransactions: CoinTransaction[];
  pendingPurchaseCount: number;
  pendingPackIds: string[];
  walletNotices: WalletNotice[];
  dismissWalletNotice: (id:string) => void;
  creditedPurchaseIds: string[];
  setPet: (updater: (current: PetProfile) => PetProfile) => void;
  syncToCloud: () => Promise<void>;
  reloadProgressFromCloud: () => Promise<void>;
  setProgress: (updater: (current: Progress) => Progress) => void;
  buyLife: (expectedPrice?: number) => Promise<boolean>;
  refreshWallet: () => Promise<void>;
  isWalletReady: boolean;
  purchaseVisualHelp: (puzzleId: string, cost: number) => boolean;
  purchaseRoom: (roomId: RoomProductId, expectedPrice?: number) => Promise<RoomPurchaseResult>;
  equipRoom: (roomId: RoomProductId) => boolean;
  visitHomeRoom: (roomId: HomeRoomId) => void;
  sendCatToRoom: (roomId: HomeRoomId, follow?: boolean) => void;
  placementDraft: { roomId: HomeRoomId; draft: RoomPlacementDraft } | null;
  cancelPlacementDraft: () => void;
  commitRoomEdit: (roomId: HomeRoomId, edits: RoomObjectEdit[], remove?: string[], expectedVersion?: string) => boolean;
  decorationEntry: RoomDecorationEntry | null;
  requestRoomDecoration: (target?: RoomDecorationTarget, destination?: HomeRoomId) => void;
  clearDecorationEntry: () => void;
  applyRoomPack: (id: RoomPackId, roomId: HomeRoomId, frame: PackFrame) => boolean;
  purchasePack: (id: StorePackId, expectedPrice: number) => Promise<StorePurchaseResult>;
  purchaseBed: (bedId: CatBedId, expectedPrice?: number) => Promise<BedPurchaseResult>;
  equipBed: (bedId: CatBedId) => boolean;
  removeBedFromRoom: () => boolean;
  flipEquippedBed: () => boolean;
  scaleEquippedBed: (direction: "up" | "down", offset?: RoomItemOffset) => boolean;
  purchaseToy: (toyId: CatToyId, expectedPrice?: number) => Promise<ToyPurchaseResult>;
  placeToyInRoom: (toyId: CatToyId) => boolean;
  removeToyFromRoom: (toyId: CatToyId, instanceId?: string) => boolean;
  scalePlacedToy: (instanceId: string, direction: "up" | "down", offset?: RoomItemOffset) => boolean;
  rotatePlacedToy: (instanceId: string) => boolean;
  setRoomItemRotation: (item: RoomLayerItem, degrees: number, offset?: RoomItemOffset) => boolean;
  purchaseDecoration: (decorationId: CatDecorationId, expectedPrice?: number) => Promise<DecorationPurchaseResult>;
  placeDecorationInRoom: (decorationId: CatDecorationId) => boolean;
  removeDecorationFromRoom: (
    decorationId: CatDecorationId,
    instanceId?: string,
  ) => boolean;
  rotatePlacedDecoration: (instanceId: string) => boolean;
  setFurnitureColor: (instanceId: string, color?: FurnitureColor) => void;
  flipPlacedDecorationWall: (instanceId: string) => boolean;
  togglePlacedDecorationPower: (instanceId: string, roomId?: HomeRoomId) => boolean;
  aimPlacedSpotlight: (instanceId: string, angle: number, swivel?: number) => boolean;
  togglePlacedCurtain: (instanceId: string, roomId?: HomeRoomId) => boolean;
  togglePlacedDecorationOpen: (instanceId: string, roomId?: HomeRoomId) => boolean;
  togglePlacedFridge: (instanceId: string, opening?: "full" | "ajar", roomId?: HomeRoomId) => boolean;
  flipPlacedFridgeHinge: (instanceId: string) => boolean;
  scalePlacedDecoration: (
    instanceId: string,
    direction: "up" | "down",
    offset?: RoomItemOffset,
  ) => boolean;
  moveRoomLayerItem: (item: RoomLayerItem, direction: "up" | "down") => boolean;
  purchaseSkin: (skinId: CatSkinId, expectedPrice?: number) => Promise<SkinPurchaseResult>;
  equipSkin: (skinId: CatSkinId) => boolean;
  completeOnboarding: (options: {
    name: string;
    catSkinId: CatSkinId;
  }) => Promise<boolean>;
  recordInteraction: () => number;
  cloudRestoreCandidates: CloudSaveSummary[];
  cloudRestoreCheckComplete: boolean;
  cloudRestorePromptDismissed: boolean;
  acceptCloudRestore: (saveId: string) => Promise<boolean>;
  declineCloudRestore: () => void;
  showCloudRestorePrompt: () => void;
  fetchSwitchableCloudSaves: () => Promise<CloudSaveSummary[]>;
  switchToCloudSave: (saveId: string) => Promise<boolean>;
  deleteAllUserData: () => Promise<{ ok: true } | { ok: false; pending?: boolean; requestId?: string }>;
};

export const GameContext = createContext<GameContextValue | null>(null);
type GameActions = {
  [K in keyof GameContextValue as GameContextValue[K] extends (...args: never[]) => unknown ? K : never]: GameContextValue[K];
};
export const GameActionsContext = createContext<GameActions | null>(null);
const EMPTY_COIN_TRANSACTIONS: CoinTransaction[] = [];
const EMPTY_WALLET_NOTICES: WalletNotice[] = [];
const EMPTY_PURCHASE_IDS: string[] = [];

function normalizePetName(name: string): string {
  return name.trim().slice(0, PET_NAME_MAX_LENGTH);
}

export function GameProvider({ children }: { children: ReactNode }) {
  const { isAuthReady, userId } = useAuth();
  const [save, setSaveState] = useState<GameSave>(createDefaultGameSave);
  // Session-only feedback. Keep it out of saved progress and cloud snapshots.
  const [lastPuzzleAnswer, setLastPuzzleAnswer] = useState<GameContextValue["lastPuzzleAnswer"]>();
  const [initialWorldClock] = useState(createWorldClock);
  const [isReady, setIsReady] = useState(false);
  const [catRestedAt, setCatRestedAt] = useState<number>();
  const [cloudRestoreCandidates, setCloudRestoreCandidates] = useState<
    CloudSaveSummary[]
  >([]);
  const [cloudRestoreCheckComplete, setCloudRestoreCheckComplete] =
    useState(false);
  const [cloudRestorePromptDismissed, setCloudRestorePromptDismissed] =
    useState(false);
  const skipNextPersist = useRef(true);
  const saveRef = useRef(save);
  const walletAuthorityRef = useRef<ServerWallet | null>(null);
  const accountRef = useRef(userId);
  useLayoutEffect(() => {
    accountRef.current = userId;
    if (walletAuthorityRef.current?.user_id !== userId) walletAuthorityRef.current = null;
  },[userId]);
  // Navigation intent is local UI state, never part of the cloud save.
  const [decorationEntry, setDecorationEntry] = useState<RoomDecorationEntry | null>(null);
  const [placementDraft, setPlacementDraft] = useState<{ roomId: HomeRoomId; draft: RoomPlacementDraft } | null>(null);
  const cancelPlacementDraft = useCallback(() => setPlacementDraft(null), []);
  const clearDecorationEntry = useCallback(() => setDecorationEntry(null), []);
  // Commands read and commit the latest snapshot before React renders it.
  const setSave = useCallback((update: GameSave | ((current: GameSave) => GameSave)) => {
    const current = saveRef.current;
    const candidate = typeof update === "function" ? update(current) : update;
    const normalizedPet = normalizeApartmentLayouts(candidate.pet);
    const stats = reuseShallowEqual(current.pet.stats, normalizedPet.stats);
    const pet = reuseShallowEqual(current.pet, stats === normalizedPet.stats ? normalizedPet : { ...normalizedPet, stats });
    const clock = candidate.worldClock && candidate.worldClock === current.worldClock
      ? candidate.worldClock : normalizeWorldClock(candidate.worldClock ?? initialWorldClock);
    const streak = currentPuzzleStreak(candidate.progress);
    const lives = reuseShallowEqual(current.progress.lives, candidate.progress.lives);
    const progress = reuseShallowEqual(current.progress,
      streak === candidate.progress.streak && lives === candidate.progress.lives
        ? candidate.progress : { ...candidate.progress, streak, lives });
    const authority = walletAuthorityRef.current;
    const cached = candidate.walletAuthority;
    const scoped = authority ?? ((accountRef.current === null || cached?.user_id === accountRef.current) && cached?.environment === getWalletEnvironment() ? cached : null);
    const next = reuseShallowEqual(current, { ...candidate, accountOwnerId: candidate.accountOwnerId ?? cached?.user_id,
      pet, progress, worldClock: reuseShallowEqual(current.worldClock, clock),
      wallet: reuseShallowEqual(current.wallet, { coins: scoped ? projectedWalletCoins({...candidate,walletAuthority:scoped},scoped.user_id,scoped.environment) : cached ? 0 : candidate.wallet.coins }),
      walletAuthority: reuseShallowEqual(current.walletAuthority, scoped ?? undefined) });
    if (next === current) return;
    saveRef.current = next;
    setSaveState(next);
  }, [initialWorldClock]);
  const requestRoomDecoration = useCallback((target?: RoomDecorationTarget, destination?: HomeRoomId) => {
    // The camera stop belongs to this request. A cat arrival or a delayed
    // transaction must not move the preview into another room.
    const current = saveRef.current;
    const { progress } = current;
    const pet = destination ? switchHomeRoom(current.pet, destination) : current.pet;
    const roomId = pet.homeRoomId ?? 'livingRoom';
    if (target?.kind === 'decoration' && !canPlaceInRoom(target.id, roomId)) return;
    if (pet !== current.pet) setSave({ ...current, pet });
    if (target && storedRoomItems(pet, progress).some(item => item.target.kind === target.kind && item.target.id === target.id)) {
      const draft = createRoomPlacementDraft(target, pet);
      if (draft.initial && 'decorationId' in draft.initial && isWindowFixture(draft.initial.decorationId)
          && windowSides(roomId) === 'W') {
        draft.initial.wallFlipped = true;
        draft.initial.offset.x = -Math.abs(draft.initial.offset.x);
      }
      setPlacementDraft({ roomId, draft });
      setDecorationEntry({ roomId, item: draft.item });
    } else {
      setPlacementDraft(null);
      setDecorationEntry(roomDecorationEntry(pet, target));
    }
  }, [setSave]);
  const commitRoomEdit = useCallback((roomId: HomeRoomId, edits: RoomObjectEdit[], remove: string[] = [], expectedVersion?: string) => {
    const current = saveRef.current;
    if ((current.pet.homeRoomId ?? 'livingRoom') !== roomId || (expectedVersion !== undefined && roomFurnitureVersion(current.pet) !== expectedVersion)) return false;
    const draft = placementDraft?.roomId === roomId ? placementDraft.draft : undefined;
    if (draft && !storedRoomItems(current.pet, current.progress).some(item => item.target.kind === draft.target.kind && item.target.id === draft.target.id)) {
      setPlacementDraft(null); return false;
    }
    const pet = applyRoomObjectEdits(current.pet, edits, remove, draft);
    const draftItem = draft?.item;
    const pending = draft && draftItem?.kind !== 'bed' ? current.pendingWalletPurchases?.find(order =>
      order.status === 'pending' && order.kind === draft.target.kind && order.itemId === draft.target.id && !order.undo.addedInstances.length) : undefined;
    setSave({ ...current, pet, pendingWalletPurchases: pending && draftItem && draftItem.kind !== 'bed'
      ? current.pendingWalletPurchases?.map(order => order.id === pending.id ? { ...order, undo: { ...order.undo, addedInstances: [draftItem.instanceId] } } : order)
      : current.pendingWalletPurchases });
    setPlacementDraft(null);
    return true;
  }, [placementDraft, setSave]);
  if (placementDraft && ((save.pet.homeRoomId ?? 'livingRoom') !== placementDraft.roomId
      || !storedRoomItems(save.pet, save.progress).some(item => item.target.kind === placementDraft.draft.target.kind && item.target.id === placementDraft.draft.target.id))) setPlacementDraft(null);
  const setWorldClock = useCallback((speed: number, minuteOfDay?: number) => {
    setSave(current => ({ ...current, worldClock: changeWorldClock(normalizeWorldClock(current.worldClock ?? initialWorldClock), speed, minuteOfDay) }));
  }, [initialWorldClock, setSave]);
  const setWorldWeather = useCallback((weather: WeatherMode) => {
    setSave(current => ({ ...current, worldClock: {
      ...normalizeWorldClock(current.worldClock ?? initialWorldClock), weather: normalizeWeather(weather),
    } }));
  }, [initialWorldClock, setSave]);
  const answerLearningReview = useCallback((lessonId: string, day: number, selected: number) => {
    const result = applyLearningReview(saveRef.current, lessonId, day, selected);
    if (result.save !== saveRef.current) setSave(result.save);
    return result.accepted ? result.correct : null;
  }, [setSave]);
  const recordLearningHelp = useCallback((puzzleId: string) => {
    setSave(current => current.progress.learningSupportIds?.includes(puzzleId) ? current : { ...current, progress: { ...current.progress, learningSupportIds: [...(current.progress.learningSupportIds ?? []), puzzleId] } });
  }, [setSave]);
  const answerPuzzle = useCallback((puzzle: Puzzle, correct: boolean, attemptId: string, context: LearningAttemptContext = {}) => {
    const current = saveRef.current;
    const result = applyPuzzleAnswer(current, puzzle, correct, attemptId, Date.now(), context);
    if (!result.accepted) {
      if (result.save !== current) setSave(result.save);
      return null;
    }
    setLastPuzzleAnswer({ attemptId, correct });
    const pending = result.coins > 0 && accountRef.current ? [{ userId:accountRef.current,
      environment:getWalletEnvironment(), puzzleId:puzzle.id, attemptId:result.rewardAttemptId ?? attemptId,
      ...(result.challengeLevelId && { challengeLevelId: result.challengeLevelId }), amount:result.coins, at:Date.now() }] : [];
    setSave({ ...result.save, wallet:current.wallet,
      pendingCoinRewards:[...(current.pendingCoinRewards ?? []),...pending] });
    return result.coins;
  }, [setSave]);
  const beginChallenge = useCallback((levelId: string, mode: "timed" | "untimed" = "timed") => {
    const current = saveRef.current;
    const level = getLearningLevelLocation(levelId)?.level;
    if (!level) return false;
    const synced = settleChallengeTimeout(current.progress);
    const next = beginTimedChallenge(synced, level, `challenge-${Date.now()}-${Math.random().toString(36).slice(2)}`, Date.now(), mode);
    if (next || synced !== current.progress) setSave({ ...current, progress: next ?? synced });
    return next !== null;
  }, [setSave]);
  const expireChallenge = useCallback((id: string) => {
    setSave(current => {
      const progress = settleChallengeTimeout(current.progress, Date.now(), id);
      return progress === current.progress ? current : { ...current, progress };
    });
  }, [setSave]);
  // The play clock unmounts on exit. Expire provisional progress on the picker
  // at the same deadline, without waiting for the next pet-care tick.
  const challenge = save.progress.challengeAttempt;
  useEffect(() => {
    if (!isReady || challenge?.status !== "active" || challenge.mode === "untimed") return;
    const timer = setTimeout(() => expireChallenge(challenge.id), Math.max(0, challenge.deadlineAt - Date.now()));
    return () => clearTimeout(timer);
  }, [challenge, expireChallenge, isReady]);
  const feedPet = useCallback(() => {
    const next = applyFeed(saveRef.current);
    if (!next) return false;
    setSave(next);
    return true;
  }, [setSave]);
  const feedPetBite = useCallback((finished: boolean, amount?: number) => {
    const next = applyFeedBite(saveRef.current, finished, Date.now(), amount);
    if (!next) return false;
    setSave(next);
    return true;
  }, [setSave]);
  const activeSaveIdRef = useRef<string | null>(null);
  const getSave = useCallback(() => saveRef.current, []);
  const cloudSyncRef = useRef<(() => Promise<void>) | null>(null);
  const blockCloudPushRef = useRef(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const handleRestorableCloudSaves = useCallback((saves: CloudSaveSummary[]) => {
    setCloudRestoreCandidates(saves);
  }, []);

  const handleInitialCloudCheckComplete = useCallback(() => {
    setCloudRestoreCheckComplete(true);
  }, []);

  useEffect(() => {
    // Account changes invalidate restore candidates belonging to the previous account.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCloudRestoreCheckComplete(false);
    setCloudRestoreCandidates([]);
    setCloudRestorePromptDismissed(false);
    blockCloudPushRef.current = false;
    setIsDeletingAccount(false);
    activeSaveIdRef.current = null;
  }, [userId]);

  const restoreRoomSession = useCallback((snapshot: GameSave) => {
    if (snapshot.hasCompletedOnboarding && snapshot.pet.type === 'cat') {
      const now = Date.now();
      const night = worldClockReading(snapshot.worldClock ?? initialWorldClock, now).period === 'night';
      setCatRestedAt(now);
      setSave({ ...snapshot, pet: restCatInViewedRoom(snapshot.pet, night && !isPetHungry(snapshot.pet.stats)) });
    } else {
      setCatRestedAt(undefined);
      setSave(snapshot);
    }
  }, [initialWorldClock, setSave]);

  useCloudSaveSync({
    isGameReady: isReady,
    isAuthReady,
    userId: isDeletingAccount ? null : userId,
    save,
    getSave,
    setSave,
    restoreRoomSession,
    skipNextPersist,
    activeSaveIdRef,
    cloudSyncRef,
    onRestorableCloudSaves: handleRestorableCloudSaves,
    onInitialCloudCheckComplete: handleInitialCloudCheckComplete,
    blockCloudPushRef,
  });


  const serverWallet = useServerWallet({ userId: isDeletingAccount ? null : userId,
    enabled:isReady && isAuthReady && save.accountOwnerId===userId && cloudRestoreCheckComplete && save.hasCompletedOnboarding,
    activeSaveIdRef,getSave,setSave,authorityRef:walletAuthorityRef,syncRef:cloudSyncRef });
  const { spend:spendCoins,refresh:refreshWallet,isReady:isWalletReady } = serverWallet;


  useEffect(() => {
    let active = true;

    Promise.all([loadGameSave(), getActiveSaveId()])
      .then(([loaded, saveId]) => {
        if (!active) return;
        if (saveId) {
          activeSaveIdRef.current = saveId;
        }
        restoreRoomSession(loaded?.save ?? createDefaultGameSave());
        setIsReady(true);
      })
      .catch(() => {
        if (!active) return;
        setSave(createDefaultGameSave());
        setIsReady(true);
      });

    return () => {
      active = false;
    };
  }, [restoreRoomSession, setSave]);

  const queuedLocalSave = useRef<GameSave | null>(null);
  const persistLocalSave = useCallback((snapshot: GameSave) => {
    if (queuedLocalSave.current === snapshot) return;
    queuedLocalSave.current = snapshot;
    void saveGameSave(snapshot).catch(() => {
      if (queuedLocalSave.current === snapshot) queuedLocalSave.current = null;
    });
  }, []);

  useEffect(() => {
    if (!isReady || !isAuthReady || save !== saveRef.current || (userId && save.accountOwnerId !== userId)) return;
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }

    persistLocalSave(save);
  }, [isReady, isAuthReady, persistLocalSave, userId, save]);

  const tickGameTime = useCallback((resolveSleep = false, returningFromBackground = false) => {
    const now = Date.now();
    const current = saveRef.current;
    const progress = settleChallengeTimeout(current.progress, now);
    const awayMs = Math.max(0, now - current.pet.lastCareAt);
    const decayedPet = applyPetTimeDecay(current.pet, now);
    const next = {
      ...current,
      pet: resolveSleep ? resolveAsleepOnLoad(decayedPet, awayMs, now) : decayedPet,
      progress: { ...progress, lives: applyLifeRegen(progress.lives, now) },
    };
    if (returningFromBackground) restoreRoomSession(next);
    else setSave(next);
  }, [restoreRoomSession, setSave]);

  useEffect(() => {
    if (!isReady) return;

    let dayBoundary: ReturnType<typeof setTimeout>;
    const scheduleDayBoundary = () => {
      clearTimeout(dayBoundary);
      const now = Date.now();
      const midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
      dayBoundary = setTimeout(() => {
        tickGameTime(false);
        scheduleDayBoundary();
      }, midnight.getTime() - now);
    };
    let backgrounded = AppState.currentState === 'background';
    const handleAppState = (state: AppStateStatus) => {
      if (state === 'background' && !backgrounded) {
        backgrounded = true;
        const current = saveRef.current;
        if (current.hasCompletedOnboarding && current.pet.type === 'cat') {
          setSave({ ...current, pet: restCatInViewedRoom(current.pet) });
          // Queue the latest viewed room before the OS suspends React effects.
          if (isAuthReady && (!userId || current.accountOwnerId === userId)) {
            persistLocalSave(saveRef.current);
          }
        }
      } else if (state === "active") {
        tickGameTime(true, backgrounded);
        backgrounded = false;
        scheduleDayBoundary();
      }
    };

    scheduleDayBoundary();
    const subscription = AppState.addEventListener("change", handleAppState);
    const interval = setInterval(() => tickGameTime(false), CARE_TICK_MS);

    return () => {
      subscription.remove();
      clearInterval(interval);
      clearTimeout(dayBoundary);
    };
  }, [isAuthReady, isReady, persistLocalSave, setSave, tickGameTime, userId]);

  const setPet = useCallback((updater: (current: PetProfile) => PetProfile) => {
    setSave((current) => ({ ...current, pet: updater(current.pet) }));
  }, [setSave]);

  const syncToCloud = useCallback(async () => {
    await cloudSyncRef.current?.();
  }, []);

  const reloadProgressFromCloud = useCallback(async () => {
    if (!userId) return;

    const saveId = activeSaveIdRef.current ?? (await getActiveSaveId());
    if (!saveId) return;

    const remote = await pullRemoteSave(userId, saveId);
    if (!remote) return;

    skipNextPersist.current = false;
    setSave(remote.save);
    await saveGameSave(saveRef.current);
    await cloudSyncRef.current?.();
  }, [userId, setSave]);

  const deleteAllUserData = useCallback(async (): Promise<
    { ok: true } | { ok: false; pending?: boolean; requestId?: string }
  > => {
    const release = acquireAccountOperation('auth');
    if (!release) return { ok: false };
    try {
      // Pause all local cloud writers before the request. The database also
      // rejects in-flight writes from this phone and other signed-in devices.
      setIsDeletingAccount(true);
      const result = await deleteRemoteUserData(userId);
      if (result.state === 'pending') return { ok: false, pending: true, requestId: result.id };
      if (result.state !== 'completed') {
        setIsDeletingAccount(false);
        return { ok: false };
      }

      await clearGameSave();
      const deletedUserId = userId ?? (await loadDeletionReceipt())?.userId;
      if (deletedUserId) await clearAccountGameArchives(deletedUserId);
      await clearActiveSaveId();
      await clearBackedUpSession();

      if (supabase) {
        // The server already removed the old account. Clear its local session
        // even when a global sign-out cannot reach an account that is gone.
        await supabase.auth.signOut({ scope: "local" });
      }

      const fresh = createDefaultGameSave();
      walletAuthorityRef.current = null;
      accountRef.current = null;
      skipNextPersist.current = true;
      activeSaveIdRef.current = null;
      setSave(fresh);
      await saveGameSave(fresh);
      await clearDeletionReceipt();
      if (supabase) await supabase.auth.signInAnonymously();

      return { ok: true };
    } catch {
      return { ok: false };
    } finally { release(); }
  }, [userId, setSave]);

  const setProgress = useCallback(
    (updater: (current: Progress) => Progress) => {
      setSave((current) => ({
        ...current,
        progress: updater(current.progress),
      }));
    },
    [setSave],
  );

  const recordInteraction = useCallback(() => {
    const now = Date.now();
    setSave((current) => ({
      ...current,
      pet: { ...current.pet, lastInteractionAt: now },
    }));
    return now;
  }, [setSave]);

  const buyLife = useCallback(async (expectedPrice?: number) => {
    const current = saveRef.current;
    if (!canBuyLife(current.progress.lives,current.wallet.coins)) return false;
    const result=await spendCoins('life','one',expectedPrice);
    return result==='purchased'||result==='queued';
  },[spendCoins]);

  const purchaseVisualHelp = useCallback((puzzleId: string, _cost: number) => {
    const current = saveRef.current;
    if (!current.progress.visualHelpsUnlocked.includes(puzzleId)) {
      setSave({ ...current, progress: { ...current.progress, visualHelpsUnlocked: [...current.progress.visualHelpsUnlocked, puzzleId] } });
    }
    return true;
  }, [setSave]);

  const visitHomeRoom = useCallback((roomId: HomeRoomId) => {
    setPet(current => switchHomeRoom(current, roomId));
  }, [setPet]);

  const sendCatToRoom = useCallback((roomId: HomeRoomId, follow = true) => {
    setPet(current => moveCatToRoom(current, roomId, follow));
  }, [setPet]);

  const purchaseRoom = useCallback(async (roomId: RoomProductId, expectedPrice?: number): Promise<RoomPurchaseResult> => {
    if (!isRoomProduct(roomId)) return "invalid_room";
    if (!canPurchaseRoomProduct(saveRef.current.progress.roomsUnlocked, roomId)) return "already_owned";
    return spendCoins('room',roomId,expectedPrice);
  },[spendCoins]);

  const equipRoom = useCallback((roomId: RoomProductId) => {
    const current = saveRef.current;
    if (!isRoomProduct(roomId) || !ownsRoomProduct(current.progress.roomsUnlocked, roomId)) return false;
    setSave({ ...current, pet: equipRoomProduct(current.pet, roomId, current.progress.roomsUnlocked) });

    return true;
  }, [setSave]);

  const purchaseBed = useCallback(async (bedId: CatBedId, expectedPrice?: number): Promise<BedPurchaseResult> => {
    const id = resolveCatBedId(bedId);
    if (!id) return "invalid_item";
    if (saveRef.current.progress.bedsUnlocked.includes(id)) return "already_owned";
    return spendCoins('bed',id,expectedPrice,'background');
  },[spendCoins]);

  const equipBed = useCallback((bedId: CatBedId) => {
    const resolvedId = resolveCatBedId(bedId);
    if (!resolvedId) {
      return false;
    }

    const current = saveRef.current;
    if (!current.progress.bedsUnlocked.includes(resolvedId)) return false;

    return true;
  }, []);

  const removeBedFromRoom = useCallback(() => {
    const current = saveRef.current;
    if (!current.pet.bedId) {
      return false;
    }

    setSave({
      ...current,
      pet: {
        ...applyRoomObjectEdits(current.pet, [], ['bed']),
        bedFlipped: undefined,
        bedRotationDegrees: undefined,
        bedScale: undefined,
      },
    });

    return true;
  }, [setSave]);

  const flipEquippedBed = useCallback(() => {
    const current = saveRef.current;
    const resolvedId = resolveCatBedId(current.pet.bedId);
    if (!resolvedId || !canFlipBed(resolvedId)) {
      return false;
    }

    setSave({
      ...current,
      pet: {
        ...current.pet,
        bedFlipped: current.pet.bedFlipped ? undefined : true,
      },
    });

    return true;
  }, [setSave]);

  const scaleEquippedBed = useCallback((direction: "up" | "down", offset?: RoomItemOffset) => {
    const current = saveRef.current;
    const resolvedId = resolveCatBedId(current.pet.bedId);
    if (!resolvedId) {
      return false;
    }

    const currentScale = getEquippedBedScale(current.pet.bedScale);
    if (
      (direction === "up" && !canScaleBedUp(currentScale)) ||
      (direction === "down" && !canScaleBedDown(currentScale))
    ) {
      return false;
    }

    const nextScale = scaleBedBy(currentScale, direction);

    setSave({
      ...current,
      pet: {
        ...current.pet,
        bedScale: nextScale !== DEFAULT_BED_SCALE ? nextScale : undefined,
        ...(offset ? { roomBedOffset: offset } : {}),
      },
    });

    return true;
  }, [setSave]);

  const purchaseToy = useCallback(async (toyId: CatToyId, expectedPrice?: number): Promise<ToyPurchaseResult> => {
    const id = resolveCatToyId(toyId);
    if (!id) return "invalid_item";
    return spendCoins('toy',id,expectedPrice,'background');
  },[spendCoins]);

  const placeToyInRoom = useCallback((toyId: CatToyId) => {
    const resolvedId = resolveCatToyId(toyId);
    if (!resolvedId) {
      return false;
    }

    const current = saveRef.current;
    return (houseFurnitureInventory(current.pet, current.progress).get(`toy:${resolvedId}`)?.count ?? 0) > 0;
  }, []);

  const removeToyFromRoom = useCallback((toyId: CatToyId, instanceId?: string) => {
    const resolvedId = resolveCatToyId(toyId);
    if (!resolvedId) {
      return false;
    }

    const current = saveRef.current;
    const nextPlacedToys = instanceId
      ? removePlacedToyByInstance(current.pet.placedToys, instanceId)
      : removeOnePlacedToy(current.pet.placedToys, resolvedId);

    if (nextPlacedToys.length === (current.pet.placedToys ?? []).length) {
      return false;
    }

    setSave({
      ...current,
      pet: syncPetLayerOrder({
        ...current.pet,
        placedToys: nextPlacedToys,
      }),
    });

    return true;
  }, [setSave]);

  const applyRoomPack = useCallback((id: RoomPackId, roomId: HomeRoomId, frame: PackFrame) => {
    const current = saveRef.current;
    const pet = furnishRoom(current.pet, current.progress, id, roomId, frame);
    if (!pet) return false;
    setPlacementDraft(null);
    setDecorationEntry(null);
    setSave({ ...current, pet });
    return true;
  }, [setSave]);

  const purchasePack = useCallback((id: StorePackId, expectedPrice: number) =>
    spendCoins('pack', id, expectedPrice, 'background'), [spendCoins]);

  const purchaseDecoration = useCallback(async (decorationId: CatDecorationId, expectedPrice?: number): Promise<DecorationPurchaseResult> => {
    const id = resolveCatDecorationId(decorationId);
    if (!id) return "invalid_item";
    return spendCoins('decoration',id,expectedPrice,'background');
  },[spendCoins]);

  const placeDecorationInRoom = useCallback((decorationId: CatDecorationId) => {
    const resolvedId = resolveCatDecorationId(decorationId);
    if (!resolvedId) {
      return false;
    }

    const current = saveRef.current;
    return (houseFurnitureInventory(current.pet, current.progress).get(`decoration:${resolvedId}`)?.count ?? 0) > 0;
  }, []);

  const removeDecorationFromRoom = useCallback(
    (decorationId: CatDecorationId, instanceId?: string) => {
      const resolvedId = resolveCatDecorationId(decorationId);
      if (!resolvedId) {
        return false;
      }

      const current = saveRef.current;
      const nextPlacedDecorations = instanceId
        ? removePlacedDecorationByInstance(
            current.pet.placedDecorations,
            instanceId,
          )
        : removeOnePlacedDecoration(
            current.pet.placedDecorations,
            resolvedId,
          );

      if (
        nextPlacedDecorations.length ===
        (current.pet.placedDecorations ?? []).length
      ) {
        return false;
      }

      setSave({
        ...current,
        pet: syncPetLayerOrder({
          ...current.pet,
          placedDecorations: nextPlacedDecorations,
        }),
      });

      return true;
    },
    [setSave],
  );

  const rotatePlacedDecoration = useCallback((instanceId: string) => {
    const current = saveRef.current;
    const initial = placementDraft?.draft.initial;
    const staged = initial && 'decorationId' in initial && initial.instanceId === instanceId ? initial : undefined;
    const placed = staged ?? findPlacedDecorationByInstance(
      current.pet.placedDecorations,
      instanceId,
    );
    if (!placed) {
      return false;
    }

    const placement = resolveDecorationPlacement(placed.decorationId);
    if (!placement || !canRotateDecoration(placement.decorationId)) {
      return false;
    }

    const canonicalId = placement.decorationId;
    const rotationCount = getDecorationRotationCount(canonicalId);
    if (rotationCount < 2) {
      return false;
    }

    const currentIndex = placed.rotationIndex ?? 0;
    const nextIndex = getNextRotationIndex(currentIndex, rotationCount);

    if (staged) {
      setPlacementDraft(active => {
        const item = active?.draft.initial;
        if (!active || !item || !('decorationId' in item) || item.instanceId !== instanceId) return active;
        const rotationIndex = getNextRotationIndex(item.rotationIndex ?? 0, rotationCount);
        return { ...active, draft: { ...active.draft, initial: { ...item, rotationIndex } } };
      });
      return true;
    }

    setSave({
      ...current,
      pet: {
        ...current.pet,
        placedDecorations: updatePlacedDecorationRotationByInstance(
          current.pet.placedDecorations,
          instanceId,
          nextIndex,
        ),
      },
    });

    return true;
  }, [placementDraft, setSave]);

  const setFurnitureColor = useCallback((instanceId: string, color?: FurnitureColor) => {
    const draft = placementDraft?.draft;
    if (instanceId === 'bed' && draft?.item.kind !== 'bed') {
      setPet(current => {
        if (!current.bedId || (color && !normalizeFurnitureColor('bed-' + current.bedId, color))) return current;
        return current.bedColor === color ? current : { ...current, bedColor: color };
      });
      return;
    }
    if (draft && (draft.item.kind === 'bed' ? instanceId === 'bed' : draft.initial?.instanceId === instanceId)) {
      setPlacementDraft(current => {
        if (!current || current.draft.item !== draft.item) return current;
        const { target, initial } = current.draft;
        return { ...current, draft: { ...current.draft, target: { ...target, furnitureColor: color },
          initial: initial && 'decorationId' in initial ? paintDecoration(initial, color) : initial } };
      });
      return;
    }
    setPet(current => {
      const placed = findPlacedDecorationByInstance(current.placedDecorations, instanceId);
      if (!placed) return current;
      const painted = paintDecoration(placed, color);
      return placed === painted ? current : { ...current,
        placedDecorations: current.placedDecorations?.map(item => item === placed ? painted : item) };
    });
  }, [placementDraft, setPet]);

  const flipPlacedDecorationWall = useCallback((instanceId: string) => {
    const staged = placementDraft?.draft.initial;
    if (staged && 'decorationId' in staged && staged.instanceId === instanceId && canFlipWallDecoration(staged.decorationId as CatDecorationId)) {
      setPlacementDraft(current => current ? { ...current, draft: { ...current.draft,
        initial: updatePlacedDecorationWallFlipByInstance([staged], instanceId, !getPlacedDecorationWallFlipped(staged))[0] } } : null);
      return true;
    }
    const current = saveRef.current;
    const placed = findPlacedDecorationByInstance(
      current.pet.placedDecorations,
      instanceId,
    );
    if (!placed) {
      return false;
    }

    const placement = resolveDecorationPlacement(placed.decorationId);
    if (!placement || !canFlipWallDecoration(placement.decorationId)) {
      return false;
    }

    setSave({
      ...current,
      pet: {
        ...current.pet,
        placedDecorations: updatePlacedDecorationWallFlipByInstance(
          current.pet.placedDecorations,
          instanceId,
          !getPlacedDecorationWallFlipped(placed),
        ),
      },
    });

    return true;
  }, [setSave, placementDraft]);

  const updateDecoration = useCallback((
    instanceId: string,
    supports: (decorationId: string) => boolean,
    update: (items: PlacedDecoration[] | undefined, id: string) => PlacedDecoration[],
    roomId?: HomeRoomId,
  ) => {
    const current = saveRef.current;
    const pet = current.pet;
    const remote = roomId && roomId !== (pet.homeRoomId ?? DEFAULT_HOME_ROOM_ID);
    const room = remote ? pet.homeRooms?.[roomId] : pet;
    const placed = findPlacedDecorationByInstance(room?.placedDecorations, instanceId);
    if (!room || !placed || !supports(placed.decorationId)) return false;
    const placedDecorations = update(room.placedDecorations, instanceId);
    setSave({ ...current, pet: remote ? { ...pet, homeRooms: { ...pet.homeRooms,
      [roomId]: { ...room, placedDecorations },
    } } : { ...pet, placedDecorations } });
    return true;
  }, [setSave]);

  const aimPlacedSpotlight = useCallback((instanceId: string, angle: number, swivel?: number) => {
    if (!Number.isFinite(angle) || (swivel !== undefined && !Number.isFinite(swivel))) return false;
    return updateDecoration(instanceId, isWallSpotlightDecorationId,
      (items, id) => aimPlacedSpotlightByInstance(items, id, angle, swivel));
  }, [updateDecoration]);

  const flipPlacedFridgeHinge = useCallback((instanceId: string) =>
    updateDecoration(instanceId, isFridgeDecorationId, flipPlacedFridgeHingeByInstance), [updateDecoration]);

  const togglePlacedFridge = useCallback((instanceId: string, opening?: "full" | "ajar", roomId?: HomeRoomId) =>
    updateDecoration(instanceId, isFridgeDecorationId,
      (items, id) => togglePlacedFridgeByInstance(items, id, opening), roomId), [updateDecoration]);

  const togglePlacedDecorationOpen = useCallback((instanceId: string, roomId?: HomeRoomId) => {
    const changed = updateDecoration(instanceId, isOpenableDecorationId, togglePlacedDecorationOpenByInstance, roomId);
    if (roomId || changed) return changed;
    const current = saveRef.current;
    // The cat can finish leaving a drawer after the player visits another room.
    const roomEntry = Object.entries(current.pet.homeRooms ?? {}).find(([roomId, room]) =>
      roomId !== (current.pet.homeRoomId ?? DEFAULT_HOME_ROOM_ID) && room.placedDecorations?.some(item => item.instanceId === instanceId && isOpenableDecorationId(item.decorationId)));
    if (!roomEntry) return false;
    const [ownerId, room] = roomEntry;
    setSave({ ...current, pet: { ...current.pet, homeRooms: { ...current.pet.homeRooms,
      [ownerId]: { ...room, placedDecorations: togglePlacedDecorationOpenByInstance(room.placedDecorations, instanceId) },
    } } });
    return true;
  }, [setSave, updateDecoration]);

  const togglePlacedCurtain = useCallback((instanceId: string, roomId?: HomeRoomId) =>
    updateDecoration(instanceId, isCurtainDecorationId, togglePlacedCurtainByInstance, roomId), [updateDecoration]);

  const togglePlacedDecorationPower = useCallback((instanceId: string, roomId?: HomeRoomId) =>
    updateDecoration(instanceId, isPoweredDecorationId, togglePlacedDecorationPowerByInstance, roomId), [updateDecoration]);

  const rotatePlacedToy = useCallback((instanceId: string) => {
    const current = saveRef.current;
    const placed = findPlacedToyByInstance(current.pet.placedToys, instanceId);
    if (!placed) return false;
    const nextIndex = getNextRotationIndex(getPlacedToyRotationIndex(placed), TOY_ROTATION_COUNT);
    setSave({ ...current, pet: { ...current.pet,
      placedToys: updatePlacedToyRotationByInstance(current.pet.placedToys, instanceId, nextIndex),
    } });
    return true;
  }, [setSave]);

  const changeRoomItemRotation = useCallback((item: RoomLayerItem, degrees: number, offset?: RoomItemOffset) => {
    const current = saveRef.current;
    const pet = setRoomItemRotation(current.pet, item, degrees, offset);
    if (pet === current.pet) return false;
    setSave({ ...current, pet });
    return true;
  }, [setSave]);

  const scalePlacedToy = useCallback((instanceId: string, direction: "up" | "down", offset?: RoomItemOffset) => {
    const current = saveRef.current;
    const placed = findPlacedToyByInstance(current.pet.placedToys, instanceId);
    if (!placed) return false;
    const scale = getPlacedToyScale(placed);
    if ((direction === "up" && !canScaleDecorationUp(scale)) ||
      (direction === "down" && !canScaleDecorationDown(scale))) return false;
    setSave({ ...current, pet: { ...current.pet,
      placedToys: updatePlacedToyScaleByInstance(current.pet.placedToys, instanceId, scaleDecorationBy(scale, direction), offset),
    } });
    return true;
  }, [setSave]);

  const scalePlacedDecoration = useCallback(
    (instanceId: string, direction: "up" | "down", offset?: RoomItemOffset) => {
      const current = saveRef.current;
      const placed = findPlacedDecorationByInstance(
        current.pet.placedDecorations,
        instanceId,
      );
      if (!placed) {
        return false;
      }

      const currentScale = getPlacedDecorationScale(placed);
      if (
        (direction === "up" && !canScaleDecorationUp(currentScale, placed.decorationId)) ||
        (direction === "down" && !canScaleDecorationDown(currentScale))
      ) {
        return false;
      }

      const nextScale = scaleDecorationBy(currentScale, direction, placed.decorationId);

      setSave({
        ...current,
        pet: {
          ...current.pet,
          placedDecorations: updatePlacedDecorationScaleByInstance(
            current.pet.placedDecorations,
            instanceId,
            nextScale,
            offset,
          ),
        },
      });

      return true;
    },
    [setSave],
  );

  const moveRoomLayerItem = useCallback(
    (item: RoomLayerItem, direction: "up" | "down") => {
      const current = saveRef.current;
      const order = normalizeRoomLayerOrder(current.pet);
      const next = shiftRoomLayerItem(order, item, direction);
      if (next === order) {
        return false;
      }

      setSave({
        ...current,
        pet: {
          ...current.pet,
          roomLayerOrder: next,
        },
      });

      return true;
    },
    [setSave],
  );

  const purchaseSkin = useCallback(async (skinId: CatSkinId, expectedPrice?: number): Promise<SkinPurchaseResult> => {
    const id = resolveCatSkinId(skinId);
    if (!id) return "invalid_item";
    if (saveRef.current.progress.skinsUnlocked.includes(id)) return "already_owned";
    return spendCoins('skin',id,expectedPrice);
  },[spendCoins]);

  const equipSkin = useCallback((skinId: CatSkinId) => {
    const resolvedId = resolveCatSkinId(skinId);
    if (!resolvedId) {
      return false;
    }

    const current = saveRef.current;
    if (!current.progress.skinsUnlocked.includes(resolvedId)) return false;

    setSave({
      ...current,
      pet: {
        ...current.pet,
        catSkinId: resolvedId,
      },
    });

    return true;
  }, [setSave]);

  const startNewGameSlot = useCallback(async () => {
    const newId = createSaveId();
    await setActiveSaveId(newId);
    activeSaveIdRef.current = newId;
    blockCloudPushRef.current = true;

    const fresh = { ...createDefaultGameSave(), accountOwnerId: userId ?? undefined };
    skipNextPersist.current = false;
    setSave(fresh);
    await clearGameSave();
    await saveGameSave(fresh);
    setCloudRestorePromptDismissed(true);
  }, [setSave, userId]);

  const switchToCloudSave = useCallback(
    async (saveId: string): Promise<boolean> => {
      if (!userId) return false;

      try {
        const remote = await pullRemoteSave(userId, saveId);
        if (!remote) return false;

        blockCloudPushRef.current = false;
        await setActiveSaveId(saveId);
        activeSaveIdRef.current = saveId;
        skipNextPersist.current = false;
        setSave(remote.save);
        const clientUpdatedAt = await saveGameSave(saveRef.current);
        await pushRemoteSave(userId, saveId, {
          save: remote.save,
          clientUpdatedAt,
        });
        return true;
      } catch {
        return false;
      }
    },
    [userId, setSave],
  );

  const acceptCloudRestore = useCallback(
    async (saveId: string): Promise<boolean> => {
      const ok = await switchToCloudSave(saveId);
      if (ok) {
        setCloudRestoreCandidates([]);
        setCloudRestorePromptDismissed(false);
      }
      return ok;
    },
    [switchToCloudSave],
  );

  const fetchSwitchableCloudSaves = useCallback(async (): Promise<
    CloudSaveSummary[]
  > => {
    if (!userId) return [];

    const remotes = await listRemoteSaveSnapshots(userId);
    const activeId = activeSaveIdRef.current ?? (await getActiveSaveId());
    return listSwitchableCloudSaves(remotes, activeId);
  }, [userId]);

  const declineCloudRestore = useCallback(() => {
    void startNewGameSlot();
  }, [startNewGameSlot]);

  const showCloudRestorePrompt = useCallback(() => {
    if (!userId) {
      setCloudRestorePromptDismissed(false);
      return;
    }

    void (async () => {
      const remotes = await listRemoteSaveSnapshots(userId);
      const activeId = activeSaveIdRef.current ?? (await getActiveSaveId());
      const candidates = listRestorableCloudSaves(
        {
          save: saveRef.current,
          clientUpdatedAt: (await getLocalSaveUpdatedAt()) || 0,
        },
        remotes,
        activeId,
      );
      setCloudRestoreCandidates(candidates);
      setCloudRestorePromptDismissed(false);
    })();
  }, [userId]);

  const completeOnboarding = useCallback(
    async (options: { name: string; catSkinId: CatSkinId }) => {
      const trimmed = normalizePetName(options.name);
      if (!trimmed || !userId) return false;

      const skinId = resolveCatSkinId(options.catSkinId);
      blockCloudPushRef.current = false;

      let saveId = activeSaveIdRef.current ?? (await getActiveSaveId());
      if (!saveId) {
        saveId = createSaveId();
        await setActiveSaveId(saveId);
        activeSaveIdRef.current = saveId;
      }

      const nextSave: GameSave = {
        ...createDefaultGameSave(),
        accountOwnerId: userId,
        pet: {
          ...createDefaultGameSave().pet,
          name: trimmed,
          type: "cat",
          catSkinId: skinId,
          lastCareAt: Date.now(),
        },
        progress: {
          ...createDefaultGameSave().progress,
          skinsUnlocked: [skinId],
        },
        hasCompletedOnboarding: true,
        startedAt: Date.now(),
      };

      setSave(nextSave);
      const clientUpdatedAt = await saveGameSave(nextSave);
      await pushRemoteSave(userId, saveId, {
        save: nextSave,
        clientUpdatedAt,
      });
      return true;
    },
    [userId, setSave],
  );

  const dismissWalletNotice = useCallback((id:string)=>{
    setSave(save=>save.walletNotices?.some(notice=>notice.id===id)
      ? {...save,walletNotices:save.walletNotices.filter(notice=>notice.id!==id)} : save);
  },[setSave]);

  const actions = useMemo<GameActions>(
    () => ({
      setWorldClock,
      setWorldWeather,
      answerPuzzle,
      recordLearningHelp,
      answerLearningReview,
      beginChallenge,
      expireChallenge,
      feedPet,
      feedPetBite,
      refreshWallet,
      dismissWalletNotice,
      setPet,
      syncToCloud,
      reloadProgressFromCloud,
      setProgress,
      buyLife,
      purchaseVisualHelp,
      purchaseRoom,
      equipRoom,
      visitHomeRoom,
      sendCatToRoom,
      cancelPlacementDraft,
      commitRoomEdit,
      requestRoomDecoration,
      clearDecorationEntry,
      purchaseBed,
      equipBed,
      removeBedFromRoom,
      flipEquippedBed,
      scaleEquippedBed,
      purchaseToy,
      placeToyInRoom,
      removeToyFromRoom,
      scalePlacedToy,
      rotatePlacedToy,
      setRoomItemRotation: changeRoomItemRotation,
      applyRoomPack,
      purchasePack,
      purchaseDecoration,
      placeDecorationInRoom,
      removeDecorationFromRoom,
      rotatePlacedDecoration,
      setFurnitureColor,
      flipPlacedDecorationWall,
      togglePlacedDecorationPower,
      togglePlacedCurtain,
      togglePlacedDecorationOpen,
      togglePlacedFridge,
      flipPlacedFridgeHinge,
      aimPlacedSpotlight,
      scalePlacedDecoration,
      moveRoomLayerItem,
      purchaseSkin,
      equipSkin,
      completeOnboarding,
      recordInteraction,
      acceptCloudRestore,
      declineCloudRestore,
      showCloudRestorePrompt,
      fetchSwitchableCloudSaves,
      switchToCloudSave,
      deleteAllUserData,
    }),
    [
      setWorldClock,
      setWorldWeather,
      answerPuzzle,
      recordLearningHelp,
      answerLearningReview,
      beginChallenge,
      expireChallenge,
      feedPet,
      feedPetBite,
      refreshWallet,
      dismissWalletNotice,
      setPet,
      syncToCloud,
      reloadProgressFromCloud,
      setProgress,
      buyLife,
      purchaseVisualHelp,
      purchaseRoom,
      equipRoom,
      visitHomeRoom,
      sendCatToRoom,
      cancelPlacementDraft,
      commitRoomEdit,
      requestRoomDecoration,
      clearDecorationEntry,
      purchaseBed,
      equipBed,
      removeBedFromRoom,
      flipEquippedBed,
      scaleEquippedBed,
      purchaseToy,
      placeToyInRoom,
      removeToyFromRoom,
      scalePlacedToy,
      rotatePlacedToy,
      changeRoomItemRotation,
      applyRoomPack,
      purchasePack,
      purchaseDecoration,
      placeDecorationInRoom,
      removeDecorationFromRoom,
      rotatePlacedDecoration,
      setFurnitureColor,
      flipPlacedDecorationWall,
      togglePlacedDecorationPower,
      togglePlacedCurtain,
      togglePlacedDecorationOpen,
      togglePlacedFridge,
      flipPlacedFridgeHinge,
      aimPlacedSpotlight,
      scalePlacedDecoration,
      moveRoomLayerItem,
      purchaseSkin,
      equipSkin,
      completeOnboarding,
      recordInteraction,
      acceptCloudRestore,
      declineCloudRestore,
      showCloudRestorePrompt,
      fetchSwitchableCloudSaves,
      switchToCloudSave,
      deleteAllUserData,
    ],
  );

  const visibleCoins = save.walletAuthority?.user_id===userId && save.walletAuthority.environment===getWalletEnvironment() ? save.wallet.coins : 0;
  const wallet = useMemo<Wallet>(() => ({ coins: visibleCoins }), [visibleCoins]);
  const value = useMemo<GameContextValue>(
    () => ({
      ...actions,
      lastPuzzleAnswer: lastPuzzleAnswer?.attemptId === save.progress.processedAttemptIds?.at(-1) ? lastPuzzleAnswer : undefined,
      catRestedAt,
      worldClock: save.worldClock ?? initialWorldClock,
      isReady: isReady && isAuthReady && (!userId || save.accountOwnerId === userId),
      hasCompletedOnboarding: save.hasCompletedOnboarding,
      pet: save.pet,
      wallet,
      isWalletReady,
      progress: save.progress,
      coinTransactions: save.coinTransactions ?? EMPTY_COIN_TRANSACTIONS,
      pendingPackIds: (save.pendingWalletPurchases ?? []).filter(p => p.kind === 'pack' && p.userId === userId && p.environment === getWalletEnvironment() && p.status === 'pending').map(p => p.itemId),
      pendingPurchaseCount: (save.pendingWalletPurchases??[]).filter(p=>p.userId===userId && p.environment===getWalletEnvironment() && p.status==='pending').length,
      walletNotices: save.walletNotices ?? EMPTY_WALLET_NOTICES,
      creditedPurchaseIds: save.creditedPurchaseIds ?? EMPTY_PURCHASE_IDS,
      placementDraft,
      decorationEntry,
      cloudRestoreCandidates,
      cloudRestoreCheckComplete,
      cloudRestorePromptDismissed,
    }),
    [actions, lastPuzzleAnswer, catRestedAt, save.worldClock, save.accountOwnerId, save.hasCompletedOnboarding, save.pet, save.progress,
      save.coinTransactions, save.pendingWalletPurchases, save.walletNotices, save.creditedPurchaseIds,
      initialWorldClock, isReady, isAuthReady, userId, wallet, isWalletReady,
      placementDraft, decorationEntry, cloudRestoreCandidates, cloudRestoreCheckComplete, cloudRestorePromptDismissed],
  );

  return <GameActionsContext.Provider value={actions}>
    <GameContext.Provider value={value}>{children}</GameContext.Provider>
  </GameActionsContext.Provider>;
}

export function useGame(): GameContextValue {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error("useGame must be used within a GameProvider");
  }
  return context;
}

/** Subscribe to commands without repainting when pet, progress or wallet data changes. */
export function useGameActions(): GameActions {
  const context = useContext(GameActionsContext);
  if (!context) throw new Error("useGameActions must be used within a GameProvider");
  return context;
}
