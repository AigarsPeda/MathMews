import { DiagramIcon } from './kit/DiagramIcon';
import { Coin } from './art/details';
import { Note } from './art/instruments';
import { HelpProofContext } from './kit/HelpProofContext';
import { memo, useContext, type ComponentProps } from 'react';
import { useProofCanvasSize } from './everyday/PaintedModel';

export function MoneyDiagramIcon(props: ComponentProps<typeof DiagramIcon>) {
  const size = useProofCanvasSize(props.size > 0);
  return <DiagramIcon {...props} onSize={size} />;
}

export const MoneyCoin = memo(function MoneyCoin({ value, label }: { value: number; label?: string }) {
  const help = useContext(HelpProofContext);
  return <Coin value={value} label={label} size={help ? 72 : 36} />;
});

/** The same paper and coin shapes appear on answer buttons and in the money to add. */
export function MoneyPiece({ cents, label }: { cents: number; label: string }) {
  if (cents < 500) return <MoneyCoin value={cents} label={label} />;
  return <Note label={label} />;
}
