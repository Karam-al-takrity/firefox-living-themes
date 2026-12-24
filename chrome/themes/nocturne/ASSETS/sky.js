/* =====================================================================
   NOCTURNE - sky.js
   The pastel sky, alive. The astronaut, the laptop, the island and the
   small pixel things were modelled in code and lit by a path tracer in
   white light (tools/nocturne-toys); here the lights take the colours of
   the palette in use, so every palette lights the scene its own way.
   Real things: the time is a constellation that rearranges itself, the
   planet's day follows yours, its moon is in tonight's phase, the XP bar
   is the day so far, the level is the day of the year, and a heart is
   lost every eight hours.

   createNocturne(host, base, { coins, onCoin }) -> { resize, draw, point, press, dispose, ready }
   ===================================================================== */
"use strict";
this.createNocturne = function (host, base, opt = {}) {
  const doc = host.ownerDocument, win = doc.defaultView, HTML = "http://www.w3.org/1999/xhtml", TAU = Math.PI * 2;
  const make = (w, h) => { const c = doc.createElementNS(HTML, "canvas"); c.width = w; c.height = h; return c; };
  const glass = make(2, 2), over = make(2, 2);
  for (const c of [glass, over]) { c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;"; host.append(c); }
  const gl = glass.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL2");
  const MONO = '"Cascadia Code", "JetBrains Mono", Consolas, "Noto Sans Mono", monospace', THIN = '"Segoe UI Variable Display", "Segoe UI", "Noto Sans", system-ui, sans-serif';
  let W = 2, H = 2, S = 1, ready = false, dead = false;

  /* ------------------------------ shaders ------------------------------ */
  const VS = "#version 300 es\nvoid main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0,1);}";
  const NOISE = `
  float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
  float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }`;
  // gas, painted small and stretched: it has no edges to lose
  const GAS = `#version 300 es
  precision highp float; uniform vec2 size, look; uniform float time, day; uniform vec3 bg, main_, hot, cool; out vec4 col;${NOISE}
  void main() {
    vec2 p = (gl_FragCoord.xy - size * .5) / size.y + look * .012; p.y = -p.y; vec2 q = p * 1.5; float t = time * .006;
    vec2 w = vec2(fbm(q + vec2(t, 2.)), fbm(q + vec2(5.2, 1.3 - t))), v = vec2(fbm(q + 2.6 * w + vec2(1.7, 9.2)), fbm(q + 2.6 * w + vec2(8.3, 2.8) + t)); float f = fbm(q + 2.4 * v);
    float band = exp(-pow(p.y * .85 + p.x * .42 + .05 + (w.x - .5) * .5, 2.) * 5.5), corner = smoothstep(.35, 1.15, length(p * vec2(.62, .95)));
    vec3 c = bg * (1.5 + .5 * p.y) + cool * .035; float dens = pow(clamp(f * 1.55 - .28, 0., 1.), 1.7);
    c += main_ * dens * (.16 + .50 * band) * smoothstep(.30, .75, v.x) * 1.05; c += hot * pow(clamp(v.y * 1.5 - .42, 0., 1.), 2.) * (.12 + .42 * corner); c += cool * pow(clamp(w.y * 1.7 - .5, 0., 1.), 2.) * (.26 + .50 * band);
    c += mix(main_, vec3(1.), .5) * pow(clamp(f * 2.1 - 1.05, 0., 1.), 2.) * band * .55; c *= 1. - .62 * smoothstep(.52, .74, fbm(q * 2.3 + v * 1.4 + 7.)) * band;       // light, then dust in front of it
    c *= mix(.72, 1.05, day); c *= 1. - .55 * exp(-dot((p + vec2(0., .13)) * vec2(1.35, 2.6), (p + vec2(0., .13)) * vec2(1.35, 2.6)) * 1.8);
    col = vec4(sqrt(max(c, 0.)), 1);
  }`;
  const SKY = `#version 300 es
  precision highp float; uniform sampler2D gas; uniform vec2 size, look, sun; uniform vec3 planet, bg, main_, hot, cool; uniform vec4 shoot; uniform float time, phase, S, still; out vec4 col;${NOISE}
  mat2 R(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  vec3 aces(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  float rings(float r) { if (r < 1.34 || r > 2.18) return 0.; float a = .55 + .45 * n(vec2(r * 21., 1.)); a *= .55 + .45 * n(vec2(r * 70., 4.)); a *= 1. - .92 * smoothstep(.022, .008, abs(r - 1.82)); a *= smoothstep(1.34, 1.42, r) * smoothstep(2.18, 2.10, r); return a; }
  void main() {
    vec2 f = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y); vec3 c = texture(gas, gl_FragCoord.xy / size).rgb; c *= c;
    for (int i = 0; i < 4; i++) { float k = float(i), z = (13. + 21. * k * (.6 + .2 * k)) * S; vec2 g = (f - look * vec2(1., -1.) * (3. + 7. * k) * S + k * 371.) / z, id = floor(g); float r = h(id + k * 17.); if (r < .76) continue; vec2 o = .2 + .6 * vec2(h(id + 5.3), h(id + 9.1)); float d = length(fract(g) - o) * z, m = pow((r - .76) / .24, 5.) , tw = .65 + .35 * sin(time * (.7 + 2.6 * h(id + 2.)) + r * 60.); float s = (.40 + .85 * m + .13 * k) * max(S, .7); vec3 tint = mix(vec3(1.), h(id + 4.) > .6 ? hot : main_, .45); c += tint * smoothstep(s + .8, s - .5, d) * (.16 + 1.1 * m) * tw; if (m > .55 && k > 1.5) { vec2 e = abs((fract(g) - o) * z); c += tint * tw * m * .55 * (exp(-e.x * 1.4 / S) * exp(-e.y * .22 / S) + exp(-e.y * 1.4 / S) * exp(-e.x * .22 / S)); } }
    // a shooting star: head, tail, age
    { vec2 a = shoot.xy, q = f - a; vec2 dir = normalize(vec2(-.86, .5)); float l = dot(q, -dir), w = abs(dot(q, vec2(-dir.y, dir.x))), L = 190. * S; if (l > -4. && l < L) c += mix(hot, vec3(1.), .6) * shoot.z * pow(1. - max(l, 0.) / L, 2.) * smoothstep(2.6 * S * (1. - max(l, 0.) / L) + .8, 0., w) * 1.7; c += hot * shoot.z * .5 * exp(-dot(q, q) / (70. * S * S)); }
    // the planet, its ring and its moon
    vec2 p = (f - planet.xy) / planet.z; p.y = -p.y;
    if (dot(p, p) < 9.) {
      float px = 1.2 / planet.z; mat2 tilt = R(.36); vec2 q = tilt * p; const float inc = .27; float d = length(q); vec3 L = normalize(vec3(sun.x, .42, sun.y));
      c += mix(main_, cool, .5) * .16 * exp(-max(d - 1., 0.) * 3.2);
      vec2 rp = vec2(q.x, q.y / inc); float rr = length(rp), ra = rings(rr); vec3 P3 = vec3(q.x, q.y, -q.y / inc * sqrt(1. - inc * inc)); float b = dot(P3, L), sh = length(P3 - L * b); float rs = b < 0. ? smoothstep(.93, 1.05, sh) : 1.; vec3 rc = mix(mix(main_, vec3(1.), .25), mix(hot, vec3(1.), .3), smoothstep(1.4, 2.1, rr + .1 * n(vec2(rr * 9., 2.)))) * (.10 + .80 * rs) * (.75 + .4 * n(vec2(atan(rp.y, rp.x) * 60., rr * 90.)));
      // moon
      float ma = still > .5 ? 2.5 : time * .035 + 2.5; vec3 mp = vec3(cos(ma) * 2.62, sin(ma) * 2.62 * inc, -sin(ma)); vec2 mq = (q - mp.xy) / .135; float md = length(mq); vec4 moon = vec4(0); if (md < 1.2) { vec3 N = vec3(mq, sqrt(max(0., 1. - md * md))); N.xy = transpose(tilt) * N.xy; float l = smoothstep(-.05, .3, dot(N, normalize(vec3(sin(phase), .12, -cos(phase))))); float cr = fbm(N.xy * 3.4 + 4.); moon = vec4(mix(hot, vec3(1.), .55) * (.05 + .9 * l) * (.65 + .6 * cr), smoothstep(1. + px / .135, 1. - px / .135, md)); }
      if (mp.z < 0.) c = mix(c, moon.rgb, moon.a);
      if (q.y > 0.) c = mix(c, rc, ra * .88);
      float disc = smoothstep(1. + px, 1. - px, d);
      if (disc > 0.) { vec3 N = vec3(q, sqrt(max(0., 1. - d * d))); mat2 ax = R(inc); vec3 G = N; G.yz = transpose(ax) * G.yz; float lat = asin(clamp(G.y, -1., 1.)), lon = atan(G.x, G.z) + time * .02; float wv = fbm(vec2(lon * 1.6, lat * 5.)) - .5, bd = lat * 6.5 + wv * 1.7, s1 = n(vec2(bd, 3.)), s2 = n(vec2(bd * 2.7 + 9., lon * .6)); vec3 pc = mix(mix(cool, main_, smoothstep(.3, .72, s1)), mix(vec3(1.), main_, .25), smoothstep(.5, .9, s2) * .75); pc = mix(pc, cool * .55, smoothstep(.68, .9, n(vec2(bd * 1.3 + 30., lon))) * .6); vec2 st = vec2(mod(lon + 1.2, 6.2832) - 3.14, lat + .34) * vec2(1.6, 3.4); float sp = length(st + .2 * wv); pc = mix(pc, mix(hot, vec3(1.), .45), smoothstep(.55, .3, sp) * .8); pc *= .93 + .14 * sin(sp * 22.) * smoothstep(.8, .2, sp);
        float l = dot(N, L), lit = smoothstep(-.18, .95, l); float t = -N.y / max(L.y, .05); vec3 hp = vec3(q.x, q.y, N.z); float k0 = (hp.y * sqrt(1. - inc * inc) + hp.z * inc), k1 = (L.y * sqrt(1. - inc * inc) + L.z * inc), tt = -k0 / k1; vec3 X = hp + L * tt; float shd = tt > 0. ? rings(length(X)) : 0.; lit *= 1. - .62 * shd; float fr = pow(1. - N.z, 2.6);
        vec3 body = pc * (lit * 1.12 + .035) + mix(hot, vec3(1.), .2) * fr * (.10 + .75 * smoothstep(-.3, .7, l)) + pc * bg * 1.3; c = mix(c, body, disc); }
      if (q.y <= 0.) c = mix(c, rc, ra * .92);
      if (mp.z >= 0.) c = mix(c, moon.rgb, moon.a);
    }
    vec2 v = gl_FragCoord.xy / size - .5; c *= 1. - .5 * smoothstep(.4, .95, length(v * vec2(1.1, 1.))); c = pow(aces(c * 1.15), vec3(1. / 2.2)); c += (h(gl_FragCoord.xy + fract(time * 7.) * 91.) - .5) / 110.; col = vec4(c, 1);
  }`;
  // toys
  const TV = `#version 300 es
  uniform vec2 size; uniform vec4 at; uniform float turn; out vec2 uv; out vec2 loc;
  void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = q; vec2 p = (q - .5) * at.zw; loc = p; float c = cos(turn), s = sin(turn); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + at.xy; gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0, 1); }`;
  const TF = `#version 300 es
  precision highp float; in vec2 uv; in vec2 loc; uniform sampler2D pic, term; uniform vec4 cell, at; uniform vec3 key, rimA, rimB, air, glow; uniform vec2 eyes; uniform float tiles, kind, shut, happy, grey, fade, time; out vec4 col;
  mat2 R(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  vec3 aces(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  vec3 tile(float k) { vec2 u = clamp(uv, vec2(.004), vec2(.996)); u = cell.xy + u * cell.zw; return texture(pic, vec2(u.x, (u.y + k) / tiles)).rgb; }
  vec3 lin(float k) { return pow(tile(k), vec3(2.2)) * 1.5; }
  void main() {
    float a = tile(tiles - 1.).r; a = smoothstep(.03, .97, a); vec3 c = lin(0.) * key + lin(1.) * rimA + lin(2.) * rimB + lin(3.) * air; float asp = at.z / at.w; vec2 p = (uv - .5) * vec2(asp, -1.) * 2.;
    if (kind > .5 && kind < 1.5) {          // the astronaut's eyes, behind the visor
      vec2 q = (uv - vec2(.418, .281)) * vec2(asp, 1.) - eyes * vec2(.030, .018); q = R(.17) * q; for (int i = 0; i < 2; i++) { vec2 e = q - vec2(i == 0 ? -.062 : .062, 0.); float d; if (happy > .5) { e.y += .008; d = abs(length(e) - .024) - .0065; d = max(d, e.y - .002); } else { vec2 b = abs(e) - vec2(.0105, .027 * (1. - shut) + .002); d = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .006; } c += glow * (smoothstep(.003, -.003, d) * 1.9 + .22 * exp(-max(d, 0.) * 55.)); }
    } else if (kind > 1.5 && kind < 2.5) {  // the laptop's screen
      c += lin(4.) * glow * 1.25; vec3 o = vec3(0., 1.9, 8.), t = vec3(0., -.30, 0.), fw = normalize(t - o), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw), d = normalize(fw + (rt * p.x + up * p.y) * 1.20 / 8.2);
      o -= vec3(-.06, -.185, .12); o.xz = R(-.16) * o.xz; d.xz = R(-.16) * d.xz; o -= vec3(0., .035, -.45); o.yz = R(-.30) * o.yz; d.yz = R(-.30) * d.yz; o.y -= .482; float k = (.029 - o.z) / d.z; vec2 s = (o + d * k).xy / vec2(.655, .395);
      if (abs(s.x) < 1. && abs(s.y) < 1.) { vec3 x = texture(term, vec2(s.x * .5 + .5, .5 - s.y * .5)).rgb; x *= x; x *= .93 + .07 * sin((s.y * 80. + time * 2.) * 3.14); vec2 e = smoothstep(vec2(1.), vec2(.97), abs(s)); c = mix(c, c + x * 1.5, e.x * e.y); }
    }
    c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * .22, grey); c = pow(aces(c), vec3(1. / 2.2)); col = vec4(c * a, a) * fade;
  }`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader"); return s; };
  function program(v, f) { const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, v)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link"); return { p, u: new Proxy({}, { get: (t, k) => k in t ? t[k] : (t[k] = gl.getUniformLocation(p, k)) }) }; }
  const gas = program(VS, GAS), sky = program(VS, SKY), toy = program(TV, TF); gl.bindVertexArray(gl.createVertexArray());
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return t; };
  const small = { t: texture(), f: gl.createFramebuffer(), w: 0, h: 0 }, TOYS = { astronaut: [840 / 960, 5], laptop: [1200 / 800, 6], island: [1320 / 600, 5], bits: [4, 5] }, tex = {};
  const loaded = Promise.all(Object.keys(TOYS).map(name => new Promise((yes, no) => {
    const img = doc.createElementNS(HTML, "img"); img.onerror = () => no(new Error("missing " + name));
    img.onload = () => (img.decode ? img.decode() : Promise.resolve()).then(() => { if (!dead) { gl.activeTexture(gl.TEXTURE0); tex[name] = texture(); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2); gl.generateMipmap(gl.TEXTURE_2D); } yes(); }).catch(no);
    img.src = base + "toys/" + name + ".webp";
  }))).then(() => { ready = true; });

  /* ------------------------------ the palette ------------------------------ */
  const probe = doc.createElementNS(HTML, "span"); probe.style.display = "none"; host.append(probe);
  const FALL = { bg: "#16121c", main: "#ffb3d9", hot: "#b3e5ff", cool: "#d9c2ff", star: "#fff0a8", text: "#fdf6ff", muted: "#ad9fbd" }, css = {}, rgb = {};
  let tintAt = -9;
  function tint(t) {
    if (Math.abs(t - tintAt) < 1) return; tintAt = t;
    for (const k in FALL) { probe.style.color = `var(--nc-${k}, ${FALL[k]})`; const s = win.getComputedStyle(probe).color, m = (s.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number), c = (s.startsWith("color(") ? m.slice(0, 3) : m.slice(0, 3).map(x => x / 255)); rgb[k] = c.map(x => Math.pow(Math.max(0, x), 2.2)); css[k] = c.map(x => Math.round(x * 255)).join(); }
  }
  const ink = (k, a = 1) => `rgba(${css[k]},${a})`, blend = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), times = (a, k) => a.map(x => x * k);
  // pastels make weak lights: push them away from grey
  const strong = c => { const m = (c[0] + c[1] + c[2]) / 3; return c.map(x => Math.max(0, m + (x - m) * 1.9)); };

  /* ------------------------------ the star clock ------------------------------ */
  const DIGITS = [
    [[.5, 0], [.9, .15], [1, .5], [.9, .85], [.5, 1], [.1, .85], [0, .5], [.1, .15], [.5, 0]], [[.12, .22], [.55, 0], [.55, .34], [.55, .67], [.55, 1]],
    [[.04, .22], [.28, .02], [.74, .03], [.97, .26], [.8, .52], [.4, .76], [.02, 1], [.5, 1], [1, 1]], [[.05, .1], [.45, 0], [.9, .13], [.86, .36], [.42, .47], [.92, .62], [.95, .86], [.5, 1], [.03, .9]],
    [[.74, 1], [.74, .7], [.74, .34], [.74, 0], [.36, .36], [0, .7], [.42, .7], [1, .7]], [[.92, 0], [.5, 0], [.12, .01], [.07, .42], [.5, .37], [.95, .57], [.93, .85], [.5, 1], [.03, .91]],
    [[.86, .04], [.44, .14], [.12, .42], [.02, .72], [.24, .97], [.7, .98], [.97, .74], [.74, .5], [.34, .5], [.04, .68]], [[0, 0], [.5, 0], [1, 0], [.74, .36], [.52, .68], [.38, 1]],
    [[.5, .47], [.12, .3], [.2, .06], [.5, 0], [.8, .06], [.88, .3], [.5, .47], [.97, .7], [.82, .95], [.5, 1], [.18, .95], [.03, .7], [.5, .47]], [[.96, .33], [.66, .51], [.25, .49], [.03, .27], [.26, .02], [.72, .02], [.96, .33], [.9, .62], [.6, .9], [.2, .98]]];
  const SLOT = [-2.62, -1.37, .37, 1.62], slots = SLOT.map(() => ({ now: -1, old: -1, at: -9 }));
  let sprite = null, spriteKey = "";
  function starSprite() { const key = css.text + css.main; if (sprite && spriteKey === key) return sprite; spriteKey = key; sprite = make(128, 128); const c = sprite.getContext("2d"); let q = c.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, ink("main", .75)); q.addColorStop(.18, ink("main", .28)); q.addColorStop(1, ink("main", 0)); c.fillStyle = q; c.fillRect(0, 0, 128, 128); c.fillStyle = ink("text", 1); for (const [a, b] of [[60, 3.4], [3.4, 60]]) { c.beginPath(); c.moveTo(64 - a, 64); c.quadraticCurveTo(64, 64, 64, 64 - b); c.quadraticCurveTo(64, 64, 64 + a, 64); c.quadraticCurveTo(64, 64, 64, 64 + b); c.quadraticCurveTo(64, 64, 64 - a, 64); c.fill(); } c.beginPath(); c.arc(64, 64, 11, 0, TAU); c.fill(); return sprite; }
  const g = over.getContext("2d"), hash = x => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
  function clock(t, date, cx, cy, h, still) {
    const s = String(date.getHours()).padStart(2, "0") + String(date.getMinutes()).padStart(2, "0"), w = h * .60, im = starSprite(); g.lineCap = g.lineJoin = "round";
    slots.forEach((k, i) => {
      const d = +s[i]; if (k.now !== d) { k.old = still ? -1 : k.now; k.now = d; k.at = still ? -9 : t; }
      const P = DIGITS[d], O = k.old < 0 ? null : DIGITS[k.old], u = Math.min(1, (t - k.at) / 1.5), x0 = cx + SLOT[i] * w, y0 = cy - h / 2, pts = P.map((p, j) => {
        const e0 = Math.max(0, Math.min(1, u * 1.5 - .5 * hash(j + i * 7))), e = e0 * e0 * (3 - 2 * e0), o = O ? O[Math.min(O.length - 1, Math.round(j * (O.length - 1) / (P.length - 1)))] : [hash(j * 3 + i) * 3 - 1, hash(j * 5 + i) * 2.4 - .7], arc = Math.sin(e * Math.PI) * (.28 * (hash(j + i * 3) - .5));
        const bob = still ? 0 : Math.sin(t * .8 + j * 1.7 + i) * .006; return [x0 + (o[0] + (p[0] - o[0]) * e + arc) * w, y0 + (o[1] + (p[1] - o[1]) * e + arc * .7 + bob) * h]; });
      const line = Math.max(0, u * 2 - 1), gr = g.createLinearGradient(x0, y0, x0 + w, y0 + h); gr.addColorStop(0, ink("hot")); gr.addColorStop(.55, ink("text")); gr.addColorStop(1, ink("main"));
      if (line > 0) for (const [lw, a] of [[13, .10], [6.5, .20], [2.6, .95]]) { g.globalAlpha = a * line; g.strokeStyle = lw > 3 ? ink("main") : gr; g.lineWidth = lw * S; g.beginPath(); pts.forEach((p, j) => j ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); }
      g.globalCompositeOperation = "lighter"; pts.forEach((p, j) => { const z = (26 + 26 * hash(j * 2.3 + d + i)) * S * (still ? 1 : .86 + .2 * Math.sin(t * (1.4 + hash(j) * 2) + j * 2 + i)) * (1 + .7 * Math.sin(Math.min(1, u) * Math.PI)); g.globalAlpha = .95; g.drawImage(im, p[0] - z / 2, p[1] - z / 2, z, z); }); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    });
    g.globalCompositeOperation = "lighter"; for (const y of [-.17, .17]) { const z = 44 * S * (still ? 1 : .8 + .25 * Math.abs(Math.cos(t * Math.PI / 2))); g.drawImage(im, cx - z / 2, cy + y * h - z / 2, z, z); } g.globalCompositeOperation = "source-over";
  }

  /* ------------------------------ words ------------------------------ */
  const LINES = ["compiling dreams...", "press start to continue", 'git commit -m "reached orbit"', "it works on my machine", "while (alive) { explore(); }", "loading next level...", "achievement unlocked: new tab"];
  const typed = (s, t) => t < s.length / 14 ? s.slice(0, Math.floor(t * 14)) : s;
  const term = make(512, 316), tg = term.getContext("2d"), termTex = (gl.activeTexture(gl.TEXTURE0), texture()); let termAt = -9;
  function terminal(t, date, still, bare) {
    if (!still && Math.abs(t - termAt) < .11) return; termAt = t; const k = still ? 11 : t % 19, two = v => String(v).padStart(2, "0"), clockLine = `${date.toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })} ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
    tg.fillStyle = "#0a0812"; tg.fillRect(0, 0, 512, 316); ["main", "star", "hot"].forEach((c, i) => { tg.fillStyle = ink(c); tg.beginPath(); tg.arc(22 + i * 21, 21, 6, 0, TAU); tg.fill(); }); tg.font = `600 22px ${MONO}`; tg.textBaseline = "alphabetic";
    const rows = [["$ npm run night", 0], ["✓ compiled 42 stars", 1.7, "star"], ["✓ moon in orbit", 2.3, "star"], bare ? ["$ whoami", 4] : ["$ date", 4], bare ? ["an astronaut", 5.2, "hot"] : [clockLine, 5.2, "hot"], ["$ play --again", 8.5], ["❤ ready player one", 10.4, "main"]]; let y = 66, last = null;
    for (const [s, at, c] of rows) { if (k < at) break; const cmd = s[0] === "$", v = cmd ? "$ " + typed(s.slice(2), k - at) : s; if (cmd) { tg.fillStyle = ink("main"); tg.fillText("$", 22, y); tg.fillStyle = ink("text"); tg.fillText(v.slice(2), 48, y); } else { tg.fillStyle = ink(c); tg.fillText(v, 22, y); } last = [22 + (cmd ? 26 + tg.measureText(v.slice(2)).width : tg.measureText(v).width), y]; y += 37; }
    if (last && (still || t % 1 < .55)) { tg.fillStyle = ink("hot"); tg.fillRect(last[0] + 5, last[1] - 18, 12, 23); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, termTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, term);
  }
  const words = (s, x, y, font, fill, gap) => { g.font = font; if ("letterSpacing" in g) g.letterSpacing = (gap || 0) + "px"; g.fillStyle = fill; g.fillText(s, x + (gap || 0) / 2, y); if ("letterSpacing" in g) g.letterSpacing = "0px"; };

  /* ------------------------------ things that float ------------------------------ */
  const body = () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0 }), float = { planet: body(), astronaut: body(), laptop: body(), island: body() };
  const mouse = { x: 0, y: 0, on: false, hold: false }; let look = [0, 0], coins = opt.coins || 0, t0 = null, shut = 0, blinkAt = 2, shootAt = -9, shootFrom = [0, 0], nextShoot = 4;
  const coin = Array.from({ length: 5 }, (_, i) => ({ i, gone: -99 })), pops = [], pal = { x: -.3, y: 0, vy: 0, dir: 1, to: .3, think: 0, walk: 0 };
  let place = {};
  function layout() {
    const tall = W / H < 1.2; S = Math.min(H, W * (tall ? .80 : .60)) / 900; const P = tall ? { planet: [.24, .12, .085], astronaut: [.77, .56, .46], laptop: [.27, .66, .38], island: [.56, .89, .22], text: [.5, .33] } : { planet: [.180, .235, .118], astronaut: [.850, .405, .60], laptop: [.185, .745, .46], island: [.625, .855, .25], text: [.5, .275] }, U = S * 900;
    place = Object.fromEntries(Object.entries(P).map(([k, [x, y, z]]) => [k, { x: x * W, y: y * H, z: (z || 0) * U }]));
  }
  const spotOf = (k, t, still) => { const p = place[k], f = float[k], i = { planet: 0, astronaut: 1, laptop: 2, island: 3 }[k], b = still ? 0 : 1; return { x: p.x + f.x + look[0] * -(6 + i * 5) * S, y: p.y + f.y + look[1] * (4 + i * 3) * S + b * Math.sin(t * (.52 + .09 * i) + i * 2) * [3, 13, 6, 5][i] * S, a: f.a + b * Math.sin(t * (.34 + .05 * i) + i) * [0, .055, .018, .010][i], z: p.z }; };
  function physics(t, dt) {
    for (const k in float) { const f = float[k], p = place[k], dx = p.x + f.x - mouse.x, dy = p.y + f.y - mouse.y, d = Math.hypot(dx, dy) || 1, R = p.z * (k === "planet" ? 1.7 : k === "island" ? 0 : .55); if (mouse.on && d < R) { const q = (1 - d / R) * 150 * S; f.vx += dx / d * q * dt * 3; f.vy += dy / d * q * dt * 3; f.va += (dx / d) * .5 * dt * (k === "planet" ? 0 : 1); } f.vx += (-f.x * 3.2 - f.vx * 1.5) * dt; f.vy += (-f.y * 3.2 - f.vy * 1.5) * dt; f.va += (-Math.sin(f.a) * 1.5 - f.va * .75) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; }
  }
  const coinAt = (c, isle, t) => { const f = (c.i - 2) / 2, w = isle.z * 2.2; return [isle.x + f * w * .34, isle.y - isle.z * (.70 - .14 * f * f) + Math.sin(t * 1.6 + c.i) * 4 * S]; };
  function take(c, x, y, t) { c.gone = t; coins++; pops.push({ x, y, at: t }); if (opt.onCoin) opt.onCoin(coins); }

  /* ------------------------------ drawing ------------------------------ */
  function sprite_(name, x, y, h, a, o = {}) {
    const [asp, tiles] = TOYS[name], u = toy.u, sheet = name === "bits"; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[name]);
    gl.uniform4f(u.at, x, y, sheet ? h : h * asp, h); gl.uniform1f(u.turn, a); gl.uniform1f(u.tiles, tiles); gl.uniform4f(u.cell, sheet ? (o.col + .012) / 8 : 0, sheet ? (o.row + .012) / 2 : 0, sheet ? .976 / 8 : 1, sheet ? .976 / 2 : 1);
    gl.uniform1f(u.kind, name === "astronaut" ? 1 : name === "laptop" ? 2 : 0); gl.uniform1f(u.grey, o.grey || 0); gl.uniform1f(u.fade, o.fade === undefined ? 1 : o.fade); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  layout();
  const dayOfYear = d => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);

  return {
    canvas: glass, loaded,
    get ready() { return ready; }, get error() { return gl.getError(); }, get coins() { return coins; },
    resize(w, h) { if (w === W && h === H) return; W = glass.width = over.width = w; H = glass.height = over.height = h; layout(); },
    // the stars gather again
    gather() { for (const k of slots) k.now = -1; },
    // pointer in canvas pixels; null when it leaves
    point(x, y) { if (x === null) { mouse.on = false; return; } mouse.x = x; mouse.y = y; mouse.on = true; },
    // press a floating thing to give it a spin, the sky for a shooting star
    press(on) { mouse.hold = on; if (!on || t0 === null) return; for (const k of ["astronaut", "laptop"]) { const p = place[k], f = float[k]; if (Math.hypot(p.x + f.x - mouse.x, p.y + f.y - mouse.y) < p.z * .42) { f.va += (mouse.x < p.x + f.x ? 1 : -1) * (k === "astronaut" ? 3.4 : 1.1); f.vy -= 60 * S; return; } } shootAt = t0; shootFrom = [mouse.x, mouse.y]; },
    // still: one finished picture, nothing in motion. bare: without anything that tells the time
    draw(now, date, still, bare) {
      if (!ready) return false;
      const t = still ? 12 : now / 1000, dt = still || t0 === null ? 0 : Math.max(0, Math.min(.05, t - t0)); t0 = t; tint(still ? now : t); if (still) tintAt = -9;
      const hr = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600, ang = (hr - 12) / 24 * TAU, day = .5 + .5 * Math.cos(ang), phase = ((((date.getTime() / 86400000 - 10962.7597) / 29.530588853) % 1) + 1) % 1 * TAU;
      const want = mouse.on && !still ? [mouse.x / W * 2 - 1, 1 - mouse.y / H * 2] : [0, 0], k = 1 - Math.exp(-dt * 3); look = still ? [0, 0] : look.map((v, i) => v + (want[i] - v) * k);
      if (still) { for (const f of Object.values(float)) Object.assign(f, body()); Object.assign(pal, { x: -.28, y: 0, dir: 1, walk: 0 }); } else physics(t, dt);
      if (!still && t > nextShoot) { shootAt = t; shootFrom = [W * (.35 + .6 * Math.random()), H * .5 * Math.random()]; nextShoot = t + 9 + Math.random() * 16; }
      const sk = (t - shootAt) / .9, shoot = sk >= 0 && sk < 1 && !still ? [shootFrom[0] - .86 * sk * 560 * S, shootFrom[1] + .5 * sk * 560 * S, Math.sin(sk * Math.PI), 0] : [-999, -999, 0, 0];
      const { bg, main, hot, cool } = rgb, pl = spotOf("planet", t, still);
      // gas
      const w = Math.max(2, Math.ceil(W / 4)), h = Math.max(2, Math.ceil(H / 4)); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
      if (small.w !== w || small.h !== h) { small.w = w; small.h = h; gl.bindTexture(gl.TEXTURE_2D, small.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, small.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small.t, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.f); gl.viewport(0, 0, w, h); gl.useProgram(gas.p); let u = gas.u; gl.uniform2f(u.size, w, h); gl.uniform2f(u.look, ...look); gl.uniform1f(u.time, t % 7200); gl.uniform1f(u.day, day); gl.uniform3f(u.bg, ...bg); gl.uniform3f(u.main_, ...strong(main).map(x => x * .42)); gl.uniform3f(u.hot, ...strong(hot).map(x => x * .42)); gl.uniform3f(u.cool, ...strong(cool).map(x => x * .42)); gl.drawArrays(gl.TRIANGLES, 0, 3);
      // sky
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(sky.p); u = sky.u; gl.bindTexture(gl.TEXTURE_2D, small.t); gl.uniform1i(u.gas, 0); gl.uniform2f(u.size, W, H); gl.uniform2f(u.look, ...look); gl.uniform2f(u.sun, -.75 + .35 * Math.sin(ang), .18 + .55 * day); gl.uniform3f(u.planet, pl.x, pl.y, pl.z); gl.uniform4f(u.shoot, ...shoot);
      gl.uniform1f(u.time, t % 7200); gl.uniform1f(u.phase, phase); gl.uniform1f(u.S, S); gl.uniform1f(u.still, still ? 1 : 0); gl.uniform3f(u.bg, ...bg); gl.uniform3f(u.main_, ...main); gl.uniform3f(u.hot, ...hot); gl.uniform3f(u.cool, ...cool); gl.drawArrays(gl.TRIANGLES, 0, 3);
      // toys
      terminal(t, date, still, bare); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(toy.p); u = toy.u; gl.uniform2f(u.size, W, H); gl.uniform1i(u.pic, 0); gl.uniform1i(u.term, 1); gl.uniform1f(u.time, t % 60);
      gl.uniform3f(u.key, ...times(blend([1, .97, .98], main, .22), .80)); gl.uniform3f(u.rimA, ...times(strong(main), 1.15)); gl.uniform3f(u.rimB, ...times(strong(hot), 1.3)); gl.uniform3f(u.air, ...times(blend(cool, bg, .3), .62)); gl.uniform3f(u.glow, ...times(blend(strong(hot), [1, 1, 1], .15), 1.05));
      if (!still && t > blinkAt + .22) blinkAt = t + 1.8 + Math.random() * 4; shut = still ? 0 : Math.max(0, 1 - Math.abs(t - blinkAt - .1) / .09); const as = spotOf("astronaut", t, still), ex = mouse.x - as.x + as.z * .08, ey = mouse.y - as.y + as.z * .22, ed = Math.hypot(ex, ey) || 1, near = mouse.on && !still && ed < as.z * .32;
      gl.uniform2f(u.eyes, ...(mouse.on && !still ? [ex / ed * Math.min(1, ed / (as.z * .5)), ey / ed * Math.min(1, ed / (as.z * .5))] : [still ? -.3 : Math.sin(t * .4) * .6, Math.sin(t * .27) * .3])); gl.uniform1f(u.shut, shut); gl.uniform1f(u.happy, near ? 1 : 0);
      const lp = spotOf("laptop", t, still), is = spotOf("island", t, still); sprite_("laptop", lp.x, lp.y, lp.z, lp.a); sprite_("island", is.x, is.y, is.z, is.a);
      // coins
      const cs = 58 * S; for (const c of coin) { const [x, y] = coinAt(c, is, still ? 0 : t), age = t - c.gone; if (still || age > 7) { const a = still ? 0 : (t * 1.1 + c.i * .23) % 1; sprite_("bits", x, y, cs * 1.45, 0, { row: 0, col: Math.floor(a * 8) % 8, fade: still ? 1 : Math.min(1, (age - 7) * 2) }); if (!still && age > 7.5 && mouse.on && Math.hypot(mouse.x - x, mouse.y - y) < 40 * S) take(c, x, y, t); } }
      // the critter
      { const w = is.z * 2.2 * .40, over_ = mouse.on && Math.abs(mouse.x - is.x) < w * 1.4 && mouse.y > is.y - is.z * 1.7, size_ = 74 * S; if (!still) { pal.think -= dt; if (over_) pal.to = Math.max(-1, Math.min(1, (mouse.x - is.x) / w)); else if (pal.think < 0) { pal.to = Math.random() * 1.9 - .95; pal.think = 2.5 + Math.random() * 4; } const d = pal.to - pal.x; if (Math.abs(d) > .03) { pal.dir = Math.sign(d); pal.x += pal.dir * dt * (over_ ? .62 : .27); pal.walk += dt; } const px = is.x + pal.x * w; if (pal.y === 0) for (const c of coin) { const [x] = coinAt(c, is, t); if (t - c.gone > 7.6 && Math.abs(x - px) < 9 * S && Math.random() < .12) pal.vy = 470 * S; } if (pal.vy || pal.y > 0) { pal.y += pal.vy * dt; pal.vy -= 1150 * S * dt; if (pal.y <= 0) { pal.y = 0; pal.vy = 0; } for (const c of coin) { const [x, y] = coinAt(c, is, t); if (t - c.gone > 7.6 && Math.abs(x - px) < 34 * S && Math.abs(y - (is.y - is.z * .36 - pal.y)) < 34 * S) take(c, x, y, t); } } }
        const up = pal.y > 0 ? 1 : Math.floor(pal.walk * 7) % 2; sprite_("bits", is.x + pal.x * w, is.y - is.z * .335 - pal.y, size_ * 1.45, 0, { row: 1, col: (pal.dir > 0 ? 0 : 4) + up }); }
      sprite_("astronaut", as.x, as.y, as.z, as.a);
      if (!bare) { const hx = as.x + as.z * .02, left = 3 - Math.floor(hr / 8); for (let i = 0; i < 3; i++) { const dying = i === left - 1, beat = still ? 1 : 1 + (dying ? .11 : .05) * Math.pow(Math.max(0, Math.sin(t * 2.6 - i * .5)), 6); sprite_("bits", hx + (i - 1) * 44 * S, as.y - as.z * .555, 62 * S * beat, 0, { row: 1, col: 2, grey: i < left ? 0 : 1, fade: i < left ? 1 : .75 }); } }
      // words
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.textAlign = "center"; g.textBaseline = "alphabetic"; const cx = place.text.x, cy = place.text.y, ch = 168 * S;
      const gr = g.createLinearGradient(cx - 190 * S, 0, cx + 190 * S, 0), sh = still ? 0 : t * .05 % 1; for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, ink(["hot", "text", "main", "cool"][Math.floor((i / 6 + sh) * 4) % 4]));
      if (bare) words("nocturne", cx, cy + 40 * S, `200 ${104 * S}px ${THIN}`, gr, 15 * S); else { clock(t, date, cx, cy, ch, still); words("nocturne", cx, cy + 166 * S, `200 ${50 * S}px ${THIN}`, gr, 11 * S); words(date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), cx, cy + 199 * S, `400 ${17 * S}px ${THIN}`, ink("muted"), .6 * S); }
      const li = still ? 0 : Math.floor(t / 5.5) % LINES.length, lt = still ? 9 : t % 5.5, s = typed(LINES[li], lt), y = cy + (bare ? 104 : 243) * S; g.font = `600 ${19 * S}px ${MONO}`; const full = g.measureText("> " + LINES[li]).width, x0 = cx - full / 2; g.textAlign = "left"; g.fillStyle = ink("main"); g.fillText("❯", x0, y); g.fillStyle = ink("text"); g.fillText(s, x0 + g.measureText("> ").width, y); if (still || t % 1 < .55) { g.fillStyle = ink("hot"); g.fillRect(x0 + g.measureText("> " + s).width + 3 * S, y - 16 * S, 10 * S, 20 * S); }
      if (!bare) { const bw = 210 * S, by = cy + 268 * S, bx = cx - bw / 2, q = hr / 24; g.font = `600 ${12.5 * S}px ${MONO}`; g.fillStyle = ink("muted"); g.textAlign = "right"; g.fillText("LVL " + dayOfYear(date), bx - 13 * S, by + 9 * S); g.textAlign = "left"; g.fillText("COINS " + coins, bx + bw + 13 * S, by + 9 * S); const pill = (x, w, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, by, w, 10 * S, 5 * S); g.fill(); }; pill(bx, bw, ink("text", .13)); const xg = g.createLinearGradient(bx, 0, bx + bw, 0); xg.addColorStop(0, ink("star")); xg.addColorStop(1, ink("main")); pill(bx, Math.max(10 * S, bw * q), xg); g.textAlign = "center"; }
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i], a = (t - p.at) / 1.1; if (a > 1) { pops.splice(i, 1); continue; } g.globalAlpha = 1 - a * a; g.textAlign = "center"; words("+1", p.x, p.y - 20 * S - a * 44 * S, `800 ${24 * S}px ${MONO}`, ink("star")); for (let j = 0; j < 7; j++) { const r = a * 46 * S, q = j / 7 * TAU + p.at; g.fillRect(p.x + Math.cos(q) * r - 2.5 * S, p.y + Math.sin(q) * r - 2.5 * S, 5 * S * (1 - a), 5 * S * (1 - a)); } g.globalAlpha = 1; }
      return true;
    },
    dispose() { dead = true; const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); glass.remove(); over.remove(); probe.remove(); },
  };
};
