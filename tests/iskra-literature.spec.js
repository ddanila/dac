import { test, expect } from "@playwright/test";

test("Iskra historical applications run on the measured museum machine", async ({page}) => {
  await page.goto("/iskra-1256.html?program=history-nord-table-3");
  const choice = page.locator("#program");
  await expect(choice).toHaveValue("history-nord-table-3");
  for (const [id, value] of [
    ["nord-table-3", "6.01352"], ["nord-background", "105.000"],
    ["nord-single", "1092.000"], ["nord-rescan", "15.66545"],
    ["nord-ratio", "6.40000"], ["link-poll", /\s2\s*:/], ["link-read", "2.00000"],
  ]) {
    await choice.selectOption("history-"+id);
    await expect(page.locator("#hint")).toContainText("Reconstruction");
    await page.click("#play");
    await expect(page.locator("#screen")).toContainText(value);
    await expect(page.locator("#message")).toBeEmpty();
  }
  await choice.selectOption("history-nord-ratio");
  await page.click("#replies summary");
  await page.fill("#inputs", "10\n1092\n100\n9\n900\n100\n9");
  await page.click("#play");
  await expect(page.locator("#diagnostic")).toContainText("Division by zero");
  await page.selectOption("#configuration", "trainer");
  for (const [id,value] of [
    ["history-linear","40.0"], ["history-branch","9.0"], ["history-loop","55"],
    ["history-physics","19.60"], ["history-table",/4\s+16/], ["history-drawing","*****"],
    ["f86-root","1.41456"], ["f86-simp","0.333333"],
  ]) {
    await choice.selectOption(id);
    await page.click("#play");
    await expect(page.locator("#screen")).toContainText("0017 STOP");
    await expect(page.locator("#screen")).toContainText(value);
  }
  await page.selectOption("#configuration", "standard");
  await expect(choice).toHaveValue("library-03");
  await expect(page.locator("#ram")).toHaveValue("4");
});

test("Iskra Side 2 stays read-only and marks damaged recordings", async ({page}) => {
  await page.setViewportSize({width:375,height:720});
  await page.goto("/iskra-1256.html#literature");
  await expect(page.locator("#history-scans a")).toHaveCount(5);
  await expect(page.locator("#side2-file option")).toHaveCount(10);
  await expect(page.locator("#side2-info")).toContainText("repaired");
  await expect(page.locator("#side2-preview")).toContainText("SCREEN 0,1");
  await page.selectOption("#side2-file","nomer9");
  await expect(page.locator("#side2-info")).toContainText("truncated");
  await expect(page.locator("#literature button")).toHaveCount(0);
  await expect(page.locator("#program")).toHaveValue("library-03");
  expect(await page.locator("#literature").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
});
