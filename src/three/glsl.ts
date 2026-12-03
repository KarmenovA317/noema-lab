/** 3D simplex noise — Ashima Arts / Stefan Gustavson (MIT). */
export const SIMPLEX = /* glsl */ `
vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`

/** Procedural "studio" environment: softbox stripes, top light, two coloured keys, horizon. */
export const ENV = /* glsl */ `
vec3 studioEnv(vec3 r, vec3 colA, vec3 colB, vec3 colC, float t){
  r = normalize(r);
  float y = r.y;
  vec3 col = mix(colC * 1.4 + vec3(0.015), vec3(0.004), smoothstep(0.05, -0.7, y));
  float stripes = abs(sin(r.x * 2.4 + r.z * 1.7 + t * 0.15));
  col += vec3(1.25) * smoothstep(0.965, 0.995, stripes) * smoothstep(-0.1, 0.45, y);
  col += vec3(1.6) * smoothstep(0.72, 0.96, y);
  col += colA * pow(max(0.0, dot(r, normalize(vec3(-0.75, 0.25, 0.55)))), 7.0) * 2.4;
  col += colB * pow(max(0.0, dot(r, normalize(vec3(0.85, -0.15, -0.35)))), 4.0) * 2.0;
  col += vec3(0.55) * smoothstep(0.035, 0.0, abs(y + 0.02));
  return col;
}
`

/** Displaced-sphere vertex shader shared by Liquid Chrome and Quantum Wireframe. */
export const DISPLACE_VERT = /* glsl */ `
uniform float uTime;
uniform float uAmp;
uniform float uFreq;
uniform float uScroll;
uniform float uPulse;
uniform float uPulseT;
uniform vec3 uPulseDir;
uniform vec3 uMouseDir;
uniform float uMouseForce;
uniform float uPixelRatio;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying float vNoise;
${SIMPLEX}

float field(vec3 p){
  vec3 q = p * uFreq;
  float t = uTime;
  float n = snoise(q + vec3(0.0, t * 0.32, t * 0.17));
  n += 0.28 * snoise(q * 1.9 - vec3(t * 0.41, 0.0, t * 0.27));
  float d = n * (uAmp + uScroll * 0.32);
  vec3 dir = normalize(p);
  d += smoothstep(0.9, 0.0, distance(dir, uMouseDir)) * uMouseForce;
  float ang = acos(clamp(dot(dir, uPulseDir), -1.0, 1.0));
  d += sin(ang * 9.0 - uPulseT * 13.0) * exp(-uPulseT * 2.1) * 0.11 * uPulse;
  return d;
}

vec3 displaced(vec3 p){ return p + normalize(p) * field(p); }

void main(){
  vec3 p = position;
  vec3 n = normalize(p);
  vec3 helper = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangent = normalize(cross(n, helper));
  vec3 bitangent = normalize(cross(n, tangent));
  float e = 0.012;
  vec3 pd = displaced(p);
  vec3 p1 = displaced(p + tangent * e);
  vec3 p2 = displaced(p + bitangent * e);
  vec3 dn = normalize(cross(p1 - pd, p2 - pd));
  if (dot(dn, n) < 0.0) dn = -dn;
  vNoise = field(p);
  vec4 mv = modelViewMatrix * vec4(pd, 1.0);
  vViewPos = mv.xyz;
  vNormalV = normalize(normalMatrix * dn);
  gl_Position = projectionMatrix * mv;
  #ifdef POINTS
    gl_PointSize = (2.0 + vNoise * 6.0) * uPixelRatio * (6.0 / -mv.z);
  #endif
}
`

export const CHROME_FRAG = /* glsl */ `
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform float uTime;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying float vNoise;
${ENV}
void main(){
  vec3 N = normalize(vNormalV);
  vec3 V = normalize(-vViewPos);
  vec3 R = reflect(-V, N);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 env = studioEnv(R, uColA, uColB, uColC, uTime);
  vec3 irid = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + fres * 1.3 + vNoise * 1.8 + uTime * 0.04));
  vec3 col = env * mix(vec3(0.92), irid, 0.32);
  col += fres * mix(uColA, uColB, 0.5 + 0.5 * sin(vNoise * 7.0 + uTime)) * 1.5;
  col += uColA * smoothstep(0.18, 0.32, vNoise) * 0.35;
  gl_FragColor = vec4(col, 1.0);
}
`

export const WIRE_FRAG = /* glsl */ `
uniform vec3 uColA;
uniform vec3 uColB;
uniform float uOpacity;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying float vNoise;
void main(){
  vec3 N = normalize(vNormalV);
  vec3 V = normalize(-vViewPos);
  float fres = pow(1.0 - abs(dot(N, V)), 2.0);
  vec3 col = mix(uColB, uColA, clamp(fres + vNoise * 1.4, 0.0, 1.0)) * (0.35 + fres * 2.2);
  #ifdef POINTS
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColA * 2.2 * a, a * uOpacity);
  #else
    gl_FragColor = vec4(col, uOpacity * (0.25 + fres));
  #endif
}
`

