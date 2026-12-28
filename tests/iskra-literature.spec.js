import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const edition = JSON.parse(readFileSync(new URL("../src/iskra-literature.json", import.meta.url)));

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
  await expect(page.locator("#history-scans a")).toHaveCount(Object.keys(edition.sources).length);
  for (const {label, url} of Object.values(edition.sources).filter(row => row.label && (!row.file.endsWith(".pdf") || row.local))) {
    await expect(page.locator("#history-scans").getByRole("link", {name: label + " ↗", exact: true})).toHaveAttribute("href", url);
  }
  await expect(page.locator("#side2-file option")).toHaveCount(10);
  await expect(page.locator("#side2-info")).toContainText("repaired");
  await expect(page.locator("#side2-preview")).toContainText("SCREEN 0,1");
  await page.selectOption("#side2-file","nomer9");
  await expect(page.locator("#side2-info")).toContainText("truncated");
  await expect(page.locator("#literature button")).toHaveCount(0);
  await expect(page.locator("#program")).toHaveValue("library-03");
  expect(await page.locator("#literature").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
});

test("LPI listing exposes the original diagnostic and an editable repair", async ({page}) => {
  await page.goto("/iskra-1256.html?mode=trainer&program=history-ingot-print");
  await expect(page.locator("#program")).toHaveValue("history-ingot-print");
  await page.click("#play");
  const screen = page.locator("#screen");
  await expect(screen).toContainText(/0076 ERROR\s+NO/);
  await page.selectOption("#program", "history-ingot-heat");
  await page.click("#play");
  await expect(screen).toContainText("87.842");
  await expect(screen).toContainText("90.152");
  await expect(screen).toContainText("0017 STOP");
  await page.click("#replies summary");
  await page.fill("#inputs", "1\n1\n1\n10\n1\n0\n10\n100\n1\n0\n0\n0");
  await page.click("#play");
  await expect(screen).toContainText(/T=\s+10\.000/);
  await expect(screen).not.toContainText("90.152");
});

test("applied arithmetic runs from the catalog on 4 KiB", async ({page}) => {
  await page.goto("/iskra-1256.html?program=history-statistics");
  await expect(page.locator("#program")).toHaveValue("history-statistics");
  for (const [id, value] of [
    ["statistics","2.500"], ["sweep","10.000"], ["controller","1543"],
    ["wood-1","1.97601"], ["wood-2","1.68615"], ["wood-3","1.71979"],
    ["wood-4","1.37036"], ["survey","0.0006666"],
  ]) {
    await page.selectOption("#program","history-"+id);
    await page.click("#play");
    await expect(page.locator("#screen")).toContainText(value);
    await expect(page.locator("#ram")).toHaveValue("4");
  }
  // Rounded lengths for stations 129, 112 and 130 from the 1986 printer reconstruction.
  await page.click("#replies summary");
  await page.fill("#inputs", "269.394\n268.401\n268.308\n268.627\n267.455\n267.244\n19.135\n26.308\n19.054\n26.147");
  await page.click("#play");
  await expect(page.locator("#screen")).toContainText("0.7670000 0.9460000 1.0640000");
  await expect(page.locator("#screen")).toContainText("0.2420000-0.0042330");
});

test("compare equipment, step recordings and inspect sieve residuals", async ({page}) => {
  await page.setViewportSize({width:375,height:720});
  await page.goto("/iskra-1256.html#literature");
  await expect(page.locator("#equipment")).toContainText("005-36-01");
  await page.selectOption("#kit-b","5");
  await expect(page.locator("#equipment")).not.toContainText("005-36-01");
  await expect(page.locator("#equipment")).toContainText("015-40");
  await page.selectOption("#component","015-40");
  await expect(page.locator("#rating")).toContainText("100 VA · 20 kg");
  await expect(page.locator("#trace-value")).toContainText("configure");
  await page.selectOption("#instrument","industrial");
  await page.locator("#trace-step").fill("4");
  await expect(page.locator("#trace-value")).toContainText("ADC · sample · 1");
  await page.selectOption("#wood-kind","history-wood-4");
  await expect(page.locator("#sieve-plot meter")).toHaveCount(4);
  const columns = await page.locator("#sieve-plot meter").evaluateAll(bars => bars.map(b => b.offsetLeft));
  expect(new Set(columns).size).toBe(1);
  await expect(page.locator("#sieve-curves circle")).toHaveCount(4);
  await expect(page.locator("#sieve-curves polyline")).toHaveCount(2);
  await expect(page.locator("#sieve-fit")).toContainText("1.342, 0.158");
  await expect(page.locator("#sieve-open")).toHaveAttribute("href","?program=history-wood-4");
  await expect(page.locator("#program")).toHaveValue("library-03");
});

