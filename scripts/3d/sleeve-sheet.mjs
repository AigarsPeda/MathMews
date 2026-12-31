/** Neutral, untextured inspection pass from the posed game mesh. */
import { Buffer } from "node:buffer";
import sharp from "sharp";

const ticks = [28, 38, 48, 62, 70, 94, 120];
const size = 440;
const tile = size / 2;

function render({ points, directions, faces }, origin, turn) {
  const buffer = Buffer.alloc(size * size, 245);
  const depth = new Float32Array(buffer.length).fill(-Infinity);
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const scale = size / 0.235;
  const vertices = points.map(([x, y, z], i) => {
    const [u, v, w] = directions[i];
    const light =
      128 + 80 * Math.max(0, -0.46 * u + 0.67 * v + 0.58 * w) + 22 * w;
    x -= origin[0];
    z -= origin[2];
    return [
      size / 2 + scale * (x * c - z * s),
      size / 2 - scale * (y - origin[1]),
      z * c + x * s,
      light,
    ];
  });
  for (const face of faces) {
    const a = vertices[face.a],
      b = vertices[face.b],
      c = vertices[face.c];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      ex = c[0] - a[0],
      ey = c[1] - a[1];
    const det = dx * ey - dy * ex;
    if (Math.abs(det) < 1e-6) continue;
    const left = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    const top = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
    const right = Math.min(size - 1, Math.max(a[0], b[0], c[0]));
    const bottom = Math.min(size - 1, Math.max(a[1], b[1], c[1]));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const u = ((x - a[0]) * ey - (y - a[1]) * ex) / det;
        const v = ((y - a[1]) * dx - (x - a[0]) * dy) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
        const i = size * y + x;
        if (depth[i] >= z) continue;
        depth[i] = z;
        buffer[i] = a[3] + u * (b[3] - a[3]) + v * (c[3] - a[3]);
      }
    }
  }
  return sharp(buffer, { raw: { width: size, height: size, channels: 1 } })
    .resize(tile)
    .png()
    .toBuffer();
}

export function sleeveSheet(file) {
  const cells = [];
  return {
    add(tick, layer, surface, pivot) {
      if (!ticks.includes(tick)) return;
      for (const [view, turn] of [0, Math.atan2(4, 3)].entries()) {
        const row = (layer === "night" ? 2 : 0) + view;
        const top = row * (tile + 32),
          left = ticks.indexOf(tick) * tile;
        const label = `${layer} · ${view ? "oblique" : "front"} · ${tick}`;
        const svg = `<svg width="${tile}" height="31"><text x="12" y="21" fill="white" font-size="15">${label}</text></svg>`;
        cells.push(
          { top, left, input: Buffer.from(svg) },
          { top: top + 31, left, input: render(surface, pivot, turn) },
        );
      }
    },
    async save() {
      const tiles = await Promise.all(
        cells.map(async (cell) => ({ ...cell, input: await cell.input })),
      );
      const create = {
        width: ticks.length * tile,
        height: 4 * (tile + 32),
        channels: 3,
        background: "#18313b",
      };
      await sharp({ create }).composite(tiles).png().toFile(file);
      console.log("Elbow inspection sheet", file);
    },
  };
}
