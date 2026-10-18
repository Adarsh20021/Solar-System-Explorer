import { solveKepler } from './kepler';
import { meanMotionAU } from './elements';
import type { Vec3 } from './orbits';

/**
 * Asteroids, TNOs and comets from the JPL Small-Body Database (public/data/smallbodies.json).
 * Elements are stored flat: [a, e, i, Ω, ω, M, epoch] per object.
 */
export type SmallBodyClass =
  | 'MBA' | 'IMB' | 'OMB' | 'TJN' | 'CEN' | 'TNO' | 'APO' | 'ATE' | 'AMO' | 'MCA' | 'AST' | 'HYA'
  | 'JFc' | 'JFC' | 'HTC' | 'ETc' | 'CTc' | 'COM' | 'PAR' | 'HYP';

export type SmallBodyCatalog = {
  count: number;
  asteroidCount: number;
  names: string[];
  cls: string[];
  diameterKm: (number | null)[];
  H: (number | null)[];
  /** Flat elements, 7 per body. */
  el: Float64Array;
  /** Mean motion, deg/day. */
  n: Float64Array;
};

export const CLASS_INFO: Record<string, { label: string; color: string }> = {
  MBA: { label: 'Main-belt asteroid', color: '#b9a891' },
  IMB: { label: 'Inner main-belt asteroid', color: '#b9a891' },
  OMB: { label: 'Outer main-belt asteroid', color: '#a8a091' },
  MCA: { label: 'Mars-crossing asteroid', color: '#d18f6a' },
  AMO: { label: 'Amor near-Earth asteroid', color: '#ff9a7a' },
  APO: { label: 'Apollo near-Earth asteroid', color: '#ff7a7a' },
  ATE: { label: 'Aten near-Earth asteroid', color: '#ff7a7a' },
  TJN: { label: 'Jupiter Trojan', color: '#d8c27a' },
  CEN: { label: 'Centaur', color: '#9fc1a8' },
  TNO: { label: 'Trans-Neptunian object', color: '#8fa9d8' },
  HYA: { label: 'Hyperbolic asteroid', color: '#ffffff' },
  AST: { label: 'Asteroid', color: '#b9a891' },
  JFc: { label: 'Jupiter-family comet', color: '#9ff0ff' },
  JFC: { label: 'Jupiter-family comet', color: '#9ff0ff' },
  HTC: { label: 'Halley-type comet', color: '#b8f5ff' },
  ETc: { label: 'Encke-type comet', color: '#9ff0ff' },
  CTc: { label: 'Chiron-type comet', color: '#9ff0ff' },
  COM: { label: 'Comet', color: '#9ff0ff' },
  PAR: { label: 'Long-period comet', color: '#c9f7ff' },
  HYP: { label: 'Hyperbolic comet', color: '#c9f7ff' },
};

type RawCatalog = {
  asteroids: { name: string[]; cls: string[]; H: (number | null)[]; diam: (number | null)[]; el: number[] };
  comets: { name: string[]; cls: string[]; diam: (number | null)[]; el: number[] };
};

export function buildCatalog(raw: RawCatalog): SmallBodyCatalog {
  const a = raw.asteroids;
  const c = raw.comets;
  const count = a.name.length + c.name.length;
  const el = new Float64Array(count * 7);
  el.set(a.el, 0);
  el.set(c.el, a.name.length * 7);
  const n = new Float64Array(count);
  for (let k = 0; k < count; k++) n[k] = meanMotionAU(el[k * 7]);
  return {
    count,
    asteroidCount: a.name.length,
    names: [...a.name, ...c.name],
    cls: [...a.cls, ...c.cls],
    diameterKm: [...a.diam, ...c.diam],
    H: [...a.H, ...c.name.map(() => null)],
    el,
    n,
  };
}

let catalog: SmallBodyCatalog | null = null;
let loading: Promise<SmallBodyCatalog> | null = null;
const listeners = new Set<(c: SmallBodyCatalog) => void>();

export function getCatalog(): SmallBodyCatalog | null {
  return catalog;
}

export function onCatalog(fn: (c: SmallBodyCatalog) => void): () => void {
  if (catalog) fn(catalog);
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadCatalog(url = `${import.meta.env?.BASE_URL ?? '/'}data/smallbodies.json`): Promise<SmallBodyCatalog> {
  if (loading) return loading;
  loading = fetch(url)
    .then((r) => r.json())
    .then((raw: RawCatalog) => {
      catalog = buildCatalog(raw);
      listeners.forEach((l) => l(catalog!));
      return catalog;
    });
  return loading;
}

const DEG = Math.PI / 180;

/** Heliocentric ecliptic position (AU) of catalogue object k at JD. */
export function smallBodyPosition(cat: SmallBodyCatalog, k: number, jd: number, out: Vec3): Vec3 {
  const o = k * 7;
  const a = cat.el[o];
  const e = cat.el[o + 1];
  const inc = cat.el[o + 2] * DEG;
  const node = cat.el[o + 3] * DEG;
  const w = cat.el[o + 4] * DEG;
  const M = (cat.el[o + 5] + cat.n[k] * (jd - cat.el[o + 6])) * DEG;
  const E = solveKepler(M, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(node), sO = Math.sin(node), ci = Math.cos(inc), si = Math.sin(inc);
  out.x = (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp;
  out.y = (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp;
  out.z = sw * si * xp + cw * si * yp;
  return out;
}

export function isComet(cat: SmallBodyCatalog, k: number): boolean {
  return k >= cat.asteroidCount;
}

export function findByName(cat: SmallBodyCatalog, name: string): number {
  return cat.names.indexOf(name);
}

/** Orbit period in years. */
export function periodYears(cat: SmallBodyCatalog, k: number): number {
  return 360 / cat.n[k] / 365.25;
}
