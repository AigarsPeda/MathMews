import type { Stroke } from '@/utils/cat-trail/drawn-trail';
import type { TrailKnockState } from '@/utils/native-trail-knock';

// A course is every stroke run since the cat last left home. The current
// stroke carries the earlier ones, so room switching, undo and restore
// recover the whole course without a separate history to keep in step.
export type CourseLeg = Pick<Stroke, 'points' | 'start'> & { fast: boolean; far: boolean };
export type CourseStroke = Stroke & { before?: CourseLeg[] };
export type CourseReplay = { legs: CourseLeg[]; at: number; fallen: Map<string, TrailKnockState> };

// Keep the pace and exact start of each stroke. The planner is deterministic,
// so every leg ends where the next one was drawn from. Fallen props are left
// out: a replay starts with a tidy room and collects its own hits.
export function courseLegs(line: CourseStroke, fast: boolean, far: boolean): CourseLeg[] {
  return [...(line.before ?? []), { points: line.points, start: line.start, fast, far }];
}

export function nextLeg(replay: CourseReplay, landed: ReadonlyMap<string, TrailKnockState>): CourseReplay | undefined {
  if (replay.at + 1 >= replay.legs.length) return;
  return { ...replay, at: replay.at + 1, fallen: new Map([...replay.fallen, ...landed]) };
}
