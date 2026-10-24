import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Euler, Vector3, type PerspectiveCamera } from 'three';
import { BODIES } from '../data/bodies';
import type { Vec3 } from '../engine/orbits';
import { displayRadius, type ScaleMode } from '../engine/scale';
import { store, useApp, type TargetKey } from '../ui/appStore';
import { frame, worldToDisplayDelta } from './frame';
import { parseKey, targetDisplay, targetName, targetRadius, viewDistance } from './targets';

type Controls = {
  enabled: boolean;
  zoomSpeed: number;
  target: Vector3;
  minDistance: number;
  maxDistance: number;
  update: () => void;
  addEventListener: (t: string, f: () => void) => void;
  removeEventListener: (t: string, f: () => void) => void;
};

type Flight = {
  from: TargetKey | null; // moving start (a body), or null for a fixed point
  fromPoint: Vec3;
  to: TargetKey;
  t0: number;
  duration: number;
  d0: number;
  d1: number;
  bump: number;
};

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ease = (s: number) => (s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2);

function maxDistance(mode: ScaleMode) {
  return mode === 'true' ? 3e10 : 3e5;
}

/**
 * Owns the camera and the floating origin.
 *  - Orbit mode: the origin follows the focused target, so the camera orbits it
 *    (and follows it as it moves) using OrbitControls around (0, 0, 0).
 *  - Fly-to: a Google-Maps-style flight that pulls back to show both ends,
 *    then dives in, gliding the origin from the old target to the new one.
 *  - Free mode: WASD/QE to fly, drag to look. The camera stays at (0, 0, 0) and
 *    the origin itself moves, so precision is perfect anywhere in space.
 */
