export type PetMood =
  | "idle"
  | "excited"
  | "dancing"
  | "eating"
  | "angry"
  | "sad"
  | "fallingAsleep"
  | "sleeping"
  | "lyingDown"
  | "resting";

/** Short puzzle / reward clips — not derived from pet stats. */
export type PetReaction = "petLean" | "correct" | "incorrect" | "coinCatch" | "playBox" | "playBall" | "playYarn" | "playFeather";

export type PetAnimationState = PetMood | PetReaction;

export type PetType = "dog" | "cat";

export type PetStats = {
  level: number;
  hunger: number;
  happiness: number;
  cleanliness: number;
};

export type RoomItemOffset = {
  x: number;
  y: number;
};

export type RoomItemSupport = { parentId: string; position: [number, number, number]; heading: number };

export type PlacedToy = {
  support?: RoomItemSupport;
  toyId: string;
  /** Unique id per placed instance (supports multiple of the same toy). */
  instanceId: string;
  offset: RoomItemOffset;
  /** Display scale multiplier; defaults to 2 for scratching posts and 1 for small toys. */
  scale?: number;
  /** Quarter-turn orientation in the room (0..3, default 0). */
  rotationIndex?: number;
  /** Additional yaw in degrees, independent of legacy quarter turns. */
  rotationDegrees?: number;
};

export type PlacedDecoration = {
  /** A finish belongs to this copy, independently of the purchased product. */
  furnitureColor?: import("@/utils/furniture-color").FurnitureColor;
  support?: RoomItemSupport;
  /** A doorway connects named spaces, independently of their background. */
  doorDestination?: import("@/constants/home-rooms").HomeRoomId;
  decorationId: string;
  /** Unique id per placed instance (supports multiple of the same decoration). */
  instanceId: string;
  offset: RoomItemOffset;
  /** Sprite variant when the decoration has rotation options. */
  rotationIndex?: number;
  /** Additional yaw in degrees, independent of the chosen sprite/style. */
  rotationDegrees?: number;
  /** Mirror horizontally for the opposite isometric wall (windows). */
  wallFlipped?: boolean;
  /** Power, saved separately for each placed unit. */
  poweredOn?: boolean;
  /** Saved cupboard, drawer, lid or window position. */
  opened?: boolean;
  /** Beam tilt from downward, positive angles aim back toward the wall. */
  spotlightAngle?: number;
  /** Sideways head swivel, independent of the wall mount's orientation. */
  spotlightSwivel?: number;
  /** Curtains start open; false closes this placed pair. */
  curtainOpen?: boolean;
  /** Closed by default; true opens fully, "ajar" leaves the door at 20 degrees. */
  fridgeOpen?: boolean | "ajar";
  /** Override the appliance's authored door hinge side. */
  fridgeHingeSide?: "left" | "right";
  /** Display scale multiplier (default 1). */
  scale?: number;
};

/** Draw order for bed, placed decor, and toys (pet stays on top). */
export type RoomLayerItem =
  | { kind: "bed" }
  | { kind: "decoration"; decorationId: string; instanceId: string }
  | { kind: "toy"; toyId: string; instanceId: string };

// Apartment coordinates at rest. The carrier and animation clocks are transient.
export type FallenProp = { id: string; from: [number, number, number]; dx: number; dz: number };

export type PetProfile = {
  fallenProps?: FallenProp[];
  /** Height per unit width used by the saved screen-relative furniture offsets. */
  roomLayoutAspect?: number;
  /** Room currently being viewed. */
  homeRoomId?: import("@/constants/home-rooms").HomeRoomId;
  homeRoomNames?: import("@/utils/home-room-names").HomeRoomNames;
  /** The cat stays here when the player browses other rooms. */
  catHomeRoomId?: import("@/constants/home-rooms").HomeRoomId;
  homeRooms?: Partial<Record<import("@/constants/home-rooms").HomeRoomId, import("@/utils/home-rooms").HomeRoomState>>;
  roomLayouts?: Record<string, import("@/utils/room-layout").RoomLayout>;
  savedRoomLayouts?: Record<string, import("@/utils/room-layout").RoomLayout>;
  type: PetType;
  name: string;
  stats: PetStats;
  /** Unix ms — anchor for hunger/happiness decay between sessions. */
  lastCareAt: number;
  /** Unix ms — last tap anywhere in the app; used for idle sleep. */
  lastInteractionAt?: number;
  /** Persisted asleep loop — cleared when the player feeds or pets. */
  isAsleep?: boolean;
  /** Full set and legacy furniture layout key. Overrides reference the source room model. */
  roomId?: string;
  wallId?: string;
  floorId?: string;
  /** Normalized offset from room center (-1..1). */
  roomPetOffset?: { x: number; y: number };
  /** Equipped bed in the cat room (`brown`, `green`, …). */
  bedId?: string;
  /** Normalized offset for the equipped bed (-1..1). */
  roomBedOffset?: { x: number; y: number };
  /** Mirror human beds horizontally in the room. */
  bedFlipped?: boolean;
  bedColor?: import("@/utils/furniture-color").FurnitureColor;
  bedRotationDegrees?: number;
  /** Display scale multiplier for the equipped bed (default 1.3). */
  bedScale?: number;
  /** Toys currently placed in the cat room. */
  placedToys?: PlacedToy[];
  /** Decorations currently placed in the cat room. */
  placedDecorations?: PlacedDecoration[];
  /** Bottom-to-top draw order for room furniture (pet renders above this). */
  roomLayerOrder?: RoomLayerItem[];
  /** Cat fur color (`orange`, `grey`, `white`). */
  catSkinId?: string;
};

