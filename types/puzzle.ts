import type { PuzzleObject } from "./puzzle-object";

export type PuzzleDifficulty = "easy" | "medium" | "hard";

export type PuzzleTopic =
  | "cat-plans"
  | "time" | "data" | "spatial" | "money" | "capacity"
  | "addition"
  | "subtraction"
  | "multiplication"
  | "logic"
  | "patterns"
  | "comparison"
  | "mental_math"
  | "operations"
  | "fractions"
  | "equality"
  | "estimation"
  | "division";

export type PuzzleType =
  | "ratio_table" | "signed_line" | "equation_board" | "coordinate_map"
  | "geometry_measure"
  | "decimal_grid"
  | "decimal_place_value"
  | "fraction_number_line"
  | "fraction_strip"
  | "place_value"
  | "multiple_choice"
  | "compare"
  | "operation_path"
  | "target_build"
  | "fraction_build"
  | "true_false"
  | "balance"
  | "number_line"
  | "pair_sum"
  | "fix_mistake"
  | "estimate"
  | "fair_share"
  | "fraction_equivalent"
  | "pattern_next"
  | "function_machine"
  | "order_numbers"
  | "fraction_match"
  | "find_all_pairs"
  | "sort_buckets"
  | "repair_pattern"
  | "route_grid"
  | "budget_plan";

export type MathOperator = "+" | "-" | "×" | "÷";

export type HelpTemplate =
  | 'fraction_unit_set' | 'fraction_decimal_link' | 'fraction_compare_common' | 'fraction_compare_unit'
  | 'fraction_compare_same_numerator' | 'fraction_compare_half' | 'easy_fraction_half' | 'easy_fraction_compare'
  | 'ratio_table' | 'bridge_positive' | 'signed_line' | 'equation_board'
  | 'coordinate_map' | 'geometry_area' | 'geometry_perimeter' | 'geometry_compare'
  | 'geometry_missing_area' | 'geometry_missing_perimeter' | 'decimal_grid_10' | 'decimal_grid_100'
  | 'decimal_place_tenths' | 'decimal_place_build' | 'decimal_place_bundle' | 'decimal_place_split'
  | 'fraction_number_line' | 'fraction_strip_build' | 'fraction_strip_equivalent' | 'base_ten_build'
  | 'base_ten_bundle' | 'base_ten_split' | 'base_ten_add' | 'base_ten_subtract'
  | 'sort_buckets' | 'fraction_sort' | 'repair_pattern' | 'route_grid'
  | 'budget_plan' | 'number_range' | 'fraction_of_set' | 'percent_half'
  | 'percent_tenth' | 'percent_half_discount' | 'percent_tenth_discount' | 'percent_of'
  | 'percent_fifth' | 'percent_fifth_discount' | 'percent_discount' | 'all_pairs'
  | 'subtraction' | 'addition' | 'multiplication' | 'division'
  | 'all_but' | 'odd_range' | 'place_value' | 'multiply_add'
  | 'multiply_subtract' | 'fraction_left' | 'rate' | 'percent'
  | 'compare' | 'operation_path' | 'target_build' | 'fraction_build'
  | 'true_false' | 'balance' | 'pair_sum' | 'fix_mistake'
  | 'estimate' | 'fair_share' | 'fraction_equivalent' | 'fraction_match'
  | 'pattern_next' | 'function_machine' | 'order_numbers';

/** Quantities shown in the task itself, separate from worked picture help. */
export type QuantityTaskModel = { object?: PuzzleObject } & (
  | { kind: "join" | "take_away"; left: number; right: number }
  | { kind: "compare"; left: number; right: number; owners?: readonly ["anna" | "max", "anna" | "max"] }
  | { kind: "make_up"; have: number; target: number; object: PuzzleObject }
  | { kind: "array"; rows: number; columns: number }
  | { kind: "share"; items: number; groups: number });

export type OperationPathStep = {
  operand: number;
  operator: MathOperator;
};

export type OperationPathPayload = {
  start: number;
  target: number;
  steps: OperationPathStep[];
};

export type TargetBuildPayload = {
  numbers: number[];
  target: number;
  /** One operator between each pair of numbers. */
  solution: MathOperator[];
};

export type ComparePayload = {
  object?: PuzzleObject;
  optionA: string;
  optionB: string;
};

export type FractionBuildPayload = {
  /** The task asks the learner to infer the fraction rather than copy it. */
  hideTarget?: boolean;
  numerator: number;
  denominator: number;
};

export type TrueFalsePayload = {
  /** The question states a general claim; the example is for feedback only. */
  hideStatement?: boolean;
  statement: string;
};

export type BalancePayload = {
  leftDisplay: string;
  rightValue: number;
  choices: string[];
};

export type NumberLinePayload = {
  start: number;
  jump: number;
  min: number;
  max: number;
  correctValue: number;
};

