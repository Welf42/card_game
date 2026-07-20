#!/usr/bin/env bash
set -euo pipefail

# Runs the full backend test suite against a running stack.
#
#   make setup            # or: docker compose up -d
#   ./tests/backend.sh
#
# Override BASE_URL if the stack isn't on the default https://localhost:8443
# (e.g. BASE_URL=https://localhost:8443 ./tests/backend.sh).
#
# Each script is also runnable standalone (bash tests/1_backend_auth.sh) —
# _lib.sh gives every run a unique RUN_ID so repeated runs never collide with
# in-memory room/player state left over from a previous run.

ROOT="$(cd "$(dirname "$0")" && pwd)"
export RUN_ID="${RUN_ID:-$(date +%s)_$$}"

bash "$ROOT/0_backend_basics.sh"
bash "$ROOT/1_backend_auth.sh"
bash "$ROOT/2_backend_socket_auth.sh"
bash "$ROOT/3_backend_room_and_game.sh"
bash "$ROOT/4_backend_chat.sh"
bash "$ROOT/5_backend_leaderboard.sh"

echo
echo "==> ALL BACKEND TESTS PASSED"
