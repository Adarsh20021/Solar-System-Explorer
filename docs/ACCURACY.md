# Accuracy

Every number below is enforced by the automated test suite (`npm test`), which
compares this app's positions with NASA/JPL Horizons (DE441 and the JPL
satellite ephemerides). Reference vectors live in
`src/engine/__fixtures__/` together with the exact Horizons queries used.

Angles are measured as seen from the Sun (planets, dwarf planets, comets) or
from the parent planet (moons).

## Planets: VSOP87 (default)

| Body | Max error vs Horizons (1970, 2000, 2026) | Test tolerance |
|---|---|---|
| Mercury – Mars | 0.1″ | 3″ |
| Jupiter, Saturn | 0.3″ | 3″ |
| Uranus, Neptune | 1.5″ | 3″ |

VSOP87 (Bretagnon & Francou 1988, via the MIT-licensed `astronomia` library)
is valid for thousands of years either side of J2000, with slowly growing error.
It replaces the optional Chebyshev ephemeris from the original plan: it gives
the same precision over a far wider date range, with no precomputed files to ship.

## Planets: JPL Keplerian elements (fallback while VSOP87 loads)

Standish, *Keplerian Elements for Approximate Positions of the Major Planets*,
Table 1 (valid 1800–2050).

| Body | Max error | Tolerance |
|---|---|---|
| Mercury – Mars | 0.31′ | 1′ |
| Jupiter | 5.2′ | 8′ |
| Saturn | 8.6′ | 12′ |
| Uranus, Neptune | 1.2′ | 3′ |

Earth is derived from the Earth–Moon barycentre elements minus the Moon's
offset, and agrees within 1′.

## The Moon: ELP/MPP02

Within **1″** of Horizons (measured 0.04–0.07″). Before ELP loads, JPL mean
lunar elements are used (within 1°).

## Other moons: mean elements fitted to Horizons

Linear-in-time mean elements are fitted through Horizons osculating elements
at 2000-01-01 and 2026-10-18. A third epoch 10 days later fixes the number of
revolutions. The fit reproduces Horizons exactly at both epochs.

| Moon | Error at independent 2010 check | Tolerance |
|---|---|---|
| Io, Europa, Ganymede, Callisto | ≤ 0.30° | 0.5° |
| Rhea, Titan, Iapetus | ≤ 0.15° | 0.5° |
| Ariel, Umbriel, Titania, Oberon | ≤ 0.10° | 0.5° |
| Triton, Charon, Deimos | ≤ 0.22° | 0.5° |
| Phobos | 3.2° | 4° (tidal acceleration, fast precession) |
| Miranda | 5.4° | 7° (node precesses non-linearly) |
| Mimas | 9.6° | 12° (70-year libration from the Mimas–Tethys resonance) |
| Enceladus, Tethys, Dione, Nereid | exact at the fit epochs; no independent check yet | — |

Extrapolating outside the fit window (to 1990 and 2040), Io, Ganymede, Titan
and Triton stay within **1.2°** (tested). Moon distances from their planet are
within 3 %.

## Dwarf planets

| Body | Method | Error 1970–2026 | Tolerance |
|---|---|---|---|
| Pluto | Meeus ch. 37 theory (1885–2099) | < 1″ | 1″ |
| Ceres | Mean elements fitted to Horizons | 5′ at 1970, exact 2000–2026 | 6′ |
| Eris | SBDB osculating elements | 2.1′ | 3′ |
| Haumea | SBDB osculating elements | 4.5′ | 6′ |
| Makemake | SBDB osculating elements | 7.9′ | 10′ |

## Asteroids and comets

JPL Small-Body Database osculating elements, propagated as two-body orbits
around the Sun. Accuracy is excellent near each object's element epoch
(mostly 2025) and degrades with planetary perturbations away from it.

Halley's Comet (elements osculating in 1994) is within **0.04°** in 2000 and
2026. At its February 1986 perihelion it is ~11° off: Jupiter perturbed the
orbit between 1986 and 1994, and two-body propagation puts that perihelion
~3.5 days early.

The faint main-belt haze is an **illustrative density fill**: 30,000 particles
resampled from real main-belt orbits with random phases. They are not
individual objects and cannot be selected. All 9,031 catalogued asteroids and
1,380 comets are real.

## Spacecraft

Voyager 1, Voyager 2 and New Horizons are interpolated (cubic Hermite) from
Horizons heliocentric vectors, sampled every two months through planetary
encounters and every one to two years afterwards. After the last sample (2030)
they are extrapolated along their final velocity. JWST is shown at the
Sun–Earth L2 point. Its real halo orbit wanders ~800,000 km around L2.

## Time

The simulation runs in TT (≈ TDB). UTC↔TT uses the leap-second table from
1972 on, and Espenak–Meeus ΔT polynomials before that.

## Stars

HYG v4.1 positions (Hipparcos, Yale, Gliese). Proper motion is ignored, which
shifts even Barnard's Star by only ~0.3° per century. Apparent magnitudes are
recomputed from the camera's true position, so stars brighten as you approach.

## Not modelled

- Light-time and aberration: positions are geometric, matching Horizons' "geometric" vectors.
- Precession of the equinoxes for display: everything is in the J2000 frame.
- Planetary rings' own precession, and libration of the Moon.
