import { SimClock } from './clock';

function fakeNow() {
  let t = 0;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('SimClock', () => {
  it('advances by rate × wall time, independent of how often it is read', () => {
    const w = fakeNow();
    const c = new SimClock({ jd: 2451545, rate: 86400, now: w.now }); // 1 day per second
    w.advance(500);
    expect(c.jd).toBeCloseTo(2451545.5, 12);
    w.advance(500);
    expect(c.jd).toBeCloseTo(2451546, 12);
  });

  it('freezes exactly while paused and resumes from the same instant', () => {
    const w = fakeNow();
    const c = new SimClock({ jd: 100, rate: 86400, now: w.now });
    w.advance(1000);
    c.pause();
    const held = c.jd;
    w.advance(10_000);
    expect(c.jd).toBe(held);
    c.play();
    w.advance(1000);
    expect(c.jd).toBeCloseTo(held + 1, 12);
  });

  it('reverses without jumping', () => {
    const w = fakeNow();
    const c = new SimClock({ jd: 100, rate: 86400, now: w.now });
    w.advance(2000);
    c.reverse();
    expect(c.jd).toBeCloseTo(102, 12);
    w.advance(1000);
    expect(c.jd).toBeCloseTo(101, 12);
    expect(c.rate).toBe(-86400);
  });

  it('changes speed without jumping', () => {
    const w = fakeNow();
    const c = new SimClock({ jd: 0, rate: 86400, now: w.now });
    w.advance(1000);
    c.setRate(86400 * 10);
    expect(c.jd).toBeCloseTo(1, 12);
    w.advance(1000);
    expect(c.jd).toBeCloseTo(11, 12);
  });

  it('notifies subscribers on state changes', () => {
    const w = fakeNow();
    const c = new SimClock({ jd: 0, now: w.now });
    const seen: boolean[] = [];
    const off = c.subscribe((s) => seen.push(s.paused));
    c.pause();
    c.play();
    off();
    c.pause();
    expect(seen).toEqual([true, false]);
  });
});
