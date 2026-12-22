#!/usr/bin/env bash
# Builds a bin crate with rustc in Docker and runs it (a development aid; see rustc-workspace.sh).
# Usage: tools/rustc-run.sh <crate> [arguments]
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
crate="$1"
shift
"$root/tools/rustc-workspace.sh"
docker run --rm -v "$root/build/rustc:/work" -w /work -e CARGO_NET_OFFLINE=true \
  rust:1-slim-bookworm cargo build --quiet --release -p "$crate" >&2
exec docker run --rm -i -v "$root/build/rustc:/work" -w /work \
  rust:1-slim-bookworm "/work/target/release/$crate" "$@"
