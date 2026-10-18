import {
  eclipticToGalactic, galacticToEcliptic, galacticToEquatorial, sunVelocityGalacticKmS,
  sunVelocityEclipticAUPerDay, speedKmS,
} from './motion';
import { angleBetweenDeg } from './orbits';

const deg = (r: number) => (r * 180) / Math.PI;

describe('frame rotations', () => {
  it('puts the North Galactic Pole at RA 192.86°, Dec +27.13°', () => {
    const p = galacticToEquatorial({ x: 0, y: 0, z: 1 });
    let ra = deg(Math.atan2(p.y, p.x));
    if (ra < 0) ra += 360;
    expect(ra).toBeCloseTo(192.86, 1);
    expect(deg(Math.asin(p.z))).toBeCloseTo(27.13, 1);
  });

  it('puts the Galactic Centre at RA 266.40°, Dec −28.94°', () => {
    const p = galacticToEquatorial({ x: 1, y: 0, z: 0 });
    expect(deg(Math.atan2(p.y, p.x)) + 360).toBeCloseTo(266.4, 1);
    expect(deg(Math.asin(p.z))).toBeCloseTo(-28.94, 1);
  });

  it('round-trips ecliptic ↔ galactic', () => {
    const v = { x: 0.3, y: -1.2, z: 0.7 };
    const r = galacticToEcliptic(eclipticToGalactic(v));
    expect(r.x).toBeCloseTo(v.x, 12);
    expect(r.y).toBeCloseTo(v.y, 12);
    expect(r.z).toBeCloseTo(v.z, 12);
  });

  it('the ecliptic is tilted ~60° to the galactic plane', () => {
    const eclPole = eclipticToGalactic({ x: 0, y: 0, z: 1 });
    expect(angleBetweenDeg(eclPole, { x: 0, y: 0, z: 1 })).toBeCloseTo(60.2, 0);
  });
});

describe('solar motion', () => {
  it('local motion is ~18 km/s toward the solar apex (l ≈ 48°, b ≈ 23°)', () => {
    expect(speedKmS('local')).toBeCloseTo(18.0, 0);
    const v = sunVelocityGalacticKmS('local');
    expect(deg(Math.atan2(v.y, v.x))).toBeCloseTo(47.8, 0);
    expect(deg(Math.asin(v.z / speedKmS('local')))).toBeCloseTo(23.7, 0);
  });

  it('galactic motion is ~241 km/s', () => {
    expect(speedKmS('galactic')).toBeGreaterThan(235);
    expect(speedKmS('galactic')).toBeLessThan(250);
  });

  it('rest is zero, and ecliptic velocity preserves speed', () => {
    expect(speedKmS('rest')).toBe(0);
    const v = sunVelocityEclipticAUPerDay('galactic');
    const kms = (Math.hypot(v.x, v.y, v.z) * 149_597_870.7) / 86400;
    expect(kms).toBeCloseTo(speedKmS('galactic'), 6);
  });
});
