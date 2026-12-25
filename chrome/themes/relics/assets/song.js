/* =====================================================================
   RELICS - song.js : "Lantern Night"
   Played live with Web Audio, no audio files. 63 beats a minute in the
   Japanese in-scale on D (D Eb G A Bb): a koto keeps the pattern, a
   shakuhachi sings over it, a far drum and a temple bell mark the hours.

   createSong(ac, out) -> { bar(n, t) }
   bar() writes bar n at time t and returns how long it lasts.
   ===================================================================== */
"use strict";
this.createSong = function (ac, out) {
  const SR = ac.sampleRate, BEAT = 60 / 63, BAR = BEAT * 4;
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
  const level = gain(0.68), koto = gain(1.65), flute = gain(0.88), drum = gain(0.95); level.connect(out);
  const room = hall(4.2, 0.5, 0.05, 6), back = gain(0.55); chain(room, filter("highpass", 180), back, level);
  { const body = filter("peaking", 300, 0.8), edge = filter("peaking", 2300, 0.8); body.gain.value = 6; edge.gain.value = 3; chain(koto, filter("highpass", 60), body, edge, pan(-0.14), level); chain(edge, gain(0.34), room); }
  chain(flute, filter("lowpass", 3600, 0.4), pan(0.18), level); chain(flute, gain(0.95), room);
  chain(drum, level); chain(drum, gain(0.8), room);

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
  // bend: the left hand presses the string behind the bridge, so the note leans up
  function pluck(m, t, v, bend) {
    const [b, rate] = string(m, 0.26, 0.22, 3.4), s = ac.createBufferSource(), g = gain(v), tone = filter("lowpass", 1500 + v * 5200, 0.5);
    s.buffer = b; s.playbackRate.setValueAtTime(rate, t); if (bend) { s.playbackRate.setValueAtTime(rate, t + 0.22); s.playbackRate.linearRampToValueAtTime(rate * Math.pow(2, bend / 12), t + 0.40); s.playbackRate.linearRampToValueAtTime(rate, t + 0.80); }
    chain(s, tone, g, koto); s.start(t); s.stop(t + 4);
  }
  const reed = ac.createPeriodicWave(new Float32Array(8), Float32Array.from([0, 1, 0.16, 0.24, 0.05, 0.07, 0.02, 0.02]));
  function shakuhachi(m, t, v, len, from) {
    const f = hz(m), o = ac.createOscillator(), env = gain(0), vib = ac.createOscillator(), depth = gain(0), breath = ac.createBufferSource(), bg = gain(0), end = t + len;
    o.setPeriodicWave(reed); o.frequency.setValueAtTime(from ? hz(from) : f * 0.955, t); o.frequency.exponentialRampToValueAtTime(f, t + (from ? 0.10 : 0.16)); if (len > 1.5) { o.frequency.setValueAtTime(f, end - 0.22); o.frequency.exponentialRampToValueAtTime(f * 0.985, end + 0.1); }
    vib.frequency.value = rand(4.5, 5.2); depth.gain.setValueAtTime(0, t); depth.gain.setValueAtTime(0, t + Math.min(0.5, len * 0.4)); depth.gain.linearRampToValueAtTime(len > 0.9 ? 17 : 5, t + Math.min(1.7, len)); vib.connect(depth).connect(o.detune);
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(v, t + 0.10); env.gain.linearRampToValueAtTime(v * 0.78, t + 0.4); env.gain.linearRampToValueAtTime(v * 0.95, t + len * 0.7); env.gain.linearRampToValueAtTime(0.0001, end + 0.16);
    breath.buffer = white; breath.loop = true; bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(v * 1.7, t + 0.05); bg.gain.exponentialRampToValueAtTime(v * 0.42, t + 0.25); bg.gain.linearRampToValueAtTime(0.0001, end + 0.12);
    o.connect(env).connect(flute); chain(breath, filter("bandpass", f * 1.01, 9), bg, flute);
    for (const x of [o, vib, breath]) { x.start(t); x.stop(end + 0.2); }
  }
  function taiko(t, v) {
    const o = ac.createOscillator(), g = gain(0), s = ac.createBufferSource(), ng = gain(0); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(54, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); o.connect(g).connect(drum); o.start(t); o.stop(t + 1.2);
    s.buffer = white; ng.gain.setValueAtTime(v * 0.5, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); chain(s, filter("lowpass", 420), ng, drum); s.start(t, rand(0, 1), 0.1);
  }
  function bell(t, v) {
    for (const [mul, amp, len] of [[0.5, 0.5, 9], [1, 1, 8], [1.19, 0.35, 5], [2.01, 0.5, 5], [2.74, 0.28, 3.4], [4.1, 0.12, 1.8]]) { const o = ac.createOscillator(), g = gain(0); o.frequency.value = 146.83 * mul; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * amp, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(level); g.connect(room); o.start(t); o.stop(t + len + 0.1); }
  }
  // the night: wind, and the wick
  const pink = buffer(2, 9, (d, n) => { let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + w * 0.029591; b = 0.985 * b + w * 0.032534; c = 0.95 * c + w * 0.048056; d[i] = (a + b + c + w * 0.05) * 1.1; } const m = Math.floor(SR * 0.5); for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * k + d[n - m + i] * (1 - k); } });
  const loop = (filters, v, to) => { const s = ac.createBufferSource(), g = gain(v); s.buffer = pink; s.loop = true; s.loopEnd = 8.5; chain(s, ...filters, g, to || out); s.start(0, rand(0, 8)); return g; };
  { const w = filter("bandpass", 420, 0.8); lfo(w.frequency, 0.05, 190); lfo(loop([w], 0.10).gain, 0.083, 0.055); }
  const wick = t => { const s = ac.createBufferSource(), g = gain(rand(0.01, 0.035)); s.buffer = white; g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0001, t + rand(0.01, 0.03)); chain(s, filter("highpass", 2600), g, pan(0.4), out); s.start(t, rand(0, 1.5), 0.04); };

  /* ------------------------------ the song ------------------------------ */
  const D = [38, 50, 57, 62], G = [43, 50, 55, 58], E = [39, 51, 55, 58], A = [45, 50, 57];
  const PATTERN = new Map([[D, [50, 57, 62, 69, 67, 62, 57, 62]], [G, [43, 50, 55, 62, 58, 55, 50, 55]], [E, [51, 58, 63, 67, 70, 67, 63, 58]], [A, [45, 50, 57, 62, 69, 62, 57, 50]]]);
  const FIRST = [[D], [D], [G], [D], [E], [G], [A], [D]], SECOND = [[G], [G], [E], [E], [D], [D], [A], [A]];
  // bar, beat, note, beats long
  const TUNE = [
    [0, 0, 69, 2.6], [0, 3, 70, 0.9], [1, 0, 69, 0.9], [1, 1, 67, 0.9], [1, 2, 62, 1.8], [2, 0, 67, 1.8], [2, 2, 70, 0.9], [2, 3, 67, 0.9], [3, 0, 69, 3.2],
    [4, 0, 70, 1.4], [4, 1.5, 74, 0.5], [4, 2, 75, 1.8], [5, 0, 74, 1.8], [5, 2, 70, 0.9], [5, 3, 67, 0.9], [6, 0, 69, 1.8], [6, 2, 67, 0.9], [6, 3, 63, 0.9], [7, 0, 62, 3.3]];
  const TUNE2 = [
    [0, 0, 74, 2.7], [0, 3, 75, 0.9], [1, 0, 74, 0.9], [1, 1, 70, 0.9], [1, 2, 69, 0.9], [1, 3, 67, 0.9], [2, 0, 70, 1.8], [2, 2, 75, 1.8], [3, 0, 79, 2.7], [3, 3, 75, 0.9],
    [4, 0, 74, 2.7], [4, 3, 69, 0.9], [5, 0, 69, 1.8], [5, 2, 74, 1.8], [6, 0, 79, 0.9], [6, 1, 81, 2.6], [7, 0, 79, 0.9], [7, 1, 75, 0.9], [7, 2, 74, 1.7]];
  //          chords, tune, who sings (1 flute, 2 koto), drum, bell
  const FORM = [[FIRST, null, 0, 0, 1], [FIRST, TUNE, 1, 0, 0], [FIRST, TUNE, 1, 1, 0], [SECOND, TUNE2, 1, 1, 0], [FIRST, TUNE, 2, 0, 1], [SECOND, TUNE2, 1, 2, 0], [FIRST, TUNE, 1, 1, 0], [FIRST, null, 0, 0, 1]];
  const loose = () => rand(-0.008, 0.016);

  return {
    bar(n, t) {
      const [chords, tune, who, drums, tolls] = FORM[Math.floor(n / 8) % FORM.length], b = n % 8, [c] = chords[b], alone = !tune, p = PATTERN.get(c);
      // the koto's pattern thins out under a solo and at the end of a line
      p.forEach((m, i) => { if (who === 2 && i % 2 && i !== 3) return; if (alone && b % 4 === 3 && i > 4) return; if (Math.random() < 0.06 && i) return; pluck(m, t + i * BEAT / 2 + loose(), (i === 0 ? 0.34 : i === 4 ? 0.27 : 0.20) * rand(0.88, 1.1), 0); });
      pluck(c[0], t + loose(), 0.30, 0);
      // a run down the strings to close a line
      if (b === 7 && (alone || who === 2)) [82, 81, 79, 75, 74, 70, 69, 67].forEach((m, i) => pluck(m, t + BEAT * 2.5 + i * 0.085 * (1 + i * 0.04), 0.17 + i * 0.012, 0));
      if (tune) { let last = null; for (const [tb, q, m, len] of tune) { if (tb === b) {
        const s = t + q * BEAT + loose();
        if (who === 1) shakuhachi(m, s, rand(0.17, 0.20), len * BEAT * 0.96, last && Math.abs(last - m) < 3 && q ? last : 0);
        else { pluck(m + 12, s, 0.36, len > 1.5 ? 1 : 0); if (len > 1.5) for (let k = 0; k < 5; k++) pluck(m, s + BEAT * (len - 1) + k * 0.11, 0.09 + k * 0.022, 0); else pluck(m, s + 0.03, 0.16, 0); }
      } if (tb <= b) last = m; } }
      if (drums) { taiko(t, b % 4 ? 0.26 : 0.40); if (drums === 2 || b % 2) taiko(t + BEAT * 2.5, 0.17); if (drums === 2) { taiko(t + BEAT * 3, 0.20); if (b === 7) for (let k = 0; k < 6; k++) taiko(t + BEAT * (3 + k / 6), 0.08 + k * 0.03); } }
      if (tolls && b % 8 === 0) bell(t, 0.085);
      for (let k = 0; k < 4; k++) if (Math.random() < 0.6) wick(t + rand(0, BAR));
      return BAR;
    },
  };
};
