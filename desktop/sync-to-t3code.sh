#!/bin/bash
# Builds t3+ and copies it into the T3 Code fork's custom frontend (public/t3plus/).
set -euo pipefail
ROOT=/Users/ak/Projects/t3plus
DEST=/Users/ak/Projects/t3code/apps/web/public/t3plus
cd "$ROOT"
npm run build
mkdir -p "$DEST"
cp dist/content.js dist/content.css "$DEST/"
rsync -a --delete dist/assets/ "$DEST/assets/"
cp LICENSE "$DEST/LICENSE.txt"
echo "t3+ copied to $DEST"
