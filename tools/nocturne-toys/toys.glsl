#version 430
// The toys of the Nocturne sky, one scene each:
//   0  the astronaut   1  the laptop on its asteroid   2  the island   3  a sheet of small things
// One output per light, all in white light: assets/sky.js tints them with the palette.
layout(location = 0) out vec4 oKey;     // big soft light, front left
layout(location = 1) out vec4 oRimA;    // from behind, left
layout(location = 2) out vec4 oRimB;    // from behind, right and below
layout(location = 3) out vec4 oFill;    // open sky
layout(location = 4) out vec4 oGlow;    // light of the laptop's screen
layout(location = 5) out vec4 oAlpha;
layout(location = 6) out vec4 o6; layout(location = 7) out vec4 o7;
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


float tor(vec3 p, float R_, float r) { return length(vec2(length(p.xy) - R_, p.z)) - r; }
vec2 U(vec2 a, float d, float m) { return d < a.x ? vec2(d, m) : a; }
// materials: 1 suit 2 trim lavender 3 pink 4 visor 5 metal 6 blue 7 mint 8 yellow 9 dark 10 rock 11 screen 12 key 13 cream 14 grass 15 earth 16 coin 17 blue voxel 18 pink voxel 19 grey voxel 20 tea 21 white
vec2 man(vec3 p) {
  p.xy = R(.16) * p.xy; p.xz = R(.30) * p.xz; vec2 r = vec2(1e3, 0); float d;
  vec3 h = p - vec3(0, .62, 0);
  // helmet, collar, ears
  d = ell(h, vec3(.66, .62, .62)); vec3 v = h - vec3(0, -.02, .30); float vis = ell(v, vec3(.50, .40, .385)); d = smax(d, -ell(v - vec3(0, 0, .06), vec3(.505, .405, .40)), .05); r = U(r, d, 1.);
  r = U(r, vis + .012, 4.); { vec3 q = v; float e = length(q.xy * vec2(1., 1.25)) - .455; float s = ell(h, vec3(.665, .625, .625)); r = U(r, length(vec2(e, s)) * .8 - .036, 2.); }
  vec3 q = h; q.x = abs(q.x) - .655; r = U(r, cyl(q.yxz, .175, .055, .035), 3.); r = U(r, cyl(q.yxz - vec3(0, .06, 0), .10, .03, .02), 1.);
  r = U(r, cap(h, vec3(.68, .1, 0), vec3(.76, .62, -.03), .017), 5.); r = U(r, length(h - vec3(.765, .66, -.03)) - .052, 8.);
  r = U(r, tor((p - vec3(0, .09, 0)).xzy, .30, .062), 2.);
  // body and pack
  d = ell(p - vec3(0, -.26, 0), vec3(.40, .43, .33)); d = smin(d, ell(p - vec3(0, -.46, .0), vec3(.36, .30, .31)), .1); r = U(r, d, 1.);
  d = box(p - vec3(0, -.16, -.42), vec3(.34, .38, .17), .11); r = U(r, d, 2.); q = p; q.x = abs(q.x) - .19; r = U(r, cap(q, vec3(0, -.42, -.62), vec3(0, .12, -.62), .10), 1.); r = U(r, cyl(q - vec3(0, -.60, -.62), .085, .05, .02), 5.);
  { vec3 b = p - vec3(0, -.52, 0); float e = abs(length(b.xz * vec2(1., 1.13)) - .365); r = U(r, max(e, abs(b.y) - .035) - .02, 2.); r = U(r, box(b - vec3(0, 0, .345), vec3(.07, .05, .03), .02), 8.); }
  // legs, dangling
  for (int i = 0; i < 2; i++) { float s = i == 0 ? -1. : 1.; vec3 a = vec3(s * .17, -.62, .02), k = vec3(s * .25, -.93, i == 0 ? .22 : .12), f = vec3(s * .27, -1.22, i == 0 ? .02 : -.16); d = cap(p, a, k, .165); d = smin(d, cap(p, k, f, .145), .07); r = U(r, d, 1.);
    vec3 m = mix(k, f, .52); vec3 z = normalize(f - k), w = p - m; float al = dot(w, z); r = U(r, length(vec2(max(abs(al) - .022, 0.), length(w - z * al) - .142)) - .024, 2.);
    vec3 b = p - f - vec3(0, -.045, .055); b.yz = R(i == 0 ? .25 : .5) * b.yz; d = box(b, vec3(.155, .10, .215), .095); r = U(r, d, 3.); r = U(r, box(b - vec3(0, -.095, .0), vec3(.158, .028, .222), .026), 21.); }
  // arms come round to the controller
  for (int i = 0; i < 2; i++) { float s = i == 0 ? -1. : 1.; vec3 a = vec3(s * .37, -.08, .02), k = vec3(s * .60, -.36, .22), f = vec3(s * .37, -.35, .53); d = cap(p, a, k, .125); d = smin(d, cap(p, k, f, .112), .06); r = U(r, d, 1.);
    vec3 z = normalize(f - k), w = p - mix(k, f, .60); float al = dot(w, z); r = U(r, length(vec2(max(abs(al) - .02, 0.), length(w - z * al) - .110)) - .023, 2.);
    d = ell(p - f - vec3(-s * .015, 0, .03), vec3(.105, .115, .105)); d = smin(d, cap(p, f + vec3(-s * .05, .06, .03), f + vec3(-s * .11, .085, .085), .042), .04); r = U(r, d, 3.); }
  // the controller
  { vec3 c = p - vec3(0, -.33, .60); c.yz = R(-.55) * c.yz; d = box(c, vec3(.25, .115, .052), .045); vec3 e = c; e.x = abs(e.x); d = smin(d, cap(e, vec3(.235, .0, 0), vec3(.285, -.13, -.01), .078), .06); r = U(r, d, 6.);
    vec3 f = c - vec3(-.17, .015, .062); r = U(r, min(box(f, vec3(.062, .019, .018), .006), box(f, vec3(.019, .062, .018), .006)), 9.); f = c - vec3(.17, .015, .058);
    r = U(r, length((f - vec3(.045, 0, 0)) * vec3(1, 1, .8)) - .022, 3.); r = U(r, length((f + vec3(.045, 0, 0)) * vec3(1, 1, .8)) - .022, 7.); r = U(r, length((f - vec3(0, .045, 0)) * vec3(1, 1, .8)) - .022, 8.); r = U(r, length((f + vec3(0, .045, 0)) * vec3(1, 1, .8)) - .022, 2.);
    r = U(r, min(box(c - vec3(-.035, .0, .052), vec3(.02, .009, .01), .006), box(c - vec3(.035, .0, .052), vec3(.02, .009, .01), .006)), 9.); r = U(r, cyl((c - vec3(-.075, -.075, .06)).xzy, .034, .022, .012), 9.); r = U(r, cyl((c - vec3(.075, -.075, .06)).xzy, .034, .022, .012), 9.); }
  // heart on the sleeve side of the chest
  return r;
}
const float LID = .30;
vec2 desk(vec3 p) {
  vec2 r = vec2(1e3, 0); float d; vec3 q = p - vec3(0, -.72, -.05);
  d = ell(q, vec3(1.55, .66, 1.0)); float n = fbm(p * 1.7 + 3.); d += (n - .5) * .34; d -= .05 * (fbm(p * 5.) - .5);
  for (int i = 0; i < 9; i++) { float f = float(i); vec3 c = normalize(vec3(h1(f) * 2. - 1., -.55 * h1(f + 5.) + .12, h1(f + 9.) * .9 + .35)) * vec3(1.5, .62, .97); float R0 = .10 + .13 * h1(f + 3.), l = length(q - c); d = smax(d, -(l - R0), .045); d -= .028 * smoothstep(.07, .0, abs(l - R0 * 1.12)); }
  d = smax(d, p.y + .22 + .02 * (n - .5), .10); r = U(r, d * .62, 10.);
  vec3 c = p - vec3(-.06, -.185, .12); c.xz = R(-.16) * c.xz;
  d = box(c, vec3(.72, .030, .47), .026); r = U(r, d, 13.);
  if (abs(c.y) < .15) { vec3 k = c - vec3(0, .032, -.075); vec2 g = vec2(.0985, .098); vec2 id = clamp(floor(k.xz / g + .5), vec2(-6, -2), vec2(6, 2)); vec2 o = k.xz - id * g; float w = .041; if (id.y > 1.5 && abs(id.x) < 2.5) { o.x = k.x; w = .235; } r = U(r, box(vec3(o.x, k.y, o.y), vec3(w, .017, .041), .012), id.x > 5.5 && id.y < -1.5 ? 3. : 12.); r = U(r, box(c - vec3(0, .026, .315), vec3(.19, .008, .105), .006), 2.); }
  vec3 s = c - vec3(0, .035, -.45); s.yz = R(-LID) * s.yz; s.y -= .47; d = box(s, vec3(.72, .465, .024), .022); r = U(r, d, 13.); r = U(r, box(s - vec3(0, .012, .022), vec3(.665, .405, .006), .004), 11.); r = U(r, cap(c, vec3(-.6, .035, -.455), vec3(.6, .035, -.455), .028), 2.);
  // a mug
  vec3 m = p - vec3(1.02, -.05, .30); float mr = length(m.xz); d = max(abs(mr - .125) - .013, abs(m.y) - .145) - .006; d = min(d, cyl(m + vec3(0, .13, 0), .125, .015, .01)); vec3 hq = m - vec3(.14, .0, 0); d = min(d, max(length(vec2(length(hq.xy * vec2(1., .85)) - .075, hq.z)) - .02, .125 - mr)); r = U(r, d * .9, 3.); r = U(r, cyl(m - vec3(0, .09, 0), .116, .012, .002), 20.);
  // glow stones round the edge
  for (int i = 0; i < 5; i++) { float f = float(i); vec3 b = p - vec3(-1.08 + .09 * f + (i > 2 ? 1.95 : 0.), -.20 + .02 * h1(f), .22 + .22 * h1(f + 2.)); b.xz = R(f * 1.7) * b.xz; b.xy = R((h1(f + 4.) - .5) * .7) * b.xy; float H = .10 + .12 * h1(f + 7.); vec3 a = abs(b); d = max(max(a.x * .866 + a.z * .5, a.z) - .042, (a.x * .866 + a.z * .5) * .75 + b.y * .55 - H * .55); d = max(d, -b.y - .10); r = U(r, d * .85, i % 2 == 0 ? 6. : 2.); }
  return r;
}
float vox(vec3 p, float w) { return box(p, vec3(w * .485), w * .09); }
vec2 isle(vec3 p) {     // blocks of .16
  const float w = .16; vec2 r = vec2(w * .9, 0); float b = box(p - vec3(0, -.25, 0), vec3(1.55, .62, .45), 0.); if (b > .12) return vec2(b, 15.);
  vec3 g = floor(p / w), best = vec3(0);
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) for (int k = -1; k < 2; k++) { vec3 c = g + vec3(i, j, k); if (abs(c.x + .5) > 9. || c.z < -2. || c.z > 1. || c.y > -1. + .5) { if (c.y != 0. || abs(c.x + .5) > 9. || c.z < -2. || c.z > 1. || h2(c.xz + 7.) < .86) continue; }
    float depth = 3.6 * (1. - pow(abs(c.x + .5) / 9.2, 2.)) + 1.3 * h2(c.xz) - .5 * abs(c.z + .5); if (c.y < -1. - max(depth, .0)) continue;
    float m = c.y >= -1. ? 14. : h3(c + 3.) > .93 ? 8. : h3(c + 9.) > .5 ? 15. : 15.5; if (c.y == 0.) m = h2(c.xz + 2.) > .5 ? 18. : 8.; vec3 q = p - (c + .5) * w; float sz = c.y == 0. ? w * .62 : w; if (c.y == 0.) q.y += w * .19; r = U(r, vox(q, sz), m); }
  return r;
}
// small things, drawn as rows of bits
int bitsAt(int k, int y) {
  if (k == 0) { int a[9] = int[9](0x108, 0x090, 0x1F8, 0x36C, 0x7FE, 0x7FE, 0x5FA, 0x50A, 0x090); return y < 9 ? a[8 - y] : 0; }
  if (k == 1) { int a[9] = int[9](0x108, 0x492, 0x5FA, 0x76E, 0x7FE, 0x3FC, 0x1F8, 0x108, 0x204); return y < 9 ? a[8 - y] : 0; }
  if (k == 2) { int a[9] = int[9](0x000, 0x1DC, 0x3FE, 0x3FE, 0x3FE, 0x1FC, 0x0F8, 0x070, 0x020); return y < 9 ? a[8 - y] : 0; }
  if (k == 3) { int a[9] = int[9](0x020, 0x070, 0x070, 0x3FE, 0x1FC, 0x0F8, 0x1FC, 0x18C, 0x104); return y < 9 ? a[8 - y] : 0; }
  int a[9] = int[9](0x070, 0x0F8, 0x1FC, 0x1FC, 0x1FC, 0x1FC, 0x1FC, 0x0F8, 0x070); return y < 9 ? a[8 - y] : 0; }
