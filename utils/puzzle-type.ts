import { isBridgePuzzle, checkBridgeAnswer, type BridgeState } from "@/utils/bridge-models";
import { checkPuzzleResponse, type ResponseValue } from '@/utils/puzzle-response';
import { checkGeometryAnswer } from "@/utils/geometry-models";
import { checkDecimalGrid, checkDecimalPlace, type DecimalPlaceState } from "@/utils/decimal-models";
import { validFractionPoint, validFractionStrip, type FractionStripState } from "@/utils/fraction-models";
import { checkPlaceValue, type PlaceValueState } from "@/utils/place-value";
import type {
  BalancePuzzle,
  ComparePuzzle,
  FixMistakePuzzle,
  FractionBuildPuzzle,
  FractionEquivalentPuzzle,
  FractionMatchPuzzle,
  FunctionMachinePuzzle,
  MathOperator,
  MultipleChoicePuzzle,
  NumberLinePuzzle,
  OperationPathPuzzle,
  OrderNumbersPuzzle,
  PairSumPuzzle,
  PatternNextPuzzle,
  Puzzle,
  PuzzleType,
  TargetBuildPuzzle,
  TrueFalsePuzzle,
  EstimatePuzzle,
  FairSharePuzzle,
} from "@/types/puzzle";
import { evaluateExpression, runOperationPath } from "@/utils/puzzle-math";
import { checkChallengeAnswer, isOptionalChallengePuzzle, type ChallengeAnswer } from "@/utils/challenge-puzzles";

const INTERACTIVE_TYPES = new Set<PuzzleType>([
  "ratio_table", "signed_line", "equation_board", "coordinate_map",
  "geometry_measure", "decimal_grid", "decimal_place_value",
  "fraction_number_line", "fraction_strip",
  "place_value",
  "compare",
  "operation_path",
  "target_build",
  "fraction_build",
  "true_false",
  "balance",
  "number_line",
  "pair_sum",
  "fix_mistake",
  "estimate",
  "fair_share",
  "fraction_equivalent",
  "pattern_next",
  "function_machine",
  "order_numbers",
  "fraction_match",
  "find_all_pairs",
  "sort_buckets", "repair_pattern", "route_grid", "budget_plan",
]);

export function getPuzzleType(puzzle: Puzzle): PuzzleType {
  return puzzle.type ?? "multiple_choice";
}

/** Clock stories outside the time topic show a short prompt. Time lessons and cat plans write a real story, so it stays on screen. */
export function hasClockStoryPrompt(puzzle: Puzzle) {
  const model = 'everyday' in puzzle ? puzzle.everyday?.model : undefined;
  return puzzle.topic !== 'time' && puzzle.topic !== 'cat-plans' && model?.kind === 'clock' && (model.task === 'start' || model.task === 'finish');
}

/** The two fraction stories that use the static model and a separate answer row. */
export function fractionChoiceMechanic(puzzle: Puzzle) {
  if ((puzzle.type && puzzle.type !== 'multiple_choice') || puzzle.taskVisual || puzzle.everyday || puzzle.response) return;
  const example = puzzle.fractionExample;
  if (example?.arithmetic) return;
  if (example?.whole) return 'groups-choice' as const;
  if (example?.numerator === 2 && example.denominator === 2) return 'whole-choice' as const;
}

export type PuzzleAnswer =
  | { kind: "response"; value: Exclude<ResponseValue, null> }
  | { kind: "bridge"; state: BridgeState }
  | { kind: "fraction_point"; tick: number }
  | { kind: "geometry"; value: number }
  | { kind: "decimal_grid"; shaded: number }
  | { kind: "decimal_place"; state: DecimalPlaceState }
  | { kind: "fraction_strip"; state: FractionStripState }
  | { kind: "place_value"; state: PlaceValueState }
  | ChallengeAnswer
  | { kind: "distribution"; locations: readonly number[] }
  | { kind: "choice"; index: number }
  | { kind: "operators"; operators: MathOperator[] }
  | { kind: "fraction"; shaded: number }
  | { kind: "value"; value: number }
  | { kind: "pair"; indices: [number, number] }
  | { kind: "order"; numbers: number[] }
  | { kind: "fraction_match"; matchedCount: number }
  | { kind: "fraction_match"; selectedByPair: readonly (readonly number[])[] }
  | { kind: "pairs"; pairs: [number, number][] };

