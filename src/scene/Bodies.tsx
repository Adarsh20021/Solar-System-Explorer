import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, Matrix4, Quaternion, RingGeometry, TextureLoader, Vector3, type Group, type Mesh, type ShaderMaterial, type Texture } from 'three';
import { BODIES, BODY_BY_ID, MOONS_OF } from '../data/bodies';
import type { Body } from '../data/types';
import { displayRadius, ringDisplayRadius } from '../engine/scale';
import { iauOrientation, simpleOrientation, synchronousOrientation, type Mat3 } from '../engine/rotation';
import { relativePositionAU } from '../engine/ephemeris';
import { AU_KM } from '../engine/orbits';
import { useApp, store } from '../ui/appStore';
import { frame, toWorld } from './frame';
import { createAtmosphereMaterial, createPlanetMaterial, createRingMaterial, srgb } from './materials';
import { saturnRingTexture, uranusRingTexture } from './rings';

const BASE = import.meta.env.BASE_URL;
const loader = new TextureLoader();
const cache = new Map<string, Promise<Texture>>();

/** Load a texture once, without suspending the scene. */
export function useTexture(file: string | null | undefined, color = true): Texture | null {
  const [tex, setTex] = useState<Texture | null>(null);
  useEffect(() => {
    if (!file) return;
    let alive = true;
    if (!cache.has(file)) cache.set(file, loader.loadAsync(`${BASE}textures/${file}`).then((t) => (color ? srgb(t) : t)));
    cache.get(file)!.then((t) => alive && setTex(t)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [file, color]);
  return tex;
}

// Ecliptic (x, y, z) ↔ three.js (x, z, −y).
const S = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
const S_INV = S.clone().invert();
const m4 = new Matrix4();

/** Body-fixed → ecliptic rotation as a three.js quaternion in scene axes. */
export function orientationQuaternion(m: Mat3, out: Quaternion): Quaternion {
  m4.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
  m4.premultiply(S).multiply(S_INV);
  return out.setFromRotationMatrix(m4);
}

export function orientationOf(body: Body, jd: number): Mat3 {
  if (body.synchronous && body.parent) {
    const rel = frame.rel.get(body.id) ?? relativePositionAU(body, jd);
    const later = relativePositionAU(body, jd + (body.periodDays ?? 1) / 200);
    return synchronousOrientation(rel, later);
  }
  return iauOrientation(body, jd) ?? simpleOrientation(body, jd);
}

/** Bodies that can cast shadows on `body`: its moons, or its parent and siblings. */
function occludersFor(body: Body): Body[] {
  if (body.type === 'moon' && body.parent) {
    const sibs = (MOONS_OF.get(body.parent) ?? []).filter((m) => m.id !== body.id).sort((a, b) => b.radiusKm - a.radiusKm);
    return [BODY_BY_ID.get(body.parent)!, ...sibs.slice(0, 3)];
  }
  return [...(MOONS_OF.get(body.id) ?? [])].sort((a, b) => b.radiusKm - a.radiusKm).slice(0, 4);
}

const rv = new Vector3();
/** An ecliptic-frame vector → world axes (scene axis swap, then the world group's rotation). */
function relToWorld(x: number, y: number, z: number, out: Vector3): Vector3 {
  return out.copy(rv.set(x, z, -y)).applyQuaternion(frame.groupQuat);
}

const HAUMEA_AXES: [number, number, number] = [1050 / 780, 840 / 780, 537 / 780];

function BodyMesh({ body }: { body: Body }) {
  const group = useRef<Group>(null);
  const globe = useRef<Mesh>(null);
  const clouds = useRef<Mesh>(null);
  const atmo = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const nightLights = useApp((s) => s.layers.nightLights);
  const showMoons = useApp((s) => s.layers.moons);

  const map = useTexture(body.texture);
  const night = useTexture(body.id === 'earth' ? 'earth_night.jpg' : null);
  const spec = useTexture(body.id === 'earth' ? 'earth_specular.jpg' : null, false);
  const cloudMap = useTexture(body.id === 'earth' ? 'earth_clouds.webp' : null);

  const material = useMemo(
    () =>
      createPlanetMaterial({
        color: body.color,
        emissive: body.type === 'star' ? 2.4 : 0,
        noise: body.texture ? 0 : body.type === 'moon' || body.type === 'dwarf-planet' ? 0.28 : 0,
      }),
    [body],
  );
  const cloudMaterial = useMemo(() => (body.id === 'earth' ? createPlanetMaterial({ cloud: true }) : null), [body]);
  const atmoMaterial = useMemo(() => (body.atmosphere ? createAtmosphereMaterial(body.atmosphere.color, body.atmosphere.strength) : null), [body]);
  const ringTex = useMemo(() => (body.rings ? (body.id === 'saturn' ? saturnRingTexture() : uranusRingTexture()) : null), [body]);
  const ringMaterial = useMemo(() => (ringTex ? createRingMaterial(ringTex) : null), [ringTex]);
  const ringGeometry = useMemo(() => {
    if (!body.rings) return null;
    const g = new RingGeometry(body.rings.innerKm, body.rings.outerKm, 256, 1);
    const pos = g.attributes.position;
    const radial = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      radial[i] = (Math.hypot(pos.getX(i), pos.getY(i)) - body.rings.innerKm) / (body.rings.outerKm - body.rings.innerKm);
    }
    g.setAttribute('radial', new BufferAttribute(radial, 1));
    return g;
  }, [body]);

  useEffect(() => {
    material.uniforms.uMap.value = map ?? material.uniforms.uMap.value;
    material.uniforms.uHasMap.value = !!map;
  }, [map, material]);
  useEffect(() => {
    if (night) material.uniforms.uNight.value = night;
    material.uniforms.uHasNight.value = !!night && nightLights;
  }, [night, nightLights, material]);
  useEffect(() => {
    if (spec) {
      material.uniforms.uSpec.value = spec;
      material.uniforms.uHasSpec.value = true;
    }
  }, [spec, material]);
  useEffect(() => {
    if (cloudMap && cloudMaterial) {
      cloudMaterial.uniforms.uMap.value = cloudMap;
      cloudMaterial.uniforms.uHasMap.value = true;
    }
  }, [cloudMap, cloudMaterial]);
  useEffect(() => {
    if (ringMaterial) {
      material.uniforms.uHasRing.value = true;
      material.uniforms.uRingTex.value = ringTex;
    }
  }, [ringMaterial, ringTex, material]);

  const occluders = useMemo(() => occludersFor(body), [body]);
  const tmp = useMemo(() => ({ v: new Vector3(), sun: new Vector3(), q: new Quaternion(), n: new Vector3() }), []);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const mode = frame.mode;
    toWorld(frame.display.get(body.id)!, tmp.v);
    // Local (pre-galactic-rotation) position: World's group applies the rotation.
    const p = frame.display.get(body.id)!;
    g.position.set(p.x - frame.origin.x, p.z - frame.origin.z, -(p.y - frame.origin.y));
    orientationQuaternion(orientationOf(body, frame.jd), g.quaternion);

    const r = displayRadius(body, mode);
    if (body.id === 'haumea') globe.current?.scale.set(r * HAUMEA_AXES[0], r * HAUMEA_AXES[2], r * HAUMEA_AXES[1]);
    else globe.current?.scale.setScalar(r);
    if (clouds.current) {
      clouds.current.scale.setScalar(r * (mode === 'true' ? 1.006 : 1.012));
      clouds.current.rotation.y = (frame.jd * 0.37) % (Math.PI * 2);
    }
    const shell = mode === 'true' ? 1.025 : 1.08;
    if (atmo.current) atmo.current.scale.setScalar(r * shell);

    // Lighting uniforms in world space.
    toWorld(frame.display.get('sun')!, tmp.sun);
    const sunR = displayRadius(BODY_BY_ID.get('sun')!, mode);
    const u = material.uniforms;
    u.uSunPos.value.copy(tmp.sun);
    u.uSunRadius.value = sunR;
    u.uAmbient.value = body.type === 'star' ? 0 : 0.035;
    // Eclipse geometry in physical units (this body's radii), rotated into world axes.
    const h = frame.helio.get(body.id)!;
    const kR = AU_KM / body.radiusKm;
    relToWorld(-h.x * kR, -h.y * kR, -h.z * kR, u.uSunRel.value);
    u.uSunRelRadius.value = 695_700 / body.radiusKm;
    let n = 0;
    for (const o of occluders) {
      if (o.type === 'moon' && !store.get().layers.moons) continue;
      const oh = frame.helio.get(o.id)!;
      relToWorld((oh.x - h.x) * kR, (oh.y - h.y) * kR, (oh.z - h.z) * kR, tmp.v);
      u.uOcc.value[n].set(tmp.v.x, tmp.v.y, tmp.v.z, o.radiusKm / body.radiusKm);
      if (++n >= 4) break;
    }
    u.uOccCount.value = n;
    if (cloudMaterial) {
      const cu = cloudMaterial.uniforms;
      cu.uSunPos.value.copy(tmp.sun);
      cu.uSunRadius.value = sunR;
      cu.uSunRel.value.copy(u.uSunRel.value);
      cu.uSunRelRadius.value = u.uSunRelRadius.value;
      for (let i = 0; i < n; i++) cu.uOcc.value[i].copy(u.uOcc.value[i]);
      cu.uOccCount.value = n;
    }
    if (atmoMaterial) {
      const au = atmoMaterial.uniforms;
      au.uSunPos.value.copy(tmp.sun);
      g.getWorldPosition(au.uCenter.value);
      au.uPlanetR.value = r;
      au.uShellR.value = shell;
    }

    if (ringMaterial && ring.current && body.rings) {
      const inner = ringDisplayRadius(body.rings.innerKm, body, mode);
      ring.current.scale.setScalar(inner / body.rings.innerKm);
      g.getWorldPosition(tmp.v);
      g.getWorldQuaternion(tmp.q);
      tmp.n.set(0, 1, 0).applyQuaternion(tmp.q);
      const ru = ringMaterial.uniforms;
      ru.uSunPos.value.copy(tmp.sun);
      ru.uPlanetPos.value.copy(tmp.v);
      ru.uPlanetRadius.value = r;
      ru.uNormal.value.copy(tmp.n);
      u.uRingNormal.value.copy(tmp.n);
      u.uRingCenter.value.copy(tmp.v);
      u.uRingRadii.value.set(inner, ringDisplayRadius(body.rings.outerKm, body, mode));
    }
  });

  if (body.type === 'moon' && !showMoons) return null;
  const segments = body.type === 'star' || body.type === 'planet' ? 96 : 48;
  return (
    <group ref={group} name={body.id}>
      <mesh ref={globe} material={material}>
        <sphereGeometry args={[1, segments, segments / 2]} />
      </mesh>
      {cloudMaterial && (
        <mesh ref={clouds} material={cloudMaterial}>
          <sphereGeometry args={[1, 96, 48]} />
        </mesh>
      )}
      {atmoMaterial && (
        <mesh ref={atmo} material={atmoMaterial}>
          <sphereGeometry args={[1, 64, 32]} />
        </mesh>
      )}
      {ringMaterial && ringGeometry && <mesh ref={ring} geometry={ringGeometry} material={ringMaterial} rotation={[-Math.PI / 2, 0, 0]} />}
    </group>
  );
}

export function Bodies() {
  return (
    <>
      {BODIES.map((b) => (
        <BodyMesh key={b.id} body={b} />
      ))}
    </>
  );
}

export type { ShaderMaterial };
