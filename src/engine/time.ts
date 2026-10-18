/**
 * Time utilities. The simulation runs on Julian Date in Terrestrial / Barycentric
 * Dynamical Time (TT ≈ TDB to within 2 ms), which is the time scale JPL's
 * orbital elements and Horizons use. UTC is only used for display and for "now".
 */

export const J2000 = 2451545.0; // 2000-01-01 12:00 TT
export const DAYS_PER_CENTURY = 36525;
export const SECONDS_PER_DAY = 86400;
const UNIX_EPOCH_JD = 2440587.5; // 1970-01-01 00:00 UTC

/** Julian Date (UTC-based) for a JS timestamp in milliseconds. */
export function unixMsToJdUtc(ms: number): number {
  return ms / 86_400_000 + UNIX_EPOCH_JD;
}

export function jdUtcToUnixMs(jd: number): number {
  return (jd - UNIX_EPOCH_JD) * 86_400_000;
}

/**
 * ΔT = TT − UT in seconds: leap-second table from 1972, Espenak & Meeus
 * polynomials for 1900–1972, and a smooth long-term parabola outside.
 * The effect on planet positions is tiny (~70 s of motion) but it's cheap to get right.
 */
/** Leap-second epochs (decimal year) and TAI−UTC after each. */
const LEAP_SECONDS: ReadonlyArray<readonly [number, number]> = [
  [1972.0, 10], [1972.5, 11], [1973.0, 12], [1974.0, 13], [1975.0, 14], [1976.0, 15],
  [1977.0, 16], [1978.0, 17], [1979.0, 18], [1980.0, 19], [1981.5, 20], [1982.5, 21],
  [1983.5, 22], [1985.5, 23], [1988.0, 24], [1990.0, 25], [1991.0, 26], [1992.5, 27],
  [1993.5, 28], [1994.5, 29], [1996.0, 30], [1997.5, 31], [1999.0, 32], [2006.0, 33],
  [2009.0, 34], [2012.5, 35], [2015.5, 36], [2017.0, 37],
];

export function deltaTSeconds(year: number): number {
  const y = year;
  // 1972 onward: TT − UTC = 32.184 s + leap seconds (within ±0.9 s of TT − UT1).
  // Beyond the last leap second we hold it constant: future ΔT is unpredictable,
  // and the Earth's rotation has been running slightly fast since 2020.
  if (y >= 1972 && y < 2100) {
    let tai = 10;
    for (const [epoch, n] of LEAP_SECONDS) if (y >= epoch) tai = n;
    return 32.184 + tai;
  }
  if (y >= 1961 && y < 1972) {
    const t = y - 1975;
    return 45.45 + 1.067 * t - t ** 2 / 260 - t ** 3 / 718;
  }
  if (y >= 1941 && y < 1961) {
    const t = y - 1950;
    return 29.07 + 0.407 * t - t ** 2 / 233 + t ** 3 / 2547;
  }
  if (y >= 1920 && y < 1941) {
    const t = y - 1920;
    return 21.2 + 0.84493 * t - 0.0761 * t ** 2 + 0.0020936 * t ** 3;
  }
  if (y >= 1900 && y < 1920) {
    const t = y - 1900;
    return -2.79 + 1.494119 * t - 0.0598939 * t ** 2 + 0.0061966 * t ** 3 - 0.000197 * t ** 4;
  }
  const u = (y - 1820) / 100;
  return -20 + 32 * u * u;
}

function yearOfJd(jd: number): number {
  return 2000 + (jd - J2000) / 365.25;
}

/** UTC Julian Date → TT Julian Date. */
export function utcToTT(jdUtc: number): number {
  return jdUtc + deltaTSeconds(yearOfJd(jdUtc)) / SECONDS_PER_DAY;
}

/** TT Julian Date → UTC Julian Date (one fixed-point step is plenty). */
export function ttToUtc(jdTT: number): number {
  return jdTT - deltaTSeconds(yearOfJd(jdTT)) / SECONDS_PER_DAY;
}

/** Simulation "now": the current wall-clock instant expressed as JD(TT). */
export function nowJdTT(nowMs: number = Date.now()): number {
  return utcToTT(unixMsToJdUtc(nowMs));
}

/** Julian centuries since J2000 (TT). */
export function centuriesSinceJ2000(jdTT: number): number {
  return (jdTT - J2000) / DAYS_PER_CENTURY;
}

/** JS Date (UTC) for a simulation JD(TT). */
export function jdTTToDate(jdTT: number): Date {
  return new Date(jdUtcToUnixMs(ttToUtc(jdTT)));
}
