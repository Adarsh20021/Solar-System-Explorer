import { useEffect, useState } from 'react';
import { MOTION_INFO, speedKmS, type MotionMode } from '../engine/motion';
import { store, useApp, type Layers } from './appStore';
import { formatNumber } from './format';

const MODES: MotionMode[] = ['rest', 'local', 'galactic'];
const MIN_YEARS = 0.25;
const MAX_YEARS = 100;
const toSlider = (y: number) => Math.log(y / MIN_YEARS) / Math.log(MAX_YEARS / MIN_YEARS);
const fromSlider = (s: number) => MIN_YEARS * Math.pow(MAX_YEARS / MIN_YEARS, s);
const formatYears = (y: number) => (y < 1 ? `${Math.round(y * 12)} months` : `${formatNumber(y, y < 10 ? 1 : 0)} years`);

function chooseMode(mode: MotionMode) {
  // Trails are computed analytically, so they show without the clock running.
  store.setMode(mode);
}

const LAYERS: [keyof Layers, string][] = [
  ['orbits', 'Orbits'],
  ['labels', 'Labels'],
  ['moons', 'Moons'],
  ['asteroids', 'Asteroids'],
  ['comets', 'Comets'],
  ['spacecraft', 'Spacecraft'],
  ['stars', 'Stars'],
  ['constellations', 'Constellations'],
  ['milkyWay', 'Milky Way'],
  ['nightLights', 'Earth night lights'],
  ['bloom', 'Glow (bloom)'],
];

export function ViewPanel() {
  const mode = useApp((s) => s.mode);
  const scale = useApp((s) => s.scale);
  const nav = useApp((s) => s.nav);
  const layers = useApp((s) => s.layers);
  const years = useApp((s) => s.trailYears[s.mode]);
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 860);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'm') chooseMode(MODES[(MODES.indexOf(store.get().mode) + 1) % MODES.length]);
      else if (k === 'o') store.setLayer('orbits', !store.get().layers.orbits);
      else if (k === 'l') store.setLayer('labels', !store.get().layers.labels);
      else if (k === 'x') store.set({ scale: store.get().scale === 'true' ? 'compressed' : 'true' });
      else if (k === 'f') store.set({ nav: store.get().nav === 'free' ? 'orbit' : 'free' });
      else if (k === 'c') store.setLayer('constellations', !store.get().layers.constellations);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <section className={`panel view-panel${open ? '' : ' collapsed'}`} aria-label="View settings">
      <button className="panel-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        View <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <>
          <div className="group">
            <div className="group-label">Scale <kbd>X</kbd></div>
            <div className="segmented two" role="radiogroup" aria-label="Scale">
              <button role="radio" aria-checked={scale === 'compressed'} className={scale === 'compressed' ? 'on' : ''} onClick={() => store.set({ scale: 'compressed' })}>Readable</button>
              <button role="radio" aria-checked={scale === 'true'} className={scale === 'true' ? 'on' : ''} onClick={() => store.set({ scale: 'true' })}>True scale</button>
            </div>
            <p className="view-desc">
              {scale === 'true'
                ? 'Real sizes and distances. Planets become specks; zoom out to reach the stars.'
                : 'Distances compressed (√r) and bodies enlarged so everything fits. Directions are exact.'}
            </p>
          </div>
          <div className="group">
            <div className="group-label">The Sun <kbd>M</kbd></div>
            <div className="segmented" role="radiogroup" aria-label="How the Sun moves">
              {MODES.map((m) => (
                <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''} onClick={() => chooseMode(m)}>
                  {MOTION_INFO[m].short}
                </button>
              ))}
            </div>
            <p className="view-desc">{MOTION_INFO[mode].description}</p>
            {mode !== 'rest' && (
              <label className="slider">
                <span>
                  Trail <strong>{formatYears(years)}</strong>
                  <span className="muted"> · Sun at {formatNumber(speedKmS(mode), 0)} km/s</span>
                </span>
                <input type="range" min={0} max={1} step={0.001} value={toSlider(years)} onChange={(e) => store.setTrailYears(fromSlider(Number(e.target.value)))} aria-label="Trail length" />
              </label>
            )}
          </div>
          <div className="group">
            <div className="group-label">Camera <kbd>F</kbd></div>
            <div className="segmented two" role="radiogroup" aria-label="Camera mode">
              <button role="radio" aria-checked={nav === 'orbit'} className={nav === 'orbit' ? 'on' : ''} onClick={() => store.set({ nav: 'orbit' })}>Orbit</button>
              <button role="radio" aria-checked={nav === 'free'} className={nav === 'free' ? 'on' : ''} onClick={() => store.set({ nav: 'free' })}>Free-fly</button>
            </div>
            {nav === 'free' && <p className="view-desc">W A S D to move, Q / E down and up, Shift to boost, drag to look. Speed adapts to the nearest body.</p>}
          </div>
          <div className="group">
            <div className="group-label">Show</div>
            <div className="layers">
              {LAYERS.map(([k, label]) => (
                <label key={k} className="toggle">
                  <input type="checkbox" checked={layers[k]} onChange={(e) => store.setLayer(k, e.target.checked)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
