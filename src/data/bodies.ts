import type { Body, KeplerianElements, IauRotation } from './types';

/**
 * The curated catalogue: Sun, planets, major moons and dwarf planets.
 *
 * - Planet elements: E. M. Standish, "Keplerian Elements for Approximate
 *   Positions of the Major Planets" (JPL, Table 1, 1800–2050). Used until the
 *   VSOP87 theory finishes loading, and as a cross-check in tests.
 * - Rotation: IAU WGCCRE 2015 report (Archinal et al. 2018).
 * - Physical data: NASA planetary and satellite fact sheets / JPL SSD.
 * Latin names are curated by hand; where a body has no classical Latin form
 * the IAU name is used.
 */
const SRC = 'JPL approx_pos Table 1 (1800–2050)';
const el = (
  a: [number, number],
  e: [number, number],
  I: [number, number],
  L: [number, number],
  varpi: [number, number],
  Omega: [number, number],
): KeplerianElements => ({ a, e, I, L, varpi, Omega, validFrom: 1800, validTo: 2050, source: SRC });

const rot = (ra: [number, number], dec: [number, number], w0: number, wd: number): IauRotation => ({ ra, dec, w0, wd });

export const BODIES: readonly Body[] = [
  {
    id: 'sun', name: 'Sun', latinName: 'Sol', type: 'star', parent: null,
    radiusKm: 695_700, massKg: 1.9885e30, ephemeris: 'sun',
    rotationPeriodHours: 609.12, axialTiltDeg: 7.25,
    rotation: rot([286.13, 0], [63.87, 0], 84.176, 14.1844),
    texture: 'sun.jpg', color: '#ffcc66', horizonsId: '10',
  },
  {
    id: 'mercury', name: 'Mercury', latinName: 'Mercurius', type: 'planet', parent: 'sun',
    radiusKm: 2_439.7, massKg: 3.3011e23, ephemeris: 'planet', periodDays: 87.969,
    orbit: el([0.38709927, 0.00000037], [0.20563593, 0.00001906], [7.00497902, -0.00594749],
      [252.2503235, 149472.67411175], [77.45779628, 0.16047689], [48.33076593, -0.12534081]),
    rotationPeriodHours: 1_407.6, axialTiltDeg: 0.034,
    rotation: rot([281.0103, -0.0328], [61.4155, -0.0049], 329.5988, 6.1385108),
    texture: 'mercury.jpg', color: '#a9a39b', horizonsId: '199',
  },
  {
    id: 'venus', name: 'Venus', latinName: 'Venus', type: 'planet', parent: 'sun',
    radiusKm: 6_051.8, massKg: 4.8675e24, ephemeris: 'planet', periodDays: 224.701,
    orbit: el([0.72333566, 0.0000039], [0.00677672, -0.00004107], [3.39467605, -0.0007889],
      [181.9790995, 58517.81538729], [131.60246718, 0.00268329], [76.67984255, -0.27769418]),
    rotationPeriodHours: -5_832.5, axialTiltDeg: 177.36,
    rotation: rot([272.76, 0], [67.16, 0], 160.2, -1.4813688),
    texture: 'venus.jpg', color: '#e8cf9a', horizonsId: '299',
    atmosphere: { color: '#f3dca6', strength: 0.9 },
  },
  {
    id: 'earth', name: 'Earth', latinName: 'Terra', type: 'planet', parent: 'sun',
    radiusKm: 6_371.0, massKg: 5.97237e24, ephemeris: 'planet', periodDays: 365.256,
    // Earth–Moon barycentre elements; the Moon's offset is removed in engine/ephemeris.ts.
    orbit: el([1.00000261, 0.00000562], [0.01671123, -0.00004392], [-0.00001531, -0.01294668],
      [100.46457166, 35999.37244981], [102.93768193, 0.32327364], [0.0, 0.0]),
    rotationPeriodHours: 23.9345, axialTiltDeg: 23.44,
    rotation: rot([0, -0.641], [90, -0.557], 190.147, 360.9856235),
    texture: 'earth_day.jpg', color: '#4f8fe0', horizonsId: '399',
    atmosphere: { color: '#6fb4ff', strength: 1.2 },
  },
  {
    id: 'mars', name: 'Mars', latinName: 'Mars', type: 'planet', parent: 'sun',
    radiusKm: 3_389.5, massKg: 6.4171e23, ephemeris: 'planet', periodDays: 686.98,
    orbit: el([1.52371034, 0.00001847], [0.0933941, 0.00007882], [1.84969142, -0.00813131],
      [-4.55343205, 19140.30268499], [-23.94362959, 0.44441088], [49.55953891, -0.29257343]),
    rotationPeriodHours: 24.6229, axialTiltDeg: 25.19,
    rotation: rot([317.269202, -0.10927547], [54.432516, -0.05827105], 176.049863, 350.891982443297),
    texture: 'mars.jpg', color: '#c1440e', horizonsId: '499',
    atmosphere: { color: '#e7a07a', strength: 0.35 },
  },
  {
    id: 'jupiter', name: 'Jupiter', latinName: 'Iuppiter', type: 'planet', parent: 'sun',
    radiusKm: 69_911, massKg: 1.8982e27, ephemeris: 'planet', periodDays: 4332.59,
    orbit: el([5.202887, -0.00011607], [0.04838624, -0.00013253], [1.30439695, -0.00183714],
      [34.39644051, 3034.74612775], [14.72847983, 0.21252668], [100.47390909, 0.20469106]),
    rotationPeriodHours: 9.925, axialTiltDeg: 3.13,
    rotation: rot([268.056595, -0.006499], [64.495303, 0.002413], 284.95, 870.536),
    texture: 'jupiter.jpg', color: '#d8b48a', horizonsId: '599',
      },
  {
    id: 'saturn', name: 'Saturn', latinName: 'Saturnus', type: 'planet', parent: 'sun',
    radiusKm: 58_232, massKg: 5.6834e26, ephemeris: 'planet', periodDays: 10759.22,
    orbit: el([9.53667594, -0.0012506], [0.05386179, -0.00050991], [2.48599187, 0.00193609],
      [49.95424423, 1222.49362201], [92.59887831, -0.41897216], [113.66242448, -0.28867794]),
    rotationPeriodHours: 10.656, axialTiltDeg: 26.73,
    rotation: rot([40.589, -0.036], [83.537, -0.004], 38.9, 810.7939024),
    texture: 'saturn.jpg', color: '#e3d29b', horizonsId: '699',
        // D ring to F ring; the radial profile is generated from measured radii (scene/rings.ts).
    rings: { innerKm: 66_900, outerKm: 140_600, texture: 'procedural' },
  },
  {
    id: 'uranus', name: 'Uranus', latinName: 'Uranus', type: 'planet', parent: 'sun',
    radiusKm: 25_362, massKg: 8.681e25, ephemeris: 'planet', periodDays: 30688.5,
    orbit: el([19.18916464, -0.00196176], [0.04725744, -0.00004397], [0.77263783, -0.00242939],
      [313.23810451, 428.48202785], [170.9542763, 0.40805281], [74.01692503, 0.04240589]),
    rotationPeriodHours: -17.24, axialTiltDeg: 97.77,
    rotation: rot([257.311, 0], [-15.175, 0], 203.81, -501.1600928),
    texture: 'uranus.jpg', color: '#9fd8de', horizonsId: '799',
    atmosphere: { color: '#a8eef5', strength: 0.5 },
    rings: { innerKm: 41_000, outerKm: 51_500, texture: 'procedural' },
  },
  {
    id: 'neptune', name: 'Neptune', latinName: 'Neptunus', type: 'planet', parent: 'sun',
    radiusKm: 24_622, massKg: 1.02413e26, ephemeris: 'planet', periodDays: 60182,
    orbit: el([30.06992276, 0.00026291], [0.00859048, 0.00005105], [1.77004347, 0.00035372],
      [-55.12002969, 218.45945325], [44.96476227, -0.32241464], [131.78422574, -0.00508664]),
    rotationPeriodHours: 16.11, axialTiltDeg: 28.32,
    rotation: rot([299.36, 0], [43.46, 0], 249.978, 541.1397757),
    texture: 'neptune.jpg', color: '#4b70dd', horizonsId: '899',
    atmosphere: { color: '#6d8fff', strength: 0.5 },
  },

  // ---- Moons ----
  {
    id: 'moon', name: 'Moon', latinName: 'Luna', type: 'moon', parent: 'earth',
    radiusKm: 1_737.4, massKg: 7.342e22, ephemeris: 'moon-elp', periodDays: 27.321661,
    rotationPeriodHours: 655.72, axialTiltDeg: 6.68,
    rotation: rot([269.9949, 0.0031], [66.5392, 0.013], 38.3213, 13.17635815),
    texture: 'moon.jpg', color: '#b8b5ae', horizonsId: '301',
  },
  moon('phobos', 'Phobos', 'Phobos', 'mars', 11.08, 1.0659e16, 0.31891023, '#8a7b6d', '401'),
  moon('deimos', 'Deimos', 'Deimos', 'mars', 6.2, 1.4762e15, 1.2624407, '#a39482', '402'),
  moon('io', 'Io', 'Io', 'jupiter', 1_821.6, 8.9319e22, 1.769137786, '#e8d36a', '501'),
  moon('europa', 'Europa', 'Europa', 'jupiter', 1_560.8, 4.7998e22, 3.551181041, '#d9cbb0', '502'),
  moon('ganymede', 'Ganymede', 'Ganymedes', 'jupiter', 2_634.1, 1.4819e23, 7.15455296, '#9d9284', '503'),
  moon('callisto', 'Callisto', 'Callisto', 'jupiter', 2_410.3, 1.0759e23, 16.6890184, '#6f655a', '504'),
  moon('mimas', 'Mimas', 'Mimas', 'saturn', 198.2, 3.7493e19, 0.942421959, '#c9c6c0', '601'),
  moon('enceladus', 'Enceladus', 'Enceladus', 'saturn', 252.1, 1.08022e20, 1.370217855, '#f4f7fa', '602'),
  moon('tethys', 'Tethys', 'Tethys', 'saturn', 531.1, 6.17449e20, 1.88780216, '#dcd9d3', '603'),
  moon('dione', 'Dione', 'Dione', 'saturn', 561.4, 1.095452e21, 2.736914742, '#cfcac2', '604'),
  moon('rhea', 'Rhea', 'Rhea', 'saturn', 763.8, 2.306518e21, 4.518212, '#c4beb4', '605'),
  {
    ...moon('titan', 'Titan', 'Titan', 'saturn', 2_574.73, 1.3452e23, 15.945421, '#d9a54b', '606'),
    atmosphere: { color: '#e8b25a', strength: 0.9 },
  },
  moon('iapetus', 'Iapetus', 'Iapetus', 'saturn', 734.5, 1.805635e21, 79.3215, '#8f826f', '608'),
  moon('miranda', 'Miranda', 'Miranda', 'uranus', 235.8, 6.4e19, 1.413479, '#b9b8b4', '705'),
  moon('ariel', 'Ariel', 'Ariel', 'uranus', 578.9, 1.251e21, 2.520379, '#c8c6c1', '701'),
  moon('umbriel', 'Umbriel', 'Umbriel', 'uranus', 584.7, 1.275e21, 4.144177, '#7e7b77', '702'),
  moon('titania', 'Titania', 'Titania', 'uranus', 788.9, 3.4e21, 8.705872, '#b3aca3', '703'),
  moon('oberon', 'Oberon', 'Oberon', 'uranus', 761.4, 3.076e21, 13.463239, '#a49b92', '704'),
  {
    ...moon('triton', 'Triton', 'Triton', 'neptune', 1_353.4, 2.139e22, 5.876854, '#d8cfc8', '801'),
    notes: 'Orbits backwards (retrograde): probably a captured Kuiper belt object.',
  },
  moon('nereid', 'Nereid', 'Nereis', 'neptune', 170, 3.1e19, 360.13619, '#9c9894', '802'),
  moon('charon', 'Charon', 'Charon', 'pluto', 606, 1.586e21, 6.38723, '#a9a29a', '901'),

  // ---- Dwarf planets ----
  {
    id: 'pluto', name: 'Pluto', latinName: 'Pluto', type: 'dwarf-planet', parent: 'sun',
    radiusKm: 1_188.3, massKg: 1.303e22, ephemeris: 'pluto', periodDays: 90560,
    rotationPeriodHours: -153.2935, axialTiltDeg: 122.53,
    rotation: rot([132.993, 0], [-6.163, 0], 302.695, 56.3625225),
    texture: null, color: '#d8bfa3', horizonsId: '999', sbdbName: '134340 Pluto',
    atmosphere: { color: '#bcd3ff', strength: 0.15 },
  },
  {
    id: 'ceres', name: 'Ceres', latinName: 'Ceres', type: 'dwarf-planet', parent: 'sun',
    radiusKm: 469.7, massKg: 9.3835e20, ephemeris: 'small-body', periodDays: 1680,
    rotationPeriodHours: 9.074, axialTiltDeg: 4,
    rotation: rot([291.418, 0], [66.764, 0], 170.65, 952.1532),
    texture: null, color: '#a8a39c', horizonsId: '1;', sbdbName: '1 Ceres',
  },
  {
    id: 'eris', name: 'Eris', latinName: 'Eris', type: 'dwarf-planet', parent: 'sun',
    radiusKm: 1_163, massKg: 1.6466e22, ephemeris: 'small-body', periodDays: 204_199,
    rotationPeriodHours: 378.9, axialTiltDeg: 0,
    texture: null, color: '#e9e6e2', horizonsId: '136199;', sbdbName: '136199 Eris',
  },
  {
    id: 'haumea', name: 'Haumea', latinName: 'Haumea', type: 'dwarf-planet', parent: 'sun',
    radiusKm: 780, massKg: 4.006e21, ephemeris: 'small-body', periodDays: 103_774,
    rotationPeriodHours: 3.9155, axialTiltDeg: 0,
    texture: null, color: '#ece9e4', horizonsId: '136108;', sbdbName: '136108 Haumea',
    notes: 'Spins every 3.9 hours, stretching it into an egg shape (~2,100 × 1,680 × 1,070 km).',
  },
  {
    id: 'makemake', name: 'Makemake', latinName: 'Makemake', type: 'dwarf-planet', parent: 'sun',
    radiusKm: 715, massKg: 3.1e21, ephemeris: 'small-body', periodDays: 111_845,
    rotationPeriodHours: 22.83, axialTiltDeg: 0,
    texture: null, color: '#d9a48a', horizonsId: '136472;', sbdbName: '136472 Makemake',
  },
];

