import { memo, useCallback, useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { DefaultLight, FilamentScene, FilamentView, Model, RenderCallbackContext, useFilamentContext, useModel, useWorkletEffect } from 'react-native-filament';
import { useReducedMotion } from 'react-native-reanimated';
import { useSharedValue } from 'react-native-worklets-core';
import { useModelShadows } from '@/components/pet/native/use-model-shadows';
import { NATIVE_MODEL_SOURCES as models } from '@/constants/native-model-sources';
import { FLOOR_Y } from '@/utils/native-room-geometry';
import type { Frame } from './camera';
import { modular, parts, type Item } from './furniture';
import type { Push } from '@/utils/room-floor-layout';
import { slidePose, startSlide, type Motion, type Pose, type Slide } from '@/utils/room-furniture-slide';

const Lens = memo(function Lens({ frame }: { frame: Frame }) {
  const { camera } = useFilamentContext();
  const { x, y, width, height, scale, c, s, u, v } = frame;
  useWorkletEffect(() => {
    'worklet';
    camera.setOrthographicProjection(-x / scale, (width - x) / scale, (y - height) / scale, y / scale, 1, 45);
    camera.lookAt([20 * s * v, FLOOR_Y + 20 * u, 20 * c * v], [0, FLOOR_Y, 0], [-s * u, v, -c * u]);
  });
  return null;
});

type Ready = { onReady: (ready: true) => void };
const Room = memo(function Room({ left, back, onReady }: { left: boolean; back: boolean } & Ready) {
  const { scene, nameComponentManager } = useFilamentContext();
  const model = useModel(models.room1, { addToScene: false });
  const asset = model.state === 'loaded' ? model.asset : undefined;
  useModelShadows(asset);
  useEffect(() => { if (asset) onReady(true); }, [asset, onReady]);
  // Hide only the wall between the camera and the furniture, including its trim.
  useWorkletEffect(() => {
    'worklet';
    if (!asset?.isValid) return;
    const visible = asset.getRenderableEntities().filter(entity => {
      const name = nameComponentManager?.getEntityName(entity) ?? '';
      if (name.startsWith('Back ')) return back;
      if (name.startsWith('Left ')) return left;
      return true;
    });
    scene.addEntities(visible);
    return () => { 'worklet'; scene.removeEntities(visible); };
  });
  return back ? <Model source={models.windowWhiteClassic} scale={[.92, .92, .92]} translate={[.05, 1.22, -2.35]}/> : null;
});

const Furniture = memo(function Furniture({ item, motion }: { item: Item; motion?: Motion }) {
  const { transformManager } = useFilamentContext();
  const { x, z, turn, kind } = item;
  const { model, scale } = parts[kind];
  const loaded = useModel(models[model]);
  const root = loaded.state === 'loaded' ? loaded.rootEntity : undefined;
  useModelShadows(loaded.state === 'loaded' ? loaded.asset : undefined, 'furniture');
  const base = useMemo(() => transformManager.createIdentityMatrix().scaling([scale, scale, scale]), [scale, transformManager]);
  const shown = useSharedValue<Pose | undefined>(undefined);
  const slide = useSharedValue<Slide | undefined>(undefined);
  const draw = useCallback((pose: Pose) => {
    'worklet';
    if (!root) return;
    transformManager.setTransform(root, base.rotate(pose.turn * Math.PI / 2, [0, 1, 0]).translate([pose.x, FLOOR_Y, pose.z]));
    shown.value = pose;
  }, [root, transformManager, base, shown]);

  useWorkletEffect(() => {
    'worklet';
    if (!root) return;
    const goal = { x, z, turn };
    const current = shown.value;
    const target = slide.value?.to;
    if (motion && target && target.x === x && target.z === z && target.turn === turn) return;
    // Interrupt from the last visible pose, even if the finger changes slots mid-slide.
    const next = motion && current ? startSlide(current, goal, motion) : undefined;
    slide.value = next;
    if (!next) draw(goal);
  });

  RenderCallbackContext.useRenderCallback(({ timeSinceLastFrame }) => {
    'worklet';
    const active = slide.value;
    if (!active) return;
    const elapsed = active.elapsed + Math.min(timeSinceLastFrame, 1 / 15);
    draw(slidePose(active, elapsed));
    if (elapsed >= active.duration) slide.value = undefined;
    else active.elapsed = elapsed;
  }, [slide, draw], !!root && !!motion);
  return null;
});

type SceneProps = Ready & { frame: Frame; items: Item[]; dragging?: number; push?: Push };
export const Scene = memo(function Scene({ frame, items, dragging, push, onReady }: SceneProps) {
  const reduced = useReducedMotion();
  function motion(item: Item): Motion | undefined {
    if (reduced) return;
    // Track the finger directly except for the short snap between two targets.
    if (item.id === dragging) return push?.snapped ? 'push' : undefined;
    if (item.id === push?.contact) return 'push';
    return modular(item.kind) ? 'kitchen' : 'shift';
  }
  return <FilamentScene shadowing ambientOcclusionOptions={{ enabled: true, radius: .3, intensity: 1, quality: 'MEDIUM' }}>
    <FilamentView style={StyleSheet.absoluteFill} enableTransparentRendering>
      <DefaultLight/>
      <Lens frame={frame}/>
      <Room left={frame.s > .02 && frame.v > .01} back={frame.c > .02 && frame.v > .01} onReady={onReady}/>
      {items.map(item => <Furniture key={item.id} item={item} motion={motion(item)}/>)}
    </FilamentView>
  </FilamentScene>;
});
