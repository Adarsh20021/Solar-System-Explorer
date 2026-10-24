import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type PerspectiveCamera } from 'three';
import { BODY_BY_ID } from '../data/bodies';
import { displayFromHelio, displayRadius } from '../engine/scale';
import { getCatalog, smallBodyPosition } from '../engine/smallbodies';
import { getStars, getConstellations, starLabel } from '../engine/stars';
import { SPACECRAFT_BY_ID } from '../engine/spacecraft';
import { formatDistanceShort } from '../ui/format';
import { store, type TargetKey } from '../ui/appStore';
import { frame } from './frame';
import { MARKER_KEYS, markerState } from './Markers';
import { starState } from './Stars';
import { targetDisplay, targetHelioAU, targetName, parseKey } from './targets';

/** The DOM element labels are drawn into (set by App). */
export const overlay = { root: null as HTMLDivElement | null };

type Candidate = { key: string; text: string; x: number; y: number; priority: number; cls: string; target: TargetKey | null };

const v = new Vector3();

function project(local: Vector3, camera: PerspectiveCamera, w: number, h: number): { x: number; y: number } | null {
  v.copy(local).applyQuaternion(frame.groupQuat);
  v.project(camera);
  if (v.z > 1 || v.z < -1) return null;
  return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
}

const els = new Map<string, HTMLButtonElement>();

/**
 * A click on a body: fly there (which also selects it). While the distance
 * tool is picking, a click only picks — the camera stays put.
 */
function activate(t: string) {
  if (store.get().measure.picking) store.select(t);
  else store.flyTo(t);
}

function element(c: Candidate): HTMLButtonElement {
  let el = els.get(c.key);
  if (!el) {
    el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = el!.dataset.target;
      if (t) activate(t);
    });
    el.addEventListener('dblclick', (e) => e.stopPropagation());
    overlay.root?.appendChild(el);
    els.set(c.key, el);
  }
  return el;
}

/**
 * Labels for bodies, spacecraft, bright stars, constellations and the
 * distance tool. Rebuilt each frame with priorities and collision culling, so
 * crowded regions (Earth/Venus at a distance, moon systems) stay readable and
 * labels fade in as you approach.
 */
