# Firefox Living Themes

Six animated themes for Firefox. All the art and sound is original and generated locally, and nothing loads from the internet.

Built and tested on **Firefox 159 on Windows 11**. Other versions and systems may need small fixes (see [Contributing](CONTRIBUTING.md)).

| Meridian | Manga: Ghoul | Nocturne |
|---|---|---|
| ![Meridian](screenshots/meridian.jpg) | ![Manga: Ghoul](screenshots/manga.jpg) | ![Nocturne](screenshots/nocturne.jpg) |

![Pelagia](screenshots/pelagia.jpg)

![Ame](screenshots/ame.jpg)

![Relics](screenshots/relics.jpg)

*Above: Pelagia, Ame and Relics. These show the new tab artwork rendered outside Firefox. Real screenshots of all six themes are welcome as contributions.*

## Two editions

| | **CSS-only** (`css-only/`) | **Full** (`chrome/`) |
|---|---|---|
| What it is | Pure CSS, nothing else | CSS plus a small script per theme |
| Installs outside your profile | Nothing | Optional loader in Firefox's program folder (admin) |
| Switching themes | A toggle in `about:config`, live, no restart | Palette button or Ctrl+Alt+T |
| Meridian's new tab | Animated instrument, no live time or date | Live clock with real time, date, planets and moon phase |
| Pelagia's new tab | A still picture | A living jellyfish, with real time, moon and tides |
| Ame's new tab | A still picture | A live wet window, with the real time and hour of day |
| Relics' new tab | A still picture | A living room, with the real time, moon phase and hour of day |
| Nocturne's new tab | A still picture | A living sky, with the real time, moon phase and coins to collect |
| Manga's new tab | A still picture | A living page, with the real time, moon phase and countdown |
| Music | None | Ame, Relics, Meridian and Pelagia |
| Everything else | Same | Same |

**Not sure? Start with CSS-only.** It's the simplest and safest, and you can switch to the full edition later by re-running the installer.

## The themes

- **Meridian:** a brass astronomical clock on midnight blue, with turning rings, orbiting planets, meshing gears and a moon dial. In the full edition the clock shows your real time and date, with a soft tick and a music-box waltz.
- **Pelagia:** a living plate from a deep-sea atlas. A *Pelagia noctiluca* jellyfish swims with simulated arms and tentacles that your pointer can stir, a sounding line sinks from noon at the surface to midnight at 4000 m, and a dial shows the real moon and its spring and neap tides. The full edition adds the sound of the deep.
- **Nocturne:** a living pastel sky. The time is a constellation that rearranges itself every minute, an astronaut follows your pointer, a pixel critter jumps for coins you can also collect, the XP bar is the day so far, and the whole scene is lit in the colours of whichever of the 20 palettes you use. Plus a bookmarks dock that magnifies, a rocket loading bar and a Game Over page when you're offline.
- **Ame:** a wet window over a neon street, with a black cat on the sill. Every drop bends the street behind it, the time is written in the condensation and rewritten each minute, and the sky, the lit windows and the traffic follow the real hour. Your pointer wipes the glass and a press brings lightning. The full edition adds lo-fi rain music.
- **Relics:** a moonlit Japanese room with nods to favourite shows and games. The objects were modelled in code and path-traced once per light, so the lantern really swings and its shadows move with it. The time is inked on the lantern, the moon outside is in tonight's phase, and the sky follows the hour. Rest the pointer on Red John to wake him, brush the lantern to startle the crow, or press and hold for darkness. The full edition adds koto music.
- **Manga: Ghoul:** a living manga page inspired by Tokyo Ghoul, inked and screentoned as you watch. A red eye and four tendrils follow your pointer, the time is shouted in the middle panel, the moon over the 20th Ward is in tonight's phase, and "1000 − 7" drops every ten minutes until it runs out at midnight. Japanese sound effects on your buttons.

## Setup (Windows)

### Install

1. On this page, click **Code → Download ZIP**, then unzip it anywhere.
2. **Close Firefox completely.**
3. Open the unzipped folder, click the address bar at the top of the window, type `powershell` and press Enter.
4. Run **one** of these:
   - CSS-only edition:
     ```powershell
     powershell -ExecutionPolicy Bypass -File install.ps1 -CssOnly
     ```
   - Full edition:
     ```powershell
     powershell -ExecutionPolicy Bypass -File install.ps1
     ```
5. Start Firefox. You should see Nocturne.

The installer backs up your existing `chrome` folder first and needs no admin rights. It only touches the profile's `chrome` folder and one line in `user.js`. The CSS-only option also adds the theme switches to `prefs.js` while Firefox is closed, so they're ready to toggle in `about:config`.

### Full edition only: install the theme loader

