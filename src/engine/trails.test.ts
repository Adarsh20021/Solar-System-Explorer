import { BODY_BY_ID } from '../data/bodies';
import { fillTrail, TrailSampler, trailSampleCount } from './trails';
import { heliocentricAU } from './ephemeris';
import { displayFromHelio, eclipticToScene, motionScale } from './scale';
import { sunVelocityEclipticAUPerDay } from './motion';

const jd = 2461331.5;
const ZERO = { x: 0, y: 0, z: 0 };
const earthAt = (t: number, out: { x: number; y: number; z: number }) => displayFromHelio(heliocentricAU('earth', t), 'compressed', out);

describe('trails', () => {
  it('the newest point is the planet’s current position (minus origin)', () => {
    const n = 200;
    const out = new Float32Array(n * 3);
    const origin = { x: 5, y: -3, z: 1 };
    fillTrail(out, earthAt, jd, 730, sunVelocityEclipticAUPerDay('local'), motionScale('compressed'), origin);
    const p = displayFromHelio(heliocentricAU('earth', jd), 'compressed');
    const [x, y, z] = eclipticToScene({ x: p.x - origin.x, y: p.y - origin.y, z: p.z - origin.z });
    expect(out[(n - 1) * 3]).toBeCloseTo(x, 3);
    expect(out[(n - 1) * 3 + 1]).toBeCloseTo(y, 3);
    expect(out[(n - 1) * 3 + 2]).toBeCloseTo(z, 3);
  });

  it('with the Sun at rest, a one-year Earth trail closes on itself', () => {
    const n = 400;
    const out = new Float32Array(n * 3);
    fillTrail(out, earthAt, jd, 365.256, ZERO, motionScale('compressed'), ZERO);
    const gap = Math.hypot(out[0] - out[(n - 1) * 3], out[1] - out[(n - 1) * 3 + 1], out[2] - out[(n - 1) * 3 + 2]);
    expect(gap).toBeLessThan(0.1);
  });

  it('with the Sun moving, the trail is displaced by v·Δt (a spiral, not a loop)', () => {
    const n = 400;
    const out = new Float32Array(n * 3);
    const v = sunVelocityEclipticAUPerDay('local');
    fillTrail(out, earthAt, jd, 365.256, v, motionScale('compressed'), ZERO);
    const gap = Math.hypot(out[0] - out[(n - 1) * 3], out[1] - out[(n - 1) * 3 + 1], out[2] - out[(n - 1) * 3 + 2]);
    expect(gap).toBeCloseTo(Math.hypot(v.x, v.y, v.z) * 365.256 * motionScale('compressed'), 0);
  });

  it('the cached sampler lies on the same path as the direct one and ends at the planet', () => {
    const n = 400;
    const v = sunVelocityEclipticAUPerDay('local');
    const direct = new Float32Array(n * 3);
    const cached = new Float32Array(n * 3);
    fillTrail(direct, earthAt, jd, 365.256, v, motionScale('compressed'), ZERO);
    new TrailSampler().fill(cached, earthAt, jd, 365.256, v, motionScale('compressed'), ZERO, 'compressed');
    // head identical; every cached point within one sample-step of the direct trail
    for (let k = 0; k < 3; k++) expect(cached[(n - 1) * 3 + k]).toBeCloseTo(direct[(n - 1) * 3 + k], 3);
    let worst = 0;
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (let j = Math.max(0, i - 3); j < Math.min(n, i + 4); j++) {
        best = Math.min(best, Math.hypot(cached[i * 3] - direct[j * 3], cached[i * 3 + 1] - direct[j * 3 + 1], cached[i * 3 + 2] - direct[j * 3 + 2]));
      }
      worst = Math.max(worst, best);
    }
    expect(worst).toBeLessThan(1.2); // ~one sample spacing (60 units · 2π / 400)
  });

  it('the cached sampler reuses its grid while time advances within one step', () => {
    const n = 300;
    let calls = 0;
    const counting = (t: number, out: { x: number; y: number; z: number }) => {
      calls++;
      earthAt(t, out);
    };
    const s = new TrailSampler();
    const out = new Float32Array(n * 3);
    const v = sunVelocityEclipticAUPerDay('local');
    s.fill(out, counting, jd, 3650, v, 1, ZERO, 'c');
    const first = calls;
    s.fill(out, counting, jd + 0.01, 3650, v, 1, ZERO, 'c');
    expect(calls - first).toBe(1); // only the head was recomputed
  });

  it('sample counts scale with the number of orbits shown', () => {
    expect(trailSampleCount(BODY_BY_ID.get('mercury')!.periodDays!, 3650)).toBeGreaterThan(trailSampleCount(BODY_BY_ID.get('neptune')!.periodDays!, 3650));
    expect(trailSampleCount(null, 3650)).toBe(2);
  });
});
