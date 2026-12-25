#!/bin/bash
# The installer: setup.sh COMMAND ARGUMENTS...
set -euo pipefail
exec /bin/bash "$(cd "$(dirname "$0")" && pwd -P)/start.sh" setup "$@"
