import type { Vec3 } from './orbits';
import { eclipticToScene } from './scale';

/** How many samples a trail needs to stay smooth over `windowDays`. */
export function trailSampleCount(periodDays: number | null, windowDays: number): number {
  if (!periodDays) return 2; // straight line (the Sun, or a spacecraft coasting)
  const orbits = windowDays / periodDays;
  return Math.min(1500, Math.max(96, Math.ceil(orbits * 90) + 32));
}

/**
 * Same result as `fillTrail`, but the expensive part (evaluating the planetary
 * theory at every sample time) is cached. Samples sit on a fixed grid of
 * absolute times, so as the clock advances the grid only changes once per
 * `step` of simulated time. Each frame then costs one cheap shift per point
 * plus a single ephemeris call for the head of the trail.
 */
export class TrailSampler {
  private grid = new Float64Array(0);
  private key = '';

  fill(
    out: Float32Array,
    displayAt: (jd: number, out: Vec3) => void,
    jdNow: number,
    windowDays: number,
    sunVelAUPerDay: Vec3,
    motionScale: number,
    origin: Vec3,
    cacheTag: string,
  ): void {
    const n = out.length / 3;
    if (n <= 2) return fillTrail(out, displayAt, jdNow, windowDays, sunVelAUPerDay, motionScale, origin);
    const m = n - 1; // grid points; the last trail point is "now"
    const step = windowDays / (n - 1);
    const k0 = Math.floor(jdNow / step);
    const key = `${k0}|${n}|${windowDays}|${cacheTag}`;
    const p: Vec3 = { x: 0, y: 0, z: 0 };
    if (key !== this.key || this.grid.length !== m * 3) {
      if (this.grid.length !== m * 3) this.grid = new Float64Array(m * 3);
      for (let i = 0; i < m; i++) {
        displayAt((k0 - (m - 1 - i)) * step, p);
        this.grid[i * 3] = p.x;
        this.grid[i * 3 + 1] = p.y;
        this.grid[i * 3 + 2] = p.z;
      }
      this.key = key;
    }
    for (let i = 0; i < m; i++) {
      const age = jdNow - (k0 - (m - 1 - i)) * step;
      p.x = this.grid[i * 3] - sunVelAUPerDay.x * age * motionScale - origin.x;
      p.y = this.grid[i * 3 + 1] - sunVelAUPerDay.y * age * motionScale - origin.y;
      p.z = this.grid[i * 3 + 2] - sunVelAUPerDay.z * age * motionScale - origin.z;
      const [sx, sy, sz] = eclipticToScene(p);
      out[i * 3] = sx;
      out[i * 3 + 1] = sy;
      out[i * 3 + 2] = sz;
    }
    displayAt(jdNow, p);
    p.x -= origin.x;
    p.y -= origin.y;
    p.z -= origin.z;
    const [hx, hy, hz] = eclipticToScene(p);
    out[m * 3] = hx;
    out[m * 3 + 1] = hy;
    out[m * 3 + 2] = hz;
  }
}

/**
 * Fill `out` (length n·3) with scene-space trail points, oldest first.
 *
 * Trails are drawn relative to a floating origin. A body's position at an
 * earlier time t is its display position then, shifted by where the Sun was
 * then relative to now, −v·(now − t). `displayAt` returns display coordinates
 * (ecliptic axes) for a time. Everything is recomputed analytically every frame,
 * so trails are exact when time is paused, reversed or jumped.
 */
export function fillTrail(
  out: Float32Array,
  displayAt: (jd: number, out: Vec3) => void,
  jdNow: number,
  windowDays: number,
  sunVelAUPerDay: Vec3,
  motionScale: number,
  origin: Vec3,
): void {
  const n = out.length / 3;
  const p: Vec3 = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < n; i++) {
    const age = windowDays * (1 - i / (n - 1));
    displayAt(jdNow - age, p);
    p.x = p.x - sunVelAUPerDay.x * age * motionScale - origin.x;
    p.y = p.y - sunVelAUPerDay.y * age * motionScale - origin.y;
    p.z = p.z - sunVelAUPerDay.z * age * motionScale - origin.z;
    const [sx, sy, sz] = eclipticToScene(p);
    out[i * 3] = sx;
    out[i * 3 + 1] = sy;
    out[i * 3 + 2] = sz;
  }
}