export function Labels() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const local = useMemo(() => new Vector3(), []);

  useFrame(() => {
    const s = store.get();
    const root = overlay.root;
    if (!root) return;
    const used = new Set<string>();
    const cands: Candidate[] = [];
    const { width: w, height: h } = size;
    const sel = s.selected;
    const focus = s.focus;

    if (s.layers.labels) {
      // Bodies and spacecraft (from the marker buffer).
      const screen = new Map<string, { x: number; y: number }>();
      MARKER_KEYS.forEach((key, i) => {
        if (!markerState.visible[i]) return;
        local.set(markerState.positions[i * 3], markerState.positions[i * 3 + 1], markerState.positions[i * 3 + 2]);
        const p = project(local, camera, w, h);
        if (p) screen.set(key, p);
      });
      for (const [key, p] of screen) {
        const { kind, id } = parseKey(key);
        let priority = 40;
        let cls = 'label';
        if (kind === 'body') {
          const b = BODY_BY_ID.get(id)!;
          priority = b.type === 'star' ? 90 : b.type === 'planet' ? 80 : b.type === 'dwarf-planet' ? 60 : 45;
          if (b.parent) {
            const pp = screen.get(`body:${b.parent}`);
            const sep = pp ? Math.hypot(pp.x - p.x, pp.y - p.y) : 1e9;
            if (sep < (b.type === 'moon' ? 22 : 14) && key !== sel && key !== focus) continue;
          }
          if (b.type === 'moon') cls += ' moon';
        } else {
          priority = 55;
          cls += ' craft';
        }
        if (key === sel || key === focus) priority = 100;
        cands.push({ key, text: kind === 'body' ? BODY_BY_ID.get(id)!.name : SPACECRAFT_BY_ID.get(id)!.name, x: p.x, y: p.y, priority, cls, target: key });
      }

      // Bright named stars.
      const stars = getStars();
      const pos = starState.positions;
      if (stars && pos && s.layers.stars) {
        let shown = 0;
        for (let k = 0; k < stars.count && shown < 40; k++) {
          if (!stars.name[k]) continue;
          if (s.scale === 'compressed' && stars.data[k * 6 + 3] > 2.2) break;
          local.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
          const p = project(local, camera, w, h);
          if (!p || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
          const key = `star:${k}`;
          cands.push({ key, text: starLabel(stars, k), x: p.x, y: p.y, priority: key === sel ? 100 : 30 - stars.data[k * 6 + 3], cls: 'label star', target: key });
          shown++;
        }
      }
      // Constellation names at the centre of their figures.
      if (stars && pos && s.layers.constellations) {
        for (const c of getConstellations()) {
          if (!c.stars.length) continue;
          local.set(0, 0, 0);
          for (const k of c.stars) local.add(v.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]));
          local.divideScalar(c.stars.length);
          const p = project(local, camera, w, h);
          if (!p || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
          cands.push({ key: `con:${c.abbr}`, text: c.name, x: p.x, y: p.y + 14, priority: 18, cls: 'label constellation', target: `con:${c.abbr}` });
        }
      }
    }

    // Selected small body / star when not otherwise labelled.
    if (sel && !cands.find((c) => c.key === sel) && (sel.startsWith('sb:') || sel.startsWith('star:'))) {
      const d = { x: 0, y: 0, z: 0 };
      if (targetDisplay(sel, frame.jd, s.scale, d)) {
        local.set(d.x - frame.origin.x, d.z - frame.origin.z, -(d.y - frame.origin.y));
        const p = project(local, camera, w, h);
        if (p) cands.push({ key: sel, text: targetName(sel), x: p.x, y: p.y, priority: 100, cls: 'label', target: sel });
      }
    }

    // Distance tool: label at the midpoint.
    const m = s.measure;
    if (m.open && m.a && m.b) {
      const a = { x: 0, y: 0, z: 0 };
      const b = { x: 0, y: 0, z: 0 };
      const ha = { x: 0, y: 0, z: 0 };
      const hb = { x: 0, y: 0, z: 0 };
      if (targetDisplay(m.a, frame.jd, s.scale, a) && targetDisplay(m.b, frame.jd, s.scale, b) && targetHelioAU(m.a, frame.jd, ha) && targetHelioAU(m.b, frame.jd, hb)) {
        local.set((a.x + b.x) / 2 - frame.origin.x, (a.z + b.z) / 2 - frame.origin.z, -((a.y + b.y) / 2 - frame.origin.y));
        const p = project(local, camera, w, h);
        const au = Math.hypot(ha.x - hb.x, ha.y - hb.y, ha.z - hb.z);
        if (p) cands.push({ key: 'measure', text: formatDistanceShort(au), x: p.x, y: p.y, priority: 95, cls: 'label measure', target: null });
      }
    }

    // Selection reticle around small things (asteroids, stars, spacecraft, far-away planets).
    let reticle = els.get('__reticle');
    if (!reticle) {
      reticle = document.createElement('button');
      reticle.className = 'reticle';
      reticle.tabIndex = -1;
      reticle.setAttribute('aria-hidden', 'true');
      root.appendChild(reticle);
      els.set('__reticle', reticle);
    }
    const selCand = sel ? cands.find((c) => c.key === sel) : undefined;
    let showReticle = !!selCand;
    if (selCand && sel!.startsWith('body:')) {
      const b = BODY_BY_ID.get(parseKey(sel!).id)!;
      const d = frame.display.get(b.id)!;
      local.set(d.x - frame.origin.x, d.z - frame.origin.z, -(d.y - frame.origin.y));
      const dist = v.copy(local).applyQuaternion(frame.groupQuat).distanceTo(camera.position);
      const rpx = (displayRadius(b, frame.mode) * h) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(dist, 1e-12));
      showReticle = rpx < 7;
    }
    if (showReticle && selCand) {
      reticle.style.transform = `translate(${Math.round(selCand.x - 11)}px, ${Math.round(selCand.y - 11)}px)`;
      reticle.style.opacity = '1';
    } else reticle.style.opacity = '0';
    used.add('__reticle');

    // Greedy placement by priority with simple box collision.
    cands.sort((a, b) => b.priority - a.priority);
    const boxes: [number, number, number, number][] = [];
    for (const c of cands) {
      const bw = c.text.length * 6.6 + 14;
      const box: [number, number, number, number] = [c.x + 6, c.y - 18, c.x + 6 + bw, c.y - 2];
      if (c.priority < 100 && boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      boxes.push(box);
      const el = element(c);
      used.add(c.key);
      if (el.textContent !== c.text) el.textContent = c.text;
      const cls = c.cls + (c.key === sel ? ' selected' : '');
      if (el.className !== cls) el.className = cls;
      el.dataset.target = c.target ?? '';
      el.style.transform = `translate(${Math.round(c.x + 6)}px, ${Math.round(c.y - 18)}px)`;
      el.style.opacity = '1';
      el.style.visibility = 'visible';
    }
    for (const [key, el] of els) {
      if (!used.has(key)) {
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
      }
    }
  });
  return null;
}

