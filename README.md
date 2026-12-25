# Cinder Reach

A gory first-person sci-fi action RPG for phones, played in the browser. The Varn are immortal. They stay that way by cutting organs out of living people and burning them down to cinder, which gives them magic and youth. You woke up on one of their tables.

Pick a class, roam an open world of five zones, clear the vaults where they work, execute bosses and hoard loot. Expect heavy gore, body horror and jump scares.

**Play:** <https://7enas7y.github.io/cinder-reach/>

On iPhone, open that link in Safari, tap Share, then Add to Home Screen.

## Run it locally

There is no build step. Serve the folder with any static web server and open it:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>. Opening `index.html` straight from disk will not work, because browsers block module scripts on `file://`. Three.js and the fonts load from a CDN.

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move | Left thumb | WASD or arrows |
| Look and aim | Drag on the right side, or on any button you are holding | Mouse (click to capture) |
| Attack / execute | Big button | Left click or J |
| Skills | Three round buttons | 1, 2, 3 |
| Dodge | Arrow button | Space |
| Med-gel | Flask | Q |
| Use / talk | Pale button when near something | E |
| Hover bike | Bike button | F |
| Gear, map | Top right | I, M |

The menu (top right) has look speed and a switch to the original overhead view.

## Layout

| Path | What it does |
| --- | --- |
| `js/main.js` | Startup, saves, input, game loop |
| `js/engine.js` | Renderer, film effects, particles, blood, geometry builder, sound |
| `js/fps.js` | First-person camera, look control, hands and weapons, sky |
| `js/horror.js` | Laboratories, organ shelves, lights that fail, the watcher, recordings and whispers |
| `js/char.js` | Asset loading, character materials, skinned animation, cutting models apart |
| `js/models.js` | Matches game characters to models, weapons and animations |
| `js/world.js` | Terrain, scenery, Haven, vault generation, zone lighting |
| `js/actors.js` | Player, skills, enemies, bosses, loot, executions |
| `js/data.js` | Zones, classes, items, enemies, quests and balance numbers |
| `js/ui.js` | HUD, map and menus |
| `m/` | Models (`models-a.json`, `models-b.json`) and textures |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Home-screen install and offline play |
| `tools/` | Scripts that converted the original art, plus the autoplay test bot |

The scripts in `tools/` are kept for reference. They expect the original art packs in a local folder, and the paths at the top need changing before they will run.

Saves live in the browser that you play in.

## Credits

The art is not original to this project. See [CREDITS.md](CREDITS.md). Anyone sharing this game must keep those credits.
