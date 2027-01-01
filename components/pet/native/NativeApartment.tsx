import type { ApartmentStore } from '@/components/home/ApartmentViewport';
import { CUTAWAYS } from '@/constants/apartment-layout';
import source from '@/assets/3d/apartment.glb';
import { NATIVE_MODEL_SOURCES } from '@/constants/native-model-sources';
import type { HomeRoomId } from '@/constants/home-rooms';
import { CutawayContext, foregroundMotion, useApartmentWalls, useShellCutaways } from './use-apartment-walls';
import { OpenFloor, useApartmentFloor } from './use-apartment-floor';
import { buildApartment, type Apartment } from '@/utils/home-apartment';
import { memo, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { type Entity, useFilamentContext, useModel, useWorkletEffect } from 'react-native-filament';
import { useModelShadows } from './use-model-shadows';

type Room = Apartment[number];
type Loaded = { loaded: () => () => void };
const shellNames = ['Base', 'Partitions', 'OuterN', 'OuterW',
  ...CUTAWAYS.filter(cut => !cut.exterior || cut.side === 'N' || cut.side === 'W')
    .map(cut => 'Cut-' + cut.target)];

// Count mounted assets, not render calls. When a layout changes during
// startup, reconcile the new set without releasing any unchanged models.
function useReadiness(rooms: Apartment, onReady: () => void, complete: boolean, onProgress: (count: number) => void) {
  const total = 1 + rooms.reduce((sum, r) => sum + (r.wallId === r.floorId ? 1 : 2), 0);
  return useMemo(() => {
    let count = 0;
    return () => {
      count++;
      if (count === total && complete) onReady();
      else onProgress(count);
      return () => { count--; };
    };
  }, [complete, onReady, onProgress, total]);
}

function usePart(source: number, loaded: Loaded['loaded']) {
  const model = useModel(source, { addToScene: false });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset);
  useEffect(() => asset ? loaded() : undefined, [asset, loaded]);
  return asset;
}

function Shell({ loaded, anchor }: Loaded & { anchor: Room }) {
  const offsetX = -anchor.x, offsetZ = -anchor.z;
  const { scene, transformManager } = useFilamentContext();
  const asset = usePart(source, loaded);
  const cuts = useContext(CutawayContext);
  useShellCutaways(asset, cuts);
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid) return;
    transformManager.setTransform(asset.getRoot(), transformManager.createIdentityMatrix()
      .translate([offsetX, 0, offsetZ]));
    const entities: Entity[] = [];
    for (const name of shellNames) {
      const entity = asset.getFirstEntityByName(name);
      if (entity) entities.push(entity);
    }
    scene.addEntities(entities);
    return () => { 'worklet'; scene.removeEntities(entities); };
  });
  return null;
}

// Extract the same slab and wall finishes as NativeRoomScene. Leave the
// individual foundations out so all floors share one continuous base.
function Surface({ room, onlyFloor, loaded }: Loaded & { room: Room; onlyFloor?: boolean }) {
  const { scene, transformManager } = useFilamentContext();
  const { floorId, wallId, area, x, z, walls } = room;
  const asset = usePart(NATIVE_MODEL_SOURCES[onlyFloor ? floorId : wallId], loaded);
  const cuts = useContext(CutawayContext);
  const motion = useMemo(() => onlyFloor ? undefined : foregroundMotion(cuts, area), [cuts, area, onlyFloor]);
  useApartmentWalls(asset, motion);
  useApartmentFloor(asset, onlyFloor || floorId === wallId ? area : undefined);
  const names = useMemo(() => {
    if (onlyFloor) return ['Cream floor'];
    const names = walls.flatMap(name =>
      [name + ' wall', name + ' skirting', name + ' skirting bead']);
    if (floorId === wallId) names.push('Cream floor');
    return names;
  }, [floorId, wallId, walls, onlyFloor]);
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || !names.length) return;
    transformManager.setTransform(asset.getRoot(), transformManager.createIdentityMatrix().translate([x, 0, z]));
    const entities: Entity[] = [];
    for (const name of names) {
      const entity = asset.getFirstEntityByName(name);
      if (entity) entities.push(entity);
    }
    scene.addEntities(entities);
    return () => { 'worklet'; scene.removeEntities(entities); };
  });
  return area.social && (onlyFloor || floorId === wallId)
    ? <OpenFloor area={area} asset={asset} x={x} z={z}/> : null;
}

export const ApartmentSurroundings = memo(function ApartmentSurroundings({ store, id, onReady, onProgress }: {
  store: ApartmentStore; id: HomeRoomId; onReady: () => void; onProgress: (count: number) => void;
}) {
  const finishes = useSyncExternalStore(store.subscribe, store.readFinishes);
  const { anchor, rooms } = useMemo(() => {
    const layout = buildApartment(finishes);
    const anchor = layout.find(room => room.id === id)!;
    return { anchor, rooms: layout.map(room => ({
      ...room, x: room.x - anchor.x, z: room.z - anchor.z,
    })) };
  }, [finishes, id]);
  const loaded = useReadiness(rooms, onReady, rooms.every(r => !!finishes[r.id]), onProgress);
  return <>
    <Shell anchor={anchor} loaded={loaded}/>
    {rooms.map(room => <Surface key={room.id} room={room} loaded={loaded}/>)}
    {rooms.map(room => room.floorId !== room.wallId &&
      <Surface key={room.id + '-floor'} room={room} onlyFloor loaded={loaded}/>)}
  </>;
});
