#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

# Full two-player room + game flow over Socket.IO — the actual golden path a
# real game goes through (see apps/web/src/app/pages/game/hooks/useGamePage.ts
# for the client side, apps/api/src/socket/handlers/{room,game}.handlers.ts
# for the server side). Exercises: create_room, is_room_exists, join_room
# (both players — the creator also joins their own room, same as the real
# frontend does), start_game, draw_card, an invalid play_card, and abort_game.

ensure_socket_client

ROOM_NAME="rm$(short_id)"
JAR1="$(mktemp)"
JAR2="$(mktemp)"
SCRIPT="${SOCKET_TEST_DIR}/room_and_game_test_${RUN_ID}.mjs"
cleanup() { rm -f "$JAR1" "$JAR2" "$SCRIPT"; }
trap cleanup EXIT

say "3.0) Two players sign up"
signup "$JAR1" "test_room_p1_${RUN_ID}@example.com" "TestPass1234" "roomp1_${RUN_ID}"
signup "$JAR2" "test_room_p2_${RUN_ID}@example.com" "TestPass1234" "roomp2_${RUN_ID}"
COOKIE1="$(cookie_header "$JAR1")"
COOKIE2="$(cookie_header "$JAR2")"
[ -n "$COOKIE1" ] && [ -n "$COOKIE2" ] || { echo "FAILED: missing session cookie(s)"; exit 1; }
echo "OK: both players authenticated"

say "3.1) create_room -> join_room (both) -> start_game -> draw_card -> invalid play_card -> abort_game"

# SCRIPT lives inside SOCKET_TEST_DIR (not /tmp) so plain Node module
# resolution finds node_modules/socket.io-client without any extra flags.
cat > "$SCRIPT" <<'NODE_EOF'
import { io } from "socket.io-client";

const { BASE_URL, COOKIE1, COOKIE2, ROOM_NAME } = process.env;

function connect(cookie) {
  return io(BASE_URL, {
    path: "/socket.io",
    transports: ["websocket"],
    rejectUnauthorized: false,
    autoConnect: false,
    extraHeaders: { Cookie: cookie },
  });
}

const p1 = connect(COOKIE1);
const p2 = connect(COOKIE2);

const state = { p1Id: null, p2Id: null, p1Joined: false, p2Joined: false, expectInvalidPlayError: false };
const done = new Set();
let finished = false;

function ok(step) {
  console.log("OK:", step);
  done.add(step);
}
function fail(step, detail) {
  if (finished) return;
  console.error("FAILED:", step, detail ?? "");
  finished = true;
  p1.close();
  p2.close();
  process.exit(1);
}

p1.on("connect_error", (e) => fail("p1 connect_error", e.message));
p2.on("connect_error", (e) => fail("p2 connect_error", e.message));

// A single long-lived "error" handler per socket: normally any "error" event
// is a failure, except for the one step that deliberately provokes one
// (invalid play_card), gated by state.expectInvalidPlayError.
function onError(who, e) {
  if (state.expectInvalidPlayError && /invalid card index/i.test(e?.message ?? "")) {
    if (state.invalidRejected) return;
    state.invalidRejected = true;
    ok("invalid play_card (cardIndex: -1) rejected with an error event");
    (state.p1Id ? p1 : p2).emit("abort_game", { roomId: state.roomId });
    return;
  }
  fail(`${who} unexpected error event`, JSON.stringify(e));
}
p1.on("error", (e) => onError("p1", e));
p2.on("error", (e) => onError("p2", e));

p1.on("connect", () => {
  ok("p1 connected");
  p1.emit("create_room", { roomName: ROOM_NAME });
});

p1.on("room_created", ({ roomName }) => {
  if (roomName !== ROOM_NAME) return fail("room_created roomName mismatch", roomName);
  ok("room_created");
  p1.emit("is_room_exists", { roomName: ROOM_NAME });
});

p1.on("room_exists_response", ({ roomName, exists }) => {
  if (roomName === ROOM_NAME) {
    if (!exists) return fail("is_room_exists should report true for a just-created room");
    ok("is_room_exists true for created room");
    p1.emit("is_room_exists", { roomName: "definitely_not_a_real_room_xyz" });
    return;
  }
  if (exists) return fail("is_room_exists should report false for a nonexistent room");
  ok("is_room_exists false for nonexistent room");
  // Mirrors the real frontend: the creator navigates to the game page, which
  // always emits join_room — even for the room it just created.
  p1.emit("join_room", { roomName: ROOM_NAME });
});

