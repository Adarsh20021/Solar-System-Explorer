# Solar System Explorer

An accurate, interactive 3D solar system in the browser:

- The Sun, planets, 23 major moons and the dwarf planets at their real positions for any date.
- Thousands of real asteroids and comets.
- Voyager 1, Voyager 2, New Horizons and JWST.
- 10,000 real stars, with a seamless zoom out to Proxima Centauri.

Built with Vite, React, TypeScript and Three.js (React Three Fiber), with Vitest for the orbital mathematics.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 98 tests, including validation against NASA/JPL Horizons
npm run build      # type-check + production build (PWA) into dist/
```

Needs Node 18+ and a WebGL2 browser.

## What's in it (by phase)

| Phase | Done |
|---|---|
| 0 Foundation | Vite/React/TS/R3F, `data/ engine/ scene/ ui/` layout, Julian-Date simulation clock decoupled from rendering |
| 1 Accurate MVP | Kepler solver (Newton–Raphson), JPL elements, orbit lines, click-to-select, info panel, time controls, Today |
| 2 Navigation | Google-Maps-style fly-to, free-fly (WASD + mouse), search with autocomplete (English, Latin, Greek), distance tool (km, AU, light-time), readable vs true scale with a floating origin and logarithmic depth buffer, labels that fade and de-clutter |
| 3 Moons & dwarfs | 23 moons with parent-relative orbits fitted to Horizons; Pluto, Ceres, Eris, Haumea, Makemake; IAU rotation models and axial tilts; tidal locking |
| 4 Small bodies | 9,031 asteroids/TNOs/Trojans and 1,380 comets from the JPL SBDB, GPU-propagated; every one selectable; comet ion and dust tails pointing away from the Sun |
| 5 Realism | Textures, procedural Saturn and Uranus rings from measured radii, atmospheres, Earth clouds, night lights and ocean glint, eclipse shadows computed in physical geometry, ring shadows, bloom, Milky Way |
| 6 Accuracy | VSOP87 planets (< 3″), ELP Moon (< 1″), automated Horizons tests at sample dates (see [docs/ACCURACY.md](docs/ACCURACY.md)), light-travel time, spacecraft trajectories |
| 7 Stars | HYG catalogue in 3D, IAU constellation lines with Latin names and genitives, brightness that changes as you fly, distances in light-years and parsecs, fly to Proxima Centauri |
| 8 Ship | Adaptive resolution, GPU instancing, accessibility (keyboard, ARIA, reduced motion), shareable URLs, PWA/offline, Vercel and Netlify configs, guided tour |

Also in the app: the Sun's real motion through space, past nearby stars or around the galaxy, with the planets' spiral trails.

## Controls

| | |
|---|---|
| `/` | Search (planets, moons, Latin names, stars like "Alpha Centauri", constellations, asteroids, comets, spacecraft) |
| Click / double-click | Select / fly to |
| Drag · scroll | Orbit · zoom (zoom out far enough in true scale to reach the stars) |
| `Space` `[` `]` `R` `T` | Play/pause · slower · faster · reverse · now |
| `X` | Toggle true scale |
| `M` | How the Sun moves (at rest / nearby stars / galaxy) |
| `F` | Free-fly: `W A S D` move, `Q`/`E` down/up, `Shift` boost, drag to look |
| `D` | Distance tool |
| `O` `L` `C` | Orbits · labels · constellations |
| `?` | All shortcuts |

Shareable links: the Share button copies a URL such as
`#focus=body:saturn&t=2026-10-18T00:00:00Z&rate=3600&scale=true`.

## Architecture

```
src/
  data/       bodies.ts (catalogue + IAU rotation), satelliteSnapshots.ts, spacecraftTrajectories.ts,
              generated/ (from scripts), types.ts
  engine/     pure, tested astronomy: time & ΔT, SimClock, Kepler, elements, ephemeris (VSOP87/ELP/
              Pluto/fits/SBDB), satellites fit, small bodies, spacecraft, rotation, scale mapping,
              solar motion & galactic frame, trails, stars, search
  scene/      React Three Fiber: World (per-frame state), CameraController (floating origin, fly-to,
              free-fly), Bodies + shaders, OrbitLines, Trails, Markers, SmallBodies (GPU), Stars,
              Overlay (labels + picking)
  ui/         panels, search, distance tool, time controls, tour, dialogs, URL state, app store
scripts/      build-data.mjs (stars, constellations, small bodies), build-textures.mjs, build-icons.mjs
public/       data/ (generated catalogues), textures/, icons/
docs/         ACCURACY.md
```

How it holds together:

- **Precision:** every position is computed in double precision, in heliocentric AU on the J2000 ecliptic. It is then mapped to display units and has the floating origin (the focused body) subtracted before it reaches the GPU as float32. The camera always works near `(0, 0, 0)`, so true scale stays jitter-free from kilometres to light-years. The logarithmic depth buffer covers near = 1e-6 to far = 1e13 scene units.
- **Time:** `SimClock` stores an anchor `(jd, wall time)`, and JD = anchor + elapsed × rate. Pausing, reversing and changing speed are exact and independent of frame rate.
- **Lazy loading:** the high-precision theories (~2.5 MB) load after first paint. Until then the engine uses JPL elements, and the switch is seamless.

## Data

`public/data` and `public/textures` are committed. To rebuild them from source:

```bash
npm run data       # downloads HYG, Stellarium and SBDB extracts into data-src/ and rebuilds public/data
npm run textures   # needs the source images in data-src/textures (see the script header for URLs)
```

## Deploy

- **Vercel:** import the repo; `vercel.json` is included.
- **Netlify:** `netlify.toml` is included.
- **Any static host:** serve `dist/`.

The app is a PWA: after the first visit it works offline, including the data and textures.

## Credits

See [CREDITS.md](CREDITS.md). Textures © Solar System Scope (CC BY 4.0); stars from HYG (CC BY-SA 4.0); constellation lines from Stellarium (GPL); everything orbital from NASA/JPL.
