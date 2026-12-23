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
  for (const folder of ["calibration", "cascade", "cascade-2.0", "cascade-1.3", "cascade-1.2", "cascade-1.1", "cascade-1.0"]) {
    const program = folder.split("-")[0];
    const read = name => readFileSync(new URL("../public" + base + folder + "/" + name, import.meta.url));
    const manifest = JSON.parse(read("manifest.json"));
    for (const [file, hash] of Object.entries(manifest.sha256))
      expect(createHash("sha256").update(read(file)).digest("hex")).toBe(hash);
    const guide = JSON.parse(read(program + ".json"));
    if (folder === "cascade") {
      const live = JSON.parse(readFileSync(new URL("../src/iskra-cascade.json", import.meta.url)));
      expect(manifest.edition).toBe("2.1");
      expect(live.research).toBe(manifest.revision);
      expect(live.lines.join("\n") + "\n").toBe(read("cascade.txt").toString());
      expect(live.contacts.length - 2).toBe(guide.contacts);
    }
    if (folder.startsWith("cascade-")) {
      // The original kit predates the edition field.
      expect(manifest.edition ?? "1.0").toBe(folder.slice(8));
      expect(guide.version).toBe(manifest.sha256["cascade.txt"].slice(0, 12));
    }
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
  const guide = await (await page.request.get(base + "cascade/cascade.json")).json();
  const end = guide.blocks[0].last;
  await jump(end);
  await page.check("#checked");
  await page.reload();
  await expect(page.locator("#checked")).toBeChecked();
  await page.click("#next");
  await expect(page.locator("#position")).toContainText("Statement " + (end + 1) + " of");
  await page.click("#back");
  await expect(page.locator("#checked")).toBeChecked();
  const branch = guide.rows.find(row => row.steps.some(([, label]) => label === "ПЕРЕХ"));
  await jump(branch.number);
  await expect(page.locator("#echo")).toHaveText(branch.echo);
  await expect(page.locator("#listing")).toHaveText(branch.listing ? "ЛИСТ shows " + branch.listing : "");
  await jump(Number(await page.locator("#number").getAttribute("max")));
  await page.click("#next");
  await expect(page.locator("#tape")).toContainText("ВВОД");
  const download = page.waitForEvent("download");
  await page.click("#pdf");
  expect((await download).suggestedFilename()).toBe("cascade.pdf");
  await page.click("#other");
  await expect(page.locator("#position")).toHaveText("Statement 1 of 2");
});

test("Cascade editions retain separate bookmarks", async ({page}) => {
  await page.goto(base + "cascade/cascade.html");
  await expect(page.locator("#title")).toContainText("Cascade 2.1");
  await page.click("#next");
  await page.click("#previous");
  await expect(page.locator("#position")).toContainText("Statement 1 of");
  await expect(page.locator("#title")).toContainText("Cascade 2.0");
  await page.click("#next");
  await page.click("#next");
  await page.goBack();
  await expect(page.locator("#position")).toContainText("Statement 2 of");
  await page.click("#classic");
  await expect(page.locator("#position")).toContainText("Statement 1 of");
  const classic = await (await page.request.get(base + "cascade-1.0/cascade.json")).json();
  const firstDifference = classic.rows.find(row => row.listing);
  await page.fill("#number", String(firstDifference.number));
  await page.click("#jump button");
  await expect(page.locator("#listing")).toContainText(firstDifference.listing);
  await page.goBack();
  await expect(page.locator("#position")).toContainText("Statement 2 of");
  await page.click("#previous");
  await expect(page.locator("#position")).toContainText("Statement 3 of");
  await page.goBack();
  await page.click("#classic");
  await expect(page.locator("#position")).toContainText("Statement " + firstDifference.number + " of");
});
