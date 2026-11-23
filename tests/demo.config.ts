import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./demo-e2e",
  outputDir: "./test-results/demo",
  use: { baseURL: "http://localhost:4173/gambit-grove-public/" },
  webServer: {
    command: "pnpm exec vite preview --config vite.demo.config.ts --base /gambit-grove-public/ --host localhost --port 4173 --strictPort",
    cwd: "../frontend",
    url: "http://localhost:4173/gambit-grove-public/",
  },
});
