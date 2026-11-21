/**
 * Clean-room WebGL2 / GLSL ES 3.00 renderer for the 25-species Omni-Dome.
 *
 * - Full-screen signed-distance raymarcher: heightfield terrain with a cut-away wedge revealing the abyssal
 *   water column, trench floor + hydrothermal vents, Big-Tree sanctuaries, contextuality crystal monoliths,
 *   cache dolmens, and one segmented soft-body per species (all positions from the live simulation).
 * - Analytic geodesic glass dome (stereographic triangular rib lattice + Fresnel glass), volumetric water with
 *   absorption, in-scatter and caustics, procedural sky with sun, clouds, stars and aurora curtains.
 * - Physarum trail grid from the simulation is uploaded as a 16x16 texture and tints the terrain.
 * - Photosensitive safety: every periodic luminance change is a smooth sinusoid; creature pulses use the
 *   simulation's clamped flash rate (<= 3 Hz) at low amplitude; environmental motion is <= 0.5 Hz;
 *   `prefers-reduced-motion` freezes pulses.
 * - Automatic fallback to a high-DPI Canvas2D 2.5D renderer when WebGL2 is unavailable, the GPU is a
 *   software rasterizer, the shader fails to compile, or measured frame time stays too high.
 *
 * The renderer is a pure observer: it only reads snapshot copies and never touches simulation state or RNGs.
 * No external meshes, textures, fonts, or 3D libraries are used.
 */

export type CameraMode = 'orbital' | 'sanctuary' | 'abyss' | 'space' | 'follow';

export interface RenderCreature {
  /** Simulation coordinates: x, y horizontal (m), z vertical (m). */
  readonly pos: readonly [number, number, number];
  readonly headingRad: number;
  readonly radius: number;
  readonly length: number;
  readonly rgb: readonly [number, number, number];
  readonly glow: number;          // 0..1 bioluminescence
  readonly flashHz: number;       // already clamped by the simulation (<= 3 Hz)
  readonly segments: number;
  readonly dormant: boolean;      // e.g. tardigrade tun
}

export interface RenderLandmark {
  readonly pos: readonly [number, number, number];
  readonly radius: number;
  readonly kind: 'BigTreeSanctuary' | 'CrystalMonolith' | 'DomeStone' | 'HydrothermalVent' | 'RealityGlitchSeam';
}

export interface RenderSnapshot {
  readonly creatures: readonly RenderCreature[];
  readonly landmarks: readonly RenderLandmark[];
  readonly trailGrid: ArrayLike<number>; // 16 x 16, row index = x cell, col = y cell
  readonly weather: string;
  readonly auroraIntensity: number;
  readonly domeTempKelvin: number;
  readonly selectedIndex: number;
}

export interface RendererStatus {
  readonly backend: 'webgl2' | 'canvas2d';
  readonly reason: string;
  readonly gpu: string;
  readonly renderScale: number;
  readonly avgFrameMs: number;
}

const MAX_CREATURES = 25;
const MAX_LANDMARKS = 12;
const DOME_R = 21.8;

const VERT_SRC = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG_SRC = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uMotion;
uniform int uZero;
uniform vec3 uCamPos;
uniform vec3 uCamTarget;
uniform vec3 uSunDir;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform float uAurora;
uniform float uNight;
uniform float uCloud;
uniform float uCutAngle;
uniform int uCount;
uniform vec4 uCre[25];
uniform vec4 uCreDir[25];
uniform vec4 uCreCol[25];
uniform vec4 uCreShape[25];
uniform int uLandCount;
uniform vec4 uLand[12];
uniform vec4 uLandKind[12];
uniform sampler2D uTrail;

const float DOME_R = 21.8;
const float FLOOR_Y = -18.0;
const float PI = 3.14159265;

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1,0,0)), u.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y);
  float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y);
  return mix(a, b, u.z);
}
// Fast 2-octave fbm inside raymarch loops; rich 4-octave fbm in shade() only (keeps ANGLE/HLSL compile <150ms!)
float fbmFast(vec2 p) {
  float s = 0.55 * vnoise(p);
  p = mat2(1.6, 1.2, -1.2, 1.6) * p;
  return s + 0.30 * vnoise(p);
}
float fbmDetail(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = min(uZero, 0); i < 4; i++) {
    s += a * vnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return s;
}

float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdOcta(vec3 p, float s) { p = abs(p); return (p.x + p.y + p.z - s) * 0.57735027; }
float sdRoundBox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float sdCone(vec3 p, float h, float r0, float r1) {
  float y = clamp(p.y / h, 0.0, 1.0); float r = mix(r0, r1, y);
  return max(length(p.xz) - r, max(-p.y, p.y - h)) * 0.8;
}

float terrainH(vec2 xz) {
  float r = length(xz);
  float h = 1.05 * fbmFast(xz * 0.075) + 0.28 * vnoise(xz * 0.31 + 7.0);
  h += smoothstep(14.0, 21.0, r) * 1.6;
  return h - 0.25;
}
float floorH(vec2 xz) { return FLOOR_Y + 2.1 * fbmFast(xz * 0.09 + 3.0); }
float angDiff(float a, float b) { return mod(a - b + PI, 2.0 * PI) - PI; }
float wedge(vec3 p) {
  float r = length(p.xz);
  float d = abs(angDiff(atan(p.z, p.x), uCutAngle));
  return min((0.62 - d) * max(r, 1.0), r - 2.5);
}

// Static habitat + landmarks SDF (pure, fast, used for shadows & AO without creature loop bloat)
vec2 mapEnv(vec3 p) {
  float r = length(p.xz);
  float slab = max((p.y - terrainH(p.xz)) * 0.6, -p.y - 1.2);
  slab = max(slab, r - DOME_R);
  slab = max(slab, -wedge(p));
  vec2 res = vec2(slab, 1.0);

  float fl = max((p.y - floorH(p.xz)) * 0.65, r - DOME_R);
  if (fl < res.x) res = vec2(fl, 2.0);
  float wall = max(abs(r - DOME_R - 0.5) - 0.5, max(p.y - 0.2, FLOOR_Y - 2.5 - p.y));
  if (wall < res.x) res = vec2(wall, 2.0);

  for (int i = min(uZero, 0); i < 12; i++) {
    if (i >= uLandCount) break;
    vec3 c = uLand[i].xyz; float rad = uLand[i].w; float kind = uLandKind[i].x;
    vec3 q = p - c;
    if (dot(q, q) > (rad * 3.5 + 5.0) * (rad * 3.5 + 5.0)) continue;
    if (kind < 0.5) {
      float trunk = sdCapsule(q, vec3(0.0, -0.5, 0.0), vec3(0.0, rad * 2.1, 0.0), 0.65);
      vec3 cq = q - vec3(0.0, rad * 2.55, 0.0);
      float canopy = length(cq * vec3(1.0, 1.32, 1.0)) - rad * 1.12 + 0.55 * vnoise3(cq * 0.85);
      float tree = smin(trunk, canopy, 0.75);
      if (tree < res.x) res = vec2(tree, trunk < canopy ? 3.0 : 4.0);
    } else if (kind < 1.5) {
      float t = uTime * 0.1 * uMotion + float(i);
      mat2 rot = mat2(cos(t), -sin(t), sin(t), cos(t));
      vec3 cq = q - vec3(0.0, rad * 1.3, 0.0); cq.xz = rot * cq.xz;
      float cr = sdOcta(cq * vec3(1.0, 0.55, 1.0), rad * 0.85) * 0.78;
      if (cr < res.x) res = vec2(cr, 5.0);
    } else if (kind < 2.5) {
      float st = sdRoundBox(q - vec3(0.0, 0.9, 0.0), vec3(rad * 0.7, 1.1, rad * 0.35), 0.25);
      if (st < res.x) res = vec2(st, 6.0);
    } else if (kind < 3.5) {
      vec3 vq = vec3(q.x, p.y - floorH(c.xz), q.z);
      float vent = sdCone(vq, 4.5, rad * 0.55, 0.35);
      if (vent < res.x) res = vec2(vent, 7.0);
    }
  }
  return res;
}

