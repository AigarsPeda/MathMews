/** Where the native camera really paints a stored trail point. Independent of
 * trailLens, so tests don't compare a marker with its own projection. */
export function createSurfacePixel(load) {
  const { apartmentGroundY, configureRoomCamera, ROOM_CAMERA_DISTANCE } = load('@/utils/native-room-camera');
  const { APARTMENT_ORIGIN, apartmentOffset, roomOffset } = load('@/utils/apartment-world');
  const { FLOOR_Y, unprojectFloor } = load('@/utils/native-room-geometry');
  // `frame` is what the renderer receives, relative to the apartment origin.
  function project(p, room, frame, width, height) {
    const [ox, , oz] = apartmentOffset(room);
    const y = p.surfaceY ?? FLOOR_Y;
    const [x, , z] = unprojectFloor(p, y, width);
    let eye, aim, fov;
    configureRoomCamera({ setProjection(angle) { fov = angle; }, lookAt(from, to) { eye = from; aim = to; } },
      width / height, frame, width, apartmentGroundY(width, height, frame.scale), undefined, frame.topDown ? 1 : 0);
    const sin = (eye[1] - aim[1]) / ROOM_CAMERA_DISTANCE;
    const cos = (eye[0] - aim[0]) * Math.SQRT2 / ROOM_CAMERA_DISTANCE;
    const dx = x + ox - eye[0], dy = y - eye[1], dz = z + oz - eye[2];
    const along = (dx + dz) * Math.SQRT1_2, depth = -along * cos - dy * sin;
    const scale = height / (2 * depth * Math.tan(fov * Math.PI / 360));
    return { x: width / 2 + (dx - dz) * Math.SQRT1_2 * scale, y: height / 2 + (along * sin - dy * cos) * scale };
  }
  const nativeFrame = (lens, focus) => {
    const shift = roomOffset(APARTMENT_ORIGIN, focus, lens.width);
    return { x: lens.x + shift.x * lens.zoom, y: lens.y + shift.y * lens.zoom, scale: lens.zoom, topDown: lens.topDown };
  };
  return { project, nativeFrame };
}
