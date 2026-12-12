import { getCatRoomSource, type CatRoomId } from '@/constants/cat-rooms';
import { useTranslation } from 'react-i18next';
import { EquipCard, type EquipProps } from './StoreCard';

export function RoomStoreCard({ roomId, ...props }: EquipProps & { roomId: CatRoomId }) {
  const { t } = useTranslation();
  return <EquipCard {...props} kind="Room" source={getCatRoomSource(roomId)}
    name={t(`store.roomStyles.${roomId}.name`)} description={t(`store.roomStyles.${roomId}.description`)} />;
}
