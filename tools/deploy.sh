#!/usr/bin/env bash
# Puts the last commit on the game server.   LIBRETIDE_HOST=user@machine tools/deploy.sh
# Vercel publishes the page by itself on every push to main. The game server is updated by this script only:
# run it after every push that touches src/ or server/, so that both sides follow the same rules.
set -euo pipefail
: "${LIBRETIDE_HOST:?say where: LIBRETIDE_HOST=user@machine tools/deploy.sh}"
cd "$(dirname "$0")/.."
git archive --format=tar HEAD | ssh "$LIBRETIDE_HOST" 'set -e
  D=/opt/libretide; sudo rm -rf $D/next; sudo mkdir -p $D/next; sudo tar -x -C $D/next
  sudo docker exec libretide node server/backup.js || true
  sudo rm -rf $D/last; [ ! -d $D/app ] || sudo mv $D/app $D/last; sudo mv $D/next $D/app; cd $D/app
  X=""; [ ! -f $D/vps.yml ] || X="-f $D/vps.yml"
  sudo docker compose --env-file $D/.env -f server/compose.yml $X up -d --build 2>&1 | tail -3
  for i in $(seq 20); do [ "$(sudo docker inspect -f "{{.State.Health.Status}}" libretide)" = healthy ] && { echo healthy; exit 0; }; sleep 2; done
  echo "not healthy"; sudo docker logs --tail 20 libretide; exit 1'
