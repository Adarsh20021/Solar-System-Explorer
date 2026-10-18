import { store, useApp, type TargetKey } from './appStore';
import { useSimJd } from './useClock';
import { targetHelioAU, targetName } from '../scene/targets';
import { distanceRows } from './format';

function Endpoint({ which, value }: { which: 'a' | 'b'; value: TargetKey | null }) {
  const picking = useApp((s) => s.measure.picking === which);
  return (
    <button
      className={`endpoint${picking ? ' picking' : ''}`}
      onClick={() => store.set({ measure: { ...store.get().measure, picking: picking ? null : which } })}
      aria-pressed={picking}
    >
      <span className="ep-tag">{which.toUpperCase()}</span>
      <span className="ep-name">{picking ? 'Click a body or search…' : value ? targetName(value) : 'Choose…'}</span>
    </button>
  );
}

/** Distance tool: pick two bodies, get the live distance in km, AU and light-time. */
export function MeasurePanel() {
  const m = useApp((s) => s.measure);
  const jd = useSimJd(8);
  if (!m.open) return null;
  let rows: { label: string; value: string }[] = [];
  if (m.a && m.b) {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 0, y: 0, z: 0 };
    if (targetHelioAU(m.a, jd, a) && targetHelioAU(m.b, jd, b)) rows = distanceRows(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
  }
  return (
    <section className="panel measure-panel" aria-label="Distance tool">
      <header>
        <h3>Distance</h3>
        <button className="close" aria-label="Close distance tool" onClick={() => store.set({ measure: { open: false, a: null, b: null, picking: null } })}>×</button>
      </header>
      <div className="endpoints">
        <Endpoint which="a" value={m.a} />
        <button className="swap" aria-label="Swap" onClick={() => store.set({ measure: { ...m, a: m.b, b: m.a } })}>⇅</button>
        <Endpoint which="b" value={m.b} />
      </div>
      {rows.length > 0 ? (
        <dl className="measure-rows" aria-live="polite">
          {rows.map((r) => (
            <div className="row" key={r.label}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="hint">Pick two objects. The distance updates live as they move.</p>
      )}
    </section>
  );
}