export type PairSumPayload = {
  numbers: number[];
  target: number;
  correctIndices: [number, number];
};

export type FixMistakePayload = {
  wrongWork: string[];
  choices: string[];
};

export type EstimatePayload = {
  expression: string;
  choices: string[];
};

export type FairSharePayload = {
  object?: PuzzleObject;
  items: number;
  people: number;
  emoji: string;
  choices: string[];
};

export type FractionEquivalentPayload = {
  numerator: number;
  denominator: number;
  choices: string[];
};

export type PatternNextPayload = {
  sequence: number[];
  choices: string[];
};

export type FunctionMachinePayload = {
  input: number;
  output: number;
  choices: string[];
};

export type OrderNumbersPayload = {
  numbers: number[];
  correctOrder: number[];
};

export type FractionMatchPair = {
  numerator: number;
  denominator: number;
  visual?: "pie" | "grid";
};

export type FractionMatchPayload = {
  pairs: FractionMatchPair[];
};

export type PercentageExample = { whole: number; percent: number; kind: "amount" | "sale" };

type PuzzleBase = {
  percentageExample?: PercentageExample;
  /** Alternate interaction over the same mathematical givens and stable puzzle ID. */
  response?:
    | { kind: "write"; answer: string; format: "number" | "clock" | "fraction"; denominator?: number; prompt?: string }
    | { kind: "choose"; options: string[]; correctIndex: number; prompt?: string }
    | { kind: "judge"; proposed: string; isCorrect: boolean; prompt?: string };
  learning?: { skillId: string; prerequisiteSkillIds: string[]; role: "practice" | "review" | "application"; representation: string; reasoningSteps: number };
  /** Equal parts for fraction questions whose interaction is a choice or a claim. */
  fractionExample?: { numerator: number; denominator: number; whole?: number; compareTo?: [number, number];
    arithmetic?: { multiplier: number } | { terms: { operator: '+' | '−'; numerator: number; denominator: number }[] } };
  splitRectangle?: { first: number; second: number; height: number };
  taskVisual?: QuantityTaskModel;
  contextObjects?: { object: PuzzleObject; count?: number; role?: "start" | "add" | "remove"; primary?: boolean }[];
  /** Selects an independent worked example, never an answer to this task. */
  helpTemplate?: HelpTemplate;
  /** Authored quantities for worked help, shared across locales. */
  visualHelp?: { scene: import("@/types/visual-explanation").VisualScene; worked: import("@/types/visual-explanation").VisualScene };
  id: string;
  difficulty: PuzzleDifficulty;
  question: string;
  hint: string;
  explanation: string;
  topic: PuzzleTopic;
  ageRange: [number, number];
};

export type MultipleChoicePuzzle = PuzzleBase & {
  type?: "multiple_choice";
  choices: string[];
  correctIndex: number;
  moneyPicture?: { kind: "choices" } | { kind: "given"; cents: number[] };
  everyday?: { model: import("./everyday").EverydayModel };
};

export type ComparePuzzle = PuzzleBase & {
  type: "compare";
  payload: ComparePayload;
  correctIndex: 0 | 1;
};

export type OperationPathPuzzle = PuzzleBase & {
  type: "operation_path";
  payload: OperationPathPayload;
};

export type TargetBuildPuzzle = PuzzleBase & {
  type: "target_build";
  payload: TargetBuildPayload;
};

export type FractionBuildPuzzle = PuzzleBase & {
  type: "fraction_build";
  payload: FractionBuildPayload;
};

export type TrueFalsePuzzle = PuzzleBase & {
  type: "true_false";
  payload: TrueFalsePayload;
  isTrue: boolean;
};

export type BalancePuzzle = PuzzleBase & {
  type: "balance";
  payload: BalancePayload;
  correctIndex: number;
};

export type NumberLinePuzzle = PuzzleBase & {
  type: "number_line";
  payload: NumberLinePayload;
};

export type PairSumPuzzle = PuzzleBase & {
  type: "pair_sum";
  payload: PairSumPayload;
};

export type FixMistakePuzzle = PuzzleBase & {
  type: "fix_mistake";
  payload: FixMistakePayload;
  correctIndex: number;
};

export type EstimatePuzzle = PuzzleBase & {
  type: "estimate";
  payload: EstimatePayload;
  correctIndex: number;
};

export type FairSharePuzzle = PuzzleBase & {
  type: "fair_share";
  payload: FairSharePayload;
  correctIndex: number;
};

export type FractionEquivalentPuzzle = PuzzleBase & {
  type: "fraction_equivalent";
  payload: FractionEquivalentPayload;
  correctIndex: number;
};

export type PatternNextPuzzle = PuzzleBase & {
  type: "pattern_next";
  payload: PatternNextPayload;
  correctIndex: number;
};

export type FunctionMachinePuzzle = PuzzleBase & {
  type: "function_machine";
  payload: FunctionMachinePayload;
  correctIndex: number;
};

