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
const { roomSurfaces } = load('@/utils/room-finishes');
const layouts = load('@/data/room-packs.json');
const scenes = {};
for (const id of ROOM_PACK_IDS) {
  const { placedDecorations, placedToys } = createPackLayout(id, PACK_FRAME);
  const { objects } = buildNativeRoomWorld({ ...PACK_FRAME, petSize: 48, decorations: placedDecorations, toys: placedToys });
  const { wall, floor } = layouts[id];
  scenes[id] = {
    wallId: roomSurfaces({}, wall).wall,
    floorId: roomSurfaces({}, floor).floor,
    objects: objects.map(({ modelId, position, heading, scale }) => ({ modelId, position, heading, scale })),
  };
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mathmews-packs-'));
try {
  const file = path.join(dir, 'scenes.json');
  fs.writeFileSync(file, JSON.stringify(scenes));
  for (const id of ROOM_PACK_IDS) {
    execFileSync(process.env.BLENDER_BIN || 'blender', [
      '-b', '--python-exit-code', '1', '--python', 'scripts/3d/render-room-pack.py', '--', file, id,
    ], { stdio: 'inherit' });
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
