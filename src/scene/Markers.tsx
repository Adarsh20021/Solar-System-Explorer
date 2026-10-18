import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Line, LineBasicMaterial, ShaderMaterial, Vector3, type Mesh, type PerspectiveCamera, type Points } from 'three';
import { BODIES, BODY_BY_ID } from '../data/bodies';
import { displayFromHelio, displayRadius } from '../engine/scale';
import { spacecraftHeliocentric } from '../engine/ephemeris';
import { SPACECRAFT } from '../engine/spacecraft';
import { useApp, store } from '../ui/appStore';
import { frame } from './frame';

const MARKER_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aSize;
attribute float aRadius;
attribute vec3 aColor;
attribute float aVisible;
uniform float uProjScale;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = max(-mv.z, 1e-12);
  float rpx = aRadius * uProjScale / depth;           // sphere radius on screen (CSS px)
  vAlpha = aVisible * (1.0 - smoothstep(aSize * 0.3, aSize * 0.75, rpx));
  vColor = aColor;
  gl_PointSize = aSize * uPixelRatio;
  #include <logdepthbuf_vertex>
}`;

const MARKER_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
varying float vAlpha;
void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float a = (1.0 - smoothstep(0.55, 1.0, d)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * (1.2 - 0.4 * d), a);
  #include <colorspace_fragment>
}`;

/** Things that get a marker dot: all catalogue bodies plus spacecraft. */
export const MARKER_KEYS = [...BODIES.map((b) => `body:${b.id}`), ...SPACECRAFT.map((s) => `sc:${s.id}`)];

/** Shared marker positions (local scene coords) for picking and labels. */
export const markerState = {
  positions: new Float32Array(MARKER_KEYS.length * 3),
  visible: new Uint8Array(MARKER_KEYS.length),
};

export function useProjScale() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  return () => size.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
}

export function Markers() {
  const points = useRef<Points>(null);
  const projScale = useProjScale();
  const dpr = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const n = MARKER_KEYS.length;
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSize', new BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aRadius', new BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aColor', new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aVisible', new BufferAttribute(new Float32Array(n), 1));
    MARKER_KEYS.forEach((k, i) => {
      const [kind, id] = k.split(':');
      const color = new Color(kind === 'body' ? BODY_BY_ID.get(id)!.color : SPACECRAFT.find((s) => s.id === id)!.color);
      (g.attributes.aColor as BufferAttribute).setXYZ(i, color.r, color.g, color.b);
      const b = BODY_BY_ID.get(id);
      const size = kind === 'sc' ? 5 : b?.type === 'star' ? 14 : b?.type === 'planet' ? 7 : b?.type === 'dwarf-planet' ? 5.5 : 4;
      (g.attributes.aSize as BufferAttribute).setX(i, size);
    });
    return g;
  }, []);
  const material = useMemo(
    () => new ShaderMaterial({
      vertexShader: MARKER_VERT,
      fragmentShader: MARKER_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: { uProjScale: { value: 1 }, uPixelRatio: { value: 1 } },
    }),
    [],
  );

  useFrame(() => {
    const s = store.get();
    const pos = geometry.attributes.position as BufferAttribute;
    const rad = geometry.attributes.aRadius as BufferAttribute;
    const vis = geometry.attributes.aVisible as BufferAttribute;
    const tmp = { x: 0, y: 0, z: 0 };
    MARKER_KEYS.forEach((k, i) => {
      const [kind, id] = k.split(':');
      let p = tmp;
      let visible = 1;
      let r = 0;
      if (kind === 'body') {
        const b = BODY_BY_ID.get(id)!;
        p = frame.display.get(id)!;
        r = displayRadius(b, s.scale);
        if (b.type === 'moon' && !s.layers.moons) visible = 0;
      } else {
        visible = s.layers.spacecraft && spacecraftHeliocentric(id, frame.jd, tmp) ? 1 : 0;
        if (visible) displayFromHelio(tmp, s.scale, tmp);
      }
      const x = p.x - frame.origin.x;
      const y = p.z - frame.origin.z;
      const z = -(p.y - frame.origin.y);
      pos.setXYZ(i, x, y, z);
      rad.setX(i, r);
      vis.setX(i, visible);
      markerState.positions[i * 3] = x;
      markerState.positions[i * 3 + 1] = y;
      markerState.positions[i * 3 + 2] = z;
      markerState.visible[i] = visible;
    });
    pos.needsUpdate = rad.needsUpdate = vis.needsUpdate = true;
    material.uniforms.uProjScale.value = projScale();
    material.uniforms.uPixelRatio.value = dpr;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}

function glowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,244,214,1)');
  grad.addColorStop(0.1, 'rgba(255,226,170,0.75)');
  grad.addColorStop(0.25, 'rgba(255,190,110,0.18)');
  grad.addColorStop(0.55, 'rgba(255,160,80,0.04)');
  grad.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

/** Camera-facing glow around the Sun with a minimum on-screen size, so it reads as a star from anywhere. */
export function SunGlow() {
  const mesh = useRef<Mesh>(null);
  const tex = useMemo(glowTexture, []);
  const projScale = useProjScale();
  const camWorld = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const p = frame.display.get('sun')!;
    m.position.set(p.x - frame.origin.x, p.z - frame.origin.z, -(p.y - frame.origin.y));
    camera.getWorldPosition(camWorld);
    m.lookAt(camWorld);
    const worldPos = m.getWorldPosition(new Vector3());
    const dist = worldPos.distanceTo(camWorld);
    const r = displayRadius(BODY_BY_ID.get('sun')!, frame.mode);
    const minWorld = (70 * dist) / projScale();
    m.scale.setScalar(Math.max(r * 4.5, minWorld));
  });
  return (
    <mesh ref={mesh} renderOrder={2}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

/** Spacecraft paths so far (launch → now), recomputed as time moves. */
export function SpacecraftPaths() {
  const show = useApp((s) => s.layers.spacecraft);
  const selected = useApp((s) => s.selected);
  const lines = useMemo(
    () =>
      SPACECRAFT.filter((s) => s.kind === 'trajectory').map((sc) => {
        const n = 400;
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
        const mat = new LineBasicMaterial({ color: sc.color, transparent: true, opacity: 0.5, depthWrite: false });
        const l = new Line(g, mat);
        l.frustumCulled = false;
        return { sc, line: l, n };
      }),
    [],
  );
  useEffect(() => () => lines.forEach((l) => (l.line.geometry.dispose(), (l.line.material as LineBasicMaterial).dispose())), [lines]);

  useFrame(() => {
    const tmp = { x: 0, y: 0, z: 0 };
    for (const { sc, line, n } of lines) {
      const pos = line.geometry.attributes.position as BufferAttribute;
      const end = frame.jd;
      const start = sc.rows![0][0];
      line.visible = end > start;
      if (!line.visible) continue;
      for (let i = 0; i < n; i++) {
        const jd = start + ((end - start) * i) / (n - 1);
        spacecraftHeliocentric(sc.id, jd, tmp);
        displayFromHelio(tmp, frame.mode, tmp);
        pos.setXYZ(i, tmp.x - frame.origin.x, tmp.z - frame.origin.z, -(tmp.y - frame.origin.y));
      }
      pos.needsUpdate = true;
      (line.material as LineBasicMaterial).opacity = selected === `sc:${sc.id}` ? 0.9 : 0.4;
    }
  });
  if (!show) return null;
  return (
    <>
      {lines.map(({ sc, line }) => (
        <primitive key={sc.id} object={line} />
      ))}
    </>
  );
}
