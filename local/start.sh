#!/bin/bash
# Runs a program of this repository on a Mac: start.sh NAME ARGUMENTS...
#
# Rattle only compiles for Linux on x86-64, so the program runs in a container, without a network. What it wants to run
# (git, gh, npm, the coding agents...) runs on the Mac itself, started by helper.mjs. It works on the same files at the
# same paths, but only under the home and the temporary folders.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd -P)
name=${1:?usage: start.sh NAME ARGUMENTS...}
shift

crate=${name//-/_}
program=
# What a release has, and what tools/rattle.sh builds.
for candidate in "programs/$name" "build/${crate}_cli" "build/$crate"; do
  if [ -f "$here/../$candidate" ]; then
    program=$(cd "$here/.." && pwd -P)/$candidate
    break
  fi
done
[ -n "$program" ] || { echo "start.sh: there's no $name program; install a release or build it with tools/rattle.sh" >&2; exit 78; }
command -v node > /dev/null || { echo "start.sh: Node.js 24 or later is needed" >&2; exit 69; }
command -v docker > /dev/null || { echo "start.sh: Docker is needed, since these programs are compiled for Linux; install Docker Desktop" >&2; exit 69; }
docker info > /dev/null 2>&1 || { echo "start.sh: Docker isn't running; open Docker Desktop and try again" >&2; exit 69; }

# Named by what it's made of, so a new Dockerfile makes a new image.
image=leanish-local:$(shasum -a 256 "$here/Dockerfile" | cut -c1-12)
docker image inspect "$image" > /dev/null 2>&1 ||
  docker build --quiet --platform linux/amd64 -t "$image" - < "$here/Dockerfile" > /dev/null ||
  { echo "start.sh: the container's image can't be built" >&2; exit 69; }

exec node "$here/helper.mjs" "$image" "$program" "$@"
