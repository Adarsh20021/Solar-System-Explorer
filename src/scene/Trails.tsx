import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, Color, type InterleavedBufferAttribute } from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { BODIES } from '../data/bodies';
import { TrailSampler, trailSampleCount } from '../engine/trails';
import { sunVelocityEclipticAUPerDay, type MotionMode } from '../engine/motion';
import { displayFromHelio, motionScale } from '../engine/scale';
import { heliocentricAU, spacecraftHeliocentric } from '../engine/ephemeris';
import { SPACECRAFT } from '../engine/spacecraft';
import type { Vec3 } from '../engine/orbits';
import { useApp } from '../ui/appStore';
import { frame } from './frame';

type Props = {
  id: string;
  color: string;
  periodDays: number | null;
  mode: MotionMode;
  windowDays: number;
  selected: boolean;
  dim?: number;
  displayAt: (jd: number, out: Vec3) => void;
};

/**
 * A glowing trail showing where a body has been as the Sun moves through space.
 * The Line2 buffers are allocated once per sample count and rewritten in place.
 */
function Trail({ color, periodDays, mode, windowDays, selected, dim = 1, displayAt }: Props) {
  const size = useThree((s) => s.size);
  const n = trailSampleCount(periodDays, windowDays);
  const velocity = useMemo(() => sunVelocityEclipticAUPerDay(mode), [mode]);
  const sampler = useMemo(() => new TrailSampler(), []);

  const { line, scratch } = useMemo(() => {
    const geometry = new LineGeometry();
    geometry.setPositions(new Float32Array(n * 3));
    geometry.setColors(new Float32Array(n * 3));
    const material = new LineMaterial({ vertexColors: true, linewidth: 1.6, transparent: true, depthWrite: false, blending: AdditiveBlending });
    const l = new Line2(geometry, material);
    l.frustumCulled = false;
    return { line: l, scratch: new Float32Array(n * 3) };
  }, [n]);

  useEffect(() => () => {
    line.geometry.dispose();
    (line.material as LineMaterial).dispose();
  }, [line]);

  useEffect(() => {
    const c = new Color(selected ? '#ffd27a' : color);
    const gain = (selected ? 1.4 : 1.0) * dim;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const f = Math.pow(i / (n - 1), 1.8) * gain;
      colors[i * 3] = c.r * f;
      colors[i * 3 + 1] = c.g * f;
      colors[i * 3 + 2] = c.b * f;
    }
    writeSegments(line.geometry.attributes.instanceColorStart as InterleavedBufferAttribute, colors);
    (line.material as LineMaterial).linewidth = selected ? 2.4 : 1.6;
  }, [line, n, color, selected, dim]);

  useFrame(() => {
    (line.material as LineMaterial).resolution.set(size.width, size.height);
    sampler.fill(scratch, displayAt, frame.jd, windowDays, velocity, motionScale(frame.mode), frame.origin, frame.mode);
    writeSegments(line.geometry.attributes.instanceStart as InterleavedBufferAttribute, scratch);
  });

  return <primitive object={line} />;
}

function writeSegments(attr: InterleavedBufferAttribute, polyline: Float32Array) {
  const buf = attr.data;
  const arr = buf.array as Float32Array;
  const n = polyline.length / 3;
  for (let i = 0; i < n - 1; i++) {
    const o = i * 6;
    const a = i * 3;
    arr[o] = polyline[a];
    arr[o + 1] = polyline[a + 1];
    arr[o + 2] = polyline[a + 2];
    arr[o + 3] = polyline[a + 3];
    arr[o + 4] = polyline[a + 4];
    arr[o + 5] = polyline[a + 5];
  }
  buf.needsUpdate = true;
}

export function Trails() {
  const mode = useApp((s) => s.mode);
  const years = useApp((s) => s.trailYears[s.mode]);
  const selected = useApp((s) => s.selected);
  const showSc = useApp((s) => s.layers.spacecraft);
  if (mode === 'rest') return null;
  const windowDays = years * 365.25;
  const tmp = { x: 0, y: 0, z: 0 };
  return (
    <>
      {BODIES.filter((b) => b.type !== 'moon').map((b) => (
        <Trail
          key={b.id}
          id={b.id}
          color={b.color}
          periodDays={b.type === 'star' ? null : b.periodDays ?? null}
          mode={mode}
          windowDays={windowDays}
          selected={selected === `body:${b.id}`}
          dim={b.type === 'star' ? 0.6 : b.type === 'dwarf-planet' ? 0.6 : 1}
          displayAt={(jd, out) => displayFromHelio(heliocentricAU(b.id, jd, tmp), frame.mode, out)}
        />
      ))}
      {showSc &&
        SPACECRAFT.filter((s) => s.kind === 'trajectory').map((s) => (
          <Trail
            key={s.id}
            id={s.id}
            color={s.color}
            periodDays={365}
            mode={mode}
            windowDays={windowDays}
            selected={selected === `sc:${s.id}`}
            dim={0.7}
            displayAt={(jd, out) => {
              if (!spacecraftHeliocentric(s.id, Math.max(jd, s.launchJd + 1), tmp)) heliocentricAU('earth', jd, tmp);
              displayFromHelio(tmp, frame.mode, out);
            }}
          />
        ))}
    </>
  );
}
