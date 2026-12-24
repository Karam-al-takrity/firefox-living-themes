/* =====================================================================
   AME (rain) - rain.js
   A wet window over a neon street, drawn live.

   - The street is built in perspective on a small 2D canvas. The sky, the
     number of lit windows and the traffic follow the real hour. A train
     crosses at the start of every minute.
   - A WebGL pass throws it out of focus, so every light becomes a disc.
   - The glass is a second pass: drops carry a map of their own curvature and
     show the street bent and upside down, as real drops do. Running drops
     swallow small ones and leave a clear track in the condensation.
   - The time is written in that condensation with a fingertip. When a digit
     changes, the old one fogs over and the new one is written.
   - The pointer wipes the glass. The cat watches the drops, or the pointer.

   Loaded by chrome.js, and by tools/ame-preview.html for testing.
   ===================================================================== */
this.createAme = function (host) {
  const doc = host.ownerDocument;
  const HTML = "http://www.w3.org/1999/xhtml";
  const TAU = Math.PI * 2;
  const CYAN = "61,224,255", PINK = "255,79,154", AMBER = "255,179,92", COOL = "196,222,255";
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = (t, a, b) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
  const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rgba = (c, a) => `rgba(${c},${a})`;

  function canvas(w, h) {
    const c = doc.createElementNS(HTML, "canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  const glass = canvas(2, 2), room = canvas(2, 2);
  for (const c of [glass, room]) {
    c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;";
    host.append(c);
  }
  const ctx = room.getContext("2d");
  let W = 0, H = 0, S = 0;

  /* ================================= the street ================================= */
  // a 1600 x 900 picture, drawn smaller; +x right, +y up, +z away, in metres
  const CW = 1280, CH = 720, K = CW / 1600;
  const F = 760, EYE = 24, HORIZON = 400, HALF = 10;
  const px = (x, z) => 800 + (x * F) / z;
  const py = (y, z) => HORIZON - ((y - EYE) * F) / z;
  const city = canvas(CW, CH), cg = city.getContext("2d", { alpha: false });
  const still = canvas(CW, CH);
  let stillKey = "";

  // hour, sky top, sky at the street's end, daylight, share of windows lit
  const HOURS = [
    [0, [7, 9, 20], [44, 30, 62], 0, 0.3],
    [3, [5, 7, 16], [32, 24, 50], 0, 0.13],
    [5.5, [12, 17, 34], [58, 48, 82], 0.08, 0.2],
    [7.5, [62, 78, 104], [156, 146, 158], 0.65, 0.42],
    [12, [98, 114, 134], [176, 188, 198], 1, 0.24],
    [15.5, [82, 96, 120], [172, 170, 178], 0.8, 0.34],
    [17.5, [34, 36, 74], [186, 104, 122], 0.28, 0.58],
    [19.5, [11, 13, 32], [84, 44, 86], 0.03, 0.66],
    [22, [8, 10, 23], [54, 34, 70], 0, 0.5],
    [24, [7, 9, 20], [44, 30, 62], 0, 0.3],
  ];
  function hourOf(date) {
    const h = date.getHours() + date.getMinutes() / 60;
    let i = 1;
    while (h > HOURS[i][0]) i++;
    const a = HOURS[i - 1], b = HOURS[i], k = (h - a[0]) / (b[0] - a[0]);
    const three = n => a[n].map((v, j) => mix(v, b[n][j], k));
    return { top: three(1), end: three(2), day: mix(a[3], b[3], k), lit: mix(a[4], b[4], k) };
  }
  const css = (c, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
  const blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

  const BLOCKS = [[150, 260, 62, 58], [106, 148, 46, 74], [76, 104, 70, 40], [45, 74, 38, 56], [24, 37, 60, 34], [6, 23, 44, 66]];
  const SIGNS = [
    [-1, 124, 12, 20, "ホテル", PINK], [1, 112, 9, 15, "本", AMBER], [1, 92, 11, 22, "カラオケ", CYAN], [-1, 84, 9, 19, "ラーメン", AMBER],
    [1, 66, 15, 27, "喫茶", PINK], [-1, 60, 17, 27, "夜市", CYAN], [-1, 48, 8, 12.5, "花", PINK], [1, 50, 8, 12, "薬", CYAN],
    [1, 33, 19, 31, "雨の夜", PINK], [-1, 29, 21, 30, "カフェ", CYAN], [1, 25.500, 13.500, 17, "酒", AMBER],
  ];
  function quad(g, pts) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  }
  function paintStill(date) {
    const key = date.getHours() + ":" + Math.floor(date.getMinutes() / 5);
    if (key === stillKey) return;
    stillKey = key;
    const sky = hourOf(date), g = still.getContext("2d", { alpha: false }), rnd = seeded(91), dark = 1 - sky.day;
    g.setTransform(K, 0, 0, K, 0, 0);
    const v = g.createLinearGradient(0, 0, 0, HORIZON + 40);
    v.addColorStop(0, css(sky.top)); v.addColorStop(1, css(sky.end));
    g.fillStyle = v; g.fillRect(0, 0, 1600, 900);
    // low cloud, lit from below
    for (let i = 0; i < 16; i++) {
      const x = rnd() * 1600, y = rnd() * 300, r = 130 + rnd() * 260, c = g.createRadialGradient(0, 0, 0, 0, 0, r);
      c.addColorStop(0, css(blend(sky.end, sky.top, 0.3), 0.3)); c.addColorStop(1, css(sky.end, 0));
      g.save(); g.translate(x, y); g.scale(1.8, 0.5); g.fillStyle = c; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
    }
    // towers a long way off
    for (let i = 0; i < 26; i++) {
      const x = 640 + rnd() * 320, w = 12 + rnd() * 24, h = 40 + rnd() * 150;
      g.fillStyle = css(blend(sky.end, [14, 16, 34], 0.32 + rnd() * 0.3));
      g.fillRect(x, HORIZON + 40 - h, w, h + 40);
      for (let k = 0; k < 16; k++) if (rnd() < sky.lit) { g.fillStyle = rgba(AMBER, 0.45); g.fillRect(x + 2 + rnd() * (w - 5), HORIZON + 30 - rnd() * h, 2, 2.5); }
    }
    // the wet road
    const far = py(0, 260), road = g.createLinearGradient(0, far, 0, 900);
    road.addColorStop(0, css(blend(sky.end, [20, 20, 40], 0.35))); road.addColorStop(0.25, css(blend(sky.top, [18, 20, 38], 0.6))); road.addColorStop(1, css(blend(sky.top, [8, 10, 20], 0.7)));
    g.fillStyle = road; g.fillRect(0, far, 1600, 900 - far);

    for (const [z0, z1, hl, hr] of BLOCKS) for (const side of [-1, 1]) {
      const h = side < 0 ? hl : hr, x = side * (HALF + rnd() * 1.4), mist = clamp01((z0 - 6) / 210) * 0.8;
      const wall = blend(blend([15, 17, 33], [66, 74, 92], sky.day * 0.75), sky.end, mist);
      const X0 = px(x, z0), X1 = px(x, z1);
      // the end wall, facing us
      g.fillStyle = css(blend(wall, [4, 5, 12], 0.4));
      quad(g, [[X0, py(h, z0)], [px(x + side * 60, z0), py(h, z0)], [px(x + side * 60, z0), py(0, z0)], [X0, py(0, z0)]]);
      const face = g.createLinearGradient(X0, 0, X1, 0);
      face.addColorStop(0, css(wall)); face.addColorStop(1, css(blend(wall, sky.end, 0.22)));
      g.fillStyle = face;
      quad(g, [[X0, py(h, z0)], [X1, py(h, z1)], [X1, py(0, z1)], [X0, py(0, z0)]]);
      g.strokeStyle = css(blend(wall, [190, 205, 235], 0.25), 0.8); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(X0, py(h, z0)); g.lineTo(X1, py(h, z1)); g.stroke();
      const pane = z0 > 100 ? 3.4 : 2.3;
      for (let y = 5; y < h - 3; y += 3.3) {
        const sleepy = 0.55 + rnd() * 0.9;            // some floors are offices, some are homes
        for (let z = Math.max(z0, 7) + 0.7; z + pane * 0.7 < z1; z += pane) {
          const on = rnd() * sleepy < sky.lit * 0.62, tint = rnd(), glow = 0.45 + rnd() * 0.55, blind = rnd() < 0.35 ? rnd() * 1.1 : 0;
          const zb = z + pane * 0.62;
          if (on) g.fillStyle = rgba(tint < 0.66 ? "255,196,120" : tint < 0.9 ? COOL : "255,150,170", glow * (1 - mist * 0.55) * mix(1, 0.6, sky.day));
          else g.fillStyle = css(blend(wall, sky.day > 0.2 ? [150, 166, 188] : [40, 50, 84], 0.3), 0.8);
          quad(g, [[px(x, z), py(y + 1.9 - (on ? blind : 0), z)], [px(x, zb), py(y + 1.9 - (on ? blind : 0), zb)], [px(x, zb), py(y, zb)], [px(x, z), py(y, z)]]);
        }
      }
      // shop fronts spill light over the pavement
      for (let z = Math.max(z0, 24) + 1; z + 4 < z1; z += 5.5) {
        const c = rnd() < 0.55 ? AMBER : rnd() < 0.5 ? COOL : PINK, a = (0.35 + rnd() * 0.5) * mix(1, 0.45, sky.day) * (1 - mist * 0.5);
        g.fillStyle = rgba(c, a);
        quad(g, [[px(x, z), py(3.1, z)], [px(x, z + 4), py(3.1, z + 4)], [px(x, z + 4), py(0.4, z + 4)], [px(x, z), py(0.4, z)]]);
        streak(g, px(x - side * 1.2, z + 2), py(0, z + 2), (2.6 * F) / z, c, a * 0.4 * (0.4 + dark * 0.6));
      }
      for (const s of SIGNS) if (s[0] === side && s[1] >= z0 && s[1] < z1) paintSign(g, s, dark, 1);
      if (z0 === 45) {
        // the elevated line, crossing between the blocks
        const top = py(9, 41), l = px(-HALF - 2, 41), r = px(HALF + 2, 41);
        if (side > 0) {
          g.fillStyle = css(blend([12, 13, 26], sky.end, 0.16 + sky.day * 0.25)); g.fillRect(l, top, r - l, 20);
          g.fillRect(l + 20, top, 13, py(0, 41) - top); g.fillRect(r - 33, top, 13, py(0, 41) - top);
          g.fillStyle = css([170, 190, 225], 0.35); g.fillRect(l, top, r - l, 1.6);
        }
      }
    }
    // street lamps
    for (const z of [132, 98, 74, 56, 34]) for (const side of [-1, 1]) {
      lamp(g, px(side * 8.4, z), py(7, z), 260 / z, AMBER, 0.9 * (0.25 + dark * 0.75));
      streak(g, px(side * 8.4, z), py(0, z), 110 / z, AMBER, 0.4 * dark);
    }
    // haze where the street ends
    const haze = g.createRadialGradient(800, HORIZON + 30, 0, 800, HORIZON + 30, 420);
    haze.addColorStop(0, css(blend(sky.end, [255, 190, 170], 0.2), 0.5)); haze.addColorStop(1, css(sky.end, 0));
    g.fillStyle = haze; g.fillRect(300, 0, 1000, 900);
  }
  function streak(g, x, y, w, c, a) {
    if (y > 900) return;
    const len = Math.min(900 - y, 60 + w * 9), s = g.createLinearGradient(0, y, 0, y + len);
    s.addColorStop(0, rgba(c, a)); s.addColorStop(0.4, rgba(c, a * 0.45)); s.addColorStop(1, rgba(c, 0));
    g.globalCompositeOperation = "lighter"; g.fillStyle = s;
    // broken up by ripples
    for (let k = 0; k < len; k += 5) { const j = Math.sin(k * 0.9 + x) * w * 0.12; g.fillRect(x - w / 2 + j, y + k, w * (0.75 + 0.25 * Math.sin(k * 1.7 + x)), 3.6); }
    g.globalCompositeOperation = "source-over";
  }
  function lamp(g, x, y, r, c, a) {
    g.globalCompositeOperation = "lighter";
    const s = g.createRadialGradient(x, y, 0, x, y, r * 5);
    s.addColorStop(0, rgba("255,246,226", a)); s.addColorStop(0.14, rgba(c, a * 0.85)); s.addColorStop(0.3, rgba(c, a * 0.2)); s.addColorStop(1, rgba(c, 0));
    g.fillStyle = s; g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    g.globalCompositeOperation = "source-over";
  }
  function paintSign(g, [side, z, y0, y1, text, c], dark, on) {
    const a = px(side * (HALF + 0.4), z), b = px(side * (HALF - 2), z), x = Math.min(a, b), w = Math.abs(b - a), top = py(y1, z), h = py(y0, z) - top;
    g.fillStyle = "#0b0c18"; g.fillRect(x, top, w, h);
    g.save();
    g.globalAlpha = on * mix(0.62, 1, dark);
    g.fillStyle = rgba(c, 0.2); g.fillRect(x, top, w, h);
    g.shadowColor = rgba(c, 1); g.shadowBlur = w * 0.7 * K;
    g.strokeStyle = rgba(c, 1); g.lineWidth = Math.max(1.5, w * 0.06);
    g.strokeRect(x + w * 0.09, top + w * 0.09, w * 0.82, h - w * 0.18);
    const step = (h - w * 0.3) / text.length, size = Math.min(w * 0.68, step * 0.95);
    g.font = `700 ${size}px "Noto Sans CJK JP", "Yu Gothic", "Hiragino Sans", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff3f8";
    [...text].forEach((ch, i) => {
      const cy = top + w * 0.15 + step * (i + 0.5);
      if (ch === "ー") { g.save(); g.translate(x + w / 2, cy); g.rotate(Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); } else g.fillText(ch, x + w / 2, cy);
    });
    g.restore();
    if (on === 1) streak(g, x + w / 2, py(0, z), w * 0.9, c, 0.5 * (0.35 + dark * 0.65));
  }

  function paintCity(t, date, sky, flash) {
    paintStill(date);
    const g = cg, dark = 1 - sky.day, s = date.getSeconds() + date.getMilliseconds() / 1000;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(still, 0, 0);
    g.setTransform(K, 0, 0, K, 0, 0);
    // cars: headlights coming, tail lights going. Fewer in the small hours.
    const cars = Math.round(3 + sky.lit * 9 + sky.day * 2);
    for (let i = 0; i < cars; i++) for (const way of [-1, 1]) {
      const v = 5.5 + (i % 3), run = 190, z = 37 + ((((i * 37.7 + way * 11 - way * -1 * t * v) % run) + run) % run), x = way * 3.6;
      if (z > 210) continue;
      const c = way < 0 ? COOL : "255,58,62", r = 150 / z, y = py(0.8, z), a = (way < 0 ? 0.95 : 0.8) * (0.45 + dark * 0.55);
      g.fillStyle = `rgba(6,7,14,${0.75 * (1 - z / 260)})`;
      g.fillRect(px(x - 1, z), py(1.7, z), (2 * F) / z, (1.5 * F) / z);
      for (const e of [-0.75, 0.75]) { lamp(g, px(x + e, z), y, r, c, a); streak(g, px(x + e, z), py(0, z), r * 2.6, c, a * 0.4); }
    }
    // the train, on the minute
    const run = s < 13 ? s / 13 : -1;
    if (run >= 0) {
      const l = px(-HALF - 0.6, 41), r = px(HALF + 0.6, 41), y = py(12.7, 41), h = py(9.2, 41) - y, dir = date.getMinutes() % 2 ? 1 : -1;
      g.save();
      g.beginPath(); g.rect(l, y - 12, r - l, h + 14); g.clip();
      const len = 1900, x0 = dir > 0 ? mix(l - len, r + 20, run) : mix(r + 20, l - len, run);
      for (let k = 0; k < 6; k++) {
        const cx = x0 + k * 316;
        g.fillStyle = css(blend([30, 34, 56], sky.end, 0.2 + sky.day * 0.3)); g.fillRect(cx, y, 308, h);
        g.fillStyle = rgba(CYAN, 0.7); g.fillRect(cx, y + h * 0.78, 308, 3);
        g.fillStyle = "rgba(255,236,200,.95)";
        for (let q = 0; q < 9; q++) g.fillRect(cx + 10 + q * 33, y + h * 0.2, q % 3 === 1 ? 14 : 26, h * 0.42);
      }
      g.restore();
    }
    // one tube is on its way out
    if (Math.sin(t * 1.3) + Math.sin(t * 7.1) + Math.sin(t * 23) > 1.7) paintSign(g, SIGNS[8], dark, 0.25);
    // rain between here and there
    g.strokeStyle = `rgba(200,216,246,${0.1 + sky.day * 0.05 + flash * 0.3})`; g.lineWidth = 1.1;
    g.beginPath();
    for (let i = 0; i < 150; i++) {
      const z = 0.5 + ((i * 0.618) % 1), y = (((i * 0.377 + t * 1.5 * z) % 1) * 1100) - 100, x = (((i * 0.7548 + 0.03 * t * z) % 1) * 1700) - 50, l = 34 * z;
      g.moveTo(x, y); g.lineTo(x - l * 0.09, y + l);
    }
    g.stroke();
    if (flash > 0.01) { g.fillStyle = `rgba(196,206,255,${flash * 0.5})`; g.globalCompositeOperation = "lighter"; g.fillRect(0, 0, 1600, 900); g.globalCompositeOperation = "source-over"; }
  }

  /* ================================== the glass ================================= */
  // a drop as a picture of its own slope: red leans left-right, green up-down
  const lens = (() => {
    const n = 96, c = canvas(n, n), g = c.getContext("2d"), d = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, i = (y * n + x) * 4;
      const vv = v < 0 ? v * (1 + 0.2 * u * u) : v * 1.04, r = Math.hypot(u * (1 + (v < 0 ? -v * 0.2 : 0)), vv);
      d.data[i] = 127.5 + 127 * Math.max(-1, Math.min(1, u)); d.data[i + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, v));
      d.data[i + 2] = 255 * clamp01(1 - r);
      d.data[i + 3] = 255 * clamp01((1 - r) * 3.2);
    }
    g.putImageData(d, 0, 0);
    return c;
  })();
  const map = canvas(2, 2), mg = map.getContext("2d", { willReadFrequently: true });      // every drop
  const beads = canvas(2, 2), bg = beads.getContext("2d", { willReadFrequently: true });  // the small ones that just sit there
  const mist = canvas(2, 2), fg = mist.getContext("2d", { willReadFrequently: true });    // where the glass has been cleared
  let drops = [], tracks = [], wipes = [], rnd = seeded(3), M = 1, soak = 0;
  const stamp = (g, x, y, r, tall = 1) => g.drawImage(lens, (x - r) * M, (y - r * tall) * M, r * 2 * M, r * 2 * tall * M);

  function bead() {
    const r = S * (0.0016 + Math.pow(rnd(), 3.2) * 0.0062);
    stamp(bg, rnd() * W, rnd() * H, r, 1 + rnd() * 0.25);
  }
  function drop(x, y, r) { return { x, y, r, v: 0, hold: rnd() * 5, drift: 0, tall: 1, last: y }; }
  function wet() {
    rnd = seeded(3);
    bg.clearRect(0, 0, beads.width, beads.height);
    for (let i = 0; i < 1500; i++) bead();
    drops = []; tracks = []; wipes = [];
    for (let i = 0; i < 46; i++) drops.push(drop(rnd() * W, rnd() * H, S * (0.007 + rnd() * 0.011)));
    for (let i = 0; i < 420; i++) flow(1 / 30, i / 30 - 14);
  }
  function flow(dt, t) {
    soak += dt;
    if (soak > 0.11) { soak = 0; for (let i = 0; i < 5; i++) bead(); }
    if (drops.length < 92 && rnd() < dt * 4.2) drops.push(drop(rnd() * W, rnd() * H * 0.8 - H * 0.05, S * (0.004 + rnd() * 0.005)));
    for (const d of drops) {
      d.r += dt * S * 0.00042 * (0.4 + rnd());                 // rain keeps feeding it
      d.hold -= dt;
      const heavy = d.r > S * 0.0125;
      if (heavy && d.hold <= 0) {                               // it lets go, catches, lets go again
        d.goal = S * (0.1 + rnd() * 0.42) * (d.r / (S * 0.014)); d.hold = 0.4 + rnd() * 1.8;
        if (rnd() < 0.3) d.goal *= 0.04;
        d.drift = (rnd() - 0.5) * 0.22;
      } else if (!heavy) d.goal = 0;
      d.v += ((d.goal || 0) - d.v) * Math.min(1, dt * 3.5);
      const step = d.v * dt;
      d.y += step; d.x += step * d.drift;
      d.tall = 1 + Math.min(0.75, d.v / (S * 0.5));
      if (step > 0.05) {
        d.r -= step * 0.0035 * (d.r / (S * 0.012));
        bg.globalCompositeOperation = "destination-out";
        bg.beginPath(); bg.ellipse(d.x * M, d.y * M, d.r * 1.02 * M, d.r * 1.3 * M, 0, 0, TAU); bg.fill();
        bg.globalCompositeOperation = "source-over";
        if (d.y - d.last > S * 0.012) {
          tracks.push([d.x, d.last - d.r, d.x, d.y, d.r * 0.62, t]);
          if (rnd() < 0.5) stamp(bg, d.x + (rnd() - 0.5) * d.r * 0.7, d.last - d.r * 1.3, d.r * (0.12 + rnd() * 0.22), 1.25);
          d.last = d.y;
        }
      } else d.last = d.y;
    }
    // two that touch become one
    for (let i = 0; i < drops.length; i++) for (let j = i + 1; j < drops.length; j++) {
      const a = drops[i], b = drops[j], dx = a.x - b.x, dy = a.y - b.y, near = (a.r + b.r) * 0.72;
      if (a.r && b.r && dx * dx + dy * dy < near * near) {
        const big = a.r > b.r ? a : b, small = big === a ? b : a;
        big.r = Math.min(S * 0.024, Math.cbrt(big.r ** 3 + small.r ** 3)); big.hold = Math.min(big.hold, 0.05); small.r = 0;
      }
    }
    drops = drops.filter(d => d.r > S * 0.0022 && d.y < H + d.r * 3);
    tracks = tracks.filter(k => t - k[5] < 7).slice(-380);
    wipes = wipes.filter(k => t - k[5] < 16).slice(-420);
  }

  /* ------------------------------ writing in the fog ----------------------------- */
  // strokes of a fingertip in a box 0.6 wide and 1 high. "l" = straight lines, "c" = one smooth curve
  const HAND = {
    0: [["c", 0.36, 0.01, 0.2, 0.05, 0.08, 0.24, 0.05, 0.55, 0.12, 0.86, 0.29, 1, 0.46, 0.87, 0.55, 0.52, 0.5, 0.2, 0.36, 0.03, 0.22, 0.03]],
    1: [["l", 0.12, 0.23, 0.35, 0.01, 0.33, 1]],
    2: [["c", 0.06, 0.24, 0.17, 0.05, 0.38, 0.02, 0.54, 0.15, 0.5, 0.38, 0.3, 0.66, 0.05, 0.96], ["l", 0.05, 0.96, 0.59, 0.94]],
    3: [["c", 0.08, 0.12, 0.28, 0.01, 0.5, 0.12, 0.46, 0.36, 0.23, 0.46], ["c", 0.23, 0.46, 0.5, 0.55, 0.56, 0.78, 0.34, 0.99, 0.05, 0.87]],
    4: [["l", 0.4, 0, 0.03, 0.66, 0.6, 0.64], ["l", 0.43, 0.36, 0.42, 1]],
    5: [["l", 0.54, 0.02, 0.15, 0.04, 0.1, 0.44], ["c", 0.1, 0.44, 0.34, 0.36, 0.56, 0.54, 0.53, 0.83, 0.28, 1, 0.03, 0.89]],
    6: [["c", 0.48, 0.02, 0.2, 0.24, 0.06, 0.6, 0.15, 0.92, 0.4, 0.99, 0.56, 0.76, 0.42, 0.53, 0.1, 0.64]],
    7: [["l", 0.04, 0.05, 0.57, 0.03, 0.24, 1]],
    8: [["c", 0.47, 0.14, 0.27, 0.01, 0.1, 0.16, 0.24, 0.4, 0.5, 0.63, 0.47, 0.91, 0.25, 1, 0.06, 0.82, 0.2, 0.55, 0.45, 0.35, 0.47, 0.14]],
    9: [["c", 0.52, 0.24, 0.32, 0.01, 0.08, 0.19, 0.15, 0.46, 0.4, 0.44, 0.53, 0.2], ["c", 0.53, 0.2, 0.52, 0.6, 0.4, 1]],
    ":": [["l", 0.1, 0.3, 0.105, 0.34], ["l", 0.1, 0.72, 0.105, 0.76]],
  };
  const lines = {};
  for (const [ch, strokes] of Object.entries(HAND)) lines[ch] = strokes.map(([kind, ...n]) => {
    const p = [];
    for (let i = 0; i < n.length; i += 2) p.push([n[i], n[i + 1]]);
    if (kind === "l") return p;
    const out = [];
    for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 9; k++) {
      const f = k / 9, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)));
    }
    out.push(p[p.length - 1]);
    return out;
  });
  const half = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12;
  let slots = [], pen = 0;
  function write(date, t, whole) {
    const h = half ? date.getHours() % 12 || 12 : date.getHours(), text = (half ? String(h) : String(h).padStart(2, "0")) + ":" + String(date.getMinutes()).padStart(2, "0");
    if (slots.length !== text.length) { slots = [...text].map(() => ({ ch: "", from: 0, old: "", gone: 0 })); pen = 0; }
    pen = Math.max(pen, t + (slots[0].ch ? 1.6 : 0.5));
    [...text].forEach((ch, i) => {
      const s = slots[i];
      if (s.ch === ch) return;
      s.old = s.ch; s.gone = t; s.ch = ch;
      s.from = whole ? t - 60 : pen; pen += ch === ":" ? 0.3 : 0.62;
      s.wept = whole;
    });
    if (whole) pen = t;
  }
  function finger(ch, x, y, h, upTo, a) {
    const all = lines[ch];
    if (!all || a <= 0) return null;
    const total = all.reduce((n, p) => n + p.length - 1, 0);
    let left = upTo * total, tip = null;
    fg.strokeStyle = fg.fillStyle = `rgba(255,0,0,${a})`;
    fg.beginPath();
    for (const p of all) {
      if (left <= 0) break;
      fg.moveTo((x + p[0][0] * h) * M, (y + p[0][1] * h) * M);
      for (let i = 1; i < p.length && left > 0; i++, left--) {
        const k = Math.min(1, left);
        tip = [x + mix(p[i - 1][0], p[i][0], k) * h, y + mix(p[i - 1][1], p[i][1], k) * h];
        fg.lineTo(tip[0] * M, tip[1] * M);
      }
    }
    fg.stroke();
    return tip;
  }
  function paintMist(t, bare) {
    fg.globalCompositeOperation = "source-over";
    fg.fillStyle = "#000"; fg.fillRect(0, 0, mist.width, mist.height);
    fg.lineCap = fg.lineJoin = "round";
    fg.globalCompositeOperation = "lighten";
    const put = ([x0, y0, x1, y1, r, born], life, top) => {
      const a = top * Math.pow(1 - clamp01((t - born) / life), 0.8);
      if (a <= 0.01) return;
      fg.strokeStyle = `rgb(${Math.round(a * 255)},0,0)`; fg.lineWidth = r * 2 * M;
      fg.beginPath(); fg.moveTo(x0 * M, y0 * M); fg.lineTo(x1 * M, y1 * M); fg.stroke();
    };
    for (const k of tracks) put(k, 6, 0.5);
    for (const k of wipes) put(k, 16, 1);
    if (bare) return;
    const h = S * 0.25, wide = ch => (ch === ":" ? 0.3 : 0.72) * h, all = slots.reduce((n, s) => n + wide(s.ch), 0) - h * 0.12;
    let x = W / 2 - all / 2;
    fg.lineWidth = h * 0.08 * M;
    slots.forEach((s, i) => {
      const lift = Math.sin(i * 2.4) * h * 0.025, y = H * 0.23 + lift;
      if (s.old) finger(s.old, x, y, h, 1, Math.round((1 - clamp01((t - s.gone) / 2.2)) * 20) / 20);
      const done = clamp01((t - s.from) / (s.ch === ":" ? 0.2 : 0.55));
      if (done > 0) {
        finger(s.ch, x, y, h, done, 1);
        if (done >= 1 && !s.wept) {                      // the water pushed aside runs down from the stroke
          s.wept = true;
          if (s.ch !== ":") { const p = lines[s.ch].flat().reduce((m, q) => (q[1] > m[1] ? q : m)); const d = drop(x + p[0] * h, y + h * 1.03, S * 0.0105); d.hold = 2 + rnd() * 9; drops.push(d); }
        }
      }
      x += wide(s.ch);
    });
  }

  /* ------------------------------------ WebGL ------------------------------------ */
  const gl = glass.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL");
  const program = frag => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 a; varying vec2 v; void main() { v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }"], [gl.FRAGMENT_SHADER, "precision highp float; varying vec2 v;\n" + frag]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  // out of focus: every light spreads into an even disc, as it does behind a lens
  const defocus = program(`uniform sampler2D city; uniform float r;
    void main() {
      vec3 sum = vec3(0.); float n = 0., turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * .4;
      for (int i = 0; i < 56; i++) {
        float k = float(i), a = k * 2.39996 + turn, d = sqrt((k + .5) / 56.) * r;
        vec3 c = texture2D(city, v + vec2(cos(a) * .5625, sin(a)) * d).rgb;
        float w = .12 + pow(max(c.r, max(c.g, c.b)), 3.5) * 5.;
        sum += c * w; n += w;
      }
      gl_FragColor = vec4(sum / n, 1.);
    }`);
  const window_ = program(`uniform sampler2D city, soft, map, mist; uniform vec2 size, fit; uniform vec3 air; uniform float day, flash, shown, time, told;
    vec2 cover(vec2 p) { return (p - .5) * fit + .5; }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 p = vec2(v.x, 1. - v.y);
      vec4 d = texture2D(map, p);
      float body = smoothstep(.3, .62, d.a);
      vec2 n = (d.rg - .5) * 2.;
      float open = texture2D(mist, p).r;
      float clear = smoothstep(.12, .75, open);
      vec3 blur = texture2D(soft, vec2(cover(p).x, 1. - cover(p).y)).rgb;
      vec3 sharp = mix(texture2D(city, cover(p)).rgb, blur, .22);
      // condensation: thicker low down and in the corners, and it scatters the light
      float edge = length((p - vec2(.5, .42)) * vec2(1.15, 1.));
      float fog = .74 + .26 * smoothstep(.2, .75, edge);
      vec3 veil = blur * mix(.98, .74, day) + air * mix(.085, .16, day) * fog;
      // someone breathed on the glass before writing on it
      vec2 b = (p - vec2(.5, .355)) * vec2(size.x / size.y, 1.);
      veil = mix(veil, veil * .62 + air * mix(.62, .42, day), exp(-dot(b * vec2(1.55, 3.6), b * vec2(1.55, 3.6))) * told);
      veil = mix(vec3(dot(veil, vec3(.3, .59, .11))), veil, 1.22);
      vec3 col = mix(veil, sharp * mix(.6, .4, day), clear * shown);
      // water pushed to the lip of a stroke catches the light
      float lip = open - texture2D(mist, p + vec2(1.2, 2.6) / size * (size.y / 900.)).r;
      col += (blur * .55 + air * .2) * clamp(lip, 0., 1.) * .8 * shown;
      col *= 1. - .3 * clamp(-lip, 0., 1.) * shown;
      // a drop's shadow, then the drop: a tiny fisheye, upside down
      float under = smoothstep(.3, .62, texture2D(map, p - vec2(0., 3.5) / size * (size.y / 900.)).a);
      col *= 1. - .34 * under * (1. - body);
      vec2 q = cover(clamp(p - n * vec2(.2, .34), .01, .99));
      vec3 inside = mix(texture2D(city, q).rgb, texture2D(soft, vec2(q.x, 1. - q.y)).rgb, .35) * 1.25 + air * .07;
      float rim = dot(n, n);
      inside *= 1. - .62 * smoothstep(.35, 1.15, rim);
      inside += (air * .5 + blur * .4 + .06) * smoothstep(.25, .95, n.y) * smoothstep(1.3, .5, rim) * .6;
      inside += vec3(.9, .95, 1.) * smoothstep(.26, .0, length(n - vec2(-.38, -.45))) * .55;
      col = mix(col, inside, body);
      col += vec3(.7, .76, 1.) * flash * (.22 + .2 * body);
      col *= 1. - .5 * smoothstep(.45, .95, edge);
      col *= shown * .85 + .15;
      col += (hash(gl_FragCoord.xy + fract(time) * 61.) - .5) * .022;
      gl_FragColor = vec4(col, 1.);
    }`);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const texture = unit => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    return t;
  };
  texture(0); const softTex = texture(1); texture(2); texture(3);
  const BW = 640, BH = 360, fbo = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, BW, BH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, softTex, 0);
  function upload(unit, source) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  /* =================================== the room =================================== */
  const cat = { x: 0, y: 0, lx: 0, ly: 0, ear: 0, next: 4, watch: null };
  let sill = null;
  function paintSill() {
    sill = canvas(W, S * 0.13);
    const g = sill.getContext("2d"), h = sill.height, top = h * 0.3;
    const wood = g.createLinearGradient(0, top, 0, h);
    wood.addColorStop(0, "#1a1420"); wood.addColorStop(0.12, "#120e18"); wood.addColorStop(1, "#08070c");
    g.fillStyle = wood; g.fillRect(0, top, W, h);
    const r = seeded(12);
    for (let i = 0; i < 26; i++) {
      const y = top + r() * h * 0.7;
      g.strokeStyle = `rgba(150,130,170,${0.02 + r() * 0.04})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + r() * 5, W * 0.6, y - r() * 5, W, y + r() * 3); g.stroke();
    }
    // the street's colours along the edge
    const lip = g.createLinearGradient(0, 0, W, 0);
    lip.addColorStop(0, rgba(CYAN, 0.1)); lip.addColorStop(0.3, rgba(CYAN, 0.5)); lip.addColorStop(0.5, rgba(AMBER, 0.65)); lip.addColorStop(0.68, rgba(PINK, 0.6)); lip.addColorStop(1, rgba(PINK, 0.1));
    g.fillStyle = lip; g.fillRect(0, top, W, Math.max(1, S * 0.0016));
    const spill = g.createLinearGradient(0, top, 0, h);
    spill.addColorStop(0, "rgba(0,0,0,.45)"); spill.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.1; g.fillStyle = lip; g.fillRect(0, top, W, h * 0.3); g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    // a shade where the sill meets the glass
    const s = g.createLinearGradient(0, 0, 0, top);
    s.addColorStop(0, "rgba(6,6,12,0)"); s.addColorStop(1, "rgba(6,6,12,.6)");
    g.fillStyle = s; g.fillRect(0, 0, W, top);
  }
  function lit(path, x0, x1, width) {                // a dark shape with the street round its edge
    ctx.fillStyle = "#07070d"; ctx.fill(path);
    ctx.save(); ctx.clip(path);
    const e = ctx.createLinearGradient(x0, 0, x1, 0);
    e.addColorStop(0, rgba(CYAN, 0.85)); e.addColorStop(0.3, rgba(CYAN, 0.12)); e.addColorStop(0.7, rgba(PINK, 0.12)); e.addColorStop(1, rgba(PINK, 0.85));
    for (const [w, a] of [[width * 5, 0.13], [width * 2.4, 0.24], [width, 0.75]]) { ctx.globalAlpha = a; ctx.lineWidth = w; ctx.strokeStyle = e; ctx.stroke(path); }
    ctx.restore();
  }
  function drawCat(t, dt, base) {
    const u = S * 0.2, x = W / 2 + Math.min(S * 0.52, W / 2 - S * 0.2), y = base;
    // choose something to look at: the hand on the glass, or the quickest drop
    if (!cat.watch || cat.until < t) {
      const fast = drops.filter(d => d.v > S * 0.06 && Math.abs(d.x - x) < S * 0.6).sort((a, b) => b.v - a.v)[0];
      cat.watch = fast || null; cat.until = t + (fast ? 2.4 : 0.6);
    }
    let tx = 0.1 * Math.sin(t * 0.2), ty = -0.1;
    const w = t - hand.at < 2.5 ? hand : cat.watch;
    if (w) { tx = Math.max(-1, Math.min(1, (w.x - x) / (S * 0.45))); ty = Math.max(-1, Math.min(0.9, (w.y - (y - u * 1.1)) / (S * 0.4))); }
    cat.lx += (tx - cat.lx) * Math.min(1, dt * 3.2); cat.ly += (ty - cat.ly) * Math.min(1, dt * 3.2);
    if (t > cat.next) { cat.ear = t; cat.next = t + 3 + rnd() * 8; }
    const twitch = Math.max(0, 1 - (t - cat.ear) / 0.35) * Math.sin((t - cat.ear) * 40) * 0.05, br = Math.sin(t * 1.5) * 0.008;
    const X = v => x + v * u, Y = v => y - v * u;
    // tail: along the sill, its tip never quite still
    const tip = Math.sin(t * 0.9) * 0.09 + Math.sin(t * 2.3) * 0.03;
    const tail = new (doc.defaultView.Path2D)();
    tail.moveTo(X(-0.25), Y(0.02)); tail.bezierCurveTo(X(-0.62), Y(0), X(-0.82), Y(-0.05), X(-1), Y(0.1 + tip * 0.6));
    tail.bezierCurveTo(X(-1.1), Y(0.2 + tip), X(-1.02), Y(0.34 + tip), X(-0.94), Y(0.31 + tip));
    tail.bezierCurveTo(X(-0.96), Y(0.22 + tip * 0.8), X(-0.86), Y(0.14), X(-0.7), Y(0.13)); tail.bezierCurveTo(X(-0.55), Y(0.12), X(-0.4), Y(0.16), X(-0.2), Y(0.2)); tail.closePath();
    ctx.lineJoin = "round";
    lit(tail, X(-1.1), X(0.5), S * 0.0018);
    const body = new (doc.defaultView.Path2D)(), sway = cat.lx * 0.03;
    body.moveTo(X(-0.3), Y(-0.01));
    body.bezierCurveTo(X(-0.5), Y(-0.01), X(-0.52 - br), Y(0.16), X(-0.46 - br), Y(0.32));
    body.bezierCurveTo(X(-0.4 - br), Y(0.52), X(-0.27), Y(0.64), X(-0.2 + sway), Y(0.9));
    body.lineTo(X(0.2 + sway), Y(0.9));
    body.bezierCurveTo(X(0.27), Y(0.64), X(0.4 + br), Y(0.52), X(0.46 + br), Y(0.32));
    body.bezierCurveTo(X(0.52 + br), Y(0.16), X(0.5), Y(-0.01), X(0.3), Y(-0.01));
    body.closePath();
    lit(body, X(-0.48), X(0.48), S * 0.0018);
    // the head, seen from behind, turning
    const hx = 0.01 + cat.lx * 0.07, hy = 1.03 - cat.ly * 0.045, turn = cat.lx * 0.16, q = (a, b) => {
      const c = Math.cos(turn * 0.6), s = Math.sin(turn * 0.6);
      return [X(hx + a * c + b * s), Y(hy - a * s + b * c)];
    };
    const narrow = 1 - Math.abs(cat.lx) * 0.08, e = turn * 0.14, head = new (doc.defaultView.Path2D)();
    const C = (...n) => head.bezierCurveTo(...q(n[0] * narrow, n[1]), ...q(n[2] * narrow, n[3]), ...q(n[4] * narrow, n[5]));
    head.moveTo(...q(0, -0.22));
    C(-0.17, -0.22, -0.32, -0.15, -0.32, -0.01);            // cheek
    C(-0.32, 0.05, -0.305, 0.09, -0.292, 0.13);
    C(-0.3 + e, 0.22, -0.295 + e + twitch, 0.31, -0.272 + e + twitch, 0.365);   // ear, a little hollow on its outside
    C(-0.262 + e + twitch, 0.385, -0.245 + e, 0.375, -0.23 + e, 0.355);
    C(-0.19, 0.31, -0.14, 0.255, -0.105, 0.2);
    C(-0.05, 0.218, 0.05, 0.218, 0.105, 0.2);
    C(0.14, 0.255, 0.19, 0.31, 0.23 + e, 0.355);
    C(0.245 + e, 0.375, 0.262 + e, 0.385, 0.272 + e, 0.365);
    C(0.295 + e, 0.31, 0.3 + e, 0.22, 0.292, 0.13);
    C(0.305, 0.09, 0.32, 0.05, 0.32, -0.01);
    C(0.32, -0.15, 0.17, -0.22, 0, -0.22);
    head.closePath();
    lit(head, X(hx - 0.33), X(hx + 0.33), S * 0.0018);
    // no seam where the head meets the back
    ctx.fillStyle = "#07070d";
    ctx.beginPath(); ctx.ellipse(X(hx * 0.6 + sway * 0.4), Y(0.8), u * 0.175, u * 0.085, 0, 0, TAU); ctx.fill();
    // whiskers show on the side it is facing
    if (Math.abs(cat.lx) > 0.25) {
      const side = Math.sign(cat.lx), a = (Math.abs(cat.lx) - 0.25) * 0.8;
      ctx.strokeStyle = `rgba(214,226,255,${a})`; ctx.lineWidth = Math.max(0.8, S * 0.0008);
      ctx.beginPath();
      for (const k of [-0.05, 0, 0.05]) { ctx.moveTo(...q(side * 0.3, -0.06 + k * 0.5)); ctx.quadraticCurveTo(...q(side * 0.39, -0.05 + k), ...q(side * 0.47, -0.09 + k * 1.7)); }
      ctx.stroke();
    }
  }
  function drawCup(t, base) {
    const u = S * 0.052, x = W / 2 - Math.min(S * 0.55, W / 2 - S * 0.14), P = doc.defaultView.Path2D;
    const ear = new P(); ear.ellipse(x - u * 0.92, base - u * 0.62, u * 0.34, u * 0.36, 0, 0, TAU); ear.ellipse(x - u * 0.92, base - u * 0.62, u * 0.2, u * 0.22, 0, 0, TAU, true);
    lit(ear, x - u * 1.4, x + u, S * 0.0016);
    const cup = new P();
    cup.moveTo(x - u * 0.78, base - u * 1.25); cup.lineTo(x + u * 0.78, base - u * 1.25);
    cup.bezierCurveTo(x + u * 0.8, base - u * 0.5, x + u * 0.66, base, x + u * 0.4, base); cup.lineTo(x - u * 0.4, base);
    cup.bezierCurveTo(x - u * 0.66, base, x - u * 0.8, base - u * 0.5, x - u * 0.78, base - u * 1.25);
    lit(cup, x - u * 0.9, x + u * 0.9, S * 0.0016);
    ctx.lineCap = "butt";
    for (let i = 0; i < 3; i++) for (let k = 0; k < 30; k++) {
      const f = k / 30, g = (k + 1.15) / 30, at = v => [x + (i - 1) * u * 0.34 + Math.sin(v * 5 - t * 0.9 + i * 1.7) * u * 0.32 * v, base - u * (1.4 + v * 2.6)];
      ctx.strokeStyle = `rgba(214,224,248,${0.09 * Math.sin(Math.PI * f) * (1 - f * 0.4)})`; ctx.lineWidth = u * (0.1 + f * 0.26);
      ctx.beginPath(); ctx.moveTo(...at(f)); ctx.lineTo(...at(g)); ctx.stroke();
    }
  }

  /* ===================================== draw ===================================== */
  const hand = { x: 0, y: 0, at: -99 };
  let t = 0, lastNow = null, owed = 0, bolt = -99, nextBolt = 40, cityAge = 9;
  const api = {
    onFlash: null,                                     // called with the seconds until the thunder
    resize(w, h) {
      if (w === W && h === H) return;
      W = w; H = h; S = Math.min(W, H);
      glass.width = room.width = W; glass.height = room.height = H;
      M = Math.min(1, 1500 / W);
      for (const c of [map, beads, mist]) { c.width = Math.round(W * M); c.height = Math.round(H * M); }
      wet();
      t = 0; lastNow = null; slots = []; cityAge = 9; hand.at = -99; bolt = -99; nextBolt = 25 + rnd() * 40;
      paintSill();
    },
    // intro runs 0..1 as the light comes up; pass 1 to skip it. bare leaves out the time and date.
    draw(now, date, intro, bare) {
      const jump = lastNow === null ? 9 : (now - lastNow) / 1000, live = jump > 0 && jump < 0.4;
      lastNow = now;
      const dt = live ? jump : 1 / 60;
      t += dt;
      if (live) { owed = Math.min(owed + dt, 0.1); while (owed >= 1 / 60) { flow(1 / 60, t); owed -= 1 / 60; } }
      if (live && t > nextBolt) { nextBolt = t + 45 + rnd() * 80; api.strike(); }
      const since = t - bolt, flash = since < 0.9 ? Math.max(Math.exp(-since * 9), 0.75 * Math.exp(-Math.abs(since - 0.22) * 14)) : 0;
      const sky = hourOf(date);
      if (!bare) write(date, t, !live && intro >= 1);

      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      cityAge += dt;
      if (cityAge > 0.03 || flash) {
        cityAge = 0;
        paintCity(t, date, sky, flash);
        upload(0, city);
        gl.useProgram(defocus.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, BW, BH);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.uniform1i(defocus.u.city, 0); gl.uniform1f(defocus.u.r, 0.021);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindTexture(gl.TEXTURE_2D, softTex);
      }
      mg.clearRect(0, 0, map.width, map.height);
      mg.drawImage(beads, 0, 0);
      for (const d of drops) stamp(mg, d.x, d.y - d.r * (d.tall - 1) * 0.6, d.r, d.tall);
      upload(2, map);
      paintMist(t, bare); upload(3, mist);

      gl.useProgram(window_.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      const u = window_.u, a = W / H / (16 / 9);
      gl.uniform1i(u.city, 0); gl.uniform1i(u.soft, 1); gl.uniform1i(u.map, 2); gl.uniform1i(u.mist, 3);
      gl.uniform2f(u.size, W, H); gl.uniform2f(u.fit, Math.min(1, a), Math.min(1, 1 / a));
      const air = blend(blend(sky.end, sky.top, 0.35), [150, 170, 215], 0.35).map(v => v / 255);
      gl.uniform3f(u.air, ...air);
      gl.uniform1f(u.day, sky.day); gl.uniform1f(u.told, bare ? 0 : 1); gl.uniform1f(u.flash, flash); gl.uniform1f(u.shown, ease(intro, 0, 0.7)); gl.uniform1f(u.time, t % 10);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      const top = H - sill.height;
      ctx.drawImage(sill, 0, top);
      const base = top + sill.height * 0.36;
      drawCup(t, base);
      drawCat(t, dt, base);
      if (!bare) {
        const size = Math.max(11, S * 0.019);
        ctx.font = `400 ${size}px system-ui, "Segoe UI", sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(190,200,226,${0.85 * ease(intro, 0.5, 1)})`;
        ctx.fillText(date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }), W / 2, H - sill.height * 0.34);
      }
    },
    // the pointer, in canvas pixels
    wipe(x0, y0, x1, y1) {
      if (y1 < H - S * 0.1) wipes.push([x0, y0, x1, y1, S * 0.03, t]);
      hand.x = x1; hand.y = y1; hand.at = t;
      bg.globalCompositeOperation = "destination-out";
      bg.lineCap = "round"; bg.lineWidth = S * 0.05 * M;
      bg.beginPath(); bg.moveTo(x0 * M, y0 * M); bg.lineTo(x1 * M + 0.01, y1 * M); bg.stroke();
      bg.globalCompositeOperation = "source-over";
    },
    strike() { if (t - bolt < 1.5) return; bolt = t; if (api.onFlash) api.onFlash(0.7 + rnd() * 2.4); },
    get canvas() { return glass; },
    dispose() { const l = gl.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); },
  };
  return api;
};
