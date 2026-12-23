import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const base = "/iskra-1256/distribution/";
test("Stock П7 kits match their manifests and 007-30 keyboard", async ({page}) => {
  await page.goto("/iskra-1256.html#cascade");
  const controls = page.locator("[data-switch]");
  await expect(controls.first()).toBeAttached();
  const legends = await controls.evaluateAll(buttons =>
    Object.fromEntries(buttons.map(b => [b.dataset.switch, b.title])));
  for (const program of ["calibration", "cascade"]) {
    const read = name => readFileSync(new URL("../public" + base + program + "/" + name, import.meta.url));
    const manifest = JSON.parse(read("manifest.json"));
    for (const [file, hash] of Object.entries(manifest.sha256))
      expect(createHash("sha256").update(read(file)).digest("hex")).toBe(hash);
    const guide = JSON.parse(read(program + ".json"));
    const steps = [...guide.rows.flatMap(r => r.steps), ...Object.values(guide.commands).flat()];
    for (const [sw, label] of new Map(steps.map(pair => [pair.join(":"), pair])).values())
      expect(legends[sw]).toContain(label);
  }
});

test("Phone guide bookmarks a checked group without the emulator", async ({page}) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.goto("/iskra-1256.html#cascade");
  await page.getByRole("link", {name: "Type on a real Iskra"}).click();
  await expect(page.locator("#position")).toContainText("Statement 1 of");
  await page.locator(".key").nth(1).click();
  await expect(page.locator("#hint")).toContainText("НИЖНИЙ РЕГИСТР + Е");
  await expect(page.locator("#map rect[fill='#ad4215']")).toHaveCount(2);
  const jump = async n => {
    await page.fill("#number", String(n));
    await page.click("#jump button");
    await expect(page.locator("#position")).toContainText("Statement " + n + " of");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  };
  await jump(6);
  await page.check("#checked");
  await page.reload();
  await expect(page.locator("#checked")).toBeChecked();
  await page.click("#next");
  await expect(page.locator("#position")).toContainText("Statement 7 of");
  await page.click("#back");
  await expect(page.locator("#checked")).toBeChecked();
  await jump(18);
  await expect(page.locator("#listing")).toContainText("П3");
  await jump(Number(await page.locator("#number").getAttribute("max")));
  await page.click("#next");
  await expect(page.locator("#tape")).toContainText("ВВОД");
  const download = page.waitForEvent("download");
  await page.click("#pdf");
  expect((await download).suggestedFilename()).toBe("cascade.pdf");
  await page.click("#other");
  await expect(page.locator("#position")).toHaveText("Statement 1 of 2");
});
