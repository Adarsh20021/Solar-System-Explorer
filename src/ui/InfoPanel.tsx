import { BODY_BY_ID, MOONS_OF } from '../data/bodies';
import type { Body } from '../data/types';
import { heliocentricAU, ephemerisSource } from '../engine/ephemeris';
import { siderealPeriodDays, AU_KM } from '../engine/orbits';
import { SPACECRAFT_BY_ID } from '../engine/spacecraft';
import { getCatalog, CLASS_INFO, periodYears } from '../engine/smallbodies';
import { getStars, getConstellations, starDistancePc, apparentMagnitude, PC_LY } from '../engine/stars';
import { jdTTToDate } from '../engine/time';
import { parseKey, targetHelioAU, targetName, targetColor } from '../scene/targets';
import { store, useApp, type TargetKey } from './appStore';
import { useSimJd } from './useClock';
import { formatDate, formatDistanceShort, formatLightTime, formatNumber, formatPeriod, formatRotation, formatSci } from './format';

const TYPE_LABEL: Record<Body['type'], string> = {
  star: 'Star', planet: 'Planet', 'dwarf-planet': 'Dwarf planet', moon: 'Moon', asteroid: 'Asteroid', comet: 'Comet', spacecraft: 'Spacecraft',
};

type Row = [string, React.ReactNode];

function distanceRows(key: TargetKey, jd: number): Row[] {
  const p = { x: 0, y: 0, z: 0 };
  if (!targetHelioAU(key, jd, p)) return [];
  const rSun = Math.hypot(p.x, p.y, p.z);
  const e = heliocentricAU('earth', jd);
  const rEarth = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z);
  const rows: Row[] = [];
  if (key !== 'body:sun') rows.push(['From the Sun', <>{formatDistanceShort(rSun)}<span className="muted">{formatLightTime(rSun)}</span></>]);
  if (key !== 'body:earth') rows.push(['From Earth', <>{formatDistanceShort(rEarth)}<span className="muted">{formatLightTime(rEarth)} for light/radio</span></>]);
  return rows;
}

function bodyRows(b: Body, jd: number): Row[] {
  const rows: Row[] = [['Type', b.parent && b.type === 'moon' ? `Moon of ${BODY_BY_ID.get(b.parent)!.name}` : TYPE_LABEL[b.type]]];
  rows.push(['Mean radius', `${formatNumber(b.radiusKm, b.radiusKm < 1000 ? 1 : 0)} km`]);
  if (b.massKg) rows.push(['Mass', `${formatSci(b.massKg)} kg`]);
  const period = b.orbit ? siderealPeriodDays(b.orbit) : b.periodDays;
  if (period && b.type !== 'star') rows.push(['Orbital period', formatPeriod(period)]);
  rows.push(['Rotation', b.synchronous ? `Tidally locked (${formatRotation(b.rotationPeriodHours)})` : formatRotation(b.rotationPeriodHours)]);
  if (b.type !== 'moon') rows.push(['Axial tilt', `${formatNumber(b.axialTiltDeg, 2)}°`]);
  const moons = MOONS_OF.get(b.id);
  if (moons) rows.push(['Major moons shown', moons.map((m) => m.name).join(', ')]);
  rows.push(...distanceRows(`body:${b.id}`, jd));
  rows.push(['Position from', <span className="muted-inline">{ephemerisSource(b, jd)}</span>]);
  return rows;
}

function InfoBody({ id, jd }: { id: string; jd: number }) {
  const b = BODY_BY_ID.get(id)!;
  return <Rows rows={bodyRows(b, jd)} note={b.notes} />;
}

function InfoSpacecraft({ id, jd }: { id: string; jd: number }) {
  const sc = SPACECRAFT_BY_ID.get(id)!;
  const p = { x: 0, y: 0, z: 0 };
  const q = { x: 0, y: 0, z: 0 };
  const launched = targetHelioAU(`sc:${id}`, jd, p);
  let speed = '';
  if (launched && targetHelioAU(`sc:${id}`, jd + 1, q)) {
    speed = `${formatNumber((Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) * AU_KM) / 86400, 1)} km/s relative to the Sun`;
  }
  const rows: Row[] = [
    ['Launched', formatDate(jdTTToDate(sc.launchJd))],
    ...(launched ? distanceRows(`sc:${id}`, jd) : [['Status', 'Not launched yet at this date'] as Row]),
  ];
  if (speed) rows.push(['Speed', speed]);
  rows.push(['Milestones', <ul className="milestones">{sc.milestones.map((m) => <li key={m.label}><button className="link" onClick={() => setTime(m.jd)}>{formatDate(jdTTToDate(m.jd))}</button> {m.label}</li>)}</ul>]);
  rows.push(['Position from', <span className="muted-inline">{sc.kind === 'l2' ? 'Computed Sun–Earth L2 point (approximate)' : 'JPL Horizons trajectory samples, interpolated'}</span>]);
  return <Rows rows={rows} note={sc.description} />;
}

function setTime(jd: number) {
  import('../simulation').then(({ clock }) => clock.setJd(jd));
}

