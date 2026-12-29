import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3101";

export default defineConfig({
  testDir: "./tests/integration/api",
  forbidOnly: !!process.env.CI,
  reporter: "list",
  workers: 1,
  use: { baseURL },
  projects: [{ name: "seeded-supabase" }],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3101",
    url: baseURL,
    reuseExistingServer: false,
  },
});
