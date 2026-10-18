import { BODY_BY_ID } from '../data/bodies';
import type { Body } from '../data/types';
import { DWARF_ELEMENTS } from '../data/generated/dwarfElements';
import { heliocentricPosition, AU_KM, type Vec3 } from './orbits';
import { positionFromLinear, positionFromOsculating, meanMotionAU, type LinearElements, type OsculatingElements } from './elements';
import { satellitePositionKm, satelliteElements } from './satellites';
import { vsopPosition, elpPosition, plutoPosition, preciseReady, PLUTO_THEORY_RANGE } from './precise';
import { SPACECRAFT_BY_ID, trajectoryPosition } from './spacecraft';

/** Earth/Moon mass ratio, for splitting the barycentre. */
const EARTH_MOON_RATIO = 81.30056907;
const MOON_FRACTION = 1 / (1 + EARTH_MOON_RATIO);

/**
 * JPL mean lunar elements (ecliptic, epoch J2000), the fallback before ELP loads.
 * Good to a few degrees (no evection/variation terms).
 */
const MOON_MEAN: LinearElements = {
  epoch: 2451545.0,
  a: 384_400, e: 0.0554, i: 5.16, node: 125.08, varpi: 125.08 + 318.15, L: 125.08 + 318.15 + 135.27,
  dA: 0, dE: 0, dI: 0, dNode: -360 / (18.6 * 365.25), dVarpi: 360 / (5.997 * 365.25) - 360 / (18.6 * 365.25), dL: 360 / 27.321582,
};

const DWARF_OSC = new Map<string, OsculatingElements>(
  Object.entries(DWARF_ELEMENTS).map(([id, { el }]) => [
    id,
    { a: el[0], e: el[1], i: el[2], node: el[3], argPeri: el[4], M0: el[5], epoch: el[6], n: meanMotionAU(el[0]) },
  ]),
);

const tmp: Vec3 = { x: 0, y: 0, z: 0 };

function moonGeocentricKm(jd: number, out: Vec3): Vec3 {
  if (!elpPosition(jd, out)) positionFromLinear(MOON_MEAN, jd, out);
  return out;
}

/** Position relative to the body's parent, in AU, ecliptic & equinox J2000. */
export function relativePositionAU(body: Body, jd: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  switch (body.ephemeris) {
    case 'sun':
      out.x = out.y = out.z = 0;
      return out;
    case 'planet': {
      if (vsopPosition(body.id, jd, out)) return out;
      const p = heliocentricPosition(body.orbit!, jd);
      out.x = p.x;
      out.y = p.y;
      out.z = p.z;
      if (body.id === 'earth') {
        // JPL's elements are for the Earth–Moon barycentre: step back to Earth.
        moonGeocentricKm(jd, tmp);
        out.x -= (tmp.x / AU_KM) * MOON_FRACTION;
        out.y -= (tmp.y / AU_KM) * MOON_FRACTION;
        out.z -= (tmp.z / AU_KM) * MOON_FRACTION;
      }
      return out;
    }
    case 'moon-elp':
      moonGeocentricKm(jd, out);
      out.x /= AU_KM;
      out.y /= AU_KM;
      out.z /= AU_KM;
      return out;
    case 'satellite':
      satellitePositionKm(body.id, jd, out);
      out.x /= AU_KM;
      out.y /= AU_KM;
      out.z /= AU_KM;
      return out;
    case 'pluto':
      if (plutoPosition(jd, out)) return out;
      return positionFromOsculating(DWARF_OSC.get('pluto')!, jd, out);
    case 'small-body': {
      // Ceres has a Horizons-fitted orbit (absorbs Jupiter's perturbations); others use SBDB elements.
      const fit = satelliteElements(body.id);
      if (fit) return positionFromLinear(fit, jd, out);
      return positionFromOsculating(DWARF_OSC.get(body.id)!, jd, out);
    }
  }
}

/** Heliocentric position (AU) of any catalogue body, walking up the parent chain. */
export function heliocentricAU(id: string, jd: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  const body = BODY_BY_ID.get(id);
  if (!body) {
    const sc = SPACECRAFT_BY_ID.get(id);
    if (sc) {
      spacecraftHeliocentric(id, jd, out);
      return out;
    }
    throw new Error(`Unknown body ${id}`);
  }
  relativePositionAU(body, jd, out);
  let parent = body.parent ? BODY_BY_ID.get(body.parent) : undefined;
  const p: Vec3 = { x: 0, y: 0, z: 0 };
  while (parent && parent.ephemeris !== 'sun') {
    relativePositionAU(parent, jd, p);
    out.x += p.x;
    out.y += p.y;
    out.z += p.z;
    parent = parent.parent ? BODY_BY_ID.get(parent.parent) : undefined;
  }
  return out;
}

/** Spacecraft heliocentric position (AU); false if not launched yet. */
export function spacecraftHeliocentric(id: string, jd: number, out: Vec3): boolean {
  const sc = SPACECRAFT_BY_ID.get(id);
  if (!sc || jd < sc.launchJd) return false;
  if (sc.kind === 'trajectory') return trajectoryPosition(sc.rows!, jd, out);
  // JWST: Sun–Earth L2, ~1.01 AU along the Sun→Earth line; cruise for the first month.
  heliocentricAU('earth', jd, out);
  const arrive = sc.milestones[0].jd;
  const f = Math.min(1, Math.max(0, (jd - sc.launchJd) / (arrive - sc.launchJd)));
  const k = 1 + 0.01003 * f;
  out.x *= k;
  out.y *= k;
  out.z *= k;
  return true;
}

/** Human-readable description of where a body's position comes from. */
export function ephemerisSource(body: Body, jd: number): string {
  switch (body.ephemeris) {
    case 'sun':
      return 'Origin of the heliocentric frame';
    case 'planet':
      return preciseReady() ? 'VSOP87 planetary theory (sub-arcsecond)' : 'JPL Keplerian elements (loading VSOP87…)';
    case 'moon-elp':
      return preciseReady() ? 'ELP/MPP02 lunar theory' : 'Mean lunar elements (loading ELP…)';
    case 'satellite':
      return 'Mean elements fitted to JPL Horizons (2000–2026)';
    case 'pluto':
      return jd >= PLUTO_THEORY_RANGE[0] && jd <= PLUTO_THEORY_RANGE[1] && preciseReady()
        ? "Meeus' Pluto theory (1885–2099)"
        : 'JPL Small-Body Database elements';
    case 'small-body':
      return satelliteElements(body.id) ? 'Mean elements fitted to JPL Horizons (2000–2026)' : 'JPL Small-Body Database osculating elements';
  }
}
