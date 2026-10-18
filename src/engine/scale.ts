import type { Body } from '../data/types';
import { AU_KM, type Vec3 } from './orbits';

/**
 * Mapping from physical space (heliocentric AU, ecliptic J2000) to "display"
 * space (scene units, still ecliptic axes). The scene then subtracts a floating
 * origin in double precision and converts axes (x, z, −y) for three.js.
 *
 *  - compressed: distances from the Sun are compressed with a square root and
 *    bodies are enlarged, so the whole system is readable at once. Moon systems
 *    are expanded around their planet the same way. Directions are exact.
 *  - true: everything at one linear scale. Planets become specks and the gaps
 *    are enormous, which is the point. Needs the floating origin and a
 *    logarithmic depth buffer to stay jitter-free.
 */
export type ScaleMode = 'compressed' | 'true';

/** Compressed mode: scene units at 1 AU. */
export const COMPRESSED_AU = 60;
/** True scale: scene units per AU (1 unit = 149,598 km). */
export const TRUE_UNITS_PER_AU = 1000;
export const TRUE_UNITS_PER_KM = TRUE_UNITS_PER_AU / AU_KM;
const EARTH_RADIUS_KM = 6371;

export function compressRadial(rAU: number): number {
  return COMPRESSED_AU * Math.sqrt(rAU);
}

/** Heliocentric AU → display units (for anything orbiting the Sun). */
export function displayFromHelio(p: Vec3, mode: ScaleMode, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  if (mode === 'true') {
    out.x = p.x * TRUE_UNITS_PER_AU;
    out.y = p.y * TRUE_UNITS_PER_AU;
    out.z = p.z * TRUE_UNITS_PER_AU;
    return out;
  }
  const r = Math.hypot(p.x, p.y, p.z);
  if (r === 0) {
    out.x = out.y = out.z = 0;
    return out;
  }
  const k = compressRadial(r) / r;
  out.x = p.x * k;
  out.y = p.y * k;
  out.z = p.z * k;
  return out;
}

/** Display radius of a body. */
export function displayRadius(body: Body, mode: ScaleMode): number {
  if (mode === 'true') return body.radiusKm * TRUE_UNITS_PER_KM;
  if (body.type === 'star') return 7;
  const k = Math.pow(body.radiusKm / EARTH_RADIUS_KM, 0.4);
  if (body.type === 'moon') return Math.max(0.18, 0.75 * k);
  if (body.type === 'dwarf-planet') return Math.max(0.45, 1.25 * k);
  return Math.max(0.6, 1.25 * k);
}

/** Compressed distance of a moon from its planet's centre, in display units. */
export function compressedMoonDistance(relKm: number, parent: Body): number {
  const pr = displayRadius(parent, 'compressed');
  return pr * (1.5 + 0.6 * Math.log2(1 + relKm / parent.radiusKm));
}

/** Moon offset from its parent (relative AU) → display units. */
export function moonDisplayOffset(rel: Vec3, parent: Body, mode: ScaleMode, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  if (mode === 'true') {
    out.x = rel.x * TRUE_UNITS_PER_AU;
    out.y = rel.y * TRUE_UNITS_PER_AU;
    out.z = rel.z * TRUE_UNITS_PER_AU;
    return out;
  }
  const r = Math.hypot(rel.x, rel.y, rel.z);
  const d = compressedMoonDistance(r * AU_KM, parent);
  const k = r > 0 ? d / r : 0;
  out.x = rel.x * k;
  out.y = rel.y * k;
  out.z = rel.z * k;
  return out;
}

/** Ring radii (km) → display units. Rings scale with the (enlarged) planet in compressed mode. */
export function ringDisplayRadius(km: number, parent: Body, mode: ScaleMode): number {
  if (mode === 'true') return km * TRUE_UNITS_PER_KM;
  return (km / parent.radiusKm) * displayRadius(parent, 'compressed');
}

/** Scene units per AU of the Sun's travel through space (for trails). */
export function motionScale(mode: ScaleMode): number {
  return mode === 'true' ? TRUE_UNITS_PER_AU : COMPRESSED_AU;
}

/** Ecliptic (x → equinox, z → north) to three.js (y up): (x, z, −y). */
export function eclipticToScene(p: Vec3): [number, number, number] {
  return [p.x, p.z, -p.y];
}
