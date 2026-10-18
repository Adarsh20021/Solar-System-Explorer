import { useSyncExternalStore } from 'react';
import type { MotionMode } from '../engine/motion';
import type { ScaleMode } from '../engine/scale';

/**
 * A target is anything you can select, fly to or measure. Keys:
 *   body:<id>  catalogue body (sun, planets, moons, dwarfs)
 *   sc:<id>    spacecraft
 *   sb:<index> small body (asteroid / comet) in the SBDB catalogue
 *   star:<index> star in the HYG catalogue
 *   con:<abbr> constellation (selection only; fly-to points the camera at it)
 */
export type TargetKey = string;

export type Layers = {
  orbits: boolean;
  labels: boolean;
  moons: boolean;
  asteroids: boolean;
  comets: boolean;
  stars: boolean;
  constellations: boolean;
  spacecraft: boolean;
  milkyWay: boolean;
  bloom: boolean;
  nightLights: boolean;
};

export type AppState = {
  mode: MotionMode;
  trailYears: Record<MotionMode, number>;
  scale: ScaleMode;
  layers: Layers;
  selected: TargetKey | null;
  focus: TargetKey;
  nav: 'orbit' | 'free';
  /** Distance tool: two endpoints. */
  measure: { open: boolean; a: TargetKey | null; b: TargetKey | null; picking: 'a' | 'b' | null };
  helpOpen: boolean;
  tourStep: number | null;
  /** Bumped to ask the camera to fly to `focus`. */
  flightId: number;
  announce: string;
};

const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

let state: AppState = {
  mode: 'local',
  trailYears: { rest: 1, local: 6, galactic: 0.5 },
  scale: 'compressed',
  layers: {
    orbits: false,
    labels: true,
    moons: true,
    asteroids: true,
    comets: true,
    stars: true,
    constellations: false,
    spacecraft: true,
    milkyWay: true,
    bloom: !coarse,
    nightLights: true,
  },
  selected: null,
  focus: 'body:sun',
  nav: 'orbit',
  measure: { open: false, a: null, b: null, picking: null },
  helpOpen: false,
  tourStep: null,
  flightId: 0,
  announce: '',
};

const listeners = new Set<() => void>();

export const store = {
  get: () => state,
  set(patch: Partial<AppState>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  setLayer<K extends keyof Layers>(k: K, v: Layers[K]) {
    store.set({ layers: { ...state.layers, [k]: v } });
  },
  setMode(mode: MotionMode) {
    store.set({ mode, layers: { ...state.layers, orbits: mode === 'rest' } });
  },
  setTrailYears(years: number) {
    store.set({ trailYears: { ...state.trailYears, [state.mode]: years } });
  },
  select(key: TargetKey | null) {
    const m = state.measure;
    if (key && m.picking) {
      store.set({ measure: { ...m, [m.picking]: key, picking: m.picking === 'a' && !m.b ? 'b' : null }, selected: key });
      return;
    }
    store.set({ selected: key });
  },
  /** Select and fly the camera to a target. */
  flyTo(key: TargetKey) {
    store.set({ selected: key, focus: key, nav: 'orbit', flightId: state.flightId + 1 });
  },
};

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(state));
}
