import type { RoomItemMenuAction } from '@/components/pet/RoomActionMenu';
import { ActionPopover } from '@/components/ui/AppActionMenu';
import { type NativeRoomWorld, NATIVE_MODEL_CATALOG, projectWorld, ROOM_SPAN, elevation } from '@/utils/native-room-geometry';
import type { CareView } from '@/utils/room-camera';
import type { RoomPoint } from '@/utils/room-coordinates';
import { ROOM_MENU_OPEN_Z_INDEX } from '@/utils/room-layer-order';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
  world: NativeRoomWorld;
  careView: { get: () => CareView };
  pick: (point: RoomPoint) => Promise<string | undefined>;
  menuFor: (id: string) => { actions: RoomItemMenuAction[]; label: string } | undefined;
};

// A pot is narrower than its leaves. Keep the extra touch area off the floor
// beside it, and allow small gaps between blades when aiming with a finger.
function plantTargets({ objects, width, height }: NativeRoomWorld) {
  return objects.flatMap(object => {
    if (!object.leaves?.length) return [];
    const { instanceId, position, modelId, scale, leaves } = object;
    const model = NATIVE_MODEL_CATALOG[modelId];
    const pixels = scale * width / ROOM_SPAN;
    const base = projectWorld(position, width);
    const top = projectWorld([position[0], object.max[1], position[2]], width);
    const crown = Math.max(-model.min[0], model.max[0], -model.min[2], model.max[2]) * pixels;
    const pot = Math.max(...(model.collisionBoxes ?? []).map(box => box.max[0]), 0) * pixels;
    const split = Math.max(...leaves.map(point => projectWorld(point, width).y)) + crown * elevation;
    const rect = (radius: number, y: number, bottom: number) => ({
      id: instanceId, left: width / 2 + base.x - radius - 4, top: height / 2 + y - 4,
      width: 2 * radius + 8, height: bottom - y + 8,
    });
    return [rect(crown, top.y - crown * elevation, split), rect(pot, split, base.y + pot * elevation)];
  });
}

/** Resolve overlapping game menus by visible mesh, independent of sprite draw order. */
export function NativePlantTargets({ world, careView, pick, menuFor }: Props) {
  const targets = useMemo(() => plantTargets(world), [world]);
  const trigger = useRef<View>(null);
  const request = useRef(0);
  const [selection, select] = useState<{ id: string; anchor: RoomPoint }>();
  const menu = selection && menuFor(selection.id);
  if (!targets.length) return null;

  return <View ref={trigger} collapsable={false} pointerEvents="box-none"
    style={[StyleSheet.absoluteFill, { zIndex: ROOM_MENU_OPEN_Z_INDEX + 1 }]}>
    {targets.map(({ id, ...rect }, index) => <Pressable key={id + ':' + index} accessible={false}
      style={{ position: 'absolute', ...rect }} onTouchStart={event => event.stopPropagation()}
      onPress={async ({ nativeEvent: { locationX, locationY, pageX, pageY } }) => {
        const serial = ++request.current;
        // The parent already undoes manual pan and zoom. Filament's camera
        // also applies the care focus inside its own viewport.
        const focus = careView.get();
        const point = {
          x: world.width / 2 + focus.x + (rect.left + locationX - world.width / 2) * focus.scale,
          y: world.height / 2 + focus.y + (rect.top + locationY - world.height / 2) * focus.scale,
        };
        const hit = await pick(point).catch(() => undefined);
        if (serial !== request.current || !trigger.current) return;
        select({ id: hit ?? id, anchor: { x: pageX, y: pageY } });
      }}/>)}
    {selection && menu && <ActionPopover trigger={trigger} anchor={selection.anchor} {...menu} onClose={() => select(undefined)}/>}
  </View>;
}
