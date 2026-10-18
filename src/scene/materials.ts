import { AdditiveBlending, Color, DataTexture, DoubleSide, ShaderMaterial, SRGBColorSpace, Texture, Vector2, Vector3, Vector4 } from 'three';

/**
 * Custom materials. All of them include three.js' logarithmic depth buffer
 * chunks, which true scale needs (near plane ~1 m, far plane ~300 light-years).
 * Lighting is computed in world space from the Sun's world position, so it is
 * correct in both scale modes and in the rotated galactic frame.
 */

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vObjPos;
void main() {
  vUv = uv;
  vObjPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;

const NOISE = /* glsl */ `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** Shared lighting helpers: soft eclipse shadows and ring shadows. */
const SHADOWS = /* glsl */ `
uniform vec3 uSunPos;
uniform float uSunRadius;
// Eclipses use the real geometry, in units of this body's radius, with the
// body at the origin and axes aligned with the world: correct in both scale modes.
uniform vec3 uSunRel;
uniform float uSunRelRadius;
uniform vec4 uOcc[4];
uniform int uOccCount;
uniform bool uHasRing;
uniform vec3 uRingNormal;
uniform vec3 uRingCenter;
uniform vec2 uRingRadii;
uniform sampler2D uRingTex;

// Fraction of the Sun's disc visible from point P on the unit body, given up to four spherical occluders.
float eclipse(vec3 P) {
  vec3 toSun = uSunRel - P;
  float ds = length(toSun);
  vec3 ls = toSun / ds;
  float as_ = asin(clamp(uSunRelRadius / ds, 0.0, 1.0));
  float light = 1.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uOccCount) break;
    vec3 to = uOcc[i].xyz - P;
    float d = length(to);
    if (d < uOcc[i].w * 1.001 || d > ds) continue;
    float ao = asin(clamp(uOcc[i].w / d, 0.0, 1.0));
    float sep = acos(clamp(dot(ls, to / d), -1.0, 1.0));
    float f;
    if (ao >= as_) f = smoothstep(ao - as_, ao + as_, sep);
    else f = 1.0 - (ao * ao) / (as_ * as_) * (1.0 - smoothstep(as_ - ao, as_ + ao, sep));
    light *= f;
  }
  return light;
}

