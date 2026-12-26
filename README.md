# Black Tide

A multiplayer pirate game in the browser. Up to nine players share one open sea: build a ship, take ports, survive storms and sea monsters, race and duel each other, and follow the story.

Play it: https://black-tide-eight.vercel.app

## Controls

| Key | What it does |
|---|---|
| W / S | more or less sail (hold to repeat), X stops or sets full sail |
| A / D | steer |
| Mouse | aim, left button fires, right button fires the mortar; push it to the side of the screen to look around |
| Shift or Space | burst of speed |
| V | next camera: follow, third person, captain's eyes, far, chart. Wheel zooms, Q looks behind |
| E | act: dock, search a ruin, board, ask a friend to let you aboard |
| B / G | invite a friend aboard / challenge them to a duel |
| Y / N | answer a request |
| M | the paper chart (or click the mini map) |
| C | ship and captain: upgrades, skills, paint |

Nobody comes aboard without the captain's yes. The visiting ship sails alongside first, then its captain walks across.

## Run it

There is no build step and nothing to install. You need Python 3 (or any static file server) and a desktop browser with WebGL 2.

```bash
npm start
```

Then open http://localhost:5180.

Run the simulation tests (Node 22 or later):

```bash
npm test
```

## Try multiplayer alone

Open two tabs with different player ids. Start a world in the first one, then use its code in the second.

- `http://localhost:5180/?pid=a&name=Ana`
- `http://localhost:5180/?w=CODE&pid=b&name=Ben`

## How it works

One player's browser hosts the world and runs the simulation. The others send their input and receive snapshots over WebRTC (PeerJS). There is no game server. Worlds are saved in `localStorage`, and guests keep a backup, so someone else can carry on if the host leaves.

| File | What is in it |
|---|---|
| `src/core.js` | Maths, map, islands, weather, waves |
| `src/data.js` | Ships, modules, prices: start here to change the balance |
| `src/sim.js` | All game rules: sailing, guns, AI, wars, trade, story |
| `src/net.js` | Host and guest sessions, saves |
| `src/main.js` | Start-up, input, title screen, game loop |
| `src/ui.js`, `src/chart.js`, `src/minimap.js`, `style.css` | HUD, port, workshop, paper chart, mini map |
| `src/text.js` | Every line of dialogue and message (English) |
| `src/audio.js` | Music, effects, voices |
| `src/gfx/` | Three.js rendering: sea, ships, crew, islands, effects |
| `lab.html` | A scene for looking at graphics without playing |
| `test/` | Tests for the simulation |

`sim.js` must stay free of browser and rendering code, because the tests run it in Node.

## Working together

Make a branch for each change, run `npm test`, then open a pull request. The repository is linked to Vercel: whatever lands on `main` goes live at the address above, and every other branch gets its own preview link.

## Direction

- Realistic look: ships, crew, sea and weather. Not cartoonish.
- All text and voices are in English.

Voices, music, sound effects and textures were made with ElevenLabs. Three.js and PeerJS are in `vendor/` with their licences.
