import { solveKepler } from './kepler';
import type { Vec3 } from './orbits';

const DEG = Math.PI / 180;
/** Gaussian gravitational constant, degrees per day for a = 1 AU around the Sun. */
export const GAUSS_DEG_PER_DAY = 0.9856076686;

/** Classical osculating elements at an epoch; angles in degrees, `a` in any length unit. */
export type OsculatingElements = {
  a: number;
  e: number;
  i: number;
  node: number; // Ω
  argPeri: number; // ω
  M0: number; // mean anomaly at epoch
  epoch: number; // JD(TDB)
  n: number; // mean motion, deg/day
};

/** Heliocentric two-body mean motion for a semi-major axis in AU. */
export function meanMotionAU(aAU: number): number {
  return GAUSS_DEG_PER_DAY / Math.pow(aAU, 1.5);
}

/**
 * Rotation from the orbital plane (x toward pericentre) to the reference frame.
 * Writes into `out` to avoid allocation in hot loops.
 */
export function orbitalToFrame(xp: number, yp: number, argPeri: number, node: number, inc: number, out: Vec3): Vec3 {
  const cw = Math.cos(argPeri), sw = Math.sin(argPeri);
  const cO = Math.cos(node), sO = Math.sin(node);
  const ci = Math.cos(inc), si = Math.sin(inc);
  out.x = (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp;
  out.y = (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp;
  out.z = sw * si * xp + cw * si * yp;
  return out;
}

/** Two-body position from osculating elements (same length unit as `a`). */
export function positionFromOsculating(el: OsculatingElements, jd: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  const M = (el.M0 + el.n * (jd - el.epoch)) * DEG;
  const E = solveKepler(M, el.e);
  const xp = el.a * (Math.cos(E) - el.e);
  const yp = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
  return orbitalToFrame(xp, yp, el.argPeri * DEG, el.node * DEG, el.i * DEG, out);
}

/**
 * Mean elements that vary linearly with time (the form JPL uses for planets):
 * value at `epoch` plus a rate per day. Uses mean longitude L and longitude of
 * pericentre ϖ, which stay well defined for near-circular orbits.
 */
export type LinearElements = {
  epoch: number;
  a: number; e: number; i: number; node: number; varpi: number; L: number;
  dA: number; dE: number; dI: number; dNode: number; dVarpi: number; dL: number;
};

export function linearAt(el: LinearElements, jd: number) {
  const t = jd - el.epoch;
  return {
    a: el.a + el.dA * t,
    // Linear rates are only valid near the epoch; keep e physical far outside it.
    e: Math.min(0.99, Math.max(0, el.e + el.dE * t)),
    i: el.i + el.dI * t,
    node: el.node + el.dNode * t,
    varpi: el.varpi + el.dVarpi * t,
    L: el.L + el.dL * t,
  };
}

export function positionFromLinear(el: LinearElements, jd: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  const { a, e, i, node, varpi, L } = linearAt(el, jd);
  const E = solveKepler((L - varpi) * DEG, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return orbitalToFrame(xp, yp, (varpi - node) * DEG, node * DEG, i * DEG, out);
}

/** Points around an ellipse, uniform in eccentric anomaly. */
export function ellipsePoints(a: number, e: number, i: number, node: number, argPeri: number, segments = 256): Vec3[] {
  const b = a * Math.sqrt(1 - e * e);
  const pts: Vec3[] = [];
  for (let k = 0; k <= segments; k++) {
    const E = (k / segments) * Math.PI * 2;
    pts.push(orbitalToFrame(a * (Math.cos(E) - e), b * Math.sin(E), argPeri * DEG, node * DEG, i * DEG, { x: 0, y: 0, z: 0 }));
  }
  return pts;
}
