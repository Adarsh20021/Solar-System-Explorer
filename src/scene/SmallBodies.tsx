import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, ShaderMaterial, Vector3 } from 'three';
import { getCatalog, onCatalog, smallBodyPosition, CLASS_INFO, type SmallBodyCatalog } from '../engine/smallbodies';
import { COMPRESSED_AU, TRUE_UNITS_PER_AU, displayFromHelio } from '../engine/scale';
import { useApp, store } from '../ui/appStore';
import { frame } from './frame';

/** Reference epoch subtracted from all JDs so the GPU can work in float32. */
const EPOCH_REF = 2460000.5;

/**
 * GPU-propagated asteroids: each vertex carries its orbital elements and the
 * vertex shader solves Kepler's equation every frame, so tens of thousands of
 * objects move correctly at 60 fps with no CPU cost.
 */
const BELT_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aEl0;   // a, e, i, node   (AU, -, rad, rad)
attribute vec4 aEl1;   // argPeri, M0, epoch - ref, n   (rad, rad, days, rad/day)
attribute vec3 aColor;
attribute float aBright;
uniform float uDt;     // jd - ref
uniform float uTrue;   // 1 = true scale
uniform vec3 uOrigin;  // display coords
uniform float uPixelRatio;
uniform float uSize;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float a = aEl0.x, e = aEl0.y, inc = aEl0.z, node = aEl0.w;
  float w = aEl1.x;
  float M = mod(aEl1.y + aEl1.w * (uDt - aEl1.z), 6.2831853);
  float E = e < 0.8 ? M + e * sin(M) : M + 0.85 * e * sign(sin(M) + 1e-9);
  for (int k = 0; k < 8; k++) E -= (E - e * sin(E) - M) / (1.0 - e * cos(E));
  float xp = a * (cos(E) - e);
  float yp = a * sqrt(1.0 - e * e) * sin(E);
  float cw = cos(w), sw = sin(w), cO = cos(node), sO = sin(node), ci = cos(inc), si = sin(inc);
  vec3 p = vec3((cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp,
                (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp,
                sw * si * xp + cw * si * yp);
  float r = length(p);
  vec3 d = uTrue > 0.5 ? p * ${TRUE_UNITS_PER_AU.toFixed(1)} : p * (${COMPRESSED_AU.toFixed(1)} / sqrt(max(r, 1e-6)));
  d -= uOrigin;
  vec4 mv = modelViewMatrix * vec4(d.x, d.z, -d.y, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixelRatio * (0.7 + 0.6 * aBright);
  vColor = aColor;
  vAlpha = 0.35 + 0.65 * aBright;
  #include <logdepthbuf_vertex>
}`;

const BELT_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  #include <logdepthbuf_fragment>
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.4, 1.0, d)) * vAlpha * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
  #include <colorspace_fragment>
}`;

const DEG = Math.PI / 180;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Geometry for the real catalogue asteroids, plus an optional illustrative density fill. */
function beltGeometry(cat: SmallBodyCatalog, fill: number): BufferGeometry {
  const real = cat.asteroidCount;
  const n = real + fill;
  const el0 = new Float32Array(n * 4);
  const el1 = new Float32Array(n * 4);
  const col = new Float32Array(n * 3);
  const bright = new Float32Array(n);
  const c = new Color();
  const mains: number[] = [];
  for (let k = 0; k < real; k++) {
    const o = k * 7;
    el0.set([cat.el[o], cat.el[o + 1], cat.el[o + 2] * DEG, cat.el[o + 3] * DEG], k * 4);
    el1.set([cat.el[o + 4] * DEG, cat.el[o + 5] * DEG, cat.el[o + 6] - EPOCH_REF, cat.n[k] * DEG], k * 4);
    c.set(CLASS_INFO[cat.cls[k]]?.color ?? '#aaa');
    col.set([c.r, c.g, c.b], k * 3);
    const H = cat.H[k];
    bright[k] = H == null ? 0.4 : Math.min(1, Math.max(0, (16 - H) / 12));
    if (cat.cls[k] === 'MBA' || cat.cls[k] === 'OMB' || cat.cls[k] === 'IMB') mains.push(k);
  }
  // Density fill: resample real main-belt orbits with small jitter and random phases.
  // These are illustrative (not individual objects) and are never selectable.
  const rnd = mulberry32(42);
  for (let j = 0; j < fill; j++) {
    const k = mains[Math.floor(rnd() * mains.length)];
    const o = k * 7;
    const a = cat.el[o] * (1 + (rnd() - 0.5) * 0.04);
    const idx = real + j;
    el0.set([a, Math.min(0.4, Math.max(0, cat.el[o + 1] + (rnd() - 0.5) * 0.04)), (cat.el[o + 2] + (rnd() - 0.5) * 2) * DEG, rnd() * 360 * DEG], idx * 4);
    el1.set([rnd() * 360 * DEG, rnd() * 360 * DEG, 0, (0.9856076686 / Math.pow(a, 1.5)) * DEG], idx * 4);
    col.set([0.62, 0.57, 0.5], idx * 3);
    bright[idx] = 0.05;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aEl0', new BufferAttribute(el0, 4));
  g.setAttribute('aEl1', new BufferAttribute(el1, 4));
  g.setAttribute('aColor', new BufferAttribute(col, 3));
  g.setAttribute('aBright', new BufferAttribute(bright, 1));
  return g;
}

export function useCatalog(): SmallBodyCatalog | null {
  const [cat, setCat] = useState(getCatalog());
  useEffect(() => onCatalog(setCat), []);
  return cat;
}

const FILL = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 12_000 : 30_000;

export function AsteroidBelts() {
  const cat = useCatalog();
  const show = useApp((s) => s.layers.asteroids);
  const dpr = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => (cat ? beltGeometry(cat, FILL) : null), [cat]);
  const material = useMemo(
    () => new ShaderMaterial({
      vertexShader: BELT_VERT,
      fragmentShader: BELT_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: { uDt: { value: 0 }, uTrue: { value: 0 }, uOrigin: { value: new Vector3() }, uPixelRatio: { value: 1 }, uSize: { value: 2 }, uOpacity: { value: 0.8 } },
    }),
    [],
  );
  useFrame(() => {
    const u = material.uniforms;
    u.uDt.value = frame.jd - EPOCH_REF;
    u.uTrue.value = frame.mode === 'true' ? 1 : 0;
    u.uOrigin.value.set(frame.origin.x, frame.origin.y, frame.origin.z);
    u.uPixelRatio.value = dpr;
    u.uSize.value = frame.mode === 'true' ? 1.6 : 2.0;
  });
  if (!geometry || !show) return null;
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />;
}

/* ------------------------------------------------------------------ comets */

const TAIL_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aColorA; // rgb + alpha
varying vec4 vC;
void main() {
  vC = aColorA;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
const TAIL_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vC;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(vC.rgb * vC.a, vC.a);
  #include <colorspace_fragment>
}`;

const MAX_TAILS = 48;

/** Comet nuclei (CPU-propagated) with ion and dust tails pointing away from the Sun. */
export function Comets() {
  const cat = useCatalog();
  const show = useApp((s) => s.layers.comets);
  const dpr = useThree((s) => s.viewport.dpr);
  const camera = useThree((s) => s.camera);

  const points = useMemo(() => {
    if (!cat) return null;
    const n = cat.count - cat.asteroidCount;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    const col = new Float32Array(n * 3);
    const bright = new Float32Array(n);
    const c = new Color('#a8f0ff');
    for (let i = 0; i < n; i++) {
      col.set([c.r, c.g, c.b], i * 3);
      bright[i] = 0.5;
    }
    g.setAttribute('aColor', new BufferAttribute(col, 3));
    g.setAttribute('aBright', new BufferAttribute(bright, 1));
    return g;
  }, [cat]);

  const pointMat = useMemo(
    () => new ShaderMaterial({
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aColor; attribute float aBright; uniform float uPixelRatio;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (2.0 + 3.0 * aBright) * uPixelRatio;
          vColor = aColor; vAlpha = 0.45 + 0.55 * aBright;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: BELT_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: { uPixelRatio: { value: 1 }, uOpacity: { value: 1 } },
    }),
    [],
  );

  const tails = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(MAX_TAILS * 2 * 6 * 3), 3));
    g.setAttribute('aColorA', new BufferAttribute(new Float32Array(MAX_TAILS * 2 * 6 * 4), 4));
    g.setDrawRange(0, 0);
    return g;
  }, []);
  const tailMat = useMemo(
    () => new ShaderMaterial({ vertexShader: TAIL_VERT, fragmentShader: TAIL_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }),
    [],
  );

  useFrame(() => {
    if (!cat || !points || !store.get().layers.comets) return;
    const pos = points.attributes.position as BufferAttribute;
    const bright = points.attributes.aBright as BufferAttribute;
    const helio = { x: 0, y: 0, z: 0 };
    const later = { x: 0, y: 0, z: 0 };
    const disp = { x: 0, y: 0, z: 0 };
    const active: { i: number; r: number; d: { x: number; y: number; z: number }; h: typeof helio; v: typeof helio }[] = [];
    const n = cat.count - cat.asteroidCount;
    for (let i = 0; i < n; i++) {
      const k = cat.asteroidCount + i;
      smallBodyPosition(cat, k, frame.jd, helio);
      displayFromHelio(helio, frame.mode, disp);
      pos.setXYZ(i, disp.x - frame.origin.x, disp.z - frame.origin.z, -(disp.y - frame.origin.y));
      const r = Math.hypot(helio.x, helio.y, helio.z);
      const activity = Math.max(0, Math.min(1, (4 - r) / 3));
      bright.setX(i, 0.2 + 0.8 * activity);
      if (activity > 0) {
        smallBodyPosition(cat, k, frame.jd + 1, later);
        active.push({ i, r, d: { ...disp }, h: { ...helio }, v: { x: later.x - helio.x, y: later.y - helio.y, z: later.z - helio.z } });
      }
    }
    pos.needsUpdate = bright.needsUpdate = true;
    pointMat.uniforms.uPixelRatio.value = dpr;

    // Tails for the most active comets (closest to the Sun).
    active.sort((a, b) => a.r - b.r);
    const tp = tails.attributes.position as BufferAttribute;
    const tc = tails.attributes.aColorA as BufferAttribute;
    // Tail geometry lives inside the (possibly rotated) world group: work in its local frame.
    const invQ = frame.groupQuat.clone().invert();
    const camW = camera.position.clone().applyQuaternion(invQ);
    const head = new Vector3();
    const dir = new Vector3();
    const side = new Vector3();
    const toCam = new Vector3();
    const sun = frame.display.get('sun')!;
    const sunLocal = new Vector3(sun.x - frame.origin.x, sun.z - frame.origin.z, -(sun.y - frame.origin.y));
    let v = 0;
    const quad = (h: Vector3, d: Vector3, len: number, w0: number, w1: number, rgb: [number, number, number], alpha: number) => {
      toCam.copy(camW).sub(h).normalize();
      side.copy(d).cross(toCam).normalize();
      const tip = h.clone().addScaledVector(d, len);
      const a = h.clone().addScaledVector(side, w0);
      const b = h.clone().addScaledVector(side, -w0);
      const c2 = tip.clone().addScaledVector(side, w1);
      const d2 = tip.clone().addScaledVector(side, -w1);
      for (const [p, al] of [[a, alpha], [b, alpha], [c2, 0], [b, alpha], [d2, 0], [c2, 0]] as [Vector3, number][]) {
        tp.setXYZ(v, p.x, p.y, p.z);
        tc.setXYZW(v, rgb[0], rgb[1], rgb[2], al);
        v++;
      }
    };
    for (const c of active.slice(0, MAX_TAILS)) {
      head.set(c.d.x - frame.origin.x, c.d.z - frame.origin.z, -(c.d.y - frame.origin.y));
      dir.copy(head).sub(sunLocal).normalize();
      const activity = Math.min(1, (4 - c.r) / 3);
      // Most catalogued comets are faint: tails of a few hundredths of an AU, brighter close to the Sun.
      const len = (frame.mode === 'true' ? (0.03 * TRUE_UNITS_PER_AU) / Math.max(c.r, 0.4) : 2.2 / Math.max(c.r, 0.5)) * activity;
      const width = len * 0.035;
      quad(head, dir, len, width * 0.1, width, [0.55, 0.78, 1.0], 0.3 * activity);
      // Dust tail: curved back along the orbit (approximated by blending in −velocity).
      const vel = new Vector3(c.v.x, c.v.z, -c.v.y).normalize();
      const dust = dir.clone().multiplyScalar(0.75).addScaledVector(vel, -0.45).normalize();
      quad(head, dust, len * 0.6, width * 0.15, width * 1.4, [1.0, 0.9, 0.7], 0.18 * activity);
    }
    tails.setDrawRange(0, v);
    tp.needsUpdate = tc.needsUpdate = true;
  });

  if (!points || !show) return null;
  return (
    <>
      <points geometry={points} material={pointMat} frustumCulled={false} renderOrder={1} />
      <mesh geometry={tails} material={tailMat} frustumCulled={false} renderOrder={3} />
    </>
  );
}
