import { getCatBedSource, type CatBedId } from '@/constants/cat-beds';
import { useTranslation } from 'react-i18next';
import { EquipCard, type EquipProps } from './StoreCard';

export function BedStoreCard({ bedId, ...props }: EquipProps & { bedId: CatBedId; onRemove: () => void }) {
  const { t } = useTranslation();
  return <EquipCard {...props} kind="Bed" name={t(`store.bedName.${bedId}`)}
    source={getCatBedSource(bedId)} />;
}
