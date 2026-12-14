import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["shared/**/*.test.ts", "src/core/**/*.test.ts"],
    environment: "node",
  },
});
