import { useEffect, type ReactNode } from 'react';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Motion } from '@/constants/puzzle-theme';

export function LandingFrame({ step, reduced, children }: { step: number; reduced: boolean; children: ReactNode }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!reduced || step === 0) return;
    opacity.set(.88);
    opacity.set(withTiming(1, {duration: Motion.fade, reduceMotion: ReduceMotion.Never}));
  }, [opacity, reduced, step]);
  const style = useAnimatedStyle(() => ({opacity: opacity.value}));
  return <Animated.View style={style}>{children}</Animated.View>;
}
