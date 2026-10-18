import { J2000, unixMsToJdUtc, jdUtcToUnixMs, utcToTT, ttToUtc, deltaTSeconds, jdTTToDate } from './time';

describe('Julian dates', () => {
  it('maps the Unix epoch to JD 2440587.5', () => {
    expect(unixMsToJdUtc(0)).toBe(2440587.5);
  });

  it('maps 2000-01-01T12:00Z to J2000', () => {
    expect(unixMsToJdUtc(Date.UTC(2000, 0, 1, 12))).toBe(J2000);
  });

  it('round-trips ms ↔ JD', () => {
    const ms = Date.UTC(2026, 9, 18, 14, 44, 30);
    expect(jdUtcToUnixMs(unixMsToJdUtc(ms))).toBeCloseTo(ms, 0);
  });

  it('ΔT is about 64 s in 2000 and about 69 s in 2026', () => {
    expect(deltaTSeconds(2000)).toBeCloseTo(63.9, 0);
    expect(Math.abs(deltaTSeconds(2026) - 69.2)).toBeLessThan(2);
  });

  it('UTC ↔ TT round-trips to the millisecond', () => {
    const jd = 2461331.5;
    expect(ttToUtc(utcToTT(jd))).toBeCloseTo(jd, 8);
  });

  it('formats a TT JD back to a UTC Date', () => {
    const d = jdTTToDate(utcToTT(unixMsToJdUtc(Date.UTC(2026, 9, 18))));
    expect(d.toISOString().slice(0, 16)).toBe('2026-10-18T00:00');
  });
});
