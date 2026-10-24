import { Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../engine/orbits';
import type { ScaleMode } from '../engine/scale';
import { clock } from '../simulation';

/**
 * Per-frame shared state, written at the start of each frame (World, Camera)
 * and read by everything that draws. Kept outside React so 60 fps updates
 * never trigger re-renders.
 *
 * Floating origin: all positions are computed in double-precision "display"
 * coordinates (scene units, ecliptic axes), then the origin — normally the body
 * the camera is focused on — is subtracted before handing float32 values to the
 * GPU. The camera therefore always works near (0, 0, 0), so true scale stays
 * jitter-free from metres to light-years.
 */
export const frame = {
  jd: clock.jd,
  mode: 'compressed' as ScaleMode,
  origin: { x: 0, y: 0, z: 0 } as Vec3,
  /**
   * Orbit-mode pan: how far (display units, ecliptic axes) the orbit pivot has
   * been dragged away from the focused body. The origin is focus + panOffset,
   * so the pivot still travels with the body while sitting anywhere near it.
   */
  panOffset: { x: 0, y: 0, z: 0 } as Vec3,
  /** Set to ask the camera to glide the pan offset back to zero. */
  recentring: false,
  /** Absolute display positions of catalogue bodies by id. */
  display: new Map<string, Vec3>(),
  /** Heliocentric positions (AU) of catalogue bodies by id. */
  helio: new Map<string, Vec3>(),
  /** Moon positions relative to parent, AU (for orientation). */
  rel: new Map<string, Vec3>(),
  /** Rotation of the world group (ecliptic → galactic frame when the Sun moves). */
  groupQuat: new Quaternion(),
  /** Camera position in world (three.js) space and distance to the focus. */
  cameraWorld: new Vector3(),
  frameCount: 0,
};

/** Display coordinates → world (three.js) position relative to the origin. */
export function toWorld(p: Vec3, out: Vector3): Vector3 {
  out.set(p.x - frame.origin.x, p.z - frame.origin.z, -(p.y - frame.origin.y));
  return out.applyQuaternion(frame.groupQuat);
}

/** Display coordinates → local (pre-rotation) scene coordinates relative to the origin. */
export function toLocal(p: Vec3, out: Vector3): Vector3 {
  return out.set(p.x - frame.origin.x, p.z - frame.origin.z, -(p.y - frame.origin.y));
}

const inv = new Quaternion();
/** A world-space displacement → display-space displacement. */
export function worldToDisplayDelta(w: Vector3, out: Vec3): Vec3 {
  const v = w.clone().applyQuaternion(inv.copy(frame.groupQuat).invert());
  out.x = v.x;
  out.y = -v.z;
  out.z = v.y;
  return out;
}
