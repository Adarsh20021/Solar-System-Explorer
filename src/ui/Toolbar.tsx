import { useEffect, useState } from 'react';
import { store, useApp } from './appStore';
import { shareUrl } from './urlState';
import { startTour } from './Tour';
import { AboutDialog } from './Dialogs';

export function Toolbar() {
  const measureOpen = useApp((s) => s.measure.open);
  const [about, setAbout] = useState(false);

  const toggleMeasure = () => {
    const m = store.get().measure;
    store.set({ measure: m.open ? { open: false, a: null, b: null, picking: null } : { open: true, a: store.get().selected, b: null, picking: store.get().selected ? 'b' : 'a' } });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '?') store.set({ helpOpen: !store.get().helpOpen });
      else if (e.key.toLowerCase() === 'd' && store.get().nav !== 'free') toggleMeasure();
      else if (e.key === 'Escape') {
        const s = store.get();
        if (s.measure.picking) store.set({ measure: { ...s.measure, picking: null } });
        else if (s.selected) store.select(null);
        if (s.nav === 'free') store.set({ nav: 'orbit' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const share = async () => {
    const url = shareUrl();
    try {
      await navigator.clipboard.writeText(url);
      store.set({ announce: 'Link copied: it opens this exact view and moment.' });
    } catch {
      window.prompt('Copy this link', url);
    }
  };

  return (
    <nav className="toolbar" aria-label="Tools">
      <button className={`tool${measureOpen ? ' on' : ''}`} onClick={toggleMeasure} title="Distance tool (D)" aria-pressed={measureOpen}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M3 17.3 17.3 3l3.7 3.7L6.7 21 3 17.3Zm4-1.1 1.4 1.4 1-1-1.4-1.4-1 1Zm2.8-2.8 2 2 1-1-2-2-1 1Zm2.9-2.9 1.4 1.4 1-1-1.4-1.4-1 1Zm2.8-2.8 2 2 1-1-2-2-1 1Z" /></svg>
        <span>Measure</span>
      </button>
      <button className="tool" onClick={startTour} title="Guided tour">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M12 2 4 6v6c0 5 3.4 9.3 8 10 4.6-.7 8-5 8-10V6l-8-4Zm-1 14-4-4 1.4-1.4 2.6 2.6 5.6-5.6L18 9l-7 7Z" /></svg>
        <span>Tour</span>
      </button>
      <button className="tool" onClick={share} title="Copy a link to this view">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7l-6.7 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1Z" /></svg>
        <span>Share</span>
      </button>
      <button className="tool icon" onClick={() => store.set({ helpOpen: true })} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">?</button>
      <button className="tool icon" onClick={() => setAbout(true)} title="About & sources" aria-label="About and sources">i</button>
      <AboutDialog open={about} onClose={() => setAbout(false)} />
    </nav>
  );
}

export function Announcer() {
  const msg = useApp((s) => s.announce);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!msg) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return (
    <div className={`toast${visible ? ' show' : ''}`} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
