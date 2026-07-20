import pino from "pino";

// Shared config so Fastify's own logger (app.log / request.log) and the
// standalone `logger` below (for code outside a request context — the game
// engine, room manager, socket handlers) format output identically.
export const loggerOptions: pino.LoggerOptions = {
  level: process.env.LOG_LEVEL || "info",
  transport:
    process.env.NODE_ENV === "production"
      ? undefined
      : { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } },
};

// Standalone instance for modules that don't have a Fastify request/app in scope.
export const logger = pino(loggerOptions);
