import { ToySpriteImage } from '@/components/pet/ToySpriteImage';
import { getToyStorePreviewSize, type CatToyId } from '@/constants/cat-toys';
import { moderateScale } from '@/utils/scale';
import { useTranslation } from 'react-i18next';
import { InventoryCard, type InventoryProps } from './StoreCard';

export function ToyStoreCard({ toyId, ...props }: InventoryProps & { toyId: CatToyId }) {
  const { t } = useTranslation();
  return <InventoryCard {...props} kind="Toy" name={t(`store.toyName.${toyId}`)}>
    <ToySpriteImage still toyId={toyId} size={moderateScale(getToyStorePreviewSize(toyId))} />
  </InventoryCard>;
}
