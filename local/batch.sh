#!/bin/bash
# What a scheduled task runs: a tool's review and run on each of an owner's repositories.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd -P)
# Never from the task's own folder: the app's agent can write there, and a program may read its settings from where it runs.
cd "$here/.."
exec /bin/bash "$here/start.sh" setup batch "$@"
