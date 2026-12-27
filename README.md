# Libretide

A free pirate sea in your browser. Make your own server under your own flag, let up to twenty captains in, and take the borders of the sea together, or from each other.

**Play: https://libretide.online**

![A turtle ship breathing fire on a pirate frigate](assets/i/card.jpg)

The name joins *libre*, free, and *tide*. Pirates sailed to be free of kings and owners. This game belongs to whoever plays it: the code is open, anyone may run a server, and anyone may help build it.

## What you can do

- **Open a server.** Give it a name, a real country's flag and room for up to 20 captains. Keep it public or share it with a code.
- **Sail a real ship.** Wind, waves, storms, broadsides, boarding. Fit her out slot by slot, paint her, and fly a flag you drew yourself.
- **Fight for the map.** 23 ports, three powers, wars, races, treasure ships, monsters.
- **Keep what you win.** Play as a guest, or make an account with a name and a password. No email is asked for.
- **Play without a server.** "Play on this computer" runs the whole world in your own browser, and friends can join it directly.

## Controls

| Key | What it does |
|---|---|
| W / S | hold W to sail and let go to slow down, S stops, X keeps her sailing by herself |
| A / D | steer |
| Mouse | aim, left button fires, right button fires the mortar or the rockets; push it to the side of the screen to look around |
| Shift or Space | burst of speed |
| V | next camera. Wheel zooms, Q looks behind |
| Z | drop or raise the anchor |
| E | act: dock, search a ruin, board, ask a friend to let you aboard |
| B / G | invite a friend aboard / challenge them to a duel |
| Y / N | answer a request |
| M | the paper chart |
| C | ship and captain: upgrades, skills, paint |

## Run it on your machine

You need [Node 24](https://nodejs.org) or later and a desktop browser. There is no build step.

```bash
npm install --prefix server
npm start
```

Open http://localhost:8787. That one command serves the page and runs the game server.

```bash
npm test
```

To try two captains at once, open two tabs: `http://localhost:8787/?pid=a&name=Ana` and `http://localhost:8787/?pid=b&name=Ben`. Each `pid` is a separate person.

## Run your own copy for the world

See [server/README.md](server/README.md). It is one small container: sixty captains used about 15% of one core and 100 MB of memory in our test.

## How it is built

The game runs the same rules in two places. On a server, `server/` keeps the world and every browser only sends what its captain wants to do. In "Play on this computer", the browser of whoever opened the world does the same job.

| Path | What is in it |
|---|---|
| `src/core.js` | Maths, map, islands, weather, waves |
| `src/data.js` | Ships, parts, prices, portraits: start here to change the balance |
| `src/sim.js` | All the rules of the sea: sailing, guns, AI, wars, trade, story |
| `src/wire.js` | What travels between server and browser |
| `src/net.js` | Local, direct and server sessions |
| `src/start.js` | Sends phones to a "made for computers" page, everyone else to the game |
| `src/main.js` | Start-up, input, game loop |
| `src/home.js`, `src/harbour.js` | First screen; accounts and the server list |
| `src/ui.js`, `src/chart.js`, `src/minimap.js`, `style.css` | HUD, port, workshop, chart, mini map |
| `src/text.js`, `src/news.js` | Every line of dialogue and message; the news on the first screen |
| `src/gfx/` | Three.js: sea, ships, crew, islands, effects |
| `server/` | Accounts, server list, rooms, saves |
| `lab.html` | A scene for looking at graphics without playing |
| `tools/bots.mjs` | Fills servers with captains, to measure load |
| `test/` | Tests, including the ones that guard the project's rules |

## Help build it

You do not need to ask first for small things. Read [CONTRIBUTING.md](CONTRIBUTING.md), then open a pull request. Working with Claude, Copilot, Cursor or another agent is welcome: they read [AGENTS.md](AGENTS.md), and so should you.

No code? Sail and tell us what felt wrong, draw a chart, write a story line, or tell a friend.

## Licence

The code is [AGPL-3.0-or-later](LICENSE): use it, change it, run it, and share your changes with the people who play on your copy. Pictures, sounds, voices, the name and the emblem have their own short terms in [ASSETS.md](ASSETS.md).
