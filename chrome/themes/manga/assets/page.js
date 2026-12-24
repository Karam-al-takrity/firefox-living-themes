/* =====================================================================
   MANGA - page.js
   One living page. The rooftop, the chair and the mask were modelled in
   code and lit by a path tracer (tools/manga-panels); here they are
   turned into ink and screentone at the size of the window, together
   with an eye that follows the pointer, a panel that shouts the time and
   everything that refuses to stay inside its panel.
   Real things: the time, the date, the moon's phase, how many windows
   are lit, and 1000 - 7, once every ten minutes: it runs out at midnight.

   createManga(host, base, { blood }) -> { resize, draw, point, press, turn, dispose, ready }
   ===================================================================== */
"use strict";
this.createManga = function (host, base, opt = {}) {
  const doc = host.ownerDocument, win = doc.defaultView, HTML = "http://www.w3.org/1999/xhtml", TAU = Math.PI * 2;
  const make = (w, h) => { const c = doc.createElementNS(HTML, "canvas"); c.width = w; c.height = h; return c; };
  const print = make(2, 2), over = make(2, 2);
  for (const c of [print, over]) { c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;"; host.append(c); }
  const gl = print.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL2");
  const INK = opt.blood ? "#14070a" : "#0e0d11", PAPER = opt.blood ? "#e0c3bd" : "#d9d4c9", RED = "#d4142a", LINE = opt.blood ? "#b98d8a" : "#c9c4ba";
  const vec = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
  const LETTER = '"Ink Free", "Segoe Print", "Comic Neue", "Noto Sans CJK JP", sans-serif', SHOUT = '"Noto Sans CJK JP", "Yu Gothic", Meiryo, Impact, sans-serif', BRUSH = '"Noto Serif CJK JP", "Yu Mincho", serif';
  let W = 2, H = 2, ready = false, dead = false, panels = [], S = 1, gut = 10, lw = 3;

  /* ------------------------------ the page ------------------------------ */
  // corners as shares of the page, clockwise from the top left
  const WIDE = { city: [[0, 0], [.618, 0], [.592, .5], [0, .5]], eye: [[.618, 0], [1, 0], [1, .5], [.592, .5]], chair: [[0, .5], [.325, .5], [.302, 1], [0, 1]], time: [[.325, .5], [.655, .5], [.68, 1], [.302, 1]], mask: [[.655, .5], [1, .5], [1, 1], [.68, 1]] };
  const TALL = { city: [[0, 0], [1, 0], [1, .30], [0, .335]], eye: [[0, .335], [.56, .3154], [.5, .655], [0, .655]], time: [[.56, .3154], [1, .30], [1, .655], [.5, .655]], chair: [[0, .655], [.5, .655], [.45, 1], [0, 1]], mask: [[.5, .655], [1, .655], [1, 1], [.45, 1]] };
  const KIND = { city: 0, eye: 1, chair: 2, time: 3, mask: 4 };
  function layout() {
    S = Math.min(H, W * .62) / 900; gut = Math.max(7, 15 * S); lw = Math.max(1.5, 3.4 * S);
    const m = gut * .55, src = W / H < 1.12 ? TALL : WIDE;
    panels = Object.entries(src).map(([name, pts]) => {
      const c = pts.map(([x, y]) => [m + x * (W - 2 * m), m + y * (H - 2 * m)]);
      // pull every side in by half a gutter
      const L = c.map((a, i) => { const b = c[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), n = [dy / l, -dx / l]; return [n[0], n[1], n[0] * a[0] + n[1] * a[1] - gut / 2]; });
      const q = L.map((u, i) => { const v = L[(i + 3) % 4], d = u[0] * v[1] - u[1] * v[0]; return [(u[2] * v[1] - u[1] * v[2]) / d, (u[0] * v[2] - u[2] * v[0]) / d]; });
      const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys);
      return { name, L, q, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    });
    for (const p of panels) panels[p.name] = p;
  }
  // a point given in shares of a picture that covers its panel
  const PICS = { city: [2160 / 964, .60, .70, 1.32], chair: [1200 / 924, .5, .72, 1.12], mask: [1296 / 900, .42, .72, 1.08] };
  function cover(p) { const [a, fx, fy, z] = PICS[p.name], b = p.w / p.h, w = (b > a ? p.w : p.h * a) * z, h = w / a; return { x: p.x - (w - p.w) * fx, y: p.y - (h - p.h) * fy, w, h }; }
  const spot = (name, u, v) => { const c = cover(panels[name]); return [c.x + u * c.w, c.y + v * c.h, c.h]; };

  /* ------------------------------ shaders ------------------------------ */
  const VS = "#version 300 es\nvoid main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0,1);}";
  const FS = `#version 300 es
  precision highp float;
  uniform sampler2D pic, wins;
  uniform vec2 size, look; uniform vec3 L[4], ink, paper, line, red; uniform vec4 box, cov;
  uniform float kind, lw, cell, time, day, share, phase, hit, open, pulse, hover, S, tiles, still;
  out vec4 col;
  float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
  float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
  float tile(vec2 uv, float k) { uv = clamp(uv, vec2(.002), vec2(.998)); return texture(pic, vec2(uv.x, (uv.y + k) / tiles)).r; }
  float lin(float v) { return pow(v, 2.2) * 1.2; }
  // screentone: flat sheets of dots, never a smooth grey. 0 = ink, 1 = paper
  float tone(float v, vec2 f, float c) {
    float w = .035, e = v * 7., k = floor(e), t = e - k, l = (k + smoothstep(.5 - w * 3., .5 + w * 3., t)) / 7.;
    vec2 r = mat2(.7071, -.7071, .7071, .7071) * f / c; float d = .5 + .25 * (cos(r.x * 6.2832) + cos(r.y * 6.2832)); d = d < .5 ? sqrt(d * .5) * 1. : 1. - sqrt((1. - d) * .5); float a = 1.1 / c;
    return l <= .045 ? 0. : l >= .955 ? 1. : smoothstep(-a, a, l - d);
  }
  float hatch(vec2 f, float c, float w) { float s = abs(fract((f.x + f.y * .62) / c + .15 * n(f / c / 5.)) - .5) * 2.; return smoothstep(w - .22, w + .22, s); }
  vec3 mixInk(float v) { return mix(ink, paper, v); }
  void main() {
    vec2 f = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y); float e = -1e5; for (int i = 0; i < 4; i++) e = max(e, dot(L[i].xy, f) - L[i].z);
    if (e > .7) discard;
    vec2 uv = (f - cov.xy) / cov.zw, b = (f - box.xy) / box.zw; vec3 c; float t = floor(time * 12.) / 12.;
    if (kind < .5) {                                                                       // ---- the 20th ward
      float key = lin(tile(uv, 0.)), fill = lin(tile(uv, 1.)), edge = tile(uv, 2.), z = tile(uv, 3.); vec3 w = texture(wins, clamp(uv, .001, .999)).rgb;
      float dist = 1. / max(z, .004) - 1., fog = 1. - exp(-max(dist - 12., 0.) * .032), hor = smoothstep(-.1, .72, uv.y);
      float cl = fbm(vec2(uv.x * 5. + time * .012, uv.y * 11.)), sky = mix(mix(.05, .60, hor * hor), mix(.62, 1.05, hor), day) + (cl - .5) * mix(.34, .5, day) * smoothstep(.9, .1, uv.y);
      vec2 m = (f - cov.xy - cov.zw * vec2(.735, .235)) / (cov.w * .155); float d = length(m), disc = smoothstep(.012, -.012, d - 1.); vec3 N = vec3(m.x, -m.y, sqrt(max(0., 1. - d * d))); N.xy = mat2(.95, -.3, .3, .95) * N.xy;
      float sun = dot(N, vec3(sin(phase), 0., -cos(phase))), sea = fbm(m * 1.9 + 7.), lit = smoothstep(-.02, .02, sun);
      float land = mix(key * 1.5 + fill * mix(.34, .8, day), mix(.24, .72, day), fog * .9);
      if (w.b < .5) { float on = step(w.r, share) * smoothstep(.25, .6, w.g); land = mix(land, 1.1, on * mix(1., .25, day) * (1. - .55 * fog)); }
      float isSky = smoothstep(.4, .6, w.b), v = mix(pow(clamp(land, 0., 1.), .62), sky, isSky);
      float a = tone(v, f, cell); { float eg = smoothstep(.25, .6, edge); a = mix(a, v < .30 && dist < 12. ? .62 : 0., eg * (1. - fog * .75) * (1. - isSky * .5)); }
      { vec2 gu = (uv - vec2(.5325, .555)) * vec2(2.24, 1.); float q = 9.; for (int i = 0; i < 16; i++) { float an = float(i) * .3927; vec2 o = vec2(cos(an), sin(an)) * .0085 / vec2(2.24, 1.); float zz = 1. / max(tile(uv + o, 3.), .004) - 1.; if (zz < 7.4 && zz > 6.2 && lin(tile(uv + o, 1.)) < .06) q = 0.; } if (q < 1. && dist > 7.6 && abs(gu.x) < .12 && uv.y < .735) a = 1.; if (dist < 7.5 && dist > 6.2 && abs(gu.x) < .1 && uv.y < .725 && fill < .06) a = 0.; }
      c = mixInk(a);
      // the red moon, and red dots round it
      float glow = tone(clamp(.8 * exp(-max(d - 1., 0.) * 1.5) * (.35 + .65 * (.5 - .5 * cos(phase))), 0., 1.), f, cell * 1.25) * (1. - day * .8);
      c = mix(c, red * .62, glow * isSky * (1. - disc) * .75);
      vec3 body = mix(ink, mix(red, red * .55, 1. - tone(.45 + .75 * smoothstep(.62, .38, sea), f, cell)), mix(.12 + .88 * lit, .3 + .55 * lit, day)); c = mix(c, mix(body, mix(c, body, .5), day), disc * isSky);
      float rl = 0.; for (int i = 0; i < 3; i++) { float k = float(i), s = (30. - 7. * k) * S; vec2 g = vec2(f.x + f.y * .2, f.y) / vec2(s, s * 9.); float id = floor(g.x), y = g.y - time * (2.6 - .4 * k) * (1. - still) - h(vec2(id, k)) * 17.; float r = h(vec2(id, floor(y)) + k * 7.); if (r > .55) { float x = abs(fract(g.x) - .2 - .6 * h(vec2(id, floor(y) + 3.))); float fy = fract(y); rl = max(rl, smoothstep(.055, .0, x * (1. + k * .2)) * smoothstep(0., .25, fy) * smoothstep(.62, .45, fy)); } }
      c = mix(c, mix(paper, ink, step(.5, day)), rl * mix(.62, .5, day));
    } else if (kind < 1.5) {                                                               // ---- the eye
      vec2 p = vec2((f.x - box.x - box.z * .53) / (box.w * .5), -(f.y - box.y - box.w * .55) / (box.w * .5)); float k = min(1., box.z / box.w / 1.45); p /= k * .90; p = mat2(.985, .17, -.17, .985) * p; float px = 2. / box.w / k;
      float x = clamp(p.x / .98, -1., 1.), arch = pow(1. - x * x, .72), up = (.50 * arch + .10 * x - .02) , lo = -.27 * pow(1. - x * x, .85) + .06 * x - .02; up = mix(lo + .015, up, open);
      float crack = 0., skin = .84 - .24 * smoothstep(.2, 1.3, p.y) - .3 * smoothstep(.75, 1.7, -p.x) - .1 * smoothstep(-.4, -1.1, p.y);
      float under = lo - p.y; skin -= .26 * smoothstep(.34, .0, under) * smoothstep(0., .02, under) * smoothstep(1.05, .3, abs(p.x)); float above = p.y - up; skin -= .42 * smoothstep(.34, .05, above) * step(0., above) * smoothstep(1.15, .5, abs(p.x));
      float a = tone(clamp(skin, 0., 1.), f, cell * 1.1);
      // crease and lower folds, drawn with a pen
      float pen = .012 + .016 * smoothstep(1., -.2, abs(x)); a *= smoothstep(pen, pen - px * 1.5, abs(p.y - (.50 * pow(max(0., 1. - pow(p.x / 1.08, 2.)), .6) * mix(.6, 1., open) + .115 + .11 * p.x))) > .5 && abs(p.x) < 1.06 ? .0 : 1.;
      a *= 1. - smoothstep(.011, .004, abs(p.y - (lo - .085 + .05 * p.x * p.x))) * step(abs(p.x + .05), .62) * .9;
      c = mixInk(a);
      // what is under the skin
      vec2 q = p + .16 * vec2(fbm(p * 2.6 + 3.) - .5, fbm(p * 2.6 + 9.) - .5); float ang = atan(q.y + .02, q.x), r = length(q * vec2(.72, 1.25)); float rid = abs(n(vec2(ang * 4.6, 3. + r * 1.2)) - .5) + .35 * abs(n(vec2(ang * 13., r * 5.)) - .5);
      float reach = smoothstep(1.12 + .1 * pulse, .55, r); crack = smoothstep(.085 * reach, .085 * reach - .035, rid) * step(.01, reach); c = mix(c, red * (.72 + .28 * pulse), crack * step(p.y, up + 2.) * .95);
      if (p.y < up && p.y > lo && abs(p.x) < .98) {
        vec2 i = look * vec2(.27, .11) + vec2(.0, .085), g = p - i; float R = .315, d = length(g), an = atan(g.y, g.x);
        float sc = .035 + .07 * smoothstep(.0, -.3, p.y - lo - .2); c = mix(ink * .55, paper, sc); float vr = abs(n(vec2(an * 5. + 2.5 * n(p * 5.), d * 3.5)) - .5); c = mix(c, red * .8, smoothstep(.045, .012, vr) * smoothstep(.25, .5, d) * .9);
        c = mix(c, red * .55, tone(clamp(.75 * exp(-(d - R) * 6.5), 0., 1.), f, cell) * step(R, d) * (.6 + .4 * pulse));
        if (d < R) { float u = d / R, fi = fbm(vec2(an * 11., u * 2.6)), f2 = n(vec2(an * 34., u * 3.)); vec3 ir = mix(red * .34, vec3(.96, .11, .15), smoothstep(.25, .75, fi * .75 + f2 * .3) * smoothstep(1.02, .55, u)); ir = mix(ir, vec3(1., .42, .3), smoothstep(.13, .0, abs(u - .5)) * (.35 + .4 * f2) * (.6 + .5 * pulse)); ir *= 1. - .92 * smoothstep(.86, .97, u); ir *= 1. - .75 * smoothstep(up - .24, up - .02, p.y + .04 * sin(an * 40.)); c = ir; float pu = .36 - .07 * pulse - .06 * hover; c = mix(ink * .3, c, smoothstep(pu - .02, pu + .03, u)); }
        float hl = length((g - vec2(-.115, .125)) * vec2(1., 1.3)) - .06; c = mix(vec3(1., .97, .94), c, smoothstep(0., px * 2., hl)); hl = length(g - vec2(.13, -.12)) - .022; c = mix(vec3(1., .85, .8), c, smoothstep(0., px * 2., hl));
      }
      // lash line, heavier outside, breaking into lashes
      float th = (.05 + .055 * smoothstep(-.9, .7, p.x)) * smoothstep(1.06, .8, abs(p.x)), lx = p.x * 15. + p.y * 2.5 * sign(p.x + .2), lf = fract(lx), ll = th + (.05 + .13 * smoothstep(-.3, .9, p.x)) * (1. - abs(lf * 2. - 1.)) * (.6 + .6 * h(vec2(floor(lx), 1.))) * smoothstep(1.15, .85, abs(p.x));
      if (above > -.012 && abs(p.x) < 1.06) c = mix(ink, c, smoothstep(ll - px, ll + px, above)); if (abs(p.y - lo) < .013 && abs(p.x) < .96) c = ink; float dl = lo - p.y, dx = p.x * 13., dlx = .075 * (1. - abs(fract(dx) * 2. - 1.) * 2.2) * step(.1, p.x) * step(p.x, .86); if (dl > 0. && dl < dlx) c = ink;
    } else if (kind < 2.5) {                                                               // ---- the chair
      float key = lin(tile(uv, 0.)), fill = lin(tile(uv, 1.)), edge = tile(uv, 2.); float bulb = 1. - hover * (.55 + .45 * step(.5, n(vec2(t * 9., 2.))));
      vec2 s = uv - vec2(.5, -.15); float beam = smoothstep(.05, -.05, abs(s.x) - .075 - s.y * .30) * smoothstep(1.15, .1, uv.y) * .15 * (.8 + .4 * fbm(uv * vec2(5., 3.) + time * .05));
      float v = pow(clamp((key * 1.35 + beam * beam * 4.) * bulb + fill * .55, 0., 1.), .6) - .05; float a = tone(v, f, cell); c = mixInk(a); float dk = smoothstep(.3, .65, edge); c = mix(c, v < .2 ? mix(ink, paper, .62) : ink, dk);
    } else if (kind < 3.5) {                                                               // ---- the time
      vec2 p = (b - vec2(.5, .47)) * vec2(box.z / box.w, 1.); float r = length(p * vec2(.80, 1.)), an = atan(p.y, p.x) / 6.2832; float seed = floor(time * mix(0., 14., step(.02, hit))), a = 1.;
      for (int i = 0; i < 3; i++) { float N = 54. + 47. * float(i), g = an * N + n(vec2(an * 9., float(i))) * 1.5, id = floor(g), q = h(vec2(mod(id, N), float(i) + seed * 3.)), r0 = .30 + .34 * q - hit * .10; float wd = (r - r0) * (.42 + .5 * h(vec2(id, 9.))) * (q > .28 ? 1. : 0.); a *= smoothstep(wd - .10, wd + .06, abs(fract(g) - .5)) * 1. + step(wd, 0.) * (1. - smoothstep(wd - .10, wd + .06, abs(fract(g) - .5))); }
      float bg = tone(clamp(1.04 - .34 * smoothstep(.25, .75, r) , 0., 1.), f, cell); c = mix(ink, mixInk(bg), a);
      float halo = tone(clamp(.78 - r * 1.75 + hit * .3, 0., 1.), f, cell * 1.6); c = mix(c, red, halo * .85);
    } else {                                                                               // ---- the mask
      float key = lin(tile(uv, 0.)), rim = lin(tile(uv, 1.)), edge = tile(uv, 2.); float v = pow(clamp(key * 3.4, 0., 1.), .55) - .05; { vec2 g = (uv - vec2(.375, .705)) * vec2(1.44, 1.); g.y += .9 * g.x * g.x - .02; v += .42 * smoothstep(.022, .055, key) * smoothstep(.19, .16, abs(g.x)) * smoothstep(.085, .06, abs(g.y)); } vec2 s = uv - vec2(.80, .60);
      if (s.y < 0. && uv.y < .60) { float y = -s.y / .52, x = s.x + (n(vec2(uv.y * 9. + time * .5, 3.)) - .5) * .13 * y; float st = smoothstep(.034, .0, min(abs(x + .03 - .022 * sin(uv.y * 17. + time * 1.1) * y), abs(x - .035 - .018 * sin(uv.y * 14. + 2. + time * .9) * y)) - .002) * smoothstep(1., .35, y) * smoothstep(0., .1, y); v = max(v, st * .62 * (.55 + .8 * fbm(vec2(x * 16., uv.y * 9. + time * .6)))); }
      float a = tone(v, f, cell); c = mixInk(a); c = mix(c, v < .2 ? mix(ink, paper, .58) : ink, smoothstep(.3, .65, edge) * .95);
      float rr = pow(clamp(rim * 1.5 - key * .5, 0., 1.), .7); c = mix(c, red, tone(rr, f, cell * 1.15) * .92);
      vec2 eye = (uv - vec2(.475, .439)) * vec2(1.44, 1.); float g = length(eye * vec2(1., 1.25)); c = mix(c, vec3(.95, .08, .14), hover * smoothstep(.030, .012, g)); c = mix(c, red, hover * tone(clamp(.8 - g * 7., 0., 1.), f, cell) * .7);
    }
    c *= .965 + .05 * n(f / S * .9) * n(f / S * .13);
    c = mix(line, c, smoothstep(-lw - .7, -lw + .7, -e) > .5 ? 0. : 1.) * 1.; if (e > -lw) c = line;
    col = vec4(c, 1.);
  }`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader"); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS.replace("c = mix(line, c, smoothstep(-lw - .7, -lw + .7, -e) > .5 ? 0. : 1.) * 1.; if (e > -lw) c = line;", "c = mix(c, line, smoothstep(-lw - .7, -lw + .7, e)); c = mix(c, ink, smoothstep(-.7, .7, e));"))); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
  gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  const u = new Proxy({}, { get: (t, k) => k in t ? t[k] : (t[k] = gl.getUniformLocation(prog, k)) }), tex = {};
  function put(name, img) {
    const t = tex[name] = gl.createTexture(), exact = name === "city-windows"; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, exact ? gl.RGBA : gl.R8, exact ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, img);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, exact ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, exact ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    if (!exact) gl.generateMipmap(gl.TEXTURE_2D);
  }
  const loaded = Promise.all(["city", "city-windows", "chair", "mask"].map(name => new Promise((yes, no) => {
    const img = doc.createElementNS(HTML, "img"); img.onerror = () => no(new Error("missing " + name));
    img.onload = () => (img.decode ? img.decode() : Promise.resolve()).then(() => { if (!dead) put(name, img); yes(); }).catch(no);
    img.src = base + "panels/" + name + ".webp";
  }))).then(() => { ready = true; });

  /* ------------------------------ real things ------------------------------ */
  const DAY = [[0, 0], [5.5, 0], [7.5, .75], [10, 1], [15.5, 1], [17, .6], [18.5, .06], [19.5, 0], [24, 0]], LIT = [[0, .42], [2, .18], [4.5, .12], [6.5, .4], [8, .3], [12, .22], [16, .4], [18.5, .78], [21, .82], [23, .6], [24, .42]];
  const at = (T, x) => { let i = 0; while (T[i + 1][0] < x) i++; const [a, p] = T[i], [b, q] = T[i + 1]; return p + (q - p) * (x - a) / (b - a); };
  const phaseOf = d => ((((d.getTime() / 86400000 - 10962.7597) / 29.530588853) % 1) + 1) % 1 * TAU;
  const when = x => x < 4.5 ? "long after midnight…" : x < 7 ? "just before dawn…" : x < 11 ? "in the morning…" : x < 14 ? "around noon…" : x < 17 ? "in the afternoon…" : x < 19 ? "at dusk…" : "after dark…";

  /* ------------------------------ pen work ------------------------------ */
  const g = over.getContext("2d");
  const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  function path(p) { g.beginPath(); p.q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
  function text(s, x, y, font, fill, stroke, w) { g.font = font; if (stroke) { g.lineJoin = "round"; g.strokeStyle = stroke; g.lineWidth = w; g.strokeText(s, x, y); } g.fillStyle = fill; g.fillText(s, x, y); }

  // white hair falling over the eye: painted once per size
  let hair = null;
  function makeHair() {
    const p = panels.eye; hair = make(Math.max(2, Math.ceil(p.w)), Math.max(2, Math.ceil(p.h))); const c = hair.getContext("2d"), r = seeded(771), w = p.w, h = p.h, A = [];
    c.lineCap = "round"; c.lineJoin = "round";
    const lock = (x0, x1, tx, ty, bend) => {
      const mid = (x0 + x1) / 2, shape = () => { c.beginPath(); c.moveTo(x0 * w, -9); c.quadraticCurveTo((x0 + (tx - mid) * .45 - bend) * w, ty * h * .62, tx * w, ty * h); c.quadraticCurveTo((x1 + (tx - mid) * .5 + bend * .4) * w, ty * h * .5, x1 * w, -9); c.closePath(); };
      c.save(); c.translate(w * .018, h * .03); shape(); c.fillStyle = "rgba(14,13,17,.5)"; c.fill(); c.restore();
      shape(); const gr = c.createLinearGradient(0, 0, 0, ty * h); gr.addColorStop(0, "#aaa59c"); gr.addColorStop(.35, "#efeae0"); gr.addColorStop(1, "#fbf7ee"); c.fillStyle = gr; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6 * S; c.stroke();
      c.save(); shape(); c.clip(); for (let i = 0; i < 7; i++) { const k = (i + .5) / 7, x = x0 + (x1 - x0) * k, l = .45 + r() * .5; c.beginPath(); c.moveTo(x * w, -9); c.quadraticCurveTo((x + (tx - mid) * .42) * w, ty * h * .5 * l, (x + (tx - x) * l * l) * w, ty * h * l); c.lineWidth = (.6 + r() * 1.3) * S; c.strokeStyle = "rgba(14,13,17,.8)"; c.stroke(); } c.restore();
    };
    lock(-.05, .16, .03, .92, .02); lock(.80, 1.06, .985, .86, -.02); lock(.10, .27, .145, .56, .02); lock(.68, .87, .90, .50, -.01);
    lock(.22, .37, .235, .27, .015); lock(.57, .72, .72, .25, 0); lock(.34, .47, .40, .33, .01); lock(.45, .60, .565, .2, .005); lock(.28, .36, .335, .16, .01);
  }
  // spider lilies: each bloom painted once
  const bloom = [0, 1].map(k => {
    const c = make(520, 520), b = c.getContext("2d"), r = seeded(31 + k * 17); b.translate(260, 330); b.lineCap = "round"; b.lineJoin = "round";
    for (const back of [1, 0]) for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i / 8 - .5) * 3.5 + (r() - .5) * .25, side = Math.cos(a) >= 0 ? 1 : -1, L = 118 + r() * 38, x1 = Math.cos(a) * L * .72, y1 = Math.sin(a) * L * .72 - 34, x2 = Math.cos(a) * L * 1.12 + side * 16, y2 = Math.sin(a) * L * .55 + 26 + r() * 18, m = 7 + r() * 4;
      if (back) { for (let s = 0; s < 1; s++) { const q = a + (r() - .5) * .3, l = 200 + r() * 45, ex = Math.cos(q) * l, ey = Math.sin(q) * l * .86 - 26; b.strokeStyle = "#7c0b18"; b.lineWidth = 3.6; b.beginPath(); b.moveTo(0, 0); b.quadraticCurveTo(Math.cos(q) * l * .75, Math.sin(q) * l * .32 + 34, ex, ey); b.stroke(); b.strokeStyle = "#f0374a"; b.lineWidth = 1.7; b.stroke(); b.fillStyle = "#ffd9b0"; b.beginPath(); b.ellipse(ex, ey, 6, 3, q + 1.2, 0, TAU); b.fill(); } continue; }
      b.beginPath(); b.moveTo(0, 0); b.bezierCurveTo(x1 * .5 - m, y1 * .7, x1 - m, y1 - m, x2, y2); b.bezierCurveTo(x1 + m, y1 + m * 1.7, x1 * .5 + m, y1 * .6 + m, 0, 0); b.closePath();
      const gr = b.createLinearGradient(0, 0, x2, y2); gr.addColorStop(0, "#6e0715"); gr.addColorStop(.5, "#d4142a"); gr.addColorStop(1, "#ff5262"); b.strokeStyle = "#0e0d11"; b.lineWidth = 5; b.stroke(); b.fillStyle = gr; b.fill(); b.strokeStyle = "rgba(255,190,180,.55)"; b.lineWidth = 1.2; b.beginPath(); b.moveTo(x1 * .2, y1 * .3); b.quadraticCurveTo(x1 * .75, y1 * .95, x2 * .94, y2 * .8); b.stroke();
    }
    return c;
  });
  function lily(x, y, h, s, k, t, lean) {
    const sw = Math.sin(t * .7 + x * .01) * .035 + lean, tx = x + h * (sw + .06 * (k ? 1 : -1)), ty = y - h; g.lineCap = "round";
    for (const [w, c] of [[9 * s, INK], [5 * s, "#2d3a2b"], [1.4 * s, "#7f8f73"]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - h * .05, y - h * .55, tx, ty); g.stroke(); }
    g.save(); g.translate(tx, ty); g.rotate(sw * 2.4); g.scale(s * .62, s * .62); g.drawImage(bloom[k], -260, -330); g.restore();
  }
  // the tendrils: red, plated, never still
  const arms = [[-2.62, -.9, 1.04], [-2.05, .85, .92], [-1.02, -.8, .98], [-.42, .95, 1.1]].map(([a, c, l], i) => ({ a, c, l, i, reach: 0 }));
  function tendril(arm, x, y, L, t) {
    const n = 34, P = [], to = Math.atan2(mouse.y - y, mouse.x - x), near = mouse.on ? Math.max(0, 1 - Math.hypot(mouse.x - x, mouse.y - y) / (L * 1.7)) : 0; arm.reach += ((near > 0 ? near : 0) - arm.reach) * .07;
    let a = arm.a, px = x, py = y; const len = L * arm.l, turn = Math.atan2(Math.sin(to - a), Math.cos(to - a));
    for (let i = 0; i <= n; i++) { const s = i / n; P.push([px, py, a, L * .034 * (.62 + .9 * Math.sin(Math.min(1, s * 1.7) * 1.9)) * Math.pow(1 - s, .62) + .4]); const cur = arm.c * (2.5 * s - .55) * (1 - arm.reach * .8) + turn * arm.reach * 1.9 * (1 - s) + Math.sin(t * 1.15 + arm.i * 1.9 + s * 4.6) * 1.15 * (.3 + s); a += cur / n; px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; }
    const side = k => P.map(([x, y, a, w]) => [x - Math.sin(a) * w * k, y + Math.cos(a) * w * k]), l = side(1), r = side(-1), shape = () => { g.beginPath(); l.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = n; i >= 0; i--) g.lineTo(...r[i]); g.closePath(); };
    shape(); g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = 5.5 * S; g.stroke(); g.fillStyle = "#a30d20"; g.fill();
    for (let i = 1; i < n - 1; i++) { const [x, y, a, w] = P[i], [X, Y] = P[i + 1], q = (Math.sin(i * 1.3 - t * 2.2) + 1) / 2; g.fillStyle = q > .7 ? "#ff4257" : "#d4142a"; g.beginPath(); g.moveTo(x - Math.sin(a) * w * .78, y + Math.cos(a) * w * .78); g.quadraticCurveTo(X + Math.cos(a) * w * .5, Y + Math.sin(a) * w * .5, x + Math.sin(a) * w * .5, y - Math.cos(a) * w * .5); g.quadraticCurveTo(x + Math.cos(a) * w * .1, y + Math.sin(a) * w * .1, x - Math.sin(a) * w * .78, y + Math.cos(a) * w * .78); g.fill(); g.strokeStyle = "rgba(20,3,7,.85)"; g.lineWidth = 1.5 * S; g.beginPath(); g.moveTo(...l[i]); g.quadraticCurveTo(x + Math.cos(a) * w * .8, y + Math.sin(a) * w * .8, ...r[i]); g.stroke(); }
    g.strokeStyle = "rgba(255,170,170,.7)"; g.lineWidth = 1.4 * S; g.beginPath(); side(-.62).slice(2, 24).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  }
  // the centipede keeps to the gutters
  function centipede(t) {
    const e = panels.time, m = panels.chair, a = panels.city, y = a.y + a.h + gut / 2, way = [[-90 * S, y], [(m.q[1][0] + e.q[0][0]) / 2, y], [(m.q[2][0] + e.q[3][0]) / 2, H + 120 * S]]; if (W / H < 1.12) return;
    const T = 46, k = (t % T) / 24; if (k > 1) return; const legs = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1])), all = legs[0] + legs[1], n = 17, gap = gut * .46;
    const pos = d => { if (d <= legs[0]) { const f = d / legs[0]; return [way[0][0] + (way[1][0] - way[0][0]) * f, y, 0]; } const f = (d - legs[0]) / legs[1]; return [way[1][0] + (way[2][0] - way[1][0]) * f, way[1][1] + (way[2][1] - way[1][1]) * f, Math.atan2(way[2][1] - way[1][1], way[2][0] - way[1][0])]; };
    for (let i = n; i >= 0; i--) { const d = k * (all + n * gap) - i * gap; if (d < 0 || d > all) continue; const [x, yy, an] = pos(d), w = gut * (i ? .30 - .006 * i : .34); g.save(); g.translate(x, yy); g.rotate(an); g.translate(0, Math.sin(d / gut * 1.1) * gut * .1); const q = Math.sin(t * 16 - i * 1.1) * .5; g.strokeStyle = "#e8354a"; g.lineWidth = 1.3 * S; g.lineCap = "round"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(q * w * .6, s * w * 1.2, -w * .7 + q * w * s, s * w * 2); g.stroke(); } g.fillStyle = i ? "#8f1020" : "#d4142a"; g.strokeStyle = INK; g.lineWidth = 1.4 * S; g.beginPath(); g.ellipse(0, 0, gap * .62, w, 0, 0, TAU); g.fill(); g.stroke(); if (!i) { g.strokeStyle = "#e8354a"; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w, s * w * .4); g.quadraticCurveTo(w * 3, s * w, w * 4, s * w * 2.2); g.stroke(); } } g.restore(); }
  }
  function caption(x, y, lines) {
    const f = [`700 ${25 * S}px ${LETTER}`, `${17.5 * S}px ${LETTER}`]; let w = 0; lines.forEach((s, i) => { g.font = f[i ? 1 : 0]; w = Math.max(w, g.measureText(s).width); }); const h = (24 + 25 * lines.length) * S;
    g.fillStyle = INK; g.strokeStyle = LINE; g.lineWidth = lw * .8; g.beginPath(); g.rect(x, y, w + 30 * S, h); g.fill(); g.stroke(); g.textAlign = "left"; g.textBaseline = "alphabetic"; lines.forEach((s, i) => text(s, x + 15 * S, y + (32 + i * 25) * S, f[i ? 1 : 0], PAPER));
  }

  /* ------------------------------ motion ------------------------------ */
  let t0 = null, minute = -1, hitAt = -9, turnAt = null, look = [0, 0], blinkAt = 3, dimEye = 0, dimMask = 0, dimChair = 0, held = 0;
  const mouse = { x: 0, y: 0, on: false, hold: false }, petals = Array.from({ length: 13 }, () => ({ x: Math.random(), s: Math.random() * 90, v: .035 + Math.random() * .04, k: Math.random() * TAU, r: 5 + Math.random() * 5 }));
  const over_ = name => { if (!mouse.on) return false; const p = panels[name]; return p.L.every(l => l[0] * mouse.x + l[1] * mouse.y < l[2]); };

  function pen(t, date, beat, still, bare, hit) {
    const x = date.getHours() + date.getMinutes() / 60, two = v => String(v).padStart(2, "0"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    if (!hair) makeHair();
    // hair, inside its panel
    const e = panels.eye; g.save(); path({ q: e.q }); g.clip(); g.drawImage(hair, e.x + (still ? 0 : Math.sin(t * .6) * 1.6 * S), e.y); g.restore(); g.strokeStyle = LINE; g.lineWidth = lw; g.save(); path(e); g.clip(); g.lineWidth = lw * 2; path(e); g.stroke(); g.restore();
    // tendrils come out of the page
    const [kx, ky, kh] = spot("city", .5325, .575); for (const i of [1, 2, 0, 3]) tendril(arms[i], kx + (i - 1.5) * .010 * kh, ky, kh * .47, t);
    const c = panels.city; if (!bare) caption(c.x + 22 * S, c.y + 20 * S, ["Chapter ∞", "20th Ward, " + when(x), date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })]);
    // the eye's line
    g.save(); g.translate(e.x + e.w * .40, e.y + e.h * .885); g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = lw; g.beginPath(); g.ellipse(0, 0, 104 * S, 31 * S, 0, 0, TAU); g.stroke(); g.fill(); g.beginPath(); g.moveTo(40 * S, -26 * S); g.lineTo(78 * S, -58 * S); g.lineTo(66 * S, -18 * S); g.fill(); g.stroke(); g.fillStyle = PAPER; g.beginPath(); g.ellipse(0, 0, 102 * S, 29 * S, 0, 0, TAU); g.fill(); g.textAlign = "center"; g.textBaseline = "middle"; text("僕は…喰種だ", 0, 1, `700 ${25 * S}px ${BRUSH}`, INK); g.restore();
    // a heartbeat
    g.save(); g.translate(e.x + e.w - 62 * S, e.y + e.h * .60); g.rotate(-.12); const bs = 1 + .16 * beat; g.scale(bs, bs); g.textAlign = "center"; g.textBaseline = "middle"; ["ド", "ク", "ン"].forEach((s, i) => text(s, (i % 2 ? 10 : -6) * S, (i - 1) * 50 * S, `900 ${(56 - 4 * i) * S}px ${SHOUT}`, RED, INK, 9 * S)); g.restore();
    // 1000 - 7
    const ch = panels.chair, steps = Math.floor((date.getHours() * 60 + date.getMinutes()) / 10), left = 1000 - 7 * steps; g.textAlign = "left"; g.textBaseline = "alphabetic";
    if (!bare) { const since = ((date.getMinutes() % 10) * 60 + date.getSeconds() + date.getMilliseconds() / 1000), sh = since < .5 && !still ? (1 - since * 2) * 7 * S : 0; g.save(); g.translate(ch.x + 24 * S + sh * Math.sin(t * 90), ch.y + 88 * S + sh * Math.cos(t * 70)); g.rotate(-.045); text(String(left), 0, 0, `900 ${88 * S}px ${SHOUT}`, RED, INK, 10 * S); g.restore(); }
    text("what's 1000 minus 7?", ch.x + 28 * S, ch.y + 124 * S, `italic 700 ${20 * S}px ${LETTER}`, PAPER, INK, 7 * S);
    // the time, shouted
    const p = panels.time, cx = p.x + p.w * .5, cy = p.y + p.h * .485; g.textAlign = "center"; g.textBaseline = "middle";
    if (!bare) {
      const s = two(date.getHours()) + ":" + two(date.getMinutes()); let fs = Math.min(p.h * .46, p.w * .30); const jig = hit > 0 ? hit * 9 * S : 0, z = 1 + hit * .34; g.save(); g.translate(cx + Math.sin(t * 83) * jig, cy + Math.cos(t * 71) * jig); g.scale(z, z); g.transform(1, -.055, -.15, 1, 0, 0);
      g.font = `900 ${fs}px ${SHOUT}`; const adv = g.measureText("0").width * .95, xs = [-1.72, -.76, 0, .76, 1.72], up = [.0, -.035, -.03, -.05, .015], rot = [-.05, .03, 0, -.025, .045], big = [1.08, 1, .9, 1, 1.12];
      for (const pass of [0, 1, 2]) for (let i = 0; i < 5; i++) { g.save(); g.translate(xs[i] * adv, up[i] * fs); g.rotate(rot[i]); g.scale(big[i], big[i] * 1.12); g.font = `900 ${fs}px ${SHOUT}`; g.lineJoin = "round"; if (!pass) { g.fillStyle = g.strokeStyle = RED; g.lineWidth = fs * .15; g.strokeText(s[i], fs * .05, fs * .055); } else if (pass === 1) { g.strokeStyle = PAPER; g.lineWidth = fs * .125; g.strokeText(s[i], 0, 0); } else { g.fillStyle = INK; g.fillText(s[i], 0, 0); } g.restore(); } g.restore();
    }
    const tag = (s, y, f) => { g.font = f; const w = g.measureText(s).width + 26 * S; g.fillStyle = INK; g.fillRect(cx - w / 2, y - 21 * S, w, 42 * S); text(s, cx, y + 1, f, PAPER); }; if (bare) { g.save(); g.translate(cx, cy); g.transform(1, -.05, -.12, 1, 0, 0); text("喰種", 0, 0, `900 ${Math.min(p.h * .44, p.w * .36)}px ${SHOUT}`, INK, PAPER, 22 * S); g.restore(); } else tag("喰　種", p.y + 40 * S, `900 ${26 * S}px ${BRUSH}`); tag("第 ∞ 話", p.y + p.h - 38 * S, `700 ${20 * S}px ${BRUSH}`);
    // lilies in front of everything
    const m = panels.mask, base_ = m.y + m.h + gut * .6, wind = still ? 0 : .02 * Math.sin(t * .31); [[-.045, .235, .62, 0], [.05, .13, .50, 1], [.90, .17, .56, 0], [.985, .36, .80, 1]].forEach(([fx, fh, s, k]) => lily(m.x + m.w * fx, base_ + 10 * S, m.h * fh, s * S, k, still ? 3 : t, wind));
    centipede(still ? 30 : t);
    for (const f of petals) { const q = ((t + f.s) * f.v) % 1, X = (f.x + q * .24) * W + 26 * S * Math.sin(t + f.k), Y = q * 1.1 * H - .05 * H; g.save(); g.translate(X, Y); g.rotate(t * .9 + f.k); g.scale(1, .3 + .7 * Math.abs(Math.sin(t * 1.4 + f.k))); g.fillStyle = "#e01c33"; g.strokeStyle = INK; g.lineWidth = 1.2 * S; g.beginPath(); g.ellipse(0, 0, f.r * 1.5 * S, f.r * .5 * S, 0, 0, TAU); g.fill(); g.stroke(); g.restore(); }
    // turning the page
    if (!still && turnAt !== null && t - turnAt < .6) { const k = (t - turnAt) / .6, q = 1 - Math.pow(1 - k, 3), X = W * (1 - q) * 1.15; g.fillStyle = INK; g.beginPath(); g.moveTo(-9, -9); g.lineTo(X + H * .08, -9); g.lineTo(X - H * .08, H + 9); g.lineTo(-9, H + 9); g.fill(); g.strokeStyle = LINE; g.lineWidth = lw * 1.6; g.beginPath(); g.moveTo(X + H * .08, -9); g.lineTo(X - H * .08, H + 9); g.stroke(); }
  }
  layout();

  return {
    canvas: print, loaded,
    get ready() { return ready; },
    get error() { return gl.getError(); },
    resize(w, h) { if (w === W && h === H) return; W = print.width = over.width = w; H = print.height = over.height = h; layout(); hair = null; },
    // the page turns as the tab opens
    turn() { turnAt = null; },
    // pointer in canvas pixels; null when it leaves
    point(x, y) { if (x === null) { mouse.on = false; return; } mouse.x = x; mouse.y = y; mouse.on = true; },
    press(on) { mouse.hold = on; if (on && t0 !== null && over_("time")) hitAt = t0; },
    // still: one finished picture, nothing in motion. bare: without anything that tells the time
    draw(now, date, still, bare) {
      if (!ready) return false;
      const t = still ? 7 : now / 1000, dt = still || t0 === null ? 0 : Math.max(0, Math.min(.05, t - t0)); t0 = t; if (turnAt === null) turnAt = t;
      const min = date.getHours() * 60 + date.getMinutes(); if (minute !== min) { if (minute !== -1 && !still) hitAt = t; minute = min; }
      const hit = still ? 0 : Math.max(0, 1 - (t - hitAt) / .55), x = min / 60 + date.getSeconds() / 3600, day = at(DAY, x), ease = (v, to, k) => still ? 0 : v + (to - v) * (1 - Math.exp(-dt * k));
      const e = panels.eye, ex = e.x + e.w * .53, ey = e.y + e.h * .55, d = Math.hypot(mouse.x - ex, mouse.y - ey) || 1, m = Math.min(1, d / (e.w * .9)), idle = [.5 * Math.sin(t * .37) * Math.sin(t * .11), .4 * Math.sin(t * .23)];
      const want = still ? [-.35, -.1] : mouse.on ? [(mouse.x - ex) / d * m, -(mouse.y - ey) / d * m] : idle; look = still ? want : [look[0] + (want[0] - look[0]) * (1 - Math.exp(-dt * 9)), look[1] + (want[1] - look[1]) * (1 - Math.exp(-dt * 9))];
      if (!still && t > blinkAt + .28) blinkAt = t + 2 + Math.random() * 5; const b = still ? 0 : Math.max(0, 1 - Math.abs(t - blinkAt - .12) / .11);
      dimEye = ease(dimEye, over_("eye") ? 1 : 0, 6); dimMask = ease(dimMask, over_("mask") ? 1 : 0, 6); dimChair = ease(dimChair, over_("chair") ? 1 : 0, 9); held = ease(held, mouse.hold && over_("eye") ? 1 : 0, 16);
      const hb = (t % 1.15) / 1.15, beat = still ? .4 : Math.exp(-hb * 9) + .6 * Math.exp(-Math.abs(hb - .24) * 16);
      gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.clearColor(...vec(INK), 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.useProgram(prog);
      gl.uniform2f(u.size, W, H); gl.uniform2f(u.look, ...look); gl.uniform3f(u.ink, ...vec(INK)); gl.uniform3f(u.paper, ...vec(PAPER)); gl.uniform3f(u.line, ...vec(LINE)); gl.uniform3f(u.red, ...vec(RED));
      for (const [k, v] of Object.entries({ lw, cell: Math.max(3.3 * Math.min(1.5, win.devicePixelRatio || 1), 4.3 * S), time: t % 3600, day, share: at(LIT, x), phase: phaseOf(date), hit, open: Math.max(0, 1 - b) * (1 + .1 * dimEye) * (1 - held), pulse: beat, S, still: still ? 1 : 0 })) gl.uniform1f(u[k], v);
      gl.uniform1i(u.pic, 0); gl.uniform1i(u.wins, 1);
      for (const p of panels) {
        gl.uniform1f(u.kind, KIND[p.name]); gl.uniform3fv(u.L, p.L.flat()); gl.uniform4f(u.box, p.x, p.y, p.w, p.h); gl.uniform1f(u.hover, p.name === "eye" ? dimEye : p.name === "chair" ? dimChair : dimMask);
        const c = PICS[p.name] ? cover(p) : p; gl.uniform4f(u.cov, c.x, c.y, c.w, c.h); gl.uniform1f(u.tiles, p.name === "city" ? 4 : 3);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex["city-windows"]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[p.name] || tex.city);
        gl.scissor(Math.floor(p.x) - 2, Math.floor(H - p.y - p.h) - 2, Math.ceil(p.w) + 4, Math.ceil(p.h) + 4); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      pen(t, date, beat, still, bare, hit); return true;
    },
    dispose() { dead = true; const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); print.remove(); over.remove(); },
  };
};
