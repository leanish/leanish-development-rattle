#!/usr/bin/env bash
# Downloads a program that toolchain/PROGRAMS pins, and prints where it is.
#
# Usage: tools/program.sh NAME FOLDER    NAME is supply-chain, bump-it, secure-it or setup
set -euo pipefail

file="$1-x86_64-linux"
folder=$2
pins="$(cd "$(dirname "$0")/.." && pwd)/toolchain/PROGRAMS"
tag=$(awk '$1 == "tag" { print $2 }' "$pins")
sha256=$(awk -v file="$file" '$2 == file { print $1 }' "$pins")
[ -n "$tag" ] && [ -n "$sha256" ] || { echo "toolchain/PROGRAMS doesn't pin $file" >&2; exit 1; }

mkdir -p "$folder"
curl -fsSL --retry 3 -o "$folder/$file" "https://github.com/leanish/leanish-development-rattle/releases/download/$tag/$file"
echo "$sha256  $folder/$file" | shasum -a 256 --check --quiet >&2 || { rm -f "$folder/$file"; exit 1; }
chmod +x "$folder/$file"
echo "$folder/$file"
