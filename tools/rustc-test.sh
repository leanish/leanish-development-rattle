#!/usr/bin/env bash
# Runs the crates' tests with rustc in Docker (a development aid; see rustc-workspace.sh).
# Usage: tools/rustc-test.sh [cargo test arguments, such as -p data]
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
"$root/tools/rustc-workspace.sh"
exec docker run --rm \
  -v "$root/build/rustc:/work" -v "$root/tests:/tests:ro" \
  -w /work -e CARGO_TERM_COLOR=never -e CARGO_NET_OFFLINE=true \
  rust:1-slim-bookworm cargo test --quiet "$@"
