import type { Puzzle, RatioTablePuzzle, SignedLinePuzzle, EquationBoardPuzzle, CoordinateMapPuzzle } from '@/types/puzzle';
export type BridgePuzzle = RatioTablePuzzle | SignedLinePuzzle | EquationBoardPuzzle | CoordinateMapPuzzle;
export type Point = { x: number; y: number };
export type EquationState = { a: number; b: number; c: number };
/** One both-sides move on the equation board, in the order the learner made it. */
export type EquationMove = { operation: 'add' | 'divide'; amount: number };
export type BridgeState = { value?: number | null; point?: Point | null; equation?: EquationState | null;
  /** The learner's moves from the authored equation to `equation`; replayed by the checked proof. */
  equationMoves?: EquationMove[] };
export function isBridgePuzzle(p: Puzzle): p is BridgePuzzle {
  return ['ratio_table', 'signed_line', 'equation_board', 'coordinate_map'].includes(p.type ?? '');
}
/** The largest bottle group that fits both the given and requested totals. */
export function ratioGroups({ a, b, targetA }: RatioTablePuzzle['payload']) {
  let bottles = a, remainder = targetA;
  while (remainder) [bottles, remainder] = [remainder, bottles % remainder];
  return { bottles, litres: b * bottles / a, start: a / bottles, end: targetA / bottles };
}
export function bridgeTarget(p: BridgePuzzle): number | Point {
  const q = p.payload;
  if (p.type === 'ratio_table') return p.payload.targetA * p.payload.b / p.payload.a;
  if (p.type === 'signed_line') return p.payload.mode === 'place' ? p.payload.start : p.payload.start + p.payload.delta;
  if (p.type === 'equation_board') return (p.payload.c - p.payload.b) / p.payload.a;
  const c = q as CoordinateMapPuzzle['payload'];
  if (c.mode === 'distance') return Math.abs(c.end.x - c.start.x) + Math.abs(c.end.y - c.start.y);
  return c.mode === 'translate' ? { x: c.start.x + c.end.x, y: c.start.y + c.end.y } : c.end;
}
export function bridgeComplete(p: BridgePuzzle, state?: BridgeState | null): state is BridgeState {
  if (!state) return false;
  return p.type === 'equation_board' ? state.equation != null : p.type === 'coordinate_map' && p.payload.mode !== 'distance' ? state.point != null : state.value != null;
}
export function checkBridgeAnswer(p: BridgePuzzle, state: BridgeState): boolean {
  if (!bridgeComplete(p, state)) return false;
  const target = bridgeTarget(p);
  if (typeof target !== 'number') return state.point?.x === target.x && state.point?.y === target.y;
  if (p.type === 'equation_board') return state.equation?.a === 1 && state.equation.b === 0 && state.equation.c === target;
  return Number.isSafeInteger(state.value) && state.value === target;
}
export function transformEquation(s: EquationState, operation: 'add' | 'divide', n: number): EquationState | null {
  if (!Number.isSafeInteger(n) || (operation === 'divide' && n < 2)) return null;
  const next = operation === 'add' ? { ...s, b: s.b + n, c: s.c + n }
    : [s.a, s.b, s.c].every(v => v % n === 0) ? { a: s.a / n, b: s.b / n, c: s.c / n } : null;
  return next && next.a > 0 && [next.a, next.b, next.c].every(v => Number.isSafeInteger(v) && Math.abs(v) <= 200) ? next : null;
}
/** The unknown is a box for the youngest players and x from medium on. */
export const unknownSymbol = (difficulty?: string) => difficulty === 'easy' ? '□' : 'x';
/** A single missing addend. Both pans fit two rows of up to five unit blocks. */
export function isBoxAddition(puzzle: Puzzle): puzzle is EquationBoardPuzzle & { difficulty: 'easy' } {
  if (puzzle.type !== 'equation_board' || puzzle.difficulty !== 'easy' || !puzzle.response) return false;
  const { a, b, c } = puzzle.payload;
  return a === 1 && b > 0 && b <= 3 && c > b && c <= 10;
}
export function equationText({ a, b, c }: EquationState, unknown = 'x') {
  return `${a === 1 ? '' : a}${unknown}${b === 0 ? '' : ` ${b < 0 ? '−' : '+'} ${Math.abs(b)}`} = ${c}`;
}
