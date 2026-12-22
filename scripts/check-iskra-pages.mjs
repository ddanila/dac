// Exercise the generated distribution. The development server deliberately
// keeps the original exports, so ordinary smoke tests cannot cover this path.
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 875 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // Both the initial request and the cache-bypassing retry must fail closed.
  await page.route("**/trace.wasm*", route => route.fulfill({ body: "broken" }), { times: 2 });
  await page.goto(server.resolvedUrls.local[0] + "iskra-1256.html?firmware=p7&pc=0375#machine-code");
  const panel = page.locator("#lab-research");
  const journey = panel.locator(".fw-journey");
  const cards = journey.locator(".path-cards");
  await panel.getByLabel("Recorded session").selectOption({ label: "probe-add" });
  await panel.locator("article").getByText(/First visit/).click();
  await panel.getByText("Follow this visit").click();
  await expect(journey).toContainText("Could not load the matching Iskra trace.wasm");
  await journey.getByText("Retry").click();
  await expect(cards).toContainText("Browser replay");
  await expect(cards).toContainText("$0375");
  await panel.getByLabel("Firmware image").selectOption("trainer");
  await journey.getByText(/Follow execution/).click();
  await expect(cards).toContainText("Browser replay");
  await journey.getByLabel("Trace program").selectOption("scan-page");
  await expect(cards).toContainText("Bounded circuit recording");
  expect(errors).toEqual([]);
  console.log("Matched both browser replays, damaged module retry and saved prefix");
} finally {
  await browser?.close();
  await server.close();
}
