import { readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The app under test talks to the LOCAL Supabase only (.env.test).
// Process env beats Next's own .env loading, so .env / .env.local
// (cloud dev project keys) never reach the test server.
const testEnv = Object.fromEntries(
  readFileSync(".env.test", "utf8")
    .split("\n")
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)])
);

// Wompi in fake mode (no calls to Wompi); the secret only signs the
// webhooks e2e/wompi-billing.spec.mjs plays. Defaults, in case .env.test
// (not in git) predates them.
//
// WOMPI_LIVE=1 instead uses the real credentials from .env
// (WOMPI_APP_ID / WOMPI_API_SECRET), so links are created in Wompi.
if (process.env.WOMPI_LIVE === "1") {
  const env = Object.fromEntries(
    readFileSync(".env", "utf8")
      .split("\n")
      .filter((line) => /^WOMPI_[A-Z_]+=/.test(line))
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")])
  );
  testEnv.WOMPI_FAKE = "0";
  testEnv.WOMPI_CLIENT_ID = env.WOMPI_APP_ID ?? env.WOMPI_CLIENT_ID;
  testEnv.WOMPI_CLIENT_SECRET = env.WOMPI_API_SECRET ?? env.WOMPI_CLIENT_SECRET;
  testEnv.WOMPI_LIVE = "1";
  process.env.WOMPI_CLIENT_SECRET = testEnv.WOMPI_CLIENT_SECRET;
} else {
  testEnv.WOMPI_FAKE ??= "1";
  testEnv.WOMPI_CLIENT_ID ??= "test-app";
  testEnv.WOMPI_CLIENT_SECRET ??= "test-wompi-secret";
}

// Students' online payments (backlog 007 + 012). N1co's API is played by
// the spec itself on this port; emails go to the local Mailpit.
testEnv.PAYMENT_KEYS_SECRET ??= Buffer.alloc(32, 7).toString("base64");
testEnv.N1CO_API_URL ??= "http://127.0.0.1:3199/api";
testEnv.MAILPIT_URL ??= "http://127.0.0.1:54324";
testEnv.CRON_SECRET ??= "test-cron-secret";

// Signed out, plain localhost is English in the tests (the app's default
// is Spanish); sv.localhost is the Spanish one.
testEnv.DEFAULT_MARKET ??= "us";

// The specs (e.g. isolation.spec) read the same keys.
for (const [k, v] of Object.entries(testEnv)) process.env[k] ??= v;

// E2E_PORT: another port when 3100 is taken. Each has its own build dir
// (Next locks it).
const PORT = Number(process.env.E2E_PORT ?? 3100);
process.env.E2E_PORT = String(PORT);
testEnv.NEXT_PUBLIC_APP_URL = `http://localhost:${PORT}`;
process.env.NEXT_PUBLIC_APP_URL = testEnv.NEXT_PUBLIC_APP_URL;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // Dev-server pages compile on first visit; under a full parallel run
  // that can take longer than the 5 s default.
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.mjs/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { ...testEnv, NEXT_DIST_DIR: PORT === 3100 ? ".next-e2e" : `.next-e2e-${PORT}` },
  },
});
