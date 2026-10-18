import { AU_KM, type Vec3 } from './orbits';
import { SECONDS_PER_DAY } from './time';

/**
 * The Sun's motion through space, and the rotation between the ecliptic
 * (the planets' frame) and the galactic frame.
 *
 * Galactic Cartesian axes: x → Galactic Centre (l = 0°), y → direction of
 * Galactic rotation (l = 90°), z → North Galactic Pole.
 */
export type MotionMode = 'rest' | 'local' | 'galactic';

/** Solar motion relative to the Local Standard of Rest (Schönrich, Binney & Dehnen 2010), km/s. */
export const SOLAR_PECULIAR_KMS: Vec3 = { x: 11.1, y: 12.24, z: 7.25 };
/** Circular speed of the Local Standard of Rest around the Galaxy (Eilers et al. 2019), km/s. */
export const LSR_CIRCULAR_KMS = 229;

export const MOTION_INFO: Record<MotionMode, { label: string; short: string; description: string }> = {
  rest: {
    label: 'Sun at rest',
    short: 'At rest',
    description: 'The classic textbook view: the Sun is held fixed and the planets trace closed ellipses.',
  },
  local: {
    label: 'Past nearby stars',
    short: 'Nearby stars',
    description: 'The Sun drifts at ~18 km/s relative to its stellar neighbourhood, toward Hercules (the solar apex).',
  },
  galactic: {
    label: 'Around the galaxy',
    short: 'Galaxy',
    description: 'The Sun orbits the Milky Way at ~240 km/s, once every ~230 million years. That is 8× faster than Earth circles the Sun, so the spirals are stretched almost straight. This is the honest picture.',
  },
};

/** Sun velocity in galactic Cartesian coordinates, km/s. */
export function sunVelocityGalacticKmS(mode: MotionMode): Vec3 {
  if (mode === 'rest') return { x: 0, y: 0, z: 0 };
  const p = SOLAR_PECULIAR_KMS;
  return mode === 'local' ? { ...p } : { x: p.x, y: p.y + LSR_CIRCULAR_KMS, z: p.z };
}

// ICRS (equatorial J2000) → galactic rotation matrix (Hipparcos, ESA 1997).
const A_G = [
  [-0.0548755604162154, -0.8734370902348850, -0.4838350155487132],
  [+0.4941094278755837, -0.4448296299600112, +0.7469822444972189],
  [-0.8676661490190047, -0.1980763734312015, +0.4559837761750669],
] as const;

/** Obliquity of the ecliptic at J2000 (IAU 2006), degrees. */
const OBLIQUITY_DEG = 23.43927944;
const ce = Math.cos((OBLIQUITY_DEG * Math.PI) / 180);
const se = Math.sin((OBLIQUITY_DEG * Math.PI) / 180);

export function eclipticToEquatorial(v: Vec3): Vec3 {
  return { x: v.x, y: v.y * ce - v.z * se, z: v.y * se + v.z * ce };
}

export function equatorialToEcliptic(v: Vec3): Vec3 {
  return { x: v.x, y: v.y * ce + v.z * se, z: -v.y * se + v.z * ce };
}

export function equatorialToGalactic(v: Vec3): Vec3 {
  return {
    x: A_G[0][0] * v.x + A_G[0][1] * v.y + A_G[0][2] * v.z,
    y: A_G[1][0] * v.x + A_G[1][1] * v.y + A_G[1][2] * v.z,
    z: A_G[2][0] * v.x + A_G[2][1] * v.y + A_G[2][2] * v.z,
  };
}

export function galacticToEquatorial(v: Vec3): Vec3 {
  return {
    x: A_G[0][0] * v.x + A_G[1][0] * v.y + A_G[2][0] * v.z,
    y: A_G[0][1] * v.x + A_G[1][1] * v.y + A_G[2][1] * v.z,
    z: A_G[0][2] * v.x + A_G[1][2] * v.y + A_G[2][2] * v.z,
  };
}

export const eclipticToGalactic = (v: Vec3): Vec3 => equatorialToGalactic(eclipticToEquatorial(v));
export const galacticToEcliptic = (v: Vec3): Vec3 => equatorialToEcliptic(galacticToEquatorial(v));

/** 3×3 row-major matrix taking ecliptic vectors to galactic vectors. */
export function eclipticToGalacticMatrix(): number[][] {
  const cols = [
    eclipticToGalactic({ x: 1, y: 0, z: 0 }),
    eclipticToGalactic({ x: 0, y: 1, z: 0 }),
    eclipticToGalactic({ x: 0, y: 0, z: 1 }),
  ];
  return [
    [cols[0].x, cols[1].x, cols[2].x],
    [cols[0].y, cols[1].y, cols[2].y],
    [cols[0].z, cols[1].z, cols[2].z],
  ];
}

const KM_S_TO_AU_PER_DAY = SECONDS_PER_DAY / AU_KM;

/** Sun velocity in the ecliptic J2000 frame, AU per day. */
export function sunVelocityEclipticAUPerDay(mode: MotionMode): Vec3 {
  const v = galacticToEcliptic(sunVelocityGalacticKmS(mode));
  return { x: v.x * KM_S_TO_AU_PER_DAY, y: v.y * KM_S_TO_AU_PER_DAY, z: v.z * KM_S_TO_AU_PER_DAY };
}

export function speedKmS(mode: MotionMode): number {
  const v = sunVelocityGalacticKmS(mode);
  return Math.hypot(v.x, v.y, v.z);
}
