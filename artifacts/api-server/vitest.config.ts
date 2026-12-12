import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,mjs}"],
    environment: "node",
    setupFiles: ["./tests/setup.mjs"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
