#!/usr/bin/env node
/**
 * Resizes and compresses planet textures into public/textures.
 *
 * Sources (download into data-src/textures/ before running):
 *  - Solar System Scope texture library, CC BY 4.0 — https://www.solarsystemscope.com/textures/
 *    (copies used here come from the Qt 3D planets example: github.com/qt/qt3d, tests/manual/planets-qml/images/solarsystemscope,
 *     and github.com/homer-jay/solar-system-textures for the Milky Way panorama)
 *  - Earth night lights: NASA Earth Observatory "Black Marble" via the three.js examples (examples/textures/planets/earth_lights_2048.png)
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'data-src', 'textures');
const OUT = path.join(root, 'public', 'textures');
fs.mkdirSync(OUT, { recursive: true });

const JOBS = [
  ['sunmap.jpg', 'sun.jpg', 1024],
  ['mercurymap.jpg', 'mercury.jpg', 2048],
  ['venusmap.jpg', 'venus.jpg', 1024],
  ['earthmap2k.jpg', 'earth_day.jpg', 2048],
  ['earth_lights_2048.png', 'earth_night.jpg', 2048],
  ['earthspec2k.jpg', 'earth_specular.jpg', 1024],
  ['earthcloudmapcolortrans.png', 'earth_clouds.webp', 2048],
  ['moonmap2k.jpg', 'moon.jpg', 2048],
  ['marsmap2k.jpg', 'mars.jpg', 2048],
  ['jupitermap.jpg', 'jupiter.jpg', 2048],
  ['saturnmap.jpg', 'saturn.jpg', 2048],
  ['uranusmap.jpg', 'uranus.jpg', 1024],
  ['neptunemap.jpg', 'neptune.jpg', 1024],
  ['galaxy_starfield.jpg', 'milky_way.jpg', 4096],
];

for (const [src, dst, width] of JOBS) {
  const input = path.join(SRC, src);
  if (!fs.existsSync(input)) { console.warn('missing', src); continue; }
  let img = sharp(input).resize({ width, withoutEnlargement: true });
  img = dst.endsWith('.webp') ? img.webp({ quality: 82, alphaQuality: 90 }) : img.jpeg({ quality: 84, mozjpeg: true });
  await img.toFile(path.join(OUT, dst));
  console.log(dst, fs.statSync(path.join(OUT, dst)).size);
}
