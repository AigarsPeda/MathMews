/* Worklets shared values cache transforms on Filament's drawing thread. */
/* eslint-disable react-hooks/immutability */
import { memo, useEffect, useMemo } from 'react';
import { RenderCallbackContext, useFilamentContext, useModel, useWorkletEffect, type Entity } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import source from '@/assets/3d/native/room-contact-shadow.glb';
import { buildRugSurfaces } from '@/utils/native-ground-support';
import { contactShadowPose, contactShadowShape, fireShadowReach, hasContactShadow } from '@/utils/native-contact-shadow';
import { nativeRoomPreview } from '@/utils/native-room-preview';
import { apartmentOffset, type ApartmentObjects } from '@/utils/apartment-world';
import type { PawObjectTarget } from '@/utils/native-paw-contact';
import type { NativeRoomObject, NativeRoomWorld, Vec3 } from '@/utils/native-room-world';

type Props = { targets?: ApartmentObjects['targets']; playingId?: string; floorToy?: ISharedValue<PawObjectTarget | undefined>; world: NativeRoomWorld; active: boolean; catPosition?: ISharedValue<Vec3>; editingObject?: ISharedValue<NativeRoomObject | undefined> };
/** Cheap ground contact, including the simulator where shadow maps can fail. */
export function NativeContactShadows({ targets, world, playingId, floorToy, active, editingObject, catPosition }: Props) {
  const rugs = useMemo(() => buildRugSurfaces(world), [world]);
  const drawing = useSharedValue(active);
  useEffect(() => { drawing.value = active; }, [drawing, active]);
  const { lightManager } = useFilamentContext();
  const maps = lightManager?.shadowMapsSupported === true;
  const fires = useMemo(() => maps ? [] : world.objects.filter(o => o.modelId === 'livingFireplaceCream' && o.poweredOn), [maps, world.objects]);
  const { fixed, moving } = useMemo(() => {
    const fixed: ReturnType<typeof contactShadowPose>[] = [], moving: NativeRoomObject[] = [];
    for (const object of world.objects) {
      if (!hasContactShadow(object)) continue;
      if (editingObject || object.movable) {
        moving.push(object);
        continue;
      }
      const target = targets?.get(object.instanceId);
      const fire = strongestFire(object.position, object.instanceId, fires);
      fixed.push(contactShadowPose(object, contactShadowShape(object), rugs, fire, false, target && apartmentOffset(target.room)));
    }
    return { fixed, moving };
  }, [world.objects, editingObject, targets, fires, rugs]);
  return <>
    {fixed.length > 0 && <StaticShadows key={fixed.length} poses={fixed}/>}
    {moving.map(object => {
      const target = targets?.get(object.instanceId);
      return <ContactShadow key={object.instanceId} object={object} origin={target && apartmentOffset(target.room)}
        floorToy={object.movable && object.instanceId === playingId ? floorToy : undefined}
        fires={fires} rugs={rugs} active={drawing} editingObject={editingObject}/>;
    })}
    {catPosition && (targets || fires.length > 0) && <ContactShadow catPosition={catPosition} catScale={world.catScale}
      origin={targets && apartmentOffset(targets.get('cat')!.room)}
      fires={fires} rugs={rugs} active={drawing} editingObject={editingObject}/>}
  </>;
}

function strongestFire(position: Vec3, id: string | undefined, fires: NativeRoomObject[], preview?: NativeRoomObject) {
  'worklet';
  let fire: Pick<NativeRoomObject, 'position' | 'heading' | 'scale'> | undefined;
  let strongest = 0;
  for (const source of fires) {
    if (source.instanceId === id) continue;
    const candidate = nativeRoomPreview(preview, source.instanceId) ?? source;
    const reach = fireShadowReach(position, candidate);
    if (reach > strongest) { fire = candidate; strongest = reach; }
  }
  return fire;
}

