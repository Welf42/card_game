#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

# Leaderboard + match history (apps/api/src/routes/users.ts). Read-only against
# the seeded data (apps/api/prisma/seed.ts) rather than creating fresh users,
# since these need finished games with real placements to be meaningful —
# something only the seed script currently produces.

JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT

say "5.0) Sign in as a seeded user with game history (alice)"
status="$(http_status_json -i -c "$JAR" -X POST "${API}/auth/sign-in/email" \
  -d '{"email":"alice@example.com","password":"Alice12345"}')"
assert_status "200" "$status" "sign-in as seeded user alice"

say "5.1) GET /api/users/leaderboard is public and well-formed"
LB_STATUS="$(http_status -i "${API}/users/leaderboard")"
assert_status "200" "$LB_STATUS" "/users/leaderboard reachable without auth"
LB_BODY="$(curl -sk "${API}/users/leaderboard")"
echo "$LB_BODY" | grep -q '"data":\[' || { echo "FAILED: leaderboard response missing data array. Got: $LB_BODY"; exit 1; }
echo "$LB_BODY" | grep -q '"rank"' || { echo "FAILED: leaderboard entries missing rank. Got: $LB_BODY"; exit 1; }
echo "$LB_BODY" | grep -q "\"username\":\"alice\"" || { echo "FAILED: alice not present on leaderboard despite seeded games. Got: $LB_BODY"; exit 1; }
echo "OK: leaderboard returns ranked data including alice"

say "5.2) GET /api/users/me/history is protected"
status="$(http_status -i "${API}/users/me/history")"
assert_status "401" "$status" "/users/me/history requires auth"

say "5.3) GET /api/users/me/history returns alice's finished games"
HISTORY_BODY="$(curl -sk -b "$JAR" "${API}/users/me/history")"
echo "$HISTORY_BODY" | grep -q '"history":\[' || { echo "FAILED: history response missing history array. Got: $HISTORY_BODY"; exit 1; }
echo "$HISTORY_BODY" | grep -qE '"result":"(win|loss)"' || { echo "FAILED: history entries missing result. Got: $HISTORY_BODY"; exit 1; }
echo "$HISTORY_BODY" | grep -q '"opponents":\[' || { echo "FAILED: history entries missing opponents. Got: $HISTORY_BODY"; exit 1; }
echo "OK: /users/me/history returns alice's match history"

say "5.4) GET /api/users/:username returns the public profile"
status="$(http_status -i -b "$JAR" "${API}/users/alice")"
assert_status "200" "$status" "/users/alice reachable"
USER_BODY="$(curl -sk -b "$JAR" "${API}/users/alice")"
echo "$USER_BODY" | grep -q '"username":"alice"' || { echo "FAILED: /users/alice did not return alice's profile. Got: $USER_BODY"; exit 1; }
echo "OK: /users/alice returns the expected profile"

say "5.5) GET /api/users/:username for a nonexistent user is 404"
status="$(http_status -i -b "$JAR" "${API}/users/definitely_not_a_real_username_xyz")"
assert_status "404" "$status" "/users/<unknown> returns 404"
