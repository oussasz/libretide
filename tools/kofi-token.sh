#!/usr/bin/env bash
# Lets Ko-fi tell the game server about coins.   LIBRETIDE_HOST=user@machine tools/kofi-token.sh
# It asks for the "Verification Token" from https://ko-fi.com/manage/webhooks (under Advanced), which stays hidden while you paste it,
# and writes it to the settings on the server. It is never saved on this computer.
set -euo pipefail
: "${LIBRETIDE_HOST:?say where: LIBRETIDE_HOST=user@machine tools/kofi-token.sh}"
read -rsp 'Paste the Ko-fi verification token, then press Enter (it stays hidden): ' T; echo
T="${T//[[:space:]]/}"; [ -n "$T" ] || { echo 'Nothing arrived. In a terminal, paste with Ctrl+Shift+V or the right mouse button. Nothing was changed.'; exit 1; }
[[ "$T" != http* ]] || { echo 'That is an address, not the token. Nothing was changed.'; exit 1; }
[[ "$T" =~ ^[A-Za-z0-9-]{8,80}$ ]] || { echo "That does not look like a token: ${#T} characters arrived, and only letters, digits and dashes are expected (usually 36). Nothing was changed."; exit 1; }
printf 'KOFI_TOKEN=%s\n' "$T" | ssh "$LIBRETIDE_HOST" 'set -e
  D=${D:-/opt/libretide}; N=$(cat); O=$(sudo grep -v "^KOFI_TOKEN=" $D/.env || true); printf "%s\n%s\n" "$O" "$N" | sudo tee $D/.env.new >/dev/null
  sudo chmod 600 $D/.env.new; sudo mv $D/.env.new $D/.env; [ -z "${DRY:-}" ] || exit 0; cd $D/app
  X=""; [ ! -f $D/vps.yml ] || X="-f $D/vps.yml"
  sudo docker compose --env-file $D/.env -f server/compose.yml $X up -d 2>&1 | tail -1
  for i in $(seq 20); do [ "$(sudo docker inspect -f "{{.State.Health.Status}}" libretide)" = healthy ] && { echo "Done. Now press Send test on the Ko-fi page."; exit 0; }; sleep 2; done
  echo "The server did not come back healthy."; exit 1'
