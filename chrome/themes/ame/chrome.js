/* =====================================================================
   AME (rain) - chrome.js
   Run in every browser window by theme-loader.cfg (Firefox autoconfig).

   Shows the wet window (assets/rain.js) over the new tab page. It lives
   inside the page area only, never takes clicks and never covers the
   toolbars, and it runs only while a new tab shows in the focused window.
   Moving the pointer wipes the glass; a press brings lightning.

   Its song is "Rain Radio" (assets/song.js): lo-fi, with drums, bass,
   electric piano and guitar, played live on every page. When Firefox
   isn't in focus it pauses, unless themes.music.background is true.
   Nothing is downloaded and there are no audio files.
   A small music button sits at the right end of the tab strip:
     click = music on/off, mouse wheel = volume.
   Prefs (optional, created on first use):
     ame.music         true/false  (default true)
     ame.music.volume  0-100       (default 35)
   ===================================================================== */
"use strict";
(function (win) {
  if (!win.gBrowser || win.ameMusic) return;
  const doc = win.document;
  const prefs = Services.prefs;
  const PREF_ON = "ame.music";
  const PREF_VOL = "ame.music.volume";
  const NEWTAB = /^about:(newtab|home|privatebrowsing)(?:[?#]|$)/;

  const PREF_ACTIVE = "ame.active";   // set by the theme switcher; true when there is no switcher
  const isActive = () => prefs.getBoolPref(PREF_ACTIVE, true);
  const isOn = () => prefs.getBoolPref(PREF_ON, true);
  const level = () => Math.max(0, Math.min(100, prefs.getIntPref(PREF_VOL, 35))) / 100;
  const rand = (a, b) => a + Math.random() * (b - a);

  let active = Services.focus.activeWindow === win;
  let ac = null, master = null, song = null, bar = 0, nextAt = 0;
  let playing = false, stopTimer = 0;
  const timers = new Set();
  function later(ms, fn) { const id = win.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); }
  function clearTimers() { for (const id of timers) win.clearTimeout(id); timers.clear(); }

  // the song itself is in assets/song.js; here somebody turns the pages
  function build() {
    ac = new win.AudioContext();
    master = ac.createGain();
    master.gain.value = 0;
    const limit = ac.createDynamicsCompressor();      // only catches the odd peak
    limit.threshold.value = -5; limit.knee.value = 4; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.12;
    master.connect(limit).connect(ac.destination);
    const score = {};
    Services.scriptloader.loadSubScriptWithOptions(themeURL + "assets/song.js", { target: score, ignoreCache: true });
    song = score.createSong(ac, master);
  }
  function conduct() {
    if (!playing) return;
    while (nextAt < ac.currentTime + 1.5) {
      nextAt = Math.max(nextAt, ac.currentTime + 0.1);
      nextAt += song.bar(bar++, nextAt);
    }
    later(400, conduct);
  }
  // no window to see the lightning in: now and then it thunders all the same
  const thunder = () => { if (playing) song.thunder(ac.currentTime + 0.05); };
  function storm() {
    if (!raf) thunder();
    later(rand(50000, 110000), storm);
  }

  /* ---------------------------- the window ---------------------------- */
  const PREF_FREEZE = "ame.freeze", PREF_HIDE = "ame.newtab.scene.hidden";
  const isFrozen = () => prefs.getBoolPref(PREF_FREEZE, false) || win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const showing = () => isActive() && !prefs.getBoolPref(PREF_HIDE, false) && win.windowState !== win.STATE_MINIMIZED && onNewTab();
  const pane = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
  pane.id = "ame-window";
  pane.style.cssText = "position:absolute;inset:0;z-index:5;pointer-events:none;display:none;background:#0b0e17 center / cover no-repeat;";
  const box = doc.getElementById("tabbrowser-tabbox");
  if (box) box.append(pane);
  let rain = null, failed = false, raf = 0, lastFrame = 0, stillTimer = 0, introAt = win.performance.now(), pace = 15, cost = 0;

  function fail(e) {
    // no WebGL here: a still picture of the same window
    failed = true; rain = null; stopLoop();
    pane.replaceChildren();
    pane.style.backgroundImage = `url("${themeURL}assets/still.webp")`;
    Components.utils.reportError("ame: " + e);
  }
  function ensureRain() {
    if (rain || failed) return;
    try {
      const lib = {};
      Services.scriptloader.loadSubScriptWithOptions(themeURL + "assets/rain.js", { target: lib, ignoreCache: true });
      rain = lib.createAme(pane);
      rain.onFlash = wait => { if (playing) later(wait * 1000, thunder); };
      rain.canvas.addEventListener("webglcontextlost", () => { if (!win.closed) fail("WebGL context lost"); });
    } catch (e) { fail(e); }
  }
  function paint(now, intro) {
    const dpr = win.devicePixelRatio;
    rain.resize(Math.max(2, Math.round(pane.clientWidth * dpr)), Math.max(2, Math.round(pane.clientHeight * dpr)));
    rain.draw(now, new Date(), intro);
  }
  function frame(now) {
    raf = 0;
    if (!rain || !showing() || !active || isFrozen()) return;
    raf = win.requestAnimationFrame(frame);
    if (now - lastFrame < pace) return;      // high-refresh screens stay at 60 fps
    lastFrame = now;
    const before = win.performance.now();
    paint(now, Math.min(1, (now - introAt) / 2500));
    // slow machines get half the frames instead of a busy browser
    cost += (win.performance.now() - before - cost) * 0.05;
    if (cost > 13) pace = 31;
  }
  function startLoop() { if (!raf) raf = win.requestAnimationFrame(frame); }
  function stopLoop() { if (raf) { win.cancelAnimationFrame(raf); raf = 0; } }
  function updateWindow() {
    const show = showing();
    pane.style.display = show ? "block" : "none";
    win.clearInterval(stillTimer);
    if (!show) { stopLoop(); return; }
    ensureRain();
    if (!rain) return;
    if (active && !isFrozen()) { startLoop(); return; }
    // frozen or in the background: a still picture, kept to the right minute
    stopLoop();
    paint(win.performance.now(), 1);
    stillTimer = win.setInterval(() => { if (rain) paint(win.performance.now(), 1); }, 30000);
  }
  // it only listens: every click still goes where it was going
  let last = null;
  if (box) {
    const at = e => { const r = pane.getBoundingClientRect(), k = win.devicePixelRatio; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
    box.addEventListener("mousemove", e => {
      if (!raf || !rain) { last = null; return; }
      const p = at(e);
      if (last && (p[0] !== last[0] || p[1] !== last[1])) rain.wipe(...last, ...p);
      last = p;
    }, { passive: true, capture: true });
    box.addEventListener("mouseleave", () => { last = null; });
    box.addEventListener("mousedown", e => { if (raf && rain && e.button === 0) rain.strike(); }, { passive: true, capture: true });
  }

  /* ----------------------------- control ----------------------------- */
  function onNewTab() {
    const uri = win.gBrowser.selectedBrowser && win.gBrowser.selectedBrowser.currentURI;
    return !!uri && NEWTAB.test(uri.spec);
  }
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
  const shouldPlay = () => isActive() && isOn() && level() > 0 && mayPlay();
  function ramp(to, sec) {
    const t = ac.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(to, t + sec);
  }
  function start() {
    if (!ac) build();
    playing = true;
    win.clearTimeout(stopTimer);
    ac.resume();
    ramp(level(), 2.5);
    clearTimers();
    conduct();
    later(rand(15000, 30000), storm);
  }
  function stop() {
    playing = false;
    clearTimers();
    if (!ac) return;
    ramp(0, 1.2);
    stopTimer = win.setTimeout(() => { if (!playing && ac) ac.suspend(); }, 1500);
  }
  function updateMusic() {
    const want = shouldPlay();
    if (want && !playing) start();
    else if (!want && playing) stop();
    else if (playing) ramp(level(), 0.4);
    paintButton();
  }
  function update() {
    updateWindow();
    if (win === Services.focus.activeWindow || !isActive()) updateMusic();
    else musicWatch.observe();
  }

  /* ----------------------------- button ------------------------------ */
  const btn = doc.createXULElement("toolbarbutton");
  btn.id = "ame-music-button";
  btn.className = "toolbarbutton-1 chromeclass-toolbar-additional";
  btn.setAttribute("label", "Rain Radio");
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
    const frozen = prefs.getBoolPref("ame.freeze", false);
    const icon = muted ? "icons/music-off.svg"
      : playing ? (frozen ? "still/icons/music-playing.svg" : "icons/music-playing.svg")
      : "icons/music.svg";
    btn.setAttribute("image", themeURL + "assets/" + icon);
    btn.setAttribute("tooltiptext",
      "Rain Radio: " + (isOn() ? "on" : "off") + ", volume " + Math.round(level() * 100) + "%" +
      "\nPlays on every page. Click to " + (isOn() ? "mute" : "unmute") + ", scroll to change volume.");
  }

  /* ----------------------------- events ------------------------------ */
  const progress = {
    QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]),
    onLocationChange(aWebProgress) {
      if (aWebProgress && !aWebProgress.isTopLevel) return;
      if (onNewTab()) introAt = win.performance.now();
      update();
    },
  };
  const prefObserver = { observe() { update(); } };
  win.gBrowser.tabContainer.addEventListener("TabSelect", update);
  win.gBrowser.addProgressListener(progress);
  win.addEventListener("activate", () => { active = true; update(); tellWindows(); });
  win.addEventListener("deactivate", () => { active = false; update(); tellWindows(); });
  for (const topic of MUSIC_TOPICS) Services.obs.addObserver(musicWatch, topic);
  prefs.addObserver(PREF_BACKGROUND, musicWatch);
  win.addEventListener("sizemodechange", update);
  win.addEventListener("resize", () => { if (rain && !raf && showing()) paint(win.performance.now(), 1); });
  const WATCHED = [PREF_ON, PREF_VOL, PREF_ACTIVE, PREF_FREEZE, PREF_HIDE];
  for (const p of WATCHED) prefs.addObserver(p, prefObserver);
  win.addEventListener("unload", () => {
    for (const p of WATCHED) prefs.removeObserver(p, prefObserver);
    for (const topic of MUSIC_TOPICS) Services.obs.removeObserver(musicWatch, topic);
    prefs.removeObserver(PREF_BACKGROUND, musicWatch);
    win.clearTimeout(musicTimer);
    clearTimers();
    win.clearInterval(stillTimer);
    stopLoop();
    if (rain) rain.dispose();
    if (ac) ac.close();
  }, { once: true });

  win.ameMusic = {
    get state() {
      return { showing: showing(), rain: !!rain, failed, frozen: isFrozen(), running: !!raf, playing, on: isOn(), volume: Math.round(level() * 100), context: ac ? ac.state : "none", active, newtab: onNewTab() };
    },
  };
  update();
})(window);
