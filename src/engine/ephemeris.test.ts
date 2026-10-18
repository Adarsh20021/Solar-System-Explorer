import { BODY_BY_ID } from '../data/bodies';
import { relativePositionAU, heliocentricAU, spacecraftHeliocentric } from './ephemeris';
import { loadPrecise, preciseReady } from './precise';
import { AU_KM, angleBetweenDeg, length } from './orbits';
import { HORIZONS } from './__fixtures__/horizons';
import { HORIZONS_MOONS, HORIZONS_MOONS_EXTRAPOLATION, HORIZONS_SMALL } from './__fixtures__/horizonsMoons';
import { VOYAGER_1 } from '../data/spacecraftTrajectories';

/**
 * Documented accuracy vs NASA/JPL Horizons. See docs/ACCURACY.md.
 * Angles are as seen from the parent body (moons) or the Sun (everything else).
 */
const toAU = (s: { x: number; y: number; z: number }) => ({ x: s.x / AU_KM, y: s.y / AU_KM, z: s.z / AU_KM });

describe('fallback (before the precise theories load)', () => {
  it('Earth from barycentre elements minus the Moon is within 1′', () => {
    expect(preciseReady()).toBe(false);
    for (const s of HORIZONS.earth) {
      expect(angleBetweenDeg(heliocentricAU('earth', s.jd), toAU(s)) * 60).toBeLessThan(1);
    }
  });
  it('mean lunar elements put the Moon within 1°', () => {
    for (const s of HORIZONS_MOONS.moon.samples) {
      expect(angleBetweenDeg(relativePositionAU(BODY_BY_ID.get('moon')!, s.jd), s)).toBeLessThan(1);
    }
  });
});

describe('precise theories', () => {
  beforeAll(() => loadPrecise());

  it('VSOP87 planets agree within 3″ (1970–2026)', () => {
    for (const [id, samples] of Object.entries(HORIZONS)) {
      for (const s of samples) {
        const p = heliocentricAU(id, s.jd);
        expect(angleBetweenDeg(p, toAU(s)) * 3600, `${id} @ ${s.jd}`).toBeLessThan(3);
        expect(Math.abs(length(p) / length(toAU(s)) - 1)).toBeLessThan(5e-6);
      }
    }
  });

  it('ELP Moon agrees within 1″', () => {
    for (const s of HORIZONS_MOONS.moon.samples) {
      expect(angleBetweenDeg(relativePositionAU(BODY_BY_ID.get('moon')!, s.jd), s) * 3600).toBeLessThan(1);
    }
  });

  it('Pluto (Meeus) agrees within 1″', () => {
    for (const s of HORIZONS_SMALL.pluto.samples) {
      expect(angleBetweenDeg(heliocentricAU('pluto', s.jd), toAU(s)) * 3600).toBeLessThan(1);
    }
  });
});

describe('fitted satellites', () => {
  /** Tolerance at the independent 2010 check (degrees of orbital angle). */
  const TOL_2010: Record<string, number> = {
    phobos: 4, // tidal acceleration + fast precession around Mars' equator
    mimas: 12, // 70-year libration from the Mimas–Tethys resonance
    miranda: 7, // node precesses non-linearly around Uranus' equator
  };
  for (const [id, ref] of Object.entries(HORIZONS_MOONS)) {
    if (id === 'moon') continue;
    it(`${id}: exact at fit epochs, within ${TOL_2010[id] ?? 0.5}° in 2010`, () => {
      const body = BODY_BY_ID.get(id)!;
      for (const s of ref.samples) {
        const err = angleBetweenDeg(relativePositionAU(body, s.jd), s);
        const isFitEpoch = s.jd === 2451545.0 || s.jd === 2461331.5;
        expect(err).toBeLessThan(isFitEpoch ? 0.01 : TOL_2010[id] ?? 0.5);
      }
    });
  }

  it('extrapolates to 1990 and 2040 within 1.2°', () => {
    for (const [id, ref] of Object.entries(HORIZONS_MOONS_EXTRAPOLATION)) {
      for (const s of ref.samples) {
        expect(angleBetweenDeg(relativePositionAU(BODY_BY_ID.get(id)!, s.jd), s), `${id} @ ${s.jd}`).toBeLessThan(1.2);
      }
    }
  });

  it('moons stay at the right distance from their planet (±3 %)', () => {
    for (const [id, ref] of Object.entries(HORIZONS_MOONS)) {
      const s = ref.samples[1];
      const r = length(relativePositionAU(BODY_BY_ID.get(id)!, s.jd)) * AU_KM;
      expect(Math.abs(r / length(s) - 1), id).toBeLessThan(0.03);
    }
  });
});

describe('dwarf planets', () => {
  const TOL_ARCMIN: Record<string, number> = { ceres: 6, eris: 3, haumea: 6, makemake: 10 };
  for (const id of Object.keys(TOL_ARCMIN)) {
    it(`${id} within ${TOL_ARCMIN[id]}′ (1970–2026)`, () => {
      for (const s of HORIZONS_SMALL[id].samples) {
        expect(angleBetweenDeg(heliocentricAU(id, s.jd), toAU(s)) * 60).toBeLessThan(TOL_ARCMIN[id]);
      }
    });
  }
});

describe('spacecraft', () => {
  it('interpolates Voyager 1 through its samples and hides it before launch', () => {
    const out = { x: 0, y: 0, z: 0 };
    expect(spacecraftHeliocentric('voyager1', 2443000, out)).toBe(false);
    const row = VOYAGER_1[30];
    expect(spacecraftHeliocentric('voyager1', row[0], out)).toBe(true);
    expect(out.x).toBeCloseTo(row[1], 9);
    expect(out.z).toBeCloseTo(row[3], 9);
  });
  it('places JWST ~1.5 million km beyond Earth', () => {
    const jd = 2461331.5;
    const out = { x: 0, y: 0, z: 0 };
    spacecraftHeliocentric('jwst', jd, out);
    const e = heliocentricAU('earth', jd);
    const d = Math.hypot(out.x - e.x, out.y - e.y, out.z - e.z) * AU_KM;
    expect(d).toBeGreaterThan(1.4e6);
    expect(d).toBeLessThan(1.6e6);
  });
});
