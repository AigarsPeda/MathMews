import { useTranslation } from 'react-i18next';
import type { Puzzle, QuantityTaskModel } from '@/types/puzzle';
import { CountingBoard } from './CountingBoard';
import { ShareProof } from './counting/ShareProof';
import { SharingTable } from './counting/SharingTable';

export function QuantityTaskScene({ model, story, disabled, showExpression = true, selectedGroups, onSolutionShown, solved = !!onSolutionShown, initialDistribution, onDistributionChange }: {
  model: QuantityTaskModel; story?: Pick<Puzzle, 'helpTemplate' | 'id'>; disabled: boolean; showExpression?: boolean; selectedGroups?: number; solved?: boolean;
  initialDistribution?: readonly number[]; onSolutionShown?: () => void; onDistributionChange?: (locations: number[]) => void;
}) {
  const { t } = useTranslation();
  if (model.kind === 'share' && solved) return <ShareProof {...model} {...{selectedGroups, onSolutionShown}} initialLocations={initialDistribution} />;
  if (model.kind === 'share') return <SharingTable selectedGroups={selectedGroups} key={model.items + '-' + model.groups}
    initialLocations={initialDistribution} object={model.object} items={model.items} groups={model.groups} disabled={disabled} onDistributionChange={onDistributionChange} />;
  // The sticker-counting story shares the area help template but uses separate pieces.
  const tiled = story?.helpTemplate === 'geometry_area' && story.id !== 'v2-hard-measurement-lesson-1-boss-2';
  const description = model.kind === 'array' ? t('objectScenes.arrayReady', {
    rows: model.rows, columns: model.columns, objects: model.object ? t('taskObjects.' + model.object) : t('countingScene.objects'),
  }) : '';
  return <CountingBoard key={solved ? 'solution' : 'practice'} model={model} tiled={tiled} running={solved} solved={solved}
    interactive={!disabled && !solved} showExpression={showExpression} selectedGroups={selectedGroups}
    description={description} onSolutionShown={onSolutionShown} />;
}