vec2 mapScene(vec3 p) {
  vec2 res = mapEnv(p);
  for (int i = min(uZero, 0); i < 25; i++) {
    if (i >= uCount) break;
    vec3 c = uCre[i].xyz; float rad = uCre[i].w;
    vec3 q = p - c;
    float maxExt = uCreDir[i].w + rad * 2.2;
    if (dot(q, q) > maxExt * maxExt + res.x * res.x + 1.0) continue;
    vec3 dir = uCreDir[i].xyz; float len = uCreDir[i].w;
    float segs = uCreShape[i].x;
    float bob = 0.12 * sin(uTime * 1.3 * uMotion + uCreShape[i].z) * (1.0 - uCreShape[i].w);
    vec3 a = vec3(0.0, bob, 0.0);
    vec3 b = a - dir * len;
    vec3 pa = q - a, ba = b - a;
    float h = clamp(dot(pa, ba) / max(1e-4, dot(ba, ba)), 0.0, 1.0);
    float taper = rad * (1.0 - 0.42 * h) * (1.0 + 0.13 * sin(h * segs * PI * 2.0));
    float body = length(pa - ba * h) - taper;
    float head = length(q - a - dir * rad * 0.35) - rad * 0.92;
    float cre = smin(body, head, rad * 0.55);
    if (cre < res.x) res = vec2(cre, 10.0 + float(i));
  }
  return res;
}

vec3 calcNormal(vec3 p) {
  vec3 n = vec3(0.0);
  for (int i = min(uZero, 0); i < 4; i++) {
    vec3 e = 0.5773 * (2.0 * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.0);
    n += e * mapScene(p + 0.004 * e).x;
  }
  return normalize(n);
}

