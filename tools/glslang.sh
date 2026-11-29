#!/usr/bin/env bash
# Fetches glslang, the Khronos reference GLSL compiler, into web/node_modules/.cache/glslang, where
# web/test/glsl.test.ts looks for it. The release is pinned; rerun after a fresh install.
set -euo pipefail
VERSION=16.6.0
DIR="$(cd "$(dirname "$0")/.." && pwd)/web/node_modules/.cache/glslang"
if [ -x "$DIR/bin/glslang" ] && "$DIR/bin/glslang" --version | grep -q "$VERSION"; then
  echo "glslang $VERSION is at $DIR/bin/glslang"
  exit 0
fi
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fsSL -o "$TMP/g.tgz" \
  "https://github.com/KhronosGroup/glslang/releases/download/$VERSION/glslang-$VERSION-linux-x86_64-release.tar.gz"
mkdir -p "$TMP/x"
tar -xzf "$TMP/g.tgz" -C "$TMP/x"
rm -rf "$DIR"
mkdir -p "$DIR/bin"
cp "$TMP/x/bin/glslang" "$DIR/bin/glslang"
"$DIR/bin/glslang" --version | head -1
echo "glslang $VERSION is at $DIR/bin/glslang"
