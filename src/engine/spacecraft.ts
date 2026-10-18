import { VOYAGER_1, VOYAGER_2, NEW_HORIZONS, type TrajectoryRow } from '../data/spacecraftTrajectories';
import type { Vec3 } from './orbits';
import { unixMsToJdUtc } from './time';

/** Calendar date (UTC midnight) → JD. */
const d = (iso: string) => unixMsToJdUtc(Date.parse(`${iso}T00:00:00Z`));

export type Spacecraft = {
  id: string;
  name: string;
  launchJd: number;
  color: string;
  rows?: TrajectoryRow[];
  /** For craft parked near Earth (JWST), position is computed instead. */
  kind: 'trajectory' | 'l2';
  description: string;
  milestones: { jd: number; label: string }[];
};

export const SPACECRAFT: Spacecraft[] = [
  {
    id: 'voyager1', name: 'Voyager 1', launchJd: d('1977-09-05'), color: '#ffd27a', rows: VOYAGER_1, kind: 'trajectory',
    description: 'Launched 5 Sep 1977. Flew past Jupiter (1979) and Saturn (1980), then entered interstellar space in August 2012. The most distant human-made object.',
    milestones: [
      { jd: d('1979-03-05'), label: 'Jupiter flyby' },
      { jd: d('1980-11-12'), label: 'Saturn flyby' },
      { jd: d('2012-08-25'), label: 'Crossed the heliopause' },
    ],
  },
  {
    id: 'voyager2', name: 'Voyager 2', launchJd: d('1977-08-20'), color: '#9fd0ff', rows: VOYAGER_2, kind: 'trajectory',
    description: 'Launched 20 Aug 1977. The only spacecraft to visit Uranus (1986) and Neptune (1989); entered interstellar space in November 2018.',
    milestones: [
      { jd: d('1979-07-09'), label: 'Jupiter flyby' },
      { jd: d('1981-08-26'), label: 'Saturn flyby' },
      { jd: d('1986-01-24'), label: 'Uranus flyby' },
      { jd: d('1989-08-25'), label: 'Neptune flyby' },
      { jd: d('2018-11-05'), label: 'Crossed the heliopause' },
    ],
  },
  {
    id: 'newhorizons', name: 'New Horizons', launchJd: d('2006-01-19'), color: '#c7f0a8', rows: NEW_HORIZONS, kind: 'trajectory',
    description: 'Launched 19 Jan 2006. First close look at Pluto (14 Jul 2015) and Kuiper belt object Arrokoth (1 Jan 2019).',
    milestones: [
      { jd: d('2007-02-28'), label: 'Jupiter gravity assist' },
      { jd: d('2015-07-14'), label: 'Pluto flyby' },
      { jd: d('2019-01-01'), label: 'Arrokoth flyby' },
    ],
  },
  {
    id: 'jwst', name: 'James Webb Space Telescope', launchJd: d('2021-12-25'), color: '#f5b0e0', kind: 'l2',
    description: 'Launched 25 Dec 2021; orbits the Sun–Earth L2 point, 1.5 million km beyond Earth. Shown at L2 itself (its real halo orbit wanders ~800,000 km around it).',
    milestones: [{ jd: d('2022-01-24'), label: 'Arrived at L2' }],
  },
];

export const SPACECRAFT_BY_ID = new Map(SPACECRAFT.map((s) => [s.id, s]));

function bisect(rows: TrajectoryRow[], jd: number): number {
  let lo = 0;
  let hi = rows.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (rows[mid][0] <= jd) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Heliocentric position (AU) by cubic Hermite interpolation of Horizons samples,
 * with tangents from finite differences. Beyond the last sample, extrapolates
 * along the final velocity (these craft now coast in nearly straight lines).
 * Returns false before the first sample.
 */
export function trajectoryPosition(rows: TrajectoryRow[], jd: number, out: Vec3): boolean {
  if (jd < rows[0][0]) return false;
  const n = rows.length;
  if (jd >= rows[n - 1][0]) {
    const a = rows[n - 2];
    const b = rows[n - 1];
    const f = (jd - b[0]) / (b[0] - a[0]);
    out.x = b[1] + (b[1] - a[1]) * f;
    out.y = b[2] + (b[2] - a[2]) * f;
    out.z = b[3] + (b[3] - a[3]) * f;
    return true;
  }
  const i = bisect(rows, jd);
  const p0 = rows[i];
  const p1 = rows[i + 1];
  const h = p1[0] - p0[0];
  const t = (jd - p0[0]) / h;
  const tangent = (k: number, c: 1 | 2 | 3) => {
    const prev = rows[Math.max(0, k - 1)];
    const next = rows[Math.min(n - 1, k + 1)];
    return ((next[c] - prev[c]) / (next[0] - prev[0])) * h;
  };
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  const comp = (c: 1 | 2 | 3) => h00 * p0[c] + h10 * tangent(i, c) + h01 * p1[c] + h11 * tangent(i + 1, c);
  out.x = comp(1);
  out.y = comp(2);
  out.z = comp(3);
  return true;
}