function InfoSmallBody({ k, jd }: { k: number; jd: number }) {
  const cat = getCatalog();
  if (!cat) return null;
  const o = k * 7;
  const a = cat.el[o];
  const e = cat.el[o + 1];
  const rows: Row[] = [
    ['Class', CLASS_INFO[cat.cls[k]]?.label ?? cat.cls[k]],
    ['Orbit', `a = ${formatNumber(a, 3)} AU · e = ${formatNumber(e, 3)} · i = ${formatNumber(cat.el[o + 2], 1)}°`],
    ['Perihelion / aphelion', `${formatNumber(a * (1 - e), 2)} – ${formatNumber(a * (1 + e), 2)} AU`],
    ['Orbital period', `${formatNumber(periodYears(cat, k), 2)} years`],
  ];
  if (cat.diameterKm[k]) rows.push(['Diameter', `${formatNumber(cat.diameterKm[k]!, 1)} km`]);
  if (cat.H[k] != null) rows.push(['Absolute magnitude', `H = ${formatNumber(cat.H[k]!, 1)}`]);
  rows.push(...distanceRows(`sb:${k}`, jd));
  rows.push(['Position from', <span className="muted-inline">JPL Small-Body Database elements (two-body)</span>]);
  return <Rows rows={rows} />;
}

function InfoStar({ k }: { k: number }) {
  const s = getStars();
  if (!s) return null;
  const d = starDistancePc(s, k);
  const con = getConstellations().find((c) => c.abbr === s.con[k]);
  const year = new Date().getUTCFullYear() - Math.round(d * PC_LY);
  const rows: Row[] = [];
  if (s.name[k]) rows.push(['Designation', s.designation[k]]);
  if (con) rows.push(['Constellation', <>{con.name} <span className="muted-inline">(genitive {con.genitive}, the {con.english})</span></>]);
  rows.push(['Distance', <>{formatNumber(d * PC_LY, 2)} light-years<span className="muted">{formatNumber(d, 3)} parsecs</span></>]);
  rows.push(['Brightness from Earth', `magnitude ${formatNumber(s.data[k * 6 + 3], 2)}`]);
  const L = Math.pow(10, -0.4 * (s.data[k * 6 + 4] - 4.83));
  rows.push(['Luminosity', `${L >= 0.01 ? formatNumber(L, L < 10 ? 3 : 0) : L.toPrecision(2)} × the Sun (absolute magnitude ${formatNumber(s.data[k * 6 + 4], 2)})`]);
  if (s.spect[k]) rows.push(['Spectral type', s.spect[k]]);
  rows.push(['Light you see left it', year > 0 ? `around ${year}` : `${formatNumber(-year, 0)} BC`]);
  rows.push(['Seen from 10 pc', `magnitude ${formatNumber(apparentMagnitude(s.data[k * 6 + 4], 10), 2)}`]);
  return <Rows rows={rows} note="Star data: HYG v4.1 catalogue (Hipparcos, Yale, Gliese)." />;
}

function InfoConstellation({ abbr }: { abbr: string }) {
  const c = getConstellations().find((x) => x.abbr === abbr);
  if (!c) return null;
  return (
    <Rows
      rows={[
        ['Latin name', c.name],
        ['Genitive', <>{c.genitive} <span className="muted-inline">(as in “Alpha {c.genitive}”)</span></>],
        ['Meaning', c.english],
        ['Abbreviation', c.abbr],
        ['Stars in the figure', String(c.stars.length)],
      ]}
    />
  );
}

function Rows({ rows, note }: { rows: Row[]; note?: string }) {
  return (
    <>
      <dl>
        {rows.map(([k, v]) => (
          <div className="row" key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="note">{note}</p>}
    </>
  );
}

export function InfoPanel() {
  const key = useApp((s) => s.selected);
  const focus = useApp((s) => s.focus);
  const jd = useSimJd(4);
  if (!key) return null;
  const { kind, id } = parseKey(key);
  const b = kind === 'body' ? BODY_BY_ID.get(id) : undefined;
  const subtitle =
    b ? b.latinName : kind === 'sc' ? 'Spacecraft' : kind === 'sb' ? getCatalog()?.cls[Number(id)] && CLASS_INFO[getCatalog()!.cls[Number(id)]]?.label : kind === 'star' ? getStars()?.designation[Number(id)] : kind === 'con' ? 'Constellation' : '';
  const canFly = kind !== 'con' && focus !== key;

  return (
    <aside className="panel info-panel" aria-label={`${targetName(key)} details`} aria-live="polite">
      <header>
        <span className="swatch" style={{ background: targetColor(key) }} aria-hidden />
        <div>
          <h2>{targetName(key)}</h2>
          {subtitle && <div className={b ? 'latin' : 'subtitle'} lang={b ? 'la' : undefined}>{subtitle}</div>}
        </div>
        <button className="close" onClick={() => store.select(null)} aria-label="Close">×</button>
      </header>
      <div className="info-actions">
        {canFly && <button className="btn primary" onClick={() => store.flyTo(key)}>Fly to</button>}
        {kind !== 'con' && (
          <button className="btn" onClick={() => store.set({ measure: { open: true, a: key, b: store.get().measure.b, picking: store.get().measure.b ? null : 'b' } })}>
            Measure from here
          </button>
        )}
      </div>
      <div className="info-body">
        {kind === 'body' && <InfoBody id={id} jd={jd} />}
        {kind === 'sc' && <InfoSpacecraft id={id} jd={jd} />}
        {kind === 'sb' && <InfoSmallBody k={Number(id)} jd={jd} />}
        {kind === 'star' && <InfoStar k={Number(id)} />}
        {kind === 'con' && <InfoConstellation abbr={id} />}
      </div>
    </aside>
  );
}
