import { DecorationSpriteImage } from '@/components/pet/DecorationSpriteImage';
import { getDecorationStorePreviewSize, getDecorationStorePreviewWallFlipped, type CatDecorationId } from '@/constants/cat-decorations';
import { moderateScale } from '@/utils/scale';
import { useTranslation } from 'react-i18next';
import { InventoryCard, type InventoryProps } from './StoreCard';

export function DecorationStoreCard({ decorationId, ...props }: InventoryProps & { decorationId: CatDecorationId }) {
  const { t } = useTranslation();
  return <InventoryCard {...props} kind="Decoration" name={t(`store.decorationName.${decorationId}`)}>
    <DecorationSpriteImage still decorationId={decorationId} size={moderateScale(getDecorationStorePreviewSize(decorationId))}
      flipHorizontal={getDecorationStorePreviewWallFlipped(decorationId)} />
  </InventoryCard>;
}
