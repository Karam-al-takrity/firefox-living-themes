#version 430
// The Relics room: every object is a distance function, lit by a path tracer.
// One output per light, so the theme can mix them live.
// x right, y up, z towards the viewer; the wall is z = 0.
layout(location = 0) out vec4 oLamp;    // lantern hanging still
layout(location = 1) out vec4 oLampL;   // lantern swung left
layout(location = 2) out vec4 oLampR;   // lantern swung right
layout(location = 3) out vec4 oMoon;    // moonlight through the window
layout(location = 4) out vec4 oSky;     // glow of the open sky
layout(location = 5) out vec4 oJohn;    // Red John, awake
layout(location = 6) out vec4 oMask;    // r window hole, g floor, b Red John's paint
layout(location = 7) out vec4 oFill;    // a second lamp somewhere behind the viewer, to the left
uniform vec2 size; uniform int seed;

const float PI = 3.14159265, FLOOR = -1.5;
const vec3 CAM = vec3(0, .9, 8.5), AIM = vec3(0, -.12, 0); const float HALF = 2.3;
const vec2 WIN = vec2(0, .4); const float WR = 1.27;
const vec3 JOHN = vec3(-2.27, .62, 0);
const vec3 PIVOT = vec3(2.2, 2.75, .8); const float DROP = 1.72, SWING = .2;
const vec3 LAMP = vec3(.4, .52, .4);
const vec3 MOON = normalize(vec3(.22, .85, -.48));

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

// ---- materials
const int FL = 1, WALL = 2, WOOD = 3, RING = 4, SAYA = 5, HILT = 6, GOLD = 7, CLOTH = 8, STEEL = 9, LEATHER = 10, LACE = 11,
  STRAW = 12, CHINA = 13, TEA = 14, PILLB = 15, WHITE = 16, ICE = 17, TAPE = 18, TABLE = 19, PETAL = 20, IRON = 21;
vec2 U(vec2 a, float d, int m) { return d < a.x ? vec2(d, m) : a; }

// where things stand
const vec3 SW = vec3(-2.0, -.93, .85);                 // sword
const vec3 TB = vec3(2.08, -.866, .8);                   // table top
const vec3 HAT = vec3(3.17, .0, .47);
const vec3 GL = vec3(-3.17, -.08, .3);
const float SK = 1.18, TK = 1.2;
vec3 hatq(vec3 p) { p -= HAT; p.xy = R(-.3) * p.xy; p.yz = R(1.3) * p.yz; return p; }
vec3 tapeq(vec3 p) { p -= TB + vec3(.53, .178, .02); p.xz = R(.32) * p.xz; p.yz = R(.3) * p.yz; return p; }
float bend(float x) { return .075 * (1. - x * x * 1.05); }  // the sword's curve

