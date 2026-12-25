/* =====================================================================
   AME - song.js : "Rain Radio"
   A lo-fi song, played live with Web Audio. No audio files.
   76 beats a minute in F: drums, upright bass, electric piano and a
   muted guitar, through a worn tape machine, with rain on the window.

   createSong(ac, out) -> { bar(n, t), thunder(t) }
   bar() writes bar n at time t and returns how long it lasts.
   ===================================================================== */
"use strict";
this.createSong = function (ac, out) {
  const SR = ac.sampleRate, BEAT = 60 / 76, BAR = BEAT * 4, SWING = 0.59;
  const rand = (a, b) => a + Math.random() * (b - a), hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const gain = v => { const g = ac.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
  const pan = v => { const p = ac.createStereoPanner(); p.pan.value = v; return p; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  const lfo = (param, rate, depth) => { const o = ac.createOscillator(), g = gain(depth); o.frequency.value = rate; o.connect(g).connect(param); o.start(); };
  const buffer = (ch, sec, fill) => { const n = Math.floor(SR * sec), b = ac.createBuffer(ch, n, SR); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), n, c); return b; };
  const white = buffer(1, 2, (d, n) => { for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; });
  // a small wooden room: the echo gets darker as it fades
  function hall(sec, bright) {
    const v = ac.createConvolver();
    v.buffer = buffer(2, sec, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const k = i / n; l += (Math.random() * 2 - 1 - l) * (bright * (1 - k) + 0.05); d[i] = i < SR * 0.012 ? 0 : l * Math.exp(-6.2 * k); } });
    return v;
  }

  /* ------------------------------ the desk ------------------------------ */
  // everything musical goes through the tape: soft top, a little grit, a slow wobble
  const tape = gain(0.62), wow = ac.createDelay(0.05), grit = ac.createWaveShaper(), level = gain(0.85);
  wow.delayTime.value = 0.012; lfo(wow.delayTime, 0.43, 0.0011); lfo(wow.delayTime, 5.3, 0.00005);
  grit.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.tanh(x * 1.2) / 1.2; }); grit.oversample = "2x";
  chain(tape, filter("highpass", 32), filter("lowpass", 6400, 0.5), grit, wow, level, out);
  const room = hall(2.2, 0.5), roomBack = gain(0.32); chain(room, filter("highpass", 260), roomBack, tape);
  // the band steps back a little each time the kick lands
  const band = gain(1); band.connect(tape);
  const keys = gain(2.35), drums = gain(1.35), low = gain(0.62), lead = gain(2.9);
  { const p = pan(0), chorus = ac.createDelay(0.05), c = gain(0.35); lfo(p.pan, 0.9, 0.22); chorus.delayTime.value = 0.017; lfo(chorus.delayTime, 0.7, 0.0022); const warm = filter("lowpass", 2600, 0.4); chain(keys, warm, p, band); chain(warm, chorus, c, pan(-0.35), band); warm.connect(room); }
  drums.connect(tape); chain(drums, gain(0.10), room); low.connect(tape);
  { const p = pan(0.16), echo = ac.createDelay(2), fb = gain(0.34), dark = filter("lowpass", 1700), wet = gain(0.30); echo.delayTime.value = BEAT * 0.75; chain(lead, p, band); chain(lead, echo, dark, wet, pan(-0.45), band); dark.connect(fb).connect(echo); chain(lead, gain(0.6), room); }

  /* ----------------------------- the players ----------------------------- */
  function rhodes(m, t, v, len) {
    const f = hz(m), car = ac.createOscillator(), mod = ac.createOscillator(), idx = gain(0), tine = ac.createOscillator(), ti = gain(0), env = gain(0);
    car.frequency.value = f; mod.frequency.value = f; tine.frequency.value = f * 14; car.detune.value = rand(-3, 3);
    idx.gain.setValueAtTime(f * (0.7 + v * 5), t); idx.gain.exponentialRampToValueAtTime(f * 0.16, t + 1.1);
    ti.gain.setValueAtTime(f * 0.5 * v, t); ti.gain.exponentialRampToValueAtTime(0.01, t + 0.16);
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(v, t + 0.006); env.gain.exponentialRampToValueAtTime(v * 0.42, t + Math.min(0.9, len * 0.6)); env.gain.exponentialRampToValueAtTime(v * 0.2, t + len); env.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.35);
    mod.connect(idx).connect(car.frequency); tine.connect(ti).connect(car.frequency); car.connect(env).connect(keys);
    for (const o of [car, mod, tine]) { o.start(t); o.stop(t + len + 0.4); }
  }
  // a plucked string: a burst of noise going round and round, losing its edge
  const strings = new Map();
  function string(m) {
    if (!strings.has(m)) {
      const N = Math.round(SR / hz(m) - 0.5);
      const b = buffer(1, 2.6, (d, n) => {
        let l = 0; const e = new Float32Array(N); for (let i = 0; i < N; i++) { l += (Math.random() * 2 - 1 - l) * 0.13; e[i] = l; }
        const pick = Math.max(1, Math.floor(N * 0.42)), hold = Math.pow(0.001, 1 / (hz(m) * 1.9));
        for (let i = 0; i < N; i++) d[i] = e[i] - e[(i + N - pick) % N];
        for (let i = N; i < n; i++) d[i] = hold * (0.5 * d[i - N] + 0.5 * (i > N ? d[i - N - 1] : 0));
        let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / 60) * Math.min(1, (n - i) / 2000) / p;
      });
      strings.set(m, [b, hz(m) * (N + 0.5) / SR]);
    }
    return strings.get(m);
  }
  function guitar(m, t, v, len, slide) {
    const [b, rate] = string(m), s = ac.createBufferSource(), g = gain(0), tone = filter("lowpass", 1100 + v * 2200, 0.6);
    s.buffer = b; s.playbackRate.setValueAtTime(slide ? rate * Math.pow(2, slide / 12) : rate, t); if (slide) s.playbackRate.exponentialRampToValueAtTime(rate, t + 0.09);
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + Math.max(0.1, len)); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.45);
    chain(s, tone, g, lead); s.start(t); s.stop(t + len + 0.5);
  }
  function bass(m, t, v, len) {
    const f = hz(m), a = ac.createOscillator(), b = ac.createOscillator(), bg = gain(0.5), lp = filter("lowpass", 700, 1), env = gain(0);
    a.type = "sine"; b.type = "triangle"; for (const o of [a, b]) { o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); o.start(t); o.stop(t + len + 0.15); }
    lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(230, t + 0.3);
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(v, t + 0.012); env.gain.exponentialRampToValueAtTime(v * 0.55, t + len * 0.8); env.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.1);
    a.connect(env); chain(b, bg, lp, env); env.connect(low);
  }
  function hiss(t, v, len, type, f, q, to, p) {
    const s = ac.createBufferSource(), g = gain(0); s.buffer = white; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    chain(s, filter(type, f, q), g, pan(p || 0), to || drums); s.start(t, rand(0, 1.5), len + 0.02);
  }
  function kick(t, v) {
    const o = ac.createOscillator(), g = gain(0); o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(47, t + 0.075);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.30); o.connect(g).connect(drums); o.start(t); o.stop(t + 0.32);
    hiss(t, v * 0.16, 0.014, "lowpass", 2400);
    band.gain.setValueAtTime(1, t); band.gain.linearRampToValueAtTime(0.76, t + 0.02); band.gain.linearRampToValueAtTime(1, t + 0.26);
  }
  function snare(t, v) {
    const o = ac.createOscillator(), g = gain(0); o.type = "triangle"; o.frequency.setValueAtTime(215, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.06); g.gain.setValueAtTime(v * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11); o.connect(g).connect(drums); o.start(t); o.stop(t + 0.12);
    hiss(t, v * 0.95, 0.17, "bandpass", 1750, 0.6, drums, -0.05); hiss(t + 0.007, v * 0.36, 0.09, "highpass", 4200, 0.5, drums, 0.08);
  }
  const hat = (t, v, open) => hiss(t, v, open ? 0.22 : rand(0.032, 0.05), "highpass", 7200, 0.7, drums, 0.22);

  /* ------------------------------ the song ------------------------------ */
  // bass note, then the hand
  const Dm = [38, 53, 57, 60, 64], Gm = [43, 53, 57, 58, 62], C13 = [36, 52, 57, 58, 62], F = [41, 52, 55, 57, 60], A7 = [45, 55, 61, 65], Bb = [34, 53, 57, 60, 62], Am = [33, 52, 55, 57, 60], Cs = [36, 53, 58, 60, 62], C9 = [36, 52, 58, 60, 62];
  const VERSE = [[Dm], [Gm], [C13], [F], [Dm], [Gm], [C13], [F, A7]], SECOND = [[Bb], [Am], [Gm], [Cs, C9], [Bb], [Am], [Gm], [Cs, C9]];
  // bar, beat, note, beats long
  const TUNE = [
    [0, 0.5, 69, 0.5], [0, 1, 72, 0.5], [0, 1.5, 74, 1.7], [0, 3.5, 72, 0.5], [1, 0, 69, 1.2], [1, 1.5, 67, 0.5], [1, 2, 65, 1.6],
    [2, 0.5, 67, 0.5], [2, 1, 69, 0.5], [2, 1.5, 72, 1.3], [2, 3, 74, 1], [3, 0, 72, 2.2], [3, 2.5, 69, 0.5], [3, 3, 67, 1],
    [4, 0.5, 69, 0.5], [4, 1, 72, 0.5], [4, 1.5, 76, 1.7], [4, 3.5, 77, 0.5], [5, 0, 74, 1.4], [5, 1.5, 72, 0.9], [5, 2.5, 69, 1.4],
    [6, 0.5, 70, 0.5], [6, 1, 69, 0.5], [6, 1.5, 67, 1.3], [6, 3, 64, 1], [7, 0, 67, 0.5], [7, 0.5, 69, 2.4]];
  const TUNE2 = [
    [0, 0, 74, 1.4], [0, 1.5, 77, 0.5], [0, 2, 81, 2], [1, 0.5, 79, 0.5], [1, 1, 76, 1.3], [1, 2.5, 72, 1.4], [2, 0, 69, 0.9], [2, 1, 74, 0.5], [2, 1.5, 77, 1.3], [2, 3, 79, 1], [3, 0, 77, 1.8], [3, 2, 76, 2],
    [4, 0, 74, 0.5], [4, 0.5, 77, 0.5], [4, 1, 81, 1.4], [4, 2.5, 84, 0.5], [4, 3, 81, 1], [5, 0, 79, 1.4], [5, 1.5, 76, 0.5], [5, 2, 79, 1.9], [6, 0.5, 77, 0.5], [6, 1, 74, 0.5], [6, 1.5, 72, 1.3], [6, 3, 69, 1], [7, 0, 67, 1.8], [7, 2, 70, 1], [7, 3, 72, 0.9]];
  //         chords, tune, drums, bass, extra keys
  const FORM = [[VERSE, null, 0, 0, 0], [VERSE, null, 1, 1, 0], [VERSE, TUNE, 1, 1, 0], [VERSE, TUNE, 2, 1, 1], [SECOND, TUNE2, 2, 1, 0], [VERSE, TUNE, 1, 1, 1], [SECOND, null, 0, 1, 1], [SECOND, TUNE2, 2, 1, 1], [VERSE, TUNE, 2, 1, 1], [VERSE, null, 1, 1, 1]];
  const at = b => (Math.floor(b) + (b % 1 >= 0.5 ? SWING + (b % 1 - 0.5) * (1 - SWING) * 2 : (b % 1) * SWING * 2)) * BEAT;   // the off-beat leans back
  const late = () => rand(-0.004, 0.012);

  // rain on the glass and dust in the groove
  {
    const pink = buffer(2, 9, (d, n) => { let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + w * 0.029591; b = 0.985 * b + w * 0.032534; c = 0.95 * c + w * 0.048056; d[i] = (a + b + c + w * 0.05) * 1.1; } const m = Math.floor(SR * 0.5); for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * k + d[n - m + i] * (1 - k); } });
    const loop = (f1, f2, v) => { const s = ac.createBufferSource(), g = gain(v); s.buffer = pink; s.loop = true; s.loopEnd = 8.5; chain(s, filter("highpass", f1), filter("lowpass", f2), g, out); s.start(0, rand(0, 8)); return g; };
    lfo(loop(140, 1100, 0.055).gain, 0.04, 0.014); loop(2200, 5200, 0.020);
    const dust = buffer(2, 7, (d, n) => { for (let k = 0; k < 90; k++) { const p = Math.floor(rand(0, n - 60)), v = Math.pow(Math.random(), 4) * 0.9 + 0.04; for (let i = 0; i < 40; i++) d[p + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / 6); } });
    const s = ac.createBufferSource(); s.buffer = dust; s.loop = true; chain(s, filter("bandpass", 2600, 0.5), gain(0.05), out); s.start();
  }
  function drip(t) { const o = ac.createOscillator(), g = gain(0), f = rand(900, 1500); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.07); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(rand(0.01, 0.024), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.connect(g).connect(room); o.start(t); o.stop(t + 0.1); }

  return {
    bar(n, t) {
      const [chords, tune, beat, bassOn, extra] = FORM[Math.floor(n / 8) % FORM.length], b = n % 8, hands = chords[b], next = chords[(b + 1) % 8][0], half = hands.length > 1;
      // electric piano: roll the chord, then answer it off the beat
      hands.forEach((c, i) => { const s = t + i * BEAT * 2 + late(); c.slice(1).forEach((m, k) => rhodes(m, s + k * rand(0.010, 0.022), rand(0.085, 0.10), half ? BEAT * 1.8 : BEAT * 2.3)); });
      if (!half && (beat || b % 2)) hands[0].slice(2).forEach((m, k) => rhodes(m, t + at(2.5) + late() + k * 0.009, rand(0.05, 0.065), BEAT * 1.1));
      if (extra && b % 4 === 3) [2.5, 3, 3.5].forEach((q, k) => rhodes(hands[hands.length - 1][Math.min(2 + k, hands[hands.length - 1].length - 1)] + 12, t + at(q) + late(), 0.045, BEAT * 0.8));
      if (bassOn) {
        const r = hands[0][0]; bass(r, t, 0.30, BEAT * 1.35); if (half) { bass(hands[1][0], t + BEAT * 2, 0.27, BEAT * 1.2); } else { bass(r + (r < 40 ? 12 : 7) - (r === 41 ? 0 : 0), t + at(1.5), 0.17, BEAT * 0.4); bass(r, t + at(2.5), 0.24, BEAT * 0.8); }
        const to = next[0]; bass(to + (to > r ? -1 : 1) , t + at(3.5), 0.18, BEAT * 0.36);
      } else bass(hands[0][0], t, 0.20, BEAT * 3.2);
      if (beat) {
        for (const q of [[0, 2.5], [0, 1.5, 2.5], [0, 2.5], [0, 2, 2.5]][b % 4]) kick(t + at(q), q ? 0.62 : 0.78);
        snare(t + BEAT + late(), 0.40); snare(t + BEAT * 3 + late(), 0.43); if (Math.random() < 0.35) snare(t + at(3.75), 0.09);
        for (let q = 0; q < 4; q += 0.5) if (Math.random() < 0.95) hat(t + at(q) + rand(0, 0.006), (q % 1 ? 0.13 : 0.21) * rand(0.8, 1.15), beat === 2 && b % 2 && q === 3.5);
        if (beat === 2) for (const q of [0.75, 2.75]) if (Math.random() < 0.5) hat(t + at(q), 0.045);
        if (b === 7) [3.25, 3.5, 3.75].forEach((q, k) => snare(t + at(q), 0.12 + k * 0.05));
      } else for (let q = 1; q < 4; q += 2) hiss(t + BEAT * q, 0.05, 0.05, "bandpass", 2100, 2);       // just a finger on the table
      if (tune) for (const [tb, q, m, len] of tune) if (tb === b) guitar(m, t + at(q) + late(), rand(0.30, 0.36) * (q % 1 ? 0.92 : 1), len * BEAT, len > 1.2 && Math.random() < 0.4 ? -1 : 0);
      for (let k = 0; k < 2; k++) if (Math.random() < 0.6) drip(t + rand(0, BAR));
      return BAR;
    },
    thunder(t) {
      const s = ac.createBufferSource(), lp = filter("lowpass", 260), g = gain(0); s.buffer = white; s.loop = true;
      lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(70, t + 6);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.30, t + 0.4); g.gain.exponentialRampToValueAtTime(0.10, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 6.5);
      chain(s, lp, g, out); g.connect(room); s.start(t); s.stop(t + 7);
    },
  };
};
