import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// anchor to this file so the suite behaves the same from any cwd
const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    root: here,
    environment: "node",
    setupFiles: [resolve(here, "src/core/__tests__/setup.ts")],
    include: ["src/**/*.test.ts"],
  },
});
