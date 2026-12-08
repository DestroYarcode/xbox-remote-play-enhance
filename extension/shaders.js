// FSR 1 EASU + RCAS, portiert nach GLSL ES 3.00.
// Algorithmus: AMD FidelityFX Super Resolution 1.0 (MIT).
// WebGL-Fassung nach der Shadertoy-Portierung von goingdigital,
// https://www.shadertoy.com/view/stXSWB

(function (root) {
  "use strict";

  const VERT = `#version 300 es
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

  const EASU = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform vec2 iResolution;
uniform vec2 uInputSize;
uniform vec2 uOrigin;
uniform vec4 uCrop;
uniform sampler2D iChannel0;
out vec4 fragColor;

vec3 FsrEasuCF(vec2 p) {
  return texture(iChannel0, uCrop.xy + p * uCrop.zw).rgb;
}

void FsrEasuCon(
  out vec4 con0,
  out vec4 con1,
  out vec4 con2,
  out vec4 con3,
  vec2 inputViewportInPixels,
  vec2 inputSizeInPixels,
  vec2 outputSizeInPixels
) {
  con0 = vec4(
    inputViewportInPixels.x / outputSizeInPixels.x,
    inputViewportInPixels.y / outputSizeInPixels.y,
    0.5 * inputViewportInPixels.x / outputSizeInPixels.x - 0.5,
    0.5 * inputViewportInPixels.y / outputSizeInPixels.y - 0.5
  );
  con1 = vec4(1.0, 1.0, 1.0, -1.0) / inputSizeInPixels.xyxy;
  con2 = vec4(-1.0, 2.0, 1.0, 2.0) / inputSizeInPixels.xyxy;
  con3 = vec4(0.0, 4.0, 0.0, 0.0) / inputSizeInPixels.xyxy;
}

void FsrEasuTapF(
  inout vec3 aC,
  inout float aW,
  vec2 off,
  vec2 dir,
  vec2 len,
  float lob,
  float clp,
  vec3 c
) {
  vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x)));
  v *= len;
  float d2 = min(dot(v, v), clp);
  float wB = 0.4 * d2 - 1.0;
  float wA = lob * d2 - 1.0;
  wB *= wB;
  wA *= wA;
  wB = 1.5625 * wB - 0.5625;
  float w = wB * wA;
  aC += c * w;
  aW += w;
}

void FsrEasuSetF(
  inout vec2 dir,
  inout float len,
  float w,
  float lA, float lB, float lC, float lD, float lE
) {
  float lenX = max(abs(lD - lC), abs(lC - lB));
  float dirX = lD - lB;
  dir.x += dirX * w;
  lenX = clamp(abs(dirX) / max(lenX, 1.0e-6), 0.0, 1.0);
  lenX *= lenX;
  len += lenX * w;
  float lenY = max(abs(lE - lC), abs(lC - lA));
  float dirY = lE - lA;
  dir.y += dirY * w;
  lenY = clamp(abs(dirY) / max(lenY, 1.0e-6), 0.0, 1.0);
  lenY *= lenY;
  len += lenY * w;
}

void FsrEasuF(
  out vec3 pix,
  vec2 ip,
  vec4 con0,
  vec4 con1,
  vec4 con2,
  vec4 con3
) {
  vec2 pp = ip * con0.xy + con0.zw;
  vec2 fp = floor(pp);
  pp -= fp;

  vec2 p0 = fp * con1.xy + con1.zw;
  vec2 p1 = p0 + con2.xy;
  vec2 p2 = p0 + con2.zw;
  vec2 p3 = p0 + con3.xy;

  vec4 off = vec4(-0.5, 0.5, -0.5, 0.5) * con1.xxyy;
  vec3 bC = FsrEasuCF(p0 + off.xw); float bL = bC.g + 0.5 * (bC.r + bC.b);
  vec3 cC = FsrEasuCF(p0 + off.yw); float cL = cC.g + 0.5 * (cC.r + cC.b);
  vec3 iC = FsrEasuCF(p1 + off.xw); float iL = iC.g + 0.5 * (iC.r + iC.b);
  vec3 jC = FsrEasuCF(p1 + off.yw); float jL = jC.g + 0.5 * (jC.r + jC.b);
  vec3 fC = FsrEasuCF(p1 + off.yz); float fL = fC.g + 0.5 * (fC.r + fC.b);
  vec3 eC = FsrEasuCF(p1 + off.xz); float eL = eC.g + 0.5 * (eC.r + eC.b);
  vec3 kC = FsrEasuCF(p2 + off.xw); float kL = kC.g + 0.5 * (kC.r + kC.b);
  vec3 lC = FsrEasuCF(p2 + off.yw); float lL = lC.g + 0.5 * (lC.r + lC.b);
  vec3 hC = FsrEasuCF(p2 + off.yz); float hL = hC.g + 0.5 * (hC.r + hC.b);
  vec3 gC = FsrEasuCF(p2 + off.xz); float gL = gC.g + 0.5 * (gC.r + gC.b);
  vec3 oC = FsrEasuCF(p3 + off.yz); float oL = oC.g + 0.5 * (oC.r + oC.b);
  vec3 nC = FsrEasuCF(p3 + off.xz); float nL = nC.g + 0.5 * (nC.r + nC.b);

  vec2 dir = vec2(0.0);
  float len = 0.0;
  FsrEasuSetF(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL);
  FsrEasuSetF(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL);
  FsrEasuSetF(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL);
  FsrEasuSetF(dir, len, pp.x * pp.y, gL, jL, kL, lL, oL);

  vec2 dir2 = dir * dir;
  float dirR = dir2.x + dir2.y;
  bool zro = dirR < (1.0 / 32768.0);
  dirR = inversesqrt(dirR);
  dirR = zro ? 1.0 : dirR;
  dir.x = zro ? 1.0 : dir.x;
  dir *= vec2(dirR);
  len = len * 0.5;
  len *= len;
  float stretch = dot(dir, dir) / max(abs(dir.x), abs(dir.y));
  vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
  float lob = 0.5 - 0.29 * len;
  float clp = 1.0 / lob;

  vec3 min4 = min(min(fC, gC), min(jC, kC));
  vec3 max4 = max(max(fC, gC), max(jC, kC));
  vec3 aC = vec3(0.0);
  float aW = 0.0;
  FsrEasuTapF(aC, aW, vec2(0.0, -1.0) - pp, dir, len2, lob, clp, bC);
  FsrEasuTapF(aC, aW, vec2(1.0, -1.0) - pp, dir, len2, lob, clp, cC);
  FsrEasuTapF(aC, aW, vec2(-1.0, 1.0) - pp, dir, len2, lob, clp, iC);
  FsrEasuTapF(aC, aW, vec2(0.0, 1.0) - pp, dir, len2, lob, clp, jC);
  FsrEasuTapF(aC, aW, vec2(0.0, 0.0) - pp, dir, len2, lob, clp, fC);
  FsrEasuTapF(aC, aW, vec2(-1.0, 0.0) - pp, dir, len2, lob, clp, eC);
  FsrEasuTapF(aC, aW, vec2(1.0, 1.0) - pp, dir, len2, lob, clp, kC);
  FsrEasuTapF(aC, aW, vec2(2.0, 1.0) - pp, dir, len2, lob, clp, lC);
  FsrEasuTapF(aC, aW, vec2(2.0, 0.0) - pp, dir, len2, lob, clp, hC);
  FsrEasuTapF(aC, aW, vec2(1.0, 0.0) - pp, dir, len2, lob, clp, gC);
  FsrEasuTapF(aC, aW, vec2(1.0, 2.0) - pp, dir, len2, lob, clp, oC);
  FsrEasuTapF(aC, aW, vec2(0.0, 2.0) - pp, dir, len2, lob, clp, nC);
  pix = min(max4, max(min4, aC / aW));
}

void main() {
  vec2 ip = gl_FragCoord.xy - uOrigin;
  vec3 c;
  vec4 con0, con1, con2, con3;
  FsrEasuCon(con0, con1, con2, con3, uInputSize, uInputSize, iResolution);
  FsrEasuF(c, ip, con0, con1, con2, con3);
  fragColor = vec4(c, 1.0);
}
`;

  const BLIT = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform vec2 iResolution;
uniform vec2 uOrigin;
uniform vec4 uCrop;
uniform sampler2D iChannel0;
out vec4 fragColor;

void main() {
  vec2 uv = (gl_FragCoord.xy - uOrigin) / iResolution;
  fragColor = vec4(texture(iChannel0, uCrop.xy + uv * uCrop.zw).rgb, 1.0);
}
`;

  const RCAS = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform vec2 iResolution;
uniform vec2 uOrigin;
uniform vec4 uCrop;
uniform float sharpness;
uniform float denoise;
uniform float compare;
uniform float uBrightness;
uniform float uContrast;
uniform float uGamma;
uniform float uSaturation;
uniform float uVibrance;
uniform float uTemperature;
uniform float uTint;
uniform float uHue;
uniform float uShadow;
uniform float uHighlight;
uniform float uBlack;
uniform float uWhite;
uniform float uClarity;
uniform float uVignette;
uniform float uMotion;
uniform float uHasPrev;
uniform sampler2D iChannel0;
uniform sampler2D uSource;
uniform sampler2D uPrev;
out vec4 fragColor;

#define FSR_RCAS_LIMIT (0.25 - (1.0 / 16.0))

void FsrRcasCon(out float con, float sharp) {
  con = exp2(-sharp);
}

vec3 rcpSafe(vec3 x) {
  vec3 ax = max(abs(x), vec3(1.0 / 65536.0));
  vec3 s = sign(x);
  s = mix(vec3(1.0), s, step(vec3(1.0 / 65536.0), abs(x)));
  return s / ax;
}

vec4 FsrRcasLoadF(vec2 p) {
  ivec2 tc = ivec2(clamp(p, vec2(0.0), iResolution - 1.0));
  return texelFetch(iChannel0, tc, 0);
}

vec3 FsrRcasF(vec2 ip, float con) {
  vec2 sp = ip;
  vec3 b = FsrRcasLoadF(sp + vec2(0.0, -1.0)).rgb;
  vec3 d = FsrRcasLoadF(sp + vec2(-1.0, 0.0)).rgb;
  vec3 e = FsrRcasLoadF(sp).rgb;
  vec3 f = FsrRcasLoadF(sp + vec2(1.0, 0.0)).rgb;
  vec3 h = FsrRcasLoadF(sp + vec2(0.0, 1.0)).rgb;

  float bL = b.g + 0.5 * (b.b + b.r);
  float dL = d.g + 0.5 * (d.b + d.r);
  float eL = e.g + 0.5 * (e.b + e.r);
  float fL = f.g + 0.5 * (f.b + f.r);
  float hL = h.g + 0.5 * (h.b + h.r);

  float nz = 0.25 * (bL + dL + fL + hL) - eL;
  float span = max(max(bL, dL), max(eL, max(fL, hL))) - min(min(bL, dL), min(eL, min(fL, hL)));
  nz = clamp(abs(nz) / max(span, 1.0 / 65536.0), 0.0, 1.0);
  nz = 1.0 - 0.5 * nz;

  vec3 mn4 = min(b, min(f, h));
  vec3 mx4 = max(b, max(f, h));
  vec2 peakC = vec2(1.0, -4.0);
  vec3 hitMin = mn4 * rcpSafe(4.0 * mx4);
  vec3 hitMax = (peakC.x - mx4) * rcpSafe(4.0 * mn4 + peakC.y);
  vec3 lobeRGB = max(-hitMin, hitMax);
  float lobe = max(-FSR_RCAS_LIMIT, min(max(lobeRGB.r, max(lobeRGB.g, lobeRGB.b)), 0.0)) * con;
  lobe *= mix(1.0, nz, denoise);
  if (uHasPrev > 0.5 && uMotion > 0.0) {
    vec2 srcUv = uCrop.xy + (sp / iResolution) * uCrop.zw;
    vec3 prev = texture(uPrev, srcUv).rgb;
    float pL = prev.g + 0.5 * (prev.r + prev.b);
    float mot = smoothstep(0.05, 0.28, abs(eL - pL));
    lobe *= mix(1.0, 0.35, mot * uMotion);
  }
  return (lobe * (b + d + h + f) + e) / (4.0 * lobe + 1.0);
}

vec3 hueRotate(vec3 color, float angle) {
  vec3 axis = vec3(0.57735);
  float co = cos(angle);
  float si = sin(angle);
  return color * co + cross(axis, color) * si + axis * dot(axis, color) * (1.0 - co);
}

vec3 grade(vec3 c) {
  c += uBrightness;
  float luma = dot(max(c, 0.0), vec3(0.2126, 0.7152, 0.0722));
  c += (1.0 - smoothstep(0.0, 0.45, luma)) * uShadow;
  c += uBlack;
  c += smoothstep(0.55, 1.0, luma) * uHighlight;
  c += smoothstep(0.7, 1.0, luma) * uWhite;
  c = (c - 0.5) * uContrast + 0.5;
  c = max(c, 0.0);
  c = pow(c, vec3(1.0 / max(uGamma, 0.2)));
  c.r += uTemperature * 0.08;
  c.b -= uTemperature * 0.08;
  c.g += uTint * 0.05;
  float gray = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(gray), c, uSaturation);
  float spread = clamp(max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)), 0.0, 1.0);
  float vib = uVibrance * (1.0 - spread);
  gray = dot(max(c, 0.0), vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(gray), max(c, 0.0), 1.0 + vib);
  if (abs(uHue) > 0.001) c = hueRotate(c, uHue);
  return clamp(c, 0.0, 1.0);
}

void main() {
  vec2 ip = gl_FragCoord.xy - uOrigin;
  if (compare > 0.5) {
    float mid = iResolution.x * 0.5;
    if (abs(ip.x - mid) < 1.0) {
      fragColor = vec4(1.0);
      return;
    }
    if (ip.x < mid) {
      vec2 uv = ip / iResolution;
      fragColor = vec4(texture(uSource, uCrop.xy + uv * uCrop.zw).rgb, 1.0);
      return;
    }
  }
  float con;
  FsrRcasCon(con, sharpness);
  vec3 col = grade(FsrRcasF(ip, con));
  if (uClarity > 0.0) {
    vec2 uv = ip / iResolution;
    vec2 texel = 2.5 / iResolution;
    vec3 blur = (
      texture(iChannel0, uv).rgb +
      texture(iChannel0, uv + vec2(texel.x, 0.0)).rgb +
      texture(iChannel0, uv + vec2(-texel.x, 0.0)).rgb +
      texture(iChannel0, uv + vec2(0.0, texel.y)).rgb +
      texture(iChannel0, uv + vec2(0.0, -texel.y)).rgb +
      texture(iChannel0, uv + vec2(texel.x, texel.y)).rgb +
      texture(iChannel0, uv + vec2(-texel.x, texel.y)).rgb +
      texture(iChannel0, uv + vec2(texel.x, -texel.y)).rgb +
      texture(iChannel0, uv + vec2(-texel.x, -texel.y)).rgb
    ) / 9.0;
    vec3 src = texture(iChannel0, uv).rgb;
    vec3 detail = src - blur;
    float detailL = dot(detail, vec3(0.2126, 0.7152, 0.0722));
    col += detailL * uClarity;
    float l = dot(max(col, 0.0), vec3(0.2126, 0.7152, 0.0722));
    if (l > 0.86) {
      float shoulder = 0.86 + 0.14 * (1.0 - exp(-(l - 0.86) * 2.0));
      col *= shoulder / l;
    }
    col = clamp(col, 0.0, 1.0);
  }
  if (uVignette > 0.0) {
    vec2 uv = ip / iResolution;
    float vig = smoothstep(0.35, 0.95, distance(uv, vec2(0.5)) * 1.35);
    col *= 1.0 - vig * uVignette;
  }
  fragColor = vec4(col, 1.0);
}
`;

  const CLEAN = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D iChannel0;
uniform vec2 iResolution;
out vec4 fragColor;

float weight(float d, float near, float far) {
  return 1.0 - smoothstep(near, far, d);
}

vec3 tap(vec2 uv) {
  return texture(iChannel0, uv).rgb;
}

void main() {
  vec2 texel = 1.0 / iResolution;
  vec2 uv = gl_FragCoord.xy * texel;
  vec3 c = tap(uv);
  vec3 acc = c;
  float w = 1.0;

  vec3 n1 = tap(uv + vec2(texel.x, 0.0));
  vec3 n2 = tap(uv + vec2(-texel.x, 0.0));
  vec3 n3 = tap(uv + vec2(0.0, texel.y));
  vec3 n4 = tap(uv + vec2(0.0, -texel.y));
  vec3 n5 = tap(uv + vec2(texel.x, texel.y));
  vec3 n6 = tap(uv + vec2(-texel.x, texel.y));
  vec3 n7 = tap(uv + vec2(texel.x, -texel.y));
  vec3 n8 = tap(uv + vec2(-texel.x, -texel.y));
  float m1 = weight(distance(n1, c), 0.012, 0.05);
  float m2 = weight(distance(n2, c), 0.012, 0.05);
  float m3 = weight(distance(n3, c), 0.012, 0.05);
  float m4 = weight(distance(n4, c), 0.012, 0.05);
  float m5 = weight(distance(n5, c), 0.012, 0.05);
  float m6 = weight(distance(n6, c), 0.012, 0.05);
  float m7 = weight(distance(n7, c), 0.012, 0.05);
  float m8 = weight(distance(n8, c), 0.012, 0.05);
  acc += n1 * m1 + n2 * m2 + n3 * m3 + n4 * m4 + n5 * m5 + n6 * m6 + n7 * m7 + n8 * m8;
  w += m1 + m2 + m3 + m4 + m5 + m6 + m7 + m8;

  vec3 f1 = tap(uv + vec2(5.0 * texel.x, 0.0));
  vec3 f2 = tap(uv + vec2(-5.0 * texel.x, 0.0));
  vec3 f3 = tap(uv + vec2(0.0, 5.0 * texel.y));
  vec3 f4 = tap(uv + vec2(0.0, -5.0 * texel.y));
  vec3 f5 = tap(uv + vec2(7.0 * texel.x, 3.0 * texel.y));
  vec3 f6 = tap(uv + vec2(-7.0 * texel.x, 3.0 * texel.y));
  vec3 f7 = tap(uv + vec2(7.0 * texel.x, -3.0 * texel.y));
  vec3 f8 = tap(uv + vec2(-7.0 * texel.x, -3.0 * texel.y));
  float k1 = weight(distance(f1, c), 0.006, 0.028);
  float k2 = weight(distance(f2, c), 0.006, 0.028);
  float k3 = weight(distance(f3, c), 0.006, 0.028);
  float k4 = weight(distance(f4, c), 0.006, 0.028);
  float k5 = weight(distance(f5, c), 0.006, 0.028);
  float k6 = weight(distance(f6, c), 0.006, 0.028);
  float k7 = weight(distance(f7, c), 0.006, 0.028);
  float k8 = weight(distance(f8, c), 0.006, 0.028);
  acc += f1 * k1 + f2 * k2 + f3 * k3 + f4 * k4 + f5 * k5 + f6 * k6 + f7 * k7 + f8 * k8;
  w += k1 + k2 + k3 + k4 + k5 + k6 + k7 + k8;

  vec3 outc = acc / w;
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(127.1, 311.7))) * 43758.5453) - 0.5;
  fragColor = vec4(clamp(outc + dither / 255.0, 0.0, 1.0), 1.0);
}
`;

  const FXAA = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D iChannel0;
uniform vec2 iResolution;
uniform vec2 uOrigin;
uniform float compare;
out vec4 fragColor;

// Kanten-Glättung nach dem FXAA-Verfahren von Timothy Lottes.
float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec2 ip = gl_FragCoord.xy - uOrigin;
  vec2 texel = 1.0 / iResolution;
  vec2 uv = ip * texel;
  vec3 rgbM = texture(iChannel0, uv).rgb;
  if (compare > 0.5 && ip.x < iResolution.x * 0.5) {
    fragColor = vec4(rgbM, 1.0);
    return;
  }

  vec3 rgbNW = texture(iChannel0, uv + vec2(-texel.x, -texel.y)).rgb;
  vec3 rgbNE = texture(iChannel0, uv + vec2(texel.x, -texel.y)).rgb;
  vec3 rgbSW = texture(iChannel0, uv + vec2(-texel.x, texel.y)).rgb;
  vec3 rgbSE = texture(iChannel0, uv + vec2(texel.x, texel.y)).rgb;
  float lumaNW = luma(rgbNW);
  float lumaNE = luma(rgbNE);
  float lumaSW = luma(rgbSW);
  float lumaSE = luma(rgbSE);
  float lumaM = luma(rgbM);
  float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
  float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
  float range = lumaMax - lumaMin;
  if (range < max(0.0312, lumaMax * 0.125)) {
    fragColor = vec4(rgbM, 1.0);
    return;
  }

  vec2 dir;
  dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
  dir.y = ((lumaNW + lumaSW) - (lumaNE + lumaSE));
  float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-4.0), vec2(4.0)) * texel;

  vec3 rgbA = 0.5 * (
    texture(iChannel0, uv + dir * (1.0 / 3.0 - 0.5)).rgb +
    texture(iChannel0, uv + dir * (2.0 / 3.0 - 0.5)).rgb
  );
  vec3 rgbB = rgbA * 0.5 + 0.25 * (
    texture(iChannel0, uv + dir * -0.5).rgb +
    texture(iChannel0, uv + dir * 0.5).rgb
  );
  float lumaB = luma(rgbB);
  vec3 aa = (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
  fragColor = vec4(mix(rgbM, aa, 0.85), 1.0);
}
`;

  root.XBU_SHADERS = { VERT, EASU, BLIT, RCAS, FXAA, CLEAN };
})(typeof globalThis !== "undefined" ? globalThis : this);
