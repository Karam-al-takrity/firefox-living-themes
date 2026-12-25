/* =====================================================================
   MERIDIAN - song.js : "The Mechanism"
   Played live with Web Audio, no audio files. A music-box waltz in D:
   the clock's tick is the beat, one bar every two seconds. A harp and
   strings join in; at the end the spring runs down and is wound again.

   createSong(ac, out) -> { bar(n, t) }
   bar() writes bar n at time t and returns how long it lasts.
   ===================================================================== */
"use strict";
this.createSong = function (ac, out) {
  const SR = ac.sampleRate, E = 1 / 3, BAR = 2;
  const rand = (a, b) => a + Math.random() * (b - a), hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const gain = v => { const g = ac.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
  const pan = v => { const p = ac.createStereoPanner(); p.pan.value = v; return p; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  const lfo = (param, rate, depth) => { const o = ac.createOscillator(), g = gain(depth); o.frequency.value = rate; o.connect(g).connect(param); o.start(); };
  const buffer = (ch, sec, fill) => { const n = Math.floor(SR * sec), b = ac.createBuffer(ch, n, SR); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), n, c); return b; };
  const white = buffer(1, 2, (d, n) => { for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; });
  function hall(sec, bright, dark, fall) {
    const v = ac.createConvolver();
    v.buffer = buffer(2, sec, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const k = i / n; l += (Math.random() * 2 - 1 - l) * (bright * (1 - k) * (1 - k) + dark); d[i] = i < SR * 0.02 ? 0 : l * Math.exp(-fall * k); } });
    return v;
  }

  /* ------------------------------ the room ------------------------------ */
  const level = gain(1.16), box = gain(1), harp = gain(1), strs = gain(1.1), works = gain(2.3); level.connect(out);
  const room = hall(3.4, 0.6, 0.06, 6), back = gain(0.5); chain(room, filter("highpass", 220), back, level);
  chain(box, level); chain(box, gain(0.55), room); chain(harp, pan(-0.2), level); chain(harp, gain(0.4), room); chain(strs, level); chain(strs, gain(0.7), room); chain(works, level); chain(works, gain(0.10), room);

  // a steel tooth on a wooden box: pure tone, two high partials that die at once, and the pin letting go
  function tine(m, t, v) {
    const f = hz(m), p = pan((m - 74) / 40); p.connect(box);
    for (const [mul, amp, len] of [[1, 1, 2.6], [2.003, 0.16, 1.2], [6.27, 0.10, 0.22], [10.1, 0.035, 0.09]]) { if (f * mul > 15000) continue; const o = ac.createOscillator(), g = gain(0); o.frequency.value = f * mul * (1 + rand(-0.0006, 0.0006)); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * amp, t + 0.003); g.gain.exponentialRampToValueAtTime(v * amp * 0.3, t + len * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(p); o.start(t); o.stop(t + len + 0.05); }
    const s = ac.createBufferSource(), g = gain(0); s.buffer = white; g.gain.setValueAtTime(v * 0.13, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.012); chain(s, filter("bandpass", 3400, 1.5), g, p); s.start(t, rand(0, 1.5), 0.02);
  }
  // a plucked string: a burst of noise going round and round, losing its edge
  const strings = new Map();
  function string(m, soft, pickAt, ring) {
    if (!strings.has(m)) {
      const N = Math.round(SR / hz(m) - 0.5);
      const b = buffer(1, 4, (d, n) => {
        let l = 0; const e = new Float32Array(N); for (let i = 0; i < N; i++) { l += (Math.random() * 2 - 1 - l) * soft; e[i] = l; }
        const pick = Math.max(1, Math.floor(N * pickAt)), hold = Math.pow(0.001, 1 / (hz(m) * ring));
        for (let i = 0; i < N; i++) d[i] = e[i] - e[(i + N - pick) % N];
        for (let i = N; i < n; i++) d[i] = hold * (0.5 * d[i - N] + 0.5 * (i > N ? d[i - N - 1] : 0));
        let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / 40) * Math.min(1, (n - i) / 4000) / p;
      });
      strings.set(m, [b, hz(m) * (N + 0.5) / SR]);
    }
    return strings.get(m);
  }
  function pluck(m, t, v) { const [b, rate] = string(m, 0.16, 0.45, 3), s = ac.createBufferSource(), g = gain(v); s.buffer = b; s.playbackRate.value = rate; chain(s, filter("lowpass", 1900, 0.4), g, harp); s.start(t); s.stop(t + 4); }
  function bow(notes, t, v, len) {
    const lp = filter("lowpass", 620, 0.5), env = gain(0); lp.frequency.setValueAtTime(480, t); lp.frequency.linearRampToValueAtTime(1050, t + len * 0.55); lp.frequency.linearRampToValueAtTime(520, t + len + 0.6);
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(v, t + 0.7); env.gain.setValueAtTime(v, t + len - 0.1); env.gain.linearRampToValueAtTime(0.0001, t + len + 0.7); chain(lp, env, strs);
    notes.forEach((m, i) => { for (const d of [-7, 6]) { const o = ac.createOscillator(), p = pan((i - 1.5) * 0.28 + d * 0.02); o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = d + rand(-2, 2); o.connect(p).connect(lp); o.start(t); o.stop(t + len + 0.8); } });
  }
  function glass(m, t, v, len) { const o = ac.createOscillator(), h = ac.createOscillator(), hg = gain(0.12), g = gain(0), tr = ac.createOscillator(), td = gain(v * 0.16); o.frequency.value = hz(m); h.frequency.value = hz(m) * 2; tr.frequency.value = 5.2; tr.connect(td).connect(g.gain); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.14); g.gain.linearRampToValueAtTime(v * 0.7, t + len); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.3); td.gain.setValueAtTime(v * 0.16, t); td.gain.linearRampToValueAtTime(0, t + len + 0.25); o.connect(g); h.connect(hg).connect(g); g.connect(strs); for (const x of [o, h, tr]) { x.start(t); x.stop(t + len + 0.35); } }
  function click(t, v, f, q) { const s = ac.createBufferSource(), g = gain(0); s.buffer = white; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.022); chain(s, filter("bandpass", f, q || 5), g, works); s.start(t, rand(0, 1.5), 0.03); }
  const tick = (t, odd) => { click(t, 0.55, odd ? 2500 : 3250); click(t, 0.30, odd ? 760 : 940, 7); click(t + 0.028, 0.14, 4200); };

  /* ------------------------------ the song ------------------------------ */
  const D = [50, 57, 62, 66, 69], Ac = [49, 57, 61, 64, 69], Bm = [47, 54, 59, 62, 66], Fm = [42, 54, 57, 61, 66], G = [43, 55, 59, 62, 67], Df = [42, 54, 57, 62, 66], Em = [40, 52, 55, 59, 62], A7 = [45, 52, 55, 61, 64], Fs = [42, 54, 58, 61, 66], Gm = [43, 55, 58, 62, 67], As = [45, 52, 57, 62, 64];
  const FIRST = [[D], [Ac], [Bm], [Fm], [G], [Df], [Em], [A7], [D], [Ac], [Bm], [Fs], [G], [Gm], [As, A7], [D]], SECOND = [[Bm], [Fm], [G], [D], [Em], [Bm], [Fs], [Fs], [G], [A7], [D], [Bm], [Em], [Gm], [As], [A7]];
  // bar, eighth, note, eighths long
  const TUNE = [
    [0, 0, 78, 2], [0, 2, 76, 1], [0, 3, 74, 3], [1, 0, 73, 2], [1, 2, 74, 1], [1, 3, 76, 3], [2, 0, 78, 1], [2, 1, 79, 1], [2, 2, 78, 1], [2, 3, 74, 3], [3, 0, 73, 3], [3, 3, 69, 3],
    [4, 0, 71, 2], [4, 2, 73, 1], [4, 3, 74, 2], [4, 5, 79, 1], [5, 0, 78, 3], [5, 3, 74, 2], [5, 5, 73, 1], [6, 0, 71, 2], [6, 2, 74, 1], [6, 3, 79, 2], [6, 5, 78, 1], [7, 0, 76, 5],
    [8, 0, 78, 1], [8, 1, 81, 1], [8, 2, 78, 1], [8, 3, 74, 3], [9, 0, 76, 1], [9, 1, 81, 1], [9, 2, 76, 1], [9, 3, 73, 3], [10, 0, 74, 1], [10, 1, 78, 1], [10, 2, 83, 1], [10, 3, 81, 2], [10, 5, 78, 1], [11, 0, 82, 3], [11, 3, 78, 3],
    [12, 0, 83, 2], [12, 2, 81, 1], [12, 3, 79, 2], [12, 5, 78, 1], [13, 0, 79, 2], [13, 2, 82, 1], [13, 3, 79, 3], [14, 0, 78, 2], [14, 2, 76, 1], [14, 3, 73, 2], [14, 5, 76, 1], [15, 0, 74, 6]];
  const TUNE2 = [
    [0, 0, 71, 1], [0, 1, 74, 1], [0, 2, 78, 1], [0, 3, 83, 3], [1, 0, 81, 2], [1, 2, 78, 1], [1, 3, 73, 3], [2, 0, 74, 1], [2, 1, 79, 1], [2, 2, 83, 1], [2, 3, 86, 3], [3, 0, 86, 2], [3, 2, 81, 1], [3, 3, 78, 3],
    [4, 0, 79, 2], [4, 2, 78, 1], [4, 3, 76, 2], [4, 5, 71, 1], [5, 0, 74, 3], [5, 3, 78, 3], [6, 0, 82, 2], [6, 2, 78, 1], [6, 3, 73, 3], [7, 0, 76, 1], [7, 1, 73, 1], [7, 2, 70, 1], [7, 3, 66, 3],
    [8, 0, 71, 1], [8, 1, 74, 1], [8, 2, 79, 1], [8, 3, 83, 2], [8, 5, 81, 1], [9, 0, 79, 2], [9, 2, 76, 1], [9, 3, 73, 3], [10, 0, 74, 1], [10, 1, 78, 1], [10, 2, 81, 1], [10, 3, 86, 2], [10, 5, 85, 1], [11, 0, 83, 3], [11, 3, 78, 3],
    [12, 0, 79, 2], [12, 2, 83, 1], [12, 3, 79, 2], [12, 5, 76, 1], [13, 0, 82, 3], [13, 3, 79, 2], [13, 5, 74, 1], [14, 0, 76, 2], [14, 2, 78, 1], [14, 3, 81, 3], [15, 0, 79, 1], [15, 1, 76, 1], [15, 2, 73, 1], [15, 3, 69, 3]];
  //          chords, tune, harp, strings, glass, winding down
  const FORM = [[FIRST, TUNE, 0, 0, 0, 0], [FIRST, TUNE, 1, 1, 0, 0], [SECOND, TUNE2, 1, 1, 0, 0], [FIRST, TUNE, 1, 1, 1, 0], [SECOND, TUNE2, 1, 1, 1, 0], [FIRST, TUNE, 1, 0, 0, 1]];
  const SONG = FORM.length * 16, REST = 4;

  return {
    grid: 1,        // bars start on a whole second, so the tick lands with the hand
    bar(n, t) {
      const k = n % (SONG + REST), quiet = k >= SONG, [chords, tune, harps, strings_, glasses, tired] = quiet ? [] : FORM[Math.floor(k / 16)], b = k % 16;
      const slow = tired && b > 12 ? [0, 0, 0, 1.5, 2, 2.5][b - 10] || 1 : 1, len = quiet ? BAR : Math.round(BAR * slow), e = len / 6;
      for (let s = 0; s < len; s++) tick(t + s, s % 2);
      if (quiet) {        // somebody turns the key
        const c = k - SONG; if (c === 1 || c === 2) for (let turn = 0; turn < 2; turn++) for (let i = 0; i < 7; i++) { const s = t + 0.18 + turn + i * 0.075; click(s, 0.26 + i * 0.02, 1500 + i * 60, 3); click(s + 0.012, 0.12, 620, 5); }
        return BAR;
      }
      const hands = chords[b], c = hands[0], fade = tired && b > 12 ? 1 - (b - 12) * 0.13 : 1;
      for (const [tb, q, m] of tune) if (tb === b) { tine(m, t + q * e + rand(-0.004, 0.006), 0.155 * fade * (q % 3 ? 0.86 : 1)); if (!q && harps) tine(m - 12, t + 0.004, 0.05 * fade); }
      // the box's own low teeth keep the waltz going
      if (!tired || b < 15) [1, 2, 3, 2].forEach((x, i) => { const h = hands[Math.min(hands.length - 1, i > 1 ? 1 : 0)]; tine(h[x], t + [1, 2, 4, 5][i] * e + rand(-0.004, 0.006), 0.046 * fade); });
      if (harps) { pluck(c[0], t, 0.36 * fade); const u = hands[hands.length - 1]; pluck(u === c ? c[1] : u[0], t + 3 * e, 0.21 * fade); if (b % 4 === 3 && !tired) [2, 3, 4].forEach((x, i) => pluck(c[x], t + (3.5 + i * 0.8) * e, 0.12)); }
      if (strings_) hands.forEach((h, i) => bow(h.slice(1, 5), t + i * len / hands.length, 0.026, len / hands.length));
      if (glasses) glass(c[3] + 12 > 80 ? c[2] + 12 : c[3] + 12, t + e, 0.030, len - e * 1.4);
      return len;
    },
  };
};