export function CameraController() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const flightId = useApp((s) => s.flightId);
  const nav = useApp((s) => s.nav);
  const scale = useApp((s) => s.scale);
  const flight = useRef<Flight | null>(null);
  const lastFocus = useRef<TargetKey>(store.get().focus);
  const lastScale = useRef<ScaleMode>(scale);
  const keys = useRef(new Set<string>());
  const look = useRef({ dragging: false, x: 0, y: 0 });
  const prevNav = useRef(nav);

  // ---- Fly-to ----
  useEffect(() => {
    if (flightId === 0) return;
    const s = store.get();
    const to = s.focus;
    if (parseKey(to).kind === 'star' && s.scale === 'compressed') {
      // Stars only have real positions in true scale.
      store.set({ scale: 'true', announce: 'Switched to true scale to travel to the stars.' });
      return; // the scale effect re-triggers the flight
    }
    startFlight(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightId]);

  function startFlight(to: TargetKey) {
    const s = store.get();
    // A second click on the body we're already flying to shouldn't restart the flight.
    if (flight.current && flight.current.to === to) return;
    const target: Vec3 = { x: 0, y: 0, z: 0 };
    if (!targetDisplay(to, frame.jd, s.scale, target)) return;
    const panned = frame.panOffset.x !== 0 || frame.panOffset.y !== 0 || frame.panOffset.z !== 0;
    // Start from the exact current pivot: a moving body if we were orbiting it
    // un-panned, otherwise the fixed point in space we were looking at.
    const fromKey = s.nav === 'free' || panned || flight.current ? null : lastFocus.current;
    const fromPoint = { ...frame.origin };
    frame.panOffset.x = frame.panOffset.y = frame.panOffset.z = 0;
    frame.recentring = false;
    const d0 = Math.max(camera.position.length(), 1e-6);
    const d1 = viewDistance(to, s.scale);
    const sep = Math.hypot(target.x - fromPoint.x, target.y - fromPoint.y, target.z - fromPoint.z);
    const peak = Math.max(d0, d1, sep * 0.9);
    const mid = (Math.log(d0) + Math.log(d1)) / 2;
    const bump = Math.max(0, Math.log(peak) - mid);
    const duration = reducedMotion() ? 0.01 : Math.min(4.5, 1.3 + 0.45 * Math.log10(1 + sep / Math.min(d0, d1)));
    if (camera.position.lengthSq() < 1e-12) camera.position.set(0, 0.3, 1).multiplyScalar(d0);
    flight.current = { from: fromKey, fromPoint, to, t0: performance.now(), duration, d0, d1, bump };
    if (controls) controls.enabled = false;
    store.set({ nav: 'orbit' });
  }

  // ---- Scale switches: keep the focus, rescale the camera distance ----
  useEffect(() => {
    if (lastScale.current === scale) return;
    const old = lastScale.current;
    lastScale.current = scale;
    // A pan offset in the old scale's units means nothing in the new one.
    frame.panOffset.x = frame.panOffset.y = frame.panOffset.z = 0;
    frame.recentring = false;
    const focus = store.get().focus;
    const ratio = camera.position.length() / viewDistance(focus, old);
    camera.position.setLength(Math.max(viewDistance(focus, scale) * Math.min(Math.max(ratio, 0.2), 50), 1e-6));
    if (controls) {
      controls.maxDistance = maxDistance(scale);
      controls.minDistance = targetRadius(focus, scale) * 1.05;
    }
    if (parseKey(focus).kind === 'star' || flight.current) startFlight(focus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale]);

  // ---- Free-fly input ----
  useEffect(() => {
    const el = gl.domElement;
    const isTyping = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey) return;
      keys.current.add(e.code);
      if (store.get().nav === 'free' && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    const pd = (e: PointerEvent) => {
      if (store.get().nav !== 'free') return;
      look.current = { dragging: true, x: e.clientX, y: e.clientY };
    };
    const pm = (e: PointerEvent) => {
      if (!look.current.dragging) return;
      const dx = e.clientX - look.current.x;
      const dy = e.clientY - look.current.y;
      look.current.x = e.clientX;
      look.current.y = e.clientY;
      const eul = new Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      eul.y -= dx * 0.0035;
      eul.x = Math.max(-1.55, Math.min(1.55, eul.x - dy * 0.0035));
      camera.quaternion.setFromEuler(eul);
    };
    const pu = () => (look.current.dragging = false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    el.addEventListener('pointerdown', pd);
    window.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      el.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
    };
  }, [gl, camera]);

  // Entering / leaving free mode.
  useEffect(() => {
    if (nav === 'free') {
      flight.current = null;
      const d = worldToDisplayDelta(camera.position, { x: 0, y: 0, z: 0 });
      frame.origin.x += d.x;
      frame.origin.y += d.y;
      frame.origin.z += d.z;
      const dir = new Vector3();
      camera.getWorldDirection(dir);
      camera.position.set(0, 0, 0);
      camera.lookAt(dir);
      if (controls) controls.enabled = false;
    } else if (prevNav.current === 'free' && !flight.current) {
      // Leaving free-fly: orbit around the point we were looking at, not the
      // focused body, by keeping it as a pan offset from the focus. (H re-centres.)
      const d = Math.max(viewDistance(store.get().focus, store.get().scale) * 0.5, 1e-6);
      const fwd = new Vector3();
      camera.getWorldDirection(fwd);
      const pivot = worldToDisplayDelta(fwd.multiplyScalar(d), { x: 0, y: 0, z: 0 });
      const focusPos: Vec3 = { x: 0, y: 0, z: 0 };
      if (targetDisplay(store.get().focus, frame.jd, store.get().scale, focusPos)) {
        frame.panOffset.x = frame.origin.x + pivot.x - focusPos.x;
        frame.panOffset.y = frame.origin.y + pivot.y - focusPos.y;
        frame.panOffset.z = frame.origin.z + pivot.z - focusPos.z;
        frame.origin.x += pivot.x;
        frame.origin.y += pivot.y;
        frame.origin.z += pivot.z;
        camera.position.set(0, 0, 0).sub(new Vector3().copy(fwd));
      }
      if (controls) {
        controls.target.set(0, 0, 0);
        controls.enabled = true;
        controls.update();
      }
    } else if (controls && !flight.current) {
      controls.enabled = true;
    }
    prevNav.current = nav;
  }, [nav, camera, controls]);

  // ---- H: re-centre on the focused body (or fly back to it if already centred) ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.code !== 'KeyH') return;
      const s = store.get();
      if (s.nav === 'free') {
        store.flyTo(s.focus);
        return;
      }
      const p = frame.panOffset;
      if (Math.hypot(p.x, p.y, p.z) > 1e-9) {
        frame.recentring = true;
        store.set({ announce: `Re-centred on ${targetName(s.focus)}` });
      } else {
        store.flyTo(s.focus);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useFrame((_, dt) => {
    const s = store.get();
    const focusPos: Vec3 = { x: 0, y: 0, z: 0 };

    // Flight in progress.
    const f = flight.current;
    if (f) {
      const t = Math.min(1, (performance.now() - f.t0) / (f.duration * 1000));
      const e = ease(t);
      const from: Vec3 = { ...f.fromPoint };
      if (f.from) targetDisplay(f.from, frame.jd, s.scale, from);
      const to: Vec3 = { x: 0, y: 0, z: 0 };
      targetDisplay(f.to, frame.jd, s.scale, to);
      frame.origin.x = from.x + (to.x - from.x) * e;
      frame.origin.y = from.y + (to.y - from.y) * e;
      frame.origin.z = from.z + (to.z - from.z) * e;
      const logd = Math.log(f.d0) + (Math.log(f.d1) - Math.log(f.d0)) * e + f.bump * Math.sin(Math.PI * e);
      camera.position.setLength(Math.exp(logd));
      camera.lookAt(0, 0, 0);
      if (t >= 1) {
        flight.current = null;
        lastFocus.current = f.to;
        if (controls) {
          controls.enabled = true;
          controls.minDistance = targetRadius(f.to, s.scale) * 1.05;
          controls.maxDistance = maxDistance(s.scale);
          controls.update();
        }
        store.set({ announce: `Arrived at ${targetName(f.to)}` });
      }
      frame.cameraWorld.copy(camera.position);
      return;
    }

    if (s.nav === 'free') {
      // Speed scales with distance to the nearest body surface.
      let nearest = Infinity;
      for (const b of BODIES) {
        const p = frame.display.get(b.id)!;
        const d = Math.hypot(p.x - frame.origin.x, p.y - frame.origin.y, p.z - frame.origin.z) - displayRadius(b, s.scale);
        if (d < nearest) nearest = d;
      }
      const k = keys.current;
      const v = new Vector3(
        (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
        (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0),
        (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0),
      );
      if (v.lengthSq() > 0) {
        const boost = k.has('ShiftLeft') || k.has('ShiftRight') ? 6 : 1;
        const speed = Math.max(nearest, s.scale === 'true' ? 1e-4 : 0.05) * 0.8 * boost / 60;
        v.normalize().multiplyScalar(speed).applyQuaternion(camera.quaternion);
        const d = worldToDisplayDelta(v, { x: 0, y: 0, z: 0 });
        frame.origin.x += d.x;
        frame.origin.y += d.y;
        frame.origin.z += d.z;
      }
      camera.position.set(0, 0, 0);
      frame.cameraWorld.set(0, 0, 0);
      return;
    }

    // Zoom faster across the huge range of true scale (metres to light-years).
    if (controls) {
      const d = camera.position.length();
      controls.zoomSpeed = s.scale === 'true' ? (d > 5e4 ? 3.2 : 2) : 1.1;
    }

    // Pan (right-drag / Shift-drag): OrbitControls moved its target off (0,0,0).
    // Fold that into the pan offset and shift the camera back by the same
    // amount, so the view is unchanged but the pivot stays at the origin
    // (keeping the floating origin, and its precision, where you're looking).
    if (controls && controls.target.lengthSq() > 0) {
      const t = controls.target;
      const d = worldToDisplayDelta(t, { x: 0, y: 0, z: 0 });
      frame.panOffset.x += d.x;
      frame.panOffset.y += d.y;
      frame.panOffset.z += d.z;
      // Only a real drag cancels a re-centre, not the damping's tail-off.
      if (t.length() > camera.position.length() * 0.004) frame.recentring = false;
      camera.position.sub(t);
      t.set(0, 0, 0);
    }
    if (frame.recentring) {
      const k = Math.exp(-dt * 6);
      const p = frame.panOffset;
      p.x *= k;
      p.y *= k;
      p.z *= k;
      if (Math.hypot(p.x, p.y, p.z) < targetRadius(s.focus, s.scale) * 1e-3) {
        p.x = p.y = p.z = 0;
        frame.recentring = false;
      }
    }

    // Orbit mode: origin follows the focus (plus any pan).
    if (targetDisplay(s.focus, frame.jd, s.scale, focusPos)) {
      frame.origin.x = focusPos.x + frame.panOffset.x;
      frame.origin.y = focusPos.y + frame.panOffset.y;
      frame.origin.z = focusPos.z + frame.panOffset.z;
    }
    lastFocus.current = s.focus;
    frame.cameraWorld.copy(camera.position);
  }, -2);

  return null;
}