p1.on("room_joined", () => {
  if (state.p1Joined) return;
  state.p1Joined = true;
  ok("p1 joined its own room");
  p2.connect();
});

p2.on("connect", () => {
  ok("p2 connected");
  p2.emit("join_room", { roomName: ROOM_NAME });
});

p2.on("room_joined", () => {
  if (state.p2Joined) return;
  state.p2Joined = true;
  ok("p2 joined room");
  p1.emit("player_info_request");
  p2.emit("player_info_request");
});

p1.on("player_info_response", (info) => {
  if (state.p1Id) return;
  state.p1Id = info.playerId;
  maybeStart();
});
p2.on("player_info_response", (info) => {
  if (state.p2Id) return;
  state.p2Id = info.playerId;
  maybeStart();
});

function maybeStart() {
  if (!state.p1Id || !state.p2Id || state.started) return;
  state.started = true;
  ok("both players identified");
  p1.emit("start_game");
}

p1.on("game_start_error", (e) => fail("game_start_error", JSON.stringify(e)));
p1.on("game_start_success", () => ok("game_start_success (p1)"));
p2.on("game_start_success", () => ok("game_start_success (p2)"));

let p1SawPlaying = false;
let p2SawPlaying = false;

p1.on("room_state", (room) => onRoomState("p1", room));
p2.on("room_state", (room) => onRoomState("p2", room));

function onRoomState(who, room) {
  if (room.state !== "playing") return;
  if (!state.roomId) state.roomId = room.id;

  // Only check the starting hand size on the FIRST "playing" broadcast each
  // player sees — later broadcasts (e.g. right after draw_card) legitimately
  // have a different cardCount and aren't what this check is about.
  const firstTimePlaying = who === "p1" ? !p1SawPlaying : !p2SawPlaying;
  if (firstTimePlaying) {
    const me = room.players.find((p) => p.id === (who === "p1" ? state.p1Id : state.p2Id));
    if (!me) return fail(`${who} missing from room_state.players once playing`);
    if (me.cardCount !== 7) return fail(`${who} expected a 7-card starting hand, got`, me.cardCount);
  }

  if (who === "p1" && !p1SawPlaying) {
    p1SawPlaying = true;
    ok("p1 sees game playing with a 7-card hand");
  }
  if (who === "p2" && !p2SawPlaying) {
    p2SawPlaying = true;
    ok("p2 sees game playing with a 7-card hand");
  }

  if (p1SawPlaying && p2SawPlaying && !state.drawTried) {
    state.drawTried = true;
    const current = room.game.currentPlayerId;
    const drawer = current === state.p1Id ? p1 : p2;
    drawer.emit("draw_card");
  }
}

p1.on("display_pass_button", () => onDrawResolved("p1"));
p2.on("display_pass_button", () => onDrawResolved("p2"));

function onDrawResolved(who) {
  if (state.drawResolved) return;
  state.drawResolved = true;
  ok(`draw_card resolved (${who} was the current player)`);
  state.expectInvalidPlayError = true;
  const other = who === "p1" ? p2 : p1;
  other.emit("play_card", { cardIndex: -1 });
}

p1.on("game_aborted", () => onAborted("p1"));
p2.on("game_aborted", () => onAborted("p2"));

function onAborted(who) {
  ok(`game_aborted received (${who})`);
  if (who === "p1") state.p1Aborted = true;
  if (who === "p2") state.p2Aborted = true;
  if (state.p1Aborted && state.p2Aborted && !finished) {
    finished = true;
    console.log("ALL STEPS PASSED");
    p1.close();
    p2.close();
    process.exit(0);
  }
}

p1.connect();

setTimeout(() => {
  if (finished) return;
  console.error("FAILED: timeout — steps completed:", [...done].join(", "));
  process.exit(1);
}, 20000);
NODE_EOF

BASE_URL="$BASE_URL" COOKIE1="$COOKIE1" COOKIE2="$COOKIE2" ROOM_NAME="$ROOM_NAME" \
  node "$SCRIPT" 2>&1 || {
    echo "FAILED: room/game flow script exited non-zero"
    exit 1
  }

say "3.2) GET /rooms lists active rooms"
status="$(http_status -i "${BASE_URL}/rooms")"
assert_status "200" "$status" "GET /rooms returns 200"
