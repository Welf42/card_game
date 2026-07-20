// Must be the first import: a few modules (src/auth.ts) read env vars at
// module-evaluation time, which happens before any later import's top-level
// code runs — so .env has to be loaded before those imports, not after them.
import "dotenv/config";

import Fastify, { type FastifyError } from "fastify";
import { validatorCompiler, serializerCompiler } from "fastify-type-provider-zod";

import "./plugins/prisma"; // Load Prisma module augmentation
import { prismaPlugin } from "./plugins/prisma";
import { authPlugin } from "./plugins/auth";
import { rateLimitPlugin } from "./plugins/rate_limit";
import { multipartPlugin } from "./plugins/multipart";
import { userRoutes } from "./routes/users";
import { profileRoutes } from "./routes/profiles";
import { setupSocket } from "./socket/socket";
import { gameManager } from "./gameManager";
import { loggerOptions } from "./logger";
import fastifyStatic from "@fastify/static";
import path from "path";

const app = Fastify({ logger: loggerOptions, trustProxy: true });

// Lets any route validate/serialize request bodies with Zod schemas.
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

app.setErrorHandler((err: FastifyError, req, reply) => {
  req.log.error(err);
  if (err.code === 'FST_ERR_VALIDATION') {
    const v = err.validation?.[0];
    const field = v?.instancePath?.replace('/', '') || 'input';
    return reply.code(400).send({ error: `${field}: ${v?.message ?? 'invalid'}` });
  }
  reply.code(err.statusCode || 500).send(err);
});

app.get("/api/health", async () => ({ ok: true }));

app.get("/api/db/ping", async () => {
  const r = await app.prisma.$queryRaw`SELECT 1 as ok`;
  return { ok: true, r };
});

app.get("/rooms", async () => {
  return gameManager.getAllRooms;
});

const port = Number(process.env.PORT || "3000");

const start = async () => {
  await app.register(prismaPlugin);
  await app.register(authPlugin);
  await app.register(rateLimitPlugin);
  await app.register(multipartPlugin);

  
  await app.register(fastifyStatic, {
    root: path.join(process.cwd(), "data/avatars"),
    prefix: "/avatars/",
  });


  await app.register(userRoutes, { prefix: "/api/users" });
  await app.register(profileRoutes, { prefix: "/api/profiles" });

  setupSocket(app);
  await app.listen({ port, host: "0.0.0.0" });
};

start().catch((err) => {
  app.log.error(err);
  process.exit(1);
});