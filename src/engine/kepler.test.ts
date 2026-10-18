import { solveKepler, trueAnomaly, wrapPi } from './kepler';

describe('solveKepler (Newton–Raphson)', () => {
  it('returns M for a circular orbit', () => {
    for (const M of [-3, -1, 0, 0.5, 2, 3.1]) expect(solveKepler(M, 0)).toBeCloseTo(M, 12);
  });

  it('satisfies M = E − e sin E across eccentricities and anomalies', () => {
    for (const e of [0.0068, 0.0167, 0.0934, 0.2056, 0.5, 0.9, 0.99]) {
      for (let M = -Math.PI; M < Math.PI; M += 0.137) {
        const E = solveKepler(M, e);
        expect(E - e * Math.sin(E)).toBeCloseTo(wrapPi(M), 10);
      }
    }
  });

  it('wraps mean anomalies of many revolutions', () => {
    const e = 0.2;
    const E1 = solveKepler(1.2, e);
    const E2 = solveKepler(1.2 + 20 * Math.PI, e);
    expect(E2).toBeCloseTo(E1, 9);
  });

  it('rejects non-elliptical eccentricities', () => {
    expect(() => solveKepler(1, 1)).toThrow(RangeError);
    expect(() => solveKepler(1, -0.1)).toThrow(RangeError);
  });

  it('true anomaly is 0 at perihelion and π at aphelion', () => {
    expect(trueAnomaly(0, 0.3)).toBeCloseTo(0, 12);
    expect(Math.abs(trueAnomaly(Math.PI, 0.3))).toBeCloseTo(Math.PI, 12);
  });
});
