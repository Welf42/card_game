#!/usr/bin/env bash
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

# In-room chat over Socket.IO: send_msg -> chat_message broadcast to everyone
# in the room, chat_history_request -> chat_history_response, and the
# server-side length validation (apps/api/src/gameManager/chatEvents.ts).

ensure_socket_client

ROOM_NAME="ch$(short_id)"
JAR1="$(mktemp)"
JAR2="$(mktemp)"
SCRIPT="${SOCKET_TEST_DIR}/chat_test_${RUN_ID}.mjs"
cleanup() { rm -f "$JAR1" "$JAR2" "$SCRIPT"; }
trap cleanup EXIT

say "4.0) Two players sign up and join the same room"
signup "$JAR1" "test_chat_p1_${RUN_ID}@example.com" "TestPass1234" "chatp1_${RUN_ID}"
signup "$JAR2" "test_chat_p2_${RUN_ID}@example.com" "TestPass1234" "chatp2_${RUN_ID}"
COOKIE1="$(cookie_header "$JAR1")"
COOKIE2="$(cookie_header "$JAR2")"
[ -n "$COOKIE1" ] && [ -n "$COOKIE2" ] || { echo "FAILED: missing session cookie(s)"; exit 1; }

say "4.1) send_msg broadcasts, chat_history_request replays it, invalid lengths rejected"

cat > "$SCRIPT" <<'NODE_EOF'
import { io } from "socket.io-client";

const { BASE_URL, COOKIE1, COOKIE2, ROOM_NAME } = process.env;
const CHAT_MSG = `hello from the backend test suite ${Date.now()}`;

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
const state = {};
const done = new Set();
let finished = false;

function ok(step) { console.log("OK:", step); done.add(step); }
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

// Only the two deliberately-invalid send_msg calls should ever produce an
// "error" event; anything else is a real failure.
let expectValidationError = false;
function onError(who, e) {
  if (expectValidationError) {
    ok(`${who} got expected validation error: ${e?.message}`);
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
p1.on("room_created", () => p1.emit("join_room", { roomName: ROOM_NAME }));
p1.on("room_joined", () => {
  if (state.p1Joined) return;
  state.p1Joined = true;
  ok("p1 joined room");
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
  runChatSteps();
});

let p1GotMsg = false;
let p2GotMsg = false;

p1.on("chat_message", (m) => { if (m.msg === CHAT_MSG) { p1GotMsg = true; checkBothGotMsg(); } });
p2.on("chat_message", (m) => { if (m.msg === CHAT_MSG) { p2GotMsg = true; checkBothGotMsg(); } });

function checkBothGotMsg() {
  if (!(p1GotMsg && p2GotMsg) || state.historyRequested) return;
  ok("chat_message broadcast to both players in the room");
  state.historyRequested = true;
  p1.emit("chat_history_request");
}

p1.on("chat_history_response", (history) => {
  if (state.historyChecked) return;
  state.historyChecked = true;
  const found = history.some((m) => m.msg === CHAT_MSG);
  if (!found) return fail("chat_history_response did not include the sent message", JSON.stringify(history));
  ok("chat_history_response includes the sent message");

  // Now the two invalid-length cases.
  expectValidationError = true;
  p1.emit("send_msg", { msg: "" });
  setTimeout(() => p1.emit("send_msg", { msg: "x".repeat(201) }), 300);
  setTimeout(finishUp, 1200);
});

function finishUp() {
  if (finished) return;
  finished = true;
  console.log("ALL STEPS PASSED");
  p1.close();
  p2.close();
  process.exit(0);
}

function runChatSteps() {
  p1.emit("send_msg", { msg: CHAT_MSG });
}

p1.connect();

setTimeout(() => {
  if (finished) return;
  console.error("FAILED: timeout — steps completed:", [...done].join(", "));
  process.exit(1);
}, 15000);
NODE_EOF

BASE_URL="$BASE_URL" COOKIE1="$COOKIE1" COOKIE2="$COOKIE2" ROOM_NAME="$ROOM_NAME" \
  node "$SCRIPT" 2>&1 || {
    echo "FAILED: chat flow script exited non-zero"
    exit 1
  }
