import extras from "@/data/puzzle-path-extras.json";
import { LEARNING_CATALOG, getLearningProgress, getPracticeIds, getRequiredIds, isLessonAvailable, type LearningSession } from "@/constants/curriculum";
import type { LearningLesson, LearningLevel } from "@/types/curriculum";
import type { Progress } from "@/types/game";
import type { PuzzleDifficulty } from "@/types/puzzle";

/** Expand older grouped tasks into the current path without changing saved IDs. */
export const PUZZLE_PATHS: LearningLesson[] = LEARNING_CATALOG.lessons.map(lesson => {
  const practice = lesson.levels.filter(level => level.kind === "practice" && level.puzzleIds.length === 1);
  const applications = lesson.levels.filter(level => level.kind === "practice" && level.puzzleIds.length > 1).flatMap(level =>
    level.puzzleIds.map((id, index): LearningLevel => ({ id: `${level.id}-step-${index + 1}`, kind: "practice",
      title: lesson.title, description: lesson.description, puzzleIds: [id] })));
  const challenge = lesson.levels.filter(level => level.kind === "challenge");
  const review = (extras as Record<string, string[]>)[lesson.id].map((id): LearningLevel => ({ id, kind: "practice",
    title: lesson.title, description: lesson.description, puzzleIds: [id] }));
  return { ...lesson, levels: [...practice, ...applications, ...challenge, ...review] };
});
const locations = new Map(PUZZLE_PATHS.flatMap(lesson => lesson.levels.map(level => [level.id, { lesson, level }] as const)));
// Each expanded step has one puzzle. Its saved ID can differ from its navigation ID.
const puzzleLocations = new Map(Array.from(locations.values(), location => [location.level.puzzleIds[0], location] as const));
const lessonIds = new Set(PUZZLE_PATHS.map(lesson => lesson.id));
type PathProgress = Pick<Progress, "completedPuzzleIds" | "attemptedPuzzleIds" | "challengeAttempt" | "completedPathLessonIds" | "unlockedPathLessonIds">;
export const getPathLocation = (id: string) => locations.get(id);
export const getPuzzlePathLocation = (puzzleId: string) => puzzleLocations.get(puzzleId);
/** Keep one entry per puzzle, moving retries to the end of the history. */
export function mergePathAttempts(previous: readonly string[] | undefined, attempts: readonly string[]) {
  const history = new Set(previous);
  for (const id of attempts) {
    history.delete(id);
    history.add(id);
  }
  return [...history];
}
export function getPathCompletedIds(progress: Pick<Progress, "completedPuzzleIds" | "challengeAttempt">): string[] {
  return [...new Set([...(progress.completedPuzzleIds ?? []),
    ...(progress.challengeAttempt?.status === "active" ? progress.challengeAttempt.solvedPuzzleIds ?? [] : [])])];
}
export function getChallengePathLocation(attempt: NonNullable<Progress["challengeAttempt"]>) {
  const start = getPathLocation(attempt.levelId);
  const level = start?.lesson.levels.find(item => item.puzzleIds.includes(attempt.puzzleId));
  return start && level ? { lesson: start.lesson, level } : start;
}
function getLivePathLocation(progress: PathProgress) {
  const run = progress.challengeAttempt;
  return run?.status === "active" && (run.mode === "untimed" || run.deadlineAt > Date.now())
    ? getChallengePathLocation(run) : undefined;
}
export const getTopicPaths = (difficulty: PuzzleDifficulty, topicId: string) => PUZZLE_PATHS.filter(l => l.difficulty === difficulty && l.topicId === topicId);
export const getPathLesson = (difficulty: PuzzleDifficulty, id?: string) => PUZZLE_PATHS.find(l => l.difficulty === difficulty && l.id === id);
export function getPathProgress(lesson: LearningLesson, progress: PathProgress) {
  const ids = lesson.levels.flatMap(l => l.puzzleIds);
  const counts = getLearningProgress(ids, getPathCompletedIds(progress));
  // Timed answers can fill the run's progress, but only settled answers unlock levels.
  return { ...counts, complete: getLearningProgress(ids, progress.completedPuzzleIds ?? []).complete || !!progress.completedPathLessonIds?.includes(lesson.id) };
}
/** Count every playable puzzle, including challenges and newly added review tasks. */
export function getTopicPathProgress(difficulty: PuzzleDifficulty, topicId: string, progress: PathProgress) {
  return getLearningProgress(getTopicPaths(difficulty, topicId).flatMap(lesson => lesson.levels.flatMap(level => level.puzzleIds)),
    progress.completedPuzzleIds ?? []);
}
export function isPathAvailable(lesson: LearningLesson, progress: PathProgress): boolean {
  if (progress.unlockedPathLessonIds?.includes(lesson.id) || progress.completedPathLessonIds?.includes(lesson.id)) return true;
  if (lesson.levels.some(l => l.puzzleIds.some(id => progress.completedPuzzleIds?.includes(id)))) return true;
  const track = getTopicPaths(lesson.difficulty, lesson.topicId);
  const index = track.findIndex(l => l.id === lesson.id);
  return index >= 0 && track.slice(0, index).every(l => getPathProgress(l, progress).complete);
}
export function getPathStepState(lesson: LearningLesson, level: LearningLevel, progress: PathProgress) {
  const completed = getPathCompletedIds(progress);
  if (level.puzzleIds.every(id => completed.includes(id))) return "completed" as const;
  if (!isPathAvailable(lesson, progress)) return "locked" as const;
  if (progress.challengeAttempt?.puzzleId === level.puzzleIds[0] && progress.challengeAttempt.status === "active") return "current" as const;
  // A previously finished level remains open, including its new review questions.
  if (progress.completedPathLessonIds?.includes(lesson.id)) return "current" as const;
  const index = lesson.levels.findIndex(l => l.id === level.id);
  return index >= 0 && lesson.levels.slice(0, index).every(l => l.puzzleIds.every(id => completed.includes(id))) ? "current" as const : "locked" as const;
}
export function getPathRecommendation(difficulty: PuzzleDifficulty, progress: PathProgress, topicId?: string) {
  const candidates = PUZZLE_PATHS.filter(l => l.difficulty === difficulty && (!topicId || l.topicId === topicId) && isPathAvailable(l, progress));
  const location = getLivePathLocation(progress);
  if (location && candidates.some(l => l.id === location.lesson.id)) return { ...location, resumeChallenge: true };
  const unfinished = candidates.filter(l => !getPathProgress(l, progress).complete);
  const attempts = [...(progress.completedPuzzleIds ?? []), ...(progress.attemptedPuzzleIds ?? [])];
  const unfinishedIds = new Set(unfinished.map(item => item.id));
  let lesson = unfinished[0];
  for (let i = attempts.length - 1; i >= 0; i--) {
    const started = getPuzzlePathLocation(attempts[i])?.lesson;
    if (started && unfinishedIds.has(started.id)) { lesson = started; break; }
  }
  lesson ??= candidates[0];
  if (!lesson) return;
  const level = lesson.levels.find(l => getPathStepState(lesson, l, progress) === "current") ?? lesson.levels[0];
  return { lesson, level, resumeChallenge: false };
}
/** Offer a continuation only when this difficulty has saved activity. */
export function getPathResumeRecommendation(difficulty: PuzzleDifficulty, progress: PathProgress) {
  const recommendation = getPathRecommendation(difficulty, progress);
  if (!recommendation) return;
  if (recommendation.resumeChallenge) return recommendation;
  if (getPathProgress(recommendation.lesson, progress).complete) return;
  const history = [...(progress.completedPuzzleIds ?? []), ...(progress.attemptedPuzzleIds ?? [])];
  for (let index = history.length - 1; index >= 0; index--) {
    const last = getPuzzlePathLocation(history[index])?.lesson;
    if (last?.difficulty !== difficulty) continue;
    // Finishing a level should continue its topic, not jump to the catalog's first topic.
    const next = getPathRecommendation(difficulty, progress, last.topicId);
    return next && !getPathProgress(next.lesson, progress).complete ? next : recommendation;
  }
  return PUZZLE_PATHS.some(lesson => lesson.difficulty === difficulty && progress.completedPathLessonIds?.includes(lesson.id)) ? recommendation : undefined;
}
export function resolvePathSession(difficulty: PuzzleDifficulty, lessonId: string | undefined, levelId: string | undefined,
  phaseParam: string | undefined, progress: PathProgress): LearningSession | null {
  const lesson = getPathLesson(difficulty, lessonId);
  if (!lesson || !levelId || phaseParam !== undefined && !/^\d+$/.test(phaseParam)) return null;
  // Older grouped-task links land on the corresponding individual puzzle.
  const archived = LEARNING_CATALOG.lessons.find(l => l.id === lessonId)?.levels.find(l => l.id === levelId);
  const grouped = archived && archived.puzzleIds.length > 1;
  const phase = phaseParam === undefined && grouped
    ? Math.max(0, archived.puzzleIds.findIndex(id => !progress.completedPuzzleIds?.includes(id))) : Number(phaseParam ?? 0);
  if (!Number.isSafeInteger(phase) || phase < 0) return null;
  let level = grouped ? lesson.levels.find(l => l.puzzleIds[0] === archived.puzzleIds[phase])
    : phase === 0 ? lesson.levels.find(l => l.id === levelId) : undefined;
  const run = progress.challengeAttempt;
  if (level && run?.puzzleIds?.includes(level.puzzleIds[0])) {
    if (run.status === "expired") level = lesson.levels.find(item => item.id === run.levelId);
    else if (run.status === "active") level = lesson.levels.find(item => item.puzzleIds.includes(run.puzzleId));
  }
  if (!level || getPathStepState(lesson, level, progress) === "locked") return null;
  return { lesson, level, phase: 0 };
}
/** A topic node opens its level directly, resuming the first unfinished puzzle. */
export function getPathEntry(lesson: LearningLesson, progress: PathProgress) {
  if (!isPathAvailable(lesson, progress)) return;
  const active = progress.challengeAttempt;
  const running = active?.status === "active" && (active.mode === "untimed" || active.deadlineAt > Date.now())
    ? lesson.levels.find(level => level.puzzleIds.includes(active.puzzleId)) : undefined;
  const retry = active?.status === "expired" ? lesson.levels.find(level => level.id === active.levelId) : undefined;
  const level = running ?? retry ?? lesson.levels.find(level => getPathStepState(lesson, level, progress) === "current") ?? lesson.levels[0];
  return { lesson, level, replay: getLearningProgress(lesson.levels.flatMap(item => item.puzzleIds), progress.completedPuzzleIds ?? []).complete };
}

