/** Run from the repository root with BLENDER_BIN set to a Blender executable. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameLoader } from '../game-loader.mjs';

const load = createGameLoader();
const { ROOM_PACK_IDS } = load('@/constants/store-packs');
const { PACK_FRAME, createPackLayout } = load('@/utils/room-pack');
const { buildNativeRoomWorld } = load('@/utils/native-room-world');
const { linearFurnitureColor, furnitureSurfaces } = load('@/utils/furniture-color');
const requested = process.argv.slice(2);
const packs = requested.length ? requested : ROOM_PACK_IDS;
for (const id of packs) if (!ROOM_PACK_IDS.includes(id)) throw new Error('Unknown room pack ' + id);
const scenes = {};
for (const id of packs) {
  const { placedDecorations, placedToys, roomLayerOrder, wallId, floorId } = createPackLayout(id, PACK_FRAME);
  const { objects } = buildNativeRoomWorld({ ...PACK_FRAME, petSize: 48, decorations: placedDecorations, toys: placedToys, layerOrder: roomLayerOrder });
  scenes[id] = {
    wallId, floorId,
    objects: objects.map(({ modelId, position, heading, scale, furnitureColor }) => ({
      modelId, position, heading, scale,
      paint: furnitureColor && furnitureSurfaces(modelId).map(({ slots, tint }) => ({
        slots, rgb: linearFurnitureColor(furnitureColor).map((value, i) => value / tint[i]),
      })),
    })),
  };
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mathmews-packs-'));
try {
  const file = path.join(dir, 'scenes.json');
  fs.writeFileSync(file, JSON.stringify(scenes));
  for (const id of packs) {
    execFileSync(process.env.BLENDER_BIN || 'blender', [
      '-b', '--python-exit-code', '1', '--python', 'scripts/3d/render-room-pack.py', '--', file, id,
    ], { stdio: 'inherit' });
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
