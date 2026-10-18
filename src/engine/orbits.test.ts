import { BODIES, BODY_BY_ID } from '../data/bodies';
import { heliocentricPosition, orbitPath, siderealPeriodDays, angleBetweenDeg, length, AU_KM } from './orbits';
import { HORIZONS } from './__fixtures__/horizons';
import { displayFromHelio } from './scale';
const compressPosition = (p: { x: number; y: number; z: number }) => displayFromHelio(p, 'compressed');

/**
 * Documented tolerances vs JPL Horizons (DE441) for 1970–2026.
 * JPL quotes Table 1 errors of up to ~10′ for Saturn and ~5′ for Jupiter
 * (the Jupiter–Saturn "great inequality" isn't captured by linear elements).
 */
const MAX_ANGLE_ARCMIN: Record<string, number> = {
  mercury: 1,
  venus: 1,
  earth: 1,
  mars: 1,
  jupiter: 8,
  saturn: 12,
  uranus: 3,
  neptune: 3,
};
const MAX_RADIUS_REL = 0.002; // 0.2 %

describe('planet positions vs NASA Horizons', () => {
  for (const [id, samples] of Object.entries(HORIZONS)) {
    for (const s of samples) {
      it(`${id} @ JD ${s.jd}`, () => {
        const p = heliocentricPosition(BODY_BY_ID.get(id)!.orbit!, s.jd);
        const ref = { x: s.x / AU_KM, y: s.y / AU_KM, z: s.z / AU_KM };
        expect(angleBetweenDeg(p, ref) * 60).toBeLessThan(MAX_ANGLE_ARCMIN[id]);
        expect(Math.abs(length(p) / length(ref) - 1)).toBeLessThan(MAX_RADIUS_REL);
      });
    }
  }
});

describe('orbit geometry', () => {
  const planets = BODIES.filter((b) => b.orbit);

  it('every planet has Horizons fixtures', () => {
    for (const b of planets) expect(HORIZONS[b.id]).toBeDefined();
  });

  it('sidereal periods match known values (Earth ≈ 365.26 d, Neptune ≈ 60,190 d)', () => {
    expect(siderealPeriodDays(BODY_BY_ID.get('earth')!.orbit!)).toBeCloseTo(365.25, 0);
    expect(siderealPeriodDays(BODY_BY_ID.get('mercury')!.orbit!)).toBeCloseTo(87.97, 1);
    expect(Math.abs(siderealPeriodDays(BODY_BY_ID.get('neptune')!.orbit!) - 60190) / 60190).toBeLessThan(0.01);
  });

  it('the planet lies on its sampled orbit line (in compressed scene space too)', () => {
    const jd = 2461331.5;
    for (const b of planets) {
      const p = compressPosition(heliocentricPosition(b.orbit!, jd));
      const path = orbitPath(b.orbit!, jd, 2048).map(compressPosition);
      const nearest = Math.min(...path.map((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)));
      expect(nearest).toBeLessThan(length(p) * ((Math.PI * 2) / 2048));
    }
  });

  it('a full period returns the planet to (nearly) the same place', () => {
    const el = BODY_BY_ID.get('mars')!.orbit!;
    const p0 = heliocentricPosition(el, 2451545);
    const p1 = heliocentricPosition(el, 2451545 + siderealPeriodDays(el));
    expect(angleBetweenDeg(p0, p1)).toBeLessThan(0.05);
  });
});
