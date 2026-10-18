#!/usr/bin/env node
/**
 * Builds the runtime data files in public/data from public sources:
 *
 *   HYG star database v4.1 (CC BY-SA 4.0)          → stars.json
 *   Stellarium "modern_iau" sky culture (GPL-2.0+)  → constellations.json
 *   JPL Small-Body Database extracts shipped with
 *   KDE KStars (asteroids.dat / comets.dat)         → smallbodies.json, src/data/generated/dwarfElements.ts
 *
 * Sources are cached in data-src/ and downloaded if missing. Run: npm run data
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONSTELLATIONS, GREEK } from './constellation-names.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'data-src');
const OUT = path.join(root, 'public', 'data');
fs.mkdirSync(SRC, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const SOURCES = {
  'hyg.csv': 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv',
  'const_iau.json': 'https://raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/modern_iau/index.json',
  'asteroids.dat': 'https://raw.githubusercontent.com/KDE/kstars/master/kstars/data/asteroids.dat',
  'comets.dat': 'https://raw.githubusercontent.com/KDE/kstars/master/kstars/data/comets.dat',
};

async function source(name) {
  const p = path.join(SRC, name);
  if (!fs.existsSync(p)) {
    console.log(`Downloading ${name}…`);
    const res = await fetch(SOURCES[name]);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    fs.writeFileSync(p, Buffer.from(await res.arrayBuffer()));
  }
  return fs.readFileSync(p, 'utf8');
}

const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const OBL = (23.43927944 * Math.PI) / 180;
const ce = Math.cos(OBL);
const se = Math.sin(OBL);

/** Minimal RFC-4180 CSV parser (HYG has quoted fields). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const SUPERSCRIPT = { 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

function bayerName(bayer, con) {
  const m = /^([A-Za-z]+)(?:-(\d))?$/.exec(bayer);
  const c = CONSTELLATIONS[con];
  if (!m || !c) return null;
  const g = GREEK[m[1]];
  if (!g) return null;
  const sup = m[2] ? SUPERSCRIPT[m[2]] : '';
  return { latin: `${g[0]}${sup} ${c[1]}`, short: `${g[1]}${sup} ${con}` };
}

async function buildStars() {
  const constJson = JSON.parse(await source('const_iau.json'));
  const lineHips = new Set();
  for (const c of constJson.constellations) for (const line of c.lines) for (const h of line) lineHips.add(h);

  const rows = parseCsv(await source('hyg.csv'));
  const head = rows[0];
  const col = Object.fromEntries(head.map((h, i) => [h, i]));
  const stars = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length < head.length) continue;
    const id = Number(row[col.id]);
    if (id === 0) continue; // the Sun
    const dist = Number(row[col.dist]);
    const mag = Number(row[col.mag]);
    const hip = row[col.hip] ? Number(row[col.hip]) : 0;
    if (!(dist > 0) || dist >= 100000) continue;
    if (!(mag <= 6.5 || dist <= 20 || lineHips.has(hip))) continue;
    // Equatorial (ICRS) parsecs → ecliptic J2000 parsecs.
    const x = Number(row[col.x]);
    const y = Number(row[col.y]);
    const z = Number(row[col.z]);
    const ex = x;
    const ey = y * ce + z * se;
    const ez = -y * se + z * ce;
    const con = row[col.con];
    const proper = row[col.proper];
    const b = row[col.bayer] ? bayerName(row[col.bayer], con) : null;
    const flam = row[col.flam] && CONSTELLATIONS[con] ? `${row[col.flam]} ${CONSTELLATIONS[con][1]}` : '';
    const gl = row[col.gl];
    const designation = b?.latin || flam || gl || (hip ? `HIP ${hip}` : row[col.hd] ? `HD ${row[col.hd]}` : `HYG ${id}`);
    stars.push({
      hip,
      p: [round(ex, 4), round(ey, 4), round(ez, 4)],
      m: round(mag, 2),
      M: round(Number(row[col.absmag]), 2),
      ci: row[col.ci] ? round(Number(row[col.ci]), 2) : 0.65,
      n: proper || '',
      d: designation,
      c: con,
      s: row[col.spect] || '',
    });
  }
  stars.sort((a, b) => a.m - b.m);

  const hipIndex = new Map(stars.map((s, i) => [s.hip, i]).filter(([h]) => h));
  const constellations = [];
  let missing = 0;
  for (const c of constJson.constellations) {
    const abbr = c.id.split(' ').pop();
    const names = CONSTELLATIONS[abbr];
    if (!names) { console.warn('Unknown constellation', c.id); continue; }
    const segs = [];
    const members = new Set();
    for (const line of c.lines) {
      for (let i = 0; i < line.length - 1; i++) {
        const a = hipIndex.get(line[i]);
        const bb = hipIndex.get(line[i + 1]);
        if (a === undefined || bb === undefined) { missing++; continue; }
        segs.push(a, bb);
        members.add(a).add(bb);
      }
    }
    constellations.push({ abbr, name: names[0], genitive: names[1], english: names[2], segs, stars: [...members] });
  }
  for (const abbr of Object.keys(CONSTELLATIONS)) {
    if (!constellations.find((c) => c.abbr === abbr)) constellations.push({ abbr, name: CONSTELLATIONS[abbr][0], genitive: CONSTELLATIONS[abbr][1], english: CONSTELLATIONS[abbr][2], segs: [], stars: [] });
  }

  const out = {
    source: 'HYG v4.1 (astronexus, CC BY-SA 4.0). Positions: ecliptic J2000, parsecs, heliocentric.',
    fields: ['x', 'y', 'z', 'mag', 'absmag', 'ci'],
    data: stars.flatMap((s) => [...s.p, s.m, s.M, s.ci]),
    hip: stars.map((s) => s.hip),
    name: stars.map((s) => s.n),
    designation: stars.map((s) => s.d),
    con: stars.map((s) => s.c),
    spect: stars.map((s) => s.s),
  };
  fs.writeFileSync(path.join(OUT, 'stars.json'), JSON.stringify(out));
  fs.writeFileSync(
    path.join(OUT, 'constellations.json'),
    JSON.stringify({ source: 'Stellarium modern_iau sky culture (GPL-2.0-or-later); names: IAU.', constellations }),
  );
  console.log(`stars: ${stars.length} (${stars.filter((s) => s.n).length} named), constellations: ${constellations.length}, missing line stars: ${missing}`);
}

/** "     1 Ceres (A801 AA)" → "1 Ceres"; "  (2015 BP641)" → "2015 BP641"; "12345 (1993 AB)" kept. */
function cleanAsteroidName(raw) {
  const s = raw.trim();
  let m = /^\((.+)\)$/.exec(s);
  if (m) return m[1];
  m = /^(\d+) ([^(]+?) \((.+)\)$/.exec(s);
  if (m) return `${m[1]} ${m[2]}`;
  return s;
}

const MJD0 = 2400000.5;
const GAUSS = 0.01720209895; // rad/day, k

async function buildSmallBodies() {
  const ast = JSON.parse(await source('asteroids.dat'));
  const com = JSON.parse(await source('comets.dat'));
  const fa = Object.fromEntries(ast.fields.map((f, i) => [f, i]));
  const fc = Object.fromEntries(com.fields.map((f, i) => [f, i]));

  const asteroids = { name: [], cls: [], H: [], diam: [], el: [] };
  const dwarfs = {};
  const DWARFS = { '1 Ceres': 'ceres', '136199 Eris': 'eris', '136108 Haumea': 'haumea', '136472 Makemake': 'makemake', '134340 Pluto': 'pluto' };
  for (const r of ast.data) {
    const name = cleanAsteroidName(r[fa.full_name]);
    const a = Number(r[fa.a]);
    const e = Number(r[fa.e]);
    if (!(a > 0) || !(e >= 0 && e < 1)) continue;
    const epoch = Number(r[fa.epoch_mjd]) + MJD0;
    const el = [round(a, 7), round(e, 7), round(Number(r[fa.i]), 5), round(Number(r[fa.om]), 5), round(Number(r[fa.w]), 5), round(Number(r[fa.ma]), 5), round(epoch, 2)];
    const key = Object.keys(DWARFS).find((k) => name.startsWith(k));
    if (key) dwarfs[DWARFS[key]] = { name, el };
    asteroids.name.push(name);
    asteroids.cls.push(r[fa.class]);
    asteroids.H.push(r[fa.H] ? Number(r[fa.H]) : null);
    asteroids.diam.push(r[fa.diameter] ? Number(r[fa.diameter]) : null);
    asteroids.el.push(...el);
  }

  const comets = { name: [], cls: [], diam: [], el: [] };
  for (const r of com.data) {
    const q = Number(r[fc.q]);
    const e = Number(r[fc.e]);
    if (!(q > 0) || !(e >= 0 && e < 0.9995)) continue; // closed orbits only
    const a = q / (1 - e);
    if (a > 3000) continue;
    const tp = Number(r[fc.tp]);
    comets.name.push(r[fc.full_name].trim());
    comets.cls.push(r[fc.class]);
    comets.diam.push(r[fc.diameter] ? Number(r[fc.diameter]) : null);
    // Store as (a, e, i, Ω, ω, M at epoch, epoch) with epoch = perihelion time, M = 0.
    comets.el.push(round(a, 6), round(e, 8), round(Number(r[fc.i]), 5), round(Number(r[fc.om]), 5), round(Number(r[fc.w]), 5), 0, round(tp, 5));
  }

  const out = {
    source: 'NASA/JPL Small-Body Database (via KDE KStars data files). Heliocentric ecliptic J2000 osculating elements.',
    elementFields: ['a_AU', 'e', 'i_deg', 'node_deg', 'argPeri_deg', 'M_deg', 'epoch_JD_TDB'],
    asteroids,
    comets,
  };
  fs.writeFileSync(path.join(OUT, 'smallbodies.json'), JSON.stringify(out));

  const gen = path.join(root, 'src', 'data', 'generated');
  fs.mkdirSync(gen, { recursive: true });
  fs.writeFileSync(
    path.join(gen, 'dwarfElements.ts'),
    `// Generated by scripts/build-data.mjs from the JPL SBDB. Do not edit.\n` +
      `// [a AU, e, i°, Ω°, ω°, M°, epoch JD(TDB)], heliocentric ecliptic J2000.\n` +
      `export const DWARF_ELEMENTS: Record<string, { name: string; el: readonly number[] }> = ${JSON.stringify(dwarfs, null, 2)};\n`,
  );
  console.log(`asteroids: ${asteroids.name.length}, comets (closed orbits): ${comets.name.length}, dwarfs: ${Object.keys(dwarfs).join(', ')}`);
  void GAUSS;
}

await buildStars();
await buildSmallBodies();
