import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const programs = JSON.parse(
  readFileSync(new URL("../src/iskra-ino.json", import.meta.url)),
);
test("Magazine lessons run as keyboard replays in П7", async ({ page }) => {
  await page.goto("/iskra-1256.html?program=history-miass");
  await expect(page.locator("#program")).toHaveValue("history-miass");
  for (const p of programs) {
    await page.selectOption("#program", p.id);
    const modern = ["history-ukhta", "history-kasmon", "history-inpo"].includes(
      p.id,
    );
    expect(p.kind).toBe(modern ? "modern" : "adapted");
    expect(p.credit).toContain("LLM, Danila Sukharev, 2027");
    expect(p.credit).toContain(
      p.id === "history-lottery"
        ? "Микропроцессорные средства и системы"
        : "Информатика и образование",
    );
    await expect(page.locator("#hint")).toContainText(
      modern ? "Modern program" : "Adapted program",
    );
    await expect(page.locator("#credit")).toHaveText(p.credit);
    await expect(page.locator("#listing")).toHaveText(
      ["; " + p.credit, ...p.lines].join("\n"),
    );
    await page.click("#play");
    await expect(page.locator("#screen")).toContainText(p.expected);
    await expect(page.locator("#message")).toBeEmpty();
  }
});
test("Classroom exercises keep the printed results on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto("/iskra-school.html");
  await expect(page.locator("#reading")).toContainText("18 strokes");
  await expect(page.locator("#trace")).toContainText("9.000");
  await page.click("#star summary");
  const original = page.locator("#printed-test");
  await expect(original).toContainText("ЗВЕЗДА(9,30,20,B)");
  await page.fill("#b", "5");
  await page.click("#call button");
  await expect(page.locator("#reading")).toContainText("999");
  await expect(original).toContainText("ЗВЕЗДА(9,30,20,B)");
  await expect(page.locator("#trace")).toContainText("ЗВЕЗДА(9,5,20,B)");
  await page.click("#call button[type=reset]");
  await expect(page.locator("#reading")).toContainText("18 strokes");
  await page.selectOption("#model", "2");
  await expect(page.locator("#table")).toContainText("стоять");
  await page.fill("#answer", "отношений");
  await expect(page.locator("#score")).toContainText("0%");
  await expect(page.locator("#stats")).toContainText("16.329932");
  await page.selectOption("#task", "8");
  await page.locator("#frame").press("End");
  await expect(page.locator("#grid")).toContainText("лиса алиса");
  await expect(page.locator("#kite")).toBeHidden();
  await page.click("#no");
  await expect(page.locator("#kite")).toBeVisible();
  await page.selectOption("#problem", "1");
  await page.fill("#values", "2");
  await page.click("#guess button");
  await expect(page.locator("#grade")).toContainText("excellent");
  await page.click("#round");
  await page.click("#network button");
  await expect(page.locator("#network tr").nth(1)).toContainText("Зачёт");
  await expect(page.locator("#network tr").nth(2)).toContainText("Глазомер");
  await expect(page.locator("#bytes")).toContainText("12288");
  await expect(page.locator("#programs a")).toHaveCount(programs.length);
  await expect(page.locator("#programs .byline")).toHaveText(
    programs.map((p) => p.credit),
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});
test("Workstation operations follow the magazine scenarios", async ({
  page,
}) => {
  await page.goto("/iskra-school.html#stations");
  for (const word of ["CH4", "3", "C2H4", "6", "C4H10"]) {
    await page.fill("#response", word);
    await page.click("#chem button");
  }
  await expect(page.locator("#mark")).toContainText("5 / 5");
  await page.selectOption("#station", "1");
  await page.click("#file button");
  await expect(page.locator("#filing")).toContainText("Manual");
  await page.fill("#number", "102");
  await page.click("#file button");
  await expect(page.locator("#cases tr").nth(2)).toContainText("Filed");
  await page.selectOption("#station", "2");
  await page.selectOption("#device", "6");
  await expect(page.locator("#setting")).toContainText("−90.5°");
  await page.selectOption("#station", "3");
  await expect(page.locator("#state")).toContainText("20 min ✓");
  await expect(page.locator("#array")).toContainText("5000 writes");
});

test("Copying a credited listing preserves the notice without typing it", async ({
  page,
}) => {
  const p = programs.find((p) => p.id === "history-miass");
  await page.goto("/iskra-1256.html?program=" + p.id);
  await page.click("#workbench summary");
  await page.click("#copy-listing");
  await expect(page.locator("#draft")).toHaveValue(
    ["; " + p.credit, ...p.lines].join("\n"),
  );
  await page.click("#run-draft");
  await expect(page.locator("#screen")).toContainText(p.expected);
  await expect(page.locator("#message")).toBeEmpty();
});

