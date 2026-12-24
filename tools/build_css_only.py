"""Builds the CSS-only edition in css-only/chrome/ from the main themes in chrome/.

The CSS-only edition contains no JavaScript, needs no theme loader and touches
nothing in the Firefox install folder. Differences from the full edition:
  - no switcher button: themes are switched with prefs in about:config
  - no music
  - Meridian's new tab is an animated SVG (tools/make_meridian_css.py) instead
    of the live clock: no real time or date, everything else moves
  - Pelagia's, Ame's, Relics', Manga's and Nocturne's new tabs are still pictures (assets/still.webp)

Don't edit css-only/ by hand: change chrome/ or this script, then run
    python tools/build_css_only.py
It finishes by checking that every file the stylesheets point to exists.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "chrome"
DST = ROOT / "css-only" / "chrome"

# files only the theme loader uses
SKIP_DIRS = {"switcher"}
# picture layers only the living scenes can use
SKIP_ART = {"light", "panels", "toys"}
SKIP_FILES = {".js", ".json", ".cfg"}
SKIP_NAMES = {"music.svg", "music-off.svg", "music-playing.svg"}

if DST.exists():
    shutil.rmtree(DST)
for path in SRC.rglob("*"):
    rel = path.relative_to(SRC)
    if rel.parts and rel.parts[0] == "themes" and len(rel.parts) > 1 and rel.parts[1] in SKIP_DIRS:
        continue
    if path.is_dir() or path.suffix in SKIP_FILES or path.name in SKIP_NAMES or path.parent.name in SKIP_ART:
        continue
    out = DST / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(path, out)

(DST / "userChrome.css").write_text("""/* CSS-only edition: pure CSS, nothing installed outside your profile.
   Each theme loads only while its pref is true (about:config, live, no restart):
     relics.active   = true  -> relics
     ame.active      = true  -> ame
     manga.active    = true  -> manga
     meridian.active = true  -> meridian
     pelagia.active  = true  -> pelagia
     all of them false       -> nocturne (the default)
   Keep at most one of them true. */
@import url("themes/relics/userChrome.css") -moz-pref("relics.active");
@import url("themes/ame/userChrome.css") -moz-pref("ame.active");
@import url("themes/manga/userChrome.css") -moz-pref("manga.active");
@import url("themes/meridian/userChrome.css") -moz-pref("meridian.active");
@import url("themes/pelagia/userChrome.css") -moz-pref("pelagia.active");
@import url("themes/nocturne/gate-chrome.css") not -moz-pref("relics.active");
""", encoding="utf-8")
(DST / "userContent.css").write_text("""/* CSS-only edition: each theme's page styles load only while its pref is true
   (see userChrome.css). */
