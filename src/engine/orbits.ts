import { solveKepler } from './kepler';
import { centuriesSinceJ2000, DAYS_PER_CENTURY } from './time';
import type { KeplerianElements } from '../data/types';

export const AU_KM = 149_597_870.7;
const DEG = Math.PI / 180;

export type Vec3 = { x: number; y: number; z: number };

/** Osculating-style elements evaluated at a given epoch (angles in degrees). */
export type ElementsAtEpoch = {
  a: number; // AU
  e: number;
  I: number; // inclination
  L: number; // mean longitude
  varpi: number; // longitude of perihelion
  Omega: number; // longitude of ascending node
};

/** Evaluate JPL's linear-in-time elements at JD(TT). */
export function elementsAt(el: KeplerianElements, jdTT: number): ElementsAtEpoch {
  const T = centuriesSinceJ2000(jdTT);
  return {
    a: el.a[0] + el.a[1] * T,
    e: el.e[0] + el.e[1] * T,
    I: el.I[0] + el.I[1] * T,
    L: el.L[0] + el.L[1] * T,
    varpi: el.varpi[0] + el.varpi[1] * T,
    Omega: el.Omega[0] + el.Omega[1] * T,
  };
}

/**
 * Rotate a point in the orbital plane (x' toward perihelion) into the
 * J2000 ecliptic frame: x toward the vernal equinox, z toward ecliptic north.
 */
function orbitalToEcliptic(xp: number, yp: number, omega: number, Omega: number, I: number): Vec3 {
  const cw = Math.cos(omega), sw = Math.sin(omega);
  const cO = Math.cos(Omega), sO = Math.sin(Omega);
  const ci = Math.cos(I), si = Math.sin(I);
  return {
    x: (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp,
    y: (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp,
    z: sw * si * xp + cw * si * yp,
  };
}

/**
 * Heliocentric position in AU (J2000 ecliptic) following JPL's
 * "Keplerian Elements for Approximate Positions of the Major Planets" (Standish).
 */
export function heliocentricPosition(el: KeplerianElements, jdTT: number): Vec3 {
  const { a, e, I, L, varpi, Omega } = elementsAt(el, jdTT);
  const omega = (varpi - Omega) * DEG; // argument of perihelion
  const M = (L - varpi) * DEG; // mean anomaly (solver wraps it)
  const E = solveKepler(M, e);
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return orbitalToEcliptic(xp, yp, omega, Omega * DEG, I * DEG);
}

/**
 * Sample the full ellipse at a given epoch, uniformly in eccentric anomaly
 * (which naturally puts more points near perihelion where curvature is highest).
 */
export function orbitPath(el: KeplerianElements, jdTT: number, segments = 256): Vec3[] {
  const { a, e, I, varpi, Omega } = elementsAt(el, jdTT);
  const omega = (varpi - Omega) * DEG;
  const b = a * Math.sqrt(1 - e * e);
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const E = (i / segments) * Math.PI * 2;
    pts.push(orbitalToEcliptic(a * (Math.cos(E) - e), b * Math.sin(E), omega, Omega * DEG, I * DEG));
  }
  return pts;
}

/** Sidereal orbital period in days, from the mean-longitude rate. */
export function siderealPeriodDays(el: KeplerianElements): number {
  return (360 / el.L[1]) * DAYS_PER_CENTURY;
}

export function length(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Angle between two vectors, in degrees. */
export function angleBetweenDeg(a: Vec3, b: Vec3): number {
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  const c = Math.min(1, Math.max(-1, dot / (length(a) * length(b))));
  return Math.acos(c) / DEG;
}
