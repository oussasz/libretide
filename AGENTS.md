# For agents, and for people who work with them

This is a live game. `main` is what players get. Read this before you change anything; it is short on purpose. `npm test` checks the rules marked **[test]**.

## Commands

```bash
npm install --prefix server   # once
npm start                     # page and server on http://localhost:8787
npm test                      # must pass before every commit
node tools/bots.mjs http://localhost:8787 20 30   # load; start the server with LIMITS=0 first
```

Look at your change in a real browser, not only in the tests. Two players: `/?pid=a&name=Ana` and `/?pid=b&name=Ben`.

## Rules that may not be broken

1. **The rules of the sea run without a browser.** `core.js`, `data.js`, `sim.js`, `wire.js`, `text.js` and `flags.js` never touch `document`, `window`, `localStorage` or Three.js. The server runs them. **[test]**
2. **Never trust a client.** A browser says what its captain wants (`turn`, `sail`, `fire`, a command), never what happened. Every new command in `Sim.cmd` checks types, ranges, price, distance and permission. Look names up with `Object.hasOwn`.
3. **Escape what people type.** Names, chat and server descriptions go through `esc()` before they reach `innerHTML`.
4. **Old saves must open.** Worlds live for months. Give every new field a default where it is read (`r.field ??= 0`), never reorder or remove entries in the lists in `data.js` (saves hold their positions), and add new database columns to the list in `server/db.js`.
5. **Changed what travels? Raise `PROTO`** in `src/wire.js`, so old pages are told to reload.
6. **No build step, no new packages.** The page is plain JavaScript modules; the server uses `ws` and Node itself. **[test]**
7. **Nothing from other sites.** No analytics, ad networks, web fonts, CDNs or trackers. Sponsors live in `src/sponsors.js`, are marked as sponsors, and never cover the sea. **[test]**
8. **Never ask for more than a name and a password.** No email, no phone, no location. Log no addresses, tokens or chat.
9. **Fair for everyone.** Nothing that makes a captain stronger can be bought with money. Paint, flags and portraits change looks only.
10. **Nobody comes aboard without the captain's yes.** The same goes for duels and invitations.
11. **Realistic, not cartoonish.** Weathered wood, real light, real people. Everything players read or hear is in simple English. **[test: script]**
12. **It must stay light.** 60 frames a second on an ordinary laptop, no picture over 1 MB. **[test: size]** The server must stay under one core with 100 captains: measure with `tools/bots.mjs` if you touch `sim.js`, `wire.js` or `server/`.

## Ask a maintainer first

Open an issue before you change: the licence, `AGENTS.md`, accounts and passwords, limits in `server/index.js`, the save format, the story, or how the game is deployed.

## Never

- Weaken or delete a test to make it pass.
- Commit secrets, `server/data`, or anything under `.env*`.
- Reformat files you are not changing. The style is dense; follow it and keep the diff small.
- Mix two changes in one pull request.
- Claim something works that you did not run. Say what you checked and what you did not.

## Where things go

| You want to | Look at |
|---|---|
| change balance, prices, parts | `src/data.js` |
| add a rule, enemy or event | `src/sim.js`, then a test in `test/` |
| add a sentence | `src/text.js` |
| tell players about it | the top of `src/news.js` |
| change the look of something | `src/gfx/`, and check it in `lab.html` (`?cls=7&h=34` a ship, `?crew` the people) |
| add a ship, a part or a coat of paint | append it in `src/data.js` and `src/text.js`, build it in `src/gfx/odd.js`; its shop picture is taken from the model by `src/gfx/shots.js` |
| change where people walk on deck | `src/gfx/deck.js`: everything solid on deck must be in its map |
| change flags captains draw | `src/banner.js`: append only, saved flags hold positions |
| add a new mode, a new map, or something that is not here yet | go ahead: open an issue, build it in its own file where you can, and keep the rules above |
| change support, sharing, or any outside link | `src/config.js`, `src/about.js`; icons in `src/logos.js` |
| add a sponsor, or change how coins are thanked | `src/sponsors.js`, `server/friends.js` |
| change the first screen or server list | `src/home.js`, `src/harbour.js` |
