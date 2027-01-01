import { defineConfig } from "@playwright/test";

const manualURL = "http://127.0.0.1:3100";
const liveURL = "http://127.0.0.1:3101";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { channel: process.env.PLAYWRIGHT_CHANNEL },
  projects: [
    { name: "manual", testMatch: "manual-preview.spec.ts", use: { baseURL: manualURL } },
    { name: "live", testMatch: "live-review.spec.ts", use: { baseURL: liveURL } },
  ],
  webServer: [
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3100",
      url: manualURL,
      env: { BRIEFREADY_LIVE: "0", GROQ_API_KEY: "" },
      timeout: 60_000,
    },
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3101",
      url: liveURL,
      env: { BRIEFREADY_LIVE: "1", GROQ_API_KEY: "" },
      timeout: 60_000,
    },
  ],
});
