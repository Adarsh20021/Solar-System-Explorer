import type { Body } from '../data/types';
import { J2000, DAYS_PER_CENTURY } from './time';
import type { Vec3 } from './orbits';

/**
 * Body orientation as a 3×3 row-major matrix taking body-fixed vectors
 * (x → prime meridian, y → 90°E, z → north pole) to the J2000 ecliptic frame.
 */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

const DEG = Math.PI / 180;
const OBL = 23.43927944 * DEG;
const co = Math.cos(OBL);
const so = Math.sin(OBL);

function mul(a: Mat3, b: Mat3): Mat3 {
  const r = new Array(9) as Mat3;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
const rz = (t: number): Mat3 => [Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t), 0, 0, 0, 1];
const rx = (t: number): Mat3 => [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)];
/** Equatorial (ICRF) → ecliptic J2000. */
const EQ_TO_ECL: Mat3 = [1, 0, 0, 0, co, so, 0, -so, co];

/** IAU pole RA/Dec (degrees) at a given JD. */
export function poleRaDec(body: Body, jd: number): { ra: number; dec: number } | null {
  if (!body.rotation) return null;
  const T = (jd - J2000) / DAYS_PER_CENTURY;
  return { ra: body.rotation.ra[0] + body.rotation.ra[1] * T, dec: body.rotation.dec[0] + body.rotation.dec[1] * T };
}

/** Orientation from the IAU model: R = Q · Rz(α+90°) · Rx(90°−δ) · Rz(W). */
export function iauOrientation(body: Body, jd: number): Mat3 | null {
  const r = body.rotation;
  if (!r) return null;
  const { ra, dec } = poleRaDec(body, jd)!;
  const W = (r.w0 + r.wd * (jd - J2000)) % 360;
  return mul(EQ_TO_ECL, mul(rz((ra + 90) * DEG), mul(rx((90 - dec) * DEG), rz(W * DEG))));
}

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

/**
 * Tidally locked orientation: prime meridian faces the parent, pole along the
 * orbit normal. `rel` and `relLater` are positions relative to the parent at
 * jd and slightly later (to get the direction of motion).
 */
export function synchronousOrientation(rel: Vec3, relLater: Vec3): Mat3 {
  const x = norm({ x: -rel.x, y: -rel.y, z: -rel.z });
  const v = { x: relLater.x - rel.x, y: relLater.y - rel.y, z: relLater.z - rel.z };
  const z = norm(cross(rel, v));
  const y = cross(z, x);
  return [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z];
}

/** Fallback: pole tilted from ecliptic north by the axial tilt, spinning at the sidereal rate. */
export function simpleOrientation(body: Body, jd: number): Mat3 {
  const W = ((360 * (jd - J2000) * 24) / (body.rotationPeriodHours || 1e9)) % 360;
  return mul(rx(body.axialTiltDeg * DEG), rz(W * DEG));
}

/** Pole direction (body +z) in the ecliptic frame. */
export function poleOf(m: Mat3): Vec3 {
  return { x: m[2], y: m[5], z: m[8] };
}
