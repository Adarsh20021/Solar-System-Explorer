import fs from 'node:fs';
import path from 'node:path';
import { buildCatalog, smallBodyPosition, findByName, periodYears } from './smallbodies';
import { HORIZONS_SMALL } from './__fixtures__/horizonsMoons';
import { AU_KM, angleBetweenDeg } from './orbits';

const raw = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../public/data/smallbodies.json'), 'utf8'));
const cat = buildCatalog(raw);

describe('small-body catalogue', () => {
  it('has thousands of real objects across the main classes', () => {
    expect(cat.count).toBeGreaterThan(10000);
    for (const c of ['MBA', 'TJN', 'TNO', 'HTC', 'JFc']) expect(cat.cls).toContain(c);
  });

  it("propagates Halley's Comet: within 0.1° in 2000/2026, within 12° at the 1986 perihelion", () => {
    // The SBDB elements are osculating at 1994, after Jupiter nudged the orbit, so
    // two-body propagation puts the 1986 perihelion ~3.5 days early (Halley moves
    // ~3°/day there). Far from the Sun the agreement is excellent.
    const k = findByName(cat, '1P/Halley');
    expect(k).toBeGreaterThan(-1);
    expect(periodYears(cat, k)).toBeCloseTo(75.3, 0);
    const [peri, ...far] = HORIZONS_SMALL.halley.samples;
    const err = (s: typeof peri) =>
      angleBetweenDeg(smallBodyPosition(cat, k, s.jd, { x: 0, y: 0, z: 0 }), { x: s.x / AU_KM, y: s.y / AU_KM, z: s.z / AU_KM });
    expect(err(peri)).toBeLessThan(12);
    for (const s of far) expect(err(s)).toBeLessThan(0.1);
  });

  it('puts Ceres within 1° of Horizons near the element epoch', () => {
    const k = findByName(cat, '1 Ceres');
    const s = HORIZONS_SMALL.ceres.samples[2];
    const p = smallBodyPosition(cat, k, s.jd, { x: 0, y: 0, z: 0 });
    expect(angleBetweenDeg(p, { x: s.x / AU_KM, y: s.y / AU_KM, z: s.z / AU_KM })).toBeLessThan(1);
  });
});