export function getValidPairs(numbers: readonly number[], target: number): [number, number][] {
  const pairs: [number, number][] = [];
  for (let a = 0; a < numbers.length; a++) for (let b = a + 1; b < numbers.length; b++) {
    if (numbers[a] + numbers[b] === target) pairs.push([a, b]);
  }
  return pairs;
}

export function checkPuzzleAnswer(puzzle: Puzzle, answer: PuzzleAnswer): boolean {
  if (answer.kind === 'response') return checkPuzzleResponse(puzzle, answer.value);
  if (isBridgePuzzle(puzzle)) return answer.kind === "bridge" && checkBridgeAnswer(puzzle, answer.state);
  if (puzzle.type === "geometry_measure") return answer.kind === "geometry" && checkGeometryAnswer(puzzle, answer.value);
  if (puzzle.type === "decimal_grid") return answer.kind === "decimal_grid" && checkDecimalGrid(puzzle, answer.shaded);
  if (puzzle.type === "decimal_place_value") return answer.kind === "decimal_place" && checkDecimalPlace(puzzle, answer.state);
  if (puzzle.type === "fraction_number_line") return answer.kind === "fraction_point" && validFractionPoint(puzzle, answer.tick);
  if (puzzle.type === "fraction_strip") return answer.kind === "fraction_strip" && validFractionStrip(puzzle, answer.state);
  if (puzzle.type === "place_value") return answer.kind === "place_value" && checkPlaceValue(puzzle, answer.state);
  if (isOptionalChallengePuzzle(puzzle)) {
    return (answer.kind === "sort" || answer.kind === "sequence" || answer.kind === "route" || answer.kind === "budget")
      && checkChallengeAnswer(puzzle, answer);
  }
  if (puzzle.type === "find_all_pairs") {
    if (answer.kind !== "pairs") return false;
    const valid = new Set(getValidPairs(puzzle.payload.numbers, puzzle.payload.target).map(([a, b]) => `${a}:${b}`));
    const submitted = answer.pairs.map(([a, b]) => a < b ? `${a}:${b}` : `${b}:${a}`);
    return valid.size > 0 && submitted.length === valid.size && new Set(submitted).size === valid.size
      && submitted.every(pair => valid.has(pair));
  }
  if (puzzle.type === "fraction_build") {
    if (answer.kind !== "fraction") return false;
    return answer.shaded === puzzle.payload.numerator;
  }

  if (puzzle.type === "operation_path") {
    if (answer.kind !== "operators") return false;
    const result = runOperationPath(
      puzzle.payload.start,
      puzzle.payload.steps,
      answer.operators,
    );
    return result === puzzle.payload.target;
  }

  if (puzzle.type === "target_build") {
    if (answer.kind !== "operators") return false;
    const result = evaluateExpression(
      puzzle.payload.numbers,
      answer.operators,
    );
    return result === puzzle.payload.target;
  }

  if (puzzle.type === "number_line") {
    if (answer.kind !== "value") return false;
    return answer.value === puzzle.payload.correctValue;
  }

  if (puzzle.type === "pair_sum") {
    if (answer.kind !== "pair") return false;
    const [a, b] = answer.indices;
    if (a === b) return false;
    const nums = puzzle.payload.numbers;
    return nums[a] + nums[b] === puzzle.payload.target;
  }

  if (puzzle.type === "order_numbers") {
    if (answer.kind !== "order") return false;
    const correct = puzzle.payload.correctOrder;
    return (
      answer.numbers.length === correct.length &&
      answer.numbers.every((value, index) => value === correct[index])
    );
  }

  if (puzzle.type === "fraction_match") {
    if (answer.kind !== "fraction_match") return false;
    if ('selectedByPair' in answer) {
      const pairs = puzzle.payload.pairs;
      return answer.selectedByPair.length === pairs.length && pairs.every(({ numerator, denominator }, i) => {
        const mask = answer.selectedByPair[i];
        return mask.length === numerator && new Set(mask).size === mask.length &&
          mask.every(wedge => Number.isInteger(wedge) && wedge >= 0 && wedge < denominator);
      });
    }
    return answer.matchedCount === puzzle.payload.pairs.length;
  }

  if (puzzle.type === "fair_share") {
    const { items, people } = puzzle.payload;
    if (answer.kind !== "distribution" || answer.locations.length !== items) return false;
    const counts = Array<number>(people + 1).fill(0);
    for (const place of answer.locations) {
      if (!Number.isInteger(place) || place < 0 || place > people) return false;
      counts[place]++;
    }
    return counts[0] === items % people && counts.slice(1).every(count => count === Math.floor(items / people));
  }

  if (puzzle.type === "true_false") {
    if (answer.kind !== "choice") return false;
    const pickedTrue = answer.index === 0;
    return pickedTrue === puzzle.isTrue;
  }

  if (answer.kind !== "choice") return false;

  if (puzzle.type === "compare") {
    return answer.index === puzzle.correctIndex;
  }

  if (
    puzzle.type === "balance" ||
    puzzle.type === "fix_mistake" ||
    puzzle.type === "estimate" ||
    puzzle.type === "fraction_equivalent" ||
    puzzle.type === "pattern_next" ||
    puzzle.type === "function_machine"
  ) {
    return answer.index === puzzle.correctIndex;
  }

  return answer.index === (puzzle as MultipleChoicePuzzle).correctIndex;
}

