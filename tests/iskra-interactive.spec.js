import { test, expect } from "@playwright/test";
test.use({ actionTimeout: 15000 });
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
  await el("line").fill("4 for index = 1 to 30");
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
  await expect(page.locator("#lab-source")).toHaveValue(/for index = 1 to 30/);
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
  await expect(el("source")).toHaveValue(/input left/);
  await el("run").click();
  await expect(el("status")).toContainText("Enter a number");
  for (const key of ["13", "*", "4"]) {
    await el("line").fill(key);
    await el("line").press("Enter");
  }
  await expect(el("screen")).toContainText("52");
  await el("source").fill("word x\n1 WHILE 1\n2 X=X+1\n3 END");
  await el("run").click();
  await el("stop").click();
  await expect(el("status")).toContainText("Paused");
});
test("configuration switch and recoverable diagnostics", async ({ page }) => {
  await page.goto("/iskra-1256.html");
  await page.selectOption("#configuration", "interactive");
  await expect(page.locator("#fi-status")).toContainText("Ready");
  await page.fill("#fi-source", "10 word a=7/0");
  await page.click("#fi-run");
  await expect(page.locator("#fi-status")).toContainText(
    "Division by zero · line 10",
  );
  await page.selectOption("#configuration", "trainer");
  await expect(page.locator("#configuration")).toHaveValue("trainer");
});

test("strict checks keep the loaded draft intact and map host lines", async ({
  page,
}) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  const text =
    "// sum\nword Total = 1 // start\nfor index = 1 to 3\n    total += index\nend\nprint total";
  await expect(el("strict")).toBeChecked();
  await el("source").fill(text);
  await expect(el("color").locator(".comment")).toHaveCount(2);
  await el("run").click();
  await expect(el("screen")).toContainText("7", { timeout: 20000 });
  await expect(el("usage")).toContainText("Names 12 B");
  await expect(el("vars")).toContainText("total=7");
  await expect(el("source")).toHaveValue(text);
  await el("break").click();
  await el("run").click();
  await expect(el("status")).toContainText("line 4 · source 3");
  const original = await el("program").textContent();
  await el("source").fill("// typo\ntoatl = 1");
  await el("run").click();
  await expect(el("status")).toContainText("line 2: undeclared toatl");
  await expect(el("program")).toHaveText(original);
  await el("strict").uncheck();
  await el("source").fill("total += 5\nprint total");
  await el("run").click();
  await expect(el("screen")).toContainText("5");
  await el("native").click();
  await expect(page.locator("#lab-strict")).not.toBeChecked();
  await page.click("#lab-load");
  await expect(page.locator("#lab-build")).toContainText("ROM bytes", {
    timeout: 30000,
  });
  await el("strict").check();
  await el("source").fill(text);
  await el("native").click();
  await expect(page.locator("#lab-source")).toHaveValue(text);
  await expect(page.locator("#lab-strict")).toBeChecked();
});

test("numbered import and named array inspection", async ({ page }) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("source").fill("2 FOR I=1 UNTIL 3\n4 A[I]=I\n6 END\n8 PRINT A[3]");
  await el("import").click();
  await expect(el("source")).toHaveValue(/for i = 1 to 3/, { timeout: 20000 });
  await el("run").click();
  await expect(el("arrays")).toContainText("00 01 02 03");
  await expect(el("screen")).toContainText("3");
});
test("files may leave a loop early", async ({ page }) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("source").fill(
    "word sum = 0\nfor i = 1 to 20\n  if i == 3\n    continue\n  else if i > 5\n    break\n  end\n  sum += i\nend\nprint sum",
  );
  await el("run").click();
  await expect(el("screen")).toContainText("12");
});
