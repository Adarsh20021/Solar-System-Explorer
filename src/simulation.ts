import { SimClock } from './engine/clock';

/**
 * The single simulation clock for the app. It lives outside React on purpose:
 * the scene reads `clock.jd` each frame, the UI subscribes to state changes,
 * and neither drives the other.
 */
// Starts paused at the current real-world instant; press play (or Space) to run.
export const clock = new SimClock({ rate: 1, paused: true });

if (import.meta.env.DEV) {
  (window as unknown as { clock: SimClock }).clock = clock;
}