export type Wallet = {
  coins: number;
};

export type PuzzleProgress = {
  easy: number;
  medium: number;
  hard: number;
};

export type LivesState = {
  current: number;
  /** When the next life regenerates (null when at max lives). */
  nextRegenAt: number | null;
};

export type TopicAttemptStats = {
  correct: number;
  wrong: number;
  /** Last ten outcomes for this topic, oldest first. */
  recent?: boolean[];
};

/** Per puzzle topic (`addition`, `fractions`, …). */
export type TopicStatsMap = Partial<Record<import("./puzzle").PuzzleTopic, TopicAttemptStats>>;

export type ChallengeAttempt = {
  mode?: "timed" | "untimed";
  id: string;
  levelId: string;
  puzzleId: string;
  startedAt: number;
  deadlineAt: number;
  status: "active" | "expired" | "completed";
  lifeLost?: boolean;
  /** The timed checkpoint and every later puzzle in this path level. */
  puzzleIds?: string[];
  /** A sequential, provisional prefix, committed only when the whole run succeeds. */
  solvedPuzzleIds?: string[];
};

export type Progress = {
  pathVersion?: 1;
  completedPathLessonIds?: string[];
  unlockedPathLessonIds?: string[];
  learningEvidence?: import("./learning").LearningEvidence;
  learningSupportIds?: string[];
  reviewAttemptKeys?: string[];
  /** A single durable timed run; leaving or refreshing cannot reset its deadline. */
  challengeAttempt?: ChallengeAttempt;
  /** Separate from the save format: replacing the curriculum resets learning only. */
  puzzleContentVersion?: number;
  topicStatsByDifficulty?: Partial<Record<import("@/types/puzzle").PuzzleDifficulty, TopicStatsMap>>;
  starterSuggestions?: boolean;
  storeGoal?: { kind: "room" | "bed" | "toy" | "decoration" | "skin"; id: string };
  /** Earned completions retained for pet growth after a learning reset. */
  lifetimeCompletedPuzzleIds?: string[];
  completedPuzzleIds?: string[];
  /** Unique puzzle IDs ordered by last attempt, including mistakes, most recent last. */
  attemptedPuzzleIds?: string[];
  processedAttemptIds?: string[];
  lastPuzzleDay?: string;
  streak: number;
  /** Correct first completions; mistakes leave the learning streak intact. */
  puzzleStreak: number;
  puzzlesSolved: PuzzleProgress;
  lives: LivesState;
  /** Puzzle ids with a permanently unlocked visual help. */
  visualHelpsUnlocked: string[];
  /** Room sets, wall finishes and flooring receipts. The starter set is always owned. */
  roomsUnlocked: string[];
  /** Themed packs delivered to this save. */
  packsOwned: string[];
  /** Includes both new purchases and the one-time update to the original kitchen. */
  graphiteKitchenLightingGranted?: boolean;
  /** Existing pack receipts have received their solid-wall alternatives. */
  roomPackWallDecorGranted?: boolean;
  /** Cat beds the player owns. */
  bedsUnlocked: string[];
  /** Cat toys the player owns. */
  toysUnlocked: string[];
  /** How many of each toy type the player has purchased. */
  toyQuantities?: Record<string, number>;
  /** Room decorations the player owns. */
  decorationsUnlocked: string[];
  /** Plan IDs whose one-time decoration has already entered this pet's inventory. */
  catPlanRewardsClaimed?: string[];
  /** How many of each decoration type the player owns, purchased or earned. */
  decorationQuantities?: Record<string, number>;
  /** Cat fur colors the player owns. */
  skinsUnlocked: string[];
  /** Per-topic correct/wrong attempt counts for the stats screen. */
  topicStats?: TopicStatsMap;
};
