import { useEffect } from 'react';
import { clock } from '../simulation';
import { getStars } from '../engine/stars';
import type { MotionMode } from '../engine/motion';
import type { ScaleMode } from '../engine/scale';
import { store, useApp } from './appStore';

type Step = { title: string; text: string; focus: string | (() => string | null); scale: ScaleMode; sun: MotionMode; rate: number; layers?: Partial<ReturnType<typeof store.get>['layers']> };

const DAY = 86400;
const proxima = () => {
  const s = getStars();
  const k = s ? s.name.indexOf('Proxima Centauri') : -1;
  return k >= 0 ? `star:${k}` : null;
};

export const TOUR: Step[] = [
  { title: 'The Solar System, right now', text: 'Every planet is where it really is today, computed from the VSOP87 theory. Distances are compressed so it all fits; directions are exact.', focus: 'body:sun', scale: 'compressed', sun: 'rest', rate: 7 * DAY },
  { title: 'Earth and the Moon', text: "Earth spins on its 23.4° tilt with real night lights on the dark side. The Moon is placed by the ELP lunar theory, within a fraction of an arcsecond of NASA's.", focus: 'body:earth', scale: 'compressed', sun: 'rest', rate: 1800 },
  { title: "Jupiter's dancing moons", text: 'Io, Europa and Ganymede are locked in a 1 : 2 : 4 resonance: for every Ganymede orbit, Europa makes two and Io four.', focus: 'body:jupiter', scale: 'compressed', sun: 'rest', rate: 0.5 * DAY },
  { title: "Saturn's rings", text: 'Ring radii come from measurements: the bright B ring, the dark Cassini Division, the A ring with the Encke Gap. Watch the planet cast its shadow across them.', focus: 'body:saturn', scale: 'compressed', sun: 'rest', rate: 1800 },
  { title: 'Pluto and Charon', text: "Charon is half Pluto's size, and the two keep the same faces turned to each other. Pluto's orbit is tilted 17° and crosses inside Neptune's.", focus: 'body:pluto', scale: 'compressed', sun: 'rest', rate: DAY },
  { title: 'Voyager 1', text: 'Launched in 1977, it flew past Jupiter and Saturn and is now over 165 AU away, in interstellar space. Its path comes from NASA/JPL Horizons.', focus: 'sc:voyager1', scale: 'compressed', sun: 'rest', rate: 365.25 * DAY },
  { title: 'The Sun is moving', text: 'Relative to nearby stars the Sun drifts at ~18 km/s. The planets follow, tracing slanted spirals: their orbital plane is tilted ~60° to the galaxy.', focus: 'body:sun', scale: 'compressed', sun: 'local', rate: 30 * DAY },
  { title: 'To the stars', text: 'In true scale the planets shrink to specks. The nearest star, Proxima Centauri, is 4.2 light-years away: 268,000 times farther than the Sun.', focus: proxima, scale: 'true', sun: 'rest', rate: DAY },
];

function apply(i: number) {
  const s = TOUR[i];
  store.set({ scale: s.scale });
  store.setMode(s.sun);
  clock.setRate(s.rate);
  clock.play();
  const f = typeof s.focus === 'function' ? s.focus() : s.focus;
  if (f) store.flyTo(f);
}

export function startTour() {
  store.set({ tourStep: 0 });
}

export function TourPanel() {
  const step = useApp((s) => s.tourStep);
  useEffect(() => {
    if (step !== null) apply(step);
  }, [step]);
  if (step === null) return null;
  const s = TOUR[step];
  const go = (n: number) => store.set({ tourStep: n });
  return (
    <section className="panel tour" aria-label="Guided tour" aria-live="polite">
      <div className="tour-count">
        Tour · {step + 1} / {TOUR.length}
      </div>
      <h3>{s.title}</h3>
      <p>{s.text}</p>
      <div className="tour-buttons">
        <button className="btn" onClick={() => store.set({ tourStep: null })}>End tour</button>
        <span className="spacer" />
        {step > 0 && <button className="btn" onClick={() => go(step - 1)}>Back</button>}
        {step < TOUR.length - 1 ? (
          <button className="btn primary" onClick={() => go(step + 1)} autoFocus>Next</button>
        ) : (
          <button className="btn primary" onClick={() => store.set({ tourStep: null })}>Finish</button>
        )}
      </div>
    </section>
  );
}
