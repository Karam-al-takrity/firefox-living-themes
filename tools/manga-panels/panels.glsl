#version 430
// The modelled panels of the Manga page, one scene each:
//   0  a rooftop in the 20th ward   1  the chair   2  the mask and a cup of coffee
// Everything is grey: assets/page.js turns it into ink and screentone.
layout(location = 0) out vec4 oKey;     // the main light
layout(location = 1) out vec4 oFill;    // everything else
layout(location = 2) out vec4 oWin;     // r: a number per lit window, g: how much of the pixel is window, b: sky
layout(location = 3) out vec4 oNormal;  // for the outlines
layout(location = 4) out vec4 oDepth;   // r: 1 / distance, g: a number per material
layout(location = 5) out vec4 o5; layout(location = 6) out vec4 o6; layout(location = 7) out vec4 o7;
uniform vec2 size; uniform int seed, scene;
const float PI = 3.14159265;
uint st;
float rnd() { st = st * 747796405u + 2891336453u; uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.; }
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
mat2 R(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float box2(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float cyl(vec3 p, float r, float h, float e) { return box2(vec2(length(p.xz), p.y), vec2(r, h), e); }
float cap(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
float ell(vec3 p, vec3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.) / k1; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }


vec2 U(vec2 a, float d, float m) { return d < a.x ? vec2(d, m) : a; }
float tor(vec3 p, float R_, float r) { return length(vec2(length(p.xy) - R_, p.z)) - r; }
float chain(vec3 p, vec3 a, vec3 b, float sag) {      // links along a hanging line
  vec3 ab = b - a; float L = length(ab), t = clamp(dot(p - a, ab) / dot(ab, ab), 0., 1.), n = floor(L / .085), k = clamp(floor(t * n), 0., n - 1.); float d = 1e3;
  for (float i = -1.; i < 2.; i++) { float c = (clamp(k + i, 0., n - 1.) + .5) / n; vec3 o = a + ab * c - vec3(0, sag * 4. * c * (1. - c), 0), q = p - o; vec3 z = normalize(ab - vec3(0, sag * 4. * (1. - 2. * c), 0)), x = normalize(cross(z, vec3(.3, .1, 1.))), y = cross(z, x);
    q = vec3(dot(q, x), dot(q, z), dot(q, y)); if (mod(k + i, 2.) > .5) q = q.zyx; q.y -= clamp(q.y, -.026, .026); d = min(d, tor(q, .03, .0095)); }
  return d; }

// ------------------------------------------------ 0: the rooftop
const vec3 GUY = vec3(.35, .62, 3.2);
float person(vec3 p) {         // seen from behind, standing on the parapet, coat in the wind
  p -= GUY; p.x += .02 * p.y; float d;
  float w = .035 * sin(p.y * 7. + 1.) + .06 * smoothstep(1.05, .3, p.y);
  vec3 q = p; q.x += w * .7; float hem = .36 + .05 * sin(q.x * 16. + .5) + .03 * sin(q.x * 37.);
  float rr = mix(.155, .285, smoothstep(1.25, .35, q.y)); d = ell(q - vec3(0, 1.2, 0), vec3(.215, .19, .125));
  float coat = max(length(q.xz * vec2(1., 1.55)) - rr - .016 * sin(atan(q.z, q.x) * 9.) * smoothstep(1.1, .4, q.y), max(q.y - 1.24, hem - q.y)) * .7;
  d = smin(d, coat, .09);
  for (int i = 0; i < 2; i++) { float s = i == 0 ? -1. : 1.;
    d = smin(d, cap(p, vec3(s * .19, 1.25, 0), vec3(s * .29, .98, .02), .062), .06); d = smin(d, cap(p, vec3(s * .29, .98, .02), vec3(s * .31, .7, -.03), .05), .04); d = min(d, ell(p - vec3(s * .315, .63, -.04), vec3(.035, .06, .045)));
    d = min(d, cap(p, vec3(s * .09, .6, 0), vec3(s * .12, .08, .01), .06)); d = min(d, box(p - vec3(s * .125, .035, -.02), vec3(.052, .035, .11), .025)); }
  d = smin(d, cap(p, vec3(0, 1.3, 0), vec3(0, 1.45, 0), .055), .04);
  vec3 h = p - vec3(0, 1.57, -.005); float hd = ell(h, vec3(.118, .145, .135));
  for (int i = 0; i < 22; i++) { float f = float(i), a = f * 2.4, e = 1.15 - 1.75 * f / 22.; vec3 dir = normalize(vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e))); vec3 tip = dir * (.185 + .05 * h1(f)) + vec3(.045, -.035, 0); float t = clamp(dot(h - dir * .06, tip - dir * .06) / dot(tip - dir * .06, tip - dir * .06), 0., 1.); hd = smin(hd, length(h - mix(dir * .06, tip, t)) - .058 * (1. - t * .93), .012); }
  return min(d, hd);
}
vec4 cell(vec3 p, out vec3 q, out float H) { vec2 g = vec2(3.4, 3.6), id = floor(p.xz / g); vec2 r = vec2(h2(id + 3.1), h2(id + 8.7)); float back = smoothstep(-6., -40., id.y * g.y);
  H = mix(-9., -1.2, h2(id + 1.3)) + back * 5.5 * pow(h2(id + 5.9), 2.2) + (h2(id + 17.) > .9 ? 3.2 * back : 0.); vec2 hs = vec2(1.0 + .5 * r.x, 1.0 + .5 * r.y); q = vec3(p.x - (id.x + .5) * g.x + (r.y - .5) * .5, p.y - H, p.z - (id.y + .5) * g.y); return vec4(id, hs); }
