const TWO_PI = Math.PI * 2;

/** Wrap an angle in radians to [-π, π). */
export function wrapPi(a: number): number {
  return a - TWO_PI * Math.floor((a + Math.PI) / TWO_PI);
}

/**
 * Solve Kepler's equation  M = E − e·sin E  for the eccentric anomaly E,
 * using Newton–Raphson. Works for elliptical orbits (0 ≤ e < 1).
 *
 * @param M mean anomaly, radians (any value; wrapped internally)
 * @param e eccentricity
 * @returns eccentric anomaly E in radians, in the same revolution as wrapped M
 */
export function solveKepler(M: number, e: number, tol = 1e-12, maxIter = 50): number {
  if (e < 0 || e >= 1) throw new RangeError(`solveKepler: eccentricity ${e} outside [0, 1)`);
  const m = wrapPi(M);
  // Starting guess: M + e·sin M for low e; Danby's M + 0.85·e·sign(sin M) for eccentric orbits
  // (robust all the way to e → 1, which comets need).
  let E = e < 0.8 ? m + e * Math.sin(m) : m + 0.85 * e * Math.sign(Math.sin(m) || 1);
  for (let i = 0; i < maxIter; i++) {
    const f = E - e * Math.sin(E) - m;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < tol) break;
  }
  return E;
}

/** True anomaly ν from eccentric anomaly E. */
export function trueAnomaly(E: number, e: number): number {
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
}
