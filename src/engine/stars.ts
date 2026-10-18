/**
 * Nearby and naked-eye stars (HYG v4.1) and IAU constellations (Stellarium lines).
 * Positions are heliocentric, ecliptic J2000, in parsecs (proper motion ignored:
 * at these timescales it moves even Barnard's Star by ~0.3° per century).
 */
export const PC_AU = 206_264.806;
export const LY_AU = 63_241.077;
export const PC_LY = 3.261_563_8;

export type StarCatalog = {
  count: number;
  /** x, y, z (pc), mag, absmag, ci — 6 per star, sorted by brightness. */
  data: Float32Array;
  hip: number[];
  name: string[];
  designation: string[];
  con: string[];
  spect: string[];
};

export type Constellation = {
  abbr: string;
  name: string;
  genitive: string;
  english: string;
  /** Pairs of star indices. */
  segs: number[];
  stars: number[];
};

type RawStars = { data: number[]; hip: number[]; name: string[]; designation: string[]; con: string[]; spect: string[] };

export function buildStarCatalog(raw: RawStars): StarCatalog {
  return {
    count: raw.hip.length,
    data: new Float32Array(raw.data),
    hip: raw.hip,
    name: raw.name,
    designation: raw.designation,
    con: raw.con,
    spect: raw.spect,
  };
}

let stars: StarCatalog | null = null;
let constellations: Constellation[] = [];
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const getStars = () => stars;
export const getConstellations = () => constellations;
export function onStars(fn: () => void): () => void {
  if (stars) fn();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadStars(base = import.meta.env?.BASE_URL ?? '/'): Promise<void> {
  if (loading) return loading;
  loading = Promise.all([
    fetch(`${base}data/stars.json`).then((r) => r.json()),
    fetch(`${base}data/constellations.json`).then((r) => r.json()),
  ]).then(([s, c]) => {
    stars = buildStarCatalog(s);
    constellations = c.constellations;
    listeners.forEach((l) => l());
  });
  return loading;
}

/** Position of star k in AU (heliocentric ecliptic). */
export function starPositionAU(cat: StarCatalog, k: number) {
  const o = k * 6;
  return { x: cat.data[o] * PC_AU, y: cat.data[o + 1] * PC_AU, z: cat.data[o + 2] * PC_AU };
}

export function starDistancePc(cat: StarCatalog, k: number): number {
  const o = k * 6;
  return Math.hypot(cat.data[o], cat.data[o + 1], cat.data[o + 2]);
}

/** Apparent magnitude seen from a distance d (pc): m = M + 5·log10(d) − 5. */
export function apparentMagnitude(absMag: number, distPc: number): number {
  return absMag + 5 * Math.log10(Math.max(distPc, 1e-9)) - 5;
}

/** Approximate star colour from the B−V index (Ballesteros' formula → blackbody → sRGB). */
export function bvToRgb(bv: number): [number, number, number] {
  const b = Math.min(2, Math.max(-0.4, bv));
  const T = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  // Tanner Helland's blackbody approximation.
  const t = T / 100;
  let r: number, g: number, bl: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    bl = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    bl = 255;
  }
  const c = (v: number) => Math.min(1, Math.max(0, v / 255));
  return [c(r), c(g), c(bl)];
}

export function starLabel(cat: StarCatalog, k: number): string {
  return cat.name[k] || cat.designation[k];
}
