import { SATELLITE_SNAPSHOTS, type ElementSnapshot } from '../data/satelliteSnapshots';
import { BODY_BY_ID } from '../data/bodies';
import { positionFromLinear, type LinearElements } from './elements';
import type { Vec3 } from './orbits';

/** Wrap to (−180, 180]. */
const wrap180 = (a: number) => a - 360 * Math.round(a / 360);

/**
 * Fit linear-in-time mean elements to three Horizons snapshots:
 *   s0 = J2000, s1 = 2026-10-18, s2 = s1 + 10 days.
 *
 * The mean longitude rate is found in two steps so the number of whole
 * revolutions is never ambiguous: the catalogue period gives a first estimate,
 * the 10-day pair (s1→s2) refines it, and the 26.8-year baseline (s0→s1) fixes
 * it precisely. Node, inclination, ϖ, a and e are interpolated between s0 and s1.
 * The result reproduces Horizons exactly at both main epochs.
 */
export function fitSatellite(snaps: ElementSnapshot[], periodDays: number): LinearElements {
  const [s0, s1, s2] = snaps;
  const lam = (s: ElementSnapshot) => s.om + s.w + s.ma;
  const varpi = (s: ElementSnapshot) => s.om + s.w;

  const n0 = 360 / periodDays;
  const dt12 = s2.jd - s1.jd;
  const k12 = Math.round((n0 * dt12 - wrap180(lam(s2) - lam(s1))) / 360);
  const nLocal = (wrap180(lam(s2) - lam(s1)) + 360 * k12) / dt12;

  const dt01 = s1.jd - s0.jd;
  const d01 = wrap180(lam(s1) - lam(s0));
  const k01 = Math.round((nLocal * dt01 - d01) / 360);
  const n = (d01 + 360 * k01) / dt01;

  const rate = (a: number, b: number) => (b - a) / dt01;
  const angRate = (a: number, b: number) => wrap180(b - a) / dt01;
  return {
    epoch: s1.jd,
    a: s1.a, e: s1.e, i: s1.i, node: s1.om, varpi: varpi(s1), L: lam(s1),
    dA: rate(s0.a, s1.a),
    dE: rate(s0.e, s1.e),
    dI: rate(s0.i, s1.i),
    dNode: angRate(s0.om, s1.om),
    dVarpi: angRate(varpi(s0), varpi(s1)),
    dL: n,
  };
}

const FITS = new Map<string, LinearElements>();
for (const [id, snaps] of Object.entries(SATELLITE_SNAPSHOTS)) {
  const body = BODY_BY_ID.get(id);
  if (body?.periodDays) FITS.set(id, fitSatellite(snaps, body.periodDays));
}

export function satelliteElements(id: string): LinearElements | undefined {
  return FITS.get(id);
}

/** Position relative to the parent's centre, km, ecliptic J2000. */
export function satellitePositionKm(id: string, jd: number, out?: Vec3): Vec3 {
  const el = FITS.get(id);
  if (!el) throw new Error(`No satellite elements for ${id}`);
  return positionFromLinear(el, jd, out);
}
