import { defineConfig } from "@playwright/test";

const manualURL = "http://127.0.0.1:3100";
const liveURL = "http://127.0.0.1:3101";
const reviewerURL = "http://127.0.0.1:3102";
const hostedReviewer = process.env.BRIEFREADY_REVIEWER_URL;

export default defineConfig({
  testDir: "./tests/e2e",
  use: { channel: process.env.PLAYWRIGHT_CHANNEL },
  projects: [
    { name: "manual", testMatch: "manual-preview.spec.ts", use: { baseURL: manualURL } },
    { name: "live", testMatch: "live-review.spec.ts", use: { baseURL: liveURL } },
    { name: "reviewer", testMatch: "reviewer.spec.ts", use: { baseURL: hostedReviewer ?? reviewerURL } },
  ],
  webServer: hostedReviewer ? [] : [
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
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3102",
      url: reviewerURL,
      env: { BRIEFREADY_PUBLIC_DEMO: "1", BRIEFREADY_LIVE: "1", GROQ_API_KEY: "unused-browser-test-fixture" },
      timeout: 60_000,
    },
  ],
});
