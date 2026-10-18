/**
 * Lazy loader for the high-precision theories from `astronomia` (MIT):
 *  - VSOP87B (Bretagnon & Francou 1988): heliocentric planets, J2000 ecliptic.
 *  - ELP/MPP02 (Chapront & Francou 2003, DE405 fit): geocentric Moon, J2000 ecliptic.
 *  - Meeus, Astronomical Algorithms ch. 37: Pluto, valid 1885–2099.
 * The data is ~2.5 MB of JS, so it loads after first paint; until then the
 * engine falls back to JPL Keplerian elements and mean lunar elements.
 */
import type { Vec3 } from './orbits';

type Coord = { lon: number; lat: number; range: number };
type VsopPlanet = { position2000(jde: number): Coord };
type ElpMoon = { positionXYZ(jde: number): Vec3 };

let planets: Record<string, VsopPlanet> | null = null;
let elp: ElpMoon | null = null;
let plutoHelio: ((jde: number) => Coord) | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const PLANET_IDS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const;

export function preciseReady(): boolean {
  return planets !== null;
}

export function onPreciseReady(fn: () => void): () => void {
  if (preciseReady()) fn();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadPrecise(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    const [pp, elpMod, elpData, pluto, me, ve, ea, ma, ju, sa, ur, ne] = await Promise.all([
      import('astronomia/planetposition'),
      import('astronomia/elp'),
      import('astronomia/data/elpMppDe'),
      import('astronomia/pluto'),
      import('astronomia/data/vsop87Bmercury'),
      import('astronomia/data/vsop87Bvenus'),
      import('astronomia/data/vsop87Bearth'),
      import('astronomia/data/vsop87Bmars'),
      import('astronomia/data/vsop87Bjupiter'),
      import('astronomia/data/vsop87Bsaturn'),
      import('astronomia/data/vsop87Buranus'),
      import('astronomia/data/vsop87Bneptune'),
    ]);
    const P = (pp as unknown as { Planet: new (d: unknown) => VsopPlanet }).Planet;
    const data = [me, ve, ea, ma, ju, sa, ur, ne].map((m) => (m as { default: unknown }).default);
    const out: Record<string, VsopPlanet> = {};
    PLANET_IDS.forEach((id, i) => (out[id] = new P(data[i])));
    const Moon = (elpMod as unknown as { Moon: new (d: unknown) => ElpMoon }).Moon;
    elp = new Moon((elpData as { default: unknown }).default);
    plutoHelio = (pluto as unknown as { heliocentric: (jde: number) => Coord }).heliocentric;
    planets = out;
    listeners.forEach((l) => l());
  })();
  return loading;
}

function sph(c: Coord, out: Vec3): Vec3 {
  const cl = Math.cos(c.lat);
  out.x = c.range * cl * Math.cos(c.lon);
  out.y = c.range * cl * Math.sin(c.lon);
  out.z = c.range * Math.sin(c.lat);
  return out;
}

/** VSOP87B heliocentric position (AU). Returns false if not loaded. */
export function vsopPosition(id: string, jd: number, out: Vec3): boolean {
  const p = planets?.[id];
  if (!p) return false;
  sph(p.position2000(jd), out);
  return true;
}

/** ELP geocentric Moon (km, J2000 ecliptic). */
export function elpPosition(jd: number, out: Vec3): boolean {
  if (!elp) return false;
  const r = elp.positionXYZ(jd);
  out.x = r.x;
  out.y = r.y;
  out.z = r.z;
  return true;
}

export const PLUTO_THEORY_RANGE = [2409352.5, 2488069.5] as const; // 1885-01-01 … 2099-12-31

/** Meeus heliocentric Pluto (AU). False outside 1885–2099 or before load. */
export function plutoPosition(jd: number, out: Vec3): boolean {
  if (!plutoHelio || jd < PLUTO_THEORY_RANGE[0] || jd > PLUTO_THEORY_RANGE[1]) return false;
  sph(plutoHelio(jd), out);
  return true;
}
