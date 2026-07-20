#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

# Auth surface: Better Auth's own sign-up/sign-in/sign-out endpoints, plus the
# app-specific bits layered on top (Profile auto-creation on sign-up,
# /api/users/me, avatar upload). See docs/resources/auth-token-architecture.md.

EMAIL="test_auth_${RUN_ID}@example.com"
PASSWORD="TestPass1234"
USERNAME="testauth_${RUN_ID}"

JAR="$(mktemp)"
BADFILE=""
cleanup() { rm -f "$JAR" "${BADFILE:-}" 2>/dev/null || true; }
trap cleanup EXIT

say "1.0) Sign-up validation: weak password rejected"
status="$(http_status_json -i -X POST "${API}/auth/sign-up/email" \
  -d "{\"email\":\"reject_${RUN_ID}@example.com\",\"password\":\"123\",\"name\":\"x\"}")"
assert_status "400" "$status" "sign-up rejects password under 8 chars"

say "1.1) Sign-up validation: malformed email rejected"
status="$(http_status_json -i -X POST "${API}/auth/sign-up/email" \
  -d "{\"email\":\"not-an-email\",\"password\":\"${PASSWORD}\",\"name\":\"x\"}")"
assert_status "400" "$status" "sign-up rejects malformed email"

say "1.2) Sign-up validation: missing name rejected"
status="$(http_status_json -i -X POST "${API}/auth/sign-up/email" \
  -d "{\"email\":\"reject2_${RUN_ID}@example.com\",\"password\":\"${PASSWORD}\"}")"
assert_status "400" "$status" "sign-up rejects missing name"

say "1.3) Sign-up succeeds and sets a session cookie (autoSignIn)"
signup "$JAR" "$EMAIL" "$PASSWORD" "$USERNAME"
grep -q "better-auth.session_token" "$JAR" || {
  echo "FAILED: sign-up did not set a session cookie"
  exit 1
}
echo "OK: sign-up created user + session cookie"

say "1.4) Duplicate sign-up rejected (422)"
status="$(http_status_json -i -X POST "${API}/auth/sign-up/email" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\",\"name\":\"${USERNAME}\"}")"
assert_status "422" "$status" "duplicate email rejected"

say "1.5) Sign-in with wrong password rejected (401)"
status="$(http_status_json -i -X POST "${API}/auth/sign-in/email" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"WrongPassword999\"}")"
assert_status "401" "$status" "sign-in rejects wrong password"

say "1.6) Sign-in with correct password succeeds"
status="$(http_status_json -i -c "$JAR" -X POST "${API}/auth/sign-in/email" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\"}")"
assert_status "200" "$status" "sign-in succeeds"

say "1.7) /api/users/me without a session is 401"
status="$(http_status -i "${API}/users/me")"
assert_status "401" "$status" "/users/me is protected"

say "1.8) /api/users/me with session returns the signed-up user + auto-created Profile"
ME_BODY="$(curl -sk -b "$JAR" "${API}/users/me")"
echo "$ME_BODY" | grep -q "\"email\":\"${EMAIL}\"" || {
  echo "FAILED: /users/me did not return the expected email. Got: $ME_BODY"
  exit 1
}
echo "$ME_BODY" | grep -q "\"username\":\"${USERNAME}\"" || {
  echo "FAILED: /users/me missing Profile.username — the databaseHooks Profile-creation hook may not have fired. Got: $ME_BODY"
  exit 1
}
echo "OK: /users/me returns user + Profile (username=${USERNAME})"

say "1.9) Avatar upload without auth is 401"
# Deliberately no Content-Type header: this is a multipart endpoint, and
# claiming application/json on an empty body makes Fastify's JSON parser
# reject it with 400 before app.auth's preHandler even runs — that would
# test body-parsing, not auth-gating.
status="$(http_status -i -X POST "${API}/profiles/me/avatar")"
assert_status "401" "$status" "/profiles/me/avatar is protected"

say "1.10) Avatar upload with an invalid file type is rejected (400)"
BADFILE="$(mktemp --suffix=.txt)"
echo "not an image" > "$BADFILE"
status="$(curl -sk -o /dev/null -w "%{http_code}" -b "$JAR" \
  -X POST "${API}/profiles/me/avatar" \
  -F "file=@${BADFILE};type=text/plain")"
assert_status "400" "$status" "avatar upload rejects non-image file"

say "1.11) Avatar upload golden path: real image accepted"
UPLOAD_BODY="$(curl -sk -b "$JAR" -X POST "${API}/profiles/me/avatar" \
  -F "file=@$(cd "$(dirname "$0")/.." && pwd)/data/avatars/default.png;type=image/png")"
echo "$UPLOAD_BODY" | grep -q "\"avatarUrl\":\"/avatars/" || {
  echo "FAILED: avatar upload did not return an avatarUrl. Got: $UPLOAD_BODY"
  exit 1
}
echo "OK: avatar uploaded ($UPLOAD_BODY)"

say "1.12) /api/users/me reflects the new avatar"
ME_BODY2="$(curl -sk -b "$JAR" "${API}/users/me")"
echo "$ME_BODY2" | grep -q "\"avatarUrl\":\"/avatars/" || {
  echo "FAILED: /users/me does not reflect the uploaded avatar. Got: $ME_BODY2"
  exit 1
}
echo "OK: uploaded avatar visible on /users/me"

say "1.13) Avatar delete clears it"
DELETE_BODY="$(curl -sk -b "$JAR" -X DELETE "${API}/profiles/me/avatar")"
echo "$DELETE_BODY" | grep -q "\"avatarUrl\":null" || {
  echo "FAILED: avatar delete did not clear avatarUrl. Got: $DELETE_BODY"
  exit 1
}
echo "OK: avatar deleted"

say "1.14) Sign-out invalidates the session"
status="$(http_status -i -b "$JAR" -c "$JAR" -H "Origin: ${BASE_URL}" -X POST "${API}/auth/sign-out")"
assert_status "200" "$status" "sign-out returns 200"

say "1.15) /api/users/me after sign-out is 401 again"
status="$(http_status -i -b "$JAR" "${API}/users/me")"
assert_status "401" "$status" "session is actually revoked after sign-out"
