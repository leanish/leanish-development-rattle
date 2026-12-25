#!/usr/bin/env bash
# Releases the programs that toolchain/PROGRAMS pins as vVERSION, from the main branch: tools/release.sh VERSION
#
# Releases of this repository have to be immutable, a setting of the repository, or `setup` refuses them.
set -euo pipefail

cd "$(dirname "$0")/.."
version=$1
repository=leanish/leanish-development-rattle
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "usage: tools/release.sh X.Y.Z" >&2; exit 64; }

git fetch --quiet origin main
[ -z "$(git status --porcelain)" ] && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] ||
  { echo "release main as it is on GitHub, with nothing else in the folder" >&2; exit 1; }
[ "$(gh api "repos/$repository/immutable-releases" --jq .enabled)" = true ] ||
  { echo "turn on immutable releases in the repository's settings first" >&2; exit 1; }

# The programs have to be of the sources that the release has.
programs=$(awk '$1 == "tag" { print $2 }' toolchain/PROGRAMS)
built=$(gh api "repos/$repository/commits/$programs" --jq .sha)
git diff --quiet "$built" HEAD -- crates toolchain MODULE.bazel .bazelrc .bazelversion ':!toolchain/PROGRAMS' ||
  { echo "the sources changed since $programs: publish the programs again and pin them" >&2; exit 1; }

folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
for name in bump-it secure-it setup supply-chain; do
  tools/program.sh "$name" "$folder" > /dev/null
done

# It can't change once it's published, so it's a draft until it has everything.
gh release create "v$version" "$folder"/* --repo "$repository" --target "$(git rev-parse HEAD)" --draft --title "v$version" \
  --notes "The programs of [$programs](https://github.com/$repository/releases/tag/$programs), whose proofs and tests passed in CI."
gh release edit "v$version" --repo "$repository" --draft=false --latest
gh release view "v$version" --repo "$repository" --json tagName,isImmutable,targetCommitish
