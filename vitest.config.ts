import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    testTimeout: 20000,
    poolOptions: {
      workers: {
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            TRELLO_API_KEY: "test-trello-api-key",
            COOKIE_ENCRYPTION_KEY:
              "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
            SESSION_STORAGE_KEY:
              "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
          },
        },
      },
    },
  },
});
