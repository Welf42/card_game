#!/usr/bin/env bash
set -euo pipefail

# Shared helpers for the backend test suite. Talks to a running stack
# (docker compose up) over HTTPS with a self-signed cert, hence -k everywhere.
#
# Auth is Better Auth (cookie-based sessions), not the old JWT/Bearer system —
# see docs/resources/auth-token-architecture.md.

BASE_URL="${BASE_URL:-https://localhost:8443}"
API="${BASE_URL}/api"

SOCKET_TEST_DIR="${SOCKET_TEST_DIR:-$(pwd)/.socketio-test}"

# Unique per test-suite invocation so repeated runs never collide with
# in-memory room/player state left over from a previous run (rooms and
# "player already in a room" tracking live in gameManager's in-memory Maps,
# not the DB, and are only cleared by restarting the api container).
RUN_ID="${RUN_ID:-$(date +%s)_$$}"

# Room names are capped at 20 chars server-side (validateRoomName in
# apps/api/src/gameManager/roomEvents.ts), so RUN_ID (a timestamp+pid, often
# 15+ chars) doesn't fit with any meaningful prefix. short_id() compresses it
# down to the last 8 digits — still unique enough to avoid colliding with a
# previous run's leftover in-memory room.
short_id() {
  local compact="${RUN_ID//_/}"
  echo "${compact: -8}"
}

say() { printf "\n==> %s\n" "$*"; }

http_status() {
  curl -sk -o /dev/null -w "%{http_code}" "$@"
}

http_status_json() {
  curl -sk -o /dev/null -w "%{http_code}" \
    -H "Content-Type: application/json" \
    "$@"
}

assert_status() {
  local expected="$1"
  local status="$2"
  local context="$3"

  if [ "$status" != "$expected" ]; then
    echo "FAILED: $context (expected $expected, got $status)"
    exit 1
  fi
  echo "OK: $context ($status)"
}

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "FAILED: missing command: $1"
    exit 1
  }
}

# Signs a brand-new user up via Better Auth, storing the session cookie in
# the given cookie-jar file. autoSignIn is on server-side, so this one call
# both creates the account and logs it in. Exits non-zero on failure.
# Usage: signup <cookie_jar> <email> <password> <username>
signup() {
  local jar="$1" email="$2" password="$3" username="$4"
  local body status
  body="$(mktemp)"
  status="$(curl -sk -o "$body" -w "%{http_code}" -c "$jar" \
    -X POST "${API}/auth/sign-up/email" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"${email}\",\"password\":\"${password}\",\"name\":\"${username}\"}")"

  if [ "$status" != "200" ]; then
    echo "FAILED: sign-up for ${email} (expected 200, got ${status})"
    cat "$body"
    rm -f "$body"
    exit 1
  fi
  rm -f "$body"
}

# Extracts "cookieName=value" from a curl cookie jar for use as a raw Cookie
# header — needed for the Socket.IO handshake, which curl's -b jar reading
# doesn't reach (that's an HTTP client feature, the handshake code builds its
# own headers by hand).
cookie_header() {
  local jar="$1"
  awk -F'\t' '/better-auth\.session_token/ { print $6"="$7 }' "$jar"
}

# One-time install of socket.io-client for the node -e snippets below.
ensure_socket_client() {
  need_cmd node
  need_cmd npm
  mkdir -p "$SOCKET_TEST_DIR"
  if [ ! -d "$SOCKET_TEST_DIR/node_modules/socket.io-client" ]; then
    npm i --prefix "$SOCKET_TEST_DIR" socket.io-client >/dev/null 2>&1 || {
      echo "FAILED: npm install socket.io-client"
      exit 1
    }
  fi
}
