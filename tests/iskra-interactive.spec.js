import { test, expect } from "@playwright/test";
async function visit(page) {
  page.on("pageerror", (err) => console.error(err.message));
  await page.goto("/iskra-1256.html?mode=interactive");
  await expect(page.locator("#fi-status")).toContainText("Ready");
}
test("guest edits, breakpoints, continuation and native handoff", async ({
  page,
}) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("run").click();
  await expect(el("screen")).toContainText("210");
  await el("line").fill("4 FOR I=1 UNTIL 30");
  await el("line").press("Enter");
  await expect(el("source")).toHaveValue(/30/);
  await el("break").click();
  await el("run").click();
  await expect(el("status")).toContainText("Paused · line 4");
  await el("step").click();
  await expect(el("status")).toContainText("Paused · line 6");
  await el("cont").click();
  await expect(el("screen")).toContainText("465");
  await el("native").click();
  await expect(page.locator("#lab-source")).toHaveValue(/lim4/);
  await page.click("#lab-load");
  await expect(page.locator("#lab-build")).toContainText("ROM bytes", {
    timeout: 30000,
  });
});
test("local file round trip, numeric input and STOP", async ({ page }) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("example").selectOption("calculator");
  await el("insert").click();
  const saved = page.waitForEvent("download");
  await el("save").click();
  const path = await (await saved).path();
  await el("new").click();
  await el("upload").setInputFiles(path);
  await expect(el("source")).toHaveValue(/INPUT X/);
  await el("run").click();
  await expect(el("status")).toContainText("Enter a number");
  for (const key of ["13", "*", "4"]) {
    await el("line").fill(key);
    await el("line").press("Enter");
  }
  await expect(el("screen")).toContainText("52");
  await el("source").fill("1 WHILE 1\n2 X=X+1\n3 END");
  await el("run").click();
  await el("stop").click();
  await expect(el("status")).toContainText("Paused");
});
test("configuration switch and recoverable diagnostics", async ({ page }) => {
  await page.goto("/iskra-1256.html");
  await page.selectOption("#configuration", "interactive");
  await expect(page.locator("#fi-status")).toContainText("Ready");
  await page.fill("#fi-source", "10 A=7/0");
  await page.click("#fi-run");
  await expect(page.locator("#fi-status")).toContainText(
    "Division by zero · line 10",
  );
  await page.selectOption("#configuration", "trainer");
  await expect(page.locator("#configuration")).toHaveValue("trainer");
});
