#!/usr/bin/env bash
# Copies the crates into build/rustc as a Cargo workspace, so that rustc can type-check them and
# run their tests quickly, without Rattle's toolchain. It's a development aid: only Rattle's own
# build says whether this is a Rattle program.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/build/rustc"
mkdir -p "$out"

members=()
while read -r name kind deps; do
  case "$name" in ""|"#"*) continue ;; esac
  members+=("\"$name\"")
  crate="$out/$name"
  mkdir -p "$crate/src"
  while IFS= read -r file; do
    target="$crate/src/${file%.rt}"
    case "$file" in *.rt) target="$target.rs" ;; *) target="$crate/src/$file" ;; esac
    mkdir -p "$(dirname "$target")"
    # The dialect's attribute is Rattle's own; what's left is meant to be ordinary Rust.
    sed 's/^#!\[dialect(Rust)\]$//' "$root/crates/$name/src/$file" > "$target.new"
    cmp -s "$target.new" "$target" 2>/dev/null && rm "$target.new" || mv "$target.new" "$target"
  done < <(cd "$root/crates/$name/src" && find . -type f | sed 's|^\./||')
  {
    echo "[package]"
    echo "name = \"$name\""
    echo "version = \"0.0.0\""
    echo "edition = \"2024\""
    echo
    echo "[dependencies]"
    for dep in $deps; do echo "$dep = { path = \"../$dep\" }"; done
  } > "$crate/Cargo.toml"
  if [ "$kind" = bin ] && [ ! -f "$crate/src/main.rs" ]; then
    echo "$name is a bin without src/main.rt" >&2
    exit 1
  fi
done < "$root/crates/crates.txt"

{
  echo "[workspace]"
  echo "resolver = \"3\""
  echo "members = [$(IFS=,; echo "${members[*]}")]"
} > "$out/Cargo.toml"
