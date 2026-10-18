import { BODY_BY_ID } from '../data/bodies';
import { iauOrientation, poleOf, synchronousOrientation } from './rotation';
import { eclipticToEquatorial } from './motion';
import { angleBetweenDeg } from './orbits';

describe('body orientation', () => {
  it("Earth's pole points at the celestial north pole (23.44° from ecliptic north)", () => {
    const m = iauOrientation(BODY_BY_ID.get('earth')!, 2451545)!;
    const pole = poleOf(m);
    expect(angleBetweenDeg(pole, { x: 0, y: 0, z: 1 })).toBeCloseTo(23.44, 1);
    const eq = eclipticToEquatorial(pole);
    expect(eq.z).toBeCloseTo(1, 6);
  });

  it('Uranus is tipped on its side and spins backwards (IAU north pole 82° from ecliptic north)', () => {
    // The IAU "north" pole is the one on the north side of the invariable plane;
    // Uranus spins clockwise about it, which is the 97.8° obliquity (180° − 82.2°).
    const u = BODY_BY_ID.get('uranus')!;
    const pole = poleOf(iauOrientation(u, 2451545)!);
    expect(angleBetweenDeg(pole, { x: 0, y: 0, z: 1 })).toBeCloseTo(82.2, 0);
    expect(u.rotation!.wd).toBeLessThan(0);
  });

  it('Earth spins once per sidereal day', () => {
    const e = BODY_BY_ID.get('earth')!;
    const a = iauOrientation(e, 2451545)!;
    const b = iauOrientation(e, 2451545 + 0.99726957)!;
    for (let i = 0; i < 9; i++) expect(b[i]).toBeCloseTo(a[i], 3);
  });

  it('a synchronous moon keeps its prime meridian facing the parent', () => {
    const rel = { x: 1, y: 0, z: 0 };
    const later = { x: 0.99, y: 0.1, z: 0 };
    const m = synchronousOrientation(rel, later);
    expect(m[0]).toBeCloseTo(-1, 9); // body +x points back toward the parent
    expect(m[8]).toBeCloseTo(1, 9); // pole along the orbit normal
  });
});
