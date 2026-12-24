/* =====================================================================
   PELAGIA - sea.js
   A plate from a deep-sea atlas that is alive, drawn on a 2D canvas.

   - The animal is Pelagia noctiluca, the "night light" jellyfish, with its
     real anatomy: 8 tentacles, 4 frilled mouth arms, 16 lappets and a warty
     bell. The bell is a 3D surface; arms and tentacles are simulated chains
     that trail in the water, and light runs down them with every beat.
   - The sounding line on the left is a clock: the surface at noon, 4000 m at
     midnight. The water darkens with it.
   - The dial on the right shows the real moon and the tide it makes:
     springs near new and full moon, neaps near the quarters.
   - stir() lets the pointer push the water.

   Loaded by chrome.js, and by tools/pelagia-preview.html for testing.
   ===================================================================== */
this.createPelagia = function (canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const HTML = "http://www.w3.org/1999/xhtml";
  const TAU = Math.PI * 2;
  const SERIF = '"Noto Serif Display", "Palatino Linotype", "Book Antiqua", Georgia, serif';
  const GLASS = "168,214,206", MAUVE = "214,140,186", ROSE = "255,164,190", PEARL = "246,232,226";
  const rgba = (c, a) => `rgba(${c},${a})`;
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const stage = (t, a, b) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
  const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  let W = 0, H = 0, S = 0, R = 0, cx = 0, cy = 0, wide = false, line = 1;
  const sprites = {};
  let bgKey = "";

  function surface(w, h) {
    const c = canvas.ownerDocument.createElementNS(HTML, "canvas");
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  /* ---------------------------------- time ---------------------------------- */
  const BEAT = 4;                                   // seconds per beat: 15 a minute
  const MARKS = [[0, 0], [0.25, 200], [0.55, 1000], [1, 4000]];
  // how far down the line we are, 0 at noon to 1 at midnight
  const sounding = date => Math.abs(date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600 - 12) / 12;
  function between(v, from, to) {
    for (let i = 1; i < MARKS.length; i++) {
      if (v <= MARKS[i][from] || i === MARKS.length - 1) {
        const a = MARKS[i - 1], b = MARKS[i];
        return a[to] + ((v - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
      }
    }
    return 0;
  }
  const depthAt = f => between(f, 0, 1);
  const lineAt = metres => between(metres, 1, 0);
  function moonPhase(date) {                        // 0 new, .5 full
    const age = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588;
    return age - Math.floor(age);
  }

  /* ---------------------------------- water --------------------------------- */
  // three stops per hour of depth: top, middle, bottom of the picture
  const WATER = [
    [0.0, [30, 104, 116], [11, 56, 72], [4, 23, 35]],
    [0.3, [17, 70, 86], [7, 38, 54], [3, 15, 25]],
    [0.6, [8, 34, 49], [5, 20, 32], [2, 8, 15]],
    [1.0, [5, 19, 31], [4, 13, 23], [2, 5, 10]],
  ];
  function water(f) {
    let i = 1;
    while (i < WATER.length - 1 && f > WATER[i][0]) i++;
    const a = WATER[i - 1], b = WATER[i], k = clamp01((f - a[0]) / (b[0] - a[0]));
    return [1, 2, 3].map(n => `rgb(${a[n].map((v, j) => Math.round(mix(v, b[n][j], k))).join(",")})`);
  }
  function paintWater(f) {
    const key = `${W}x${H}@${Math.round(f * 100)}`;
    if (key === bgKey) return;
    bgKey = key;
    const c = surface(W, H), g = c.getContext("2d"), day = 1 - f;
    const [top, mid, low] = water(f);
    const v = g.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, top); v.addColorStop(0.45, mid); v.addColorStop(1, low);
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    // shafts of daylight, gone by the time it's dark
    const rnd = seeded(23);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 11; i++) {
      const x = (rnd() * 1.3 - 0.15) * W, w = S * (0.03 + rnd() * 0.12), lean = S * (0.1 + rnd() * 0.12), a = 0.085 * day * day * rnd();
      const s = g.createLinearGradient(0, 0, 0, H * 0.85);
      s.addColorStop(0, `rgba(170,232,224,${a})`); s.addColorStop(1, "rgba(170,232,224,0)");
      g.fillStyle = s;
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * 2.4 - lean, H * 0.85); g.lineTo(x - w - lean, H * 0.85);
      g.fill();
    }
    // the animal lights the water round it
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, S * 0.62);
    halo.addColorStop(0, `rgba(96,72,122,${0.24 + f * 0.1})`); halo.addColorStop(0.45, "rgba(40,48,86,.13)"); halo.addColorStop(1, "rgba(20,40,60,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
    const edge = g.createRadialGradient(cx, H * 0.45, S * 0.5, cx, H * 0.45, Math.hypot(W, H) * 0.6);
    edge.addColorStop(0, "rgba(1,4,9,0)"); edge.addColorStop(1, "rgba(1,4,9,.62)");
    g.fillStyle = edge;
    g.fillRect(0, 0, W, H);
    // paper grain; it also keeps the dark gradients from banding
    const n = surface(200, 200), ng = n.getContext("2d"), px = ng.createImageData(200, 200);
    for (let i = 0; i < px.data.length; i += 4) {
      const b = rnd() < 0.5 ? 0 : 255;
      px.data[i] = px.data[i + 1] = px.data[i + 2] = b;
      px.data[i + 3] = rnd() * 6;
    }
    ng.putImageData(px, 0, 0);
    g.fillStyle = g.createPattern(n, "repeat");
    g.fillRect(0, 0, W, H);
    sprites.water = c;
  }

  /* --------------------------------- engraving ------------------------------- */
  function ring(g, r, color, width) {
    g.beginPath(); g.arc(0, 0, r, 0, TAU);
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }
  function type(g, text, x, y, size, color, opts = {}) {
    g.font = `${opts.italic ? "italic " : ""}${opts.weight || 400} ${size}px ${SERIF}`;
    g.letterSpacing = (opts.track || 0) * size + "px";
    g.textAlign = opts.align || "center";
    g.textBaseline = "middle";
    g.fillStyle = color;
    // tracking adds a gap after the last letter too; take it back when centring
    g.fillText(text, x + (g.textAlign === "center" ? ((opts.track || 0) * size) / 2 : 0), y);
    g.letterSpacing = "0px";
  }
  // diatoms: algae one cell big that live in glass boxes. Their shells sink down here.
  function diatom(r) {                             // Arachnoidiscus, the spider's web
    const c = surface(r * 2.2, r * 2.2), g = c.getContext("2d"), N = 24;
    g.translate(c.width / 2, c.height / 2);
    ring(g, r, rgba(GLASS, 0.85), line * 1.4);
    ring(g, r * 0.955, rgba(GLASS, 0.35), line * 0.7);
    ring(g, r * 0.3, rgba(GLASS, 0.7), line);
    for (let i = 0; i < N; i++) {
      g.save();
      g.rotate((i / N) * TAU);
      g.strokeStyle = rgba(GLASS, i % 2 ? 0.35 : 0.65); g.lineWidth = line * (i % 2 ? 0.8 : 1);
      g.beginPath(); g.moveTo(0, -r * (i % 2 ? 0.52 : 0.3)); g.lineTo(0, -r * 0.955); g.stroke();
      g.beginPath(); g.ellipse(0, -r * 0.225, r * 0.016, r * 0.05, 0, 0, TAU); g.strokeStyle = rgba(MAUVE, 0.9); g.stroke();
      g.rotate(TAU / N / 2);
      // pores between the ribs, more abreast the further out
      for (let k = 0; k < 11; k++) {
        const rr = r * (0.36 + k * 0.053), abreast = k < 4 ? 1 : 2;
        for (let q = 0; q < abreast; q++) {
          const a = abreast === 1 ? 0 : (q - 0.5) * (TAU / N) * 0.42;
          g.beginPath(); g.arc(Math.sin(a) * rr, -Math.cos(a) * rr, r * (0.0095 + k * 0.0004), 0, TAU);
          g.fillStyle = rgba(GLASS, 0.3 + k * 0.035); g.fill();
        }
      }
      g.restore();
    }
    ring(g, r * 0.12, rgba(GLASS, 0.5), line * 0.8);
    g.beginPath(); g.arc(0, 0, r * 0.03, 0, TAU); g.fillStyle = rgba(ROSE, 1); g.fill();
    return c;
  }
  function triceratium(r) {                        // the three-cornered one
    const c = surface(r * 2.4, r * 2.4), g = c.getContext("2d");
    g.translate(c.width / 2, c.height / 2);
    const shape = k => {
      g.beginPath();
      for (let i = 0; i <= 90; i++) { const a = (i / 90) * TAU, rr = k * r * (0.8 + 0.2 * Math.cos(3 * a)); g.lineTo(Math.sin(a) * rr, -Math.cos(a) * rr); }
      g.closePath();
    };
    shape(1); g.strokeStyle = rgba(GLASS, 0.85); g.lineWidth = line * 1.2; g.stroke();
    shape(0.9); g.strokeStyle = rgba(GLASS, 0.35); g.lineWidth = line * 0.7; g.stroke();
    g.fillStyle = rgba(GLASS, 0.55);
    for (const k of [0.78, 0.64, 0.5, 0.36, 0.22]) for (let i = 0, n = Math.round(k * 42); i < n; i++) {
      const a = (i / n) * TAU, rr = k * r * (0.8 + 0.2 * Math.cos(3 * a));
      g.beginPath(); g.arc(Math.sin(a) * rr, -Math.cos(a) * rr, r * 0.021, 0, TAU); g.fill();
    }
    g.beginPath(); g.arc(0, 0, r * 0.06, 0, TAU); g.fillStyle = rgba(ROSE, 1); g.fill();
    return c;
  }

  // the sounding line, all but its weight
  const gauge = { x: 0, top: 0, len: 0 };
  function paintGauge() {
    const c = surface(S * 0.34, H), g = c.getContext("2d"), x = c.width / 2;
    gauge.top = H * 0.13; gauge.len = H * 0.7;
    gauge.x = cx - Math.min(S * 0.68, W / 2 - S * 0.16);
    const y = m => gauge.top + lineAt(m) * gauge.len;
    g.strokeStyle = rgba(GLASS, 0.75); g.lineWidth = line;
    g.beginPath(); g.moveTo(x, gauge.top); g.lineTo(x, gauge.top + gauge.len); g.stroke();
    for (const [from, to, step, big] of [[0, 200, 10, 50], [200, 1000, 50, 200], [1000, 4000, 100, 500]]) {
      for (let m = from; m <= to; m += step) {
        const long = m % big === 0;
        g.strokeStyle = rgba(GLASS, long ? 0.8 : 0.38);
        g.lineWidth = line * (long ? 1 : 0.8);
        g.beginPath(); g.moveTo(x, y(m)); g.lineTo(x + S * (long ? 0.02 : 0.011), y(m)); g.stroke();
      }
    }
    for (const m of [0, 50, 100, 200, 400, 600, 1000, 2000, 3000, 4000])
      type(g, String(m), x + S * 0.028, y(m), S * 0.0145, rgba(GLASS, 0.85), { align: "left" });
    // zone borders and their names, read along the line
    for (const [a, b, name] of [[0, 200, "SUNLIGHT"], [200, 1000, "TWILIGHT"], [1000, 4000, "MIDNIGHT"]]) {
      for (const m of [a, b]) {
        g.strokeStyle = rgba(GLASS, 0.6); g.lineWidth = line;
        g.beginPath(); g.moveTo(x - S * 0.055, y(m)); g.lineTo(x, y(m)); g.stroke();
      }
      g.save();
      g.translate(x - S * 0.043, (y(a) + y(b)) / 2);
      g.rotate(-Math.PI / 2);
      type(g, name, 0, 0, S * 0.0125, rgba(GLASS, 0.6), { track: 0.26 });
      g.restore();
    }
    type(g, "metres", x, gauge.top - S * 0.028, S * 0.017, rgba(GLASS, 0.75), { italic: true });
    sprites.gauge = c;
  }

  function build() {
    line = Math.max(1, S * 0.0011);
    wide = W / H > 1.45;
    if (wide) {
      paintGauge();
      sprites.web = diatom(S * 0.105);
      sprites.corner = triceratium(S * 0.05);
    }
    // one soft dot, reused for every light in the picture
    const d = surface(64, 64), g = d.getContext("2d");
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, rgba(ROSE, 0.9)); f.addColorStop(0.18, rgba(ROSE, 0.42)); f.addColorStop(0.5, rgba(MAUVE, 0.1)); f.addColorStop(1, rgba(MAUVE, 0));
    g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    sprites.glow = d;
    bgKey = "";
    hatch();
  }

  /* ---------------------------------- animal --------------------------------- */
  const RIBS = 64, STEPS = 22, PITCH = 0.3;
  const pose = { x: 0, y: 0, lean: 0, beat: 0 };
  // squeeze: a quick pull and a long, slow opening
  function squeeze(p) {
    p -= Math.floor(p);
    return p < 0.24 ? stage(p, 0, 0.24) : 1 - stage(p, 0.24, 0.95);
  }
  // radius and height of the bell at u (0 crown, 1 rim). The rim follows the crown late.
  function profile(u) {
    const c = squeeze(pose.beat - u * 0.09), psi = u * 1.72;
    return [
      Math.pow(Math.sin(psi), 0.88) * (1 - 0.3 * c * Math.pow(u, 1.6)) * (1 + 0.05 * (1 - c) * u),
      Math.cos(psi) * 0.74 * (1 + 0.17 * c) - 0.1 * u * c,
    ];
  }
  function place(r, h, a) {
    const x = Math.cos(a) * r * R, y = (-h * Math.cos(PITCH) - Math.sin(a) * r * Math.sin(PITCH)) * R;
    const c = Math.cos(pose.lean), s = Math.sin(pose.lean);
    return [pose.x + x * c - y * s, pose.y + x * s + y * c];
  }

  let chains = [];
  let warts = [];
  function hatch() {
    const rnd = seeded(77);
    warts = [];
    for (let i = 0; i < 230; i++) warts.push({ u: 0.08 + 0.84 * Math.sqrt(rnd()), a: rnd() * TAU, s: 0.5 + rnd() });
    chains = [];
    const add = (kind, a, r, h, len, n, i) => {
      const c = { kind, a, r, h, n, seg: (len * S) / n, id: i, pts: new Float32Array(n * 4) };
      const [x, y] = place(r, h, a);
      for (let k = 0; k < n; k++) {
        c.pts[k * 4] = c.pts[k * 4 + 2] = x + Math.sin(k * 0.3 + i) * S * 0.006;
        c.pts[k * 4 + 1] = c.pts[k * 4 + 3] = y + k * c.seg;
      }
      chains.push(c);
    };
    for (let i = 0; i < 8; i++) add("tentacle", ((i + 0.5) / 8) * TAU, 1, 0, 0.37 + rnd() * 0.17, 34, i);
    for (let i = 0; i < 4; i++) add("arm", ((i + 0.62) / 4) * TAU, 0.1, 0.12, 0.42 + rnd() * 0.08, 26, i + 8);
    simT = 0;
    for (let i = 0; i < 240; i++) step(1 / 60);       // let everything hang before anyone looks
  }

  let simT = 0;
  const push = { x: 0, y: 0, vx: 0, vy: 0 };
  function settle(t) {
    pose.beat = t / BEAT;
    const p = pose.beat - Math.floor(pose.beat);
    const rise = p < 0.34 ? stage(p, 0.04, 0.34) : 1 - stage(p, 0.34, 1);
    pose.x = cx + Math.sin(t * 0.11) * S * 0.018;
    pose.y = cy - rise * S * 0.024 + Math.sin(t * 0.17) * S * 0.008;
    pose.lean = -0.13 + Math.sin(t * 0.13) * 0.06;
  }
  function step(dt) {
    simT += dt;
    settle(simT);
    const [rimR, rimH] = profile(0.985);
    const jet = squeeze(pose.beat - 0.1) - squeeze(pose.beat - 0.13);
    const drag = 0.955, reach = S * 0.17;
    push.vx *= 0.94; push.vy *= 0.94;
    for (const c of chains) {
      const q = c.pts, arm = c.kind === "arm";
      const [ax, ay] = arm ? place(c.r, c.h, c.a) : place(rimR, rimH, c.a);
      q[0] = q[2] = ax; q[1] = q[3] = ay;
      const side = Math.cos(c.a), sway = arm ? 0.55 : 1;
      for (let k = 1; k < c.n; k++) {
        const i = k * 4, x = q[i], y = q[i + 1], f = k / c.n;
        // slow eddies, the same for neighbours, so the arms move like things in one sea
        let fx = Math.sin(y / (S * 0.085) - simT * 0.75 + c.id * 0.5) * 0.0105 * sway + Math.sin(y / (S * 0.21) + simT * 0.33) * 0.009;
        let fy = 0.03 + Math.sin(x / (S * 0.1) + simT * 0.4) * 0.006;
        fx += side * (0.012 * (1 - f) + 0.02 * jet * (1 - f)) * (arm ? 0.35 : 1);
        fy += jet * 0.16 * (1 - f * 0.6);
        const dx = x - push.x, dy = y - push.y, near = Math.exp(-(dx * dx + dy * dy) / (reach * reach));
        fx += (push.vx * near) / S; fy += (push.vy * near) / S;
        const vx = (x - q[i + 2]) * drag, vy = (y - q[i + 3]) * drag;
        q[i + 2] = x; q[i + 3] = y;
        q[i] = x + vx + fx * S * 0.006; q[i + 1] = y + vy + fy * S * 0.006;
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let k = 1; k < c.n; k++) {
          const i = k * 4, j = i - 4;
          const dx = q[i] - q[j], dy = q[i + 1] - q[j + 1], d = Math.hypot(dx, dy) || 1, e = (d - c.seg) / d;
          const hold = k === 1 ? 0 : 0.42;
          q[j] += dx * e * hold; q[j + 1] += dy * e * hold;
          q[i] -= dx * e * (1 - hold); q[i + 1] -= dy * e * (1 - hold);
        }
      }
    }
  }

  function trace(pts, close) {                     // a smooth line through points
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++)
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    const e = pts[pts.length - 1];
    ctx.lineTo(e[0], e[1]);
    if (close) ctx.closePath();
  }
  const pointsOf = c => { const out = []; for (let k = 0; k < c.n; k++) out.push([c.pts[k * 4], c.pts[k * 4 + 1]]); return out; };
  function light(x, y, r, a) {
    if (a <= 0.01) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(sprites.glow, x - r, y - r, r * 2, r * 2);
  }
  // where the light of this beat has got to: 0 at the crown, 1 at the rim, on down the arms
  const flash = at => { const d = (pose.beat % 1) * 3.4 - at; return d < 0 ? Math.exp(-d * d * 90) : Math.exp(-d * d * 9); };

  function drawTentacle(c, vis, front) {
    const pts = pointsOf(c), base = (front ? 0.85 : 0.4) * vis;
    ctx.lineCap = "round";
    // thick at the root, a hair at the tip
    for (const [from, to, w, a] of [[0, 34, 1.1, 0.8], [0, 22, 1.7, 0.45], [0, 11, 2.7, 0.45]]) {
      ctx.globalAlpha = base * a;
      ctx.strokeStyle = rgba(MAUVE, 1);
      ctx.lineWidth = line * w;
      ctx.beginPath(); trace(pts.slice(from, to)); ctx.stroke();
    }
    ctx.fillStyle = rgba(PEARL, 1);
    for (let k = 2; k < c.n; k++) {
      const lit = flash(1 + (k / c.n) * 1.7);
      ctx.globalAlpha = base * (0.28 + 0.7 * lit);
      ctx.beginPath(); ctx.arc(pts[k][0], pts[k][1], line * mix(1.5, 0.7, k / c.n) * (1 + lit * 0.5), 0, TAU); ctx.fill();
      light(pts[k][0], pts[k][1], S * 0.017, lit * 0.6 * base);
    }
  }
  // a mouth arm: a ribbon whose edges are far longer than its middle, so they ruffle
  function drawArm(c, vis, front, t) {
    const pts = pointsOf(c), n = c.n, FINE = 4, lanes = 9;
    const mid = [];
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < FINE; j++) {
      const f = j / FINE, p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(n - 1, k + 2)];
      const cr = i => 0.5 * (2 * p1[i] + (p2[i] - p0[i]) * f + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * f * f + (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * f * f * f);
      mid.push([cr(0), cr(1)]);
    }
    const m = mid.length, normals = mid.map((p, i) => {
      const a = mid[Math.max(0, i - 2)], b = mid[Math.min(m - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      return [-dy / d, dx / d, dx / d, dy / d];
    });
    const edge = (lane, i) => {
      const s = i / m, w = S * 0.034 * Math.pow(Math.sin(Math.PI * Math.pow(mix(0.06, 1, s), 0.62)), 0.8);
      const ph = s * 62 + c.id * 2.1 - t * 0.8 + Math.sin(s * 17 + c.id) * 0.9, far = Math.abs(lane), sign = lane < 0 ? 1.9 : 0;
      const out = w * lane * (0.7 + 0.34 * far * Math.sin(ph + sign)), along = Math.min(w, S * 0.02) * far * far * 0.3 * Math.cos(ph + sign);
      const [nx, ny, tx, ty] = normals[i];
      return [mid[i][0] + nx * out + tx * along, mid[i][1] + ny * out + ty * along];
    };
    const base = (front ? 1 : 0.5) * vis;
    const left = [], right = [];
    for (let i = 0; i < m; i++) { left.push(edge(-1, i)); right.push(edge(1, i)); }
    ctx.globalAlpha = base * 0.11;
    ctx.fillStyle = rgba(ROSE, 1);
    ctx.beginPath(); trace(left.concat(right.slice().reverse()), true); ctx.fill();
    for (let l = 0; l < lanes; l++) {
      const lane = (l / (lanes - 1)) * 2 - 1, rim = l === 0 || l === lanes - 1;
      ctx.globalAlpha = base * (rim ? 0.85 : 0.26);
      ctx.strokeStyle = rgba(rim ? PEARL : MAUVE, 1);
      ctx.lineWidth = line * (rim ? 1.05 : 0.8);
      const p = rim ? (l ? right : left) : mid.map((_, i) => edge(lane, i));
      ctx.beginPath(); trace(p); ctx.stroke();
    }
    for (let i = 3; i < m; i += 5) light(mid[i][0], mid[i][1], S * 0.034, flash(0.9 + (i / m) * 1.5) * 0.5 * base);
  }

  function drawBell(vis, grown) {
    // the whole surface once per frame, as points on screen
    const prof = [];
    for (let j = 0; j <= STEPS; j++) prof.push(profile(j / STEPS));
    const last = Math.max(1, Math.round(STEPS * grown));
    const rib = a => { const p = []; for (let j = 0; j <= last; j++) p.push(place(prof[j][0], prof[j][1], a)); return p; };
    const facing = a => Math.sin(a) < 0;            // the near side of the bell
    const ribs = (near, step, off, color, alpha, width) => {
      ctx.globalAlpha = alpha * vis; ctx.strokeStyle = color; ctx.lineWidth = line * width;
      ctx.beginPath();
      for (let i = 0; i < RIBS; i += step) { const a = ((i + off) / RIBS) * TAU; if (facing(a) === near) trace(rib(a)); }
      ctx.stroke();
    };
    const hoop = (u, near) => {
      const [r, h] = profile(u), p = [], from = near ? Math.PI : 0;
      for (let i = 0; i <= 40; i++) p.push(place(r, h, from + (i / 40) * Math.PI));
      trace(p);
    };
    // the rim hangs in 16 lappets
    const rim = near => {
      const p = [], from = near ? Math.PI : 0;
      for (let i = 0; i <= 96; i++) {
        const a = from + (i / 96) * Math.PI, w = Math.abs(Math.sin(a * 8));
        const [r, h] = prof[STEPS];
        p.push(place(r * (1 - 0.035 * w), h - 0.085 * Math.pow(w, 0.6), a));
      }
      return p;
    };

    return {
      back() {
        ribs(false, 2, 0, rgba(GLASS, 1), 0.2, 0.8);
        if (grown > 0.95) {
          ctx.globalAlpha = 0.35 * vis; ctx.strokeStyle = rgba(MAUVE, 1); ctx.lineWidth = line;
          ctx.beginPath(); trace(rim(false)); ctx.stroke();
        }
      },
      // four horseshoes of eggs, the warmest thing in the picture
      heart() {
        const beatGlow = 0.6 + 0.4 * flash(0.35);
        for (let k = 0; k < 4; k++) {
          const a0 = (k / 4) * TAU + 0.3, near = facing(a0) ? 1 : 0.55;
          for (const [grow, w, al] of [[1, 5.5, 0.16], [1, 1.5, 0.95], [0.72, 1, 0.6], [0.46, 0.9, 0.4]]) {
            const p = [];
            for (let i = 0; i <= 44; i++) {
              const q = -2.5 + (i / 44) * 5, fold = 1 + 0.09 * Math.sin(i * 1.55);
              const lx = 0.36 - Math.cos(q) * 0.16 * grow * fold, lz = Math.sin(q) * 0.2 * grow * fold;
              const rr = Math.hypot(lx, lz), aa = a0 + Math.atan2(lz, lx);
              p.push(place(rr, 0.5 - rr * 0.75, aa));
            }
            ctx.globalAlpha = al * vis * near * beatGlow; ctx.strokeStyle = rgba(ROSE, 1); ctx.lineWidth = line * w;
            ctx.beginPath(); trace(p); ctx.stroke();
          }
          const [gx, gy] = place(0.33, 0.33, a0);
          light(gx, gy, R * 0.32, 0.34 * beatGlow * vis * near);
        }
      },
      front() {
        // jelly: almost clear in the middle, thick with light at the edge
        // the outline is where the surface turns away from us, not simply its two sides
        const lhs = [], rhs = [];
        const FINE = 48;
        for (let j = 1; j <= FINE; j++) {
          const u = Math.pow(j / FINE, 1.4) * grown, p = profile(Math.max(0, u - 0.01)), q = profile(u + 0.01), [rr, hh] = profile(u);
          const turn = ((q[0] - p[0]) * Math.tan(PITCH)) / (p[1] - q[1]);
          if (turn >= 1) continue;
          const a = Math.asin(Math.max(-1, turn));
          rhs.push(place(rr, hh, a));
          lhs.push(place(rr, hh, Math.PI - a));
        }
        if (!rhs.length) return;
        const outline = lhs.reverse().concat(rhs);
        const [gx, gy] = place(0, 0.2, 0);
        const body = ctx.createRadialGradient(gx, gy, R * 0.15, gx, gy, R * 1.04);
        body.addColorStop(0, rgba(MAUVE, 0.03)); body.addColorStop(0.68, rgba(MAUVE, 0.09)); body.addColorStop(1, rgba(ROSE, 0.3));
        ctx.globalAlpha = vis; ctx.fillStyle = body;
        ctx.beginPath(); trace(grown > 0.95 ? outline.concat(rim(true).reverse()) : outline, true); ctx.fill();

        ribs(true, 1, 0.5, rgba(MAUVE, 1), 0.24, 0.8);
        ribs(true, 4, 2, rgba(PEARL, 1), 0.42, 1);
        ctx.globalAlpha = 0.2 * vis; ctx.strokeStyle = rgba(GLASS, 1); ctx.lineWidth = line * 0.8;
        ctx.beginPath();
        for (const u of [0.2, 0.36, 0.52, 0.68, 0.84]) if (u < grown) hoop(u, true);
        ctx.stroke();

        // this beat's light, sweeping from crown to rim
        const at = (pose.beat % 1) * 3.4;
        if (at < 1.15 && grown > 0.95) for (let i = 0; i < 9; i++) {
          const u = at - i * 0.028;
          if (u <= 0.02 || u > 1) continue;
          ctx.globalAlpha = 0.34 * (1 - i / 9) * vis; ctx.strokeStyle = rgba(ROSE, 1); ctx.lineWidth = line * 1.8;
          ctx.beginPath(); hoop(u, true); ctx.stroke();
        }
        ctx.fillStyle = rgba(PEARL, 1);
        for (const w of warts) {
          if (!facing(w.a) || w.u > grown) continue;
          const [r, h] = profile(w.u), [x, y] = place(r, h, w.a), lit = flash(w.u);
          ctx.globalAlpha = (0.26 + 0.74 * lit) * vis;
          ctx.beginPath(); ctx.arc(x, y, line * w.s * (0.9 + lit * 0.8), 0, TAU); ctx.fill();
          if (w.s > 1.1) light(x, y, S * 0.014, lit * 0.7 * vis);
        }
        ctx.strokeStyle = rgba(PEARL, 1); ctx.lineWidth = line * 1.4; ctx.globalAlpha = 0.85 * vis;
        ctx.beginPath(); trace(outline); ctx.stroke();
        if (grown > 0.95) { ctx.lineWidth = line * 1.25; ctx.beginPath(); trace(rim(true)); ctx.stroke(); }
      },
    };
  }

  /* ------------------------------- the rest of it ------------------------------ */
  const snow = [], herd = [];
  { const rnd = seeded(5);
    for (let i = 0; i < 150; i++) snow.push({ x: rnd(), y: rnd(), z: 0.25 + rnd() * rnd() * 1.1, p: rnd() * TAU });
    for (const [x, y, z] of [[0.3, 0.1, 0.5], [0.69, 0.62, 0.36], [0.22, 0.75, 0.3], [0.79, 0.3, 0.26], [0.6, 0.95, 0.22]]) herd.push({ x, y, z, p: rnd() }); }

  function drawFar(t, vis, f) {
    // others of its kind, a long way off
    ctx.lineCap = "round";
    for (const h of herd) {
      const p = t / (BEAT * 1.3) + h.p * 7, c = squeeze(p), r = S * 0.075 * h.z;
      const x = h.x * W + Math.sin(t * 0.07 + h.p * 9) * S * 0.03, y = (((h.y - t * 0.0022 * h.z) % 1.3) + 1.3) % 1.3 * H - H * 0.12;
      const w = r * (1 - 0.24 * c), t0 = r * (0.8 + 0.15 * c);
      ctx.globalAlpha = vis * h.z * 0.95; ctx.strokeStyle = rgba(GLASS, 0.75); ctx.lineWidth = line * 0.8;
      ctx.beginPath();
      ctx.moveTo(x - w, y); ctx.bezierCurveTo(x - w, y - t0 * 1.35, x + w, y - t0 * 1.35, x + w, y);
      ctx.quadraticCurveTo(x, y + r * 0.22, x - w, y);
      for (let i = -2; i <= 2; i++) { ctx.moveTo(x + i * w * 0.2, y - t0); ctx.quadraticCurveTo(x + i * w * 0.5, y - t0 * 0.7, x + i * w * 0.46, y + r * 0.08); }
      for (let i = -3; i <= 3; i++) {
        const sx = x + i * w * 0.31, s = Math.sin(t * 0.5 + i + h.p * 8) * r * 0.2;
        ctx.moveTo(sx, y); ctx.bezierCurveTo(sx + s, y + r * 0.8, sx - s, y + r * 1.5, sx + s * 0.7, y + r * (2.5 - Math.abs(i) * 0.2));
      }
      ctx.stroke();
      ctx.globalAlpha *= 0.12; ctx.fillStyle = rgba(GLASS, 1);
      ctx.beginPath(); ctx.moveTo(x - w, y); ctx.bezierCurveTo(x - w, y - t0 * 1.35, x + w, y - t0 * 1.35, x + w, y); ctx.fill();
    }
    // marine snow, always falling
    ctx.fillStyle = "rgb(206,228,224)";
    for (const s of snow) {
      const y = ((s.y + t * 0.0042 * s.z) % 1) * H, x = s.x * W + Math.sin(t * 0.24 + s.p) * S * 0.012 * s.z;
      ctx.globalAlpha = vis * (0.12 + 0.34 * s.z) * (0.75 + 0.25 * Math.sin(t * 0.9 + s.p)) * mix(0.75, 1, f);
      ctx.beginPath(); ctx.arc(x, y, line * (0.45 + s.z), 0, TAU); ctx.fill();
    }
  }

  function drawGauge(f, vis, grown) {
    const y = gauge.top + f * gauge.len * grown, x = gauge.x;
    ctx.globalAlpha = vis;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, mix(gauge.top - S * 0.05, H, grown)); ctx.clip();
    ctx.drawImage(sprites.gauge, x - sprites.gauge.width / 2, 0);
    ctx.restore();
    // the lead on its line
    ctx.strokeStyle = rgba(ROSE, 1); ctx.lineWidth = line * 1.7;
    ctx.beginPath(); ctx.moveTo(x, gauge.top); ctx.lineTo(x, y - S * 0.012); ctx.stroke();
    light(x, y, S * 0.045, 0.6 * vis);
    ctx.globalAlpha = vis; ctx.fillStyle = rgba(ROSE, 1);
    ctx.beginPath();
    ctx.moveTo(x, y - S * 0.015); ctx.quadraticCurveTo(x + S * 0.008, y + S * 0.002, x, y + S * 0.011); ctx.quadraticCurveTo(x - S * 0.008, y + S * 0.002, x, y - S * 0.015);
    ctx.fill();
    // the reading, on the free side of the line
    ctx.strokeStyle = rgba(ROSE, 0.7); ctx.lineWidth = line;
    ctx.beginPath(); ctx.moveTo(x + S * 0.012, y); ctx.lineTo(x + S * 0.078, y); ctx.stroke();
    type(ctx, `${Math.round(depthAt(f * grown)).toLocaleString("en").replace(",", "\u2009")} m`, x + S * 0.086, y - S * 0.001, S * 0.023, rgba(PEARL, 1), { align: "left" });
  }

  function drawMoon(x, y, r, date, vis, grown) {
    const phase = moonPhase(date), pull = Math.cos(phase * 2 * TAU);   // 1 springs, -1 neaps
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = vis;
    if (grown < 1) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 2, -Math.PI / 2, -Math.PI / 2 + TAU * grown); ctx.clip(); }
    ring(ctx, r, rgba(GLASS, 0.8), line * 1.2);
    ring(ctx, r * 0.965, rgba(GLASS, 0.3), line * 0.7);
    ctx.lineWidth = line * 0.9;
    // the 29 and a half days of the moon, today's marked
    for (let i = 0; i < 59; i++) {
      const a = (i / 59) * TAU - Math.PI / 2, long = i % 2 === 0;
      ctx.strokeStyle = rgba(GLASS, long ? 0.7 : 0.3);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.965, Math.sin(a) * r * 0.965); ctx.lineTo(Math.cos(a) * r * (long ? 0.9 : 0.93), Math.sin(a) * r * (long ? 0.9 : 0.93)); ctx.stroke();
    }
    const now = phase * TAU - Math.PI / 2;
    ctx.save();
    ctx.rotate(now);
    ctx.fillStyle = rgba(ROSE, 1);
    ctx.beginPath(); ctx.moveTo(r * 1.015, 0); ctx.lineTo(r * 1.1, -r * 0.035); ctx.lineTo(r * 1.1, r * 0.035); ctx.fill();
    // the sea, heaped up towards the moon and away from it; contour by contour
    const heap = 0.115 + pull * 0.075;
    for (let i = 0; i < 6; i++) {
      const b = r * (0.56 + i * 0.035);
      ctx.strokeStyle = rgba(GLASS, 0.62 - i * 0.09); ctx.lineWidth = line * 0.9;
      ctx.beginPath(); ctx.ellipse(0, 0, b * (1 + heap), b * (1 - heap), 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    const m = r * 0.4, waxing = phase < 0.5, curve = Math.cos(phase * TAU) * m;
    ctx.beginPath(); ctx.arc(0, 0, m, 0, TAU); ctx.fillStyle = "#06121d"; ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, m, -Math.PI / 2, Math.PI / 2, !waxing);
    ctx.ellipse(0, 0, Math.abs(curve), m, 0, Math.PI / 2, -Math.PI / 2, (curve > 0) === waxing);
    ctx.fillStyle = rgba(PEARL, 0.95); ctx.fill();
    // a few seas on the moon as well
    ctx.save(); ctx.clip();
    ctx.fillStyle = "rgba(120,108,128,.2)";
    for (const [a, b, c] of [[-0.3, -0.35, 0.27], [0.2, -0.3, 0.2], [0.38, 0.02, 0.17], [-0.42, 0.12, 0.24], [0.02, 0.55, 0.1]]) { ctx.beginPath(); ctx.arc(a * m, b * m, c * m, 0, TAU); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, m, 0, TAU); ctx.strokeStyle = rgba(GLASS, 0.7); ctx.lineWidth = line; ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = vis * grown;
    const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
    type(ctx, names[Math.round(phase * 8) % 8], x, y + r * 1.25, S * 0.021, rgba(PEARL, 0.95));
    type(ctx, pull > 0.5 ? "spring tides" : pull < -0.5 ? "neap tides" : Math.sin(phase * 2 * TAU) > 0 ? "tides easing" : "tides building", x, y + r * 1.25 + S * 0.028, S * 0.017, rgba(GLASS, 0.85), { italic: true });
  }

  /* ----------------------------------- draw ----------------------------------- */
  let lastNow = 0, owed = 0;
  // bare leaves out everything that tells the time, for the CSS-only edition's still picture
  function draw(now, date, intro, bare) {
    const passed = (now - lastNow) / 1000;
    lastNow = now;
    if (passed > 0 && passed < 0.25) {
      owed = Math.min(owed + passed, 0.1);
      while (owed >= 1 / 60) { step(1 / 60); owed -= 1 / 60; }
    }
    const f = sounding(date), t = simT;
    paintWater(f);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(sprites.water, 0, 0);

    drawFar(t, stage(intro, 0, 0.5), f);

    const grown = stage(intro, 0.05, 0.6), vis = stage(intro, 0, 0.25), trail = stage(intro, 0.45, 0.95);
    const bell = drawBell(vis, grown);
    for (const c of chains) if (c.kind === "tentacle" && Math.sin(c.a) > 0) drawTentacle(c, trail, false);
    bell.back();
    for (const c of chains) if (c.kind === "arm" && Math.sin(c.a) > 0) drawArm(c, trail, false, t);
    bell.heart();
    for (const c of chains) if (c.kind === "arm" && Math.sin(c.a) <= 0) drawArm(c, trail, true, t);
    bell.front();
    for (const c of chains) if (c.kind === "tentacle" && Math.sin(c.a) <= 0) drawTentacle(c, trail, true);

    if (bare) return;
    if (wide) {
      const p = stage(intro, 0.25, 0.9), a = stage(intro, 0.2, 0.5), rx = 2 * cx - gauge.x;
      drawGauge(f, a, p);
      drawMoon(rx, H * 0.29, S * 0.125, date, a, p);
      ctx.globalAlpha = stage(intro, 0.4, 1) * 0.9;
      for (const [img, x, y, spin] of [[sprites.web, rx, H * 0.68, 0.035], [sprites.corner, rx - S * 0.12, H * 0.84, -0.07]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * spin); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
      }
    }
    // the hour and the day, under the animal
    ctx.globalAlpha = stage(intro, 0.7, 1);
    type(ctx, date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }), cx, H - S * 0.092, S * 0.05, rgba(PEARL, 1), { weight: 300, track: 0.03 });
    type(ctx, date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), cx, H - S * 0.045, S * 0.0195, rgba(GLASS, 0.95), { italic: true });
    ctx.globalAlpha = 1;
  }

  return {
    resize(w, h) {
      if (w === W && h === H) return;
      canvas.width = W = w;
      canvas.height = H = h;
      S = Math.min(W, H);
      R = S * 0.215;
      cx = W / 2;
      cy = H * 0.3;
      build();
    },
    // intro runs 0..1 as the plate is drawn in; pass 1 to skip it
    draw,
    // the pointer passing through the water, in canvas pixels
    stir(x, y, dx, dy) {
      const cap = v => Math.max(-S * 0.05, Math.min(S * 0.05, v));
      push.x = x; push.y = y;
      push.vx = cap(push.vx + dx * 0.35) ; push.vy = cap(push.vy + dy * 0.35);
    },
    get beat() { return pose.beat; },
  };
};
