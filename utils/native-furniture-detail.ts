import type { Entity, Scene } from 'react-native-filament';
import type { ISharedValue } from 'react-native-worklets-core';

export type FurnitureDetail = {
  fine: Entity[];
  inside: Entity[];
  visible: ISharedValue<boolean>;
  open: ISharedValue<boolean>;
  hidden: ISharedValue<number>;
};

export function fridgeContents(name: string) {
  return /^Fridge (interior|door liner|door rack|food|juice|bottle)/.test(name);
}

// These names refer only to internal surfaces. Keep the outside of the case,
// the door, handles, and the sliding front of a drawer at every distance.
export function storageContents(name: string) {
  return /^(Storage interior shelf|Stored folded linen|Drawer tray )/.test(name);
}

export function fineDetail(name: string) {
  return /^(Leaf vein|Leaf midrib|Soil grain|Cotton fringe|Quilt stitching|Gilt title|Dowel cap)/.test(name);
}

const INSIDE = 1, FINE = 2;

function applyMask(scene: Scene, detail: FurnitureDetail, mask: number, restored: boolean) {
  'worklet';
  const changed = mask ^ (restored ? 0 : detail.hidden.value);
  if (changed & INSIDE) {
    if (mask & INSIDE) scene.removeEntities([...detail.inside]);
    else scene.addEntities([...detail.inside]);
  }
  if (changed & FINE) {
    if (mask & FINE) scene.removeEntities([...detail.fine]);
    else scene.addEntities([...detail.fine]);
  }
  if (changed || restored) detail.hidden.value = mask;
}

// addAssetEntities restores *all* primitives, including any previously hidden ones.
export function drawDetail(scene: Scene, detail: FurnitureDetail, wide: boolean, restored: boolean) {
  'worklet';
  const mask = (detail.inside.length && !detail.open.value ? INSIDE : 0)
    | (wide && detail.fine.length ? FINE : 0);
  applyMask(scene, detail, mask, restored);
}

// Run in the same frame as the moving hinge. Remember the state even while
// off camera, without accidentally adding the contents of a culled asset.
export function drawInterior(scene: Scene, detail: FurnitureDetail, open: boolean) {
  'worklet';
  if (!detail.inside.length || open === detail.open.value) return;
  detail.open.value = open;
  if (detail.visible.value) applyMask(scene, detail, (detail.hidden.value & FINE) | (open ? 0 : INSIDE), false);
}
