import { Canvas, Image, Skia, type SkData, type SkImage } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { Image as NativeImage, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { advancePlayback } from './playback';

type Props = {
  source: number;
  replayKey?: number;
  playing: boolean;
  style: StyleProp<ViewStyle>;
  label?: string;
  portraitRatio?: number;
  times: readonly number[];
  clock: SharedValue<number>;
  followUp?: number;
  onFirstFrame?: () => void;
  onFollowUp?: () => void;
  onEnd: () => void;
  onError: () => void;
};

// Keep the canvas and compressed source mounted between plays. The last image
// stays visible until the new decoder supplies frame one.
export function FramePlayer({ source, style, label, portraitRatio, playing, ...props }: Props) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const image = useSharedValue<SkImage | null>(null);

  // Match the system image's 60% horizontal anchor in the two solo portraits.
  const width = portraitRatio ? Math.max(size.width, size.height * portraitRatio) : size.width;
  return <View style={style} accessible={!!label} accessibilityLabel={label}
    onLayout={({ nativeEvent: { layout } }) => setSize(layout)}>
    <Canvas style={StyleSheet.absoluteFill}>
      <Image image={image} x={(size.width - width) * 0.6} y={0} width={width} height={size.height}
        fit={portraitRatio ? 'cover' : 'contain'} />
    </Canvas>
    <FrameSource key={source} {...props} source={source} image={image}
      playing={playing && size.width > 0 && size.height > 0} />
  </View>;
}

type SourceProps = Omit<Props, 'style' | 'label' | 'portraitRatio'> & {
  image: SharedValue<SkImage | null>;
};

// Only replace the encoded data on a source change. Replaying a clip
// replaces its decoder, keeping both the canvas and the last drawing alive.
function FrameSource({ source, playing, replayKey, ...props }: SourceProps) {
  const [data, setData] = useState<SkData | null>(null);
  const { onError } = props;

  useEffect(() => {
    let cancelled = false;
    const uri = NativeImage.resolveAssetSource(source)?.uri;
    if (!uri) return onError();
    Skia.Data.fromURI(uri).then(bytes => {
      if (!cancelled) setData(bytes);
    }).catch(() => { if (!cancelled) onError(); });
    return () => { cancelled = true; };
  }, [source, onError]);

  return playing && data ? <Playback key={replayKey} {...props} data={data} /> : null;
}

type PlaybackProps = Omit<SourceProps, 'source' | 'playing' | 'replayKey'> & { data: SkData };

function Playback({ data, image, times, clock, followUp, onFirstFrame, onFollowUp, onEnd, onError }: PlaybackProps) {
  const index = useSharedValue(-1);
  const count = times.length - 1;
  const decoder = useMemo(() => Skia.AnimatedImage.MakeAnimatedImageFromEncoded(data), [data]);
  const valid = decoder?.getFrameCount() === count;
  useEffect(() => {
    if (!valid) onError();
  }, [valid, onError]);

  useFrameCallback(({ timeSincePreviousFrame }) => {
    const current = index.get();
    if (!decoder || current >= count) return;
    const before = clock.get();
    const boundary = times[current + 1];
    const elapsed = current < 0 ? 0 : advancePlayback(before, timeSincePreviousFrame ?? 0, boundary);
    if (elapsed >= boundary) {
      const next = current + 1;
      index.set(next);
      if (next === count) {
        clock.set(boundary);
        scheduleOnRN(onEnd);
        return;
      }
      // Skia already decoded the first frame when it opened the WebP.
      // On single-play files Skia can report -1 as it delivers the final
      // image. Hold that image for its authored exposure before enabling replay.
      const finished = current >= 0 && decoder.decodeNextFrame() < 0;
      const frame = finished && next < count - 1 ? null : decoder.getCurrentFrame();
      if (!frame) {
        index.set(count);
        scheduleOnRN(onError);
        return;
      }
      const previous = image.get();
      image.set(frame);
      previous?.dispose();
      if (next === 0 && onFirstFrame) scheduleOnRN(onFirstFrame);
      if (next + 1 === followUp && onFollowUp) scheduleOnRN(onFollowUp);
    }
    clock.set(elapsed);
  }, valid);

  return null;
}
