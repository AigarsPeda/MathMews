import type { NativeRoomObject, Vec3 } from '@/utils/native-room-geometry';

type PagePose = Pick<NativeRoomObject, 'position' | 'scale' | 'heading'>;

// The sketchbook GLB includes a cup beside it and a pencil on the right page. Use
// the centre and slope of the left page, not the top of the combined box.
export function pageSurface({ position, scale, heading }: PagePose, book: boolean) {
  'worklet';
  const x = book ? 0.0148 * scale : 0;
  const center: Vec3 = [
    position[0] + x * Math.cos(heading),
    position[1] + (book ? 0.0505 : 0.0465) * scale,
    position[2] - x * Math.sin(heading),
  ];
  return { center, heading, tilt: book ? -0.057 : 0, radius: Math.min(0.115, scale * (book ? 0.069 : 0.272)) };
}

export function drawingPage(object: NativeRoomObject) {
  const book = object.modelId === 'kidsSketchbook';
  if (!book && !/^officePaper[123]$/.test(object.modelId)) return;
  const target = object.apartmentTarget;
  const id = target ? target.room + ':' + target.id : object.instanceId;
  return { ...pageSurface(object, book), book, id };
}

export type DrawingPage = NonNullable<ReturnType<typeof drawingPage>>;

// A single time-ordered path drives both the pencil tip and the ink mesh
// built by scripts/3d/build-household-drawing.mjs. Coordinates are in page
// radii, with +z towards the top of the drawing.
const outline = [
  [-0.75, 0.2], [-0.78, 0.54], [-0.76, 0.76], [-0.71, 0.8], [-0.62, 0.77], [-0.31, 0.56],
  [-0.15, 0.59], [0, 0.6], [0.18, 0.59], [0.32, 0.56], [0.62, 0.77], [0.71, 0.8], [0.76, 0.76],
  [0.78, 0.55], [0.75, 0.2], [0.82, 0.04], [0.83, -0.13], [0.8, -0.28], [0.72, -0.4],
  [0.6, -0.51], [0.43, -0.59], [0.22, -0.65], [0, -0.67], [-0.22, -0.65], [-0.43, -0.59],
  [-0.6, -0.51], [-0.72, -0.4], [-0.8, -0.28], [-0.83, -0.13], [-0.82, 0.04], [-0.75, 0.2],
];
const eye = [[0.19, 0.01], [0.24, 0.09], [0.31, 0.12], [0.39, 0.1], [0.45, 0.02]];
const mirrored = (points: number[][]) => points.map(([x, z]) => [-x, z]);
const whiskers = [[[0.57, -0.12], [1, -0.055]], [[0.56, -0.23], [0.98, -0.33]]];
const lines = [
  outline, mirrored(eye), eye,
  [[-0.085, -0.09], [0.085, -0.09], [0, -0.18], [-0.085, -0.09]],
  [[-0.22, -0.25], [-0.18, -0.31], [-0.1, -0.32], [-0.04, -0.29], [0, -0.18],
    [0.04, -0.29], [0.1, -0.32], [0.18, -0.31], [0.22, -0.25]],
  ...whiskers, ...whiskers.map(mirrored),
];

// Leave time between strokes for a lifted return, including the longer
// crossing to the other cheek. No connecting marks appear in these gaps.
let length = 0;
let last = outline[0];
export const drawingPath = lines.flatMap((line, i) => line.map(([x, z], j) => {
  const gap = Math.hypot(x - last[0], z - last[1]);
  length += j ? gap : i ? 0.19 + gap * 0.48 : 0;
  last = [x, z];
  return { x, z, t: length, start: !j, width: i === 0 ? 0.095 : i < 5 ? 0.084 : 0.066, nose: i === 3 };
}));
for (const point of drawingPath) point.t /= length;

export function drawingProgress(seconds: number) {
  'worklet';
  // Begin after raising the pencil and finish before returning it.
  return Math.min(1, Math.max(0, (seconds - 4.1) / 12.8));
}

export function drawingTip(progress: number) {
  'worklet';
  let lo = 0, hi = drawingPath.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (drawingPath[mid].t <= progress) lo = mid;
    else hi = mid;
  }
  const a = drawingPath[lo], b = drawingPath[hi];
  const u = (progress - a.t) / (b.t - a.t);
  const t = b.start ? u * u * (3 - 2 * u) : u;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, lift: b.start ? 0.024 * Math.sin(Math.PI * u) : 0 };
}

// Leave a little headroom above the cutoff for the last rounded cap.
export const inkCutoff = 0.48;
export type PencilMark = { id: string; angle: number; progress: number };

// A page retains its last stroke when the resident walks away. A new
// drawing replaces it when the tip touches down, never on approach.
export function pencilMark(page: DrawingPage, facing: number, elapsed: number): PencilMark | undefined {
  'worklet';
  const progress = drawingProgress(elapsed);
  if (progress > 0) return { id: page.id, angle: facing - page.heading, progress };
}
