/* eslint-disable @typescript-eslint/no-require-imports */
import { memo, useEffect, useMemo } from 'react';
import { RenderCallbackContext, useFilamentContext, useModel } from 'react-native-filament';
import { useSharedValue, type ISharedValue } from 'react-native-worklets-core';
import { inkCutoff, pageSurface, type DrawingPage, type PencilMark } from '@/utils/household-drawing';
import { nativeRoomPreview } from '@/utils/native-room-preview';
import type { NativeRoomObject } from '@/utils/native-room-geometry';
import type { RegisterResident } from './use-household-actor';

type Props = {
  page: DrawingPage;
  instanceId: string;
  register: RegisterResident;
  mark: ISharedValue<PencilMark | undefined>;
  editingObject?: ISharedValue<NativeRoomObject | undefined>;
};

export const NativePageDrawing = memo(function NativePageDrawing({ page, instanceId, register, mark, editingObject }: Props) {
  'use no memo';
  const model = useModel(require('@/assets/3d/household/drawing.glb'));
  const asset = model.state === 'loaded' ? model.asset : undefined;
  const { renderableManager, transformManager } = useFilamentContext();
  const ink = useMemo(() => {
    const node = asset?.getFirstEntityByName('Cat sketch');
    if (!node) return;
    return { node, material: renderableManager.getMaterialInstanceAt(node, 0) };
  }, [asset, renderableManager]);
  useEffect(() => {
    if (ink) return register(instanceId, [ink.node]);
  }, [register, instanceId, ink]);

  const last = useSharedValue<PencilMark | undefined>(undefined);
  const moved = useSharedValue(true);
  useEffect(() => { moved.value = true; }, [moved, page, ink]);
  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    if (!ink) return;
    const active = mark.value;
    const previous = last.value;
    const current = active?.id === page.id ? active : previous;
    if (!current) return;
    const preview = nativeRoomPreview(editingObject?.value, instanceId);
    const changed = current.progress !== previous?.progress || current.angle !== previous?.angle;
    if (!preview && !moved.value && !changed) return;
    const refresh = moved.value;
    if (preview || refresh || current.angle !== previous?.angle) {
      const { radius, heading, tilt, center } = preview ? pageSurface(preview, page.book) : page;
      const matrix = transformManager.createIdentityMatrix().scaling([radius, radius, radius])
        .rotate(current.angle, [0, 1, 0]).rotate(tilt, [0, 0, 1]).rotate(heading, [0, 1, 0])
        .translate([center[0], center[1] + 0.0015, center[2]]);
      transformManager.setTransform(ink.node, matrix);
      moved.value = !!preview;
    }
    // Vertex alpha stores stroke order. A single mask reveals the drawing.
    if (changed || refresh) {
      const alpha = current.progress === 1 ? 1 : inkCutoff * (1 + current.progress);
      ink.material.setFloat4Parameter('baseColorFactor', [1, 1, 1, alpha]);
      last.value = { id: page.id, angle: current.angle, progress: current.progress };
    }
  }, [ink, page, editingObject, instanceId, mark, last, moved, transformManager], !!ink);
  return null;
});