test("engineering sources distinguish a cost table, staged inputs and instrument evidence", async ({page}) => {
  await page.setViewportSize({width: 375, height: 750});
  await page.goto("/iskra-1256.html#literature");
  await expect(page.locator("#fund-result")).toContainText("1.8 m deep · 1.32 × 1.32 m · 259 kPa · 82 rubles");
  await page.locator("#fund-depth").fill("8");
  await expect(page.locator("#fund-result")).toContainText("111 rubles");
  await expect(page.locator("#namyv-data")).toContainText("1.1667");
  await page.selectOption("#namyv-section","50");
  await expect(page.locator("#namyv-data")).toContainText("0.4773");
  await expect(page.locator("#dron-node option")).toHaveCount(13);
  await expect(page.locator("#dron-counts")).toContainText("192 and 96");
  await page.selectOption("#dron-node","8");
  await expect(page.locator("#dron-numbers .current")).toHaveText("8");
  await expect(page.locator("#dron-group")).toContainText("КУ-1");
  await expect(page.locator("#program")).toHaveValue("library-03");
  expect(await page.locator("#engineering").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
});

test("engineering recordings replay with editable П7 input", async ({page}) => {
  await page.goto("/iskra-1256.html?program=history-fund");
  await expect(page.locator("#program")).toHaveValue("history-fund");
  for (const [id, value] of [
    ["fund", /1\.8000\d*\s+82\.000/], ["dron","192.000"],
    ["washout","12.8000"], ["namyv","0.75000"],
  ]) {
    await page.selectOption("#program","history-"+id);
    await page.click("#play");
    await expect(page.locator("#screen")).toContainText(value);
    await expect(page.locator("#ram")).toHaveValue("4");
  }
  await page.click("#replies summary");
  await page.fill("#inputs","2\n28\n40\n30");
  await page.click("#play");
  await expect(page.locator("#message")).toContainText("at least 3%");
  await page.fill("#inputs","25\n30\n35\n10");
  await page.click("#play");
  await expect(page.locator("#screen")).toContainText("1.16666");
});

test("Rostov exchange programs are credited and shown as original listings", async ({page}) => {
  await page.setViewportSize({width: 375, height: 750});
  await page.goto("/iskra-1256.html#literature");
  const panel = page.locator("#rostov"), source = page.locator("#rostov-source");
  await expect(panel).toContainText("А. П. Ростов");
  await expect(source).toContainText("90 FOR I=0 TO N");
  await page.selectOption("#rostov-file", "IS.Q");
  await expect(source).toContainText("90 FOR I=1 TO N");
  await expect(page.locator("#rostov-download")).toHaveAttribute("href", /rostov\/IS\.Q$/);
  const image = panel.locator("img");
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBe(741);
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
});

test("international laboratory programs run on the historical П7 machine", async ({page}) => {
  await page.goto("/iskra-1256.html?program=history-germanium");
  for (const [id,result] of [
    ["germanium", "0.79900"], ["moisture","0.21883"], ["aperture","13.453"],
    ["scanner","866.66"], ["prominence","0.80000"], ["wedge","1.1316"],
    ["clouds",/2\.00000\d*\s+2\.00000\d*\s+7\.00000/], ["event","60.000"], ["kinetics","0.34657"]
  ]) {
    await page.selectOption("#program", "history-"+id);
    await expect(page.locator("#hint")).toContainText("Reconstruction");
    await page.click("#play");
    await expect(page.locator("#screen")).toContainText(result);
    await expect(page.locator("#message")).toBeEmpty();
  }
  await page.locator("#replies summary").click();
  await page.fill("#inputs","160\n96\n64\n48\n40\n1");
  await page.click("#play");
  await expect(page.locator("#screen")).toContainText("0.69314");
});

test("laboratory plots compare observations without resetting the machine", async ({page}) => {
  await page.goto("/iskra-1256.html#literature");
  const gap = page.locator("#gap-value"), scan = page.locator("#scan-value");
  await expect(page.locator("#cloud-value")).toContainText("Water 9 a.u. · On limit · excluded");
  await page.locator("#cloud-tick").press("ArrowLeft");
  await expect(page.locator("#cloud-value")).toContainText("Water 7 a.u. · Region 1");
  await expect(gap).toContainText("Full fit 0.7990 eV");
  await page.selectOption("#gap-first", "9");
  await expect(gap).toContainText("Select different readings");
  await page.selectOption("#gap-last", "1");
  await expect(gap).toContainText("Two points");
  await expect(scan).toContainText("427.78 mV");
  await page.selectOption("#scan-align","aligned");
  await expect(scan).toContainText("Aligned peak 1305.0 mV");
  await page.selectOption("#scan-range","1");
  await expect(scan).toContainText("42.78 mV");
  await expect(scan).toContainText("130.5 mV");
  await expect(page.locator("#program")).toHaveValue("library-03");
  await page.setViewportSize({width:375,height:720});
  expect(await page.locator("#laboratory").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  await page.locator('#laboratory a[href="?program=history-scanner"]').click();
  await expect(page.locator("#program")).toHaveValue("history-scanner");
});
