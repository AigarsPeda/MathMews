import { StaticShadows } from './NativeContactShadows';
import { isCurtainDecorationId, isLampDecorationId } from '@/constants/decoration-motion';
import { CUTAWAYS } from '@/constants/apartment-layout';
import { cutawayForWall, mountedScale } from '@/utils/apartment-walls';
import { isWindowFrame } from '@/constants/window-decorations';
import type { WorldClock } from '@/utils/world-clock';
import type { CurtainProgress } from '@/utils/native-curtains';
import { useSharedValue, Worklets, type ISharedValue } from 'react-native-worklets-core';
import { NativeLampGlow } from './NativeLampGlow';
import { NativeWindowPane } from './NativeWindowPane';
import { NativeCurtain } from './NativeCurtain';
import { NativeFireplace } from './NativeFireplace';
import { buildRugSurfaces } from '@/utils/native-ground-support';
import { contactShadowPose, contactShadowShape, hasContactShadow } from '@/utils/native-contact-shadow';
import type { Vec3 } from '@/utils/native-room-geometry';
import source from '@/assets/3d/apartment.glb';
import { NATIVE_MODEL_SOURCES } from '@/constants/native-model-sources';
import type { HomeRoomId } from '@/constants/home-rooms';
import { CutawayContext, foregroundMotion, useApartmentWalls, useShellCutaways } from './use-apartment-walls';
import { OpenFloor, useApartmentFloor } from './use-apartment-floor';
import { watchFloorPlan, type FloorPlanRooms } from '@/utils/home-floor-plan';
import { apartmentWalls, buildApartment, type Apartment, type ApartmentCamera } from '@/utils/home-apartment';
import { memo, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type RefObject } from 'react';
import { StyleSheet } from 'react-native';
import {
  type Entity, EnvironmentalLight, FilamentScene, FilamentView, Light, RenderCallbackContext, useFilamentContext, useModel, useWorkletEffect,
} from 'react-native-filament';
import { useFurnitureColor } from './use-furniture-color';
import { useModelShadows } from './use-model-shadows';

type Room = Apartment[number];
type Entry = Room['entries'][number];
type Walls = ReturnType<typeof apartmentWalls>;
type Lighting = {
  clock?: WorldClock; active: boolean; lightning?: ISharedValue<number>; reduceMotion: boolean;
};
type Loaded = { loaded: () => () => void; hidden?: boolean };
const environment = { uri: 'RNF_default_env_ibl.ktx' };
const fill = StyleSheet.flatten(StyleSheet.absoluteFill);

// Count mounted assets, not render calls. When a layout changes during
// startup, reconcile the new set without releasing any unchanged models.
function useReadiness(rooms: Apartment, onReady: () => void, complete = true, onProgress?: (count: number) => void) {
  const total = 1 + rooms.reduce((sum, r) => sum + r.entries.length + (r.wallId === r.floorId ? 1 : 2), 0);
  return useMemo(() => {
    let count = 0;
    return () => {
      count++;
      if (count === total && complete) onReady();
      else onProgress?.(count);
      return () => { count--; };
    };
  }, [complete, onReady, onProgress, total]);
}

function usePart(source: number, loaded: Loaded['loaded'], addToScene = false) {
  const model = useModel(source, { addToScene });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset);
  useEffect(() => asset ? loaded() : undefined, [asset, loaded]);
  return asset;
}

function Shell({ visible, loaded, anchor, hidden }: Loaded & { visible: Walls; anchor?: Room }) {
  const offsetX = -(anchor?.x ?? 0), offsetZ = -(anchor?.z ?? 0);
  const { scene, transformManager } = useFilamentContext();
  const asset = usePart(source, loaded);
  const cuts = useContext(CutawayContext);
  const names = useMemo(() => ['Base', ...visible.map(side => 'Outer' + side),
    ...CUTAWAYS.filter(cut => cut.exterior ? visible.some(side => side === cut.side) : !!anchor)
      .map(cut => 'Cut-' + cut.target)], [visible, anchor]);
  useShellCutaways(asset, cuts, hidden);
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || hidden) return;
    transformManager.setTransform(asset.getRoot(), transformManager.createIdentityMatrix()
      .translate([offsetX, 0, offsetZ]));
    const entities: Entity[] = [];
    for (const name of names) {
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
function Surface({ room, visible, onlyFloor, loaded, hidden }: Loaded & { room: Room; visible: Walls; onlyFloor?: boolean }) {
  const { scene, transformManager } = useFilamentContext();
  const { floorId, wallId, area, x, z, walls } = room;
  const asset = usePart(NATIVE_MODEL_SOURCES[onlyFloor ? floorId : wallId], loaded);
  const cuts = useContext(CutawayContext);
  const motion = useMemo(() => onlyFloor ? undefined : foregroundMotion(cuts, area), [cuts, area, onlyFloor]);
  useApartmentWalls(asset, motion);
  useApartmentFloor(asset, onlyFloor || floorId === wallId ? area : undefined);
  const names = useMemo(() => {
    if (onlyFloor) return ['Cream floor'];
    const names = walls.filter(w => visible.includes(w.side)).flatMap(({ name }) =>
      [name + ' wall', name + ' skirting', name + ' skirting bead']);
    if (floorId === wallId) names.push('Cream floor');
    return names;
  }, [floorId, wallId, walls, visible, onlyFloor]);
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || hidden || !names.length) return;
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
    ? <OpenFloor area={area} asset={asset} hidden={hidden} x={x} z={z}/> : null;
}

