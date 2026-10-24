import { useEffect, useRef } from 'react';
import { store, useApp } from './appStore';

const SHORTCUTS: [string, string][] = [
  ['/', 'Search'],
  ['Click', 'Fly to a body'],
  ['Drag · scroll', 'Orbit · zoom'],
  ['Right-drag · Shift-drag', 'Pan (move around freely)'],
  ['H', 'Re-centre on the focused body'],
  ['Space', 'Play / pause'],
  ['[  ]', 'Slower / faster'],
  ['R', 'Reverse time'],
  ['T', 'Jump to now'],
  ['X', 'Toggle true scale'],
  ['M', 'Cycle how the Sun moves'],
  ['F', 'Free-fly camera (W A S D, Q / E, Shift)'],
  ['O · L · C', 'Orbits · labels · constellations'],
  ['D', 'Distance tool'],
  ['Esc', 'Close / deselect'],
  ['?', 'This help'],
];

function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="panel dialog" onClose={onClose} aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button className="close" onClick={onClose} aria-label="Close">×</button>
      </header>
      {children}
    </dialog>
  );
}

export function HelpDialog() {
  const open = useApp((s) => s.helpOpen);
  return (
    <Dialog open={open} onClose={() => store.set({ helpOpen: false })} title="Keyboard shortcuts">
      <dl className="shortcuts">
        {SHORTCUTS.map(([k, v]) => (
          <div className="row" key={k}>
            <dt><kbd>{k}</kbd></dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}

export function AboutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="About & sources">
      <div className="about">
        <p>Positions are computed live in your browser and checked against NASA/JPL Horizons by an automated test suite.</p>
        <ul>
          <li><strong>Planets:</strong> VSOP87 (Bretagnon &amp; Francou), within 3″ of Horizons; JPL Keplerian elements while it loads.</li>
          <li><strong>Moon:</strong> ELP/MPP02 lunar theory, within 1″. <strong>Pluto:</strong> Meeus' theory (1885–2099), within 1″.</li>
          <li><strong>Other moons:</strong> mean elements fitted to Horizons (2000–2026); most within 0.5°.</li>
          <li><strong>Asteroids &amp; comets:</strong> JPL Small-Body Database (via KDE KStars). The faint main-belt haze is an illustrative density fill resampled from real orbits.</li>
          <li><strong>Spacecraft:</strong> Voyager 1 &amp; 2 and New Horizons trajectories from Horizons; JWST shown at the Sun–Earth L2 point.</li>
          <li><strong>Stars:</strong> HYG v4.1 (CC BY-SA 4.0). <strong>Constellation lines:</strong> Stellarium (GPL-2.0+).</li>
          <li><strong>Textures:</strong> Solar System Scope (CC BY 4.0); Earth night lights: NASA Black Marble.</li>
          <li><strong>Solar motion:</strong> Schönrich, Binney &amp; Dehnen 2010; Eilers et al. 2019.</li>
          <li><strong>Theories in JS:</strong> the astronomia library (MIT).</li>
        </ul>
        <p className="muted-inline">See docs/ACCURACY.md in the project for tolerances and date ranges.</p>
      </div>
    </Dialog>
  );
}
