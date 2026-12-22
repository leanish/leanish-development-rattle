#!/usr/bin/env bash
# Runs one part of Rattle's bootstrap.sh, so that each fits in one CI job's six hours. Stage 2 is already the whole
# compiler and stage 3 a faster build of it. Stages 4 and 5 only optimize further, so they're left out.
#
# Usage: stage.sh RATTLE_CHECKOUT 1|2|3
set -euo pipefail

cd "$1/rattle"
source bootstrap/steps.sh
export ANTT_CACHE_DIR=$PWD/build/stage1/antt-cache

case $2 in
  1)
    rm -rf build/stage{1..3} build/rattle
    mkdir -p build/stage{1..3}
    build_antt
    generate_sources
    bootstrap/mounts/generate.sh
    compile_with_antt build/stage1/bootstrap
    ;;
  2)
    compile_with_prover build/stage1/bootstrap build/stage2
    build_image
    link build/stage1/bootstrap build/stage2 rattle --image "$image"
    ;;
  3)
    optimize build/stage2/rattle build/stage3
    link build/stage2/rattle build/stage3 rattle --image "$image"
    install build/stage3/rattle build/rattle
    sha256sum build/rattle
    ;;
  *)
    echo "unknown stage $2" >&2
    exit 64
    ;;
esac
