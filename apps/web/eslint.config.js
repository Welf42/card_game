import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";
import eslintConfigPrettier from "eslint-config-prettier/flat"; //  flat version of eslint-config-prettier

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // Vendored component primitives pulled in via the shadcn CLI (animate-ui, radix
    // wrappers, etc). Not hand-written — don't enforce our own component/hook
    // conventions on their internals.
    files: ["src/shared/animate-ui/**", "src/shared/components/ui/**"],
    rules: {
      "react-refresh/only-export-components": "off",
      "react-hooks/static-components": "off",
      "react-hooks/refs": "off",
      "react-hooks/immutability": "off",
    },
  },
  eslintConfigPrettier,
]);
