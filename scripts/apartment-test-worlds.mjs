// Use the game's wall cuts, furniture offsets and cat scale in every apartment replay.
const packs = {
  bedroom: 'suiteBedroom', kidsRoom: 'suiteKids', bathroom: 'suiteBath', office: 'suiteOffice',
  diningRoom: 'suiteChristmas', kitchen: 'suiteKitchen', livingRoom: 'suiteLiving',
};

export function apartmentTestRoom(load, frame, id, layout) {
  const { PLAN_ROOMS } = load('@/constants/apartment-layout');
  const { roomCatSize } = load('@/constants/room-scale');
  const { onlyWall, backWallEnd, leftWindowEnd, windowSides } = PLAN_ROOMS.find(room => room.id === id);
  const room = layout ? layout(id) : load('@/utils/room-pack').createPackLayout(packs[id], frame, id);
  return { ...frame, onlyWall, backWallEnd, leftWindowEnd, windowSides,
    petSize: roomCatSize(frame.width), homeOffset: room.roomPetOffset, bedId: room.bedId, bedOffset: room.roomBedOffset,
    bedScale: room.bedScale, bedRotationDegrees: room.bedRotationDegrees, layerOrder: room.roomLayerOrder,
    decorations: room.placedDecorations, toys: room.placedToys };
}

export function apartmentTestWorlds(load, frame, layout) {
  const { PLAN_ROOMS } = load('@/constants/apartment-layout');
  const { visibleHome } = load('@/utils/apartment-world');
  const { buildNativeRoomWorld } = load('@/utils/native-room-world');
  return Object.fromEntries(PLAN_ROOMS.map(({ id }) =>
    [id, visibleHome(buildNativeRoomWorld(apartmentTestRoom(load, frame, id, layout)))]));
}
