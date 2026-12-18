#!/bin/bash
# Builds t3+ and copies it into the T3 Code fork's custom frontend (public/t3plus/).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# The T3 Code checkout whose custom frontend loads t3+ (default: next to this repo).
DEST="${T3CODE_DIR:-$ROOT/../t3code}/apps/web/public/t3plus"
cd "$ROOT"
npm run build
mkdir -p "$DEST"
cp dist/content.js dist/content.css desktop/loader.js "$DEST/"
rsync -a --delete dist/assets/ "$DEST/assets/"
cp LICENSE "$DEST/LICENSE.txt"
echo "t3+ copied to $DEST"
