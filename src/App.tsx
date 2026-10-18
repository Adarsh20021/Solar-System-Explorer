import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Scene } from './scene/Scene';
import { overlay } from './scene/Overlay';
import { TimeControls } from './ui/TimeControls';
import { InfoPanel } from './ui/InfoPanel';
import { ViewPanel } from './ui/ViewPanel';
import { SearchBox } from './ui/SearchBox';
import { MeasurePanel } from './ui/MeasurePanel';
import { Toolbar, Announcer } from './ui/Toolbar';
import { HelpDialog } from './ui/Dialogs';
import { TourPanel } from './ui/Tour';
import { applyUrlState } from './ui/urlState';
import { loadPrecise, onPreciseReady } from './engine/precise';
import { loadCatalog } from './engine/smallbodies';
import { loadStars } from './engine/stars';
import { useApp } from './ui/appStore';

export function App() {
  const labels = useRef<HTMLDivElement>(null);
  const [precise, setPrecise] = useState(false);
  const free = useApp((s) => s.nav === 'free');
  // Adaptive resolution: drop the pixel ratio if the frame rate sags (phones, integrated GPUs).
  const [dpr, setDpr] = useState(Math.min(window.devicePixelRatio || 1, 1.75));

  useEffect(() => {
    overlay.root = labels.current;
    // Labels are clickable, but scrolling over one should still zoom the view.
    const forwardWheel = (e: WheelEvent) => {
      const canvas = document.querySelector('.app canvas');
      if (!canvas || e.target === canvas) return;
      e.preventDefault();
      canvas.dispatchEvent(new WheelEvent('wheel', e));
    };
    labels.current?.addEventListener('wheel', forwardWheel, { passive: false });
    loadPrecise();
    loadCatalog();
    loadStars().then(() => applyUrlState());
    const onHash = () => applyUrlState();
    window.addEventListener('hashchange', onHash);
    const off = onPreciseReady(() => setPrecise(true));
    return () => {
      window.removeEventListener('hashchange', onHash);
      labels.current?.removeEventListener('wheel', forwardWheel);
      off();
    };
  }, []);

  return (
    <div className={`app${free ? ' free' : ''}`}>
      <Canvas
        gl={{ logarithmicDepthBuffer: true, antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: [0, 170, 300], fov: 45, near: 1e-6, far: 1e13 }}
        dpr={dpr}
        aria-label="3D view of the Solar System"
      >
        <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))} onIncline={() => setDpr((d) => Math.min(Math.min(window.devicePixelRatio || 1, 1.75), d + 0.25))} />
        <Scene />
      </Canvas>
      <div ref={labels} className="labels" />
      <header className="topbar">
        <div className="brand">
          <h1>Solar System Explorer</h1>
          {!precise && <span className="badge">loading high-precision ephemeris…</span>}
        </div>
        <SearchBox />
        <Toolbar />
      </header>
      <ViewPanel />
      <InfoPanel />
      <MeasurePanel />
      <TourPanel />
      <TimeControls />
      <HelpDialog />
      <Announcer />
    </div>
  );
}
