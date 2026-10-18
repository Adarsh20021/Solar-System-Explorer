const nf = (digits: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function formatNumber(n: number, digits = 0): string {
  return nf(digits).format(n);
}

export function formatSci(n: number): string {
  const [m, e] = n.toExponential(3).split('e');
  return `${m} × 10${superscript(Number(e))}`;
}

function superscript(n: number): string {
  const map: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(n).split('').map((c) => map[c] ?? c).join('');
}

export function formatPeriod(days: number): string {
  if (days < 1000) return `${formatNumber(days, 2)} days`;
  return `${formatNumber(days / 365.25, 2)} years`;
}

export function formatRotation(hours: number): string {
  const retro = hours < 0 ? ' (retrograde)' : '';
  const h = Math.abs(hours);
  if (h >= 48) return `${formatNumber(h / 24, 2)} days${retro}`;
  return `${formatNumber(h, 2)} hours${retro}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatUtc(d: Date): { date: string; time: string } {
  if (Number.isNaN(d.getTime())) return { date: '—', time: '' };
  const y = d.getUTCFullYear();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${y < 0 ? `${-y} BC` : y}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`,
  };
}

/** Human label for a clock rate in sim-seconds per real second. */
export function formatRate(rate: number): string {
  const r = Math.abs(rate);
  const sign = rate < 0 ? '−' : '';
  const units: [number, string][] = [
    [365.25 * 86400, 'yr'],
    [30.436875 * 86400, 'mo'],
    [7 * 86400, 'wk'],
    [86400, 'day'],
    [3600, 'hr'],
    [60, 'min'],
  ];
  if (r === 1) return `${sign}real time`;
  for (const [s, u] of units) {
    if (r >= s) {
      const v = r / s;
      return `${sign}${Number.isInteger(v) ? v : v.toFixed(1)} ${u}/s`;
    }
  }
  return `${sign}${r}×`;
}

const AU_KM_F = 149_597_870.7;
const LIGHT_SECONDS_PER_AU = 499.004_783_8;
const LY_AU_F = 63_241.077;
const PC_AU_F = 206_264.806;

/** Compact distance for labels: km, million km, AU or light-years. */
export function formatDistanceShort(au: number): string {
  const km = au * AU_KM_F;
  if (km < 1e6) return `${formatNumber(km, 0)} km`;
  if (au < 0.1) return `${formatNumber(km / 1e6, 2)} million km`;
  if (au < 2000) return `${formatNumber(au, au < 10 ? 3 : 2)} AU`;
  return `${formatNumber(au / LY_AU_F, au / LY_AU_F < 10 ? 3 : 2)} ly`;
}

/** Light travel time for a distance in AU, in the most natural unit. */
export function formatLightTime(au: number): string {
  const s = au * LIGHT_SECONDS_PER_AU;
  if (s < 1) return `${formatNumber(s * 1000, 1)} light-milliseconds`;
  if (s < 90) return `${formatNumber(s, 2)} light-seconds`;
  if (s < 5400) return `${formatNumber(s / 60, 2)} light-minutes`;
  if (s < 86400 * 2) return `${formatNumber(s / 3600, 2)} light-hours`;
  if (s < 86400 * 365.25 * 0.5) return `${formatNumber(s / 86400, 1)} light-days`;
  return `${formatNumber(au / LY_AU_F, 3)} light-years`;
}

export function distanceRows(au: number): { label: string; value: string }[] {
  const rows = [
    { label: 'Kilometres', value: `${formatNumber(au * AU_KM_F, 0)} km` },
    { label: 'Astronomical units', value: `${formatNumber(au, au < 1 ? 6 : 4)} AU` },
    { label: 'Light travel time', value: formatLightTime(au) },
  ];
  if (au > 1000) {
    rows.push({ label: 'Light-years', value: `${formatNumber(au / LY_AU_F, 4)} ly` });
    rows.push({ label: 'Parsecs', value: `${formatNumber(au / PC_AU_F, 4)} pc` });
  }
  return rows;
}

export function formatDate(d: Date): string {
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
