#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

# Socket.IO handshake + auth: NGINX routes /socket.io correctly, and the
# socket middleware (apps/api/src/socket/middleware/auth.ts) accepts/rejects
# based on the Better Auth session cookie exactly like the REST auth decorator.

ensure_socket_client

say "2.0) Socket.IO polling handshake reachable via NGINX"
handshake="$(curl -k -s -i "${BASE_URL}/socket.io/?EIO=4&transport=polling" | head -n 30)"

echo "$handshake" | grep -q "HTTP/1.1 200" || {
  echo "FAILED: socket.io polling handshake not 200"
  echo "$handshake"
  exit 1
}
echo "$handshake" | grep -q '"sid"' || {
  echo "FAILED: socket.io polling handshake missing sid"
  echo "$handshake"
  exit 1
}
echo "OK: polling handshake reachable (sid present)"

say "2.1) Socket connection without a session cookie is rejected"
node -e "
const { io } = require('${SOCKET_TEST_DIR}/node_modules/socket.io-client');

const s = io('${BASE_URL}', {
  path: '/socket.io',
  transports: ['websocket'],
  rejectUnauthorized: false,
});

s.on('connect', () => {
  console.error('FAILED: connected without a session cookie');
  process.exit(1);
});

s.on('connect_error', (e) => {
  console.log('OK: unauthenticated socket rejected:', e.message);
  process.exit(0);
});

setTimeout(() => {
  console.error('FAILED: timeout waiting for connect_error');
  process.exit(1);
}, 7000);
"

say "2.2) Socket connection with a valid session cookie is accepted"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT
EMAIL="test_socket_${RUN_ID}@example.com"
signup "$JAR" "$EMAIL" "TestPass1234" "socketauth_${RUN_ID}"
COOKIE="$(cookie_header "$JAR")"
[ -n "$COOKIE" ] || { echo "FAILED: could not extract session cookie from jar"; exit 1; }

node -e "
const { io } = require('${SOCKET_TEST_DIR}/node_modules/socket.io-client');

const s = io('${BASE_URL}', {
  path: '/socket.io',
  transports: ['websocket'],
  rejectUnauthorized: false,
  extraHeaders: { Cookie: '${COOKIE}' },
});

s.on('connect', () => {
  console.log('OK: authenticated socket connected', s.id);
  s.close();
  process.exit(0);
});

s.on('connect_error', (e) => {
  console.error('FAILED: connect_error with a valid session cookie:', e.message);
  process.exit(1);
});

setTimeout(() => {
  console.error('FAILED: timeout waiting for connect');
  process.exit(1);
}, 8000);
"
