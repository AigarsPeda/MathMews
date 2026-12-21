import { useMemo, useReducer, useRef, useState } from 'react';
import type { GestureResponderEvent, NativeTouchEvent } from 'react-native';
import { dragTarget, floor, frame, home, overhead, pick, pinch, reveal, zoomCamera, type Camera, type Frame, type Point, type Size } from './camera';
import { edit, initial, preview, type Action, type Preview } from './editor';
import { clamp, MAX, MIN, type Item } from './furniture';

type Gesture = {
  start: Point; camera: Camera; frame: Frame; hit?: Item;
  pinch?: ReturnType<typeof pinch>; moved?: boolean; move?: Preview;
};
const point = (touch: NativeTouchEvent) => ({ x: touch.locationX, y: touch.locationY });

const start = { state: initial, camera: home };
export function useGestures(size: Size) {
  const [{ state, camera }, dispatch] = useReducer((previous: typeof start, action: Action | { type: 'camera'; camera: Camera }) => {
    if (action.type === 'camera') return { ...previous, camera: action.camera };
    const state = edit(previous.state, action);
    const added = state.items.length > previous.state.items.length && state.items.find(item => item.id === state.selected);
    const camera = action.type === 'reset' ? home : previous.camera;
    return { state, camera: added ? reveal(camera, size, added) : camera };
  }, start);
  const setCamera = (camera: Camera) => dispatch({ type: 'camera', camera });
  const lens = useMemo(() => frame(size, camera), [size, camera]);
  const [move, setMove] = useState<Preview>();
  const gesture = useRef<Gesture | undefined>(undefined);

  function cancel() {
    gesture.current = undefined;
    setMove(undefined);
  }
  function begin({ nativeEvent }: GestureResponderEvent) {
    const start = point(nativeEvent);
    const hit = pick(state.items, lens, start);
    gesture.current = { start, camera, frame: lens, hit };
    if (hit) dispatch({ type: 'select', id: hit.id });
  }
  function update({ nativeEvent: { touches } }: GestureResponderEvent) {
    const g = gesture.current;
    if (!g || !touches.length) return;
    const finger = point(touches[0]);
    if (touches.length >= 2) {
      const pair = pinch(finger, point(touches[1]));
      if (!g.pinch) {
        g.pinch = pair;
        g.camera = camera;
        g.move = undefined;
        setMove(undefined);
      } else setCamera(zoomCamera(g.camera, size, g.pinch, pair));
      return;
    }
    // A pinch owns the gesture until both fingers lift. Never drop a half-dragged item.
    if (g.pinch) return;
    const dx = finger.x - g.start.x, dy = finger.y - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) < 5) return;
    g.moved = true;
    if (g.hit) {
      const target = dragTarget(state.items, g.frame, g.hit, g.start, finger);
      // Rebuild every frame from the committed room, never from a displaced preview.
      g.move = preview(state.items, g.hit, target, g.hit.turn, g.move?.push);
      setMove(g.move);
    } else {
      const yaw = g.camera.yaw - dx * .009;
      const pitch = g.camera.pitch === overhead.pitch ? overhead.pitch : clamp(g.camera.pitch + dy * .006, .32, 1.36);
      setCamera({ ...g.camera, yaw, pitch });
    }
  }
  function finish() {
    const g = gesture.current;
    cancel();
    if (!g || g.pinch) return;
    if (g.move) dispatch({ type: 'drop', preview: g.move });
    else if (!g.hit && !g.moved) {
      const target = floor(g.frame, g.start);
      const selected = state.items.find(item => item.id === state.selected);
      if (selected && target.x >= MIN && target.x <= MAX && target.z >= MIN && target.z <= MAX) {
        dispatch({ type: 'drop', preview: preview(state.items, selected, target) });
      } else dispatch({ type: 'select' });
    }
  }

  const top = camera.pitch === overhead.pitch;
  return { state, dispatch, lens, move, top, toggleView: () => setCamera(top ? home : overhead),
    handlers: { onStartShouldSetResponder: () => true, onResponderGrant: begin,
      onResponderStart: (event: GestureResponderEvent) => { if (event.nativeEvent.touches.length > 1) update(event); },
      onResponderMove: update,
      onResponderRelease: finish, onResponderTerminate: cancel, onResponderTerminationRequest: () => false } };
}
