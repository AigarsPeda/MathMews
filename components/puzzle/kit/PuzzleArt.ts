import { createContext, useContext, type ComponentType } from 'react';
import type { SkPath } from '@shopify/react-native-skia';
import type { DecimalMatProps } from '../place-value/DecimalPlaceMat';
import type { RevealBeats } from './useRevealBeats';
import { PlainSlice } from '../art/objects';

// Only the story-specific parts change between questions, including within a level.
export type PuzzleArt = {
  chocolate?: boolean;
  portionGlass?: boolean;
  remainingFood?: 'remainingPizza' | 'remainingCake' | 'remainingChocolate';
  SplitTenth?: ComponentType<DecimalMatProps>;
  equalGroups?: {
    question: 'sameBooks' | 'sameLeaves';
    Picture: ComponentType<{ statement: string; beats?: RevealBeats }>;
  };
  Slice: ComponentType<{ path: SkPath; size: number; filled: boolean; index: number; parts: number }>;
};

export const PuzzleArtContext = createContext<PuzzleArt>({ Slice: PlainSlice });
export function usePuzzleArt() {
  return useContext(PuzzleArtContext);
}
