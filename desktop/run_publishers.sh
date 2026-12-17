#!/bin/bash
# Runs the t3+ feed publishers once (launchd calls this every 2 minutes).
# They read T3's database read-only and issue a 5-minute read-only T3 session.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export T3_HOME="${T3_HOME:-$HOME/.t3}"
export T3PLUS_FEED_DIR="${T3PLUS_FEED_DIR:-$ROOT/desktop/feeds}"
export T3_CLI="${T3_CLI:-$HOME/.local/bin/t3}"
# Daily buckets follow this Mac's time zone unless T3PLUS_TIME_ZONE says otherwise.
export T3PLUS_TIME_ZONE="${T3PLUS_TIME_ZONE:-$(readlink /etc/localtime | sed 's#.*/zoneinfo/##')}"
export PATH=/opt/homebrew/bin:/usr/bin:/bin
mkdir -p "$T3PLUS_FEED_DIR"
cd "$ROOT/server"
exec /opt/homebrew/bin/uv run --quiet --no-project --with websockets -- python publish_all.py
