import { useSyncExternalStore } from 'react';

type RoomViewport = { width: number; height: number };

// All four rooms share the same frame. Keep the last measurement while the
// home screen is detached behind the store, without retaining any game data.
let viewport: RoomViewport | undefined;
const listeners = new Set<() => void>();

export function measureHomeRoom(width: number, height: number) {
  if (width <= 0 || height <= 0 || (viewport?.width === width && viewport.height === height)) return;
  viewport = { width, height };
  listeners.forEach(notify => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}

const getViewport = () => viewport;

export function useHomeRoomViewport() {
  return useSyncExternalStore(subscribe, getViewport, getViewport);
}
