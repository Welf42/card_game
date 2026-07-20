import { PrismaClient } from "@prisma/client";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

// Better Auth manages its own User/Session/Account/Verification tables and
// owns its own PrismaClient — kept separate from the app's `app.prisma`
// (plugins/prisma.ts) to avoid tying auth bootstrap to Fastify plugin
// registration order.
const prisma = new PrismaClient();

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret) {
  throw new Error("BETTER_AUTH_SECRET is missing");
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  secret,
  baseURL: process.env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  trustedOrigins: [process.env.BETTER_AUTH_URL ?? "https://localhost:8443"],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // No email provider wired up yet (see todo.md) — this just skips the
    // verification-email step rather than silently failing to send one.
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days, matching the previous JWT expiry
    updateAge: 60 * 60 * 24, // refresh the session if used within a day of expiring
  },
  databaseHooks: {
    user: {
      create: {
        // Better Auth requires `name` on sign-up but the app never reads it —
        // it's only used here, once, to seed the initial Profile.username.
        // Profile.username is the sole source of truth for display name from
        // this point on; User.name is not kept in sync with it. If a "change
        // username" feature is ever added, it should update Profile.username
        // only — don't reach for User.name/auth.api.updateUser for that.
        after: async (user) => {
          await prisma.profile.create({
            data: { userId: user.id, username: user.name },
          });
        },
      },
    },
  },
});
