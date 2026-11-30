import { historicalFontHash } from "./historical-screen.js";
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import manifest from "../src/robotron-media.json" with { type: "json" };

test("bundled historical media retains its documented identities", async () => {
  expect(historicalFontHash).toBe("9d0fd4ea9f5c5bae766d5dfb09813a20938c039907ebac92961a9569fc82ca47");
  for (const f of manifest.files) {
    const data = await readFile(
      new URL(`../public/media/robotron/${f.file}`, import.meta.url),
    );
    expect(data.length).toBe(f.size);
    expect(createHash("sha256").update(data).digest("hex")).toBe(f.sha256);
  }
});

// Real OS boot, DIR input and disk export: deployment-smoke.spec.js.
// Physical 3D click/drag/cancel routing: keyboard-gestures.spec.js.
// Keep these independent so software WebGL does not starve the live emulator.

test("corrupt historical media is rejected and the diagnostic can recover", async ({
  page,
}) => {
  await page.route("**/media/robotron/s550.bin*", (route) =>
    route.fulfill({ body: Buffer.alloc(2048) }),
  );
  await page.goto("/");
  await expect(page.locator("#error")).toContainText("integrity check failed");
  await expect(page.locator("#power")).toBeDisabled();
  await page.locator("#media-controls summary").click();
  await page.locator("#demo").click();
  await expect(page.locator("#power")).toBeEnabled();
  await expect(page.locator("#media-label")).toHaveText("DAC diagnostic ROM");
});
