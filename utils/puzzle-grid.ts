import type { EverydayModel } from '@/types/everyday';

export type GridModel = Extract<EverydayModel, { kind: 'grid' }>;

export function gridSteps(model: GridModel) {
  if (model.task === 'rotate') return model.turns;
  if (model.task === 'reflect') return 1;
  return Math.abs(model.dx) + Math.abs(model.dy);
}

/** Cell centres have half-integer coordinates. One step is one square, one flip, or one quarter-turn. */
export function gridPose(model: GridModel, step: number) {
  'worklet';
  const startX = (model.start - 1) % model.size + .5;
  const startY = Math.floor((model.start - 1) / model.size) + .5;
  const centre = model.size / 2;
  if (model.task === 'rotate') {
    const angle = step * (model.clockwise === false ? -Math.PI : Math.PI) / 2;
    const dx = startX - centre, dy = startY - centre;
    return { x: centre + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: centre + dx * Math.sin(angle) + dy * Math.cos(angle), angle, scaleX: 1, scaleY: 1 };
  }
  if (model.task === 'reflect') {
    const flip = Math.cos(Math.PI * step);
    // A horizontal mirror swaps top and bottom; the default vertical mirror swaps left and right.
    if (model.axis === 'horizontal') return { x: startX, y: centre + (startY - centre) * flip, angle: 0, scaleX: 1, scaleY: flip };
    return { x: centre + (startX - centre) * flip, y: startY, angle: 0, scaleX: flip, scaleY: 1 };
  }
  const across = Math.min(step, Math.abs(model.dx));
  return { x: startX + Math.sign(model.dx) * across, y: startY + Math.sign(model.dy) * (step - across), angle: 0, scaleX: 1, scaleY: 1 };
}

export function gridStops(model: GridModel) {
  const steps = gridSteps(model);
  const stops = [{ step: 0, square: model.start }];
  for (let step = 1; step <= steps; step++) {
    if (model.task === 'translate' && step !== Math.abs(model.dx) && step !== steps) continue;
    const { x, y } = gridPose(model, step);
    stops.push({ step, square: Math.floor(y) * model.size + Math.floor(x) + 1 });
  }
  return stops;
}

/** The letter identifies an authored choice, even when its value is a cell number. */
export function gridChoiceLetter(choices: readonly string[], cell: number) {
  const index = choices.indexOf(String(cell));
  return index < 0 ? undefined : String.fromCharCode(65 + index);
}

/** Join the true landing to the submitted cell to show the displacement. */
export function gridAttemptGuide(model: GridModel, cell: number) {
  if (!Number.isInteger(cell) || cell < 1 || cell > model.size ** 2) return null;
  const landing = gridPose(model, gridSteps(model));
  return [landing, { x: (cell - 1) % model.size + .5, y: Math.floor((cell - 1) / model.size) + .5 }];
}
