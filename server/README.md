# The game server

One small Node program. It serves the page, keeps the accounts and runs every sea. Everything it knows is in one SQLite file.

## Run it

On your own machine: `npm start` from the top of the repository, then http://localhost:8787.

On a server with Docker:

```bash
docker compose -f server/compose.yml up -d --build
```

It listens on `127.0.0.1:8787` only. Put a web server with HTTPS in front of it. With [Caddy](https://caddyserver.com) this is all you need, certificates and WebSockets included:

```
play.example.org {
	encode zstd gzip
	reverse_proxy 127.0.0.1:8787
}
```

People can now play at that address. If you serve the page from somewhere else, tell both sides: put your page's host in `SERVERS` in `src/config.js`, and start the server with `ORIGINS=https://your-page.example.org`.

## Settings

| Variable | Default | What it does |
|---|---|---|
| `PORT`, `HOST` | `8787`, `127.0.0.1` | where it listens (the container uses `0.0.0.0`) |
| `DATA` | `server/data` | the folder with `harbour.db` |
| `ORIGINS` | none | other sites whose pages may use this server, with commas between them |
| `TRUST_PROXY` | off | `1` when a proxy you control stands in front. Never without one: anyone could then invent their address |
| `MAX_CAPTAINS` | `60` (`200` in the compose file) | captains on the whole machine. The next one is told the harbour is busy |
| `MAX_PER_IP` | `12` | captains from one address |
| `MAX_SEAS` | `3` | servers one account may own |
| `IDLE_MS` | 20 minutes | a captain who touches nothing for this long is sent to port. A sea nobody sails is saved and put to sleep after 20 seconds |
| `GITHUB_REPO` | none (`oussasz/black-tide` in the compose file) | `owner/name`. The server reads that project's contributors from GitHub every three hours and shows them in the game. Players' browsers never talk to GitHub |
| `KOFI_TOKEN` | none | the verification token from Ko-fi's webhook page. Point that page at `https://your-server/api/kofi`, and whoever sends a coin with a public name is thanked in the game by itself. Only that name, the sum and the day are kept. `tools/kofi-token.sh` puts the token in place without showing it |
| `FUND_GOAL`, `FUND_CURRENCY` | none, `USD` | what the server needs each month, and the currency of your Ko-fi page. Players see a bar fill up, never the sums |
| `HOUSE` | on | `0` leaves out the three seas that belong to everyone |
| `LIMITS` | on | `0` turns the rate limits off, for tests only |

## Look after it

- **Is it alive?** `GET /api/health` answers with the number of captains and open seas.
- **Update.** `git pull`, then the same `docker compose` command, or `LIBRETIDE_HOST=user@machine tools/deploy.sh` from your own computer (it expects the game in `/opt/libretide/app` and settings in `/opt/libretide/.env`). The server saves every sea before it stops; open pages reconnect by themselves within seconds.
- **Back up.** `docker exec libretide node server/backup.js` writes a checked copy to `/data/backup`, one for each day of the week. Run it from cron every night, and copy that folder to another machine now and then.
- **Go back to a copy.** Stop the container, put the copy in place of `harbour.db`, delete `harbour.db-wal` and `harbour.db-shm`, start it again.
- **Size.** Sixty captains in three seas used about 15% of one core, 100 MB of memory and 16 KB a second each. Measure your own machine with `node tools/bots.mjs`.

## What it keeps about people

Name, looks, flag, favourites, fame, and a password hashed with scrypt. No email. Addresses are held in memory for the rate limits and never written down. An account can be deleted from the game.
