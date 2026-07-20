// First import: src/auth.ts reads BETTER_AUTH_SECRET at module-evaluation time.
import "dotenv/config";

import { PrismaClient } from "@prisma/client";
import { APIError } from "better-auth";
import { auth } from "../src/auth";

const prisma = new PrismaClient();

const USERS = [
  { email: "alice@example.com",   password: "Alice12345",   username: "alice",   avatarUrl: "/avatars/alice.png" },
  { email: "bob@example.com",     password: "Bob12345",     username: "bob",     avatarUrl: "/avatars/bob.jpg"   },
  { email: "charlie@example.com", password: "Charlie12345", username: "charlie", avatarUrl: "/avatars/default.png"},
  { email: "diana@example.com",   password: "Diana12345",   username: "diana",   avatarUrl: "/avatars/default.png"},
  { email: "eve@example.com",     password: "Eve12345",     username: "eve",     avatarUrl: "/avatars/eve.jpg"   },
  { email: "inbar@example.com",   password: "Inbar12345",   username: "inbar",   avatarUrl: "/avatars/inbar.jpg" },
  { email: "grace@example.com",   password: "Grace12345",   username: "grace",   avatarUrl: "/avatars/default.png"},
  // extra players for badge testing
  { email: "henry@example.com",   password: "Henry12345",   username: "henry",   avatarUrl: "/avatars/henry.jpg" },  // Intermediate → 18 games, 12 wins
  { email: "jess@example.com",    password: "Jess12345",    username: "jess",    avatarUrl: "/avatars/jess.jpg" },  // Newbie → 0 games
  { email: "welf@example.com",    password: "Welf12345",    username: "welf",    avatarUrl: "/avatars/welf.jpg" },  // Beginner → 3 games, 1 win
  { email: "gabriel@example.com", password: "Gabriel12345", username: "gabriel", avatarUrl: "/avatars/gabriel.png" },  // Master → 320 games, 240 wins
  { email: "mia@example.com",     password: "Mia12345",     username: "mia",     avatarUrl: "/avatars/default.png" },  // Newbie → 0 games
  { email: "noah@example.com",    password: "Noah12345",    username: "noah",    avatarUrl: "/avatars/default.png" },  // Newbie → 0 games
];