// Light passing through the ring plane on its way to P.
float ringShadow(vec3 P) {
  if (!uHasRing) return 1.0;
  vec3 L = normalize(uSunPos - P);
  float denom = dot(L, uRingNormal);
  if (abs(denom) < 1e-5) return 1.0;
  float t = dot(uRingCenter - P, uRingNormal) / denom;
  if (t <= 0.0) return 1.0;
  float r = length(P + L * t - uRingCenter);
  if (r < uRingRadii.x || r > uRingRadii.y) return 1.0;
  float a = texture2D(uRingTex, vec2((r - uRingRadii.x) / (uRingRadii.y - uRingRadii.x), 0.5)).a;
  return 1.0 - a * 0.9;
}`;

const PLANET_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}
${SHADOWS}
uniform sampler2D uMap;
uniform bool uHasMap;
uniform vec3 uColor;
uniform sampler2D uNight;
uniform bool uHasNight;
uniform float uNightStrength;
uniform sampler2D uSpec;
uniform bool uHasSpec;
uniform float uAmbient;
uniform float uNoise;
uniform float uEmissive;
uniform bool uIsCloud;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vObjPos;

void main() {
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec4 tex = uHasMap ? texture2D(uMap, vUv) : vec4(uColor, 1.0);
  vec3 base = tex.rgb;
  if (uEmissive > 0.0) {
    // The Sun: limb darkening, pushed above 1.0 so bloom picks it up.
    float mu = max(dot(N, V), 0.0);
    gl_FragColor = vec4(base * uEmissive * (0.35 + 0.65 * pow(mu, 0.45)), 1.0);
    #include <colorspace_fragment>
    return;
  }
  if (!uHasMap && uNoise > 0.0) {
    vec3 q = normalize(vObjPos);
    float n = noise3(q * 5.0) * 0.55 + noise3(q * 17.0) * 0.3 + noise3(q * 45.0) * 0.15;
    base *= 1.0 - uNoise + 2.0 * uNoise * n;
  }
  vec3 L = normalize(uSunPos - vWorldPos);
  float ndl = dot(N, L);
  float shadow = eclipse(N) * ringShadow(vWorldPos);
  float diff = max(ndl, 0.0) * shadow;
  if (uIsCloud) {
    float a = tex.a;
    gl_FragColor = vec4(vec3(1.0) * (uAmbient * 0.5 + diff), a * (0.25 + 0.75 * smoothstep(-0.2, 0.2, ndl)));
    #include <colorspace_fragment>
    return;
  }
  vec3 col = base * (uAmbient + diff);
  if (uHasSpec) {
    float s = texture2D(uSpec, vUv).r;
    vec3 H = normalize(L + V);
    col += vec3(1.0, 0.95, 0.85) * s * pow(max(dot(N, H), 0.0), 60.0) * 0.6 * diff;
  }
  if (uHasNight) {
    float night = smoothstep(0.12, -0.12, ndl);
    col += texture2D(uNight, vUv).rgb * vec3(1.0, 0.85, 0.6) * night * uNightStrength;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export type PlanetMaterialOptions = {
  map?: Texture | null;
  color?: string;
  night?: Texture | null;
  spec?: Texture | null;
  emissive?: number;
  noise?: number;
  cloud?: boolean;
};

const EMPTY = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
EMPTY.needsUpdate = true;

export function createPlanetMaterial(o: PlanetMaterialOptions): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: PLANET_FRAG,
    transparent: !!o.cloud,
    depthWrite: !o.cloud,
    uniforms: {
      uMap: { value: o.map ?? EMPTY },
      uHasMap: { value: !!o.map },
      uColor: { value: new Color(o.color ?? '#999999') },
      uNight: { value: o.night ?? EMPTY },
      uHasNight: { value: !!o.night },
      uNightStrength: { value: 1.2 },
      uSpec: { value: o.spec ?? EMPTY },
      uHasSpec: { value: !!o.spec },
      uAmbient: { value: 0.035 },
      uNoise: { value: o.noise ?? 0 },
      uEmissive: { value: o.emissive ?? 0 },
      uIsCloud: { value: !!o.cloud },
      uSunPos: { value: new Vector3() },
      uSunRadius: { value: 1 },
      uSunRel: { value: new Vector3(1e4, 0, 0) },
      uSunRelRadius: { value: 100 },
      uOcc: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
      uOccCount: { value: 0 },
      uHasRing: { value: false },
      uRingNormal: { value: new Vector3(0, 1, 0) },
      uRingCenter: { value: new Vector3() },
      uRingRadii: { value: new Vector2(1, 2) },
      uRingTex: { value: EMPTY },
    },
  });
}

const ATMO_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunPos;
uniform vec3 uCenter;
uniform float uPlanetR;
uniform float uShellR;
uniform vec3 uAtmColor;
uniform float uStrength;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vObjPos;
void main() {
  #include <logdepthbuf_fragment>
  // Closest approach of the view ray to the planet centre, in planet radii.
  vec3 rd = normalize(vWorldPos - cameraPosition);
  vec3 oc = uCenter - cameraPosition;
  float t = dot(oc, rd);
  vec3 closest = cameraPosition + rd * t;
  float b = length(closest - uCenter) / uPlanetR;
  float H = (uShellR - 1.0) * 0.35;
  float glow = b < 1.0
    ? pow(b, 12.0) * 0.8                                        // thin haze just inside the limb
    : exp(-(b - 1.0) / H) * (1.0 - smoothstep(uShellR - H, uShellR, b));  // fades out with height
  vec3 n = normalize(closest - uCenter);
  float lit = smoothstep(-0.25, 0.5, dot(n, normalize(uSunPos - uCenter)));
  float a = clamp(glow * lit * uStrength, 0.0, 1.0);
  gl_FragColor = vec4(uAtmColor * a, a);
  #include <colorspace_fragment>
}`;

export function createAtmosphereMaterial(color: string, strength: number): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: ATMO_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uSunPos: { value: new Vector3() },
      uCenter: { value: new Vector3() },
      uPlanetR: { value: 1 },
      uShellR: { value: 1.07 },
      uAtmColor: { value: new Color(color) },
      uStrength: { value: strength },
    },
  });
}

const RING_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float radial;
varying float vR;
varying vec3 vWorldPos;
void main() {
  vR = radial;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;

const RING_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uRingTex;
uniform vec3 uSunPos;
uniform vec3 uPlanetPos;
uniform float uPlanetRadius;
uniform vec3 uNormal;
varying float vR;
varying vec3 vWorldPos;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(uRingTex, vec2(vR, 0.5));
  if (t.a < 0.004) discard;
  vec3 L = normalize(uSunPos - vWorldPos);
  // Planet's shadow across the rings.
  vec3 oc = vWorldPos - uPlanetPos;
  float b = dot(oc, L);
  float closest = length(oc - b * L);
  float shadow = b < 0.0 ? smoothstep(uPlanetRadius * 0.97, uPlanetRadius * 1.03, closest) : 1.0;
  // Lit face vs. back-lit face (light diffusing through the particles).
  float sunSide = dot(L, uNormal);
  float viewSide = dot(normalize(cameraPosition - vWorldPos), uNormal);
  float bright = sunSide * viewSide > 0.0 ? 0.25 + 0.95 * abs(sunSide) * 2.0 : 0.12 + 0.6 * (1.0 - t.a);
  bright = clamp(bright, 0.0, 1.15);
  gl_FragColor = vec4(t.rgb * bright * (0.06 + 0.94 * shadow), t.a);
  #include <colorspace_fragment>
}`;

export function createRingMaterial(tex: Texture): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uRingTex: { value: tex },
      uSunPos: { value: new Vector3() },
      uPlanetPos: { value: new Vector3() },
      uPlanetRadius: { value: 1 },
      uNormal: { value: new Vector3(0, 1, 0) },
    },
  });
}

/** Mark a loaded texture as colour data (sRGB). */
export function srgb(t: Texture): Texture {
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

