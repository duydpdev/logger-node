import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["lib/**/*.spec.ts"],
    passWithNoTests: true,
    setupFiles: ["./lib/setup-vitest.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      include: ["lib/**/*.ts"],
      exclude: ["lib/**/*.spec.ts", "lib/**/*.i.ts", "lib/setup-vitest.ts"],
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
  },
});
