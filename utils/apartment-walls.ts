// Wall axes are the normals of the left (X) and back (Z) walls.
export function hasApartmentWall(onlyWall: 0 | 2 | undefined, axis: 0 | 2) {
  'worklet';
  return onlyWall === undefined || onlyWall === axis;
}

function ease(start: number, end: number, t: number) {
  'worklet';
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

// A parked scene already matches the low-walled cutaway. While leaving, the
// walls follow the finger. A cancelled drag settles back up at the same speed.
export function wallProgress(value: number, away: number, seconds: number) {
  'worklet';
  const target = 1 - ease(.05, .49, away);
  return Math.min(target, value + Math.min(1 / 15, Math.max(0, seconds)) / .56);
}

export function wallHeight(progress: number, axis: 0 | 2) {
  'worklet';
  return .025 + .975 * (axis === 2 ? ease(0, .66, progress) : ease(.09, .75, progress));
}

export function mountedScale(progress: number, axis: 0 | 2, height: number) {
  'worklet';
  const start = (axis === 2 ? .18 : .27) + .42 * Math.min(1, Math.max(0, height / 2.74));
  return Math.max(.001, ease(start, start + .29, progress));
}

export function corniceScale(progress: number) {
  'worklet';
  return Math.max(.001, ease(.74, 1, progress));
}
