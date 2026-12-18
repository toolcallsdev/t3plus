#!/bin/bash
# Builds the t3+ custom frontend for the T3 Code desktop app you have installed.
#
# T3 Code's custom frontends are full builds of its web app, so this gets T3 Code's
# source at the same version as your app, applies desktop/t3code-frontend.patch,
# copies t3+ in and builds. Then choose View -> Use Custom Frontend... and pick the
# folder it prints.
#
#   desktop/build-frontend.sh            # matches your installed T3 Code
#   desktop/build-frontend.sh latest     # newest T3 Code release instead
#   desktop/build-frontend.sh 0.1.17-nightly.20261216.6303
#
# T3CODE_DIR   where the T3 Code checkout lives (default ~/.t3plus/t3code)
# Needs git, Node and Vite+ (`vp`): https://github.com/pingdotgg/t3code
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PATCH="$ROOT/desktop/t3code-frontend.patch"
DIR="${T3CODE_DIR:-$HOME/.t3plus/t3code}"
REPO=https://github.com/pingdotgg/t3code.git

installed_version() {
  local best="" v app
  for app in /Applications/T3\ Code*.app "$HOME"/Applications/T3\ Code*.app; do
    [ -f "$app/Contents/Info.plist" ] || continue
    v=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist" 2>/dev/null) || continue
    best=$(printf '%s\n%s\n' "$best" "$v" | sed '/^$/d' | sort -V | tail -1)
  done
  echo "$best"
}

WANT="${1:-installed}"
if [ "$WANT" = installed ]; then
  WANT=$(installed_version)
  [ -n "$WANT" ] || { echo "No T3 Code app found in /Applications. Pass a version or 'latest'." >&2; exit 1; }
  echo "Installed T3 Code: $WANT"
fi

if [ ! -d "$DIR/.git" ]; then
  mkdir -p "$(dirname "$DIR")"
  git clone --filter=blob:none --no-checkout "$REPO" "$DIR"
fi
cd "$DIR"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "$DIR has uncommitted changes. Commit or stash them first." >&2; exit 1
fi
git fetch --quiet --tags "$REPO"
if [ "$WANT" = latest ]; then
  TAG=$(git tag -l 'v*' --sort=-v:refname | head -1)
else
  TAG="v${WANT#v}"
fi
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null || {
  echo "T3 Code has no release tag $TAG (a local or preview build?). Try 'latest'." >&2; exit 1; }

echo "Building against $TAG"
git checkout --quiet -B t3plus-frontend "$TAG"
git apply --3way "$PATCH"
git -c user.name=t3plus -c user.email=t3plus@localhost commit --quiet --no-verify -m "t3+ custom frontend"
[ -d "$ROOT/node_modules" ] || (cd "$ROOT" && npm install)
T3CODE_DIR="$DIR" "$ROOT/desktop/sync-to-t3code.sh"
vp install
cd apps/web
T3CODE_WEB_SOURCEMAP=false ../../node_modules/.bin/vp build
echo
echo "Done. In T3 Code choose View -> Use Custom Frontend... and pick:"
echo "  $DIR/apps/web/dist"
