import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAnimationActivity } from '@/hooks/use-animation-activity';

/** A stalled loader must release startup/room-transition holds too. */
export function SceneLoadGuard({ ready, children, stage }: { ready: boolean; children: ReactNode; stage?: number }) {
  const [expiredWindow, setExpiredWindow] = useState<object>();
  const { active } = useAnimationActivity();
  // Each foreground visit gets its own deadline. A stale timer cannot fail a resumed scene.
  // Preparing an entire apartment can span multiple deadlines. Each
  // completed loading phase gets a fresh stall timer, ordinary renders do not.
  const loadingWindow = useMemo(() => ({ active, stage }), [active, stage]);
  useEffect(() => {
    if (ready || !active) return;
    const timer = setTimeout(() => setExpiredWindow(loadingWindow), 20000);
    return () => clearTimeout(timer);
  }, [active, loadingWindow, ready]);
  if (active && expiredWindow === loadingWindow && !ready) throw new Error('The 3D scene made no loading progress for 20 seconds');
  return children;
}