export const GLASS_VERT = /* glsl */ `
uniform float uTime;
uniform float uPulse;
uniform float uPulseT;
varying vec3 vViewPos;
varying vec3 vObjPos;
${SIMPLEX}
void main(){
  vec3 p = position;
  vec3 n = normalize(p);
  float w = snoise(p * 1.4 + vec3(uTime * 0.12)) * 0.1;
  w += sin(uPulseT * 18.0) * exp(-uPulseT * 3.0) * 0.07 * uPulse;
  vec3 pd = p + n * w;
  vObjPos = pd;
  vec4 mv = modelViewMatrix * vec4(pd, 1.0);
  vViewPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`

export const GLASS_FRAG = /* glsl */ `
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform float uTime;
varying vec3 vViewPos;
varying vec3 vObjPos;
${ENV}
void main(){
  vec3 N = normalize(cross(dFdx(vViewPos), dFdy(vViewPos)));
  vec3 V = normalize(-vViewPos);
  if (dot(N, V) < 0.0) N = -N;
  vec3 I = -V;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.6);
  float ior = 1.0 / 1.52;
  vec3 rr = refract(I, N, ior * 0.955);
  vec3 rg = refract(I, N, ior);
  vec3 rb = refract(I, N, ior * 1.045);
  vec3 refr = vec3(
    studioEnv(rr, uColA, uColB, uColC, uTime).r,
    studioEnv(rg, uColA, uColB, uColC, uTime).g,
    studioEnv(rb, uColA, uColB, uColC, uTime).b
  );
  vec3 refl = studioEnv(reflect(I, N), uColA, uColB, uColC, uTime);
  vec3 col = refr * mix(vec3(1.0), uColA, 0.18);
  col = mix(col, refl, 0.25 + fres * 0.65);
  col += fres * uColB * 1.2;
  // facet tint by orientation (thin-film like)
  col += 0.08 * (0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + dot(N, vec3(0.3, 0.6, 0.2)) * 2.0)));
  gl_FragColor = vec4(col, 0.74 + fres * 0.2);
}
`

export const STORM_VERT = /* glsl */ `
attribute float aRand;
uniform float uTime;
uniform float uStorm;
uniform float uPixelRatio;
uniform float uSize;
uniform vec2 uMouse;
uniform vec3 uColA;
uniform vec3 uColB;
uniform float uPulse;
uniform float uPulseT;
varying vec3 vColor;
varying float vAlpha;
${SIMPLEX}
void main(){
  vec3 p = position;
  float t = uTime * 0.22;
  vec3 q = p * 0.85;
  vec3 flow = vec3(
    snoise(q + vec3(t, 0.0, 0.0)),
    snoise(q + vec3(0.0, t, 13.1)),
    snoise(q + vec3(7.7, 0.0, t))
  );
  vec3 pos = p + flow * (0.22 + uStorm * 0.85);
  float a = uTime * (0.08 + aRand * 0.12) + length(p.xz) * 0.25;
  float s = sin(a), c = cos(a);
  pos.xz = mat2(c, -s, s, c) * pos.xz;
  pos *= 1.0 + sin(uPulseT * 10.0 - length(p) * 4.0) * exp(-uPulseT * 1.8) * 0.18 * uPulse;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vec4 clip = projectionMatrix * mv;
  vec2 ndc = clip.xy / clip.w;
  vec2 d = ndc - uMouse;
  float f = smoothstep(0.42, 0.0, length(d));
  mv.xy += normalize(d + 1e-4) * f * 0.55;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.45 + aRand * 1.1) * uPixelRatio * (1.0 / -mv.z);
  vColor = mix(uColA, uColB, smoothstep(-0.5, 0.6, flow.x + aRand * 0.4)) * (1.0 + f * 2.0);
  vAlpha = 0.35 + 0.65 * aRand;
}
`

export const STORM_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a *= a;
  gl_FragColor = vec4(vColor * 1.6, a * vAlpha);
}
`

export const DUST_VERT = /* glsl */ `
attribute float aRand;
uniform float uTime;
uniform float uPixelRatio;
uniform vec2 uMouse;
varying float vAlpha;
void main(){
  vec3 p = position;
  p.y += mod(uTime * (0.05 + aRand * 0.1) + aRand * 20.0, 20.0) - 10.0;
  p.x += sin(uTime * 0.2 + aRand * 30.0) * 0.3;
  p.xy += uMouse * (0.15 + aRand * 0.25) * (p.z + 10.0) * 0.06;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (1.0 + aRand * 2.2) * uPixelRatio * (8.0 / -mv.z);
  vAlpha = 0.15 + aRand * 0.45;
}
`

export const DUST_FRAG = /* glsl */ `
uniform vec3 uColA;
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, d) * vAlpha;
  gl_FragColor = vec4(mix(vec3(0.9), uColA, 0.4) * a, a);
}
`
