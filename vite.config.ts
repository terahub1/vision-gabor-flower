import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  build: {
    modulePreload: { polyfill: false },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