vec2 map(vec3 p) {
  vec2 r = vec2(p.y - FLOOR, FL);
  float w = length(p.xy - WIN);
  r = U(r, max(abs(p.z + .11) - .11, WR - w), WALL);
  r = U(r, box2(vec2(w - WR - .055, p.z - .0), vec2(.085, .075), .02), RING);
  r = U(r, box2(vec2(w - WR - .155, p.z), vec2(.02, .04), .012), RING);
  float px = abs(p.x) - 3.17;
  r = U(r, box(vec3(px, p.y, p.z - .06), vec3(.135, 5., .13), .025), WOOD);
  r = U(r, box(p - vec3(0, 2.08, .06), vec3(9, .1, .11), .02), WOOD);
  r = U(r, box(p - vec3(0, FLOOR + .06, .02), vec3(9, .07, .04), .012), WOOD);
  float b;
  vec2 all = r; vec3 wp = p; r = vec2(1e3, 0); p = SW + (wp - SW) / SK;
  // sword on its stand
  b = box(p - SW + vec3(0, .2, 0), vec3(1.2, .4, .3), 0.);
  if (b > .15) r = U(r, b, WOOD); else {
    vec3 q = p - SW; q.y -= bend(q.x);
    float body = box2(q.yz, vec2(.038, .024), .02);
    r = U(r, max(body, abs(q.x - .235) - .8), SAYA);
    r = U(r, box(q - vec3(1.03, 0, 0), vec3(.02, .042, .028), .012), GOLD);
    r = U(r, box(q - vec3(-.02, 0, .0), vec3(.03, .036, .034), .012), SAYA);
    r = U(r, max(box2(q.yz, vec2(.036 - .004 * cos(q.x * 9.), .027), .022), abs(q.x + .83) - .245), HILT);
    r = U(r, box(q - vec3(-1.085, 0, 0), vec3(.018, .04, .03), .012), GOLD);
    r = U(r, max(length(vec2(q.y * .92, q.z)) - .088, abs(q.x + .575) - .008) , GOLD);
    r = U(r, box(q - vec3(-.555, 0, 0), vec3(.016, .036, .026), .01), GOLD);
    vec3 s = p - SW; s.x -= .02; float ax = abs(s.x) - .6;
    float up = box(vec3(ax, s.y + .24, s.z), vec3(.035, .26, .03), .012);
    up = smin(up, box(vec3(ax, s.y - .0, s.z - .075), vec3(.03, .05, .014), .01), .02);
    up = min(up, box(vec3(ax, s.y + .068, s.z - .04), vec3(.03, .022, .05), .01));
    up = min(up, box(vec3(s.x, s.y + .455, s.z), vec3(.82, .025, .05), .012));
    up = min(up, box(vec3(ax, s.y + .445, s.z), vec3(.06, .035, .17), .014));
    up = min(up, box(vec3(s.x, s.y + .3, s.z), vec3(.6, .03, .012), .008));
    r = U(r, up, TABLE);
    // the headband, hung over the sword: two tails and a steel plate
    vec3 h = p - SW - vec3(.36, bend(.36), 0);
    float wav = .012 * sin(h.y * 17. + h.x * 9.), lng = h.x < 0. ? .40 : .33;
    float front = box(vec3(h.x - .02 * sin(h.y * 7.), h.y + .12, h.z - .036 - wav * smoothstep(0., -.2, h.y)), vec3(.075, .165, .004), .003);
    float over = max(abs(length(h.yz * vec2(.7, 1.)) - .035) - .004, max(abs(h.x) - .075, -h.y));
    r = U(r, min(front, over) * .8, CLOTH);
    r = U(r, box(h - vec3(0, -.09, .05), vec3(.088, .048, .005), .004), STEEL);
  }
  r.x *= SK; if (r.x < all.x) all = r; r = vec2(1e3, 0); p = TB + (wp - TB) / TK;
  // table
  b = box(p - TB - vec3(0, -.05, 0), vec3(.98, .62, .4), 0.);
  if (b > .15) r = U(r, b, WOOD); else {
    vec3 q = p - TB;
    r = U(r, box(q + vec3(0, .035, 0), vec3(.9, .035, .33), .014), TABLE);
    r = U(r, box(vec3(abs(q.x) - .74, q.y + .29, q.z), vec3(.035, .24, .26), .012), TABLE);
    r = U(r, box(q + vec3(0, .33, 0), vec3(.72, .025, .03), .008), TABLE);
    // tea
    vec3 c = q - vec3(-.52, 0, .04); float cr = length(c.xz);
    r = U(r, smax(box2(vec2(cr, c.y - .016 - smoothstep(.09, .25, cr) * .028), vec2(.235, .006), .005), -1., .01), CHINA);
    float pr = .095 + .07 * smoothstep(.02, .15, c.y) + .012 * smoothstep(.12, .21, c.y);
    float cup = max(abs(cr - pr) - .006, abs(c.y - .118) - .092) * .8;
    cup = min(cup, cyl(c - vec3(0, .032, 0), .095, .01, .005));
    vec3 hq = c - vec3(.2, .125, 0); hq.x *= .85;
    cup = min(cup, max(length(vec2(length(hq.xy) - .052, hq.z)) - .0115, .165 - cr));
    r = U(r, cup, CHINA);
    r = U(r, cyl(c - vec3(0, .1, 0), pr - .008, .078, .002), TEA);
    // pills
    vec3 m = q - vec3(-.08, 0, -.02);
    r = U(r, cyl(m - vec3(0, .125, 0), .088, .122, .014), PILLB);
    float th = atan(m.z, m.x);
    r = U(r, cyl(m - vec3(0, .277, 0), .097 + .0025 * cos(th * 36.), .037, .01), WHITE);
    vec3 t = q - vec3(.07, .015, .15); r = U(r, ell(t, vec3(.032, .014, .021)), WHITE);
    t = q - vec3(.0, .015, .2); r = U(r, ell(t, vec3(.022, .013, .032)), WHITE);
    // blue crystals
    vec3 k = q - vec3(.215, 0, .1); float cr1 = 1e3;
    for (int i = 0; i < 6; i++) { float f = float(i); vec3 o = k - vec3((h1(f + 1.) - .5) * .16, 0, (h1(f + 9.) - .5) * .12);
      o.xy = R((h1(f + 3.) - .5) * 1.1) * o.xy; o.yz = R((h1(f + 5.) - .5) * .9) * o.yz; o.xz = R(f * 1.3) * o.xz;
      float hh = .08 + .13 * h1(f + 21.), rr = .016 + .02 * h1(f + 31.); vec3 ao = abs(o);
      float hex = max(ao.x * .866 + ao.z * .5, ao.z) - rr;
      cr1 = min(cr1, max(max(hex, (ao.x * .866 + ao.z * .5) * .8 + o.y * .6 - hh * .6), -o.y - .02)); }
    r = U(r, cr1 * .85, ICE);
    // the tape, propped up
    vec3 a = tapeq(p);
    float tp = box(a, vec3(.255, .165, .03), .012);
    tp = max(tp, -max(length(vec2(abs(a.x) - .098, a.y - .012)) - .026, abs(a.z) - .05));
    r = U(r, tp, TAPE);
    r = U(r, box(q - vec3(.535, .06, -.09), vec3(.1, .06, .02), .006), TABLE);
  }
  r.x *= TK; if (r.x < all.x) all = r; r = all; p = wp;
  // straw hat on the post
  b = length(p - HAT) - .56;
  if (b > .12) r = U(r, b, WOOD); else {
    vec3 q = hatq(p); float a = atan(q.z, q.x), l = length(q.xz);
    float brim = box2(vec2(l, q.y - .02 * sin(a * 3. + 1.) * l * 2. + l * l * .16), vec2(.47, .008), .007);
    float dome = max(abs(ell(q - vec3(0, .0, 0), vec3(.235, .27, .235))) - .008, -q.y);
    float fray = .0016 * sin(a * 90.) * smoothstep(.42, .47, l);
    r = U(r, (smin(brim, dome, .05) + fray) * .75, STRAW);
    r = U(r, max(abs(ell(q, vec3(.246, .29, .246))) - .008, abs(q.y - .07) - .05) * .8, LACE);
  }
  r = U(r, cap(p, vec3(3.17, .43, .16), vec3(3.17, .45, .4), .016), IRON);
  // boxing gloves on the other post
  b = length((p - GL - vec3(0, .06, 0)) * vec3(1, .72, 1)) - .5;
  if (b > .12) r = U(r, b, WOOD); else {
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1. : 1.; vec3 q = p - GL - vec3(.155 * s, i == 0 ? -.03 : -.11, i == 0 ? .0 : .05);
      q.x *= s; q.xy = R(.12) * q.xy; q.xz = R(s * .25 + .1) * q.xz;
      float g = ell(q - vec3(0, -.05, .02), vec3(.142, .185, .13));
      g = smin(g, ell(q - vec3(.0, -.13, .055), vec3(.128, .105, .105)), .07);
      g = smin(g, cap(q, vec3(-.115, .035, .06), vec3(-.095, -.085, .1), .047), .028);
      g = smin(g, cyl(q - vec3(0, .13, 0), .088, .07, .03), .05);
      g += .0025 * sin(q.y * 60. + q.x * 20.) * smoothstep(.05, .12, q.y);
      r = U(r, g * .85, LEATHER);
      r = U(r, cyl(q - vec3(0, .212, 0), .095, .03, .014), WHITE);
      r = U(r, cap(p, GL + vec3(.13 * s, i == 0 ? .2 : .12, .04), vec3(-3.17, .52, .25), .007), WHITE);
    }
  }
  r = U(r, cap(p, vec3(-3.17, .5, .15), vec3(-3.17, .52, .27), .016), IRON);
  // petals that have blown in
  if (p.y < FLOOR + .1) for (int i = 0; i < 15; i++) { float f = float(i);
    vec3 q = p - vec3(-1.5 + 2.9 * h1(f + .3), FLOOR + .008, .35 + 1.5 * h1(f + 40.)); q.xz = R(f * 2.1) * q.xz; q.y -= q.x * q.x * 6.;
    r = U(r, ell(q, vec3(.036, .005, .023)) * .7, PETAL); }
  return r;
}
vec3 nrm(vec3 p) { vec2 e = vec2(.0003, -.0003); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
// -1 = left through the window, 0 = nothing, 1 = hit
int march(vec3 o, vec3 d, float far, out float t, out int m) {
  t = .0015; m = 0;
  for (int i = 0; i < 300; i++) {
    vec3 p = o + d * t; if (p.z < -.23) return -1;
    vec2 h = map(p); if (h.x < .00015 + .000015 * t) { m = int(h.y); return 1; }
    t += h.x * .92; if (t > far) return 0;
  }
  return 0;
}

// Red John, painted by hand: a wobbling ring, two eyes, a grin, and what ran down
float paint(vec2 p) {
  p = (p - JOHN.xy) / 1.1; float a = atan(p.y, p.x), l = length(p);
  vec2 q = p + .012 * vec2(vn(vec3(p * 7., 1.)) - .5, vn(vec3(p * 7., 5.)) - .5) * 2.;
  float br = .7 + .5 * vn(vec3(a * 1.4 + 9., 2., 0));
  float d = abs(length(q * vec2(1.02, .985)) - .585 - .014 * sin(a * 2. + .6)) - .04 * br;
  float a2 = atan(p.y - .06, p.x);
  float g = length(q - vec2(0, .14)) - .5; float inG = max(abs(g) - .044 * smoothstep(1.15, .3, abs(a2 + PI / 2.)) * (.8 + .4 * vn(vec3(a * 3., 7., 1.))), abs(a2 + PI / 2.) - 1.12);
  d = min(d, inG);
  for (int i = 0; i < 2; i++) { vec2 e = q - vec2(i == 0 ? -.17 : .185, .19); e.x += e.y * .06; d = min(d, (length(e / vec2(.05, .125)) - 1.) * .05); }
  // drips
  for (int i = 0; i < 9; i++) { float f = float(i), x = i == 0 ? -.175 : i == 1 ? .19 : (h1(f + 2.) - .5) * 1.0;
    float top = i == 0 ? .1 : i == 1 ? .1 : i < 5 ? -sqrt(max(.0, .25 - x * x)) + .14 : -sqrt(max(0., .34 - x * x)), len = i < 2 ? .16 + .1 * h1(f) : .1 + .3 * h1(f + 7.) * h1(f + 11.);
    x += .004 * sin(p.y * 30. + f);
    float w = mix(.013, .007, smoothstep(top, top - len, p.y)); d = min(d, seg(p, vec2(x, top), vec2(x, top - len)) - w); d = min(d, length((p - vec2(x, top - len)) * vec2(1, .75)) - .0135); }
  float dry = fbm(vec3(p * vec2(26., 26.), 3.));
  return smoothstep(.006, -.006, d + (dry - .5) * .012) * (.74 + .26 * smoothstep(.3, .55, dry));
}
struct Mat { vec3 a; float r, f; };
Mat mat(int m, vec3 p, inout vec3 n) {
  Mat o = Mat(vec3(.2), .6, .04); vec3 b = vec3(0);
  if (m == SAYA || m == HILT || m == GOLD || m == CLOTH || m == STEEL) p = SW + (p - SW) / SK;
  if (m == CHINA || m == TEA || m == PILLB || m == ICE || m == TAPE) p = TB + (p - TB) / TK;
  if (m == FL) {
    float k = p.x / .36, id = floor(k), f = abs(fract(k) - .5) * 2.; float gr = fbm(vec3(p.x * 34., id * 9., p.z * 1.9)), g2 = fbm(vec3(p.x * 9. + gr, id * 5., p.z * .7));
    o.a = mix(vec3(.17, .085, .046), vec3(.36, .2, .11), gr * .7 + g2 * .5 - .1) * (.75 + .5 * h1(id + 3.));
    float gap = smoothstep(.975, .995, f); o.a *= 1. - .93 * gap; o.r = mix(.17, .32, gr) + gap * .5; o.f = .05;
    b.x = (vn(vec3(p.x * 60., id, p.z * 3.)) - .5) * .05 + (h1(id) - .5) * .022; b.x += sign(fract(k) - .5) * -.25 * smoothstep(.93, 1., f) * (1. - gap); b.z = (vn(vec3(p.xz * 5., 2.)) - .5) * .03;
  } else if (m == WALL) {
    vec3 q = p * 1.; float s = fbm(q * 2.1), g = vn(q * 60.);
    o.a = mix(vec3(.25, .2, .17), vec3(.42, .35, .29), s) * (.92 + .12 * g); o.a *= 1. - .28 * smoothstep(.55, .8, fbm(q * vec3(5., 1.2, 1.) + 4.)); o.r = .9;
    if (p.z > -.02) { float e = .012; b.xy = vec2(fbm((q + vec3(e, 0, 0)) * 11.) - fbm(q * 11.), fbm((q + vec3(0, e, 0)) * 11.) - fbm(q * 11.)) * -1.05;
      float j = paint(p.xy); o.a = mix(o.a, vec3(.36, .012, .016), j); o.r = mix(.9, .33, j); }
  } else if (m == WOOD || m == RING || m == TABLE) {
    vec3 q = m == WOOD && abs(p.y - 2.08) > .12 && p.y > FLOOR + .14 ? p.yxz : p;                         // along the grain
    if (m == RING) { vec2 c = p.xy - WIN; float a = atan(c.y, c.x); a = abs(fract(a / PI * 3.) - .5); q = vec3(atan(c.y, c.x) * 1.4, length(c), p.z); b += vec3(0) + .0 * a; }
    float g = fbm(vec3(q.x * 1.6, q.y * 28., q.z * 28.)), s = fbm(vec3(q.x * .8, q.y * 7. + g, q.z * 7.));
    o.a = m == WOOD ? mix(vec3(.075, .04, .024), vec3(.21, .12, .07), g * .6 + s * .5) : m == RING ? mix(vec3(.11, .055, .03), vec3(.3, .165, .09), g * .6 + s * .5) : mix(vec3(.09, .034, .02), vec3(.25, .105, .055), g * .6 + s * .55);
    o.r = m == TABLE ? .24 : .42; b = vec3(g - .5) * .06;
    if (m == RING) { vec2 c = p.xy - WIN; float a = fract(atan(c.y, c.x) / PI * 3. + .25); o.a *= 1. - .85 * smoothstep(.006, .002, min(a, 1. - a)); }
  } else if (m == SAYA) { o.a = vec3(.012, .01, .012); o.r = .09; o.f = .05; b.y = (vn(p * 25.) - .5) * .015; }
  else if (m == HILT) { vec3 q = p - SW; float u = (q.x + .83) / .06, v = (q.y - bend(q.x)) / .036; float d = abs(abs(fract(u + .5) - .5) * 2. - (1. - abs(v)) * .85);
    float wr = smoothstep(.0, .12, abs(fract(u) - .5) * 2. - (1. - abs(v)) * .62); o.a = mix(vec3(.62, .55, .42), vec3(.36, .022, .03), wr); o.r = mix(.7, .62, wr); b.y = (wr - .5) * .1; b.x = sin(q.x * 700.) * .1 * wr; }
  else if (m == GOLD) { o.a = vec3(.83, .57, .22); o.r = .24; o.f = 1.; b = vec3(vn(p * 70.) - .5) * .12; }
  else if (m == CLOTH) { o.a = vec3(.028, .05, .15) * (.8 + .4 * vn(p * 90.)); o.r = .85; b = vec3(sin(p.x * 900.), sin(p.y * 900.), 0) * .08; }
  else if (m == STEEL) { vec3 h = p - SW - vec3(.36, bend(.36) - .09, .05); o.a = vec3(.6, .63, .67); o.r = .42; o.f = 1.;
    // the leaf
    vec2 q = h.xy * 1.05; float a = atan(q.y, q.x), l = length(q), sp = abs(l - .0075 * (1. + (a + PI) / (2. * PI) * 1.9)) - .0014; sp = min(sp, seg(q, vec2(-.02, -.019), vec2(-.031, -.028)) - .0014); sp = min(sp, seg(q, vec2(.012, .017), vec2(.026, .026)) - .0014); sp = min(sp, seg(q, vec2(.026, .026), vec2(.0215, .001)) - .0014);
    o.a *= 1. - .85 * smoothstep(.001, -.0005, sp); float bo = min(length(vec2(abs(h.x) - .076, abs(h.y) - .036)), 1.); o.a *= .5 + .5 * smoothstep(.003, .005, bo); b.x = (vn(vec3(h.x * 40., h.y * 900., 0)) - .5) * .09; }
  else if (m == LEATHER) { o.a = vec3(.42, .018, .022) * (.75 + .4 * fbm(p * 9.)); o.r = .27; o.f = .05; b = vec3(vn(p * 130.) - .5, vn(p * 130. + 9.) - .5, 0) * .09; }
  else if (m == LACE) { o.a = vec3(.5, .02, .025); o.r = .7; vec3 q = hatq(p); b = vec3(sin(q.y * 700.)) * .07; }
  else if (m == STRAW) { vec3 q = hatq(p); float a = atan(q.z, q.x), l = length(q.xz), v = l < .23 && q.y > .02 ? q.y : l; float ring = sin(v * 430.), wv = sin(a * 110. + floor(v * 68.4) * PI);
    o.a = mix(vec3(.5, .3, .1), vec3(.86, .63, .28), .5 + .28 * ring + .22 * wv) * (.75 + .5 * vn(q * 14.)); o.r = .55; b = vec3(ring * .22, wv * .1, 0); }
  else if (m == CHINA) { vec3 c = p - TB - vec3(-.52, 0, .04); o.a = vec3(.8, .8, .78); float l = length(c.xz); float bl = smoothstep(.0035, .002, abs(c.y - .176)) + smoothstep(.0085, .007, abs(c.y - .158));
    float a = atan(c.z, c.x); bl += smoothstep(.02, .012, abs(length(vec2((fract(a * 9. / PI) - .5) * .055, c.y - .105)) - .016) * 2.) * step(.06, c.y); if (c.y < .055 && l > .1) bl = smoothstep(.007, .005, abs(l - .215)); if (c.x > .185 && abs(c.z) < .02 && c.y > .055) bl = 0.;
    o.a = mix(o.a, vec3(.03, .09, .34), clamp(bl, 0., 1.)); o.r = .1; o.f = .05; }
  else if (m == TEA) { o.a = vec3(.2, .065, .012); o.r = .04; }
  else if (m == PILLB) { vec3 q = p - TB - vec3(-.08, 0, -.02); o.a = vec3(.88, .24, .02); o.r = .12; float a = atan(q.z, q.x); bool lab = abs(q.y - .125) < .078 && a > .3 && a < 2.6;
    if (lab) { o.a = vec3(.82, .8, .75); o.r = .7; float ln = abs(fract(q.y * 42.) - .5); if (a > .55 && a < 1.6 + .7 * h1(floor(q.y * 42.)) && ln < .2 && q.y < .165) o.a = vec3(.12); if (q.y > .178) o.a = vec3(.5, .03, .03); } }
  else if (m == WHITE) { o.a = vec3(.78, .76, .7); o.r = .42; }
  else if (m == ICE) { o.a = vec3(.1, .5, .85) * (.8 + .4 * vn(p * 60.)); o.r = .06; o.f = .12; }
  else if (m == TAPE) { vec3 a = tapeq(p); o.a = vec3(.028, .026, .028); o.r = .3; if (a.z > .02 && abs(a.x) < .22 && a.y > -.075 && a.y < .135) { o.a = vec3(.74, .67, .52); o.r = .65;
      if (a.y > .075 && a.y < .118 && abs(a.x) < .2) { float w = step(.35, vn(vec3(a.x * 95., 3., 0))), l = abs(a.y - .097 - .006 * sin(a.x * 150.)); if (l < .009 * w && a.x < .1) o.a = vec3(.05, .06, .18); }
      if (abs(a.y - .012) < .042 && abs(a.x) < .15) { o.a = vec3(.05); o.r = .15; if (abs(a.x) < .06) o.a = vec3(.11, .06, .035); }
      if (a.y > -.06 && a.y < -.045) o.a = vec3(.55, .06, .04); } if (abs(length(vec2(abs(a.x) - .098, a.y - .012)) - .029) < .006) o.a = vec3(.75); }
  else if (m == PETAL) { o.a = vec3(.85, .42, .5); o.r = .6; }
  else if (m == IRON) { o.a = vec3(.05); o.r = .4; o.f = .5; }
  n = normalize(n + b); return o;
}
vec3 skyE(vec3 o, vec3 d) { float t = (-.2 - o.z) / d.z; vec2 q = (o + d * t).xy - WIN; return vec3(.45 + .35 * smoothstep(-1.3, 1.3, q.y)) + 5. * smoothstep(.2, .1, length(d - normalize(vec3(.09, .2, -1)))) ; }
vec3 basis(vec3 n, vec3 v) { float s = n.z < 0. ? -1. : 1., a = -1. / (s + n.z), b = n.x * n.y * a; return v.x * vec3(1. + s * n.x * n.x * a, s * b, -s * n.x) + v.y * vec3(b, s + n.y * n.y * a, -n.y) + v.z * n; }
vec3 lampAt(int i) { float a = i == 1 ? -SWING : i == 2 ? SWING : 0.; return PIVOT + vec3(sin(a), -cos(a), 0) * DROP; }
bool clear_(vec3 o, vec3 d, float far) { float t; int m; int r = march(o, d, far, t, m); return r != 1; }
bool out_(vec3 o, vec3 d) { float t; int m; return march(o, d, 12., t, m) == -1; }
void main() {
  st = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u * 7u + uint(seed) * 26699u * 13u; rnd(); st ^= uint(seed) * 2654435761u; rnd();
  vec3 fw = normalize(AIM - CAM), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  vec2 j = vec2(rnd() + rnd(), rnd() + rnd()) - 1.; vec2 uv = (gl_FragCoord.xy + j * .8 - size * .5) / (size.y * .5);
  vec3 o = CAM, d = normalize(fw * length(AIM - CAM) + (rt * uv.x + up * uv.y) * HALF), T = vec3(1);
  vec3 L[7]; for (int i = 0; i < 7; i++) L[i] = vec3(0); vec3 mk = vec3(0); bool spec = false;
  for (int b = 0; b < 4; b++) {
    float t; int m; int hit = march(o, d, 14., t, m); if (hit != 1) t = 1e3;
    if (spec) for (int i = 0; i < 3; i++) { vec3 q = (o - lampAt(i)) / LAMP, e = d / LAMP; float A = dot(e, e), B = dot(q, e), C = dot(q, q) - 1., D = B * B - A * C; if (D > 0. && B < 0. && (-B - sqrt(D)) / A < t) L[i] += T * (.7 + .5 * sqrt(D / A) * .5) / .65; }
    if (spec && d.z > .2) { vec3 q = o + d * ((4.6 - o.z) / d.z) - vec3(-3.3, 1.9, 4.6); if (t > 5. && abs(q.x) < .8 && abs(q.y) < .6) L[6] += T * 3.; }
    if (hit == -1) { if (b == 0) mk.r = 1.; else if (spec) L[4] += T * skyE(o, d); break; }
    if (hit == 0) break;
    vec3 p = o + d * t, n = nrm(p); if (dot(n, d) > 0.) n = -n; vec3 gn = n;
    Mat M = mat(m, p, n); if (dot(n, d) > -.02) n = normalize(n - d * (dot(n, d) + .05));
    if (b == 0) { mk.g = m == FL ? 1. : 0.; if (m == WALL) mk.b = paint(p.xy); }
    if (spec && m == WALL && p.z > -.02) L[5] += T * paint(p.xy) * 3.;
    p += gn * .0012;
    float F = M.f + (1. - M.f) * pow(1. - max(dot(-d, n), 0.), 5.) * (1. - M.r * .8), P = M.f > .5 ? 1. : clamp(F * 1.5, .12, .8);
    if (rnd() < P) {   // the shiny part
      vec3 H; { float a = M.r * M.r, u = rnd(), c = sqrt((1. - u) / (1. + (a * a - 1.) * u)), s = sqrt(1. - c * c), f = 2. * PI * rnd(); H = basis(n, vec3(s * cos(f), s * sin(f), c)); }
      d = reflect(d, H); if (dot(d, gn) <= 0.) break; T *= (M.f > .5 ? M.a : vec3(F)) / P; spec = true; 
      // small bright lights are too rare to hit by chance
      float ld = max(dot(d, MOON), 0.); if (M.r < .5 && ld > .93 && out_(p, MOON)) L[3] += T * smoothstep(.93, 1., ld) * 1.;
    } else {
      T *= M.a * (1. - F) / (1. - P); spec = false;
      for (int i = 0; i < 3; i++) { if (b > 0 && i > 0) break;
        vec3 r = vec3(rnd(), rnd(), rnd()) * 2. - 1.; if (dot(r, r) > 1.) r = normalize(r) * rnd(); vec3 l = lampAt(i) + r * LAMP * .95 - p; float q = dot(l, l), c = dot(n, l) / sqrt(q);
        if (c > 0. && dot(gn, l) > 0. && clear_(p, l / sqrt(q), sqrt(q))) { vec3 e = T * c / max(q, .1) / PI; L[i] += e; if (b > 0) { L[1] += e; L[2] += e; } } }
      { vec3 l = normalize(MOON + (vec3(rnd(), rnd(), rnd()) - .5) * .035); float c = dot(n, l); if (c > 0. && dot(gn, l) > 0. && out_(p, l)) L[3] += T * c / PI; }
      { float a = 2. * PI * rnd(), r = WR * sqrt(rnd()); vec3 l = vec3(WIN + r * vec2(cos(a), sin(a)), -.215) - p; float q = dot(l, l), c = dot(n, l) / sqrt(q), k = -l.z / sqrt(q);
        if (c > 0. && k > 0. && clear_(p, l / sqrt(q), sqrt(q) - .02)) L[4] += T * c * k * WR * WR / q * .65; }
      { float a = 2. * PI * rnd(), r = .68 * sqrt(rnd()); vec2 z = JOHN.xy + r * vec2(cos(a), sin(a)); vec3 l = vec3(z, .02) - p; float q = max(dot(l, l), .003), c = dot(n, l) / sqrt(q), k = -l.z / sqrt(q); float w = paint(z);
        if (w > .1 && c > 0. && k > 0. && clear_(p, l / sqrt(q), sqrt(q) - .01)) L[5] += T * c * k * min(.46 / q, 30.) * w * 3.; }
      { vec3 z = (vec3(rnd(), rnd(), rnd()) - .5) * vec3(1.6, 1.2, .6) + vec3(-3.3, 1.9, 4.6), l = z - p; float q = dot(l, l), c = dot(n, l) / sqrt(q); if (c > 0. && dot(gn, l) > 0. && clear_(p, l / sqrt(q), sqrt(q))) L[6] += T * c / q * 6. / PI; }
      { float a = 2. * PI * rnd(), u = rnd(); d = basis(n, vec3(sqrt(u) * cos(a), sqrt(u) * sin(a), sqrt(1. - u))); if (dot(d, gn) <= 0.) break; }
    }
    o = p; if (max(T.x, max(T.y, T.z)) < .004) break;
  }
  for (int i = 0; i < 7; i++) { if (any(isnan(L[i])) || any(isinf(L[i]))) L[i] = vec3(0); L[i] = min(L[i], vec3(2.5)); }
  oLamp = vec4(L[0], 1); oLampL = vec4(L[1], 1); oLampR = vec4(L[2], 1); oMoon = vec4(L[3], 1); oSky = vec4(L[4], 1); oJohn = vec4(L[5], 1); oMask = vec4(mk, 1); oFill = vec4(L[6], 1);
}
