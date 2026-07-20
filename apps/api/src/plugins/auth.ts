import fp from "fastify-plugin";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { auth } from "../auth";

declare module "fastify" {
  interface FastifyInstance {
    auth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    // Kept shaped like the old JWT payload ({ sub: userId }) so every route
    // that already does `request.user as { sub?: string }` needed no changes.
    user?: { sub: string };
  }
}

// Mounts Better Auth's handler at /api/auth/* — registered WITHOUT fastify-plugin
// so this stays encapsulated: the JSON content-type-parser override below only
// applies inside this plugin's own context, not to sibling routes registered
// elsewhere. Better Auth's toNodeHandler needs the raw, unconsumed request
// stream, which Fastify's default JSON parser would otherwise drain first.
async function authRoutesPlugin(app: FastifyInstance) {
  const authHandler = toNodeHandler(auth);
  app.addContentTypeParser("application/json", (_req, _payload, done) => done(null));
  app.all("/api/auth/*", async (request, reply) => {
    await authHandler(request.raw, reply.raw);
    reply.hijack();
  });
}

export const authPlugin = fp(async (app) => {
  app.decorateRequest("user", undefined);

  await app.register(authRoutesPlugin);

  app.decorate("auth", async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    request.user = { sub: session.user.id };
  });
});
