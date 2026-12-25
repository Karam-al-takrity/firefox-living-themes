/* =====================================================================
   PELAGIA - song.js : "The Deep"
   Played live with Web Audio, no audio files. Slow and wide, in D: one
   bar for every beat of the jellyfish. Pads, a far choir and glass bells
   drift past, a voice sings over them, and sometimes a whale answers.

   createSong(ac, out, { seen }) -> { bar(n, t), heart(t) }
   bar() writes bar n at time t and returns how long it lasts.
   ===================================================================== */
"use strict";
this.createSong = function (ac, out, { seen = () => false } = {}) {
  const SR = ac.sampleRate, BEAT = 1, BAR = 4;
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

  /* ------------------------------ the water ------------------------------ */
  const level = gain(0.72), pads = gain(0.68), choir = gain(1), bells = gain(2.5), voice = gain(0.8), low = gain(0.8); level.connect(out);
  const room = hall(6.5, 0.42, 0.035, 5.4), back = gain(0.75); chain(room, filter("highpass", 110), back, level);
  chain(pads, level); chain(pads, gain(0.5), room); chain(choir, gain(0.55), level); chain(choir, room); chain(voice, filter("lowpass", 3000, 0.4), level); chain(voice, gain(1.0), room); low.connect(level);
  // the bells bounce from side to side
  { const a = ac.createDelay(3), b = ac.createDelay(3), fb = gain(0.46), lp = filter("lowpass", 2200); a.delayTime.value = 0.75; b.delayTime.value = 0.75; chain(bells, level); chain(bells, gain(0.6), room); chain(bells, gain(0.55), a, lp, pan(-0.75), level); chain(lp, b, pan(0.75), level); chain(b, fb, a); chain(b, gain(0.4), room); }

  function pad(notes, t, v, len) {
    const lp = filter("lowpass", 420, 0.8), env = gain(0); lp.frequency.setValueAtTime(320, t); lp.frequency.linearRampToValueAtTime(980, t + len * 0.6); lp.frequency.linearRampToValueAtTime(360, t + len + 2.2);
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(v, t + 1.7); env.gain.setValueAtTime(v, t + len); env.gain.linearRampToValueAtTime(0.0001, t + len + 2.4); chain(lp, env, pads);
    notes.forEach((m, i) => { for (const d of [-9, 0, 8]) { const o = ac.createOscillator(), g = gain(d ? 0.7 : 1), p = pan(d * 0.07 * (i % 2 ? 1 : -1)); o.type = d ? "sawtooth" : "triangle"; o.frequency.value = hz(m); o.detune.value = d + rand(-2, 2); chain(o, g, p, lp); o.start(t); o.stop(t + len + 2.5); } });
  }
  // open mouths a long way off: the same note through three throats
  function sing(notes, t, v, len) {
    const env = gain(0); env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(v, t + 1.5); env.gain.linearRampToValueAtTime(v * 0.75, t + len); env.gain.linearRampToValueAtTime(0.0001, t + len + 1.6); env.connect(choir);
    const mouth = [[430, 5, 1], [860, 6, 0.55], [2500, 8, 0.12]].map(([f, q, a]) => { const b = filter("bandpass", f, q); chain(b, gain(a), env); return b; });
    notes.forEach((m, i) => { for (let k = 0; k < 3; k++) { const o = ac.createOscillator(), vib = ac.createOscillator(), d = gain(rand(6, 13)), p = pan(rand(-0.7, 0.7)); o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = rand(-11, 11); vib.frequency.value = rand(4.2, 5.7); vib.connect(d).connect(o.detune); o.connect(p); for (const b of mouth) p.connect(b); const s = t + rand(0, 0.25); for (const x of [o, vib]) { x.start(s); x.stop(t + len + 1.7); } } });
  }
  function bell(m, t, v) { for (const [mul, amp, len] of [[1, 1, 4.2], [2.76, 0.18, 1.7], [5.4, 0.05, 0.6]]) { const o = ac.createOscillator(), g = gain(0); o.frequency.value = hz(m) * mul; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * amp, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(bells); o.start(t); o.stop(t + len + 0.05); } }
  // one line, never leaving the note without sliding to the next
  function siren(line, t0) {
    for (const [m, t, len, from] of line) {
      const o = ac.createOscillator(), h = ac.createOscillator(), hg = gain(0.13), g = gain(0), vib = ac.createOscillator(), d = gain(0), end = t0 + t + len, s = t0 + t, v = 0.115;
      for (const [x, mul] of [[o, 1], [h, 2.001]]) { x.frequency.setValueAtTime(hz(from || m) * mul * (from ? 1 : 0.985), s); x.frequency.exponentialRampToValueAtTime(hz(m) * mul, s + (from ? 0.28 : 0.22)); }
      vib.frequency.value = 4.7; d.gain.setValueAtTime(0, s); d.gain.linearRampToValueAtTime(len > 1.4 ? 20 : 8, s + Math.min(1.6, len)); vib.connect(d); d.connect(o.detune); d.connect(h.detune);
      g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v, s + 0.35); g.gain.linearRampToValueAtTime(v * 0.8, end - 0.1); g.gain.linearRampToValueAtTime(0.0001, end + 0.5);
      o.connect(g); h.connect(hg).connect(g); g.connect(voice); for (const x of [o, h, vib]) { x.start(s); x.stop(end + 0.55); }
    }
  }
  function sub(m, t, v, len) { const o = ac.createOscillator(), o2 = ac.createOscillator(), g2 = gain(0.22), g = gain(0); o.frequency.value = hz(m); o2.type = "triangle"; o2.frequency.value = hz(m) * 2; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.5); g.gain.linearRampToValueAtTime(v * 0.6, t + len); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.6); o.connect(g); o2.connect(g2).connect(g); g.connect(low); for (const x of [o, o2]) { x.start(t); x.stop(t + len + 0.7); } }
  // the bell closing: felt more than heard, on the beat you can see
  function heart(t, v) { for (const [q, a] of [[0, 1], [0.34, 0.45]]) { const o = ac.createOscillator(), g = gain(0), s = t + q; o.frequency.setValueAtTime(74, s); o.frequency.exponentialRampToValueAtTime(44, s + 0.3); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v * a, s + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.85); o.connect(g).connect(low); o.start(s); o.stop(s + 0.9); } }
  function whale(t) { const f = rand(150, 205), len = rand(3, 4.4), o = ac.createOscillator(), o2 = ac.createOscillator(), g2 = gain(0.3), g = gain(0); for (const [x, k] of [[o, 1], [o2, 2]]) { x.frequency.setValueAtTime(f * k, t); x.frequency.linearRampToValueAtTime(f * k * rand(1.3, 1.5), t + len * 0.45); x.frequency.linearRampToValueAtTime(f * k * 0.8, t + len); } g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055, t + len * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len); o.connect(g); o2.connect(g2).connect(g); g.connect(room); for (const x of [o, o2]) { x.start(t); x.stop(t + len + 0.1); } }
  function bubbles(t) { let s = t; for (let k = 0; k < 3 + Math.random() * 6; k++) { const o = ac.createOscillator(), g = gain(0), f = rand(380, 900); o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 1.7, s + 0.07); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(rand(0.008, 0.02), s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08); chain(o, g, pan(rand(-0.6, 0.6)), room); o.start(s); o.stop(s + 0.1); s += rand(0.05, 0.22); } }
  const pink = buffer(2, 9, (d, n) => { let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + w * 0.029591; b = 0.985 * b + w * 0.032534; c = 0.95 * c + w * 0.048056; d[i] = (a + b + c + w * 0.05) * 1.1; } const m = Math.floor(SR * 0.5); for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * k + d[n - m + i] * (1 - k); } });
  const loop = (filters, v, to) => { const s = ac.createBufferSource(), g = gain(v); s.buffer = pink; s.loop = true; s.loopEnd = 8.5; chain(s, ...filters, g, to || out); s.start(0, rand(0, 8)); return g; };
  { const f = filter("lowpass", 270); lfo(f.frequency, 0.07, 110); lfo(loop([f], 0.15).gain, 0.045, 0.05); }

  /* ------------------------------ the song ------------------------------ */
  const D = [38, 57, 61, 64, 66], Bm = [35, 54, 57, 62, 64], G = [43, 54, 59, 62, 69], Da = [45, 57, 62, 64, 66], A = [45, 52, 57, 61, 64], Em = [40, 55, 59, 62, 66], Fm = [42, 52, 57, 61, 64], Gl = [43, 54, 59, 61, 66];
  const FIRST = [[D], [D], [Bm], [Bm], [G], [G], [Da], [A]], SECOND = [[Em], [Fm], [Gl], [A], [Em], [Fm], [Bm], [A]];
  // bar, beat, note, beats long
  const TUNE = [[0, 0, 78, 3], [0, 3, 76, 1], [1, 0, 73, 3.4], [2, 0, 74, 2], [2, 2, 78, 2], [3, 0, 76, 3.4], [4, 0, 78, 2], [4, 2, 81, 2], [5, 0, 83, 3.4], [6, 0, 81, 2], [6, 2, 78, 1], [6, 3, 76, 1], [7, 0, 73, 2], [7, 2, 69, 1.8]];
  const TUNE2 = [[0, 0, 78, 3], [0, 3, 79, 1], [1, 0, 76, 2], [1, 2, 73, 2], [2, 0, 71, 2], [2, 2, 78, 2], [3, 0, 76, 3.4], [4, 0, 83, 3], [4, 3, 81, 1], [5, 0, 81, 2], [5, 2, 76, 2], [6, 0, 78, 3.4], [7, 0, 76, 2], [7, 2, 73, 1.8]];
  //          chords, tune, bells, choir
  const FORM = [[FIRST, null, 0, 0], [FIRST, null, 1, 0], [FIRST, TUNE, 0, 0], [FIRST, TUNE, 1, 1], [SECOND, TUNE2, 0, 1], [FIRST, null, 2, 0], [SECOND, TUNE2, 1, 1], [FIRST, TUNE, 2, 1]];

  return {
    heart(t) { heart(t, 0.27); },
    bar(n, t) {
      const [chords, tune, chimes, choirs] = FORM[Math.floor(n / 8) % FORM.length], b = n % 8, [c] = chords[b];
      pad(c.slice(1), t, 0.034, BAR); sub(c[0] < 38 ? c[0] + 12 : c[0], t, 0.13, BAR * 0.92); if (!seen()) heart(t, 0.27);     // while the animal is on screen, its own beat calls heart()
     
      if (choirs) sing(c.slice(2, 5), t, 0.10, BAR);
      // bells climb the chord, and rest at the end of a line
      if (chimes && !(b % 4 === 3 && chimes === 1)) { const up = [...c.slice(1), c[1] + 12, c[2] + 12].map(m => m + 12), steps = chimes === 2 ? [0, 0.5, 1, 1.5, 2, 2.5, 3] : [0, 1, 1.5, 2.5]; steps.forEach((q, i) => { if (Math.random() < 0.9) bell(up[(i + (b % 2) * 2) % up.length], t + q + rand(0, 0.02), rand(0.05, 0.07) * (i ? 0.85 : 1)); }); }
      if (tune) { let last = 0; const line = []; for (const [tb, q, m, len] of tune) { if (tb === b) line.push([m, q, len, last]); if (tb <= b) last = m; } siren(line, t); }
      if (!tune && b % 8 === 5) whale(t + rand(0, 1.5)); if (Math.random() < 0.3) bubbles(t + rand(0, 3));
      return BAR;
    },
  };
};
