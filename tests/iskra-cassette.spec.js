import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("Recovered П7 programs print through the live machine", async ({ page }) => {
  await page.goto("/iskra-1256.html#recovered");
  const choice = page.locator("#reel-choice");
  const listing = page.locator("#reel-page");
  await expect(listing).toContainText("1989 ! 31 ! 23 ! 27");
  await page.click("#reel-compare");
  await expect(listing.locator(".alternate mark").first()).toHaveText("3");
  await expect(listing.locator(".selected mark").first()).toHaveText("2");
  await page.click("#reel-compare");
  const download = page.waitForEvent("download");
  await page.click("#reel-text");
  const text = await readFile(await (await download).path(), "utf8");
  expect(text).toMatch(/^; © Unknown author, c\. 1989\..*\nCEЛEKT\(1,80,80\)\n/);
  expect(text).toContain("ИTOГO: 5375");
  for (const [id, total, row] of [
    ["189", "5375", "1989 ! 31 ! 23 ! 27"],
    ["147", "5375", "1989 ! 31 ! 23 ! 37"],
    ["119", "3876", "1989 ! 23 ! 17 ! 19"],
    ["080", "3876", "1989 ! -- ! -- ! --"],
  ]) {
    await choice.selectOption(id);
    await expect(listing).toContainText(row);
    await page.click("#reel-play");
    await expect(page.locator("#paper")).toContainText(row);
    await expect(page.locator("#paper")).toContainText(total);
    await expect(page.locator("#state")).toHaveText("Ready");
    await expect(page.locator("#memory")).toHaveText("64");
    await page.click("#clear-paper");
  }
});

test("Cassette data and uncertain evidence remain distinct on small screens", async ({ page }) => {
  await page.setViewportSize({width:375,height:760});
  await page.goto("/iskra-1256.html?recording=035#recovered");
  await expect(page.locator("#reel-page")).toContainText("ПPИБOP 2A");
  await expect(page.locator("#reel-copies")).toContainText("0 (reconstructed)");
  await page.click("#reel-play");
  await expect(page.locator("#zones")).toHaveText("Zone position 33 of 33");
  await expect(page.locator("#screen")).not.toContainText("OШИБKA");
  for (const [id, text] of [["070","1980 ! 10"],["033","4.6000000E+01"]]) {
    await page.selectOption("#reel-choice", id);
    await expect(page.locator("#reel-page")).toContainText(text);
    await expect(page.locator("#reel-play")).toBeHidden();
    await expect(page.locator("#reel-tap")).toBeHidden();
    expect(await page.locator("#recovered").evaluate(n => n.scrollWidth <= n.clientWidth)).toBe(true);
  }
  await page.selectOption("#configuration","trainer");
  await expect(page.locator("#recovered")).toBeHidden();
});
