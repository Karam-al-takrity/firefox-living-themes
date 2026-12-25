/* =====================================================================
   RELICS - chrome.js
   Run in every browser window by theme-loader.cfg (Firefox autoconfig).

   Shows the living room (assets/room.js) over the new tab page. It lives
   inside the page area only, never takes clicks and never covers the
   toolbars, and it runs only while a new tab shows in the focused window.
     - rest the pointer on Red John -> he wakes and the lights go down
     - brush the lantern            -> it swings and flares, the crow leaves
     - press and hold               -> dark, only Red John is left
   Prefs: relics.freeze                = true -> a still picture
          relics.newtab.objects.hidden = true -> plain dark new tab

   Its song is "Lantern Night" (assets/song.js): koto, shakuhachi and a far
   drum, played live on every page. When Firefox
   isn't in focus it pauses, unless themes.music.background is true.
   Nothing is downloaded and there are no audio files.
   A small music button sits at the right end of the tab strip:
     click = music on/off, mouse wheel = volume.
   Prefs (both optional, created on first use):
     relics.music         true/false  (default true)
     relics.music.volume  0-100       (default 35)
   ===================================================================== */
"use strict";
(function (win) {
  if (!win.gBrowser || win.relicsMusic) return;
  const doc = win.document;
  const prefs = Services.prefs;
  const PREF_ON = "relics.music";
  const PREF_VOL = "relics.music.volume";
  const NEWTAB = /^about:(newtab|home|privatebrowsing)(?:[?#]|$)/;

  const PREF_ACTIVE = "relics.active";   // set by the theme switcher; true when there is no switcher
  const isActive = () => prefs.getBoolPref(PREF_ACTIVE, true);
  const isOn = () => prefs.getBoolPref(PREF_ON, true);
  const level = () => Math.max(0, Math.min(100, prefs.getIntPref(PREF_VOL, 35))) / 100;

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

  /* ---------------------------- the room ----------------------------- */
  const PREF_FREEZE = "relics.freeze", PREF_HIDE = "relics.newtab.objects.hidden";
  const isFrozen = () => prefs.getBoolPref(PREF_FREEZE, false) || win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const showing = () => isActive() && !prefs.getBoolPref(PREF_HIDE, false) && win.windowState !== win.STATE_MINIMIZED && onNewTab();
  const pane = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
  pane.id = "relics-room";
  pane.style.cssText = "position:absolute;inset:0;z-index:5;pointer-events:none;display:none;background:#0b0605 center / cover no-repeat;";
  const box = doc.getElementById("tabbrowser-tabbox");
  if (box) box.append(pane);
  let room3d = null, failed = false, raf = 0, lastFrame = 0, stillTimer = 0, pace = 15, cost = 0;

  function fail(e) {
    // no WebGL here: a still picture of the same room
    failed = true; room3d = null; stopLoop();
    pane.replaceChildren();
    pane.style.backgroundImage = `url("${themeURL}assets/still.webp")`;
    Components.utils.reportError("relics: " + e);
  }
  function ensureRoom() {
    if (room3d || failed) return;
    try {
      const lib = {};
      Services.scriptloader.loadSubScriptWithOptions(themeURL + "assets/room.js", { target: lib, ignoreCache: true });
      room3d = lib.createRelics(pane, themeURL + "assets/");
      room3d.loaded.then(updateRoom, fail);
      room3d.canvas.addEventListener("webglcontextlost", () => { if (!win.closed) fail("WebGL context lost"); });
    } catch (e) { fail(e); }
  }
  function paint(now, still) {
    const dpr = win.devicePixelRatio;
    room3d.resize(Math.max(2, Math.round(pane.clientWidth * dpr)), Math.max(2, Math.round(pane.clientHeight * dpr)));
    room3d.draw(now, new Date(), still);
  }
  function frame(now) {
    raf = 0;
    if (!room3d || !showing() || !active || isFrozen()) return;
    raf = win.requestAnimationFrame(frame);
    if (now - lastFrame < pace) return;      // high-refresh screens stay at 60 fps
    lastFrame = now;
    const before = win.performance.now();
    paint(now, false);
    // slow machines get half the frames instead of a busy browser
    cost += (win.performance.now() - before - cost) * 0.05;
    if (cost > 13) pace = 31;
  }
  function startLoop() { if (!raf) raf = win.requestAnimationFrame(frame); }
  function stopLoop() { if (raf) { win.cancelAnimationFrame(raf); raf = 0; } }
  function updateRoom() {
    const show = showing();
    pane.style.display = show ? "block" : "none";
    win.clearInterval(stillTimer);
    if (!show) { stopLoop(); return; }
    ensureRoom();
    if (!room3d) return;
    if (active && !isFrozen()) { startLoop(); return; }
    // frozen or in the background: a still picture, kept to the right minute
    stopLoop();
    paint(win.performance.now(), true);
    stillTimer = win.setInterval(() => { if (room3d) paint(win.performance.now(), true); }, 30000);
  }
  // it only listens: every click still goes where it was going
  if (box) {
    box.addEventListener("mousemove", e => {
      if (!raf || !room3d) return;
      const r = pane.getBoundingClientRect(), k = win.devicePixelRatio;
      room3d.point((e.clientX - r.left) * k, (e.clientY - r.top) * k);
    }, { passive: true, capture: true });
    box.addEventListener("mouseleave", () => { if (room3d) { room3d.point(null); room3d.press(false); } });
    box.addEventListener("mousedown", e => { if (raf && room3d && e.button === 0) room3d.press(true); }, { passive: true, capture: true });
    win.addEventListener("mouseup", () => { if (room3d) room3d.press(false); }, { passive: true, capture: true });
    win.addEventListener("deactivate", () => { if (room3d) { room3d.point(null); room3d.press(false); } });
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
    updateRoom();
    if (win === Services.focus.activeWindow || !isActive()) updateMusic();
    else musicWatch.observe();
  }

  /* ----------------------------- button ------------------------------ */
  const btn = doc.createXULElement("toolbarbutton");
  btn.id = "relics-music-button";
  btn.className = "toolbarbutton-1 chromeclass-toolbar-additional";
  btn.setAttribute("label", "Lantern Night");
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
    const frozen = prefs.getBoolPref("relics.freeze", false);
    const icon = muted ? "icons/music-off.svg"
      : playing ? (frozen ? "still/icons/music-playing.svg" : "icons/music-playing.svg")
      : "icons/music.svg";
    btn.setAttribute("image", themeURL + "assets/" + icon);
    btn.setAttribute("tooltiptext",
      "Lantern Night: " + (isOn() ? "on" : "off") + ", volume " + Math.round(level() * 100) + "%" +
      "\nPlays on every page. Click to " + (isOn() ? "mute" : "unmute") + ", scroll to change volume.");
  }

  /* ----------------------------- events ------------------------------ */
  const progress = {
    QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]),
    onLocationChange(aWebProgress) {
      if (aWebProgress && !aWebProgress.isTopLevel) return;
      if (room3d && onNewTab()) room3d.light();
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
  win.addEventListener("resize", () => { if (room3d && !raf && showing()) paint(win.performance.now(), true); });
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
    if (room3d) room3d.dispose();
    if (ac) ac.close();
  }, { once: true });

  win.relicsMusic = {
    get state() {
      return { showing: showing(), rain: !!room3d && room3d.ready, failed, frozen: isFrozen(), running: !!raf, playing, on: isOn(), volume: Math.round(level() * 100), context: ac ? ac.state : "none", active, newtab: onNewTab() };
    },
  };
  update();
})(window);
