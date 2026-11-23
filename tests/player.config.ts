import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  webServer: {
    command: "pnpm exec vite --config vite.browser-test.config.ts --host localhost --strictPort",
    cwd: "../frontend",
    url: "http://localhost:3000",
    timeout: 120_000,
    env: { DISABLE_VISUAL_EDITS: "true", DISABLE_EMERGENT_OVERLAY: "true" },
  },
});