/** Show the run being resumed, including provisional answers. A replay has its own cursor. */
export function getPathResumeSteps(lesson: LearningLesson, progress: PathProgress) {
  const entry = getPathEntry(lesson, progress);
  if (entry?.replay) {
    const current = lesson.levels.indexOf(entry.level);
    return lesson.levels.map((_, index) => index < current);
  }
  const completed = new Set(getPathCompletedIds(progress));
  return lesson.levels.map(level => level.puzzleIds.every(id => completed.has(id)));
}

/** Count the same completed levels as the trail, regardless of which puzzle resumes next. */
export function getTopicSelectionState(difficulty: PuzzleDifficulty, topicId: string, progress: PathProgress) {
  const lessons = getTopicPaths(difficulty, topicId);
  const ids = new Set(lessons.flatMap(lesson => lesson.levels.flatMap(level => level.puzzleIds)));
  const completedPuzzleIds = progress.completedPuzzleIds?.filter(id => ids.has(id));
  const started = completedPuzzleIds?.length || progress.attemptedPuzzleIds?.some(id => ids.has(id))
    || lessons.some(lesson => progress.completedPathLessonIds?.includes(lesson.id))
    || (progress.challengeAttempt && ids.has(progress.challengeAttempt.puzzleId));
  if (!started) return { state: "new", levelCount: lessons.length } as const;

  const scoped = { ...progress, completedPuzzleIds };
  const count = lessons.filter(lesson => getPathProgress(lesson, scoped).complete).length;
  if (count === lessons.length) return { state: "completed" } as const;
  return { state: "started", count, total: lessons.length } as const;
}

