import type { SkContourMeasure, SkPoint } from "@shopify/react-native-skia";

/** Sample only the painted connection being travelled, in its canvas coordinates. */
export function getTopicPathMotion(contour: Pick<SkContourMeasure, "length" | "getPosTan">) {
  const length = contour.length();
  const steps = Math.ceil(length / 4);
  const spacing = length / steps;
  const x: number[] = [], y: number[] = [], distances: number[] = [], tangents: SkPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const [point, tangent] = contour.getPosTan(i * spacing);
    x.push(point.x);
    y.push(point.y);
    distances.push(i * spacing);
    tangents.push(tangent);
  }

  // Spread braking over both sides of the turn so it reads at phone size.
  // A tighter bend changes the heading more within this 32-point window.
  const speed = tangents.map((_, i) => {
    const before = tangents[Math.max(0, i - 4)];
    const after = tangents[Math.min(steps, i + 4)];
    const turn = Math.hypot(after.x - before.x, after.y - before.y);
    // Ease out of the old tile and into the new one more gently than on the straights.
    const edge = Math.min(i, steps - i) * spacing;
    return Math.min((edge / 72) ** 0.75, 1 / (1 + 2.1 * turn));
  });
  // Limit acceleration in both directions (v² = u² + 2as). The backward
  // pass starts braking ahead of a bend instead of suddenly slowing inside it.
  const acceleration = spacing / 72;
  for (let i = 1; i <= steps; i++) speed[i] = Math.min(speed[i], Math.sqrt(speed[i - 1] ** 2 + acceleration));
  for (let i = steps - 1; i >= 0; i--) speed[i] = Math.min(speed[i], Math.sqrt(speed[i + 1] ** 2 + acceleration));

  const elapsed = [0];
  for (let i = 1; i <= steps; i++) elapsed.push(elapsed[i - 1] + 2 * spacing / (speed[i - 1] + speed[i]));
  const duration = Math.min(2050, Math.max(850, 530 + elapsed[steps] * 0.73));
  return { x, y, distances, times: elapsed.map(time => time / elapsed[steps] * duration), duration, length };
}
