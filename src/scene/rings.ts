import { DataTexture, LinearFilter, RGBAFormat, SRGBColorSpace } from 'three';

/**
 * Procedural ring textures (1-D radial profiles) built from measured ring
 * radii, instead of an artist's image. Each texel holds colour and opacity at
 * one radius between `inner` and `outer` (km).
 */
type Band = { from: number; to: number; tau: number; color: [number, number, number]; ripple?: number };

export const SATURN_RING_RANGE: [number, number] = [66_900, 140_600];
const SATURN: Band[] = [
  { from: 66_900, to: 74_490, tau: 0.03, color: [0.5, 0.47, 0.44] }, // D ring
  { from: 74_490, to: 91_980, tau: 0.13, color: [0.55, 0.5, 0.45], ripple: 0.08 }, // C ring
  { from: 91_980, to: 99_000, tau: 0.62, color: [0.8, 0.72, 0.6], ripple: 0.12 }, // inner B ring
  { from: 99_000, to: 117_580, tau: 0.93, color: [0.88, 0.8, 0.66], ripple: 0.06 }, // B ring
  { from: 117_580, to: 122_170, tau: 0.06, color: [0.5, 0.48, 0.45] }, // Cassini Division
  { from: 117_800, to: 117_880, tau: 0.45, color: [0.75, 0.7, 0.62] }, // Huygens ringlet
  { from: 122_170, to: 136_775, tau: 0.58, color: [0.8, 0.76, 0.69], ripple: 0.08 }, // A ring
  { from: 133_423, to: 133_745, tau: 0.02, color: [0.5, 0.5, 0.5] }, // Encke Gap
  { from: 136_485, to: 136_527, tau: 0.03, color: [0.5, 0.5, 0.5] }, // Keeler Gap
  { from: 136_775, to: 139_826, tau: 0.01, color: [0.5, 0.5, 0.5] }, // Roche Division
  { from: 140_130, to: 140_230, tau: 0.45, color: [0.85, 0.85, 0.85] }, // F ring
];

export const URANUS_RING_RANGE: [number, number] = [41_000, 51_500];
const URANUS_RINGS: [number, number][] = [
  [41_837, 2], [42_234, 2], [42_571, 3], [44_718, 8], [45_661, 9], [47_176, 3], [47_627, 4], [48_300, 6], [51_149, 60],
];

function hash(i: number): number {
  const x = Math.sin(i * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function makeTexture(width: number, fill: (r: number, i: number) => [number, number, number, number], range: [number, number]): DataTexture {
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const r = range[0] + ((i + 0.5) / width) * (range[1] - range[0]);
    const [cr, cg, cb, a] = fill(r, i);
    data[i * 4] = Math.round(Math.min(1, cr) * 255);
    data[i * 4 + 1] = Math.round(Math.min(1, cg) * 255);
    data[i * 4 + 2] = Math.round(Math.min(1, cb) * 255);
    data[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
  }
  const t = new DataTexture(data, width, 1, RGBAFormat);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function saturnRingTexture(): DataTexture {
  return makeTexture(
    4096,
    (r, i) => {
      // Later bands override earlier ones (gaps and ringlets sit inside rings).
      let band: Band | undefined;
      for (const b of SATURN) if (r >= b.from && r < b.to) band = b;
      if (!band) return [0, 0, 0, 0];
      // Fine structure: smoothed noise so the rings look like thousands of ringlets.
      const n = (hash(i) + hash(i + 1) + hash(i - 1) + hash(Math.floor(i / 7))) / 4;
      const tau = band.tau * (1 - (band.ripple ?? 0.04) + 2 * (band.ripple ?? 0.04) * n);
      return [band.color[0], band.color[1], band.color[2], tau];
    },
    SATURN_RING_RANGE,
  );
}

export function uranusRingTexture(): DataTexture {
  const kmPerTexel = (URANUS_RING_RANGE[1] - URANUS_RING_RANGE[0]) / 2048;
  return makeTexture(
    2048,
    (r) => {
      for (const [c, w] of URANUS_RINGS) {
        const half = Math.max(w / 2, kmPerTexel * 1.5);
        if (Math.abs(r - c) < half) return [0.45, 0.47, 0.5, w > 20 ? 0.7 : 0.55];
      }
      return [0.4, 0.4, 0.42, 0.015];
    },
    URANUS_RING_RANGE,
  );
}
