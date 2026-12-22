import { test, expect } from "@playwright/test";

for (const width of [390,1280]) {
  test("Independent Iskra research replay at "+width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/iskra-1256.html#research");
    const panel = page.locator("#research-results");
    await expect(panel.getByRole("button",{name:"Firmware quirks"})).toBeVisible();
    const cases = panel.getByLabel("Program experiment");
    await cases.selectOption("boolean-3-2-1-4");
    await expect(panel).toContainText("$223F");
    await panel.getByRole("button",{name:/Replay on/}).click();
    await expect(panel).toContainText("Verified CRT replay");
    await expect(panel).toContainText("1.00000000100");
    await panel.getByRole("button",{name:"П7 reconstruction"}).click();
    await expect(panel).toContainText("$225A");
    await panel.getByRole("button",{name:/^\$225A/}).press("ArrowRight");
    await expect(panel).toContainText("$225B");
    const input=panel.getByLabel("П7 address in hex");
    await input.fill("21f8");
    await expect(panel).toContainText("Circuit disagreement");
    await input.fill("22ff");
    await expect(panel).toContainText("observed guard");
    await panel.getByRole("button",{name:"Configurations"}).click();
    await cases.selectOption("precedence-64");
    await expect(panel).toContainText("native only");
    await panel.getByRole("button",{name:"Historical listings"}).click();
    await panel.getByRole("button",{name:/Replay on/}).press("Enter");
    await expect(panel).toContainText("Verified CRT replay");
    await panel.getByRole("button",{name:"Questions"}).click();
    await panel.getByLabel("Research status").selectOption("physical");
    await expect(panel).toContainText("E22");
    expect(await panel.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThan(2);
  });
}
