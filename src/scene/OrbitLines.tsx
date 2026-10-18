import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { Vector3, type Group } from 'three';
import type { Line2 } from 'three-stdlib';
import { BODIES, BODY_BY_ID } from '../data/bodies';
import type { Body } from '../data/types';
import { orbitPathFor, smallBodyOrbit, type OrbitPath } from '../engine/orbitPaths';
import { displayFromHelio, moonDisplayOffset, type ScaleMode } from '../engine/scale';
import { relativePositionAU } from '../engine/ephemeris';
import { getCatalog, CLASS_INFO, smallBodyPosition } from '../engine/smallbodies';
import type { Vec3 } from '../engine/orbits';
import { useApp } from '../ui/appStore';
import { frame, toWorld } from './frame';
import { parseKey } from './targets';

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };

function mapPoint(p: Vec3, parent: Body | null, mode: ScaleMode): Vec3 {
  return parent && parent.type !== 'star' ? moonDisplayOffset(p, parent, mode) : displayFromHelio(p, mode);
}

/**
 * One orbit line. Built from orbital elements (cheap), relative to the parent,
 * and shifted every frame by the tiny difference between the ellipse and the
 * precise ephemeris so the body always sits exactly on its line.
 */
function Orbit({ id, path, parent, color, selected, actual, rebuildDays }: {
  id: string;
  path: (jd: number) => OrbitPath | null;
  parent: Body | null;
  color: string;
  selected: boolean;
  actual: (jd: number, out: Vec3) => Vec3; // position relative to parent, AU
  rebuildDays: number;
}) {
  const group = useRef<Group>(null);
  const line = useRef<Line2>(null);
  const mode = useApp((s) => s.scale);
  const [built, setBuilt] = useState(() => ({ jd: frame.jd, mode, path: path(frame.jd) }));
  const points = useMemo(() => {
    if (!built.path) return null;
    const pts = built.path.points.map((p) => mapPoint(p, parent, built.mode)).map((p) => [p.x, p.z, -p.y] as [number, number, number]);
    return pts.every((q) => Number.isFinite(q[0] + q[1] + q[2])) ? pts : null;
  }, [built, parent]);
  const tmp = useMemo(() => ({ a: { x: 0, y: 0, z: 0 }, m: { x: 0, y: 0, z: 0 }, w: new Vector3(), c: new Vector3() }), []);

  useFrame(() => {
    if (Math.abs(frame.jd - built.jd) > rebuildDays || frame.mode !== built.mode) {
      setBuilt({ jd: frame.jd, mode: frame.mode, path: path(frame.jd) });
      return;
    }
    const g = group.current;
    if (!g || !built.path) return;
    // Shift: (precise position) − (ellipse model position), both mapped to display space.
    const a = mapPoint(actual(frame.jd, tmp.a), parent, frame.mode);
    const m = mapPoint(built.path.modelAt(frame.jd, tmp.m), parent, frame.mode);
    const base = parent ? frame.display.get(parent.id)! : ZERO;
    const px = base.x + a.x - m.x - frame.origin.x;
    const py = base.y + a.y - m.y - frame.origin.y;
    const pz = base.z + a.z - m.z - frame.origin.z;
    g.position.set(px, pz, -py);

    // Moon orbits fade out when you're far from their planet.
    let opacity = selected ? 0.75 : 0.22;
    if (parent && parent.type !== 'star') {
      toWorld(base, tmp.w);
      const dist = tmp.w.distanceTo(frame.cameraWorld);
      const size = Math.hypot(a.x, a.y, a.z) || 1;
      opacity *= Math.min(1, Math.max(0, (60 - dist / size) / 40));
    }
    if (line.current) {
      line.current.visible = opacity > 0.01;
      (line.current.material as { opacity: number }).opacity = opacity;
    }
  });

  if (!points) return null;
  return (
    <group ref={group} name={`orbit-${id}`}>
      <Line ref={line} points={points} color={selected ? '#ffd27a' : color} lineWidth={selected ? 1.6 : 1} transparent opacity={0.2} depthWrite={false} />
    </group>
  );
}

export function OrbitLines() {
  const show = useApp((s) => s.layers.orbits);
  const moons = useApp((s) => s.layers.moons);
  const selected = useApp((s) => s.selected);
  const sbIndex = selected && parseKey(selected).kind === 'sb' ? Number(parseKey(selected).id) : null;

  return (
    <>
      {show &&
        BODIES.filter((b) => b.type !== 'star' && (moons || b.type !== 'moon')).map((b) => {
          const parent = b.parent ? BODY_BY_ID.get(b.parent)! : null;
          return (
            <Orbit
              key={b.id}
              id={b.id}
              path={(jd) => orbitPathFor(b, jd)}
              parent={parent}
              color={b.color}
              selected={selected === `body:${b.id}`}
              actual={(jd, out) => relativePositionAU(b, jd, out)}
              rebuildDays={b.type === 'moon' ? Math.min(30, (b.periodDays ?? 10) * 10) : 365}
            />
          );
        })}
      {sbIndex !== null && getCatalog() && (
        <Orbit
          key={`sb-${sbIndex}`}
          id={`sb-${sbIndex}`}
          path={() => smallBodyOrbit(sbIndex)}
          parent={null}
          color={CLASS_INFO[getCatalog()!.cls[sbIndex]]?.color ?? '#ccc'}
          selected
          actual={(jd, out) => smallBodyPosition(getCatalog()!, sbIndex, jd, out)}
          rebuildDays={1e9}
        />
      )}
    </>
  );
}
