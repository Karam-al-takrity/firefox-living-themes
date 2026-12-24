/* =====================================================================
   RELICS - room.js
   The room was modelled in code and lit by a small path tracer
   (tools/relics-room), one picture per light in assets/light/. This file
   mixes those lights live: the lantern swings and flickers and its
   shadows move with it, the moon is in its real phase, the sky follows
   the hour, and the branch and the crow throw their shadows on the floor.
   The time is inked on the lantern.

   createRelics(host, base) -> { resize, draw, point, press, light, dispose, ready }
   ===================================================================== */
"use strict";
this.createRelics = function (host, base) {
  const doc = host.ownerDocument, win = doc.defaultView, HTML = "http://www.w3.org/1999/xhtml", TAU = Math.PI * 2;
  const make = (w, h) => { const c = doc.createElementNS(HTML, "canvas"); c.width = w; c.height = h; return c; };
  const glass = make(2, 2), over = make(2, 2);
  for (const c of [glass, over]) { c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;"; host.append(c); }
  const gl = glass.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL2");
  const LIGHTS = ["lamp", "lamp-left", "lamp-right", "moon", "sky", "john", "fill", "mask"];
  let W = 2, H = 2, ready = false, dead = false;

  // same numbers as room.glsl
  const SWING = 0.2, WIN = [0, 0.4], WR = 1.27, PANE = 1.5;

  /* ------------------------------ shaders ------------------------------ */
  const VS = "#version 300 es\nvoid main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0,1);}";
  const FS = `#version 300 es
  precision highp float;
  uniform sampler2D lamp, lampL, lampR, moon, sky, john, fill, mask, land, near, ink;
  uniform vec2 size, fit, shift, look;
  uniform float time, theta, flame, awake, dark, phase, day, lit, told;
  uniform vec3 top, low, skyLight, beamLight;
  out vec4 col;
  const vec3 CAM = vec3(0, .9, 8.5), AIM = vec3(0, -.12, 0), MOON = normalize(vec3(.22, .85, -.48)), PIVOT = vec3(2.2, 2.75, .8), LAMP = vec3(.4, .52, .4), CUP = vec3(1.456, -.62, .85);
  const vec2 WIN = vec2(0, .4); const float WR = 1.27, HALF = 2.3, DROP = 1.72, PANE = 1.5;
  float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
  float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
  vec3 get(sampler2D t, vec2 uv, float s) { return pow(texture(t, uv).rgb, vec3(2.4)) * s; }
  vec3 outside(vec2 q) {                                     // q: window plane, centre 0
    vec2 far = q + look * .035;
    vec3 c = mix(low, top, smoothstep(-1.0, 1.25, far.y));
    float cl = fbm(vec2(far.x * 1.1 + time * .012, far.y * 3.2)), stars = 0.;
    vec2 g = far * 22., id = floor(g); float r = h(id); if (r > .87) { vec2 o = vec2(h(id + 3.), h(id + 9.)) * .7 + .15; stars = smoothstep(.09, .0, length(fract(g) - o)) * (r - .87) * 9. * (.6 + .4 * sin(time * (1. + r * 3.) + r * 90.)); }
    c += stars * vec3(1., .85, .8) * (1. - day) * smoothstep(-.4, .5, far.y);
    // the moon, in tonight's phase
    vec2 m = (far - vec2(.4, .47)) / .5; float d = length(m), px = 3. / size.y * 2.;
    float disc = smoothstep(px, -px, d - 1.);
    if (d < 1.02) {
      vec3 N = vec3(m, sqrt(max(0., 1. - d * d))); float mr = .28; N.xy = mat2(cos(mr), -sin(mr), sin(mr), cos(mr)) * N.xy;
      vec2 s = N.xy / (.62 + .38 * N.z);
      float sea = smoothstep(.42, .68, fbm(s * 1.7 + 11.3)), fine = fbm(s * 9. + 2.), al = 1. - .42 * sea - .22 * (fine - .5);
      for (int i = 0; i < 9; i++) { float f = float(i); vec2 c0 = (vec2(h(vec2(f, 1.7)), h(vec2(f, 5.3))) - .5) * 1.5; float rr = .035 + .09 * h(vec2(f, 8.1)), e = length(s - c0) / rr; al += .16 * smoothstep(.3, .0, abs(e - 1.)) - .1 * smoothstep(1., .5, e) + .1 * smoothstep(3.5, 1., e) * n(vec2(atan(s.y - c0.y, s.x - c0.x) * 5., f)); }
      vec3 sun = vec3(sin(phase), 0., -cos(phase)); float l = smoothstep(-.06, .22, dot(N, sun));
      vec3 body = mix(vec3(1.0, .5, .36), vec3(1., .8, .6), al * (.45 + .55 * N.z)) * al;
      vec3 night = body * (l * .74 + .035) + top * .5; c = mix(c, mix(night, c + body * l * .3, day), disc);
    }
    float full = .5 - .5 * cos(phase);
    c += vec3(1., .42, .28) * exp(-max(d - 1., 0.) * 2.6) * (1. - disc) * .3 * (.35 + .65 * full) * (1. - .7 * day);
    float veil = smoothstep(.46, .8, cl) * smoothstep(-.9, .2, far.y); c = mix(c, mix(low, top, .3) * (1.05 + .5 * exp(-d * 1.2)), veil * .62);
    vec4 L = texture(land, .5 + (q + look * .018) / PANE * .5); c = c * (1. - L.a) + L.rgb;
    return c;
  }
  vec3 aces(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  void main() {
    vec2 f = (gl_FragCoord.xy / size * 2. - 1.) * fit + shift, uv = f * .5 + .5; uv.y = 1. - uv.y;
    vec3 fw = normalize(AIM - CAM), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw), d = normalize(fw * length(AIM - CAM) + (rt * f.x * 16. / 9. + up * f.y) * HALF);
    vec3 M = texture(mask, uv).rgb;
    // ---- the lights
    float s = clamp(theta / ${SWING}, -1.25, 1.25);
    vec3 a = get(lamp, uv, .5), b = s < 0. ? get(lampL, uv, .5) : get(lampR, uv, .5); vec3 lampC = vec3(1., .43, .14), c = max(mix(a, b, abs(s)), 0.) * lampC * 5.2 * flame;
    float up_ = 1.;
    { vec3 p = CAM + d * ((-1.5 - CAM.y) / d.y); vec2 q = (p - MOON * (p.z / MOON.z)).xy - WIN; vec2 t = .5 + q / PANE * .5; if (M.g > .02) up_ = 1. - .9 * M.g * textureLod(near, t, 2.6).a; }
    c += get(moon, uv, .3) * beamLight * up_;
    c += get(sky, uv, .8) * skyLight;
    c += get(fill, uv, .3) * mix(vec3(.86, .4, .29), vec3(.8, .66, .56), day) * (.62 + .5 * day);
    // Red John
    c += vec3(.02, .0008, .0012) * M.b;
    float grin = M.b * (.8 + .2 * sin(time * 5.) * sin(time * 1.7));
    c *= 1. - .82 * awake;
    c += get(john, uv, .3) * vec3(1., .07, .06) * 26. * awake;
    c += vec3(1., .035, .04) * (grin * 2.4 + pow(textureLod(mask, uv, 5.).b, 1.2) * .5 + textureLod(mask, uv, 6.5).b * .35) * awake;
    // ---- the window
    vec3 w = CAM + d * ((-.2 - CAM.z) / d.z); vec2 q = w.xy - WIN;
    if (M.r > .003) {
      vec3 o = outside(q); vec4 N = texture(near, .5 + (q - look * .02) / PANE * .5); o = o * (1. - N.a) + N.rgb;
      c = c + o * M.r * (1. - .55 * awake);
    }
    // moonlight hanging in the air
    float j = h(gl_FragCoord.xy + fract(time) * 61.), air = 0.;
    for (int i = 0; i < 12; i++) { float z = (float(i) + j) / 12. * 2.5; vec3 p = CAM + d * ((z - CAM.z) / d.z); if (p.y < -1.5) continue; vec2 e = (p - MOON * (p.z / MOON.z)).xy - WIN; float k = smoothstep(WR, WR - .3, length(e)); if (k > 0.) k *= 1. - .75 * textureLod(near, .5 + e / PANE * .5, 3.5).a; air += k * exp(-z * .5); }
    c += beamLight * air / 12. * .017 * (.75 + .5 * fbm(w.xy * 1.6 + vec2(time * .03, -time * .02)));
    for (int i = 0; i < 16; i++) { float k = float(i); vec3 p = vec3(-1.4 + 2.6 * h(vec2(k, 2.)), 0, .25 + 1.6 * h(vec2(k, 7.))); p.y = -1.45 + fract(h(vec2(k, 4.)) + time * (.006 + .006 * h(vec2(k, 6.)))) * 2.4; p.x += .12 * sin(time * .21 + k * 2.);
      vec2 e = (p - MOON * (p.z / MOON.z)).xy - WIN; if (length(e) > WR) continue; vec3 v = p - CAM; float l = length(cross(v, d)); c += beamLight * .13 * smoothstep(.0085, .002, l) * (.5 + .5 * sin(time * .7 + k * 3.)); }
    // ---- steam from the tea
    { vec3 p = CAM + d * ((CUP.z - CAM.z) / d.z) - CUP; float y = p.y / .62; if (y > 0. && y < 1. && abs(p.x) < .3) { float x = p.x + (n(vec2(p.y * 3.4 - time * .42, 1.)) - .5) * .3 * y; float t = fbm(vec2(x * 13., p.y * 4.2 - time * .5)); float k = smoothstep(.12 + .06 * y, .0, abs(x)) * smoothstep(.42, .78, t) * smoothstep(0., .12, y) * pow(1. - y, 1.6); c += k * (lampC * .42 * flame + beamLight * .02); } }
    // ---- the lantern
    float C = cos(theta), S = sin(theta); vec3 ax = vec3(C, S, 0), ay = vec3(-S, C, 0), ctr = PIVOT - ay * DROP, ro = CAM - ctr;
    vec3 o = vec3(dot(ro, ax), dot(ro, ay), ro.z), e = vec3(dot(d, ax), dot(d, ay), d.z); float t0 = -o.z / e.z; vec2 l = (o + e * t0).xy; float px = 2.3 * 2. / size.y * fit.y * 1.2;
    float glow = length(l / vec2(.92, 1.12)); c += lampC * flame * (.2 * exp(-glow * glow * 2.4) + .055 * exp(-glow * 1.15));
    #define ON(sd, cc) { float k = smoothstep(px, -px, sd); c = mix(c, cc, k); }
    vec2 wd = vec2(l.x, l.y - .52); ON(max(abs(l.x) - .0065, -wd.y), vec3(.02, .008, .006))
    vec3 Q = o / LAMP, E = e / LAMP; float A = dot(E, E), B = dot(Q, E), D = B * B - A * (dot(Q, Q) - 1.), edge = sqrt(max(0., 1. - D / A)) ;
    float cover = clamp(sqrt(max(D, 0.) / A) * 14., 0., 1.);
    if (D > 0.) {
      vec3 p = o + e * ((-B - sqrt(D)) / A), N = normalize(p / (LAMP * LAMP)); float ang = atan(p.x, p.z) + .278, y = p.y / LAMP.y, face = max(dot(N, -e), 0.);
      float r = y * 8.5, rib = abs(fract(r) - .5) * 2.; float fib = fbm(vec2(ang * 9., p.y * 60.)) - .5, warm = exp(-pow(y + .12, 2.) * 1.5) * pow(face, .75);
      vec3 pap = mix(vec3(.2, .008, .012), vec3(1.5, .2, .05), smoothstep(.05, .85, warm)); pap = mix(pap, vec3(2.6, 1.05, .36), smoothstep(.5, 1.05, warm));
      pap *= (.86 + .3 * fib) * mix(1., .5, smoothstep(.8, 1., rib)) * (1. + .16 * sin(fract(r) * 6.283));
      float mark = texture(ink, vec2(.5 + ang / 2.5, .5 + p.y / .94)).a * step(abs(ang), 1.25) * told; mark *= .9 + .2 * fib;
      pap = mix(pap, pap * vec3(.05, .02, .02) + vec3(.012, .002, .002), clamp(mark, 0., 1.) * .97);
      c = mix(c, pap * (.1 + .9 * flame), cover);
    }
    { float cy = abs(l.y) - .5; float k = max(abs(l.x) - .19, abs(cy) - .038); float sh = sqrt(max(0., 1. - pow(l.x / .19, 2.))); vec3 wood = vec3(.03, .012, .008) * (.5 + sh) + lampC * .035 * flame * smoothstep(.0, -.038, cy); ON(k, wood)
      ON(max(abs(l.x) - .195, abs(cy - .022) - .008), vec3(.32, .14, .04) * (.25 + sh * .7))
      vec2 tt = l + vec2(0, .56); tt.x += theta * tt.y * .9 + .004 * sin(time * 1.3 + tt.y * 9.); ON(max(abs(tt.x) - .008, max(tt.y, -tt.y - .1)), vec3(.22, .012, .016))
      ON(length((tt + vec2(0, .105)) * vec2(1, .9)) - .026, vec3(.3, .02, .022)) float th = .02 + .018 * smoothstep(-.13, -.3, tt.y); ON(max(abs(tt.x) - th, max(tt.y + .12, -tt.y - .3 + .01 * sin(tt.x * 600.))), vec3(.2, .008, .012) * (.65 + .5 * n(vec2(tt.x * 260., 1.)))) }
    // ---- the eye
    c *= 1. - dark * (1. - min(1., M.b + awake * textureLod(mask, uv, 6.).b * 1.6)); c *= lit;
    vec2 v = gl_FragCoord.xy / size - .5; c *= 1. - .85 * smoothstep(.35, .95, length(v * vec2(1.15, 1.05)));
    c = pow(aces(c), vec3(1. / 2.2)); c += (h(gl_FragCoord.xy + fract(time * 7.) * 97.) - .5) / 90.;
    col = vec4(c, 1);
  }`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader"); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
  gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  const u = new Proxy({}, { get: (t, k) => k in t ? t[k] : (t[k] = gl.getUniformLocation(prog, k)) });
  const NAMES = ["lamp", "lampL", "lampR", "moon", "sky", "john", "fill", "mask", "land", "near", "ink"];
  const tex = NAMES.map((name, i) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(u[name], i); return t;
  });
  function put(i, src, flip) {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!flip);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
  }
  const loaded = Promise.all(LIGHTS.map((name, i) => new Promise((yes, no) => {
    const img = doc.createElementNS(HTML, "img"); img.onerror = () => no(new Error("missing " + name));
    img.onload = () => (img.decode ? img.decode() : Promise.resolve()).then(() => { if (!dead) put(i, img); yes(); }).catch(no);
    img.src = base + "light/" + name + ".webp";
  }))).then(() => { ready = true; });

  /* ------------------------ outside: land, by the hour ------------------------ */
  // hour, sky top, sky bottom, daylight, room light from the sky, light on the floor (linear)
  const HOURS = [
    [0, [.018, .004, .014], [.2, .018, .034], 0, [.75, .1, .14], [4.4, 2.35, 1.9]],
    [4.5, [.02, .006, .022], [.2, .022, .045], 0, [.75, .12, .18], [4.2, 2.35, 2.0]],
    [6.5, [.1, .05, .12], [.85, .3, .2], .35, [1.5, .62, .55], [5.5, 2.9, 2.0]],
    [9, [.36, .3, .3], [.86, .62, .46], .9, [2.1, 1.65, 1.35], [11, 8.6, 6.2]],
    [13, [.42, .36, .34], [.9, .7, .54], 1, [2.4, 1.95, 1.6], [13, 10.6, 8.]],
    [16, [.36, .24, .22], [.95, .54, .3], .85, [2.2, 1.45, 1.05], [12, 7.6, 4.4]],
    [18, [.15, .035, .06], [1.0, .24, .07], .3, [1.8, .5, .3], [7, 2.7, 1.4]],
    [19.5, [.045, .008, .026], [.42, .045, .045], .04, [1.0, .16, .17], [4.6, 2.1, 1.6]],
    [22, [.018, .004, .014], [.22, .02, .034], 0, [.75, .1, .14], [4.4, 2.35, 1.9]],
    [24, [.018, .004, .014], [.2, .018, .034], 0, [.75, .1, .14], [4.4, 2.35, 1.9]],
  ];
  const mix = (a, b, k) => Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k;
  function hourOf(date) {
    const t = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
    let i = 0; while (HOURS[i + 1][0] < t) i++;
    const a = HOURS[i], b = HOURS[i + 1], k = (t - a[0]) / (b[0] - a[0]);
    return a.map((x, n) => n ? mix(x, b[n], k) : t);
  }
  const phaseOf = date => { const age = ((date.getTime() / 86400000 - 10962.7597) / 29.530588853) % 1; return (age + 1) % 1 * TAU; };
  // canvases hold linear light: what they show goes through the same exposure as the room
  const rgb = (c, a = 1) => `rgba(${c.map(x => Math.round(255 * Math.max(0, Math.min(1, x)))).join()},${a})`;
  const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const P = 1024, land = make(P, P), lg = land.getContext("2d"), X = x => (x / PANE * .5 + .5) * P, Y = y => (.5 - y / PANE * .5) * P, K = P / PANE / 2;
  function ridge(seed, y, amp, rough) {
    const r = seeded(seed), oct = [];
    for (let k = 0; k < 7; k++) oct.push([r() * TAU, r() * TAU]);
    return x => { let s = 0, a = amp, f = rough; for (const [p, q] of oct) { s += a * (Math.abs(Math.sin(x * f + p)) - .5 + .4 * Math.sin(x * f * 1.7 + q)); a *= .5; f *= 2.07; } return y + s; };
  }
  function hill(fn, fill) { lg.beginPath(); lg.moveTo(X(-PANE), P); for (let i = 0; i <= P; i += 2) lg.lineTo(i, Y(fn((i / P - .5) * 2 * PANE))); lg.lineTo(P, P); lg.closePath(); lg.fillStyle = fill; lg.fill(); }
  function paintLand(h) {
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, P, P);
    const [, top, low, day] = h, haze = k => mix(mix(top, [.006, .002, .004], .5), low, k), grad = (y0, y1, a, b) => { const g = lg.createLinearGradient(0, Y(y0), 0, Y(y1)); g.addColorStop(0, rgb(a)); g.addColorStop(1, rgb(b)); return g; };
    // the Monolith, with this year's number
    const mono = haze(.5), mx = -.86;
    lg.beginPath(); lg.moveTo(X(mx - .1), Y(-.8)); lg.lineTo(X(mx - .062), Y(.52)); lg.lineTo(X(mx + .066), Y(.55)); lg.lineTo(X(mx + .115), Y(-.8)); lg.closePath(); lg.fillStyle = grad(.55, -.6, mix(mono, top, .35), haze(.72)); lg.fill();
    lg.beginPath(); lg.moveTo(X(mx + .066), Y(.55)); lg.lineTo(X(mx + .115), Y(-.8)); lg.lineTo(X(mx + .07), Y(-.8)); lg.lineTo(X(mx + .035), Y(.545)); lg.fillStyle = rgb(mix(low, [1, .5, .35], .2), .13); lg.fill();
    lg.save(); lg.font = `italic 600 ${.105 * K}px "Noto Serif CJK JP", Georgia, serif`; lg.textAlign = "center"; lg.shadowColor = "rgba(255,190,110,.95)"; lg.shadowBlur = 16; lg.fillStyle = rgb([1, .74, .42], .95 - .35 * day); lg.fillText("33", X(mx), Y(.3)); lg.fillText("33", X(mx), Y(.3)); lg.restore();
    hill(ridge(77, -.4, .2, 1.7), grad(-.1, -.95, haze(.42), haze(.8)));
    // the golden tree, far off
    const tx = .8, r = seeded(4242), g0 = lg.createRadialGradient(X(tx), Y(-.2), 0, X(tx), Y(-.2), .62 * K); g0.addColorStop(0, rgb([1, .58, .16], .5 - .25 * day)); g0.addColorStop(.4, rgb([1, .45, .12], .17 - .08 * day)); g0.addColorStop(1, "rgba(255,120,30,0)");
    lg.fillStyle = g0; lg.fillRect(0, 0, P, P);
    lg.save(); lg.lineCap = "round"; const tips = [];
    (function grow(x, y, a, len, w, n) {
      const bx = x + Math.cos(a) * len, by = y + Math.sin(a) * len, cx = (x + bx) / 2 + (r() - .5) * len * .35, cy = (y + by) / 2 + (r() - .5) * len * .2;
      lg.beginPath(); lg.moveTo(X(x), Y(y)); lg.quadraticCurveTo(X(cx), Y(cy), X(bx), Y(by)); lg.lineWidth = Math.max(.7, w * K); lg.strokeStyle = rgb(mix([.62, .27, .05], [.8, .46, .14], 1 - n / 8)); lg.stroke();
      if (n <= 4) tips.push([bx, by]); if (!n) return;
      const m = n > 6 ? 3 : 2; for (let i = 0; i < m; i++) grow(bx, by, a + (m === 3 ? (i - 1) * .55 : i ? .36 : -.36) + (r() - .5) * .42 + (Math.PI / 2 - a) * .06, len * (.72 + r() * .14), w * .6, n - 1);
    })(tx, -.78, Math.PI / 2, .2, .032, 7);
    lg.globalCompositeOperation = "lighter";
    for (const [x, y] of tips) for (let i = 0; i < 2; i++) { lg.fillStyle = rgb([1, .55 + r() * .3, .16 + r() * .2], (.07 + r() * .16) * (1 - .45 * day)); lg.beginPath(); lg.arc(X(x + (r() - .5) * .07), Y(y + (r() - .5) * .05), (.004 + r() * .009) * K, 0, TAU); lg.fill(); }
    lg.restore();
    const r2 = ridge(1931, -.72, .1, 2.6); hill(r2, grad(-.55, -1.1, haze(.2), haze(.6)));
    const mist = (y, h2, a) => { const g = lg.createLinearGradient(0, Y(y + h2), 0, Y(y - h2)); g.addColorStop(0, rgb(low, 0)); g.addColorStop(.5, rgb(mix(low, [1, .45, .3], .12), a)); g.addColorStop(1, rgb(low, 0)); lg.fillStyle = g; lg.fillRect(0, Y(y + h2), P, 2 * h2 * K); };
    mist(-.78, .2, .6);
    // the castle on its rock
    const cx = -.3, dark = mix(haze(.12), [.004, .001, .003], .45 - .3 * day), dk = rgb(dark), edge = rgb(mix(low, [1, .55, .4], .35), .55), lamp = rgb([1, .56, .2], .95 - .6 * day);
    lg.fillStyle = dk; lg.beginPath(); lg.moveTo(X(cx - .56), Y(-1.2)); lg.lineTo(X(cx - .36), Y(-.78)); lg.lineTo(X(cx - .27), Y(-.74)); lg.lineTo(X(cx - .235), Y(-.6)); lg.lineTo(X(cx + .235), Y(-.6)); lg.lineTo(X(cx + .28), Y(-.77)); lg.lineTo(X(cx + .42), Y(-.83)); lg.lineTo(X(cx + .66), Y(-1.2)); lg.fill();
    let y = -.6; const lr = seeded(9);
    [[.2, .1], [.165, .095], [.128, .088], [.092, .082], [.06, .075]].forEach(([w, hh], i) => {
      lg.fillStyle = dk; lg.fillRect(X(cx - w), Y(y + hh), 2 * w * K, hh * K + 1);
      for (let k = 0, n = 5 - i; k < n; k++) if (lr() > .28) { lg.fillStyle = lamp; const wx = cx - w * .76 + (k + .5) * (w * 1.52 / n); lg.fillRect(X(wx) - .0085 * K, Y(y + hh * .58), .017 * K, .027 * K); }
      const e = w + .075, yy = y + hh; lg.fillStyle = dk; lg.beginPath(); lg.moveTo(X(cx - e - .018), Y(yy + .026)); lg.quadraticCurveTo(X(cx - e * .72), Y(yy - .006), X(cx - w * .55), Y(yy + .052)); lg.lineTo(X(cx + w * .55), Y(yy + .052)); lg.quadraticCurveTo(X(cx + e * .72), Y(yy - .006), X(cx + e + .018), Y(yy + .026)); lg.quadraticCurveTo(X(cx + e * .6), Y(yy - .022), X(cx), Y(yy - .014)); lg.quadraticCurveTo(X(cx - e * .6), Y(yy - .022), X(cx - e - .018), Y(yy + .026)); lg.fill();
      lg.strokeStyle = edge; lg.lineWidth = 1.3; lg.beginPath(); lg.moveTo(X(cx + w * .55), Y(yy + .052)); lg.quadraticCurveTo(X(cx + e * .72), Y(yy - .006), X(cx + e + .018), Y(yy + .026)); lg.stroke();
      y += hh + .035;
    });
    lg.fillStyle = dk; lg.beginPath(); lg.moveTo(X(cx - .1), Y(y)); lg.quadraticCurveTo(X(cx - .03), Y(y + .02), X(cx), Y(y + .085)); lg.quadraticCurveTo(X(cx + .03), Y(y + .02), X(cx + .1), Y(y)); lg.fill();
    mist(-1.0, .22, .72);
    // pines on the nearest slope
    const near_ = ridge(505, -1.02, .07, 2.1), nd = mix([.005, .001, .003], haze(.1), .25 + .4 * day); hill(near_, rgb(nd)); lg.fillStyle = rgb(nd);
    for (let i = 0; i < 90; i++) { const x = (r() - .5) * 2.8, b = near_(x) - .02, s = .05 + r() * .1; for (let k = 0; k < 4; k++) { const w = s * (.3 - k * .06), yb = b + s * k * .24; lg.beginPath(); lg.moveTo(X(x - w), Y(yb)); lg.lineTo(X(x), Y(yb + s * .42)); lg.lineTo(X(x + w), Y(yb)); lg.fill(); } }
    put(8, land, true);
  }

  /* ------------------------ near: branch, petals, crow ------------------------ */
  const Q = 768, near = make(Q, Q), ng = near.getContext("2d"), nk = Q / PANE / 2, nx = x => (x / PANE * .5 + .5) * Q, ny = y => (.5 - y / PANE * .5) * Q;
  // the branch is painted once, twice as sharp
  const ROOT = [1.36, .98], branch = make(1200, 1150), bg = branch.getContext("2d"), bk = 760, bloom = [];
  (function () {
    const r = seeded(2207); bg.translate(1180, 130); bg.lineCap = "round"; bg.lineJoin = "round";
    (function limb(x, y, a, len, w, n) {
      let px = x, py = y; const steps = 7;
      for (let i = 1; i <= steps; i++) {
        a += (r() - .5) * .34 + (n > 2 ? -.012 : .02); const qx = px + Math.cos(a) * len / steps, qy = py + Math.sin(a) * len / steps, ww = w * (1 - i / steps * .45);
        bg.strokeStyle = "#090304"; bg.lineWidth = ww * bk; bg.beginPath(); bg.moveTo(px * bk, py * bk); bg.lineTo(qx * bk, qy * bk); bg.stroke();
        bg.strokeStyle = "rgba(150,70,58,.5)"; bg.lineWidth = Math.max(.8, ww * bk * .16); bg.beginPath(); bg.moveTo(px * bk, py * bk - ww * bk * .36); bg.lineTo(qx * bk, qy * bk - ww * bk * .36); bg.stroke();
        px = qx; py = qy; if (n < 3 && r() > .3 || n === 3 && i > 3 && r() > .5) bloom.push([px, py, r()]);
        if (n && (i === 3 || i === 5 || i === steps) ) limb(px, py, a + (i % 2 ? -1 : 1) * (.45 + r() * .4), len * (.42 + r() * .16), ww * .62, n - 1);
      }
    })(0, 0, Math.PI - .3 + .62 - .5, 1.12, .036, 3);
    for (const [x, y, k] of bloom) for (let j = 0; j < 1 + (k > .55) + (k > .8); j++) {
      const s = (.02 + r() * .013) * bk, ox = x * bk + (r() - .5) * .04 * bk, oy = y * bk + (r() - .5) * .04 * bk, tilt = r() * TAU, sq = .55 + r() * .45, lt = .55 + r() * .45;
      bg.save(); bg.translate(ox, oy); bg.rotate(tilt); bg.scale(1, sq);
      for (let p = 0; p < 5; p++) { bg.save(); bg.rotate(p / 5 * TAU); const g = bg.createLinearGradient(0, 0, s, 0); g.addColorStop(0, rgb([.55 * lt, .1 * lt, .14 * lt])); g.addColorStop(1, rgb([.95 * lt, .46 * lt, .5 * lt])); bg.fillStyle = g; bg.beginPath(); bg.moveTo(0, 0); bg.bezierCurveTo(s * .25, -s * .55, s * .85, -s * .5, s * .98, -s * .12); bg.lineTo(s * .86, 0); bg.lineTo(s * .98, s * .12); bg.bezierCurveTo(s * .85, s * .5, s * .25, s * .55, 0, 0); bg.fill(); bg.restore(); }
      bg.fillStyle = "rgba(250,190,90,.9)"; for (let p = 0; p < 6; p++) { bg.beginPath(); bg.arc(Math.cos(p) * s * .22, Math.sin(p) * s * .22, s * .05, 0, TAU); bg.fill(); }
      bg.restore();
    }
  })();
  const petals = Array.from({ length: 22 }, (_, i) => ({ s: Math.random() * 60, v: .06 + Math.random() * .05, x: -1.2 + 2.9 * Math.random(), k: Math.random() * TAU, r: .011 + Math.random() * .011, g: i % 5 === 0 }));

  // sit 0 .. 1: on the sill .. gone
  const crow = { away: 0, dir: 0, seen: -9, head: 0, want: 0, next: 0, flap: 0 }, PERCH = [.4, -1.17];
  function drawCrow(t, dt) {
    if (crow.dir) { crow.away = Math.max(0, Math.min(1, crow.away + crow.dir * dt / (crow.dir > 0 ? 1.7 : 2.3))); if (crow.away === 0 || crow.away === 1) crow.dir = 0; }
    if (crow.away === 1 && t - crow.seen > 3.5) crow.dir = -1;
    if (crow.away >= 1) return;
    if (t > crow.next) { crow.want = [-1, -.3, .2, .9, 0][Math.floor(Math.random() * 5)]; crow.next = t + 1.5 + Math.random() * 5; }
    crow.head += (crow.want - crow.head) * Math.min(1, dt * 9);
    const a = crow.away, e = a * a * (3 - 2 * a), s = nk * .56 * (1 - e * .82), INK = "#050305", RIM = "rgba(190,84,66,.8)";
    ng.save(); ng.translate(nx(PERCH[0] + e * .5 - Math.sin(a * 3.1) * .25), ny(PERCH[1] + e * 1.75 + Math.sin(a * 3.1) * .1)); ng.scale(s, -s); ng.lineJoin = "round"; ng.lineCap = "round";
    const p = new win.Path2D(), parts = [p];
    if (a > .02) {
      crow.flap += dt * (13 - a * 3); const f = Math.sin(crow.flap), up = .75 * f + .15; ng.rotate(-.1 + .25 * a);
      p.moveTo(-.62, .42); p.quadraticCurveTo(-.4, .56, -.24, .5); p.quadraticCurveTo(.1, .55, .4, .36); p.lineTo(.72, .28); p.lineTo(.69, .2); p.lineTo(.4, .24); p.quadraticCurveTo(0, .16, -.28, .32); p.quadraticCurveTo(-.42, .36, -.62, .42);
      for (const [o, k] of [[.06, 1], [-.02, .86]]) { const w = new win.Path2D(), h = up * k; w.moveTo(o - .16, .44); w.quadraticCurveTo(o - .3, .44 + h * .6, o - .12, .44 + h); for (let i = 0; i < 6; i++) { const q = i / 5; w.lineTo(o + .02 + q * .3, .44 + h * (1.04 - q * .42)); w.lineTo(o + .05 + q * .26, .44 + h * (.8 - q * .42)); } w.lineTo(o + .24, .4); w.closePath(); parts.push(w); }
    } else {
      const b = .008 * Math.sin(t * 2.1);
      p.moveTo(-.1, .1); p.bezierCurveTo(-.3, .16, -.37, .4, -.27, .58); p.bezierCurveTo(-.2, .7, -.02, .7, .08, .56 + b); p.bezierCurveTo(.22, .42, .32, .26, .44, .12); p.lineTo(.74, -.17); p.lineTo(.68, -.21); p.lineTo(.62, -.17); p.lineTo(.55, -.19); p.lineTo(.3, .06); p.bezierCurveTo(.16, .02, 0, .04, -.1, .1); p.closePath();
      // the head turns: the beak swings from left to right
      const h = crow.head, side = h > .55 ? 1 : -1, tip = h * .06, bk_ = side * (.34 - .1 * (1 - Math.min(1, Math.abs(h) + .3))), hx = -.19 + h * .05, hy = .7 + b;
      const skull = new win.Path2D(); skull.ellipse(hx, hy, .135, .125, 0, 0, TAU); parts.push(skull);
      const nape = new win.Path2D(); nape.ellipse(hx * .75 - .05, hy - .12, .125, .13, .4, 0, TAU); parts.push(nape);
      const n = new win.Path2D(); n.moveTo(hx + side * .07, hy + .1); n.quadraticCurveTo(hx + side * .2, hy + .09, hx + bk_, hy - .05 - tip); n.quadraticCurveTo(hx + side * .18, hy - .04, hx + side * .06, hy - .07); n.closePath(); parts.push(n);
      ng.strokeStyle = INK; ng.lineWidth = .028; for (const lx of [-.02, .08]) { ng.beginPath(); ng.moveTo(lx, .12); ng.lineTo(lx - .02, -.06); ng.stroke(); }
      crow.eye = [hx + side * .045, hy + .025];
    }
    ng.strokeStyle = RIM; ng.lineWidth = .017; for (const q of parts) ng.stroke(q); ng.fillStyle = INK; ng.save(); ng.translate(.004, -.008); for (const q of parts) ng.fill(q); ng.restore();
    if (a <= .02) {
      ng.strokeStyle = "rgba(120,60,62,.35)"; ng.lineWidth = .01; for (let i = 0; i < 4; i++) { ng.beginPath(); ng.moveTo(-.08 + i * .06, .5 - i * .06); ng.quadraticCurveTo(.1 + i * .06, .36 - i * .07, .3 + i * .05, .14 - i * .05); ng.stroke(); }
      if (t % 4.3 > .14) { ng.fillStyle = "#e0922a"; ng.beginPath(); ng.arc(...crow.eye, .02, 0, TAU); ng.fill(); ng.fillStyle = "#050305"; ng.beginPath(); ng.arc(...crow.eye, .01, 0, TAU); ng.fill(); }
    }
    ng.restore();
  }
  function paintNear(t, dt, day) {
    ng.setTransform(1, 0, 0, 1, 0, 0); ng.clearRect(0, 0, Q, Q);
    const sway = .012 * Math.sin(t * .8) + .008 * Math.sin(t * 1.9 + 1) + gust * .05;
    ng.save(); ng.translate(nx(ROOT[0]), ny(ROOT[1])); ng.rotate(sway); ng.scale(nk / bk, nk / bk); ng.drawImage(branch, -1180, -130); ng.restore();
    for (const p of petals) {
      const f = ((t + p.s) * p.v) % 1, y = 1.35 - f * 2.75, x = p.x - f * 1.3 + .09 * Math.sin(t * .9 + p.k) - gust * .5 * f, spin = t * 1.7 + p.k;
      ng.save(); ng.translate(nx(x), ny(y)); ng.rotate(spin * .6);
      if (p.g) { ng.globalCompositeOperation = "lighter"; ng.fillStyle = `rgba(255,150,50,${.7 * (1 - .6 * day)})`; ng.beginPath(); ng.arc(0, 0, p.r * nk * .32, 0, TAU); ng.fill(); }
      else { ng.scale(1, .25 + .75 * Math.abs(Math.sin(spin))); ng.fillStyle = "rgba(225,105,120,.95)"; ng.beginPath(); ng.ellipse(0, 0, p.r * nk, p.r * nk * .62, 0, 0, TAU); ng.fill(); }
      ng.restore();
    }
    drawCrow(t, dt); put(9, near, true);
  }

  /* ------------------------------ ink ------------------------------ */
  const ink = make(640, 640), ig = ink.getContext("2d");
  let told = "";
  function paintInk(date) {
    const two = x => String(x).padStart(2, "0"), hh = two(date.getHours()), mm = two(date.getMinutes()); told = hh + mm;
    ig.clearRect(0, 0, 640, 640); ig.fillStyle = "#000"; ig.textAlign = "center"; ig.textBaseline = "alphabetic";
    ig.font = `900 292px "Noto Serif CJK JP", "Noto Serif JP", "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif`;
    [hh, mm].forEach((s, i) => { ig.save(); ig.translate(320, 298 + i * 252); ig.scale(300 / Math.max(1, ig.measureText("00").width), 1.02); ig.fillText(s, 0, 0); ig.restore(); });
    put(10, ink, true);
  }
  let dated = "";
  function paintDate(date, bare) {
    const s = bare ? "" : date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), key = s + W + "x" + H;
    if (key === dated) return; dated = key; const g = over.getContext("2d"), k = Math.min(H, W * .62);
    g.clearRect(0, 0, W, H); g.font = `500 ${Math.round(Math.max(11 * (win.devicePixelRatio || 1), k * .0195))}px "Noto Serif CJK JP", "Yu Mincho", Georgia, serif`; g.textAlign = "center";
    g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = k * .012; g.fillStyle = "rgba(239,226,205,.8)"; g.fillText(s, W / 2, H - k * .036);
  }

  /* ------------------------------ motion ------------------------------ */
  let t0 = null, theta = 0, vel = 0, gust = 0, awake = 0, dark = 0, flare = 0, litAt = null, minute = "", hour = null, skyKey = "", look = [0, 0];
  const mouse = { x: 0, y: 0, on: false, john: false, lamp: false, hold: false };
  let fit = [1, 1], shift = [0, 0];
  function frameIt() {
    const a = W / H, b = 16 / 9; fit = a > b ? [1, b / a] : [a / b, 1]; shift = [0, 0];
    // whatever the shape of the window, the lantern and its time stay in view
    if (a > b) shift[1] = Math.min(1 - fit[1], Math.max(-(1 - fit[1]) * .25, .92 - fit[1]));
    if (a < b) shift[0] = Math.min(1 - fit[0], Math.max(0, .74 - fit[0]));
  }
  const flick = t => 1 + .05 * Math.sin(t * 9.1) * Math.sin(t * 3.7) + .04 * Math.sin(t * 23) * Math.sin(t * 1.3 + 2) + .035 * Math.sin(t * 2.3);
  frameIt();

  return {
    canvas: glass, loaded,
    get ready() { return ready; },
    resize(w, h) { if (w === W && h === H) return; W = glass.width = over.width = w; H = glass.height = over.height = h; frameIt(); dated = ""; },
    // the lantern is lit again
    light() { litAt = null; },
    // pointer in canvas pixels; null when it leaves
    point(x, y) {
      if (x === null) { mouse.on = mouse.john = mouse.lamp = false; return; }
      const fx = (x / W * 2 - 1) * fit[0] + shift[0], fy = (1 - y / H * 2) * fit[1] + shift[1], was = mouse.on, dx = fx - mouse.x;
      mouse.x = fx; mouse.y = fy; mouse.on = true;
      mouse.john = Math.hypot((fx + .553) * 16 / 9, fy - .32) < .31;
      const lamp = Math.hypot((fx - .592) * 16 / 9 / .24, (fy - .555) / .32) < 1;
      if (lamp && was) vel += Math.max(-.5, Math.min(.5, dx * 14));
      if (lamp && !mouse.lamp && !crow.dir && crow.away === 0) crow.dir = 1;
      mouse.lamp = lamp;
    },
    press(on) { mouse.hold = on; },
    // still: one finished picture, nothing in motion
    draw(now, date, still, bare) {
      if (!ready) return false;
      const t = still ? 40 : now / 1000, dt = still || t0 === null ? 0 : Math.max(0, Math.min(.05, t - t0)); t0 = t;
      const m = date.getHours() * 60 + date.getMinutes(); if (minute !== m) { minute = m; paintInk(date); }
      hour = hourOf(date); const key = Math.floor(m / 4); if (skyKey !== key) { skyKey = key; paintLand(hour); }
      if (litAt === null) litAt = t;
      if (still) { theta = .02; vel = 0; awake = 0; dark = 0; flare = 0; gust = 0; look = [0, 0]; crow.away = crow.dir = 0; crow.head = -1; }
      else {
        gust = Math.pow(Math.max(0, Math.sin(t * .23) * Math.sin(t * .071 + 1)), 3);
        for (let i = 0; i < 2; i++) { const s = dt / 2; vel += (-5.4 * Math.sin(theta) - .32 * vel + .05 * Math.sin(t * 1.1) - gust * .5) * s; theta += vel * s; if (Math.abs(theta) > .25) { theta = Math.sign(theta) * .25; vel *= -.2; } }
        const go = (v, to, up, down) => v + (to - v) * (1 - Math.exp(-dt * (to > v ? up : down)));
        awake = go(awake, mouse.john || mouse.hold ? 1 : 0, 5, 1.8); dark = go(dark, mouse.hold ? 1 : 0, 14, 4); flare = go(flare, mouse.lamp ? 1 : 0, 7, 2);
        if (mouse.lamp) crow.seen = t;
        const k = 1 - Math.exp(-dt * 2.5); look = [look[0] + ((mouse.on ? mouse.x : 0) - look[0]) * k, look[1] + ((mouse.on ? mouse.y : 0) - look[1]) * k];
      }
      // a match, a stutter, then a steady flame
      const s = t - litAt, on = still ? 1 : Math.min(1, s / 2.2), strike = still || s > 2.2 ? 1 : on * on * (3 - 2 * on) * (s < 1.1 ? .55 + .45 * Math.sin(s * 31) * Math.sin(s * 13) : 1);
      const [, top, low, day, air, beam] = hour, phase = phaseOf(date), full = .5 - .5 * Math.cos(phase), mk = day + (1 - day) * (.5 + .5 * full);
      paintNear(t, dt, day); paintDate(date, bare);
      gl.viewport(0, 0, W, H); gl.useProgram(prog);
      gl.uniform2f(u.size, W, H); gl.uniform2f(u.fit, ...fit); gl.uniform2f(u.shift, ...shift); gl.uniform2f(u.look, ...look);
      gl.uniform1f(u.time, t % 3600); gl.uniform1f(u.theta, theta); gl.uniform1f(u.flame, strike * (still ? 1 : flick(t)) * (1 + .5 * flare) * (1 - .3 * day)); gl.uniform1f(u.awake, awake); gl.uniform1f(u.dark, dark * .97);
      gl.uniform1f(u.phase, phase); gl.uniform1f(u.day, day); gl.uniform1f(u.lit, still ? 1 : Math.min(1, s / .9)); gl.uniform1f(u.told, bare ? 0 : 1);
      gl.uniform3f(u.top, ...top); gl.uniform3f(u.low, ...low); gl.uniform3f(u.skyLight, ...air); gl.uniform3f(u.beamLight, ...beam.map(x => x * mk));
      gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
    },
    get error() { return gl.getError(); },
    dispose() { dead = true; const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); glass.remove(); over.remove(); },
  };
};
