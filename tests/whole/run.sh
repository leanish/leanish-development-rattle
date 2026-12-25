#!/bin/bash
# Whole runs of a tool over a synthetic repository, with a GitHub of our own (github.mjs) and the real npm, git and agent:
#
#   run.sh new FOLDER REPOSITORY            a world in FOLDER, whose acme/widget is REPOSITORY's current commit
#   run.sh port|original FOLDER TOOL ARGS…  bump-it or secure-it there: this one, or the original at $ORIGINAL
#
# AGENT (claude-code or codex), MODEL and EFFORT say who edits. GitHub is only read, with `gh`'s token.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd -P)
which=$1
mkdir -p "$2"
folder=$(cd "$2" && pwd -P)

if [ "$which" = new ]; then
  git clone --quiet --bare "$3" "$folder/widget.git"
  git -C "$folder/widget.git" symbolic-ref HEAD refs/heads/main
  mkdir "$folder/bin"
  port=$((20000 + RANDOM % 20000))
  echo "http://127.0.0.1:$port" > "$folder/address"
  for program in curl git security; do
    sed -e "s|@GITHUB@|http://127.0.0.1:$port|g" -e "s|@FOLDER@|$folder|g" -e "s|@GIT@|$(command -v git)|g" "$here/bin/$program" > "$folder/bin/$program"
    chmod +x "$folder/bin/$program"
  done
  exit
fi

tool=$3
shift 3
cat > "$folder/$tool.yaml" <<YAML
repos:
  - repo: acme/widget
agent: { codingAgent: ${AGENT:-claude-code}, model: ${MODEL:-claude-haiku-5-5}, effort: ${EFFORT:-low} }
secrets: { write: whole-write, read: whole-read, signing: whole-signing }
commitIdentity: { name: acme, email: acme@users.noreply.github.com }
dirs: { state: $folder/state, cache: $folder/cache }
YAML
address=$(cat "$folder/address")
GITHUB_TOKEN=$(gh auth token) node "$here/github.mjs" "$folder" "${address##*:}" 2>> "$folder/github.log" &
github=$!
trap 'kill $github' EXIT
until curl --silent "$address/user" > /dev/null; do sleep 0.1; done
export PATH="$folder/bin:$PATH"
case $which in
port) "$here/../../local/start.sh" "$tool" "$1" acme/widget --config "$folder/$tool.yaml" ;;
original) WHOLE_GITHUB=$address NODE_OPTIONS="--import=$here/original.mjs" node "$ORIGINAL/$tool/src/cli.ts" "$1" acme/widget --config "$folder/$tool.yaml" ;;
esac
