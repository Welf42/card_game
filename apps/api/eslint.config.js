import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";
import eslintConfigPrettier from "eslint-config-prettier/flat";

export default defineConfig([
  globalIgnores(["node_modules", "prisma/migrations"]),
  {
    files: ["**/*.ts"],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Backend is socket/async-heavy — an unawaited promise silently swallows errors.
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      // Fastify plugin/route registration functions are conventionally async
      // (FastifyPluginAsync) even when nothing inside needs to await.
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      // Use the pino logger (app.log / request.log / src/logger.ts) instead.
      "no-console": "error",
    },
  },
  {
    // CLI script (`npm run db:seed`) — console output here is terminal feedback
    // for whoever runs it, not application logging.
    files: ["prisma/seed.ts"],
    rules: {
      "no-console": "off",
    },
  },
  eslintConfigPrettier,
]);
