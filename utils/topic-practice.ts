import { getPuzzlePathLocation, resolvePathSession } from "@/constants/puzzle-path";
import { getPuzzlesByDifficulty, PUZZLE_DIFFICULTIES } from "@/constants/puzzles";
import type { Progress } from "@/types/game";
import type { TopicStatsRow } from "@/utils/topic-stats";

/** A stats topic can span several paths. Prefer the latest matching task the player can open. */
export function getTopicPractice(rows: TopicStatsRow[], progress: Progress) {
  const candidates = rows.filter(row => row.recentAttempts >= 3 && (row.recentAccuracy ?? 1) < 0.8)
    .sort((a, b) => (a.recentAccuracy ?? 1) - (b.recentAccuracy ?? 1));
  if (!candidates.length) return;

  const history = progress.attemptedPuzzleIds ?? progress.completedPuzzleIds ?? [];
  const recency = new Map(history.map((id, index) => [id, index]));
  const puzzles = PUZZLE_DIFFICULTIES.flatMap(difficulty => getPuzzlesByDifficulty("en", difficulty));
  for (const { topic } of candidates) {
    const matches = puzzles.filter(puzzle => puzzle.topic === topic)
      .sort((a, b) => (recency.get(b.id) ?? -1) - (recency.get(a.id) ?? -1));
    for (const puzzle of matches) {
      const location = getPuzzlePathLocation(puzzle.id);
      if (!location) continue;
      const { lesson, level } = location;
      const session = resolvePathSession(lesson.difficulty, lesson.id, level.id, undefined, progress);
      // Locked steps and redirects into a different timed task are not practice for this puzzle.
      if (session?.level.id !== level.id) continue;
      return { topic, params: { difficulty: lesson.difficulty, lesson: lesson.id, level: level.id } };
    }
  }
}