export function getOperatorSlotCount(puzzle: Puzzle): number {
  if (puzzle.type === "operation_path") {
    return puzzle.payload.steps.length;
  }

  if (puzzle.type === "target_build") {
    return puzzle.payload.numbers.length - 1;
  }

  return 0;
}

export function asComparePuzzle(puzzle: Puzzle): ComparePuzzle | null {
  return puzzle.type === "compare" ? puzzle : null;
}

export function asOperationPathPuzzle(
  puzzle: Puzzle,
): OperationPathPuzzle | null {
  return puzzle.type === "operation_path" ? puzzle : null;
}

export function asTargetBuildPuzzle(puzzle: Puzzle): TargetBuildPuzzle | null {
  return puzzle.type === "target_build" ? puzzle : null;
}

export function asFractionBuildPuzzle(
  puzzle: Puzzle,
): FractionBuildPuzzle | null {
  return puzzle.type === "fraction_build" ? puzzle : null;
}

export function asTrueFalsePuzzle(puzzle: Puzzle): TrueFalsePuzzle | null {
  return puzzle.type === "true_false" ? puzzle : null;
}

export function asBalancePuzzle(puzzle: Puzzle): BalancePuzzle | null {
  return puzzle.type === "balance" ? puzzle : null;
}

export function asNumberLinePuzzle(puzzle: Puzzle): NumberLinePuzzle | null {
  return puzzle.type === "number_line" ? puzzle : null;
}

export function asPairSumPuzzle(puzzle: Puzzle): PairSumPuzzle | null {
  return puzzle.type === "pair_sum" ? puzzle : null;
}

export function asFixMistakePuzzle(puzzle: Puzzle): FixMistakePuzzle | null {
  return puzzle.type === "fix_mistake" ? puzzle : null;
}

export function asEstimatePuzzle(puzzle: Puzzle): EstimatePuzzle | null {
  return puzzle.type === "estimate" ? puzzle : null;
}

export function asFairSharePuzzle(puzzle: Puzzle): FairSharePuzzle | null {
  return puzzle.type === "fair_share" ? puzzle : null;
}

export function asFractionEquivalentPuzzle(
  puzzle: Puzzle,
): FractionEquivalentPuzzle | null {
  return puzzle.type === "fraction_equivalent" ? puzzle : null;
}

export function asPatternNextPuzzle(puzzle: Puzzle): PatternNextPuzzle | null {
  return puzzle.type === "pattern_next" ? puzzle : null;
}

export function asFunctionMachinePuzzle(
  puzzle: Puzzle,
): FunctionMachinePuzzle | null {
  return puzzle.type === "function_machine" ? puzzle : null;
}

export function asOrderNumbersPuzzle(puzzle: Puzzle): OrderNumbersPuzzle | null {
  return puzzle.type === "order_numbers" ? puzzle : null;
}

export function asFractionMatchPuzzle(puzzle: Puzzle): FractionMatchPuzzle | null {
  return puzzle.type === "fraction_match" ? puzzle : null;
}

export function asMultipleChoicePuzzle(
  puzzle: Puzzle,
): MultipleChoicePuzzle | null {
  const type = getPuzzleType(puzzle);
  if (INTERACTIVE_TYPES.has(type)) {
    return null;
  }
  return puzzle as MultipleChoicePuzzle;
}
