# Lanternwild

![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)
![rank](https://make.fun/badge/best-open-world-game-20261224-0000/rank.svg)
![entry rank](https://make.fun/badge/best-open-world-game-20261224-0000/kupa208/open-world-entry/rank.svg)
![reward](https://make.fun/badge/best-open-world-game-20261224-0000/kupa208/open-world-entry/reward.svg)

Entry for the make.fun bounty **Make the best open world game**:
[https://make.fun/bounty/best-open-world-game-20261224-0000](https://make.fun/bounty/best-open-world-game-20261224-0000)

You are the last lantern keeper of Lanternwild, one seamless island with five
connected regions: Harbor Village, the Bamboo Forest, the Salt Flats, the
Dormant Volcano and Lantern City on its hill. The fog is swallowing the
villages. Cross the island on foot in any order you choose, relight all
twelve paper lighthouses, help the six villagers with their own troubles,
gather and craft along the roads, and push the night back one light at a
time. Every sprite is original canvas art and every sound is synthesised
WebAudio: no image or audio files, no libraries, no network. It plays
offline in a desktop browser from static files.

## How to play

Serve the `game/` folder with any static server, or use the bundled one:

```
node serve.ts
```

then open the local address it prints. Node 22 or newer.

- **WASD / arrow keys** move, **Shift** sprint
- **E** talk, harvest and interact; **hold E** at a dark lighthouse to light it
- **J or mouse click** swing the lantern staff toward the cursor
- **K** signal flare, a burst of light that burns and scatters fog creatures
- **M** full map; click a lit lighthouse to fast travel there
- **I** bag and crafting; keys **1 to 4** craft
- **H** help, **P / Esc** pause, **N** mute; menus are clickable

## The world

- One island, no loading screens: roads join every landmark, a river with
  three bridges cuts the east, and the sea closes the coast.
- A day and night cycle with sunset, night fog and a light radius around
  your lantern; weather changes by region: bamboo leaves, salt rain,
  volcano ash, fireflies after dark.
- Twelve paper lighthouses in any order. Each costs lamp oil to light
  (slower with too little oil, never impossible) and throws a pillar of
  light over its region. Difficulty scales with lights lit, not with the
  route you picked.
- Three fog creatures with distinct behaviour: fog wolves crouch and
  lunge, ink crows keep their distance and spit ink, stone statues are
  slow tanks with a telegraphed ground slam.
- Six villagers with names, dialogue, day posts and night homes, each with
  a side quest: deliver a letter between villages, find a lost cat in the
  bamboo by following her meows, mend a stranded boat, fetch fire salt for
  the forge, fetch festival paper, and race the courier to a lighthouse.
- Harvest lamp oil, paper, bamboo and fire salt; craft a brighter lamp, a
  paper shield, signal flares and salt tonics.
- Fog of war minimap with quest marker and distance, a full map with
  region and lighthouse labels, fast travel between lit lighthouses,
  progress saved in localStorage, title, help, pause, death and victory
  screens with journey statistics.

## Source layout

- `main.ts` hands the entry in: copies `game/` and `screenshots/` to the
  output folder and writes the dossier with the vendored make.fun library.
- `game/index.html` is the page; `game/src/` holds the modules:
  `config.js` world data and tuning, `world.js` island painting, props and
  collision, `entities.js` creatures, projectiles, particles and weather,
  `quests.js` villagers, dialogue, side quests and crafting, `render.js`
  all canvas art, HUD, maps and screens, `input.js`, `audio.js`,
  `random.js`, `main-helpers.js`, `shots.js` deterministic screenshot
  scenes, and `main.js` the game loop and rules.
- `serve.ts` is a tiny static server for local play.
- `shots.json` lists the screenshot scenes; `screenshots/` holds the four
  captures. Add `?test=1` to the game address to run the built-in checks.

## License

MIT, see `LICENSE`.