function MountedPiece({ entry, entity, progress }: { entry: Entry; entity: Entity; progress: ISharedValue<number> }) {
  const { transformManager } = useFilamentContext();
  const { heading, position, object } = entry;
  const { center, last, root } = useMemo(() => ({
    center: position.map((v, i) => v + (object.min[i] + object.max[i]) / 2 - object.position[i]),
    last: Worklets.createSharedValue(-1), root: entity,
  }), [position, object, entity]);
  const scale = object.scale, axis = entry.wall === 'W' ? 0 : 2;
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    const size = mountedScale(progress.value, axis, center[1]);
    if (last.value === size) return;
    // eslint-disable-next-line react-hooks/immutability -- Render-thread cache of this native transform.
    last.value = size;
    const s = scale * size;
    transformManager.setTransform(root, transformManager.createIdentityMatrix()
      .scaling([s, s, s]).rotate(heading, [0, 1, 0])
      .translate([position[0] * size + center[0] * (1 - size), position[1] * size + (center[1] - .07) * (1 - size),
        position[2] * size + center[2] * (1 - size)]));
  }, [scale, heading, position, center, axis, root, last, progress, transformManager]);
  return null;
}

const Piece = memo(function Piece({ entry, shown, loaded, lighting, room, progress }: Loaded & {
  entry: Entry; shown: boolean; lighting?: Lighting; room: Room; progress: ISharedValue<CurtainProgress>;
}) {
  const { transformManager } = useFilamentContext();
  const { object, heading, position } = entry;
  const { modelId, scale, furnitureColor } = object;
  const cuts = useContext(CutawayContext);
  const cut = entry.wall && cutawayForWall(cuts, room.id, entry.wall);
  const asset = usePart(NATIVE_MODEL_SOURCES[modelId], loaded, shown);
  useFurnitureColor(asset, modelId, furnitureColor);
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || cut) return;
    transformManager.setTransform(asset.getRoot(), transformManager.createIdentityMatrix()
      .scaling([scale, scale, scale]).rotate(heading, [0, 1, 0]).translate(position));
  });
  if (!asset || !shown) return null;
  if (cut || isLampDecorationId(modelId))
    return <>
      {cut && <MountedPiece entity={asset.getRoot()} entry={entry} progress={cut.progress}/>}
      {isLampDecorationId(modelId) && <NativeLampGlow asset={asset} modelId={modelId} poweredOn={object.poweredOn === true}/>}
    </>;
  if (lighting?.clock && isWindowFrame(modelId))
    return <NativeWindowPane asset={asset} clock={lighting.clock} active={lighting.active} lightning={lighting.lightning}/>;
  if (lighting && isCurtainDecorationId(modelId))
    return <NativeCurtain {...lighting} asset={asset} object={object} progress={progress}
      windows={room.entries.filter(e => isWindowFrame(e.object.modelId)).map(e => e.object)}/>;
  if (lighting && modelId === 'livingFireplaceCream')
    return <NativeFireplace asset={asset} object={{ ...object, position }} active={lighting.active}
      reduceMotion={lighting.reduceMotion} castShadows={false}/>;
  return null;
});

// One shared glTF for the entire cutaway, including devices without shadow maps.
// Resolve rug heights and wall clipping before leaving each room's local frame.
function roomShadows(room: Room) {
  const rugs = buildRugSurfaces({ objects: room.entries.map(e => e.object) });
  return room.entries.flatMap(({ object, heading }) => {
    if (object.supportId || !hasContactShadow(object)) return [];
    const { position: [x, y, z], scale } = contactShadowPose(object, contactShadowShape(object), rugs);
    const position: Vec3 = [room.x + x, y, room.z + z];
    return [{ position, heading, scale }];
  });
}

