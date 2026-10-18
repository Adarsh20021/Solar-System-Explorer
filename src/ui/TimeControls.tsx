import { useEffect, useState } from 'react';
import { clock } from '../simulation';
import { jdTTToDate, unixMsToJdUtc, utcToTT } from '../engine/time';
import { useClockState, useSimJd } from './useClock';
import { formatRate, formatUtc } from './format';

/** Clock speeds in simulation seconds per real second. */
export const SPEEDS = [1, 60, 3600, 86400, 7 * 86400, 30.436875 * 86400, 365.25 * 86400, 10 * 365.25 * 86400];

function stepSpeed(dir: 1 | -1) {
  const sign = clock.rate < 0 ? -1 : 1;
  const mag = Math.abs(clock.rate);
  let i = SPEEDS.findIndex((s) => s >= mag - 1e-9);
  if (i === -1) i = SPEEDS.length - 1;
  const next = Math.min(SPEEDS.length - 1, Math.max(0, i + dir));
  clock.setRate(sign * SPEEDS[next]);
}

export function TimeControls() {
  const { rate, paused } = useClockState();
  const jd = useSimJd(20);
  const date = jdTTToDate(jd);
  const { date: dateText, time } = formatUtc(date);
  const year = 2000 + (jd - 2451545) / 365.25;
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        clock.togglePause();
      } else if (e.key === ']' || e.key === '.') stepSpeed(1);
      else if (e.key === '[' || e.key === ',') stepSpeed(-1);
      else if (e.key.toLowerCase() === 'r') clock.reverse();
      else if (e.key.toLowerCase() === 't') clock.today();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const iso = Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);

  return (
    <div className="panel time-controls" role="group" aria-label="Time controls">
      <div className="time-readout">
        {editing ? (
          <input
            type="date"
            className="date-input"
            defaultValue={iso}
            min="1000-01-01"
            max="3000-12-31"
            autoFocus
            aria-label="Jump to date"
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
            onChange={(e) => {
              const ms = Date.parse(`${e.target.value}T00:00:00Z`);
              if (!Number.isNaN(ms)) clock.setJd(utcToTT(unixMsToJdUtc(ms)));
            }}
          />
        ) : (
          <button className="time-date" onClick={() => setEditing(true)} title="Jump to a date">
            {dateText}
          </button>
        )}
        <div className="time-sub">
          <span>{time}</span>
          <span className="dot">·</span>
          <span title="Julian Date (TT)">JD {jd.toFixed(3)}</span>
        </div>
        {(year < 1800 || year > 2050) && (
          <div className="warn" role="status">
            Outside 1800–2050: planet positions use VSOP87 (good for millennia), but moons and spacecraft are approximate.
          </div>
        )}
      </div>
      <div className="time-buttons">
        <button onClick={() => clock.reverse()} className={rate < 0 ? 'on' : ''} title="Reverse time (R)" aria-label="Reverse time">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M11 6 3 12l8 6V6Zm10 0-8 6 8 6V6Z" /></svg>
        </button>
        <button onClick={() => stepSpeed(-1)} title="Slower ([)" aria-label="Slower">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M5 11h14v2H5z" /></svg>
        </button>
        <button onClick={() => clock.togglePause()} className="primary" title="Play / pause (Space)" aria-label={paused ? 'Play' : 'Pause'}>
          {paused ? <svg viewBox="0 0 24 24" aria-hidden><path d="M7 5v14l12-7L7 5Z" /></svg> : <svg viewBox="0 0 24 24" aria-hidden><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>}
        </button>
        <button onClick={() => stepSpeed(1)} title="Faster (])" aria-label="Faster">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" /></svg>
        </button>
        <div className="rate" aria-live="polite">{paused ? 'paused' : formatRate(rate)}</div>
        <button onClick={() => clock.today()} className="today" title="Jump to now (T)">
          Today
        </button>
      </div>
    </div>
  );
}
