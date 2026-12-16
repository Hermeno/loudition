#!/bin/sh
# Testa a página num Chrome sem janela, com câmera falsa.
# Uso: sh teste/correr.sh          testa a pasta public, servida numa porta local
#      sh teste/correr.sh <url>    testa um endereço no ar
# shortcut: caminho do Chrome só para macOS; trocar se o teste correr noutro sistema.
set -e
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
URL="${1:-http://127.0.0.1:8791/}"
SRV=""
if [ -z "$1" ]; then
  python3 -m http.server 8791 --bind 127.0.0.1 -d "$RAIZ/public" >/dev/null 2>&1 &
  SRV=$!
fi
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port=9333 \
  --user-data-dir="$TMP/perfil" --use-fake-device-for-media-stream --use-fake-ui-for-media-stream \
  --no-first-run about:blank >/dev/null 2>&1 &
CHR=$!
trap 'kill $CHR $SRV 2>/dev/null' EXIT
sleep 4
node "$RAIZ/teste/camera.mjs" "$TMP" "$URL"
echo "Capturas em $TMP"
