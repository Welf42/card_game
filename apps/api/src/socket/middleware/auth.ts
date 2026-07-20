import { FastifyInstance } from "fastify";
import type { AppSocket } from "../types";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../auth";

declare module "socket.io" {
  interface Socket {
    userId: string;
    userName: string;
    avatarUrl: string;
  }
}

type Next = (err?: Error) => void;

export function createAuthMiddleware(app: FastifyInstance) {
  return async (socket: AppSocket, next: Next) => {
    // Better Auth reads the session cookie itself — the browser sends it
    // automatically with the socket handshake (same as any other request),
    // no manual cookie parsing needed.
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(socket.handshake.headers),
    });

    if (!session) return next(new Error("unauthorized"));

    try {
      const profile = await app.prisma.profile.findUnique({
        where: { userId: session.user.id },
        select: { username: true, avatarUrl: true },
      });

      if (!profile) return next(new Error("unauthorized"));

      socket.userId = session.user.id;
      socket.userName = profile.username;
      socket.avatarUrl = profile.avatarUrl ?? "/avatars/default.png";
      void socket.join(`user:${session.user.id}`);

      return next();
    } catch (err) {
      app.log.error(err);
      return next(new Error("unauthorized"));
    }
  };
}