**Firefox can't run a theme's scripts by itself. This step adds the palette button, Ctrl+Alt+T, the living new tabs and the music.** Without it, the toolbars still look right, but most new tabs are a plain background, so use the CSS-only edition if you'd rather not install it.

> **Security trade-off, please read.** This adds two files to Firefox's program folder that run every theme's `chrome.js` with **full access to Firefox and your files**. The scripts here only build the interface and synthesise music, and you can read them yourself: `loader/theme-loader.cfg` and `chrome/themes/*/chrome.js`. But once the loader is installed, any `chrome.js` placed in those folders will run with that same access, so only add themes you trust.

1. Close Firefox.
2. Open **PowerShell as administrator** and go to the unzipped folder:
   ```powershell
   cd "C:\path\to\the\unzipped\folder"
   ```
3. Run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File loader\install-loader.ps1
   ```
4. Start Firefox. The palette button appears next to the ☰ menu.

### Other systems

macOS and Linux should work but **haven't been tested**, and `install.ps1` is Windows-only. To install by hand:

1. Open `about:support` in Firefox and click **Open Folder** next to *Profile Folder*.
2. Close Firefox, then copy into the profile folder:
   - the `chrome` folder from `css-only/` (CSS-only) or from the repo root (full);
   - `user.js`. If you already have one, add its line to yours instead of replacing it.
3. Full edition only, for the loader: copy `loader/theme-loader.cfg` next to the Firefox program, and `loader/defaults/pref/autoconfig.js` into its `defaults/pref/` folder. On macOS these go inside `Firefox.app/Contents/Resources/`.

## Using it

- **Switch themes in `about:config`:** each theme has an on/off switch: `ame.active`, `relics.active`, `manga.active`, `meridian.active` and `pelagia.active`. Keep **one** of them on, or all off for Nocturne. The change is live, with no restart.
  1. Type `about:config` in the address bar and press Enter. If Firefox shows a warning, click **Accept the Risk and Continue**.
  2. In the search box, type the full name of the theme you're leaving, for example `meridian.active`, and click **⇄** to set it to false.
  3. Search for the theme you want, for example `manga.active`, and click **⇄** to set it to true.

  If a switch is missing (the full edition's installer doesn't create them), Firefox offers to add it when you search: pick **Boolean** and click **+**.

  **Shortcut:** Firefox opens a switch directly from an address like `about:config?filter=manga.active`. The name has to be exact, so a partial one like `.active` shows nothing. Make a bookmarks folder called **Themes** with one bookmark per theme pointing at its address, and each switch is one click away.
- **Switch with the full edition and loader:** use the palette button next to ☰, or press **Ctrl+Alt+T**.
- **Stop the animations:** search `about:config` for the theme's freeze switch, for example `nocturne.freeze`, and set it to true. With the loader, use **Freeze animations** in the palette menu.
- **Music (full edition):** four themes have a song of their own: *Rain Radio* (Ame, lo-fi), *Lantern Night* (Relics, koto and flute), *The Mechanism* (Meridian, a music-box waltz) and *The Deep* (Pelagia, slow and wide). They are played live by the theme, with no audio files, on every page. Click the note button at the end of the tab bar to mute it, and scroll on it to change the volume. The small window button beside it decides what happens when you leave Firefox: pause, or keep playing.
- **Bookmark icons:** bookmarks-bar folders named `AI`, `Social`, `Piracy`, `Tetris`, `TFT`, `Chess`, `Linux` or `Other`, and a bookmark named `Freeze`, get custom icons. Change the names in each theme's CSS to suit your own.

## Good to know

- **New tab page:** themes that draw over the new tab may hide or cover its search box and shortcuts. Search from the address bar.
- **Private windows:** each theme has a private look. In the full edition, Meridian covers the private-browsing page, so search from the address bar there too.
- **Firefox updates** can change internal names and break some styling. Please open an issue if they do.

## Uninstall

1. Close Firefox.
2. In your profile folder, delete `chrome`, or replace it with the `chrome-backup-...` folder the installer made.
3. If you installed the loader, delete `theme-loader.cfg` and `defaults\pref\autoconfig.js` from `C:\Program Files\Mozilla Firefox`.
4. Optional: remove the line this added to `user.js`, then set `toolkit.legacyUserProfileCustomizations.stylesheets` to false in `about:config`.

## Contributing

New themes, fixes and macOS or Linux testing are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and license

Code and original art are under the [MIT License](LICENSE).

This is an unofficial fan project, not affiliated with or endorsed by Mozilla or the creators of the works it nods to. Tokyo Ghoul, The Mentalist and the other referenced titles belong to their respective owners. The artwork here is original and contains no material copied from those works.
