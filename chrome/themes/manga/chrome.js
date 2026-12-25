/* =====================================================================
   MANGA - chrome.js
   Run in every browser window by theme-loader.cfg (Firefox autoconfig).

   Shows the living page (assets/page.js) over the new tab. It lives
   inside the page area only, never takes clicks and never covers the
   toolbars, and it runs only while a new tab shows in the focused window.
     - the eye and the tendrils follow the pointer; press on the eye to shut it
     - pointing at the chair makes the lamp fail, at the mask lights its eye
     - press on the time and it lands again
   Pref: manga.freeze = true -> a still page, kept to the right minute
   ===================================================================== */
"use strict";
(function (win) {
  if (!win.gBrowser || win.mangaPage) return;
  const doc = win.document;
  const prefs = Services.prefs;
  const NEWTAB = /^about:(newtab|home|privatebrowsing)(?:[?#]|$)/;
  const PREF_ACTIVE = "manga.active";   // set by the theme switcher; true when there is no switcher
  const isActive = () => prefs.getBoolPref(PREF_ACTIVE, true);
  const isPrivate = doc.documentElement.getAttribute("privatebrowsingmode") === "temporary";
  let active = Services.focus.activeWindow === win;
  function onNewTab() {
    const uri = win.gBrowser.selectedBrowser && win.gBrowser.selectedBrowser.currentURI;
    return !!uri && NEWTAB.test(uri.spec);
  }

  /* ---------------------------- the page ----------------------------- */
  const PREF_FREEZE = "manga.freeze";
  const isFrozen = () => prefs.getBoolPref(PREF_FREEZE, false) || win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const showing = () => isActive() && win.windowState !== win.STATE_MINIMIZED && onNewTab();
  const pane = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
  pane.id = "manga-page";
  pane.style.cssText = "position:absolute;inset:0;z-index:5;pointer-events:none;display:none;background:#0e0d11 center / cover no-repeat;";
  const box = doc.getElementById("tabbrowser-tabbox");
  if (box) box.append(pane);
  let page = null, failed = false, raf = 0, lastFrame = 0, stillTimer = 0, pace = 15, cost = 0;

  function fail(e) {
    // no WebGL here: a still picture of the same page
    failed = true; page = null; stopLoop();
    pane.replaceChildren();
    pane.style.backgroundImage = `url("${themeURL}assets/still.webp")`;
    Components.utils.reportError("manga: " + e);
  }
  function ensurePage() {
    if (page || failed) return;
    try {
      const lib = {};
      Services.scriptloader.loadSubScriptWithOptions(themeURL + "assets/page.js", { target: lib, ignoreCache: true });
      page = lib.createManga(pane, themeURL + "assets/", { blood: isPrivate });
      page.loaded.then(updatePage, fail);
      page.canvas.addEventListener("webglcontextlost", () => { if (!win.closed) fail("WebGL context lost"); });
    } catch (e) { fail(e); }
  }
  function paint(now, still) {
    const dpr = win.devicePixelRatio;
    page.resize(Math.max(2, Math.round(pane.clientWidth * dpr)), Math.max(2, Math.round(pane.clientHeight * dpr)));
    page.draw(now, new Date(), still);
  }
  function frame(now) {
    raf = 0;
    if (!page || !showing() || !active || isFrozen()) return;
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
  function updatePage() {
    const show = showing();
    pane.style.display = show ? "block" : "none";
    doc.documentElement.toggleAttribute("manga-page", show);   // the frame round web pages steps back
    win.clearInterval(stillTimer);
    if (!show) { stopLoop(); return; }
    ensurePage();
    if (!page) return;
    if (active && !isFrozen()) { startLoop(); return; }
    // frozen or in the background: a still picture, kept to the right minute
    stopLoop();
    paint(win.performance.now(), true);
    stillTimer = win.setInterval(() => { if (page) paint(win.performance.now(), true); }, 30000);
  }
  // it only listens: every click still goes where it was going
  if (box) {
    box.addEventListener("mousemove", e => {
      if (!raf || !page) return;
      const r = pane.getBoundingClientRect(), k = win.devicePixelRatio;
      page.point((e.clientX - r.left) * k, (e.clientY - r.top) * k);
    }, { passive: true, capture: true });
    box.addEventListener("mouseleave", () => { if (page) { page.point(null); page.press(false); } });
    box.addEventListener("mousedown", e => { if (raf && page && e.button === 0) page.press(true); }, { passive: true, capture: true });
    win.addEventListener("mouseup", () => { if (page) page.press(false); }, { passive: true, capture: true });
    win.addEventListener("deactivate", () => { if (page) { page.point(null); page.press(false); } });
  }

  /* ----------------------------- events ------------------------------ */
  const progress = {
    QueryInterface: ChromeUtils.generateQI(["nsIWebProgressListener", "nsISupportsWeakReference"]),
    onLocationChange(aWebProgress) {
      if (aWebProgress && !aWebProgress.isTopLevel) return;
      if (page && onNewTab()) page.turn();
      updatePage();
    },
  };
  const prefObserver = { observe() { updatePage(); } }, WATCHED = [PREF_ACTIVE, PREF_FREEZE];
  win.gBrowser.tabContainer.addEventListener("TabSelect", updatePage);
  win.gBrowser.addProgressListener(progress);
  win.addEventListener("activate", () => { active = true; updatePage(); });
  win.addEventListener("deactivate", () => { active = false; updatePage(); });
  win.addEventListener("sizemodechange", updatePage);
  win.addEventListener("resize", () => { if (page && !raf && showing()) paint(win.performance.now(), true); });
  for (const p of WATCHED) prefs.addObserver(p, prefObserver);
  win.addEventListener("unload", () => {
    for (const p of WATCHED) prefs.removeObserver(p, prefObserver);
    win.clearInterval(stillTimer);
    stopLoop();
    if (page) page.dispose();
  }, { once: true });

  win.mangaPage = {
    get state() { return { showing: showing(), ready: !!page && page.ready, failed, frozen: isFrozen(), running: !!raf, active, newtab: onNewTab() }; },
  };
  updatePage();
})(window);