@import url("themes/relics/userContent.css") -moz-pref("relics.active");
@import url("themes/ame/userContent.css") -moz-pref("ame.active");
@import url("themes/manga/userContent.css") -moz-pref("manga.active");
@import url("themes/meridian/userContent.css") -moz-pref("meridian.active");
@import url("themes/pelagia/userContent.css") -moz-pref("pelagia.active");
@import url("themes/nocturne/gate-content.css") not -moz-pref("relics.active");
""", encoding="utf-8")

# Meridian: the new tab shows the animated SVG instead of the script-drawn clock
mc = DST / "themes" / "meridian" / "userContent.css"
css = mc.read_text(encoding="utf-8")
newtab_old = """  html, body { background: #070a13 !important; color: #e6dcc4 !important; }
  .logo-and-wordmark-wrapper, .logo-and-wordmark { display: none !important; }
}
/* the private page's text would sit behind the clock. Search from the address bar. */
@-moz-document url("about:privatebrowsing") {
  body > * { visibility: hidden !important; }
}"""
newtab_new = """  /* only the page's root gets the colour: a body background would paint over the
     instrument below, which sits behind the page's content */
  html { background: #070a13 !important; }
  body { background: transparent !important; color: #e6dcc4 !important; }
  .logo-and-wordmark-wrapper, .logo-and-wordmark { display: none !important; }
  /* the instrument, drawn by assets/meridian.svg */
  body::before {
    content: "";
    position: fixed;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: url("assets/meridian.svg") center / cover no-repeat;
  }
  @media -moz-pref("meridian.freeze") {
    body::before { background-image: url("assets/still/meridian.svg") !important; }
  }
}"""
assert css.count(newtab_old) == 1, "meridian userContent.css changed: update build_css_only.py"
css = css.replace(newtab_old, newtab_new)
css = css.replace("""   The clock is drawn over the new tab by chrome.js; the page
   underneath only has to be the same night blue.""", """   CSS-only edition: the new tab shows the animated instrument
   from assets/meridian.svg (no live time or date).""")
mc.write_text(css, encoding="utf-8")

subprocess.run([sys.executable, str(ROOT / "tools" / "make_meridian_css.py")], check=True)

# Nocturne already keeps a still of its sky under the live one
sheet = DST / "themes" / "nocturne" / "userContent.css"
css = sheet.read_text(encoding="utf-8")
told = """   NEW TAB — the living sky is drawn over the page by chrome.js;
   the page underneath holds a still of it, for when it can't run."""
assert css.count(told) == 1, "nocturne userContent.css changed: update build_css_only.py"
sheet.write_text(css.replace(told, """   NEW TAB — CSS-only edition: a still of the sky,
   ASSETS/still.webp (no movement and no time)."""), encoding="utf-8")
# Pelagia, Ame, Relics and Manga: the new tab shows a still of the scene, without anything that tells the time
for name, bg, fg, told, tells in [
    ("pelagia", "#05131f", "#f6e8e2", """   The plate is drawn over the new tab by chrome.js; the page
   underneath only has to be the same dark water.""", """   CSS-only edition: the new tab shows a still of the plate,
   assets/still.webp (no movement, time, moon or tides)."""),
    ("ame", "#0b0e17", "#dfe7f5", """   The wet window is drawn over the new tab by chrome.js; the page
   underneath only has to be the same night.""", """   CSS-only edition: the new tab shows a still of the window,
   assets/still.webp (no movement and no time)."""),
    ("relics", "#0b0605", "#efe2cd", """   The living room is drawn over the new tab by chrome.js; the page
   underneath only has to be just as dark.""", """   CSS-only edition: the new tab shows a still of the room,
   assets/still.webp (no movement and no time)."""),
    ("manga", "#0e0d11", "#d9d4c9", """   The living page is drawn over the new tab by chrome.js; underneath
   there only has to be the same ink.""", """   CSS-only edition: the new tab shows a still of the page,
   assets/still.webp (no movement and no time)."""),
]:
    sheet = DST / "themes" / name / "userContent.css"
    css = sheet.read_text(encoding="utf-8")
    old = f"  html, body {{ background: {bg} !important; color: {fg} !important; }}\n"
    assert css.count(old) == 1 and css.count(told) == 1, f"{name} userContent.css changed: update build_css_only.py"
    css = css.replace(old, f"""  html {{ background: {bg} url("assets/still.webp") center / cover no-repeat fixed !important; }}
  body {{ background: transparent !important; color: {fg} !important; }}
""").replace(told, tells)
    sheet.write_text(css, encoding="utf-8")

# the music buttons only exist when a script creates them: drop their styles,
# and any comment that mentions the scripts
for sheet in DST.rglob("*.css"):
    lines = sheet.read_text(encoding="utf-8").splitlines(keepends=True)
    kept = [l for l in lines
            if not re.match(r"\s*#\w+-music-button", l)
            and "made by chrome.js" not in l]
    text = "".join(kept).replace(
        "   The clock on the new tab lives in chrome.js + assets/clock.js.\n",
        "   The new tab instrument is drawn by assets/meridian.svg.\n").replace(
        "   The plate on the new tab lives in chrome.js + assets/sea.js.\n",
        "   The plate on the new tab is assets/still.webp.\n").replace(
        "   The window on the new tab lives in chrome.js + assets/rain.js.\n",
        "   The window on the new tab is assets/still.webp.\n").replace(
        "   The room on the new tab lives in chrome.js + assets/room.js.\n",
        "   The room on the new tab is assets/still.webp.\n")
    sheet.write_text(text, encoding="utf-8")

# ---- checks: nothing that needs a script, no mention of one, and every url() points at a real file
problems = [str(p.relative_to(ROOT)) for p in DST.rglob("*") if p.suffix in SKIP_FILES]
for sheet in DST.rglob("*.css"):
    if re.search(r"chrome\.js|music-button|clock\.js|sea\.js|rain\.js|room\.js|page\.js|sky\.js", sheet.read_text(encoding="utf-8")):
        problems.append(f"{sheet.relative_to(ROOT)} still mentions a script or its button")
for sheet in DST.rglob("*.css"):
    text = sheet.read_text(encoding="utf-8")
    for ref in re.findall(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)', text):
        if ref.startswith(("data:", "chrome:", "http", "#", "resource:", "about:")):
            continue
        if not (sheet.parent / ref).exists():
            problems.append(f"{sheet.relative_to(ROOT)} -> missing {ref}")
if problems:
    print("PROBLEMS:\n  " + "\n  ".join(problems))
    sys.exit(1)
files = sum(1 for p in DST.rglob("*") if p.is_file())
print(f"built css-only/chrome: {files} files, no scripts, every url() resolves")