vec2 city(vec3 p) {
  vec2 r = vec2(1e3, 0);
  if (p.z < .9) { vec3 q; float H; vec4 c = cell(p, q, H); float d = box(q + vec3(0, 15, 0), vec3(c.z, 15., c.w), .0);
    float cr = min(1.7 - abs(p.x / 3.4 - floor(p.x / 3.4) - .5) * 3.4, 1.8 - abs(p.z / 3.6 - floor(p.z / 3.6) - .5) * 3.6) + .12;
    d = min(d, box(q - vec3(0, .06, 0), vec3(c.z + .04, .09, c.w + .04), .01)); float k = h2(c.xy + 31.);
    d = min(d, box(q - vec3(c.z * .3, .25, 0), vec3(.35, .28, .3), .01)); if (k > .55) { vec3 t = q - vec3(-c.z * .4, .62, .1); d = min(d, cyl(t, .24, .3, .02)); d = min(d, max(length(t.xz) - .26 + (t.y - .3) * 1.1, abs(t.y - .38) - .1) * .7); for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) d = min(d, box(t - vec3(float(i) * .3 - .15, -.45, float(j) * .3 - .15), vec3(.018, .2, .018), 0.)); }
    if (k < .3) d = min(d, cap(q, vec3(-.2, 0, .2), vec3(-.2, 1.1 + k * 3., .2), .014));
    r = U(r, min(d, max(cr, .06)) , min(d, max(cr, .06)) == d ? 1. : 9.); }
  // our own roof
  float d = box(p - vec3(0, -.62, 5.4), vec3(7., .62, 2.5), .01); r = U(r, d, 2.);
  d = box(p - vec3(0, .28, 3.15), vec3(7., .3, .15), .012); d = min(d, box(p - vec3(0, .585, 3.15), vec3(7., .035, .2), .01)); r = U(r, d, 3.);
  if (p.x < -.9) { vec3 q = p - vec3(-2.65, 1.55, 4.1); d = cyl(q, .62, .62, .02); float a = atan(q.z, q.x); d += .012 * sin(a * 26.) * step(abs(q.y), .6); d = min(d, max(length(q.xz) - .68 + (q.y - .62) * 1.7, abs(q.y - .8) - .19) * .55); for (int i = 0; i < 3; i++) d = min(d, max(abs(length(q.xz) - .628) - .014, abs(q.y - .4 * float(i - 1)) - .024));
    for (int i = 0; i < 4; i++) { vec2 s = vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.) * .43; d = min(d, box(q - vec3(s.x, -1.12, s.y), vec3(.035, .5, .035), .0)); } d = min(d, box(q - vec3(0, -.66, 0), vec3(.62, .035, .62), .0)); d = min(d, cap(q, vec3(-.43, -1.5, .43), vec3(.43, -.75, .43), .016)); d = min(d, cap(q, vec3(.43, -1.5, .43), vec3(-.43, -.75, .43), .016)); d = min(d, cap(q, vec3(.55, .4, .42), vec3(.72, -1.6, .5), .035)); r = U(r, d, 4.); }
  if (p.x > 1.2) { vec3 q = p - vec3(2.35, .3, 4.); d = box(q, vec3(.42, .3, .24), .02); d = max(d, -max(length(q.xy) - .22, .18 - q.z)); for (int i = 0; i < 5; i++) d = min(d, tor(q - vec3(0, 0, .235), .04 + .042 * float(i), .005)); q.x -= .98; d = min(d, box(q, vec3(.42, .3, .24), .02)); for (int i = 0; i < 5; i++) d = min(d, tor(q - vec3(0, 0, .245), .04 + .042 * float(i), .005)); d = min(d, cap(p, vec3(3.35, 0, 3.6), vec3(3.35, 3.4, 3.6), .022)); for (int i = 0; i < 5; i++) { float w = .5 - .07 * float(i); d = min(d, cap(p, vec3(3.35 - w, 3.2 - .2 * float(i), 3.6), vec3(3.35 + w, 3.2 - .2 * float(i), 3.6), .011)); } r = U(r, d, 5.); }
  for (int i = 0; i < 3; i++) { float f = float(i), t = clamp((p.x + 8.) / 16., 0., 1.); vec3 q = p - vec3(p.x, 3.05 - f * .24 - 1.5 * (4. * t * (1. - t)) * (.5 + .05 * f) + t * .9, 1.6 + f * .25); r = U(r, (length(q.yz) - .011) * .8, 6.); }
  float g = length((p - GUY - vec3(0, .9, 0)) * vec3(1, .5, 1)) - .55; if (g > .1) r = U(r, g, 7.); else r = U(r, person(p) * .8, 7.);
  return r;
}
// ------------------------------------------------ 1: the chair
vec2 chair(vec3 p) {
  vec2 r = vec2(p.y, 1.); r = U(r, p.z + 3.6, 2.); float d; vec3 w = p; p.xz = R(.42) * p.xz;
  float b = box(p - vec3(0, 1., 0), vec3(.75, 1.1, .75), 0.); if (b > .2) return U(r, b, 3.);
  d = box(p - vec3(0, .92, 0), vec3(.44, .045, .42), .025); d = min(d, box(p - vec3(0, 1.62, -.43 - (p.y - 1.6) * .1), vec3(.38, .3, .035), .025)); r = U(r, d, 3.);
  vec3 q = p; q.x = abs(q.x); d = cap(q, vec3(.42, 0, .44), vec3(.42, .92, .4), .03); d = min(d, cap(q, vec3(.42, 0, -.5), vec3(.42, .95, -.38), .03)); d = min(d, cap(q, vec3(.42, .92, -.38), vec3(.42, 2.02, -.5), .03)); d = min(d, cap(p, vec3(-.42, 2.02, -.5), vec3(.42, 2.02, -.5), .03));
  d = min(d, cap(q, vec3(.42, .3, .42), vec3(.42, .3, -.46), .02)); d = min(d, cap(p, vec3(-.42, .3, .42), vec3(.42, .3, .42), .02)); d = min(d, cap(q, vec3(.45, 1.36, -.42), vec3(.47, 1.36, .4), .032)); d = min(d, cap(q, vec3(.47, 1.36, .4), vec3(.42, .92, .4), .026)); r = U(r, d, 4.);
  d = box(q - vec3(.462, 1.4, .02), vec3(.055, .016, .34), .012); r = U(r, d, 3.);
  // cuffs, straps and what hangs from them
  d = 1e3; for (int i = 0; i < 2; i++) { vec3 s = q - vec3(.47, 1.46, i == 0 ? .26 : -.12); s = s.xyz; d = min(d, max(abs(length(s.xy * vec2(1., .9)) - .088) - .007, abs(s.z) - .035)); } r = U(r, d, 5.);
  vec3 s = q - vec3(.42, .2, .455); r = U(r, max(abs(length(s.xz) - .085) - .008, abs(s.y) - .045), 5.);
  d = chain(p, vec3(.47, 1.36, .3), vec3(.6, .03, .62), -.05); d = min(d, chain(p, vec3(-.47, 1.36, .3), vec3(-.62, .03, .5), -.04)); d = min(d, chain(p, vec3(.6, .03, .62), vec3(.1, .03, .75), 0.)); r = U(r, d * .8, 6.);
  return r;
}
// ------------------------------------------------ 2: the mask
vec3 mk(vec3 p) { p -= vec3(-.36, .8, 0); p.xz = R(-.36) * p.xz; p.yz = R(.2) * p.yz; p.xy = R(.07) * p.xy; return p; }
vec2 mask(vec3 p) {
  vec2 r = vec2(p.y, 1.); vec3 q = mk(p); float b = length(q * vec3(1, .9, 1)) - 1.02;
  if (b > .15) r = U(r, b, 2.); else {
    float x = q.x, y = q.y, jaw = smoothstep(.1, -.8, y); vec3 R0 = vec3(.62 - .17 * jaw * jaw, .84, .66 - .1 * jaw);
    float head = ell(q, R0); head = smin(head, ell(q - vec3(0, -.08, .6), vec3(.1, .2, .15)), .16);        // nose under the leather
    head = smin(head, ell(vec3(abs(x) - .3, y + .02, q.z - .43), vec3(.2, .12, .15)), .16);                    // cheekbones
    head = -smin(-head, ell(q - vec3(.25, .2, .64), vec3(.19, .13, .13)), .09);
    float shell = max(abs(head) - .022, -q.z - .06); shell = max(shell, y - .5 + .1 * x * x + .05 * cos(x * 5.)); 
    // the open eye
    vec2 e = q.xy - vec2(.255, .2); e = R(-.16) * e; float eye = length(e * vec2(1., 1.55)) - .165; shell = q.z > 0. ? smax(shell, -eye, .02) : shell;
    // the grin
    float my = y + .36 - .42 * x * x, mw = smoothstep(.54, .3, abs(x)); float mo = max(abs(my) - .155 * mw, abs(x) - .53); if (q.z > 0.) shell = smax(shell, -mo, .02);
    r = U(r, shell * .75, 2.);
    if (q.z > 0.) { float rim = length(vec2(eye, head - .025)) - .016; rim = min(rim, length(vec2(max(abs(my) - .155 * mw, abs(x) - .53) * .8, head - .03)) - .024); r = U(r, rim * .7, 3.); }
    float a = atan(x, q.z * .95), pit = .118, k = clamp(floor(a / pit + .5), -5., 5.), sz = mix(1., .72, abs(k) / 5.); float ta = (a - k * pit) * .58;
    float gum = max(abs(head + .062) - .035, max(abs(my) - .17, max(abs(x) - .53, -q.z))); r = U(r, gum * .7, 4.);
    vec3 tt = vec3(ta, abs(my) - .069 * sz - .004, head + .022); float tooth = box(tt, vec3(.0315 * mix(1., .86, tt.y * 6. + .4), .066 * sz, .034), .02); tooth = max(tooth, -q.z); r = U(r, tooth * .7, 5.);
    // the patch over the other eye, stitched on, and its strap
    vec3 pq = q - vec3(-.27, .19, 0); float pd = length(pq.xy * vec2(1., 1.1)) - .195; float patch_ = max(abs(head - .035) - .02, pd); if (q.z > 0.) { r = U(r, smax(patch_, pd, .02) * .75, 6.); vec2 u = pq.xy * vec2(1., 1.1); float an = atan(u.y, u.x), st_ = (fract(an * 14. / (2. * PI) * 1.) - .5) * .085; r = U(r, length(vec3(length(u) - .168, st_ * .55, head - .056)) - .0105, 5.); }
    float str = max(abs(head - .03) - .012, abs(y - .245 - .12 * x) - .04); str = max(str, .15 - abs(x + .27)); str = max(str, abs(atan(x, q.z)) - 1.75); r = U(r, str * .75, 6.);
    for (int i = 0; i < 2; i++) { float s = i == 0 ? -1. : 1.; vec3 o = q - vec3(s * .425, -.5, .27); r = U(r, length(o) - .052, 7.); o = q - vec3(s * .6, .12 + .1 * s * -.6, .2); r = U(r, length(o) - .03, 7.); }
    float zip = max(abs(x) - .02, abs(head - .024) - .012); zip = max(zip, abs(y + .68) - .12); r = U(r, max(zip, -q.z) * .7, 7.);
  }
  // coffee
  vec3 c = p - vec3(.98, 0, .5); float cr = length(c.xz); r = U(r, box2(vec2(cr, c.y - .03 - smoothstep(.18, .46, cr) * .05), vec2(.43, .012), .01), 8.);
  float pr = .19 + .12 * smoothstep(.04, .24, c.y); float cup = max(abs(cr - pr) - .011, abs(c.y - .225) - .175) * .8; cup = min(cup, cyl(c - vec3(0, .06, 0), .19, .02, .01)); vec3 hq = c; hq.xz = R(.5) * hq.xz; hq -= vec3(.36, .25, 0); hq.x *= .85; cup = min(cup, max(length(vec2(length(hq.xy) - .095, hq.z)) - .02, .3 - cr)); r = U(r, cup, 8.); r = U(r, cyl(c - vec3(0, .2, 0), pr - .014, .135, .004), 9.);
  c.xz = R(-.7) * c.xz; r = U(r, min(ell(c - vec3(.0, .1, .36), vec3(.075, .014, .05)), cap(c, vec3(.06, .1, .36), vec3(.34, .105, .36), .011)), 7.);
  return r;
}
vec2 map(vec3 p) { return scene == 0 ? city(p) : scene == 1 ? chair(p) : mask(p); }
vec3 nrm(vec3 p) { float s = scene == 0 && p.z < .5 ? .004 : .0005; vec2 e = vec2(s, -s); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
float FAR;
bool march(vec3 o, vec3 d, float far, out float t, out float m) { t = .002; m = 0.; for (int i = 0; i < 260; i++) { vec3 p = o + d * t; if (scene == 0 && (p.y > 9. && d.y > 0.)) return false; vec2 h = map(p); if (h.x < .0002 + .00012 * t) { m = h.y; return m < 8.5 || scene != 0; } t += h.x * .9; if (t > far) return false; } return false; }
// albedo, shine; window number
float win(vec3 p, vec3 n, out float id) { vec3 q; float H; vec4 c = cell(p, q, H); id = 0.; if (abs(n.y) > .5 || q.y > -.1) return 0.; float u = abs(n.x) > .5 ? q.z : q.x; vec2 g = vec2(.36, .44), k = floor(vec2(u, q.y) / g), f = fract(vec2(u, q.y) / g); id = .02 + .96 * h2(k + c.xy * 13. + abs(n.x) * 5.); if (h2(c.xy + 77.) > .72) { f.x = .5; k.x = 0.; id = .02 + .96 * h2(k + c.xy * 7.); } return step(abs(f.x - .5), .31) * step(abs(f.y - .5), .27); }
vec2 mat(float m, vec3 p, inout vec3 n, out float rough) {
  rough = .6; float a = .5, f = .04; vec3 b = vec3(0);
  if (scene == 0) { if (m < 1.5) { float id; a = win(p, n, id) > .5 ? .12 : mix(.3, .62, h2(floor(p.xz / vec2(3.4, 3.6)) + 41.)); rough = .5; } else if (m < 2.5) { a = .34 * (.7 + .6 * fbm(p * 3.)); rough = mix(.05, .5, smoothstep(.4, .55, fbm(p * vec3(1.1, 1, 1.6) + 2.))); f = .06; } else if (m < 3.5) { a = .5 * (.7 + .5 * fbm(p * 5.)); } else if (m < 4.5) a = .42; else if (m < 5.5) a = .5; else if (m < 6.5) a = .02; else a = .02; }
  else if (scene == 1) { if (m < 1.5) { vec2 k = floor(p.xz / .56 + .5), e = abs(fract(p.xz / .56 + .5) - .5); a = mod(k.x + k.y, 2.) < .5 ? .84 : .035; if (max(e.x, e.y) > .488) a = .1; a *= 1. - .35 * smoothstep(.5, .75, fbm(p * 3.2)); rough = .16 + .3 * vn(p * 5.); f = .06; b.xz = vec2(vn(p * 9.) - .5, vn(p * 9. + 4.) - .5) * .02; } else if (m < 2.5) { a = .2; } else if (m < 3.5) { a = .2 * (.6 + .8 * fbm(p * 7.)); rough = .3; } else if (m < 4.5) { a = .7; f = .6; rough = .22; } else if (m < 5.5) { a = .1; rough = .4; } else { a = .7; f = .7; rough = .25; } }
  else { if (m < 1.5) { float g = fbm(vec3(p.x * 1.1, 1., p.z * 17.)); a = .1 + .2 * g; rough = .17 + .1 * g; f = .05; b.z = (g - .5) * .03; } else if (m < 2.5) { a = .045; rough = .3; f = .06; b = (vec3(vn(p * 70.), vn(p * 70. + 5.), vn(p * 70. + 9.)) - .5) * .18; } else if (m < 3.5) { a = .03; rough = .25; } else if (m < 4.5) { a = .16; rough = .2; } else if (m < 5.5) { a = .85; rough = .2; f = .06; } else if (m < 6.5) { a = .16; rough = .55; b = vec3(sin(p.x * 260.), sin(p.y * 260.), 0) * .1; } else if (m < 7.5) { a = .85; rough = .2; f = .8; } else if (m < 8.5) { a = .85; rough = .08; f = .05; } else { a = .03; rough = .04; f = .05; } }
  n = normalize(n + b); return vec2(a, f);
}
vec3 basis(vec3 n, vec3 v) { float s = n.z < 0. ? -1. : 1., a = -1. / (s + n.z), b = n.x * n.y * a; return v.x * vec3(1. + s * n.x * n.x * a, s * b, -s * n.x) + v.y * vec3(b, s + n.y * n.y * a, -n.y) + v.z * n; }

struct Cam { vec3 o, a; float h; };
Cam cam() { if (scene == 0) return Cam(vec3(0, 2.0, 10.2), vec3(0, 1.75, 3.2), .345); if (scene == 1) return Cam(vec3(0, 1.75, 6.2), vec3(0, 1.08, 0), .27); return Cam(vec3(.1, 1.25, 5.2), vec3(.14, .72, 0), .2); }
vec4 lightA() { return scene == 1 ? vec4(.15, 6., .5, .22) : vec4(-2.6, 3.4, 2.6, .7); }     // place, radius
vec4 lightB() { return scene == 1 ? vec4(-4.5, 2.6, 3.4, 1.) : vec4(2.9, 1.7, -1.5, .75); }
const vec3 MOON = normalize(vec3(.5, .52, -.7));
float ball(vec3 o, vec3 d, vec4 s, float t) { vec3 q = o - s.xyz; float b = dot(q, d), c = dot(q, q) - s.w * s.w, D = b * b - c; return D > 0. && b < 0. && -b - sqrt(D) < t ? 1. : 0.; }
float cone(vec3 p) { vec3 l = normalize(p - lightA().xyz); return scene == 1 ? smoothstep(.952, .964, dot(l, normalize(vec3(-.02, -1, -.08)))) : 1.; }
void main() {
  st = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 64939u + uint(seed) * 347087u; rnd(); st ^= uint(seed) * 2654435761u; rnd();
  Cam c = cam(); vec3 fw = normalize(c.a - c.o), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  vec2 j = vec2(rnd() + rnd(), rnd() + rnd()) - 1., uv = (gl_FragCoord.xy + j * .75 - size * .5) / (size.y * .5);
  vec3 o = c.o, d = normalize(fw + (rt * uv.x + up * uv.y) * c.h); float T = 1., A = 0., B = 0.; bool spec = false; float far = scene == 0 ? 90. : 20.;
  vec4 W = vec4(0), N = vec4(0), D = vec4(0);
  for (int b = 0; b < 3; b++) {
    float t, m; bool hit = march(o, d, far, t, m); if (!hit) t = 1e3;
    if (spec && scene != 0) { A += T * ball(o, d, lightA(), t) * (scene == 1 ? 4. : 5.); B += T * ball(o, d, lightB(), t) * 4.; }
    if (!hit) { if (b == 0) W.b = 1.; if (scene == 0) B += b == 0 ? 0. : T * (.35 + .65 * smoothstep(.6, -.1, abs(d.y))) * (spec ? 1. : .0) + (spec ? 0. : 0.); break; }
    vec3 p = o + d * t, n = nrm(p); if (dot(n, d) > 0.) n = -n; vec3 g = n; float r; vec2 M = mat(m, p, n, r); if (dot(n, d) > -.02) n = normalize(n - d * (dot(n, d) + .05));
    if (b == 0) { N = vec4(g * .5 + .5, 1); D = vec4(1. / (1. + t), fract(m * .381), 0, 1); if (scene == 0 && m < 1.5) { float id; float w = win(p, g, id); W.r = id * w; W.g = w; } }
    p += g * .002 * (1. + (scene == 0 ? t * .1 : 0.)); float F = M.y + (1. - M.y) * pow(1. - max(dot(-d, n), 0.), 5.) * (1. - r * .8), P = clamp(F * 1.4, .1, .85); if (M.y > .5) P = .85;
    if (rnd() < P) { float a = r * r, u = rnd(), co = sqrt((1. - u) / (1. + (a * a - 1.) * u)), s = sqrt(1. - co * co), f = 2. * PI * rnd(); d = reflect(d, basis(n, vec3(s * cos(f), s * sin(f), co))); if (dot(d, g) <= 0.) break; T *= (M.y > .5 ? M.x : F) / P; spec = true; if (scene == 0) { float l = dot(d, MOON); float tt, mm; if (l > .9 && !march(p, MOON, 60., tt, mm)) A += T * smoothstep(.9, 1., l) * 3.; } }
    else { T *= M.x * (1. - F) / (1. - P); spec = false; float tt, mm;
      if (scene == 0) { vec3 l = normalize(MOON + (vec3(rnd(), rnd(), rnd()) - .5) * .05); float co = dot(n, l); if (co > 0. && dot(g, l) > 0. && !march(p, l, 60., tt, mm)) A += T * co;
        vec3 q = basis(n, vec3(0, 0, 1)); float u = rnd(), f = 2. * PI * rnd(); q = basis(n, vec3(sqrt(u) * cos(f), sqrt(u) * sin(f), sqrt(1. - u))); if (dot(q, g) > 0. && q.y > -.15 && !march(p, q, 25., tt, mm)) B += T * (.55 + .45 * smoothstep(-.4, .8, q.z)); }
      else for (int i = 0; i < 2; i++) { vec4 L = i == 0 ? lightA() : lightB(); vec3 z = normalize(vec3(rnd(), rnd(), rnd()) - .5) * L.w * sqrt(rnd()), l = L.xyz + z - p; float q = dot(l, l), co = dot(n, l) / sqrt(q); if (co > 0. && dot(g, l) > 0. && !march(p, l / sqrt(q), sqrt(q), tt, mm)) { float e = T * co / q; if (i == 0) A += e * cone(p) * (scene == 1 ? 30. : 14.); else B += e * 10.; } }
      float u = rnd(), f = 2. * PI * rnd(); d = basis(n, vec3(sqrt(u) * cos(f), sqrt(u) * sin(f), sqrt(1. - u))); if (dot(d, g) <= 0.) break; }
    o = p; if (T < .01) break;
  }
  if (isnan(A) || isinf(A)) A = 0.; if (isnan(B) || isinf(B)) B = 0.;
  oKey = vec4(vec3(min(A, 3.)), 1); oFill = vec4(vec3(min(B, 3.)), 1); oWin = W; oNormal = N; oDepth = D; o5 = o6 = o7 = vec4(0);
}
