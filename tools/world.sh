#!/bin/sh
# Regenera la montaña completa en assets/world (alrededor de un minuto). Uso: tools/world.sh [carpeta-cache]
set -e
C=${1:-.cache/world}
cd "$(dirname "$0")/.."
node tools/gen-base.mjs "$C" && node tools/gen-snow.mjs "$C" && node tools/gen-features.mjs "$C" && node tools/gen-sierra.mjs "$C"
