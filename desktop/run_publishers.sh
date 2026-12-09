#!/bin/bash
# Runs the t3+ feed publishers once (launchd calls this every 2 minutes).
# They read T3's database read-only and issue a 5-minute read-only T3 session.
set -euo pipefail
ROOT=/Users/ak/Projects/t3plus
export T3_HOME=/Users/ak/.t3
export T3PLUS_FEED_DIR="$ROOT/desktop/feeds"
export T3_CLI=/Users/ak/.local/bin/t3
export T3PLUS_TIME_ZONE=America/Chicago
export PATH=/opt/homebrew/bin:/usr/bin:/bin
mkdir -p "$T3PLUS_FEED_DIR"
cd "$ROOT/server"
exec /opt/homebrew/bin/uv run --quiet --no-project --with websockets -- python publish_all.py
