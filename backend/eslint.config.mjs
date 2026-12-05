// Quality gates: file-size ceiling and no direct console. Rules live in ./eslint-rules (copied, do not edit).
// quality/no-direct-data-access is not enabled: backend has no path alias and routes use prisma by design.
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

import quality from "./eslint-rules/index.cjs";

const testFiles = [
  "**/*{.,-}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}",
  "**/{__tests__,__mocks__,fixtures,mocks}/**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}",
];

export default defineConfig([
  {
    files: ["src/**/*.ts"],
    languageOptions: { parser: tseslint.parser },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    plugins: { quality },
    rules: {
      "quality/max-lines": ["warn", { max: 350 }], // baseline: see report, back to "error" at 0
      "quality/no-direct-console": ["error", { logger: "appLogger from src/infra/logger.ts" }],
    },
  },
  {
    // After the block that enables the rule, so "warn" overrides the same budget for tests.
    files: testFiles,
    plugins: { quality },
    rules: { "quality/max-lines": ["warn", { max: 350, includeTests: true }] },
  },
  {
    // Log adapters: the only files allowed to call console directly (must come after the block that enables the rule).
    files: ["src/infra/logger.ts", "src/infra/observability.ts"],
    rules: { "quality/no-direct-console": "off" },
  },
  globalIgnores(["node_modules/**", "dist/**", "uploads/**", "data/**", "prisma/**"]),
]);
