import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    globalSetup: ["test/globalSetup.ts"],
    fileParallelism: false,   // the test files share one test database
    testTimeout: 20000,
  },
});