// Each game: host, date, and players with their final placement (1 = winner)
const GAMES = [
  {
    roomName: "alice_3p_win",
    date: new Date("2026-03-11"),
    host: "alice",
    players: [
      { username: "alice",   placement: 1 },
      { username: "bob",     placement: 2 },
      { username: "charlie", placement: 3 },
    ],
  },
  {
    roomName: "grace_2p_win",
    date: new Date("2026-03-10"),
    host: "grace",
    players: [
      { username: "grace", placement: 1 },
      { username: "alice", placement: 2 },
    ],
  },
  {
    roomName: "alice_3p_rematch",
    date: new Date("2026-03-09"),
    host: "alice",
    players: [
      { username: "alice",   placement: 1 },
      { username: "bob",     placement: 2 },
      { username: "charlie", placement: 3 },
    ],
  },
  {
    roomName: "alice_vs_eve",
    date: new Date("2026-03-08"),
    host: "alice",
    players: [
      { username: "alice", placement: 1 },
      { username: "eve",   placement: 2 },
    ],
  },
  {
    roomName: "inbar_4p",
    date: new Date("2026-03-07"),
    host: "inbar",
    players: [
      { username: "inbar",   placement: 1 },
      { username: "alice",   placement: 2 },
      { username: "grace",   placement: 3 },
      { username: "diana",   placement: 4 },
    ],
  },
  // ── henry grinds Intermediate (18 games, 12 wins = 67%) ──
  ...Array.from({ length: 6 }, (_, i) => ({
    roomName: `henry_vs_bob_${i + 1}`,
    date: new Date(`2026-02-${String(10 + i).padStart(2, "0")}`),
    host: "henry",
    players: [
      { username: "henry", placement: 1 },
      { username: "bob",   placement: 2 },
    ],
  })),
  ...Array.from({ length: 6 }, (_, i) => ({
    roomName: `henry_vs_eve_${i + 1}`,
    date: new Date(`2026-02-${String(16 + i).padStart(2, "0")}`),
    host: "henry",
    players: [
      { username: "henry", placement: 1 },
      { username: "eve",   placement: 2 },
    ],
  })),
  ...Array.from({ length: 6 }, (_, i) => ({
    roomName: `henry_loss_${i + 1}`,
    date: new Date(`2026-02-${String(22 + i).padStart(2, "0")}`),
    host: "henry",
    players: [
      { username: "henry",  placement: 2 },
      { username: "alice",  placement: 1 },
    ],
  })),
  // ── push henry to Expert (50+ games, 70%+ win rate) ──
  ...Array.from({ length: 16 }, (_, i) => ({
    roomName: `henry_grind_${i + 1}`,
    date: new Date(`2026-01-${String(10 + i).padStart(2, "0")}`),
    host: "henry",
    players: [
      { username: "henry", placement: 1 },
      { username: "eve",   placement: 2 },
    ],
  })),
  ...Array.from({ length: 16 }, (_, i) => ({
    roomName: `henry_grind_${i + 17}`,
    date: new Date(`2026-02-${String(1 + i).padStart(2, "0")}`),
    host: "henry",
    players: [
      { username: "henry", placement: 1 },
      { username: "bob",   placement: 2 },
    ],
  })),
  // ── alice gets a few more games ──
  {
    roomName: "roomforus",
    date: new Date("2026-03-06"),
    host: "alice",
    players: [
      { username: "alice",   placement: 1 },
      { username: "grace",   placement: 2 },
    ],
  },
  {
    roomName: "alice_vs_charlie",
    date: new Date("2026-03-05"),
    host: "alice",
    players: [
      { username: "alice",   placement: 1 },
      { username: "charlie", placement: 2 },
    ],
  },
  {
    roomName: "losers_rematch",
    date: new Date("2026-03-04"),
    host: "bob",
    players: [
      { username: "bob",     placement: 1 },
      { username: "alice",   placement: 2 },
    ],
  },
  // ── gabriel grinds Master (320 games, 240 wins = 75%) ──
  ...Array.from({ length: 100 }, (_, i) => ({
    roomName: `gabriel_vs_eve_${i + 1}`,
    date: new Date(`2025-11-${String(1 + (i % 30)).padStart(2, "0")}`),
    host: "gabriel",
    players: [
      { username: "gabriel", placement: 1 },
      { username: "eve", placement: 2 },
    ],
  })),
  ...Array.from({ length: 100 }, (_, i) => ({
    roomName: `gabriel_vs_bob_${i + 1}`,
    date: new Date(`2025-12-${String(1 + (i % 30)).padStart(2, "0")}`),
    host: "gabriel",
    players: [
      { username: "gabriel", placement: 1 },
      { username: "bob", placement: 2 },
    ],
  })),
  ...Array.from({ length: 60 }, (_, i) => ({
    roomName: `me-vs-me${i + 1}`,
    date: new Date(`2026-01-${String(1 + (i % 30)).padStart(2, "0")}`),
    host: "gabriel",
    players: [
      { username: "gabriel",    placement: 1 },
      { username: "diana",  placement: 2 },
    ],
  })),
  ...Array.from({ length: 60 }, (_, i) => ({
    roomName: `gabriel_vs_charlie_${i + 1}`,
    date: new Date(`2026-01-${String(1 + (i % 30)).padStart(2, "0")}`),
    host: "gabriel",
    players: [
      { username: "gabriel",     placement: 1 },
      { username: "charlie", placement: 2 },
    ],
  })),
  // ── welf plays a few games ──
  {
    roomName: "LateChat",
    date: new Date("2026-03-03"),
    host: "welf",
    players: [
      { username: "welf",    placement: 1 },
      { username: "diana",   placement: 2 },
    ],
  },
  {
    roomName: "OurRoom 💕",
    date: new Date("2026-03-02"),
    host: "welf",
    players: [
      { username: "inbar",   placement: 1 },
      { username: "welf",    placement: 2 },
    ],
  },
  {
    roomName: "Yolo",
    date: new Date("2026-03-01"),
    host: "welf",
    players: [
      { username: "alice",   placement: 1 },
      { username: "welf",    placement: 2 },
    ],
  },
];

async function main() {
  const gameCount = await prisma.game.count();
  if (gameCount > 0) {
    console.log("Database already seeded, skipping.");
    return;
  }

  // --- Users ---
  // Created through Better Auth's own sign-up API (not a direct Prisma insert)
  // so the password ends up hashed and stored exactly how a real sign-up would
  // store it (Account.password, not a User.passwordHash column).
  //
  // Resumable on purpose: the gameCount>0 check above only skips a *fully*
  // seeded DB. If a previous run got partway through this loop and crashed
  // (or `db-seed` gets re-run before any games exist yet), some users would
  // already exist here — signUpEmail throws USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL
  // in that case, so fall back to looking the existing user up by email
  // instead of aborting the whole seed.
  const userIds: Record<string, string> = {};

  for (const u of USERS) {
    let userId: string;
    try {
      const { user } = await auth.api.signUpEmail({
        body: { email: u.email, password: u.password, name: u.username },
      });
      userId = user.id;
    } catch (err) {
      if (err instanceof APIError && err.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
        const existing = await prisma.user.findUniqueOrThrow({ where: { email: u.email } });
        userId = existing.id;
      } else {
        throw err;
      }
    }
    await prisma.profile.upsert({
      where: { userId },
      update: { username: u.username, avatarUrl: u.avatarUrl },
      create: { userId, username: u.username, avatarUrl: u.avatarUrl },
    });
    userIds[u.username] = userId;
    console.log(`Seeded user: ${u.username}`);
  }

  // --- Games ---
  for (const g of GAMES) {
    await prisma.game.create({
      data: {
        roomName: g.roomName,
        status: "FINISHED",
        createdAt: g.date,
        endedAt: g.date,
        players: {
          create: g.players.map((p) => ({
            userId: userIds[p.username],
            placement: p.placement,
          })),
        },
      },
    });

    console.log(`Seeded game: ${g.date.toISOString().slice(0, 10)} (${g.players.map((p) => p.username).join(", ")})`);
  }
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