function getLatestAttemptLesson(progress: PathProgress) {
  const last = progress.attemptedPuzzleIds?.at(-1) ?? progress.completedPuzzleIds?.at(-1);
  return last ? getPuzzlePathLocation(last)?.lesson : undefined;
}

export function getLastPlayedLesson(progress: PathProgress) {
  return getLivePathLocation(progress)?.lesson ?? getLatestAttemptLesson(progress);
}

export function getInvitationEntry(progress: PathProgress) {
  const active = getLivePathLocation(progress);
  if (active) {
    const entry = getPathEntry(active.lesson, progress);
    if (entry) return entry;
  }
  const recent = getLatestAttemptLesson(progress);
  // Check saved answers once, including new questions in older lessons.
  // Only calculate the precise step for the selected lesson on tap.
  const solved = new Set(progress.completedPuzzleIds);
  const available = (lesson: LearningLesson) =>
    lesson.levels.some(level => level.puzzleIds.some(id => !solved.has(id))) && isPathAvailable(lesson, progress);
  if (recent) {
    const next = available(recent) ? recent
      : getTopicPaths(recent.difficulty, recent.topicId).find(available)
        ?? PUZZLE_PATHS.find(lesson => lesson.difficulty === recent.difficulty && available(lesson));
    if (next) return getPathEntry(next, progress);
  }
  const first = PUZZLE_PATHS.find(available);
  return first && getPathEntry(first, progress);
}