export type OrderNumbersPuzzle = PuzzleBase & {
  type: "order_numbers";
  payload: OrderNumbersPayload;
};

export type FractionMatchPuzzle = PuzzleBase & {
  type: "fraction_match";
  payload: FractionMatchPayload;
};

export type PlaceValuePuzzle = PuzzleBase & {
  type: "place_value";
  payload: { mode: "build" | "bundle" | "split" | "add" | "subtract"; start: number; operand?: number; guided: boolean };
};

export type FractionNumberLinePuzzle = PuzzleBase & {
  type: "fraction_number_line";
  payload: { numerator: number; denominator: number; divisions: number; guided: boolean };
};

export type FractionStripPuzzle = PuzzleBase & {
  type: "fraction_strip";
  payload: { numerator: number; denominator: number; partitions: number[]; mode: "build" | "equivalent"; guided: boolean };
};

export type DecimalGridPuzzle = PuzzleBase & {
  type: "decimal_grid";
  payload: { hundredths: number; scale: 10 | 100; digits: 1 | 2; guided: boolean };
};
export type DecimalPlaceValuePuzzle = PuzzleBase & {
  type: "decimal_place_value";
  payload: { hundredths: number; digits: 1 | 2; blockMat?: boolean; mode: "build" | "bundle" | "split"; units: ("ones" | "tenths" | "hundredths")[]; exchangeUnit: "tenths" | "hundredths"; guided: boolean };
};

export type GeometryMeasurePuzzle = PuzzleBase & {
  type: "geometry_measure";
  payload: { mode: "area" | "perimeter" | "compare" | "missing_area" | "missing_perimeter"; width: number; height: number; other?: { width: number; height: number }; guided: boolean };
};

export type RatioTablePuzzle = PuzzleBase & {
  type: "ratio_table";
  payload: { a: number; b: number; targetA: number; guided: boolean };
};
export type SignedLinePuzzle = PuzzleBase & {
  type: "signed_line";
  payload: { mode: "place" | "move"; start: number; delta: number; min: number; max: number; guided: boolean };
};
export type EquationBoardPuzzle = PuzzleBase & {
  type: "equation_board";
  payload: { a: number; b: number; c: number; guided: boolean };
};
export type CoordinateMapPuzzle = PuzzleBase & {
  type: "coordinate_map";
  payload: { mode: "plot" | "translate" | "distance"; min: number; max: number; start: { x: number; y: number }; end: { x: number; y: number }; guided: boolean };
};

export type Puzzle =
  | RatioTablePuzzle | SignedLinePuzzle | EquationBoardPuzzle | CoordinateMapPuzzle
  | GeometryMeasurePuzzle
  | DecimalGridPuzzle
  | DecimalPlaceValuePuzzle
  | FractionNumberLinePuzzle
  | FractionStripPuzzle
  | PlaceValuePuzzle
  | OptionalChallengePuzzle
  | FindAllPairsPuzzle
  | MultipleChoicePuzzle
  | ComparePuzzle
  | OperationPathPuzzle
  | TargetBuildPuzzle
  | FractionBuildPuzzle
  | TrueFalsePuzzle
  | BalancePuzzle
  | NumberLinePuzzle
  | PairSumPuzzle
  | FixMistakePuzzle
  | EstimatePuzzle
  | FairSharePuzzle
  | FractionEquivalentPuzzle
  | PatternNextPuzzle
  | FunctionMachinePuzzle
  | OrderNumbersPuzzle
  | FractionMatchPuzzle;

export type FindAllPairsPuzzle = PuzzleBase & {
  type: "find_all_pairs";
  payload: { numbers: number[]; target: number };
};

export type SortBucketsPuzzle = PuzzleBase & {
  type: "sort_buckets";
  payload:
    | { rule: "range"; numbers: number[]; boundary: number }
    | { rule: "fractions"; fractions: [number, number][]; targets: [number, number][] };
};
export type RepairPatternPuzzle = PuzzleBase & {
  type: "repair_pattern";
  payload: { sequence: (number | null)[]; tiles: number[]; solution: number[] };
};
export type RouteGridPuzzle = PuzzleBase & {
  type: "route_grid";
  payload: { columns: number; start: number; target: number; moves: number; cells: ({ operator: MathOperator; operand: number } | null)[] };
};
export type BudgetPlanPuzzle = PuzzleBase & {
  type: "budget_plan";
  payload: { budget: number; remaining: number; pickCount: number; items: { label: string; price: number; discountPercent: number; object?: PuzzleObject }[] };
};
export type OptionalChallengePuzzle = SortBucketsPuzzle | RepairPatternPuzzle | RouteGridPuzzle | BudgetPlanPuzzle;

export const MATH_OPERATORS: MathOperator[] = ["+", "-", "×", "÷"];
