#!/usr/bin/env bash
# Checks a crate with Rattle in a container, so it also works on a Mac.
#
# Usage: tools/rattle.sh prove CRATE [--only PREFIX]   a trial of its proofs; only the Bazel build gives a verdict
#        tools/rattle.sh test CRATE                    runs its tests, with no proofs
#        tools/rattle.sh build CRATE                   builds a program into build/, with no proofs
#
# .toolchain (or $RATTLE_HOME) has to hold, unpacked: `rattle-toolchain` from this repository's prerelease, `kit` from
# the proving-kit workflow's artifact, and `source`, a checkout of Rattle at toolchain/RATTLE_COMMIT.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
home="$(realpath "${RATTLE_HOME:-$root/.toolchain}")"
what=$1
crate=$2
shift 2
case $what in prove | test | build) ;; *) echo "unknown command $what" >&2; exit 64 ;; esac

mkdir -p "$home/state" "$root/build"
source_root="$(realpath "$home/source")/rattle"
# The first run builds the image it runs in.
docker image inspect leanish-rattle:local > /dev/null 2>&1 || docker build --quiet --platform linux/amd64 -t leanish-rattle:local "$root/tools/rattle" > /dev/null
exec docker run --rm --platform linux/amd64 --network none \
  -v "$(realpath "$home/rattle-toolchain"):/bundle:ro" -v "$(realpath "$home/kit"):/kit:ro" -v "$home/state:/state" \
  -v "$source_root/bazel/harness:/harness:ro" -v "$source_root/bazel/run_tests.sh:/run_tests.sh:ro" \
  -v "$root:/repo:ro" -v "$root/build:/build" leanish-rattle:local bash "/repo/tools/rattle/$what.sh" "$crate" "$@"
