#!/usr/bin/env node
/** Renders the app icon (an orbit around a star) to the PNG sizes a PWA needs. */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
fs.mkdirSync(out, { recursive: true });

const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="sun" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff3d1"/><stop offset="0.55" stop-color="#ffc864"/><stop offset="1" stop-color="#ff9a3c"/></radialGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffb347" stop-opacity="0.45"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="512" height="512" fill="#060915"/>
  <g transform="translate(256 256) scale(${1 - pad})">
    <circle r="190" fill="url(#glow)"/>
    <ellipse rx="200" ry="74" fill="none" stroke="#7f9ccf" stroke-width="10" transform="rotate(-18)"/>
    <circle r="78" fill="url(#sun)"/>
    <circle cx="176" cy="-86" r="24" fill="#4f8fe0"/>
  </g>
</svg>`;

await sharp(Buffer.from(svg(0))).resize(192).png().toFile(path.join(out, 'icon-192.png'));
await sharp(Buffer.from(svg(0))).resize(512).png().toFile(path.join(out, 'icon-512.png'));
await sharp(Buffer.from(svg(0.2))).resize(512).png().toFile(path.join(out, 'icon-maskable-512.png'));
await sharp(Buffer.from(svg(0))).resize(180).png().toFile(path.join(out, 'apple-touch-icon.png'));
fs.writeFileSync(path.join(out, 'icon.svg'), svg(0));
console.log('icons written');
