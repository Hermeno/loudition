#!/bin/sh
# Testa a página num Chrome sem janela, com uma foto de produto a fazer de câmera.
# Uso: sh teste/correr.sh          testa a pasta public, servida numa porta local
#      sh teste/correr.sh <url>    testa um endereço no ar
# Variáveis opcionais:
#   FOTO=<ficheiro.jpg>   a foto que a câmera mostra (sem ela, descarrega uma do Wikimedia Commons)
#   PERFIL=<pasta>        perfil do Chrome a reutilizar, para não descarregar os modelos outra vez
# shortcut: caminho do Chrome só para macOS; trocar se o teste correr noutro sistema.
set -e
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
URL="${1:-http://127.0.0.1:8791/}"
PERFIL="${PERFIL:-$TMP/perfil}"
SRV=""

if [ -z "$FOTO" ]; then
  # Frasco seguro na mão, por Wikimedia Commons, licença CC BY-SA 4.0
  FOTO="$TMP/produto.jpg"
  curl -sf -A "loudition-teste" -o "$FOTO" \
    "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bd/A_hand_holding_a_bottle_of_AnyPrint_tonner.jpg/1280px-A_hand_holding_a_bottle_of_AnyPrint_tonner.jpg"
fi
# Como a webcam de um portátil: imagem larga de 1920x1080, com a foto ao centro.
# O Chrome aceita uma imagem JPEG com a extensão .mjpeg como câmera falsa.
sips -Z 1080 "$FOTO" --out "$TMP/quadro.jpg" >/dev/null
sips --padToHeightWidth 1080 1920 --padColor 3A3A3A "$TMP/quadro.jpg" --out "$TMP/camera.mjpeg" >/dev/null

if [ -z "$1" ]; then
  python3 -m http.server 8791 --bind 127.0.0.1 -d "$RAIZ/public" >/dev/null 2>&1 &
  SRV=$!
fi
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port=9333 \
  --user-data-dir="$PERFIL" --use-fake-device-for-media-stream --use-fake-ui-for-media-stream \
  --use-file-for-fake-video-capture="$TMP/camera.mjpeg" --enable-unsafe-webgpu \
  --no-first-run about:blank >/dev/null 2>&1 &
CHR=$!
trap 'kill $CHR $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -m 1 http://127.0.0.1:9333/json/version >/dev/null && break; sleep 1; done
node "$RAIZ/teste/camera.mjs" "$TMP" "$URL"
echo "Capturas em $TMP"
