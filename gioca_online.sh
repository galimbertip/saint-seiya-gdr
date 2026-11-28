#!/usr/bin/env bash
# Saint Seiya: Sacro Imperio - gioca da qualsiasi browser.
# Avvia il server del gioco e un Cloudflare Quick Tunnel (gratis, senza dominio, non tocca
# Tailscale Funnel né le altre app). Stampa il link pubblico; Ctrl+C chiude tutto.
#
# Uso:   ./gioca_online.sh            (porta locale 8010)
#        PORTA=8020 ./gioca_online.sh
#
# Nota: il link https://....trycloudflare.com cambia a ogni avvio ed è PUBBLICO:
# chiunque lo conosca può aprire il gioco (e creare personaggi nel database).
set -euo pipefail

PORTA="${PORTA:-8010}"
CARTELLA="$(cd "$(dirname "$0")" && pwd)"
LOG_SERVER="$CARTELLA/logs/server_online.log"
LOG_TUNNEL="$CARTELLA/logs/tunnel_online.log"
mkdir -p "$CARTELLA/logs"

# Python: quello del venv del progetto se c'è, altrimenti quello di sistema
if [ -x "$CARTELLA/venv/bin/python" ]; then PY="$CARTELLA/venv/bin/python"; else PY="python3"; fi

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "Manca cloudflared. Installalo una volta con:"
  echo "  wget https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb"
  echo "  sudo dpkg -i cloudflared-linux-amd64.deb"
  exit 1
fi
if ss -ltn 2>/dev/null | grep -qE "[:.]${PORTA}\b"; then
  echo "La porta $PORTA è già in uso. Scegline un'altra:  PORTA=8020 $0"
  exit 1
fi

PID_SERVER=""; PID_TUNNEL=""
chiudi() {
  echo; echo "Chiudo server e tunnel..."
  [ -n "$PID_TUNNEL" ] && kill "$PID_TUNNEL" 2>/dev/null || true
  [ -n "$PID_SERVER" ] && kill "$PID_SERVER" 2>/dev/null || true
  wait 2>/dev/null || true
  echo "Fatto."
}
trap chiudi EXIT INT TERM

echo "Avvio il server del gioco sulla porta $PORTA (log: logs/server_online.log)..."
cd "$CARTELLA"
"$PY" -m uvicorn api.main:app --host 127.0.0.1 --port "$PORTA" >"$LOG_SERVER" 2>&1 &
PID_SERVER=$!
for _ in $(seq 1 60); do
  if curl -s "http://127.0.0.1:$PORTA/" | grep -q '"status"'; then break; fi
  if ! kill -0 "$PID_SERVER" 2>/dev/null; then
    echo "Il server non è partito. Ultime righe del log:"; tail -20 "$LOG_SERVER"; exit 1
  fi
  sleep 1
done
curl -s "http://127.0.0.1:$PORTA/" | grep -q '"status"' || { echo "Il server non risponde dopo 60 s."; tail -20 "$LOG_SERVER"; exit 1; }

echo "Apro il tunnel Cloudflare (log: logs/tunnel_online.log)..."
cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:$PORTA" >"$LOG_TUNNEL" 2>&1 &
PID_TUNNEL=$!
URL=""
for _ in $(seq 1 45); do
  URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG_TUNNEL" | head -1 || true)"
  [ -n "$URL" ] && break
  if ! kill -0 "$PID_TUNNEL" 2>/dev/null; then
    echo "Il tunnel non è partito. Ultime righe del log:"; tail -20 "$LOG_TUNNEL"; exit 1
  fi
  sleep 1
done
[ -n "$URL" ] || { echo "Nessun indirizzo dal tunnel dopo 45 s."; tail -20 "$LOG_TUNNEL"; exit 1; }

echo
echo "=============================================================="
echo " Avventura:       $URL/avventura/"
echo " Nuova partita:   $URL/avventura/?nuovo"
echo " Gioco completo:  $URL/app"
echo "=============================================================="
echo " Il link cambia a ogni avvio. Ctrl+C per chiudere tutto."
wait "$PID_SERVER" "$PID_TUNNEL"