/** The next numbered level stays on the same topic and respects saved unlocks. */
export function getNextPathLevel(lesson: LearningLesson, progress: PathProgress) {
  if (!getPathProgress(lesson, progress).complete) return;
  const track = getTopicPaths(lesson.difficulty, lesson.topicId);
  const index = track.findIndex(item => item.id === lesson.id);
  const next = index >= 0 ? track[index + 1] : undefined;
  return next ? getPathEntry(next, progress) : undefined;
}

/** A level is one ten-puzzle session. Continue its unfinished puzzles first. */
export function getNextPathStep(lesson: LearningLesson, level: LearningLevel, progress: PathProgress, replay = false) {
  const index = lesson.levels.findIndex(l => l.id === level.id);
  if (index < 0) return;
  const run = progress.challengeAttempt;
  // A replay's remaining tasks are already permanently completed. Follow the
  // active run's cursor instead of searching for an unfinished saved answer.
  if (run?.status === "active" && run.puzzleIds?.includes(level.puzzleIds[0])) {
    const next = lesson.levels.find(item => item.puzzleIds.includes(run.puzzleId));
    return next && next.id !== level.id ? { lesson, level: next } : undefined;
  }
  const next = replay ? lesson.levels[index + 1]
    : lesson.levels.slice(index + 1).find(item => getPathStepState(lesson, item, progress) === "current");
  if (next && getPathStepState(lesson, next, progress) !== "locked") return { lesson, level: next };
  // A resumed legacy challenge can precede unfinished application puzzles.
  const unfinished = lesson.levels.find(l => getPathStepState(lesson, l, progress) === "current");
  if (unfinished) return { lesson, level: unfinished };
}
/** Freeze legacy completion/unlocks once; never manufacture answers or reward claims. */
export function migratePathProgress(value: Partial<Progress>, completed: string[]) {
  const clean = (ids: unknown) => Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === "string" && lessonIds.has(id)))] : [];
  if (value.pathVersion === 1) return { pathVersion: 1 as const,
    completedPathLessonIds: clean(value.completedPathLessonIds), unlockedPathLessonIds: clean(value.unlockedPathLessonIds) };
  return { pathVersion: 1 as const,
    completedPathLessonIds: LEARNING_CATALOG.lessons.filter(l => getLearningProgress(getRequiredIds(l), completed).complete).map(l => l.id),
    unlockedPathLessonIds: LEARNING_CATALOG.lessons.filter(l => isLessonAvailable(l, completed) &&
      (getLearningProgress(getPracticeIds(l), completed).solved > 0 || getTopicPaths(l.difficulty, l.topicId)[0]?.id !== l.id)).map(l => l.id) };
}
