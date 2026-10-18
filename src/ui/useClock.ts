import { useEffect, useState, useSyncExternalStore } from 'react';
import { clock } from '../simulation';
import type { ClockState } from '../engine/clock';

let cached: ClockState = clock.state;
clock.subscribe((s) => (cached = s));

/** Re-renders when the clock's rate or pause state changes. */
export function useClockState(): ClockState {
  return useSyncExternalStore(
    (cb) => clock.subscribe(cb),
    () => cached,
  );
}

/** The simulation JD, sampled at `hz` for display (not for rendering). */
export function useSimJd(hz = 15): number {
  const [jd, setJd] = useState(() => clock.jd);
  useEffect(() => {
    const id = window.setInterval(() => setJd(clock.jd), 1000 / hz);
    const off = clock.subscribe(() => setJd(clock.jd));
    return () => {
      window.clearInterval(id);
      off();
    };
  }, [hz]);
  return jd;
}
