import { BODY_BY_ID } from '../data/bodies';
import type { Body } from '../data/types';
import { heliocentricAU, relativePositionAU, spacecraftHeliocentric } from '../engine/ephemeris';
import { SPACECRAFT_BY_ID } from '../engine/spacecraft';
import { getCatalog, smallBodyPosition, CLASS_INFO } from '../engine/smallbodies';
import { getStars, starPositionAU, starLabel, getConstellations, PC_AU } from '../engine/stars';
import { displayFromHelio, displayRadius, moonDisplayOffset, TRUE_UNITS_PER_AU, TRUE_UNITS_PER_KM, type ScaleMode } from '../engine/scale';
import type { Vec3 } from '../engine/orbits';
import type { TargetKey } from '../ui/appStore';

export type TargetKind = 'body' | 'sc' | 'sb' | 'star' | 'con';

export function parseKey(key: TargetKey): { kind: TargetKind; id: string } {
  const i = key.indexOf(':');
  return { kind: key.slice(0, i) as TargetKind, id: key.slice(i + 1) };
}

export function bodyOf(key: TargetKey): Body | undefined {
  const { kind, id } = parseKey(key);
  return kind === 'body' ? BODY_BY_ID.get(id) : undefined;
}

/** Heliocentric AU position; false if it doesn't exist at this time (or isn't a point). */
export function targetHelioAU(key: TargetKey, jd: number, out: Vec3): boolean {
  const { kind, id } = parseKey(key);
  switch (kind) {
    case 'body':
      heliocentricAU(id, jd, out);
      return true;
    case 'sc':
      return spacecraftHeliocentric(id, jd, out);
    case 'sb': {
      const cat = getCatalog();
      if (!cat) return false;
      smallBodyPosition(cat, Number(id), jd, out);
      return true;
    }
    case 'star': {
      const s = getStars();
      if (!s) return false;
      const p = starPositionAU(s, Number(id));
      out.x = p.x;
      out.y = p.y;
      out.z = p.z;
      return true;
    }
    default:
      return false;
  }
}

/** Radius of the celestial sphere stars sit on in compressed mode (display units). */
export const SKY_RADIUS = 2.0e5;

/**
 * Display-space position (scene units, ecliptic axes, before the floating origin
 * is subtracted). Moons are expanded around their planet in compressed mode.
 */
export function targetDisplay(key: TargetKey, jd: number, mode: ScaleMode, out: Vec3): boolean {
  const { kind, id } = parseKey(key);
  if (kind === 'body') {
    const body = BODY_BY_ID.get(id);
    if (!body) return false;
    if (body.type === 'moon' && body.parent) {
      const parent = BODY_BY_ID.get(body.parent)!;
      targetDisplay(`body:${parent.id}`, jd, mode, out);
      const rel = relativePositionAU(body, jd);
      const off = moonDisplayOffset(rel, parent, mode);
      out.x += off.x;
      out.y += off.y;
      out.z += off.z;
      return true;
    }
    displayFromHelio(heliocentricAU(id, jd), mode, out);
    return true;
  }
  if (kind === 'star') {
    if (!targetHelioAU(key, jd, out)) return false;
    if (mode === 'true') {
      out.x *= TRUE_UNITS_PER_AU;
      out.y *= TRUE_UNITS_PER_AU;
      out.z *= TRUE_UNITS_PER_AU;
    } else {
      const r = Math.hypot(out.x, out.y, out.z);
      out.x *= SKY_RADIUS / r;
      out.y *= SKY_RADIUS / r;
      out.z *= SKY_RADIUS / r;
    }
    return true;
  }
  const p: Vec3 = { x: 0, y: 0, z: 0 };
  if (!targetHelioAU(key, jd, p)) return false;
  displayFromHelio(p, mode, out);
  return true;
}

/** Display radius used for framing the camera. */
export function targetRadius(key: TargetKey, mode: ScaleMode): number {
  const { kind, id } = parseKey(key);
  if (kind === 'body') return displayRadius(BODY_BY_ID.get(id)!, mode);
  if (kind === 'star') return mode === 'true' ? 696_000 * TRUE_UNITS_PER_KM : 1;
  if (kind === 'sb') {
    const d = getCatalog()?.diameterKm[Number(id)];
    return mode === 'true' ? ((d ?? 2) / 2) * TRUE_UNITS_PER_KM : 0.15;
  }
  return mode === 'true' ? 0.01 * TRUE_UNITS_PER_KM : 0.1;
}

/** Good camera distance after flying to a target. */
export function viewDistance(key: TargetKey, mode: ScaleMode): number {
  const { kind, id } = parseKey(key);
  if (kind === 'body') {
    const b = BODY_BY_ID.get(id)!;
    const r = displayRadius(b, mode);
    if (b.type === 'star') return mode === 'true' ? r * 12 : 260;
    if (mode === 'compressed') return b.type === 'moon' ? r * 6 : r * 7;
    return b.type === 'moon' ? r * 5 : r * 6;
  }
  if (kind === 'star') return mode === 'true' ? 0.05 * TRUE_UNITS_PER_AU : 50;
  if (kind === 'sb' || kind === 'sc') return mode === 'true' ? 0.02 * TRUE_UNITS_PER_AU : 4;
  return 100;
}

export function targetName(key: TargetKey): string {
  const { kind, id } = parseKey(key);
  switch (kind) {
    case 'body':
      return BODY_BY_ID.get(id)?.name ?? id;
    case 'sc':
      return SPACECRAFT_BY_ID.get(id)?.name ?? id;
    case 'sb':
      return getCatalog()?.names[Number(id)] ?? `Object ${id}`;
    case 'star': {
      const s = getStars();
      return s ? starLabel(s, Number(id)) : `Star ${id}`;
    }
    case 'con':
      return getConstellations().find((c) => c.abbr === id)?.name ?? id;
  }
}

export function targetColor(key: TargetKey): string {
  const { kind, id } = parseKey(key);
  if (kind === 'body') return BODY_BY_ID.get(id)?.color ?? '#fff';
  if (kind === 'sc') return SPACECRAFT_BY_ID.get(id)?.color ?? '#fff';
  if (kind === 'sb') return CLASS_INFO[getCatalog()?.cls[Number(id)] ?? 'AST']?.color ?? '#ccc';
  return '#fff4dc';
}

/** Can the camera fly to this target in the given scale mode? */
export function isPointTarget(key: TargetKey): boolean {
  return parseKey(key).kind !== 'con';
}

export const PARSEC_AU = PC_AU;