function moon(
  id: string, name: string, latinName: string, parent: string, radiusKm: number,
  massKg: number, periodDays: number, color: string, horizonsId: string,
): Body {
  return {
    id, name, latinName, type: 'moon', parent, radiusKm, massKg, ephemeris: 'satellite',
    periodDays, rotationPeriodHours: periodDays * 24, axialTiltDeg: 0, synchronous: true,
    texture: null, color, horizonsId,
  };
}

export const BODY_BY_ID: ReadonlyMap<string, Body> = new Map(BODIES.map((b) => [b.id, b]));

export const MOONS_OF: ReadonlyMap<string, Body[]> = (() => {
  const m = new Map<string, Body[]>();
  for (const b of BODIES) {
    if (b.type !== 'moon' || !b.parent) continue;
    if (!m.has(b.parent)) m.set(b.parent, []);
    m.get(b.parent)!.push(b);
  }
  return m;
})();

/** Order bodies so parents always come before their children. */
export const BODIES_PARENT_FIRST: readonly Body[] = (() => {
  const out: Body[] = [];
  const seen = new Set<string>();
  const visit = (b: Body) => {
    if (seen.has(b.id)) return;
    if (b.parent) visit(BODY_BY_ID.get(b.parent)!);
    seen.add(b.id);
    out.push(b);
  };
  BODIES.forEach(visit);
  return out;
})();