function StaticShadows({ poses }: { poses: ReturnType<typeof contactShadowPose>[] }) {
  const { scene, transformManager, renderableManager } = useFilamentContext();
  const model = useModel(source, { instanceCount: poses.length, addToScene: false });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid) return;
    const instances = asset.getAssetInstances();
    if (instances.length !== poses.length) return;
    for (let i = 0; i < instances.length; i++) {
      const pose = poses[i];
      transformManager.setTransform(instances[i].getRoot(), transformManager.createIdentityMatrix()
        .scaling(pose.scale).rotate(pose.heading, [0, 1, 0]).translate(pose.position));
    }
  });
  // Keep the entire batch attached when furniture or the activity owner changes.
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid) return;
    // getRenderableEntities only reports the first instance in gltfio.
    const shadows: Entity[] = [];
    for (const instance of asset.getAssetInstances()) {
      const [entity] = instance.getEntities();
      shadows.push(entity);
      renderableManager.setCastShadow(entity, false);
      renderableManager.setReceiveShadow(entity, false);
    }
    scene.addEntities(shadows);
    return () => { 'worklet'; scene.removeEntities(shadows); };
  });
  return null;
}

const ContactShadow = memo(function ContactShadow({ origin, object, floorToy, fires, rugs, active, editingObject, catScale = 1, catPosition }: {
  origin?: Vec3; floorToy?: Props['floorToy']; object?: NativeRoomObject; fires: NativeRoomObject[]; rugs: ReturnType<typeof buildRugSurfaces>;
  active: ISharedValue<boolean>; editingObject?: Props['editingObject']; catScale?: number; catPosition?: Props['catPosition'];
}) {
  'use no memo';
  const { transformManager, renderableManager, scene } = useFilamentContext();
  const model = useModel(source, { addToScene: false });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  const entity = model.state === 'loaded' ? model.rootEntity : undefined;
  const modelId = object?.modelId;
  const shape = useMemo(() => modelId ? contactShadowShape({ modelId }) : { center: [0, 0], radius: [.37, .57] }, [modelId]);
  const identity = useMemo(() => transformManager.createIdentityMatrix(), [transformManager]);
  const applied = useSharedValue<number[]>([]);
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid || !entity) return;
    const parts = asset.getRenderableEntities();
    for (const part of parts) {
      renderableManager.setCastShadow(part, false);
      renderableManager.setReceiveShadow(part, false);
      if (catPosition && origin)
        renderableManager.getMaterialInstanceAt(part,0).setFloat4Parameter('baseColorFactor',[1,1,1,.36]);
    }
    if (parts.length) scene.addEntities(parts);
    applied.value = [];
    return () => {
      'worklet';
      // Capture entity IDs before useModel releases its asset during unmount.
      if (parts.length) scene.removeEntities(parts);
    };
  });
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!active.value || !entity) return;
    const moving = floorToy?.value;
    const rolling = moving && moving.instanceId === object?.instanceId && !editingObject?.value;
    const live = rolling ? { position: moving.position, scale: object.scale, heading: object.heading }
      : object ? nativeRoomPreview(editingObject?.value, object.instanceId) ?? object
      : catPosition ? { position: catPosition.value, scale: catScale, heading: 0 } : undefined;
    if (!live) return;
    const fire = strongestFire(live.position, object?.instanceId, fires, editingObject?.value);
    // Physics already reports the centre, including an off-axis mouse tail.
    const pose = contactShadowPose(live, rolling ? { ...shape, center: [0, 0] } : shape, rugs, fire, !object, origin);
    const key = [...pose.position, ...pose.scale, pose.heading];
    if (key.every((value, i) => value === applied.value[i])) return;
    transformManager.setTransform(entity, identity.scaling(pose.scale).rotate(pose.heading, [0, 1, 0]).translate(pose.position));
    applied.value = key;
  }, [active, origin, entity, editingObject, object, floorToy, fires, catPosition, catScale, shape, rugs, identity, applied, transformManager]);
  return null;
});
