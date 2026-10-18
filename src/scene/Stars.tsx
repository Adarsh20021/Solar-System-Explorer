import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BackSide, BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments, Matrix3, Matrix4, Quaternion, ShaderMaterial, Vector3, type Mesh } from 'three';
import { getStars, getConstellations, onStars, PC_AU, bvToRgb, type StarCatalog } from '../engine/stars';
import { TRUE_UNITS_PER_AU } from '../engine/scale';
import { eclipticToGalacticMatrix } from '../engine/motion';
import { useApp, store } from '../ui/appStore';
import { frame } from './frame';
import { useTexture } from './Bodies';
import { parseKey, SKY_RADIUS } from './targets';

const PC_UNITS = PC_AU * TRUE_UNITS_PER_AU;

const STAR_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aAbsMag;
attribute float aMag;
attribute vec3 aColor;
uniform float uTrue;
uniform float uPixelRatio;
uniform float uPcUnits;
uniform float uLimit;
varying vec3 vColor;
varying float vAlpha;
varying float vCore;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  // Apparent magnitude from where the camera actually is (true scale), or from the Sun (sky mode).
  float m = aMag;
  if (uTrue > 0.5) {
    float dpc = max(length(wp.xyz - cameraPosition) / uPcUnits, 1e-7);
    m = aAbsMag + 5.0 * log(dpc) / log(10.0) - 5.0;
  }
  float s = clamp(4.4 - 0.6 * m, 1.0, 22.0);
  gl_PointSize = s * uPixelRatio;
  vAlpha = clamp((uLimit - m) / 5.0, 0.0, 1.0) * 0.9;
  vCore = clamp(-m / 4.0, 0.0, 1.0);
  vColor = aColor;
  #include <logdepthbuf_vertex>
}`;

const STAR_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
varying float vAlpha;
varying float vCore;
void main() {
  #include <logdepthbuf_fragment>
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = exp(-d * d * 10.0);
  float halo = exp(-d * 3.5) * 0.35 * (0.3 + vCore);
  float a = (core + halo) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.5) * a, a);
  #include <colorspace_fragment>
}`;

export function useStars(): StarCatalog | null {
  const [s, set] = useState(getStars());
  useEffect(() => onStars(() => set(getStars())), []);
  return s;
}

/** Shared local positions of stars (for picking and labels). */
export const starState = { positions: null as Float32Array | null };

/**
 * Real stars (HYG). In compressed scale they sit on a distant sphere around the
 * camera with their catalogue magnitudes. In true scale they're at their real
 * 3D positions and brightness follows the inverse-square law from wherever you
 * are, so flying toward a star makes it brighten.
 */
export function Stars() {
  const cat = useStars();
  const showStars = useApp((s) => s.layers.stars);
  const showCon = useApp((s) => s.layers.constellations);
  const dpr = useThree((s) => s.viewport.dpr);
  const camera = useThree((s) => s.camera);

  const geometry = useMemo(() => {
    if (!cat) return null;
    const g = new BufferGeometry();
    const n = cat.count;
    const abs = new Float32Array(n);
    const mag = new Float32Array(n);
    const col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      mag[k] = cat.data[k * 6 + 3];
      abs[k] = cat.data[k * 6 + 4];
      col.set(bvToRgb(cat.data[k * 6 + 5]), k * 3);
    }
    const pos = new Float32Array(n * 3);
    starState.positions = pos;
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aAbsMag', new BufferAttribute(abs, 1));
    g.setAttribute('aMag', new BufferAttribute(mag, 1));
    g.setAttribute('aColor', new BufferAttribute(col, 3));
    return g;
  }, [cat]);

  const material = useMemo(
    () => new ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: { uTrue: { value: 0 }, uPixelRatio: { value: 1 }, uPcUnits: { value: PC_UNITS }, uLimit: { value: 7.5 } },
    }),
    [],
  );

  const lines = useMemo(() => {
    if (!cat) return null;
    const segs = getConstellations().flatMap((c) => c.segs);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(segs.length * 3), 3));
    const l = new LineSegments(g, new LineBasicMaterial({ color: '#5f86c9', transparent: true, opacity: 0.35, depthWrite: false }));
    l.frustumCulled = false;
    return { l, segs };
  }, [cat]);

  const tmp = useMemo(() => ({ q: new Quaternion(), cam: new Vector3() }), []);

  useFrame(() => {
    if (!cat || !geometry) return;
    const s = store.get();
    const pos = geometry.attributes.position as BufferAttribute;
    const arr = pos.array as Float32Array;
    const isTrue = s.scale === 'true';
    // Camera position in the world group's local frame.
    tmp.q.copy(frame.groupQuat).invert();
    tmp.cam.copy(camera.position).applyQuaternion(tmp.q);
    for (let k = 0; k < cat.count; k++) {
      const x = cat.data[k * 6];
      const y = cat.data[k * 6 + 1];
      const z = cat.data[k * 6 + 2];
      if (isTrue) {
        arr[k * 3] = x * PC_UNITS - frame.origin.x;
        arr[k * 3 + 1] = z * PC_UNITS - frame.origin.z;
        arr[k * 3 + 2] = -(y * PC_UNITS - frame.origin.y);
      } else {
        const r = Math.hypot(x, y, z);
        arr[k * 3] = tmp.cam.x + (x / r) * SKY_RADIUS;
        arr[k * 3 + 1] = tmp.cam.y + (z / r) * SKY_RADIUS;
        arr[k * 3 + 2] = tmp.cam.z - (y / r) * SKY_RADIUS;
      }
    }
    pos.needsUpdate = true;
    material.uniforms.uTrue.value = isTrue ? 1 : 0;
    material.uniforms.uPixelRatio.value = dpr;
    material.uniforms.uLimit.value = 6.9;

    if (lines && s.layers.constellations) {
      const lp = lines.l.geometry.attributes.position as BufferAttribute;
      const la = lp.array as Float32Array;
      lines.segs.forEach((idx, j) => {
        la[j * 3] = arr[idx * 3];
        la[j * 3 + 1] = arr[idx * 3 + 1];
        la[j * 3 + 2] = arr[idx * 3 + 2];
      });
      lp.needsUpdate = true;
    }
  });

  if (!geometry) return null;
  return (
    <>
      {showStars && <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-1} />}
      {showCon && lines && <primitive object={lines.l} />}
      <StarGlobe />
    </>
  );
}

