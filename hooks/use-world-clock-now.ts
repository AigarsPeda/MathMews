import { useCallback, useState, useSyncExternalStore } from 'react';
import { useAnimationActivity } from '@/hooks/use-animation-activity';

// All windows, walls and room lights must sample the same instant, even
// when their assets become ready on different frames.
type Tick = (now: number) => void;
const clocks = new Map<number, { now: number; listeners: Set<Tick>; timer: ReturnType<typeof setInterval> }>();
function subscribeClock(interval: number, update: Tick) {
  let clock = clocks.get(interval);
  if (!clock) {
    const listeners = new Set<Tick>();
    const timer = setInterval(() => {
      const current = clocks.get(interval);
      if (!current) return;
      current.now = Date.now();
      for (const listener of listeners) listener(current.now);
    }, interval);
    clock = { now: Date.now(), listeners, timer };
    clocks.set(interval, clock);
  }
  clock.listeners.add(update);
  update(clock.now);
  return () => {
    clock.listeners.delete(update);
    if (!clock.listeners.size) {
      clearInterval(clock.timer);
      clocks.delete(interval);
    }
  };
}

/** Poll only while the app is active. Reading a clock never writes the game save. */
export function useWorldClockNow(intervalMs = 1000, enabled = true) {
  const { active } = useAnimationActivity();
  const running = active && enabled;
  const [clock] = useState(() => {
    let now = Date.now();
    return {
      getSnapshot: () => now,
      subscribe(notify: () => void, interval: number) {
        return subscribeClock(interval, instant => {
          now = instant;
          notify();
        });
      },
    };
  });
  const subscribe = useCallback((notify: () => void) => {
    if (!running) return () => {};
    return clock.subscribe(notify, intervalMs);
  }, [clock, running, intervalMs]);
  return useSyncExternalStore(subscribe, clock.getSnapshot, clock.getSnapshot);
}
