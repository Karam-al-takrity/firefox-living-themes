/* =====================================================================
   PELAGIA - chrome.js
   Run in every browser window by the switcher (via theme-loader.cfg).

   Shows the deep-sea plate (assets/sea.js) over the new tab page. It lives
   inside the page area only, never takes clicks and never covers the
   toolbars, and it runs only while a new tab shows in the focused window.
   Moving the pointer over it stirs the water.

   Sound, quiet and on every page (away from Firefox only if
   themes.music.background is true): the sea, the animal's slow beat, a few
   glassy notes, and now and then something large calling a long way off.
   All synthesised, no audio files.

   Prefs: pelagia.active (set by the switcher), pelagia.freeze,
          pelagia.music, pelagia.music.volume (0-100, default 25)
   ===================================================================== */
"use strict";
(function (win) {
  if (!win.gBrowser || win.pelagiaTheme) return;
  const doc = win.document;
  const prefs = Services.prefs;
  const HTML = "http://www.w3.org/1999/xhtml";
  const PREF_ACTIVE = "pelagia.active", PREF_FREEZE = "pelagia.freeze";
  const PREF_ON = "pelagia.music", PREF_VOL = "pelagia.music.volume";
  const NEWTAB = /^about:(newtab|home|privatebrowsing)(?:[?#]|$)/;

  const lib = {};
  Services.scriptloader.loadSubScriptWithOptions(themeURL + "assets/sea.js", { target: lib, ignoreCache: true });

  const isActive = () => prefs.getBoolPref(PREF_ACTIVE, false);
  const isFrozen = () => prefs.getBoolPref(PREF_FREEZE, false) || win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isOn = () => prefs.getBoolPref(PREF_ON, true);
  const level = () => Math.max(0, Math.min(100, prefs.getIntPref(PREF_VOL, 25))) / 100;
  const rand = (a, b) => a + Math.random() * (b - a);
  const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

  let focused = Services.focus.activeWindow === win;
  const onNewTab = () => {
    const uri = win.gBrowser.selectedBrowser && win.gBrowser.selectedBrowser.currentURI;
    return !!uri && NEWTAB.test(uri.spec);
  };
  const showing = () => isActive() && win.windowState !== win.STATE_MINIMIZED && onNewTab();

  /* ------------------------------ the overlay ------------------------------- */
  const canvas = doc.createElementNS(HTML, "canvas");
  canvas.id = "pelagia-canvas";
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:5;pointer-events:none;display:none;";
  const box = doc.getElementById("tabbrowser-tabbox");
  if (box) box.append(canvas);

  let sea = null, failed = false, raf = 0, lastFrame = 0, frozenTimer = 0;
  let pace = 15, cost = 0, lastBeat = 0;
  let introAt = win.performance.now();

  function ensureSea() {
    if (sea || failed) return;
    try {
      sea = lib.createPelagia(canvas);
    } catch (e) {
      failed = true;
      Components.utils.reportError("pelagia: " + e);
    }
  }
  function paint(now, intro) {
    const dpr = win.devicePixelRatio;
    const w = Math.max(2, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    sea.resize(w, h);
    sea.draw(now, new Date(), intro);
  }
  function frame(now) {
    raf = 0;
    if (!sea || !showing() || !focused || isFrozen()) return;
    raf = win.requestAnimationFrame(frame);
    if (now - lastFrame < pace) return;    // high-refresh screens stay at 60 fps
    lastFrame = now;
    const before = win.performance.now();
    paint(now, Math.min(1, (now - introAt) / 3200));
    // slow machines get half the frames instead of a busy browser
    cost += (win.performance.now() - before - cost) * 0.05;
    if (cost > 13) pace = 31;
    const beat = Math.floor(sea.beat);
    if (beat !== lastBeat) { lastBeat = beat; if (playing) thump(); }
  }
  function startLoop() { if (!raf) raf = win.requestAnimationFrame(frame); }
  function stopLoop() { if (raf) { win.cancelAnimationFrame(raf); raf = 0; } }

  /* --------------------------------- sound ---------------------------------- */
  let ac = null, master = null, verb = null;
  let playing = false, stopTimer = 0;
  const timers = new Set();
  function later(ms, fn) { const id = win.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); }
  function clearTimers() { for (const id of timers) win.clearTimeout(id); timers.clear(); }

  function build() {
    ac = new win.AudioContext();
    master = ac.createGain();
    master.gain.value = 0;
    master.connect(ac.destination);
    // a very large, dark room
    const len = Math.floor(ac.sampleRate * 5);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let low = 0;
      for (let i = 0; i < len; i++) { low += ((Math.random() * 2 - 1) - low) * 0.25; d[i] = low * Math.pow(1 - i / len, 2.6); }
    }
    verb = ac.createConvolver();
    verb.buffer = buf;
    const wet = ac.createGain();
    wet.gain.value = 0.9;
    verb.connect(wet).connect(master);

    // the sea: brown noise that swells and sinks
    const n = Math.floor(ac.sampleRate * 8), sound = ac.createBuffer(1, n, ac.sampleRate), d = sound.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3; }
    for (let i = 0, fade = ac.sampleRate; i < fade; i++) d[i] = d[i] * (i / fade) + d[n - fade + i] * (1 - i / fade);
    const water = ac.createBufferSource();
    water.buffer = sound; water.loop = true; water.loopEnd = 7;
    const f = ac.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 260;
    const g = ac.createGain();
    g.gain.value = 0.22;
    water.connect(f).connect(g).connect(master);
    water.start();
    swell(f.frequency, 0.07, 110);
    swell(g.gain, 0.045, 0.08);
    // two low notes that drift in and out of tune with each other
    for (const [midi, det] of [[38, -4], [38, 5], [45, 0]]) {
      const o = ac.createOscillator(), og = ac.createGain();
      o.frequency.value = hz(midi); o.detune.value = det;
      og.gain.value = midi === 45 ? 0.018 : 0.035;
      o.connect(og).connect(master); og.connect(verb);
      o.start();
      swell(og.gain, 0.03 + Math.random() * 0.03, 0.012);
    }
  }
  function swell(param, rate, depth) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = rate; g.gain.value = depth;
    o.connect(g).connect(param);
    o.start();
  }
  function voice(freq, t, attack, hold, vel, partials, out) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + hold);
    const all = [];
    for (const [mul, amp] of partials) {
      const o = ac.createOscillator(), a = ac.createGain();
      o.frequency.value = freq * mul; a.gain.value = amp;
      o.connect(a).connect(g);
      o.start(t); o.stop(t + hold + 0.1);
      all.push(o);
    }
    for (const to of out) g.connect(to);
    return all;
  }
  // the bell closing: felt more than heard, on the beat you can see
  function thump() {
    const t = ac.currentTime;
    for (const o of voice(62, t, 0.12, 1.3, 0.1, [[1, 1], [2, 0.18]], [master])) o.frequency.exponentialRampToValueAtTime(o.frequency.value * 0.72, t + 1);
  }
  // away from the plate nobody sees it swim, so the beat keeps its own time
  function pulse() {
    if (!playing) return;
    if (!raf) thump();
    later(4000, pulse);   // sea.js beats every 4 s
  }
  const SCALE = [62, 66, 69, 71, 73, 76, 78, 81, 85];
  let at = 4;
  function glass() {
    if (!playing) return;
    const t = ac.currentTime + 0.05, n = Math.random() < 0.4 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      at = Math.max(0, Math.min(SCALE.length - 1, at + Math.round(rand(-2.4, 2.4))));
      voice(hz(SCALE[at]), t + i * rand(0.7, 1.1), 0.03, 4, 0.028, [[1, 1], [2.76, 0.12], [5.4, 0.03]], [master, verb]);
    }
    later(rand(5000, 11000), glass);
  }
  function call() {
    if (!playing) return;
    const t = ac.currentTime + 0.05, f0 = rand(150, 210), len = rand(2.6, 4);
    for (const o of voice(f0, t, 0.9, len, 0.03, [[1, 1], [2, 0.3], [3, 0.08]], [verb])) {
      const f = o.frequency.value;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * rand(1.25, 1.5), t + len * 0.45);
      o.frequency.linearRampToValueAtTime(f * 0.8, t + len);
    }
    later(rand(26000, 60000), call);
  }
  function ramp(to, sec) {
    const t = ac.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(to, t + sec);
  }
  function startMusic() {
    if (!ac) build();
    playing = true;
    win.clearTimeout(stopTimer);
    ac.resume();
    ramp(level(), 1.5);
    clearTimers();
    later(1200, pulse);
    later(2500, glass);
    later(rand(9000, 20000), call);
  }
  function stopMusic() {
    playing = false;
    clearTimers();
    if (!ac) return;
    ramp(0, 0.8);
    stopTimer = win.setTimeout(() => { if (!playing && ac) ac.suspend(); }, 1100);
  }

  /* ------------------------------ music button ------------------------------ */
  const btn = doc.createXULElement("toolbarbutton");
  btn.id = "pelagia-music-button";
  btn.className = "toolbarbutton-1 chromeclass-toolbar-additional";
  btn.setAttribute("label", "The deep");
  btn.addEventListener("command", () => prefs.setBoolPref(PREF_ON, !isOn()));
  btn.addEventListener("wheel", e => {
    e.preventDefault();
    const next = Math.round(level() * 100) + (e.deltaY < 0 ? 5 : -5);
    prefs.setIntPref(PREF_VOL, Math.max(0, Math.min(100, next)));
  }, { passive: false });
  const strip = doc.getElementById("TabsToolbar-customization-target");
  if (strip) strip.after(btn);

  function paintButton() {
    btn.hidden = !isActive();
    const muted = !isOn() || level() === 0;
    btn.toggleAttribute("muted", muted);
    btn.toggleAttribute("playing", playing);
    btn.setAttribute("image", themeURL + "assets/icons/" + (muted ? "music-off.svg" : "music.svg"));
    btn.setAttribute("tooltiptext",
      "Deep-sea sound: " + (isOn() ? "on" : "off") + ", volume " + Math.round(level() * 100) + "%" +
      "\nPlays on every page. Click to " + (isOn() ? "mute" : "unmute") + ", scroll to change volume.");
  }

  /* --------------------------------- state ---------------------------------- */
  // music follows you to every page. One window plays for the whole browser, the one
  // used last; away from Firefox it carries on only if the background button says so.
  const PREF_BACKGROUND = "themes.music.background";
  const mayPlay = () => Services.wm.getMostRecentWindow("navigator:browser") === win &&
    (!!Services.focus.activeWindow || prefs.getBoolPref(PREF_BACKGROUND, false));
  let musicTimer = 0;
  const musicWatch = {
    observe() { win.clearTimeout(musicTimer); musicTimer = win.setTimeout(updateMusic, 200); },   // let focus settle first
  };
  const MUSIC_TOPICS = ["theme-music-focus", "domwindowclosed"];
  const tellWindows = () => Services.obs.notifyObservers(null, "theme-music-focus");
  function updateMusic() {
    const want = isActive() && isOn() && level() > 0 && mayPlay();
    if (want && !playing) startMusic();
    else if (!want && playing) stopMusic();
    else if (playing) ramp(level(), 0.3);
    paintButton();
  }
  function update() {
    const show = showing();
    canvas.style.display = show ? "block" : "none";
    win.clearInterval(frozenTimer);
    frozenTimer = 0;
    if (show) {
      ensureSea();
      if (sea) {
        if (focused && !isFrozen()) startLoop();
        else {
          stopLoop();
          // frozen or in the background: a still picture, kept to the right minute
          paint(win.performance.now(), 1);
          frozenTimer = win.setInterval(() => paint(win.performance.now(), 1), 30000);
        }
      }
    } else {
      stopLoop();
    }
    if (win === Services.focus.activeWindow || !isActive()) updateMusic();
    else musicWatch.observe();
  }

  /* --------------------------------- events --------------------------------- */
  // the pointer moves the water. It only listens: every click still reaches the page.
  let px = null, py = 0;
  const onPointer = e => {
    if (!raf || !sea) { px = null; return; }
    const r = canvas.getBoundingClientRect(), k = canvas.width / (r.width || 1);
    const x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k;
    if (px !== null) sea.stir(x, y, x - px, y - py);
    px = x; py = y;
  };
  if (box) box.addEventListener("mousemove", onPointer, { passive: true, capture: true });
  const progress = {
    QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]),
    onLocationChange(aWebProgress) {
      if (aWebProgress && !aWebProgress.isTopLevel) return;
      if (onNewTab()) introAt = win.performance.now();
      update();
    },
  };
  const prefObserver = { observe() { update(); } };
  const WATCHED = [PREF_ACTIVE, PREF_FREEZE, PREF_ON, PREF_VOL];
  win.gBrowser.tabContainer.addEventListener("TabSelect", update);
  win.gBrowser.addProgressListener(progress);
  win.addEventListener("activate", () => { focused = true; update(); tellWindows(); });
  win.addEventListener("deactivate", () => { focused = false; update(); tellWindows(); });
  for (const topic of MUSIC_TOPICS) Services.obs.addObserver(musicWatch, topic);
  prefs.addObserver(PREF_BACKGROUND, musicWatch);
  win.addEventListener("sizemodechange", update);
  win.addEventListener("resize", () => { if (sea && canvas.style.display !== "none" && !raf) paint(win.performance.now(), 1); });
  for (const p of WATCHED) prefs.addObserver(p, prefObserver);
  win.addEventListener("unload", () => {
    for (const p of WATCHED) prefs.removeObserver(p, prefObserver);
    for (const topic of MUSIC_TOPICS) Services.obs.removeObserver(musicWatch, topic);
    prefs.removeObserver(PREF_BACKGROUND, musicWatch);
    win.clearTimeout(musicTimer);
    clearTimers();
    win.clearInterval(frozenTimer);
    stopLoop();
    if (ac) ac.close();
  }, { once: true });

  win.pelagiaTheme = {
    get state() { return { showing: showing(), sea: !!sea, failed, playing, focused, frozen: isFrozen() }; },
  };
  update();
})(window);
