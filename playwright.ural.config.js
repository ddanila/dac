import { defineConfig } from "@playwright/test";

// No webServer. Each test copies the release candidate into an empty directory.
export default defineConfig({
  testDir: "tests",
  testMatch: "ural.spec.js",
  grep: /@standalone/,
  timeout: 180000,
  expect: { timeout: 15000 },
  workers: 1,
  use: { offline: true, reducedMotion: "reduce" },
  projects: ["chromium", "firefox", "webkit"].map(browserName => ({
    name: browserName,
    use: { browserName },
  })),
});
