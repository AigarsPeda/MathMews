import { useStartupVisualReady } from "@/contexts/StartupVisualContext";
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSharedValue, Worklets } from 'react-native-worklets-core';
import { Pressable, StyleSheet } from 'react-native';
import { DefaultLight, FilamentScene, FilamentView, useFilamentContext } from 'react-native-filament';
import { NativeCatActor, useCatModel } from './NativeCatActor';
import { useAnimationActivity } from '@/hooks/use-animation-activity';
import type { PetPlaybackState } from '@/pet-display/types';
import { RecoveryBoundary } from '@/components/recovery/RecoveryBoundary';
import { useSceneLoadStalled } from '@/components/recovery/SceneLoadGuard';
import { enableSimpleGraphicsForSession, useGraphicsMode } from '@/lib/graphics-mode';
import { StaticCatDisplay } from './StaticCatDisplay';
type Props = {
  width: number;
  skinId?: string;
  playback: PetPlaybackState;
  loop?: boolean;
  playing?: boolean;
  onReady?: () => void;
  onPress?: () => void;
  onAnimationComplete?: () => void;
  onStepComplete?: (index: number) => void;
};
function PortraitScene(props: Props & { onLoadStage: (stage: number) => void }) {
  const model = useCatModel(props.skinId);
  const { onLoadStage, onReady } = props;
  // The actor reports its pose before Filament submits the draw. Give the
  // renderer the same three warm-up frames as the apartment.
  const [posed, setPosed] = useState(false);
  const markPosed = useCallback(() => setPosed(true), []);
  const frames = useSharedValue(0);
  const painted = useCallback((frame: number) => {
    onLoadStage(2 + frame);
    if (frame === 3) onReady?.();
  }, [onLoadStage, onReady]);
  const reportPainted = useMemo(() => Worklets.createRunOnJS(painted), [painted]);
  // Engine creation, model loading and the first drawn pose are separate steps.
  useEffect(() => { onLoadStage(model.state === 'loaded' ? 2 : 1); }, [model.state, onLoadStage]);
  const { camera } = useFilamentContext();
  const { active, reduceMotion } = useAnimationActivity();
  return <FilamentView style={StyleSheet.flatten(StyleSheet.absoluteFill)} enableTransparentRendering renderCallback={() => {
      'worklet';
      camera.setOrthographicProjection(-1.35, 1.35, -1.35, 1.35, .1, 40);
      camera.lookAt([3.2, 4, 10], [.04, .94, 0], [0, 1, 0]);
      if (posed && frames.value < 3) {
        // This worklet owns the native counter on Filament's render thread.
        // eslint-disable-next-line react-hooks/immutability
        frames.value += 1;
        reportPainted(frames.value);
      }
    }}><DefaultLight /><NativeCatActor model={model} skinId={props.skinId} playback={props.playback}
      activityKey={props.playback.kind === 'segment' ? props.playback.replayKey?.toString() : undefined} loop={props.loop} active={active && props.playing !== false} reduceMotion={reduceMotion} onReady={markPosed} onAnimationComplete={props.onAnimationComplete} onStepComplete={props.onStepComplete}/></FilamentView>;
}
function PortraitSurface(props: Props) {
  const [ready, setReady] = useState(false);
  const [stage, setStage] = useState(0);
  const stalled = useSceneLoadStalled(ready, stage, 'cat-preview');
  const notifyReady = props.onReady;
  const onReady = useCallback(() => { setReady(true); notifyReady?.(); }, [notifyReady]);
  useStartupVisualReady(ready || stalled);
  // A slow thumbnail must not turn off 3D in the apartment or other previews.
  if (stalled) return <StaticCatDisplay {...props}/>;
  return <FilamentScene><PortraitScene {...props} onLoadStage={setStage} onReady={onReady}/></FilamentScene>;
}
export function NativeCatDisplay(props: Props) {
  const mode = useGraphicsMode();
  const { active } = useAnimationActivity();
  // A native render surface is mounted only when its measurable preview is shown.
  const [visible, setVisible] = useState(false);
  return <Pressable onLayout={() => setVisible(true)} onPress={props.onPress} disabled={!props.onPress} style={{ width: props.width, height: props.width }}>
  {mode === 'simple' ? <StaticCatDisplay {...props}/> : visible && active && mode === '3d' ?
    <RecoveryBoundary scope="cat-preview" onError={enableSimpleGraphicsForSession} fallback={() => <StaticCatDisplay {...props}/>}>
      <PortraitSurface key={props.skinId} {...props}/>
    </RecoveryBoundary> : null}
 </Pressable>;
}
