/** Things a picture chart can draw; each has illustrated art in the glyph library. */
export type PictographObject = "apple" | "cookie" | "balloon" | "book" | "ball" | "star" | "shell" | "mouse" | "cat";
/** One category of a picture or tally chart. `count` is the number of pictures or tally lines drawn. */
export type PictographRow = { name: string; object?: PictographObject; count: number };

/** Diagram data is shared across languages; labels describe the givens only. */
export type EverydayModel = { label: string } & (
  | { kind: "clock"; task: "read" | "elapsed" | "finish" | "start"; minutes: number; end?: number; duration?: number; analog: boolean }
  | { kind: "bars"; task: "read" | "total" | "difference" | "most" | "least" | "mean" | "range" | "missing"; values: number[]; step: number; index: number; total?: number; subject?: "cats" | "toys"; names?: string[]; title?: string; tick?: number; pair?: number[]; mean?: number }
  /**
   * Data as pictures. `rows`: one row per category. `mixed`: one shuffled line, `line` giving the row of each picture.
   * `tally`: strokes in bundles of five. `key` is what one picture stands for (shown on the chart when set).
   * `task` and `ask` (the rows asked about) drive the worked reveal only.
   * `repeat`: a mixed line built from a group of `unit` pictures, with an empty place for the next one.
   */
  | { kind: "pictograph"; mode: "rows" | "mixed" | "tally"; task: "count" | "total" | "difference" | "compare" | "match" | "repeat"; rows: PictographRow[]; ask: number[]; key?: 1 | 2; line?: number[]; unit?: number }
  | { kind: "shapes"; task: "sides" | "corners" | "symmetry"; sides: number[]; rectangle: boolean; context?: "mats" }
  /** `axis` is the mirror line of a reflection (default vertical); `clockwise` is the way a rotation turns (default true).
   * `hideMove` is for questions where the child works the move out (the way back, or a shortcut): it is drawn only once checked. */
  /** `token`: the story object drawn on the moving counter instead of the arrow (youngest players). */
  | { kind: "grid"; task: "reflect" | "rotate" | "translate"; size: number; start: number; turns: number; dx: number; dy: number; axis?: "vertical" | "horizontal"; clockwise?: boolean; hideMove?: boolean; token?: PictographObject }
  | { kind: "money"; task: "total" | "change" | "unit" | "discount" | "afford"; prices: number[]; quantities: number[]; paid: number; discount: number; unit: "cents" | "euros"; coins?: boolean; items?: ("apple" | "cookie" | "book" | "plant" | "balloon" | "cupcake")[] }
  | { kind: "capacity"; task: "read" | "total" | "space" | "servings" | "containers" | "litres"; amounts: number[]; capacities: number[]; portion: number; unit: "ml" | "l" | "cups"; scale?: { minor: number; major: number }; portionContainer?: "cup" | "bottle" | "bowl" }
  | { kind: "solid"; answerUnit?: "cubes"; width: number; height: number; depth: number }
);