function Rooms({ rooms, visible, loaded, hidden, lighting }: Loaded & { rooms: Apartment; visible: Walls; lighting?: Lighting }) {
  const shadows = useMemo(() => rooms.flatMap(roomShadows), [rooms]);
  const progress = useSharedValue<CurtainProgress>({});
  return <>
    {shadows.length > 0 && <StaticShadows key={shadows.length} poses={shadows} hidden={hidden}/>}
    {rooms.map(room => <Surface hidden={hidden} key={room.id} room={room} visible={visible} loaded={loaded}/>)}
    {rooms.map(room => room.floorId !== room.wallId &&
      <Surface hidden={hidden} key={room.id + '-floor'} room={room} visible={visible} onlyFloor loaded={loaded}/>)}
    {rooms.flatMap(room => room.entries.map(entry =>
      <Piece key={room.id + ':' + entry.object.instanceId + ':' + entry.object.modelId} entry={entry} loaded={loaded} lighting={lighting} room={room} progress={progress}
        shown={!hidden && (!entry.wall || visible.includes(entry.wall))}/>))}
  </>;
}

// The live renderer draws all furniture, lights and weather together.
// Only the architecture is extracted from the individual finish assets here.
export const ApartmentSurroundings = memo(function ApartmentSurroundings({ planRef, id, onReady }: {
  planRef: RefObject<FloorPlanRooms>; id: HomeRoomId; onReady: () => void;
}) {
  const subscribe = useCallback((notify: () => void) => watchFloorPlan(planRef, notify), [planRef]);
  const plan = useSyncExternalStore(subscribe, () => planRef.current);
  const { anchor, rooms, visible } = useMemo(() => {
    const layout = buildApartment(plan, 0, id);
    const anchor = layout.find(room => room.id === id)!;
    return { anchor, visible: apartmentWalls(0), rooms: layout.map(room => ({
      ...room, x: room.x - anchor.x, z: room.z - anchor.z,
    })) };
  }, [plan, id]);
  const loaded = useReadiness(rooms, onReady, rooms.every(r => !!plan[r.id]));
  return <>
    <Shell anchor={anchor} visible={visible} loaded={loaded}/>
    <Rooms rooms={rooms} visible={visible} loaded={loaded}/>
  </>;
});

// One static scene. The full room's physics, interactions, and cat animator
// stay with the playable stage instead of being replicated per room.
const Furnishings = memo(function Furnishings({ rooms, quarter, onReady, onProgress }: Omit<Props, 'frame'>) {
  const visible = useMemo(() => apartmentWalls(quarter), [quarter]);
  const loaded = useReadiness(rooms, onReady, true, onProgress);
  const { lightManager } = useFilamentContext();
  return <>
    <EnvironmentalLight source={environment} intensity={13_000}/>
    <Light type="directional" intensity={55_000} colorKelvin={5600} direction={[-.48, -1, -.36]}
      castShadows={lightManager.shadowMapsSupported === true}/>
    <Shell visible={visible} loaded={loaded}/>
    <Rooms rooms={rooms} visible={visible} loaded={loaded}/>
  </>;
});

type Props = { rooms: Apartment; quarter: number; frame: ApartmentCamera; onReady: () => void; onProgress?: (count: number) => void };

function Scene({ rooms, quarter, frame, onReady, onProgress }: Props) {
  const { camera } = useFilamentContext();
  const { eye, target, unit, width, height, dx, dy } = frame;
  const cx = width / 2 + dx, cy = height / 2 + dy;
  return <FilamentView style={fill} enableTransparentRendering renderCallback={() => {
    'worklet';
    camera.setOrthographicProjection(-cx / unit, (width - cx) / unit, (cy - height) / unit, cy / unit, 1, 45);
    camera.lookAt(eye, target, [0, 1, 0]);
  }}>
    <Furnishings rooms={rooms} quarter={quarter} onReady={onReady} onProgress={onProgress}/>
  </FilamentView>;
}

export function NativeApartment(props: Props) {
  return <FilamentScene shadowing ambientOcclusionOptions={{ enabled: true, radius: .38, intensity: 1.15,
    quality: 'MEDIUM', lowPassFilter: 'MEDIUM' }}>
    <Scene {...props}/>
  </FilamentScene>;
}
