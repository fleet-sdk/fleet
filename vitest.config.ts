import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    // files share module state within a worker, so tests must clean up any global state or mocks
    isolate: false,
    coverage: {
      thresholds: {
        autoUpdate: true,
        branches: 99.24,
        functions: 100,
        lines: 100,
        statements: 100
      },
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "**/*.spec.ts",
        "**/*.d.ts",
        "**/*.bench.ts",
        "**/*.test-d.ts",
        "**/*.test.ts",
        "**/*.config.*",
        "**/dist/**",
        "**/src/index.ts"
      ]
    }
  }
});