vec2 bits(vec3 p, int k, float ang) {
  p.xz = R(ang) * p.xz; const float w = .15; vec2 r = vec2(w * .9, 0); float b = box(p, vec3(.95, .80, .20), 0.); if (b > .15) return vec2(b, 9.);
  vec3 q = p / w + vec3(6., 4.5, 0.); if (k >= 2 ) q.x += 0.; vec2 g = floor(q.xy);
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 c = g + vec2(i, j); if (c.x < 0. || c.x > 11. || c.y < 0. || c.y > 8.) continue; int row = bitsAt(k, int(c.y)); if (((row >> int(11. - c.x)) & 1) == 0) continue; float m = k < 2 ? 17. : k == 2 ? 18. : k == 3 ? 8. : 16.; bool inner = k == 4 && c.x > 4.5 && c.x < 6.5 && c.y > 2. && c.y < 6.; float z = k == 4 ? .8 : 1.15; if (inner) z = .5; vec3 o = vec3(q.xy - c - .5, q.z); float d = box(o, vec3(.49, .49, z), .10) * w; r = U(r, d, inner ? 8. : m); }
  return r;
}
int cellK; float cellA;
vec2 map(vec3 p) { return scene == 0 ? man(p) : scene == 1 ? desk(p) : scene == 2 ? isle(p) : bits(p, cellK, cellA); }
vec3 nrm(vec3 p) { vec2 e = vec2(.0007, -.0007); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
bool march(vec3 o, vec3 d, float far, out float t, out float m) { t = .002; m = 0.; for (int i = 0; i < 240; i++) { vec2 h = map(o + d * t); if (h.x < .0002 + .00005 * t) { m = h.y; return true; } t += h.x * .92; if (t > far) return false; } return false; }
vec3 col(float m, vec3 p, inout vec3 n, out float r, out float f) {
  r = .42; f = .045; vec3 c = vec3(.8), b = vec3(0);
  const vec3 LAV = vec3(.52, .40, .84), PNK = vec3(.93, .42, .62), BLU = vec3(.40, .68, .95), MNT = vec3(.42, .86, .66), YEL = vec3(.98, .76, .34);
  if (m < 1.5) { c = vec3(.86, .83, .90); r = .5; b = (vec3(vn(p * 7.), vn(p * 7. + 5.), vn(p * 7. + 9.)) - .5) * .16; } else if (m < 2.5) { c = LAV; r = .36; } else if (m < 3.5) { c = PNK; r = .34; } else if (m < 4.5) { c = vec3(.012, .010, .028); r = .06; f = .07; } else if (m < 5.5) { c = vec3(.75); r = .25; f = .7; } else if (m < 6.5) { c = BLU; r = .3; } else if (m < 7.5) { c = MNT; r = .3; } else if (m < 8.5) { c = YEL; r = .3; } else if (m < 9.5) { c = vec3(.05, .04, .08); r = .35; }
  else if (m < 10.5) { float g = fbm(p * 6.); c = mix(vec3(.18, .13, .27), vec3(.42, .33, .54), g * 1.2 - .1); r = .85; b = (vec3(vn(p * 30.), vn(p * 30. + 5.), vn(p * 30. + 9.)) - .5) * .35; } else if (m < 11.5) { c = vec3(.012, .012, .024); r = .12; } else if (m < 12.5) { c = vec3(.60, .50, .82); r = .45; } else if (m < 13.5) { c = vec3(.88, .84, .93); r = .28; } else if (m < 14.5) { c = MNT * (.88 + .24 * h3(floor(p / .16))); r = .6; } else if (m < 15.2) { c = vec3(.50, .30, .46) * (.85 + .3 * h3(floor(p / .16))); r = .7; } else if (m < 15.8) { c = vec3(.38, .24, .46) * (.85 + .3 * h3(floor(p / .16))); r = .7; }
  else if (m < 16.5) { c = vec3(1., .68, .16); r = .22; f = .06; } else if (m < 17.5) { c = BLU; r = .3; } else if (m < 18.5) { c = PNK; r = .28; } else if (m < 19.5) c = vec3(.3); else if (m < 20.5) { c = vec3(.10, .04, .03); r = .05; } else c = vec3(.92);
  n = normalize(n + b); return c;
}
vec3 basis(vec3 n, vec3 v) { float s = n.z < 0. ? -1. : 1., a = -1. / (s + n.z), b = n.x * n.y * a; return v.x * vec3(1. + s * n.x * n.x * a, s * b, -s * n.x) + v.y * vec3(b, s + n.y * n.y * a, -n.y) + v.z * n; }
struct Cam { vec3 o, a; float h; };
Cam cam() { if (scene == 0) return Cam(vec3(0, .0, 9.), vec3(-.02, -.11, 0), 1.60 / 9.); if (scene == 1) return Cam(vec3(.0, 1.9, 8.), vec3(0, -.30, 0), 1.20 / 8.2); if (scene == 2) return Cam(vec3(0, 1.3, 8.), vec3(0, -.27, 0), .74 / 8.1); return Cam(vec3(0, .55, 8.), vec3(0), 1.03 / 8.); }
vec4 light(int i) { return i == 0 ? vec4(-3.4, 4.2, 5., 1.5) : i == 1 ? vec4(-4.4, 1.4, -3.4, 1.1) : vec4(4.4, -1.0, -2.6, 1.2); }
float ball(vec3 o, vec3 d, vec4 s, float t) { vec3 q = o - s.xyz; float b = dot(q, d), c = dot(q, q) - s.w * s.w, D = b * b - c; return D > 0. && b < 0. && -b - sqrt(D) < t ? 1. : 0.; }
void main() {
  st = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 64939u + uint(seed) * 347087u; rnd(); st ^= uint(seed) * 2654435761u; rnd();
  vec2 f = gl_FragCoord.xy, sz = size; if (scene == 3) { sz = size / vec2(8, 2); vec2 c = floor(f / sz); f -= c * sz; int i = int(c.x) ; if (c.y > .5) { cellK = 4; cellA = c.x * PI / 8.; } else { cellK = i < 4 ? i : i - 4; cellA = i < 4 ? .32 : -.32; } }
  Cam c = cam(); vec3 fw = normalize(c.a - c.o), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  vec2 j = vec2(rnd() + rnd(), rnd() + rnd()) - 1., uv = (f + j * .75 - sz * .5) / (sz.y * .5); vec3 o = c.o, d = normalize(fw + (rt * uv.x + up * uv.y) * c.h), T = vec3(1), A[5]; for (int i = 0; i < 5; i++) A[i] = vec3(0); bool spec = false; float al = 0.;
  for (int b = 0; b < 4; b++) {
    float t, m; bool hit = march(o, d, 16., t, m); if (!hit) t = 1e3;
    if (spec) for (int i = 0; i < 3; i++) A[i] += T * ball(o, d, light(i), t) * (i == 0 ? 2.2 : 3.);
    if (!hit) { if (spec) A[3] += T * (.25 + .5 * smoothstep(-.4, .9, d.y)); break; }
    vec3 p = o + d * t, n = nrm(p); if (dot(n, d) > 0.) n = -n; vec3 g = n; float r, F0; vec3 C = col(m, p, n, r, F0); if (dot(n, d) > -.02) n = normalize(n - d * (dot(n, d) + .05)); if (b == 0) al = 1.;
    if (m == 11.) { if (b > 0) { A[4] += T * .9; break; } }
    p += g * .0015; float F = F0 + (1. - F0) * pow(1. - max(dot(-d, n), 0.), 5.) * (1. - r * .7), P = clamp(F * 1.5, .12, .85);
    if (rnd() < P) { float a = r * r, u = rnd(), co = sqrt((1. - u) / (1. + (a * a - 1.) * u)), s = sqrt(1. - co * co), q = 2. * PI * rnd(); d = reflect(d, basis(n, vec3(s * cos(q), s * sin(q), co))); if (dot(d, g) <= 0.) break; T *= (F0 > .3 ? C * F / F0 * .8 : vec3(F)) / P; spec = true; }
    else { T *= C * (1. - F) / (1. - P); spec = false; float tt, mm;
      for (int i = 0; i < 3; i++) { vec4 L = light(i); vec3 l = L.xyz + normalize(vec3(rnd(), rnd(), rnd()) - .5) * L.w * sqrt(rnd()) - p; float q = dot(l, l), co = dot(n, l) / sqrt(q); if (co > 0. && dot(g, l) > 0. && !march(p, l / sqrt(q), sqrt(q), tt, mm)) A[i] += T * co / q * (i == 0 ? 34. : 30.); }
      float u = rnd(), q = 2. * PI * rnd(); d = basis(n, vec3(sqrt(u) * cos(q), sqrt(u) * sin(q), sqrt(1. - u))); if (dot(d, g) <= 0.) break; if (!march(p, d, 7., tt, mm)) A[3] += T * (.35 + .65 * smoothstep(-.7, .9, d.y)); }
    o = p; if (max(T.x, max(T.y, T.z)) < .01) break;
  }
  for (int i = 0; i < 5; i++) { if (any(isnan(A[i])) || any(isinf(A[i]))) A[i] = vec3(0); A[i] = min(A[i], vec3(2.5)); }
  oKey = vec4(A[0], 1); oRimA = vec4(A[1], 1); oRimB = vec4(A[2], 1); oFill = vec4(A[3], 1); oGlow = vec4(A[4], 1); oAlpha = vec4(vec3(al), 1); o6 = o7 = vec4(0);
}
