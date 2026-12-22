#!/usr/bin/env bash
# Packs a bootstrapped compiler and its compiled standard library, so that a program can be built without Bazel.
#
# Usage: bundle.sh RATTLE_CHECKOUT OUTPUT_FOLDER
# Expects build/rattle, and the libraries built by `bazel build --output_groups=code //library/...`.
set -euo pipefail

source_root=$(realpath "$1")
output=$2
rattle=$source_root/rattle

mkdir -p "$output/library" "$output/licenses"
install -m 755 "$rattle/build/rattle" "$output/rattle"
git -C "$source_root" rev-parse HEAD > "$output/RATTLE_COMMIT"

for crate in core os access heap global alloc std; do
  mkdir -p "$output/library/$crate"
  # Some of the outputs are links to others, so this copies what they lead to.
  find "$rattle/bazel-bin/library/$crate/" -maxdepth 1 -name "$crate.*" ! -name '*.params' \
    -exec cp -L -t "$output/library/$crate" {} +
  test -s "$output/library/$crate/$crate.rti"
done

# The compiler links AnTT, musl, libunwind and mimalloc, and the library has ported code: keep every notice.
cd "$source_root"
git ls-files -z |
  grep -zE '(^|/)(LICENSE|NOTICE|COPYING|COPYRIGHT|UNLICENSE)[^/]*$' |
  grep -zE '^(LICENSE|NOTICE|antt/|rattle/)' |
  xargs -0 -I{} install -D -m 644 {} "$output/licenses/{}"