/**
 * Click/tap picking in screen space: bodies and spacecraft first, then
 * asteroids and comets, then stars, all within a few pixels. Works even when
 * objects are far smaller than a pixel (true scale).
 */
export function Picking() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const down = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    const el = gl.domElement;
    const local = new Vector3();
    const pick = (cx: number, cy: number): TargetKey | null => {
      const rect = el.getBoundingClientRect();
      const x = cx - rect.left;
      const y = cy - rect.top;
      const w = rect.width;
      const h = rect.height;
      const s = store.get();
      let best: TargetKey | null = null;
      let bestRatio = 1;
      const projScale = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
      MARKER_KEYS.forEach((key, i) => {
        if (!markerState.visible[i]) return;
        local.set(markerState.positions[i * 3], markerState.positions[i * 3 + 1], markerState.positions[i * 3 + 2]);
        const p = project(local, camera, w, h);
        if (!p) return;
        // Click radius: at least 16 px, or the body's real disc on screen.
        let reach = 16;
        const b = BODY_BY_ID.get(parseKey(key).id);
        if (b && parseKey(key).kind === 'body') {
          const dist = v.copy(local).applyQuaternion(frame.groupQuat).distanceTo(camera.position);
          reach = Math.max(16, (displayRadius(b, frame.mode) * projScale) / Math.max(dist, 1e-12));
        }
        const ratio = Math.hypot(p.x - x, p.y - y) / reach;
        if (ratio < bestRatio) {
          bestRatio = ratio;
          best = key;
        }
      });
      if (best) return best;
      const cat = getCatalog();
      if (cat && (s.layers.asteroids || s.layers.comets)) {
        const hp = { x: 0, y: 0, z: 0 };
        let bd = 9;
        for (let k = 0; k < cat.count; k++) {
          const comet = k >= cat.asteroidCount;
          if ((comet && !s.layers.comets) || (!comet && !s.layers.asteroids)) continue;
          smallBodyPosition(cat, k, frame.jd, hp);
          displayFromHelio(hp, s.scale, hp);
          local.set(hp.x - frame.origin.x, hp.z - frame.origin.z, -(hp.y - frame.origin.y));
          const p = project(local, camera, w, h);
          if (!p) continue;
          const d = Math.hypot(p.x - x, p.y - y);
          if (d < bd) {
            bd = d;
            best = `sb:${k}`;
          }
        }
        if (best) return best;
      }
      const stars = getStars();
      const pos = starState.positions;
      if (stars && pos && s.layers.stars) {
        let bd = 10;
        for (let k = 0; k < stars.count; k++) {
          local.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
          const p = project(local, camera, w, h);
          if (!p) continue;
          const d = Math.hypot(p.x - x, p.y - y) + stars.data[k * 6 + 3] * 0.6; // prefer bright stars
          if (d < bd) {
            bd = d;
            best = `star:${k}`;
          }
        }
      }
      return best;
    };
    const pd = (e: PointerEvent) => (down.current = e.button === 0 && !e.shiftKey ? { x: e.clientX, y: e.clientY, t: performance.now() } : null);
    const pu = (e: PointerEvent) => {
      const d = down.current;
      down.current = null;
      // Only a short, still, left click counts; drags orbit/pan the camera instead.
      if (!d || e.button !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 500) return;
      if (store.get().nav === 'free') return;
      const hit = pick(e.clientX, e.clientY);
      if (hit) activate(hit);
    };
    el.addEventListener('pointerdown', pd);
    el.addEventListener('pointerup', pu);
    return () => {
      el.removeEventListener('pointerdown', pd);
      el.removeEventListener('pointerup', pu);
    };
  }, [gl, camera]);
  return null;
}
