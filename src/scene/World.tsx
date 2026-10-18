import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Matrix4, Quaternion, type Group } from 'three';
import { BODIES_PARENT_FIRST, BODY_BY_ID } from '../data/bodies';
import { heliocentricAU, relativePositionAU } from '../engine/ephemeris';
import { displayFromHelio, moonDisplayOffset } from '../engine/scale';
import { eclipticToGalacticMatrix } from '../engine/motion';
import { clock } from '../simulation';
import { store } from '../ui/appStore';
import { frame } from './frame';

for (const b of BODIES_PARENT_FIRST) {
  frame.display.set(b.id, { x: 0, y: 0, z: 0 });
  frame.helio.set(b.id, { x: 0, y: 0, z: 0 });
  if (b.type === 'moon') frame.rel.set(b.id, { x: 0, y: 0, z: 0 });
}

/** Rotation that lays the galactic plane flat (applied when the Sun is moving). */
function galacticQuaternion(): Quaternion {
  const R = eclipticToGalacticMatrix();
  const S = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
  const Rm = new Matrix4().set(R[0][0], R[0][1], R[0][2], 0, R[1][0], R[1][1], R[1][2], 0, R[2][0], R[2][1], R[2][2], 0, 0, 0, 0, 1);
  return new Quaternion().setFromRotationMatrix(S.clone().multiply(Rm).multiply(S.clone().invert()));
}

/**
 * Runs first every frame: advances the shared frame state (time, scale mode,
 * every catalogue body's display position) and rotates the world group into
 * the galactic frame when the Sun's motion is shown.
 */
export function World({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null);
  const galactic = useMemo(galacticQuaternion, []);
  const identity = useMemo(() => new Quaternion(), []);

  useFrame((_, dt) => {
    const s = store.get();
    frame.jd = clock.jd;
    frame.mode = s.scale;
    frame.frameCount++;
    for (const b of BODIES_PARENT_FIRST) {
      const out = frame.display.get(b.id)!;
      const h = frame.helio.get(b.id)!;
      if (b.type === 'moon' && b.parent) {
        const rel = relativePositionAU(b, frame.jd, frame.rel.get(b.id)!);
        const parent = frame.display.get(b.parent)!;
        const ph = frame.helio.get(b.parent)!;
        h.x = ph.x + rel.x;
        h.y = ph.y + rel.y;
        h.z = ph.z + rel.z;
        const off = moonDisplayOffset(rel, BODY_BY_ID.get(b.parent)!, s.scale);
        out.x = parent.x + off.x;
        out.y = parent.y + off.y;
        out.z = parent.z + off.z;
      } else {
        heliocentricAU(b.id, frame.jd, h);
        displayFromHelio(h, s.scale, out);
      }
    }
    if (group.current) {
      const goal = s.mode !== 'rest' ? galactic : identity;
      group.current.quaternion.slerp(goal, 1 - Math.exp(-dt * 3));
      frame.groupQuat.copy(group.current.quaternion);
    }
  }, -3);

  return <group ref={group}>{children}</group>;
}
