import type { Body } from '../data/types';
import { DWARF_ELEMENTS } from '../data/generated/dwarfElements';
import { elementsAt, heliocentricPosition, type Vec3 } from './orbits';
import { ellipsePoints, linearAt, meanMotionAU, positionFromLinear, positionFromOsculating, type LinearElements, type OsculatingElements } from './elements';
import { satelliteElements } from './satellites';
import { AU_KM } from './orbits';
import { getCatalog, smallBodyPosition } from './smallbodies';

/**
 * Orbit ellipses for drawing. Each is returned relative to the parent, in AU,
 * together with the model position at the same instant, so the renderer can
 * shift the line by the (small) difference between the ellipse and the precise
 * ephemeris and keep every body exactly on its line.
 */
export type OrbitPath = { points: Vec3[]; modelAt: (jd: number, out: Vec3) => Vec3 };

const MOON_MEAN: LinearElements = {
  epoch: 2451545.0,
  a: 384_400 / AU_KM, e: 0.0554, i: 5.16, node: 125.08, varpi: 125.08 + 318.15, L: 125.08 + 318.15 + 135.27,
  dA: 0, dE: 0, dI: 0, dNode: -360 / (18.6 * 365.25), dVarpi: 360 / (5.997 * 365.25) - 360 / (18.6 * 365.25), dL: 360 / 27.321582,
};

function fromLinear(el: LinearElements, jd: number, scale: number, segments: number): OrbitPath {
  const m = linearAt(el, jd);
  const pts = ellipsePoints(m.a * scale, m.e, m.i, m.node, m.varpi - m.node, segments);
  return {
    points: pts,
    modelAt: (t, out) => {
      positionFromLinear(el, t, out);
      out.x *= scale;
      out.y *= scale;
      out.z *= scale;
      return out;
    },
  };
}

function fromOsculating(o: OsculatingElements, jd: number, segments: number): OrbitPath {
  void jd;
  return { points: ellipsePoints(o.a, o.e, o.i, o.node, o.argPeri, segments), modelAt: (t, out) => positionFromOsculating(o, t, out) };
}

export function orbitPathFor(body: Body, jd: number, segments = 360): OrbitPath | null {
  switch (body.ephemeris) {
    case 'planet': {
      const e = elementsAt(body.orbit!, jd);
      return {
        points: ellipsePoints(e.a, e.e, e.I, e.Omega, e.varpi - e.Omega, segments),
        modelAt: (t, out) => Object.assign(out, heliocentricPosition(body.orbit!, t)),
      };
    }
    case 'moon-elp':
      return fromLinear(MOON_MEAN, jd, 1, segments);
    case 'satellite':
    case 'small-body': {
      const fit = satelliteElements(body.id);
      if (fit) return fromLinear(fit, jd, body.ephemeris === 'satellite' ? 1 / AU_KM : 1, segments);
      const d = DWARF_ELEMENTS[body.id];
      if (!d) return null;
      return fromOsculating(dwarfOsc(d.el), jd, segments);
    }
    case 'pluto':
      return fromOsculating(dwarfOsc(DWARF_ELEMENTS.pluto.el), jd, segments);
    default:
      return null;
  }
}

function dwarfOsc(el: readonly number[]): OsculatingElements {
  return { a: el[0], e: el[1], i: el[2], node: el[3], argPeri: el[4], M0: el[5], epoch: el[6], n: meanMotionAU(el[0]) };
}

/** Orbit of catalogue small body k (heliocentric AU). */
export function smallBodyOrbit(k: number, segments = 512): OrbitPath | null {
  const cat = getCatalog();
  if (!cat) return null;
  const o = k * 7;
  const osc: OsculatingElements = {
    a: cat.el[o], e: cat.el[o + 1], i: cat.el[o + 2], node: cat.el[o + 3], argPeri: cat.el[o + 4], M0: cat.el[o + 5], epoch: cat.el[o + 6], n: cat.n[k],
  };
  return { points: ellipsePoints(osc.a, osc.e, osc.i, osc.node, osc.argPeri, segments), modelAt: (t, out) => smallBodyPosition(cat, k, t, out) };
}
