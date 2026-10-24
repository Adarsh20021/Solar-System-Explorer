import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial } from 'three';
import { useApp, store } from '../ui/appStore';
import { World } from './World';
import { CameraController } from './CameraController';
import { Bodies } from './Bodies';
import { OrbitLines } from './OrbitLines';
import { Trails } from './Trails';
import { Markers, SunGlow, SpacecraftPaths } from './Markers';
import { AsteroidBelts, Comets } from './SmallBodies';
import { Stars, MilkyWay } from './Stars';
import { Labels, Picking } from './Overlay';
import { frame } from './frame';
import { targetDisplay } from './targets';

/** Live line between the two endpoints of the distance tool. */
function MeasureLine() {
  const open = useApp((s) => s.measure.open && !!s.measure.a && !!s.measure.b);
  const line = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
    const l = new Line(g, new LineBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.9, depthTest: false }));
    l.frustumCulled = false;
    l.renderOrder = 10;
    return l;
  }, []);
  useFrame(() => {
    const m = store.get().measure;
    if (!m.a || !m.b) return;
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 0, y: 0, z: 0 };
    if (!targetDisplay(m.a, frame.jd, frame.mode, a) || !targetDisplay(m.b, frame.jd, frame.mode, b)) return;
    const p = line.geometry.attributes.position as BufferAttribute;
    p.setXYZ(0, a.x - frame.origin.x, a.z - frame.origin.z, -(a.y - frame.origin.y));
    p.setXYZ(1, b.x - frame.origin.x, b.z - frame.origin.z, -(b.y - frame.origin.y));
    p.needsUpdate = true;
  });
  return open ? <primitive object={line} /> : null;
}

function Effects() {
  const bloom = useApp((s) => s.layers.bloom);
  if (!bloom) return null;
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={0.9} luminanceThreshold={1.0} luminanceSmoothing={0.2} radius={0.7} />
    </EffectComposer>
  );
}

export function Scene() {
  return (
    <>
      <color attach="background" args={['#02030a']} />
      <MilkyWay />
      <World>
        <Stars />
        <OrbitLines />
        <Trails />
        <AsteroidBelts />
        <Comets />
        <Bodies />
        <SunGlow />
        <SpacecraftPaths />
        <Markers />
        <MeasureLine />
      </World>
      <OrbitControls makeDefault enablePan screenSpacePanning panSpeed={0.9}enableDamping dampingFactor={0.08} zoomSpeed={1.1} rotateSpeed={0.6} minDistance={0.001} maxDistance={3e5} />
      <CameraController />
      <Labels />
      <Picking />
      <Effects />
    </>
  );
}
