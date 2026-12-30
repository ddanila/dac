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
  for (const program of ["calibration", "cascade", "sokoban", "maze", "game2048", "laser", "xonix", "junkyard", "seabattle", "chess", "chess4"]) {
    const read = name => readFileSync(new URL("../public" + base + program + "/" + name, import.meta.url));
    const manifest = JSON.parse(read("manifest.json"));
    for (const [file, hash] of Object.entries(manifest.sha256))
      expect(createHash("sha256").update(read(file)).digest("hex")).toBe(hash);
    const guide = JSON.parse(read(program + ".json"));
    if (program !== "calibration") {
      const live = JSON.parse(readFileSync(new URL(`../src/iskra-${program}.json`, import.meta.url)));
      expect(manifest.edition).toBe({cascade: "2.2", sokoban: "1.2", game2048: "1.2", chess: "1.3"}[program] ?? "1.1");
      expect(live.research).toBe(manifest.revision);
      expect(live.lines.join("\n") + "\n").toBe(read(program + ".txt").toString().replace(/^; ©.*\n/, ""));
      expect(read(program + ".txt").toString()).toContain("; " + live.credit + "\n");
      expect(guide.credit).toContain("Danila Sukharev, 2026");
      expect(live.contacts.length - 2).toBe(guide.contacts);
    }
    const steps = [...guide.rows.flatMap(r => r.steps), ...Object.values(guide.commands).flat()];
    for (const [sw, label] of new Map(steps.map(pair => [pair.join(":"), pair])).values())
      expect(legends[sw]).toContain(label);
  }
});

test("Phone guide bookmarks a checked group without the emulator", async ({page}) => {
  await page.setViewportSize({width: 360, height: 800});
  await page.goto("/iskra-1256.html#cascade");
  await page.locator("#cascade").getByRole("link", {name: "Type on a real Iskra"}).click();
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

test("Cascade and the practice guide keep separate bookmarks", async ({page}) => {
  await page.goto(base + "cascade/cascade.html");
  await expect(page.locator("#title")).toContainText("Cascade 2.2");
  // Only the current edition is hosted.
  await expect(page.locator("a[href*='cascade-']")).toHaveCount(0);
  await page.click("#next");
  await page.click("#next");
  await page.click("#other");
  await expect(page.locator("#position")).toHaveText("Statement 1 of 2");
  await page.click("#next");
  await page.click("#other");
  await expect(page.locator("#position")).toContainText("Statement 3 of");
  await page.click("#other");
  await expect(page.locator("#position")).toHaveText("Statement 2 of 2");
});

test("Russian П7 guide opens alongside the machine and its cassette lesson reloads", async ({ page }) => {
  await page.goto("/iskra-1256.html");
  const links = page.locator(".configuration .p7-guide a");
  await expect(links).toHaveCount(3);
  for (const link of await links.all()) {
    const url = new URL(await link.getAttribute("href"), page.url());
    if (!url.pathname.endsWith(".pdf")) continue;
    const response = await page.request.get(url.href);
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }

  const popup = page.waitForEvent("popup");
  await links.first().click();
  const book = await popup;
  await book.locator("input[type=search]").fill("Сохраним программу");
  await book.locator('#matches a[href="#37-tape"]').click();
  const program = await book.locator("#square-tape pre").first().innerText();
  await page.locator("#workbench").evaluate(panel => panel.open = true);
  await page.fill("#draft", program);
  await page.click("#run-draft");
  await expect(page.locator("#screen")).toContainText("49.000000");
  await page.locator("#cassette").evaluate(panel => panel.open = true);
  const download = page.waitForEvent("download");
  await page.click("#save-tape");
  await page.setInputFiles("#tape", await (await download).path());
  await expect(page.locator("#screen")).not.toContainText("49.000000");
  // СЧЕТ, ПУСК, 8, ПУСК on the 007-30 keyboard.
  for (const key of [77, 82, 9, 82])
    await page.locator(`#keys [data-switch="${key}"]`).click();
  await expect(page.locator("#screen")).toContainText("64.000000");
});
