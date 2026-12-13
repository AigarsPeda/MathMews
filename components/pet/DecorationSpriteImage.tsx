import { FurnitureFinish } from '@/components/pet/FurnitureFinish';
import type { FurnitureColor } from '@/utils/furniture-color';
import { View } from 'react-native';
import { AnimatedStripSprite } from "@/components/pet/AnimatedStripSprite";
import {
  getDecorationCatalogEntry,
  isAnimatedDecorationEntry,
  isImageDecorationEntry,
  type CatDecorationId,
} from "@/constants/cat-decorations";
import { Image } from "expo-image";

type DecorationSpriteImageProps = {
  decorationId: CatDecorationId;
  size: number;
  still?: boolean;
  color?: FurnitureColor;
  flipHorizontal?: boolean;
};

export function DecorationSpriteImage(props: DecorationSpriteImageProps) {
  const { color, still, size, decorationId, flipHorizontal } = props;
  if (!color || !still) return <Sprite {...props}/>;
  return <View style={{ width: size, height: size }}>
    <Sprite {...props}/>
    <FurnitureFinish model={decorationId} size={size} color={color} flipped={flipHorizontal}/>
  </View>;
}

function Sprite({ decorationId, size, still = false, flipHorizontal = false }: DecorationSpriteImageProps) {
  const entry = getDecorationCatalogEntry(decorationId);
  if (!entry) {
    return null;
  }

  if (isAnimatedDecorationEntry(entry)) {
    return (
      <AnimatedStripSprite
        still={still}
        source={entry.source}
        sheetWidth={entry.sheetWidth}
        sheetHeight={entry.sheetHeight}
        frameWidth={entry.frameWidth}
        frameHeight={entry.frameHeight}
        frameCount={entry.frameCount}
        fps={entry.fps}
        size={size}
        flipHorizontal={flipHorizontal}
      />
    );
  }

  if (isImageDecorationEntry(entry)) {
    const imageStyle = flipHorizontal
      ? { width: size, height: size, transform: [{ scaleX: -1 as const }] }
      : { width: size, height: size };

    return (
      <Image
        source={entry.source}
        style={imageStyle}
        contentFit="contain" cachePolicy="memory-disk"
        accessibilityIgnoresInvertColors
      />
    );
  }

  return null;
}
