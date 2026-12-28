<div align="center">

<img src="assets/i/logo.webp" width="140" alt="The Libretide emblem">

# Libretide

**One pirate game that everybody builds together. Bring your Claude.**

[![Play now](https://img.shields.io/badge/Play_now-libretide.online-e2b25a?style=for-the-badge)](https://libretide.online)

[![Licence: AGPL v3](https://img.shields.io/badge/licence-AGPL--3.0-1b4152)](LICENSE)
[![Pull requests welcome](https://img.shields.io/badge/pull_requests-welcome-3f7d58)](CONTRIBUTING.md)
![No build step](https://img.shields.io/badge/build_step-none-1b4152)
![No trackers](https://img.shields.io/badge/trackers-none-1b4152)

[Build with your Claude](#build-with-your-claude) · [Play](https://libretide.online) · [What you can do](#what-you-can-do) · [Run it](#run-it-on-your-machine) · [Make it yours](#make-it-yours) · [Support](#support)

</div>

![A turtle ship breathes fire on a frigate](assets/shots/dragon.webp)

The name joins *libre*, free, and *tide*. Pirates sailed to be free of kings and owners. This game belongs to whoever plays it: the code is open, anyone may run a server, and anyone may change what the game is.

| | |
|---|---|
| ![Two ships side by side with guns firing](assets/shots/battle.webp) | ![A sea serpent rises beside a galleon](assets/shots/storm.webp) |
| ![The crew at work on deck](assets/shots/deck.webp) | ![A ship moored at an island harbour](assets/shots/port.webp) |
| ![Fish and a ray under clear water](assets/shots/reef.webp) | ![The first screen of the game](assets/shots/home.webp) |

Every picture here was taken in the game.

## Build with your Claude

People everywhere are making games with Claude, each one alone. This is one game for all of us: the sea, the ships, the crew and the multiplayer are here already, so your idea starts from there. It was built with Claude Opus 5.6. Any other agent works too, and so do your own hands.

```bash
gh repo fork oussasz/libretide --clone && cd libretide
npm install --prefix server
claude "Read AGENTS.md, then add a Viking longship players can buy. Test it, show it to me, and open a pull request."
```

Change the last line to your own idea: a sea monster, a frozen map, a tavern, a mode nobody has played. Then:

1. Play it with `npm start`, and send the pull request with a picture or a short clip.
2. We play it and answer. When it works, it goes live at [libretide.online](https://libretide.online) for everyone.
3. Your name and picture appear in the game, and ships at sea carry your name.

No idea yet? Ask your Claude: *"Read AGENTS.md and play with the code. What would make this game more fun?"*

## What you can do

- **Play alone.** The whole story in your own browser. Esc stops the sea. Let friends in later if you like.
- **Open a server.** Give it a name, a real country's flag and room for up to 20 captains. Keep it public or share it with a code.
- **Sail a real ship.** Wind, waves, storms, broadsides, boarding. Fit her out slot by slot, paint her, and fly a flag you drew yourself.
- **Go ashore.** Run, climb and swim. Claim an island, gather wood and stone, and build a harbour, houses, a farm, a storehouse and a cannon tower.
- **Fight for the map.** 23 ports, three powers, wars, races, treasure ships, monsters.
- **Keep what you win.** Play as a guest, or make an account with a name and a password. No email is asked for.

It needs a computer with a keyboard and a mouse. Phones get a page that says so.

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

On foot: W A S D and the mouse, Shift to run, Space to jump and climb, E to cut, mine, build or go aboard, G to plant your flag, B to choose a building, R to turn it, T for the island.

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

The game runs the same rules in two places. On a server, `server/` keeps the world and every browser only sends what its captain wants to do. When you play alone, or open your own sea to friends, the browser of whoever opened the world does the same job.

| Path | What is in it |
|---|---|
| `src/core.js` | Maths, map, islands, weather, waves |
| `src/data.js` | Ships, parts, prices, portraits: start here to change the balance |
| `src/sim.js` | All the rules of the sea: sailing, guns, AI, wars, trade, story |
| `src/land.js`, `src/realm.js` | Going ashore: the ground, walking and climbing, buildings; who owns an island and what it holds |
| `src/wire.js` | What travels between server and browser |
| `src/net.js` | Local, direct and server sessions |
| `src/start.js` | Sends phones to a "made for computers" page, everyone else to the game |
| `src/main.js` | Start-up, input, game loop |
| `src/home.js`, `src/harbour.js` | First screen; accounts and the server list |
| `src/about.js`, `src/config.js` | Make it yours, support, sharing; every outside link of the game |
| `src/ashore.js` | Keys, building and the island panel while you are on foot |
| `src/ui.js`, `src/chart.js`, `src/minimap.js`, `style.css` | HUD, port, workshop, chart, mini map |
| `src/text.js`, `src/news.js` | Every line of dialogue and message; the news on the first screen |
| `src/gfx/` | Three.js: sea, ships, crew, islands, effects |
| `server/` | Accounts, server list, rooms, saves, the list of contributors |
| `lab.html` | A scene for looking at graphics without playing |
| `tools/bots.mjs` | Fills servers with captains, to measure load |
| `test/` | Tests, including the ones that guard the project's rules |

## Make it yours

There is no list of allowed ideas. A ship, a weapon or a beast is a fine start, but so is a whole new game on the same sea. None of these exist yet:

- **New ways to play:** two fleets and one winner, a league of races, a hunt in the fog, a game with no fighting at all.
- **More life on land:** people who live in your village, crossed swords, a tavern.
- **New maps:** a frozen sea, a river through the jungle, a city on the water, a whole other world.
- **Whatever nobody has thought of.** If it would be fun, it can be here.

Small things need no question first. For big ones, open an issue so others can join you. Then read [CONTRIBUTING.md](CONTRIBUTING.md) and send a pull request. Working with Claude, Copilot, Cursor or another agent is welcome: they read [AGENTS.md](AGENTS.md), and so should you.

No code? Draw a chart, write a story line, record a sound, test a server with friends, or tell us what felt wrong.

### The people who build it

[![Everybody who built Libretide](https://play.libretide.online/api/makers.svg)](https://libretide.online)

The list fills itself from GitHub. With your first change your picture appears here and inside the game, and ships in the game begin to carry your name.

## Support

No ad networks, no trackers, and nothing you can pay for makes a ship stronger. What helps:

- **Bring a friend.** Send them https://libretide.online. An empty sea is a sad sea.
- **Star the project**, so others find it.
- **Build something**, however small.
- **[A coin for the server](https://ko-fi.com/oussasz)**, there or from the Support button in the game. It pays for the game server first, then for a bigger one. Leave your name and the game thanks you by itself.
- **Sponsor a harbour.** Your banner hangs at every port and your name stands on the first screen. No pop-ups, and nobody is followed.

## Licence

The code is [AGPL-3.0-or-later](LICENSE): use it, change it, run it, and share your changes with the people who play on your copy. Pictures, sounds, voices, the name and the emblem have their own short terms in [ASSETS.md](ASSETS.md).