test("МПСС and СИМВОЛ follow-ups on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto("/iskra-school.html");
  await page.selectOption("#model", "11");
  await expect(page.locator("#table tr").last()).toContainText("кухонь");
  await page.selectOption("#model", "16");
  await expect(page.locator("#table tr").last()).toContainText("р′ег′ент");
  await page.selectOption("#model", "17");
  await expect(page.locator("#table tr").last()).toContainText("ре′гент");
  await expect(page.locator("#table tr").last()).not.toContainText("*");
  for (const answer of [
    "015-11",
    "A3",
    "Protect exceptions first",
    "Cassette",
    "Print",
  ])
    await page.getByRole("radio", { name: answer, exact: true }).check();
  await page.click("#lottery-form button");
  await expect(page.locator("#grade-result")).toContainText(
    "7 / 7 points · grade 5.00",
  );
  await expect(page.locator("#print-grade")).toBeVisible();
  await page.click("#reshuffle");
  await expect(page.locator("#print-grade")).toBeHidden();
  await expect(page.locator("#paper :checked")).toHaveCount(0);
  await page.selectOption("#format", "A5");
  await page.selectOption("#document-kind", "spec");
  await page.selectOption("#sheet-number", "Later");
  await expect(page.locator("#dispatch")).toContainText("П12 → П9 → П7");
  await page.fill("#drawing-id", "А & Б");
  await page.click("#pen-back");
  await expect(page.locator("#blueprint line[visibility=hidden]")).toHaveCount(
    1,
  );
  const svg = decodeURIComponent(
    await page.locator("#save-sheet").getAttribute("href"),
  );
  expect(svg).toContain('height="148mm"');
  expect(svg).toContain("А &amp; Б");
  expect(svg).not.toContain('visibility="hidden"');
  await page.selectOption("#channel", "1");
  await expect(page.locator("#signal")).toContainText("015-11 ADC");
  await page.check("#return-path");
  await expect(page.locator("#signal")).toContainText("015-10 DAC");
  await expect(page.locator("#basic-result")).toHaveText("4");
  await page.fill("#basic-source", "10 PRINT 5/0");
  await page.click("#run-basic");
  await expect(page.locator("#basic-result")).toHaveText("Деление на ноль");
  expect(
    await page.locator("#basic-source").evaluate((e) => e.selectionStart),
  ).toBe(10);
  await page.click("#reset-basic");
  await expect(page.locator("#basic-result")).toHaveText("4");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});

test("Both magazine collections run without overflow on a phone", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto("/iskra-workshop.html");
  for (const n of ["1256", "226"]) {
    await page.click("#to" + n);
    await expect(page.locator("#to" + n)).toHaveAttribute(
      "aria-current",
      "page",
    );
    const links = await page
      .locator("#choices a")
      .evaluateAll((nodes) => nodes.map((a) => [a.hash, a.textContent]));
    expect(links.length).toBeGreaterThan(8);
    for (const [hash, name] of links) {
      await page.click('#choices a[href="' + hash + '"]');
      await expect(page.locator("#heading")).toHaveText(name);
      await expect(page.locator("#display")).not.toHaveClass("error", {
        timeout: 300,
      });
      expect(await page.locator("#display").textContent()).toBeTruthy();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name,
      ).toBe(375);
    }
  }
  expect(errors).toEqual([]);
});
test("Magazine editors, sample trajectories and timer", async ({ page }) => {
  await page.goto("/iskra-workshop.html#raya");
  await expect(page.locator("#display")).toContainText("18 strokes");
  await page.fill("#fields textarea", "АЛГ А\nНАЧ\nРИСУЙ\nВПЕРЕД(10)\nКОН");
  await page.click("#run");
  await expect(page.locator("#display")).toContainText("1 stroke");
  await page.click("#reset");
  await expect(page.locator("#display")).toContainText("18 strokes");
  await page.click('a[href="#dock"]');
  await expect(page.locator("#display")).toContainText("Docked");
  await page.click("#to226");
  await expect(page.locator("#display")).toContainText("5 / 5");
  await page.click("#clock");
  for (const key of "2123213322") await page.keyboard.press(key);
  await expect(page.locator("#clock")).toBeEnabled();
  await expect(page.locator("#display")).toContainText("5 / 5");
  await page.click('a[href="#cpm"]');
  await expect(page.locator("#display")).toContainText("OK");
});
