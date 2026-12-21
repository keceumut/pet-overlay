# Pet Overlay 🐾

A little cat that lives on your Windows desktop. It walks along the taskbar, climbs furniture you place on the screen, eats food you drop, chases toys, and naps in its bed.

## Download (Windows)

**[⬇ Download the latest installer](https://github.com/keceumut/pet-overlay/releases/latest)**: get `PetOverlay-Setup-x.y.z.exe` and run it.

- The installer asks whether Pet Overlay should **start automatically with Windows**. You can change this anytime from the tray icon (**Start with Windows**).
- The app runs in the **system tray** (🐾 icon near the clock). On Windows 11, new tray icons are hidden under the **^** arrow at first; drag the paw onto the taskbar to keep it visible.
- **It updates itself.** It checks GitHub for new versions at startup and every few hours, downloads them in the background, and restarts to install them. Tray → **Check for updates** checks right away.
- The installer isn't code-signed, so Windows SmartScreen may warn the first time: click **More info → Run anyway**.

## Using it

| | |
|---|---|
| 🐾 button (bottom-right), tray icon, or **Ctrl+Shift+P** | Open the menu |
| Stroke the pet with the mouse | Pet it (hearts, purring) |
| Click the pet | Say hi, or wake it up |
| Drag the pet | Pick it up and drop it anywhere |
| Care tab → pick a food → click on screen | Feed it |
| Toys tab → pick a toy → click on screen | Drag and throw toys and it chases them |
| Room tab → Scenes | Cozy corner, climbing tower, reading nook, or just the desktop |
| Room tab → Decorate | Add shelves, a cat tree, a window, a bed, a box, or **your own pictures**, then drag, scroll-to-resize, or right-click to remove |
| **Ctrl+Shift+H** | Hide or show the pet |

Clicks pass through to your desktop everywhere except on the pet, toys, food, and the menu.
The pet can only climb above the taskbar when furniture is placed. Green lines in decorate mode show where it can stand.

Progress is saved to `%APPDATA%\Pet Overlay\pet-state.json`.
If the overlay shows a black background on some graphics drivers, start it with `--no-gpu`.

## Development

```bash
npm install
npm start            # run locally (works on macOS too)
npm run dist:win     # build the Windows installer into dist/ without publishing
```

### Publishing an update

```bash
npm version patch    # 1.0.0 -> 1.0.1 (commits and tags)
npm run release      # builds the installer and publishes it as a GitHub Release
```

Installed copies pick up the new release automatically. The release script uses your `gh` login (or `GH_TOKEN`). The repo must stay **public** for auto-update to work.

## Code map

- `main.js`: transparent click-through window, tray, hotkeys, saving, auto-update
- `build/installer.nsh`: installer's "start with Windows?" question
- `renderer/js/draw.js`: all drawing (cat poses, furniture, toys, effects)
- `renderer/js/world.js`: item catalog, scenes, standable surfaces, toy and food physics, path-finding
- `renderer/js/pet.js`: pet behavior (walk, jump, climb, eat, chase, sleep, petting, drag and drop)
- `renderer/js/app.js`: main loop, mouse handling, menu