/** A glowing sphere for the selected/focused star when you're close enough to see its disc (true scale). */
function StarGlobe() {
  const cat = useStars();
  const key = useApp((s) => (s.focus.startsWith('star:') ? s.focus : s.selected?.startsWith('star:') ? s.selected : null));
  const mesh = useRef<Mesh>(null);
  const info = useMemo(() => {
    if (!cat || !key) return null;
    const k = Number(parseKey(key).id);
    const M = cat.data[k * 6 + 4];
    const bv = cat.data[k * 6 + 5];
    const L = Math.pow(10, -0.4 * (M - 4.83));
    const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
    const R = Math.sqrt(L) / Math.pow(T / 5772, 2); // solar radii (Stefan–Boltzmann)
    return { k, radius: Math.min(R, 1500) * 696_000 * (TRUE_UNITS_PER_AU / 149_597_870.7), color: bvToRgb(bv) };
  }, [cat, key]);
  useFrame(() => {
    if (!mesh.current || !info || !cat) return;
    mesh.current.visible = frame.mode === 'true';
    const o = info.k * 6;
    mesh.current.position.set(cat.data[o] * PC_UNITS - frame.origin.x, cat.data[o + 2] * PC_UNITS - frame.origin.z, -(cat.data[o + 1] * PC_UNITS - frame.origin.y));
    mesh.current.scale.setScalar(info.radius);
  });
  if (!info) return null;
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[1, 48, 24]} />
      <meshBasicMaterial color={info.color.map((c) => c * 2.2) as unknown as [number, number, number]} toneMapped={false} />
    </mesh>
  );
}

/* ---------------------------------------------------------------- Milky Way */

const SKY_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vDir;
void main() {
  vDir = (modelMatrix * vec4(position, 0.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;

const SKY_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform mat3 uWorldToGal;
uniform float uBrightness;
varying vec3 vDir;
void main() {
  #include <logdepthbuf_fragment>
  vec3 g = normalize(uWorldToGal * normalize(vDir));
  float l = atan(g.y, g.x);
  float b = asin(clamp(g.z, -1.0, 1.0));
  // Panorama: galactic centre in the middle, longitude increasing to the left, south at the top.
  vec2 uv = vec2(fract(0.5 - l / (2.0 * PI)), 0.5 - b / PI);
  vec3 c = texture2D(uMap, uv).rgb;
  gl_FragColor = vec4(c * uBrightness, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * The Milky Way panorama (Solar System Scope, CC BY 4.0) mapped by galactic
 * longitude/latitude, so it lines up with the real stars and the galactic frame.
 */
export function MilkyWay() {
  const show = useApp((s) => s.layers.milkyWay);
  const map = useTexture('milky_way.jpg');
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () => new ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { uMap: { value: null }, uWorldToGal: { value: new Matrix3() }, uBrightness: { value: 1.25 } },
    }),
    [],
  );
  useEffect(() => {
    if (map) material.uniforms.uMap.value = map;
  }, [map, material]);
  const R = useMemo(() => {
    const m = eclipticToGalacticMatrix();
    return new Matrix3().set(m[0][0], m[0][1], m[0][2], m[1][0], m[1][1], m[1][2], m[2][0], m[2][1], m[2][2]);
  }, []);
  const tmp = useMemo(() => ({ q: new Quaternion(), m4: new Matrix4(), rot: new Matrix3(), sceneToEcl: new Matrix3().set(1, 0, 0, 0, 0, -1, 0, 1, 0) }), []);

  useFrame(({ camera }) => {
    if (!mesh.current) return;
    mesh.current.position.copy(camera.position);
    // world → (undo group rotation) → scene local → ecliptic (x, −z, y) → galactic
    tmp.q.copy(frame.groupQuat).invert();
    tmp.rot.setFromMatrix4(tmp.m4.makeRotationFromQuaternion(tmp.q));
    material.uniforms.uWorldToGal.value.copy(R).multiply(tmp.sceneToEcl).multiply(tmp.rot);
  });
  if (!show || !map) return null;
  return (
    <mesh ref={mesh} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1e6, 64, 32]} />
    </mesh>
  );
}
