#!/usr/bin/env bash
# Runs one stage of Rattle's bootstrap.sh, so that each fits in one CI job's six hours. Together they're the same
# bootstrap: the compiler is stage 5's, which has to be equal to stage 4's.
#
# Usage: stage.sh RATTLE_CHECKOUT 1|2|3|4|5
set -euo pipefail

cd "$1/rattle"
source bootstrap/steps.sh
export ANTT_CACHE_DIR=$PWD/build/stage1/antt-cache

case $2 in
  1)
    rm -rf build/stage{1..5} build/rattle
    mkdir -p build/stage{1..5}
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
    # Good enough to work with until stage 5 replaces it.
    install build/stage3/rattle build/rattle
    ;;
  4 | 5)
    previous=build/stage$(($2 - 1))/rattle
    optimize "$previous" "build/stage$2" -O3 --profile compiler/cli/rattle/profile.txt
    link "$previous" "build/stage$2" rattle --image "$image"
    if [ "$2" = 5 ]; then
      diff --recursive --brief build/stage4 build/stage5
      install build/stage5/rattle build/rattle
      sha256sum build/rattle
    fi
    ;;
  *)
    echo "unknown stage $2" >&2
    exit 64
    ;;
esac