float softShadow(vec3 ro, vec3 rd) {
  float res = 1.0, t = 0.12;
  for (int i = min(uZero, 0); i < 14; i++) {
    float h = mapEnv(ro + rd * t).x;
    res = min(res, 8.0 * h / t);
    t += clamp(h, 0.12, 2.2);
    if (res < 0.03 || t > 38.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

float ambientOcc(vec3 p, vec3 n) {
  float o = 0.0, s = 1.0;
  for (int i = min(uZero, 0); i < 3; i++) {
    float h = 0.16 * float(i + 1);
    o += (h - mapEnv(p + n * h).x) * s;
    s *= 0.7;
  }
  return clamp(1.0 - 1.4 * o, 0.0, 1.0);
}

float caustics(vec2 p, float t) {
  vec2 q = p * 0.35; float c = 0.0;
  for (int i = min(uZero, 0); i < 3; i++) {
    q += vec2(sin(q.y * 1.7 + t * 0.35), cos(q.x * 1.3 - t * 0.28)) * 0.55;
    c += abs(sin(q.x + q.y));
  }
  return pow(clamp(1.0 - c / 3.0, 0.0, 1.0), 4.0) * 3.0;
}

vec3 skyColor(vec3 rd) {
  float up = clamp(rd.y, -0.2, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(max(up, 0.0), 0.55));
  float sun = max(dot(rd, uSunDir), 0.0);
  col += vec3(1.0, 0.84, 0.58) * (pow(sun, 800.0) * 5.0 + pow(sun, 18.0) * 0.28) * (1.0 - uNight * 0.85);
  if (rd.y > 0.0) {
    vec2 cp = rd.xz / (rd.y + 0.08) * 1.6 + vec2(uTime * 0.01 * uMotion, 0.0);
    float cl = smoothstep(0.42, 0.82, fbmDetail(cp)) * uCloud;
    col = mix(col, mix(vec3(0.95), uSkyHorizon * 0.8, uNight), cl * smoothstep(0.0, 0.2, rd.y));
    vec3 sp = rd * 180.0; vec3 cell = floor(sp);
    float st = hash13(cell); float tw = 0.75 + 0.25 * sin(uTime * 0.4 * uMotion + st * 40.0);
    col += vec3(0.9, 0.95, 1.0) * step(0.997, st) * smoothstep(0.6, 0.0, length(fract(sp) - 0.5)) * uNight * tw * 1.9;
    if (uAurora > 0.01) {
      vec3 acc = vec3(0.0);
      for (int i = min(uZero, 0); i < 5; i++) {
        float hgt = 3.0 + float(i) * 0.65;
        vec2 ap = rd.xz / max(rd.y, 0.05) * hgt * 0.06;
        float band = fbmFast(vec2(ap.x * 1.2 + uTime * 0.03 * uMotion, ap.y * 0.35 + float(i)));
        float curtain = smoothstep(0.50, 0.78, band) * exp(-float(i) * 0.35);
        acc += mix(vec3(0.15, 1.0, 0.58), vec3(0.85, 0.28, 0.96), float(i) / 5.0) * curtain;
      }
      col += acc * uAurora * 0.65 * smoothstep(0.02, 0.35, rd.y);
    }
  }
  return col;
}

vec3 shade(vec3 p, vec3 rd, vec3 n, float id) {
  vec3 alb; float spec = 0.06; float rough = 0.78; vec3 emit = vec3(0.0);
  float submerged = step(p.y, -0.05) * step(length(p.xz), DOME_R + 1.5);
  if (id < 1.5) {
    float slope = 1.0 - n.y;
    vec2 tuv = (p.xz + 22.0) / 44.0;
    float trail = texture(uTrail, vec2(tuv.y, tuv.x)).r;
    vec3 rock = mix(vec3(0.34, 0.32, 0.29), vec3(0.54, 0.48, 0.41), fbmDetail(p.xz * 0.9));
    vec3 moss = mix(vec3(0.15, 0.32, 0.13), vec3(0.34, 0.48, 0.18), fbmDetail(p.xz * 0.5 + 4.0));
    vec3 sand = vec3(0.72, 0.64, 0.46);
    alb = mix(moss, rock, smoothstep(0.25, 0.55, slope));
    alb = mix(alb, sand, smoothstep(17.5, 20.5, length(p.xz)) * 0.72);
    alb = mix(alb, vec3(0.96, 0.80, 0.28), clamp(trail * 1.8, 0.0, 0.78) * (0.6 + 0.4 * fbmFast(p.xz * 6.0)));
    emit += vec3(1.0, 0.75, 0.2) * trail * 0.10;
  } else if (id < 2.5) {
    alb = mix(vec3(0.11, 0.13, 0.17), vec3(0.27, 0.24, 0.21), fbmDetail(p.xz * 0.6));
  } else if (id < 3.5) {
    alb = vec3(0.30, 0.20, 0.13) * (0.7 + 0.5 * fbmDetail(p.xz * 4.0 + p.y));
  } else if (id < 4.5) {
    alb = mix(vec3(0.11, 0.34, 0.13), vec3(0.34, 0.58, 0.19), vnoise3(p * 0.9));
    emit += vec3(0.24, 0.92, 0.56) * 0.06 * (0.5 + 0.5 * sin(uTime * 0.25 * uMotion + p.y));
  } else if (id < 5.5) {
    alb = vec3(0.55, 0.78, 0.98); spec = 0.65; rough = 0.14;
    float edge = smoothstep(0.90, 1.0, abs(sin(p.y * 3.0 + p.x * 2.0)));
    emit += vec3(0.36, 0.68, 1.0) * (0.28 + 0.62 * edge) * (0.75 + 0.25 * sin(uTime * 0.3 * uMotion));
  } else if (id < 6.5) {
    alb = vec3(0.46, 0.44, 0.41) * (0.7 + 0.4 * fbmDetail(p.xy * 2.0));
  } else if (id < 7.5) {
    alb = vec3(0.10, 0.08, 0.07);
    emit += vec3(1.0, 0.36, 0.09) * smoothstep(0.6, 0.0, abs(n.y - 0.2)) * 0.55;
  } else {
    int ci = int(id - 10.0 + 0.5);
    vec3 ccol = vec3(0.7);
    float cflash = 1.0; float cglow = 0.5; float cdormant = 0.0;
    for (int i = min(uZero, 0); i < 25; i++) {
      if (i == ci) { ccol = uCreCol[i].rgb; cflash = uCreCol[i].w; cglow = uCreShape[i].y; cdormant = uCreShape[i].w; break; }
    }
    alb = ccol * 0.85; spec = 0.32; rough = 0.32;
    float pulse = 0.5 + 0.5 * sin(uTime * 6.2831853 * cflash * uMotion + float(ci));
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 2.4);
    emit += ccol * cglow * (0.28 + 0.14 * pulse) * (1.0 - cdormant) + ccol * rim * 0.38;
    alb = mix(alb, vec3(0.6, 0.72, 0.82), cdormant * 0.6);
  }

  float sunVis = submerged > 0.5 ? 0.55 : 1.0;
  float dif = max(dot(n, uSunDir), 0.0);
  float sh = dif > 0.0 ? softShadow(p + n * 0.06, uSunDir) : 0.0;
  float ao = ambientOcc(p, n);
  vec3 h = normalize(uSunDir - rd);
  float sp = pow(max(dot(n, h), 0.0), mix(8.0, 160.0, 1.0 - rough)) * spec * 4.0;
  vec3 sunCol = vec3(1.0, 0.93, 0.82) * (1.0 - uNight * 0.8) * sunVis;
  vec3 amb = mix(uSkyHorizon, uSkyTop, 0.5 + 0.5 * n.y) * 0.48 + vec3(0.025);
  vec3 col = alb * (sunCol * dif * sh * 1.65 + amb * ao) + sunCol * sp * sh + emit;
  if (submerged > 0.5) {
    col += vec3(0.55, 0.88, 1.0) * caustics(p.xz, uTime * uMotion) * 0.14 * (1.0 - uNight * 0.7) * smoothstep(FLOOR_Y - 2.0, 0.0, p.y + 6.0);
  }
  return col;
}

vec2 sphereHits(vec3 ro, vec3 rd, float R) {
  float b = dot(ro, rd); float c = dot(ro, ro) - R * R; float disc = b * b - c;
  if (disc < 0.0) return vec2(-1.0);
  float s = sqrt(disc); return vec2(-b - s, -b + s);
}

float domeRibs(vec3 n) {
  vec2 u = n.xz / (1.0 + n.y) * 7.0;
  float r1 = abs(fract(u.x) - 0.5);
  float r2 = abs(fract(0.5 * u.x + 0.8660254 * u.y) - 0.5);
  float r3 = abs(fract(-0.5 * u.x + 0.8660254 * u.y) - 0.5);
  return 1.0 - smoothstep(0.015, 0.045, min(r1, min(r2, r3)));
}

vec3 compositeDome(vec3 col, vec3 ro, vec3 rd, float tHit) {
  // Geodesic dome Fresnel glass + crisp specular + illuminated exosphere horizon halo
  vec2 hits = sphereHits(ro, rd, DOME_R);
  for (int k = 1; k >= 0; k--) {
    float t = k == 1 ? hits.y : hits.x;
    if (t <= 0.0 || t > tHit) continue;
    vec3 p = ro + rd * t; if (p.y < 0.0) continue;
    vec3 n = normalize(p); vec3 nf = dot(n, rd) > 0.0 ? -n : n;
    float ndv = abs(dot(nf, rd));
    float fres = 0.05 + 0.62 * pow(1.0 - ndv, 4.0);
    vec3 refl = skyColor(reflect(rd, nf));
    float rib = domeRibs(n);
    vec3 h = normalize(uSunDir - rd);
    float specGlass = pow(max(dot(nf, h), 0.0), 140.0) * (1.0 - uNight * 0.6);
    vec3 ribCol = vec3(0.55, 0.66, 0.72) * (0.30 + 0.85 * max(dot(nf, uSunDir), 0.0)) + vec3(1.0, 0.94, 0.84) * pow(max(dot(nf, h), 0.0), 48.0);
    col = mix(col, refl + vec3(0.10, 0.24, 0.30), fres * 0.52) + vec3(0.95, 0.98, 1.0) * specGlass * 0.65;
    col = mix(col, ribCol, rib * 0.92);
  }
  return col;
}

vec3 applyWater(vec3 col, vec3 ro, vec3 rd, float tHit) {
  float tEnter = 0.0, tExit = tHit;
  if (abs(rd.y) > 1e-4) {
    float tp = -ro.y / rd.y;
    if (ro.y > 0.0) { if (rd.y >= 0.0) return col; tEnter = max(tEnter, tp); }
    else if (rd.y > 0.0) tExit = min(tExit, tp);
  } else if (ro.y > 0.0) return col;
  float a = dot(rd.xz, rd.xz); float b = dot(ro.xz, rd.xz); float c = dot(ro.xz, ro.xz) - DOME_R * DOME_R;
  float disc = b * b - a * c; if (disc < 0.0 || a < 1e-6) return col;
  float s = sqrt(disc);
  tEnter = max(tEnter, (-b - s) / a); tExit = min(tExit, (-b + s) / a);
  if (tExit <= tEnter || tExit <= 0.0) return col;
  tEnter = max(tEnter, 0.0);
  float len = tExit - tEnter;
  vec3 absorb = exp(-len * vec3(0.11, 0.045, 0.028));
  vec3 deep = mix(vec3(0.02, 0.18, 0.26), vec3(0.0, 0.05, 0.10), uNight);
  vec3 scat = deep * (1.0 - absorb);
  float shafts = 0.0;
  for (int i = min(uZero, 0); i < 6; i++) {
    float tt = tEnter + len * (float(i) + 0.5) / 6.0; vec3 q = ro + rd * tt;
    shafts += caustics(q.xz * 0.6 + q.y * 0.08, uTime * uMotion) * smoothstep(FLOOR_Y, 0.0, q.y);
  }
  scat += vec3(0.35, 0.72, 0.82) * (shafts / 6.0) * 0.055 * (1.0 - uNight * 0.6) * (1.0 - absorb.g);
  vec3 outc = col * absorb + scat;
  if (ro.y > 0.0 && rd.y < 0.0) {
    vec3 sp = ro + rd * (-ro.y / rd.y);
    if (length(sp.xz) < DOME_R && wedge(vec3(sp.x, 0.0, sp.z)) > 0.0) {
      vec3 wn = normalize(vec3(0.08 * sin(sp.x * 1.3 + uTime * 0.4 * uMotion), 1.0, 0.08 * cos(sp.z * 1.1 - uTime * 0.35 * uMotion)));
      float fres = 0.02 + 0.6 * pow(1.0 - max(dot(wn, -rd), 0.0), 5.0);
      outc = mix(outc, skyColor(reflect(rd, wn)), fres);
    }
  }
  return outc;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 ro = uCamPos;
  vec3 fw = normalize(uCamTarget - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(fw * 1.55 + uv.x * rt + uv.y * up);

  // Bounding sphere fast-skip for pure sky pixels (44m encloses terrain, trench & exosphere!)
  vec2 bHit = sphereHits(ro - vec3(0.0, 6.0, 0.0), rd, 46.0);
  float tHit = 1e9; float id = -1.0;
  if (bHit.y > 0.0) {
    float t = max(0.05, bHit.x);
    float tMax = min(145.0, bHit.y);
    for (int i = min(uZero, 0); i < 72; i++) {
      vec2 h = mapScene(ro + rd * t);
      if (h.x < 0.002 * t) { tHit = t; id = h.y; break; }
      t += h.x;
      if (t > tMax) break;
    }
  }

  vec3 col;
  if (id > 0.0) {
    vec3 p = ro + rd * tHit;
    vec3 n = calcNormal(p);
    col = shade(p, rd, n, id);
    float fogAmt = 1.0 - exp(-tHit * 0.0055);
    col = mix(col, skyColor(rd) * 0.9, fogAmt * step(0.0, p.y));
  } else {
    col = skyColor(rd);
  }
  col = applyWater(col, ro, rd, tHit);
  col = compositeDome(col, ro, rd, tHit);

  // Analytic bioluminescent aura pass (screen-ray closest approach to creatures -> fast & lush!)
  vec3 glowAcc = vec3(0.0);
  for (int i = min(uZero, 0); i < 25; i++) {
    if (i >= uCount) break;
    vec3 oc = uCre[i].xyz - ro;
    float proj = dot(oc, rd);
    if (proj > 0.0 && proj < tHit) {
      vec3 diff = oc - rd * proj;
      float d2 = dot(diff, diff);
      float g = uCreShape[i].y * (1.0 - uCreShape[i].w);
      glowAcc += uCreCol[i].rgb * g * 0.14 / (0.35 + d2 * 1.4);
    }
  }
  col += glowAcc;

  col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
  vec2 q = gl_FragCoord.xy / uRes;
  col *= 0.55 + 0.45 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.18);
  fragColor = vec4(pow(col, vec3(0.4545)), 1.0);
}`;

interface WeatherLook {
  readonly skyTop: [number, number, number];
  readonly skyHorizon: [number, number, number];
  readonly sunElev: number;
  readonly night: number;
  readonly cloud: number;
}

function weatherLook(weather: string, cameraMode: CameraMode): WeatherLook {
  if (cameraMode === 'space') return { skyTop: [0.004, 0.008, 0.028], skyHorizon: [0.04, 0.10, 0.24], sunElev: 0.35, night: 1.0, cloud: 0.0 };
  switch (weather) {
    case 'SolarNoon': return { skyTop: [0.07, 0.22, 0.52], skyHorizon: [0.36, 0.58, 0.78], sunElev: 1.05, night: 0.05, cloud: 0.30 };
    case 'HydrothermalMist': return { skyTop: [0.10, 0.18, 0.26], skyHorizon: [0.32, 0.44, 0.48], sunElev: 0.50, night: 0.20, cloud: 0.85 };
    case 'GeomagneticAurora': return { skyTop: [0.005, 0.012, 0.045], skyHorizon: [0.03, 0.09, 0.18], sunElev: -0.25, night: 1.0, cloud: 0.12 };
    case 'CryoFrost': return { skyTop: [0.10, 0.22, 0.44], skyHorizon: [0.46, 0.62, 0.78], sunElev: 0.28, night: 0.25, cloud: 0.55 };
    case 'AcidicSquall': return { skyTop: [0.12, 0.14, 0.09], skyHorizon: [0.38, 0.36, 0.20], sunElev: 0.38, night: 0.35, cloud: 0.92 };
    // Crisp high-contrast atmospheric sky that frames the geodesic biodome, golden sunlight, aurora edge, and turquoise abyss
    default: return { skyTop: [0.025, 0.065, 0.155], skyHorizon: [0.18, 0.34, 0.46], sunElev: 0.58, night: 0.32, cloud: 0.42 };
  }
}

export function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const f = (n: number): number => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** Maps simulation (x, y, z-up) to renderer (x, y-up, z). */
function simToGl(p: readonly [number, number, number]): [number, number, number] {
  return [p[0], p[2], p[1]];
}

/** Andrew's monotone-chain convex hull (used for projected silhouettes in the Canvas2D renderer). */
function convexHull(points: readonly [number, number][]): [number, number][] {
  const pts = [...points].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  if (pts.length < 3) return pts;
  const cross = (o: [number, number], a: [number, number], b: [number, number]): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

export class OmniDomeRenderer {
  readonly canvas: HTMLCanvasElement;
  cameraMode: CameraMode = 'orbital';
  orbitAzimuth = 0.9;
  orbitElevation = 0.42;
  orbitDistance = 56;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private trailTex: WebGLTexture | null = null;
  private status: RendererStatus;
  private snapshot: RenderSnapshot | null = null;
  private prevPositions: Float32Array | null = null;
  private currPositions: Float32Array | null = null;
  private lastSnapshotAt = 0;
  private snapshotInterval = 100;
  private renderScale = 0.6;
  private frameTimes: number[] = [];
  private lastFrameAt = 0;
  private rafId = 0;
  private startAt = 0;
  private reducedMotion = false;
  private dragging = false;
  private lastPointer: [number, number] = [0, 0];
  private autoRotate = true;

  constructor(canvas: HTMLCanvasElement, forceBackend?: 'webgl2' | 'canvas2d') {
    this.canvas = canvas;
    this.reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.status = { backend: 'canvas2d', reason: 'not initialized', gpu: 'n/a', renderScale: 1, avgFrameMs: 0 };
    const init = forceBackend === 'canvas2d' ? null : this.tryInitWebGl(forceBackend === 'webgl2');
    if (init) {
      this.status = { backend: 'webgl2', reason: init, gpu: this.status.gpu, renderScale: this.renderScale, avgFrameMs: 0 };
    } else {
      this.initCanvas2d(forceBackend === 'canvas2d' ? 'forced canvas2d' : this.status.reason);
    }
    this.publishStatus();
    this.attachPointer();
  }

  getStatus(): RendererStatus { return this.status; }

  private publishStatus(): void {
    this.canvas.dataset.renderer = this.status.backend;
    this.canvas.dataset.rendererReason = this.status.reason;
  }

  private tryInitWebGl(allowSoftware = false): string | null {
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    } catch {
      gl = null;
    }
    if (!gl) { this.status = { ...this.status, reason: 'WebGL2 unavailable' }; return null; }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    this.status = { ...this.status, gpu };
    if (!allowSoftware && /swiftshader|llvmpipe|software|basic render/i.test(gpu)) {
      this.status = { ...this.status, reason: `software rasterizer (${gpu}); using Canvas2D for interactivity` };
      return null;
    }
    const compile = (type: number, src: string): WebGLShader | string => {
      const sh = gl!.createShader(type)!;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) return gl!.getShaderInfoLog(sh) ?? 'compile failed';
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (typeof vs === 'string' || typeof fs === 'string') {
      const log = typeof vs === 'string' ? vs : String(fs);
      console.warn('[OmniDome] shader compile failed; falling back to Canvas2D:', log);
      this.status = { ...this.status, reason: `shader compile failed: ${log.slice(0, 160)}` };
      return null;
    }
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) ?? 'link failed';
      console.warn('[OmniDome] program link failed; falling back to Canvas2D:', log);
      this.status = { ...this.status, reason: `program link failed: ${log.slice(0, 160)}` };
      return null;
    }
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.trailTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.trailTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 16, 16, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(256));

    this.gl = gl;
    this.program = prog;
    gl.useProgram(prog);
    for (const name of ['uRes', 'uTime', 'uMotion', 'uZero', 'uCamPos', 'uCamTarget', 'uSunDir', 'uSkyTop', 'uSkyHorizon', 'uAurora', 'uNight', 'uCloud', 'uCutAngle', 'uCount', 'uCre', 'uCreDir', 'uCreCol', 'uCreShape', 'uLandCount', 'uLand', 'uLandKind', 'uTrail']) {
      this.uniforms.set(name, gl.getUniformLocation(prog, name));
    }
    return `WebGL2 raymarcher on ${gpu}`;
  }

  private initCanvas2d(reason: string): void {
    this.gl = null;
    // A canvas that already handed out a WebGL context cannot give a 2D one: swap in a fresh canvas element.
    let ctx: CanvasRenderingContext2D | null = null;
    try { ctx = this.canvas.getContext('2d'); } catch { ctx = null; }
    if (!ctx) {
      const fresh = this.canvas.cloneNode(false) as HTMLCanvasElement;
      this.canvas.replaceWith(fresh);
      (this as { canvas: HTMLCanvasElement }).canvas = fresh;
      ctx = fresh.getContext('2d');
      this.attachPointer();
    }
    this.ctx2d = ctx;
    this.renderScale = 1;
    this.status = { backend: 'canvas2d', reason, gpu: this.status.gpu, renderScale: 1, avgFrameMs: 0 };
    this.publishStatus();
  }

  private attachPointer(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', e => { this.dragging = true; this.autoRotate = false; this.lastPointer = [e.clientX, e.clientY]; c.setPointerCapture?.(e.pointerId); });
    c.addEventListener('pointerup', () => { this.dragging = false; });
    c.addEventListener('pointerleave', () => { this.dragging = false; });
    c.addEventListener('pointermove', e => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointer[0];
      const dy = e.clientY - this.lastPointer[1];
      this.lastPointer = [e.clientX, e.clientY];
      this.orbitAzimuth -= dx * 0.006;
      this.orbitElevation = Math.max(-0.35, Math.min(1.35, this.orbitElevation + dy * 0.004));
    });
    c.addEventListener('wheel', e => {
      e.preventDefault();
      this.orbitDistance = Math.max(18, Math.min(120, this.orbitDistance * (1 + Math.sign(e.deltaY) * 0.08)));
    }, { passive: false });
  }

  /** Accepts a new read-only snapshot; positions are interpolated between snapshots for smooth motion. */
  pushSnapshot(snap: RenderSnapshot, nowMs: number): void {
    const n = snap.creatures.length;
    const next = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const g = simToGl(snap.creatures[i]!.pos);
      next[i * 3] = g[0]; next[i * 3 + 1] = g[1]; next[i * 3 + 2] = g[2];
    }
    this.prevPositions = this.currPositions && this.currPositions.length === next.length ? this.currPositions : next;
    this.currPositions = next;
    if (this.lastSnapshotAt > 0) this.snapshotInterval = Math.max(16, Math.min(1000, nowMs - this.lastSnapshotAt));
    this.lastSnapshotAt = nowMs;
    this.snapshot = snap;
  }

  start(): void {
    this.startAt = performance.now();
    const loop = (now: number): void => {
      this.rafId = requestAnimationFrame(loop);
      this.renderFrame(now);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void { cancelAnimationFrame(this.rafId); }

  private interpolatedPosition(i: number, now: number): [number, number, number] {
    const a = this.prevPositions!;
    const b = this.currPositions!;
    const t = Math.max(0, Math.min(1, (now - this.lastSnapshotAt) / this.snapshotInterval));
    return [a[i * 3]! + (b[i * 3]! - a[i * 3]!) * t, a[i * 3 + 1]! + (b[i * 3 + 1]! - a[i * 3 + 1]!) * t, a[i * 3 + 2]! + (b[i * 3 + 2]! - a[i * 3 + 2]!) * t];
  }

  private cameraFor(now: number): { pos: [number, number, number]; target: [number, number, number]; cutAngle: number } {
    const time = (now - this.startAt) / 1000;
    if (this.autoRotate && !this.reducedMotion && this.cameraMode === 'orbital') this.orbitAzimuth += 0.0009;
    const az = this.orbitAzimuth;
    const el = this.orbitElevation;
    const orbitPos = (dist: number, elev: number, target: [number, number, number]): [number, number, number] =>
      [target[0] + dist * Math.cos(elev) * Math.cos(az), target[1] + dist * Math.sin(elev), target[2] + dist * Math.cos(elev) * Math.sin(az)];
    switch (this.cameraMode) {
      case 'sanctuary': {
        const target: [number, number, number] = [0, 7, 9.5];
        return { pos: orbitPos(19, 0.22, target), target, cutAngle: az + Math.PI };
      }
      case 'abyss': {
        const target: [number, number, number] = [0, -10, 0];
        return { pos: [target[0] + 40 * Math.cos(az), -6 + Math.sin(time * 0.05) * 1.5, target[2] + 40 * Math.sin(az)], target, cutAngle: az };
      }
      case 'space': {
        const target: [number, number, number] = [0, 8, 0];
        return { pos: orbitPos(this.orbitDistance + 30, 1.05, target), target, cutAngle: az };
      }
      case 'follow': {
        const snap = this.snapshot;
        if (snap && snap.selectedIndex >= 0 && this.currPositions && snap.selectedIndex < snap.creatures.length) {
          const p = this.interpolatedPosition(snap.selectedIndex, now);
          const h = snap.creatures[snap.selectedIndex]!.headingRad;
          const back: [number, number, number] = [p[0] - 7 * Math.cos(h), p[1] + 3.2, p[2] - 7 * Math.sin(h)];
          return { pos: back, target: [p[0], p[1] + 0.4, p[2]], cutAngle: Math.atan2(back[2], back[0]) };
        }
        return this.cameraForMode('orbital', now);
      }
      default: {
        const target: [number, number, number] = [0, 2, 0];
        return { pos: orbitPos(this.orbitDistance, el, target), target, cutAngle: az };
      }
    }
  }

  private cameraForMode(mode: CameraMode, now: number): { pos: [number, number, number]; target: [number, number, number]; cutAngle: number } {
    const saved = this.cameraMode;
    this.cameraMode = mode;
    const cam = this.cameraFor(now);
    this.cameraMode = saved;
    return cam;
  }

  private resize(): [number, number] {
    const dpr = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    const cssW = Math.max(1, this.canvas.clientWidth);
    const cssH = Math.max(1, this.canvas.clientHeight);
    const scale = this.gl ? this.renderScale : 1;
    const w = Math.max(1, Math.round(cssW * dpr * scale));
    const h = Math.max(1, Math.round(cssH * dpr * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    return [w, h];
  }

  private trackFrameTime(now: number): void {
    if (this.lastFrameAt > 0) {
      this.frameTimes.push(now - this.lastFrameAt);
      if (this.frameTimes.length > 30) this.frameTimes.shift();
    }
    this.lastFrameAt = now;
    if (this.frameTimes.length < 30) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.status = { ...this.status, avgFrameMs: avg, renderScale: this.renderScale };
    if (!this.gl) return;
    // Adaptive quality: keep the raymarcher interactive; fall back to Canvas2D if even the minimum scale is too slow.
    if (avg > 45 && this.renderScale > 0.3) { this.renderScale = Math.max(0.3, this.renderScale * 0.8); this.frameTimes.length = 0; }
    else if (avg < 20 && this.renderScale < 0.85) { this.renderScale = Math.min(0.85, this.renderScale * 1.1); this.frameTimes.length = 0; }
    else if (avg > 110 && this.renderScale <= 0.3) { this.initCanvas2d(`measured ${avg.toFixed(0)} ms/frame at minimum scale`); }
  }

  renderFrame(now: number): void {
    this.trackFrameTime(now);
    if (!this.snapshot || !this.currPositions) return;
    if (this.gl) this.renderGl(now); else this.render2d(now);
  }

  private renderGl(now: number): void {
    const gl = this.gl!;
    const snap = this.snapshot!;
    const [w, h] = this.resize();
    gl.viewport(0, 0, w, h);
    const u = (name: string): WebGLUniformLocation | null => this.uniforms.get(name) ?? null;
    const cam = this.cameraFor(now);
    const look = weatherLook(snap.weather, this.cameraMode);
    const sunAz = 0.6;
    const sun: [number, number, number] = [Math.cos(look.sunElev) * Math.cos(sunAz), Math.sin(Math.max(0.08, look.sunElev)), Math.cos(look.sunElev) * Math.sin(sunAz)];
    const sl = Math.hypot(sun[0], sun[1], sun[2]);
    gl.uniform2f(u('uRes'), w, h);
    gl.uniform1f(u('uTime'), (now - this.startAt) / 1000);
    gl.uniform1f(u('uMotion'), this.reducedMotion ? 0 : 1);
    gl.uniform1i(u('uZero'), 0);
    gl.uniform3f(u('uCamPos'), cam.pos[0], cam.pos[1], cam.pos[2]);
    gl.uniform3f(u('uCamTarget'), cam.target[0], cam.target[1], cam.target[2]);
    gl.uniform3f(u('uSunDir'), sun[0] / sl, sun[1] / sl, sun[2] / sl);
    gl.uniform3f(u('uSkyTop'), ...look.skyTop);
    gl.uniform3f(u('uSkyHorizon'), ...look.skyHorizon);
    gl.uniform1f(u('uAurora'), Math.max(snap.auroraIntensity > 0.2 ? snap.auroraIntensity : 0.22, this.cameraMode === 'space' ? 0.65 : 0));
    gl.uniform1f(u('uNight'), look.night);
    gl.uniform1f(u('uCloud'), look.cloud);
    gl.uniform1f(u('uCutAngle'), cam.cutAngle);

    const n = Math.min(MAX_CREATURES, snap.creatures.length);
    const cre = new Float32Array(MAX_CREATURES * 4);
    const dir = new Float32Array(MAX_CREATURES * 4);
    const col = new Float32Array(MAX_CREATURES * 4);
    const shape = new Float32Array(MAX_CREATURES * 4);
    for (let i = 0; i < n; i++) {
      const c = snap.creatures[i]!;
      const p = this.interpolatedPosition(i, now);
      const sel = i === snap.selectedIndex ? 1.25 : 1;
      cre.set([p[0], p[1], p[2], c.radius * sel], i * 4);
      dir.set([Math.cos(c.headingRad), 0, Math.sin(c.headingRad), c.length], i * 4);
      col.set([c.rgb[0], c.rgb[1], c.rgb[2], Math.min(3, c.flashHz)], i * 4);
      shape.set([c.segments, c.glow * (i === snap.selectedIndex ? 1.6 : 1), i * 1.7, c.dormant ? 1 : 0], i * 4);
    }
    gl.uniform1i(u('uCount'), n);
    gl.uniform4fv(u('uCre'), cre);
    gl.uniform4fv(u('uCreDir'), dir);
    gl.uniform4fv(u('uCreCol'), col);
    gl.uniform4fv(u('uCreShape'), shape);

    const kinds: Record<RenderLandmark['kind'], number> = { BigTreeSanctuary: 0, CrystalMonolith: 1, DomeStone: 2, HydrothermalVent: 3, RealityGlitchSeam: 4 };
    const lm = snap.landmarks.slice(0, MAX_LANDMARKS);
    const land = new Float32Array(MAX_LANDMARKS * 4);
    const landKind = new Float32Array(MAX_LANDMARKS * 4);
    lm.forEach((l, i) => {
      const g = simToGl(l.pos);
      land.set([g[0], g[1], g[2], l.radius], i * 4);
      landKind.set([kinds[l.kind], 0, 0, 0], i * 4);
    });
    gl.uniform1i(u('uLandCount'), lm.length);
    gl.uniform4fv(u('uLand'), land);
    gl.uniform4fv(u('uLandKind'), landKind);

    const trail = new Uint8Array(256);
    for (let i = 0; i < 256; i++) trail[i] = Math.max(0, Math.min(255, Math.round((snap.trailGrid[i] ?? 0) * 255)));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 16, gl.RED, gl.UNSIGNED_BYTE, trail);
    gl.uniform1i(u('uTrail'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ------------------------------------------------------------------ Canvas2D 2.5D fallback renderer

  private render2d(now: number): void {
    const ctx = this.ctx2d;
    const snap = this.snapshot;
    if (!ctx || !snap) return;
    const [w, h] = this.resize();
    const time = (now - this.startAt) / 1000;
    const motion = this.reducedMotion ? 0 : 1;
    const look = weatherLook(snap.weather, this.cameraMode);
    const rgb = (c: readonly number[], a = 1): string => `rgba(${Math.round(c[0]! * 255)},${Math.round(c[1]! * 255)},${Math.round(c[2]! * 255)},${a})`;
    if (this.autoRotate && !this.reducedMotion && this.cameraMode === 'orbital') this.orbitAzimuth += 0.0009;

    // Oblique camera: rotate around vertical axis by azimuth, tilt by elevation.
    const az = this.orbitAzimuth;
    const tilt = this.cameraMode === 'space' ? 0.85 : this.cameraMode === 'abyss' ? 0.12 : Math.max(0.18, Math.min(0.75, this.orbitElevation));
    const zoom = (Math.min(w, h) / 64) * (56 / this.orbitDistance) * (this.cameraMode === 'abyss' ? 1.25 : 1);
    const cx = w * 0.5;
    const cy = h * (this.cameraMode === 'abyss' ? 0.28 : this.cameraMode === 'space' ? 0.55 : 0.5);
    const project = (x: number, y: number, z: number): [number, number, number] => {
      const rx = x * Math.cos(az) + y * Math.sin(az);
      const ry = -x * Math.sin(az) + y * Math.cos(az);
      return [cx + rx * zoom, cy + (ry * Math.sin(tilt) - z * Math.cos(tilt)) * zoom, ry];
    };

    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, rgb(look.skyTop));
    sky.addColorStop(0.75, rgb(look.skyHorizon));
    sky.addColorStop(1, rgb(look.skyHorizon.map(v => v * 0.7)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    if (look.night > 0.5) {
      for (let i = 0; i < 220; i++) {
        const sx = (Math.sin(i * 127.1) * 43758.5453 % 1 + 1) % 1;
        const sy = (Math.sin(i * 311.7) * 23421.631 % 1 + 1) % 1;
        const tw = 0.6 + 0.4 * Math.sin(time * 0.4 * motion + i);
        ctx.fillStyle = `rgba(230,240,255,${0.5 * tw * look.night})`;
        ctx.fillRect(sx * w, sy * h * 0.6, 1.2, 1.2);
      }
    }
    if (snap.auroraIntensity > 0.5 || this.cameraMode === 'space') {
      const a = Math.max(snap.auroraIntensity, 0.4);
      for (let band = 0; band < 5; band++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const y = h * (0.12 + band * 0.045) + Math.sin(x * 0.006 + band * 1.7 + time * 0.12 * motion) * h * 0.04;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        const grad = ctx.createLinearGradient(0, h * 0.05, 0, h * 0.45);
        grad.addColorStop(0, `rgba(${band < 2 ? '60,255,150' : '210,90,240'},0)`);
        grad.addColorStop(0.5, `rgba(${band < 2 ? '60,255,150' : '210,90,240'},${0.22 * a})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = h * 0.05;
        ctx.stroke();
      }
    }

    // Abyssal water column (cut-away cylinder beneath the dome floor)
    const floorY = -18;
    const ring = (z: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let k = 0; k <= 64; k++) {
        const t = (k / 64) * Math.PI * 2;
        const p = project(DOME_R * Math.cos(t), DOME_R * Math.sin(t), z);
        pts.push([p[0], p[1]]);
      }
      return pts;
    };
    const top = ring(0);
    const bottom = ring(floorY);
    const columnHull = convexHull([...top, ...bottom]);
    const water = ctx.createLinearGradient(0, project(0, 0, 0)[1], 0, project(0, 0, floorY)[1] + DOME_R * zoom * Math.sin(tilt));
    water.addColorStop(0, look.night > 0.5 ? 'rgba(10,60,90,0.95)' : 'rgba(30,130,160,0.95)');
    water.addColorStop(1, 'rgba(2,14,26,1)');
    ctx.fillStyle = water;
    ctx.beginPath();
    columnHull.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    ctx.fill();
    let minX = Infinity; let maxX = -Infinity;
    for (const p of top) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); }
    // Caustic shafts
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let s = 0; s < 14; s++) {
      const x = minX + ((s + 0.5) / 14) * (maxX - minX) + Math.sin(time * 0.3 * motion + s) * 6;
      const g = ctx.createLinearGradient(x, project(0, 0, 0)[1], x, project(0, 0, floorY)[1]);
      g.addColorStop(0, `rgba(140,230,255,${0.07 * (1 - look.night * 0.6)})`);
      g.addColorStop(1, 'rgba(140,230,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 5, project(0, 0, 0)[1], 10, (project(0, 0, floorY)[1] - project(0, 0, 0)[1]) * 1.1);
    }
    ctx.restore();

    // Terrain disc
    const ground = ctx.createRadialGradient(cx, project(0, 0, 0)[1], 0, cx, project(0, 0, 0)[1], DOME_R * zoom);
    ground.addColorStop(0, '#4f6b38');
    ground.addColorStop(0.75, '#5c6a45');
    ground.addColorStop(1, '#b4a37a');
    ctx.fillStyle = ground;
    ctx.beginPath();
    top.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    ctx.fill();
    // Physarum trail veins
    for (let gx = 0; gx < 16; gx++) {
      for (let gy = 0; gy < 16; gy++) {
        const v = snap.trailGrid[gx * 16 + gy] ?? 0;
        if (v < 0.02) continue;
        const x = -22 + (gx + 0.5) * (44 / 16);
        const y = -22 + (gy + 0.5) * (44 / 16);
        if (x * x + y * y > DOME_R * DOME_R) continue;
        const p = project(x, y, 0.05);
        ctx.fillStyle = `rgba(255,205,70,${Math.min(0.55, v * 1.2)})`;
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], 1.2 * zoom, 1.2 * zoom * Math.sin(tilt), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Collect drawables (landmarks + creatures) and depth-sort back-to-front
    type Drawable = { depth: number; draw: () => void };
    const items: Drawable[] = [];
    for (const l of snap.landmarks) {
      const p = project(l.pos[0], l.pos[1], l.pos[2]);
      items.push({
        depth: p[2],
        draw: () => {
          const r = l.radius * zoom;
          if (l.kind === 'BigTreeSanctuary') {
            ctx.fillStyle = '#4a3220';
            ctx.fillRect(p[0] - r * 0.12, p[1] - r * 2.1, r * 0.24, r * 2.1);
            const cg = ctx.createRadialGradient(p[0] - r * 0.3, p[1] - r * 2.9, r * 0.2, p[0], p[1] - r * 2.6, r * 1.3);
            cg.addColorStop(0, '#7fbf4a'); cg.addColorStop(1, '#1f4a1c');
            ctx.fillStyle = cg;
            ctx.beginPath(); ctx.ellipse(p[0], p[1] - r * 2.6, r * 1.2, r * 0.95, 0, 0, Math.PI * 2); ctx.fill();
          } else if (l.kind === 'CrystalMonolith') {
            const glow = 0.55 + 0.25 * Math.sin(time * 0.3 * motion + l.pos[0]);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const gg = ctx.createRadialGradient(p[0], p[1] - r * 1.3, 0, p[0], p[1] - r * 1.3, r * 2.2);
            gg.addColorStop(0, `rgba(110,180,255,${0.35 * glow})`); gg.addColorStop(1, 'rgba(110,180,255,0)');
            ctx.fillStyle = gg; ctx.fillRect(p[0] - r * 2.2, p[1] - r * 3.5, r * 4.4, r * 4.4);
            ctx.restore();
            ctx.fillStyle = 'rgba(160,210,255,0.85)';
            ctx.beginPath(); ctx.moveTo(p[0], p[1] - r * 2.6); ctx.lineTo(p[0] + r * 0.6, p[1] - r * 1.3); ctx.lineTo(p[0], p[1]); ctx.lineTo(p[0] - r * 0.6, p[1] - r * 1.3); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(230,245,255,0.9)'; ctx.lineWidth = 1; ctx.stroke();
          } else if (l.kind === 'HydrothermalVent') {
            ctx.fillStyle = '#1b1512';
            ctx.beginPath(); ctx.moveTo(p[0] - r * 0.5, p[1]); ctx.lineTo(p[0] - r * 0.15, p[1] - r * 1.4); ctx.lineTo(p[0] + r * 0.15, p[1] - r * 1.4); ctx.lineTo(p[0] + r * 0.5, p[1]); ctx.closePath(); ctx.fill();
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const pg = ctx.createRadialGradient(p[0], p[1] - r * 1.5, 0, p[0], p[1] - r * 2.4, r * 1.6);
            pg.addColorStop(0, 'rgba(255,120,40,0.45)'); pg.addColorStop(1, 'rgba(255,120,40,0)');
            ctx.fillStyle = pg; ctx.fillRect(p[0] - r * 1.6, p[1] - r * 4, r * 3.2, r * 3);
            ctx.restore();
          } else if (l.kind === 'DomeStone') {
            ctx.fillStyle = '#77716a';
            ctx.fillRect(p[0] - r * 0.6, p[1] - r * 1.1, r * 1.2, r * 1.1);
            ctx.fillStyle = '#8d877f';
            ctx.fillRect(p[0] - r * 0.8, p[1] - r * 1.3, r * 1.6, r * 0.25);
          } else {
            ctx.strokeStyle = 'rgba(255,80,200,0.6)'; ctx.setLineDash([3, 4]);
            ctx.beginPath(); ctx.ellipse(p[0], p[1], r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          }
        },
      });
    }
    snap.creatures.forEach((c, i) => {
      const gp = this.interpolatedPosition(i, now); // GL space: x, y-up, z
      const p = project(gp[0], gp[2], gp[1]);
      items.push({
        depth: p[2],
        draw: () => {
          const r = Math.max(2, c.radius * zoom * (i === snap.selectedIndex ? 1.35 : 1));
          const len = c.length * zoom;
          const hx = Math.cos(c.headingRad);
          const hy = Math.sin(c.headingRad);
          const hp = project(gp[0] - hx * c.length, gp[2] - hy * c.length, gp[1]);
          const pulse = 0.5 + 0.5 * Math.sin(time * Math.PI * 2 * Math.min(3, c.flashHz) * motion + i);
          if (!c.dormant && c.glow > 0) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const gg = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 4);
            gg.addColorStop(0, rgb(c.rgb, 0.28 * c.glow * (0.85 + 0.15 * pulse)));
            gg.addColorStop(1, rgb(c.rgb, 0));
            ctx.fillStyle = gg; ctx.fillRect(p[0] - r * 4, p[1] - r * 4, r * 8, r * 8);
            ctx.restore();
          }
          ctx.lineCap = 'round';
          ctx.strokeStyle = rgb(c.rgb.map(v => v * 0.75), c.dormant ? 0.5 : 1);
          ctx.lineWidth = r * 1.4;
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(hp[0], hp[1]); ctx.stroke();
          // Segment rings
          ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
          for (let s = 1; s < c.segments; s++) {
            const t = s / c.segments;
            const sx = p[0] + (hp[0] - p[0]) * t; const sy = p[1] + (hp[1] - p[1]) * t;
            ctx.beginPath(); ctx.arc(sx, sy, r * 0.7 * (1 - 0.4 * t), 0, Math.PI * 2); ctx.stroke();
          }
          const hg = ctx.createRadialGradient(p[0] - r * 0.3, p[1] - r * 0.3, 0, p[0], p[1], r);
          hg.addColorStop(0, rgb(c.rgb.map(v => Math.min(1, v * 1.4)))); hg.addColorStop(1, rgb(c.rgb.map(v => v * 0.6)));
          ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
          if (i === snap.selectedIndex) {
            ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(p[0], p[1], r + 5, 0, Math.PI * 2); ctx.stroke();
          }
          void len;
        },
      });
    });
    items.sort((a, b) => a.depth - b.depth);
    for (const it of items) it.draw();

    // Geodesic dome: translucent shell (convex hull of the projected hemisphere) + triangulated ribs
    const shellPts: [number, number][] = [];
    for (let li = 0; li <= 6; li++) {
      const th = (li / 6) * (Math.PI / 2);
      for (let k = 0; k < 32; k++) {
        const phi = (k / 32) * Math.PI * 2;
        const p = project(DOME_R * Math.cos(th) * Math.cos(phi), DOME_R * Math.cos(th) * Math.sin(phi), DOME_R * Math.sin(th));
        shellPts.push([p[0], p[1]]);
      }
    }
    const shellHull = convexHull(shellPts);
    const domeTop = project(0, 0, DOME_R);
    const shell = ctx.createRadialGradient(domeTop[0], domeTop[1] + DOME_R * zoom * 0.4, DOME_R * zoom * 0.2, cx, project(0, 0, 0)[1], DOME_R * zoom * 1.1);
    shell.addColorStop(0, 'rgba(200,235,255,0.04)'); shell.addColorStop(1, 'rgba(200,235,255,0.13)');
    ctx.fillStyle = shell;
    ctx.beginPath();
    shellHull.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(205,220,232,0.42)';
    ctx.lineWidth = 1;
    for (let m = 0; m < 12; m++) { // meridians
      const phi = (m / 12) * Math.PI * 2;
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) {
        const th = (k / 20) * (Math.PI / 2);
        const p = project(DOME_R * Math.cos(th) * Math.cos(phi), DOME_R * Math.cos(th) * Math.sin(phi), DOME_R * Math.sin(th));
        if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    }
    for (let l = 1; l < 6; l++) { // parallels, offset diagonals for a triangulated look
      const th = (l / 6) * (Math.PI / 2);
      ctx.beginPath();
      for (let k = 0; k <= 64; k++) {
        const phi = (k / 64) * Math.PI * 2;
        const p = project(DOME_R * Math.cos(th) * Math.cos(phi), DOME_R * Math.cos(th) * Math.sin(phi), DOME_R * Math.sin(th));
        if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let m = 0; m <= 12; m++) {
        const phi = ((m + (l % 2) * 0.5) / 12) * Math.PI * 2;
        const th2 = ((l - 1) / 6) * (Math.PI / 2);
        const a = project(DOME_R * Math.cos(th) * Math.cos(phi), DOME_R * Math.cos(th) * Math.sin(phi), DOME_R * Math.sin(th));
        const b = project(DOME_R * Math.cos(th2) * Math.cos(phi + Math.PI / 12), DOME_R * Math.cos(th2) * Math.sin(phi + Math.PI / 12), DOME_R * Math.sin(th2));
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke();
    }
    // Vignette
    const vg = ctx.createRadialGradient(cx, h * 0.5, Math.min(w, h) * 0.35, cx, h * 0.5, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }
}
