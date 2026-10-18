import { clock } from '../simulation';
import { jdTTToDate, unixMsToJdUtc, utcToTT } from '../engine/time';
import { store } from './appStore';
import type { MotionMode } from '../engine/motion';

/**
 * Shareable URLs: #focus=body:mars&sel=body:phobos&t=2026-10-18T12:00:00Z&scale=true&sun=local&rate=86400
 * Parsed once on load; `shareUrl()` builds one from the current state.
 */
export function applyUrlState(hash = window.location.hash): void {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!p.toString()) return;
  const t = p.get('t');
  if (t) {
    const ms = Date.parse(t);
    if (!Number.isNaN(ms)) clock.setJd(utcToTT(unixMsToJdUtc(ms)));
  }
  const rate = Number(p.get('rate'));
  if (Number.isFinite(rate) && p.has('rate')) clock.setRate(rate);
  if (p.get('paused') === '1') clock.pause();
  const scale = p.get('scale');
  if (scale === 'true' || scale === 'compressed') store.set({ scale });
  const sun = p.get('sun') as MotionMode | null;
  if (sun === 'rest' || sun === 'local' || sun === 'galactic') store.setMode(sun);
  const focus = p.get('focus');
  if (focus) store.flyTo(focus);
  const sel = p.get('sel');
  if (sel) store.select(sel);
}

export function shareUrl(): string {
  const s = store.get();
  const p = new URLSearchParams();
  p.set('focus', s.focus);
  if (s.selected && s.selected !== s.focus) p.set('sel', s.selected);
  p.set('t', jdTTToDate(clock.jd).toISOString().replace(/\.\d+Z$/, 'Z'));
  if (clock.paused) p.set('paused', '1');
  else p.set('rate', String(Math.round(clock.rate)));
  if (s.scale !== 'compressed') p.set('scale', s.scale);
  if (s.mode !== 'rest') p.set('sun', s.mode);
  return `${window.location.origin}${window.location.pathname}#${p.toString()}`;
}
