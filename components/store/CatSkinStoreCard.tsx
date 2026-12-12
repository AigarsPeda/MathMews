import { CAT_SKIN_PREVIEWS, type CatSkinId } from '@/constants/cat-skins';
import { useTranslation } from 'react-i18next';
import { EquipCard, type EquipProps } from './StoreCard';

export function CatSkinStoreCard({ skinId, ...props }: EquipProps & { skinId: CatSkinId }) {
  const { t } = useTranslation();
  return <EquipCard {...props} kind="Skin" name={t(`store.skinName.${skinId}`)}
    source={CAT_SKIN_PREVIEWS[skinId]} />;
}
