export type BodyType = 'star' | 'planet' | 'dwarf-planet' | 'moon' | 'asteroid' | 'comet' | 'spacecraft';

/** [value at epoch, rate per Julian century]. */
export type Rate = readonly [number, number];

/**
 * JPL-style Keplerian elements (J2000 ecliptic & equinox), each as a value at
 * J2000 plus a linear rate per century. Angles in degrees, `a` in AU.
 */
export type KeplerianElements = {
  a: Rate; // semi-major axis
  e: Rate; // eccentricity
  I: Rate; // inclination
  L: Rate; // mean longitude
  varpi: Rate; // longitude of perihelion (ϖ)
  Omega: Rate; // longitude of the ascending node (Ω)
  validFrom?: number; // year
  validTo?: number; // year
  source?: string;
};

/**
 * IAU WGCCRE rotation model: pole right ascension / declination (ICRF, degrees,
 * value + rate per century) and prime meridian angle W = w0 + wd·d (d = days since J2000).
 */
export type IauRotation = {
  ra: Rate;
  dec: Rate;
  w0: number;
  wd: number;
};

/** How a body's position is computed. */
export type EphemerisKind =
  | 'sun' // origin of the heliocentric frame
  | 'planet' // VSOP87 when loaded, JPL Keplerian elements meanwhile
  | 'moon-elp' // Earth's Moon: ELP/MPP02 (fallback: mean elements)
  | 'pluto' // Meeus' Pluto theory (1885–2099), SBDB elements outside
  | 'satellite' // linear elements fitted to Horizons (engine/satellites.ts)
  | 'small-body'; // SBDB osculating elements, two-body propagation

export type Body = {
  id: string;
  name: string;
  latinName: string;
  type: BodyType;
  /** id of the body this one orbits, or null for the Sun. */
  parent: string | null;
  radiusKm: number; // mean radius
  massKg: number | null;
  ephemeris: EphemerisKind;
  /** JPL linear elements (planets only). */
  orbit?: KeplerianElements;
  /** Sidereal orbital period in days (used for display and for fitting). */
  periodDays?: number;
  /** Sidereal rotation period in hours; negative = retrograde. */
  rotationPeriodHours: number;
  /** Obliquity to orbit, degrees. */
  axialTiltDeg: number;
  /** IAU orientation; moons without one are tidally locked to their parent. */
  rotation?: IauRotation;
  synchronous?: boolean;
  /** Texture path under /textures (Phase 5). */
  texture: string | null;
  /** Render colour when there is no texture, and for orbit lines and labels. */
  color: string;
  atmosphere?: { color: string; strength: number };
  rings?: { innerKm: number; outerKm: number; texture: string };
  /** Horizons command id, used by validation tests. */
  horizonsId?: string;
  /** Small-body database designation for dwarf planets. */
  sbdbName?: string;
  discovered?: string;
  notes?: string;
};
