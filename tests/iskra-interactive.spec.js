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
  await el("line").fill("2 for index = 1 to 30");
  await el("line").press("Enter");
  await expect(el("source")).toHaveValue(/30/);
  await expect(el("status")).toHaveText("Ready");
  await el("at").fill("2");
  await el("break").click();
  await expect(el("breaks")).toHaveText("2");
  await el("run").click();
  await expect(el("status")).toContainText("Paused · line 2");
  await el("step").click();
  await expect(el("status")).toContainText("Paused · line 3");
  await el("line").fill("? total = 1000");
  await el("line").press("Enter");
  await expect(el("vars")).toContainText("total=1000");
  await el("line").fill("? total = 0");
  await el("line").press("Enter");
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
  await expect(el("dirty")).toHaveText("Source matches the machine.");
  for (const key of ["13", "*", "4"]) {
    await el("line").fill(key);
    await el("line").press("Enter");
  }
  await expect(el("screen")).toContainText("52");
  await el("source").fill("word x\nwhile true\n  x += 1\nend");
  await el("run").click();
  await el("stop").click();
  await expect(el("status")).toContainText("Paused");
});
test("configuration switch and recoverable diagnostics", async ({ page }) => {
  await page.goto("/iskra-1256.html");
  await page.selectOption("#configuration", "interactive");
  await expect(page.locator("#fi-status")).toContainText("Ready");
  await page.fill("#fi-source", "// zero\nword a = 7\na /= a - 7");
  await page.click("#fi-run");
  await expect(page.locator("#fi-status")).toContainText(
    "Division by zero · line 2 · source 3",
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
  await expect(el("usage")).toContainText("names");
  await expect(el("vars")).toContainText("total=7");
  await expect(el("source")).toHaveValue(text);
  await el("break").click();
  await el("run").click();
  await expect(el("status")).toContainText("line 3 · source 4");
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

test("arrays, tables and edits by line number", async ({ page }) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("source").fill(
    'byte small[4]\nword large[3]\nsmall[3] = 200\nlarge[1] = 1000\nprint "SUM ", small[3] + large[1] : 6',
  );
  await el("run").click();
  await expect(el("screen")).toContainText("SUM   1200");
  await expect(el("arrays")).toContainText("small[4]");
  await expect(el("arrays")).toContainText("00 00 00 c8");
  await expect(el("arrays")).toContainText("0  1000     0");
  await el("line").fill("4+large[2] = 5");
  await el("line").press("Enter");
  await expect(el("program")).toContainText("5 LARGE[2] = 5");
  await expect(el("source")).toHaveValue(/1000\nlarge\[2\] = 5\nprint/);
  await expect(el("status")).toHaveText("Ready");
  await el("line").fill("5");
  await el("line").press("Enter");
  await expect(el("program")).not.toContainText("LARGE[2]");
});
test("a running program looks for keys at its original speed", async ({
  page,
}) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("source").fill(
    'byte k\nword n\nrepeat\n  wait 100\n  n += 1\n  poll k\nuntil k != 255\nprint "KEY ", k\n',
  );
  await el("run").click();
  await expect(el("status")).toHaveText("Running…");
  await page.waitForTimeout(1000);
  await el("pad").getByRole("button", { name: "7", exact: true }).click();
  await expect(el("screen")).toContainText("KEY 7");
  const passes = Number((await el("vars").textContent()).match(/n=(\d+)/)[1]);
  expect(passes).toBeGreaterThan(5);
  expect(passes).toBeLessThan(40);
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
test("a ported game plays from the keyboard", async ({ page }) => {
  await page.goto("/iskra-1256.html?mode=interactive&program=motion");
  const el = (k) => page.locator("#fi-" + k);
  await expect(el("status")).toContainText("Ready");
  await el("run").click();
  await expect(el("status")).toHaveText("Running…");
  await expect(el("screen")).toContainText("++", { timeout: 20000 });
  await expect(el("vars")).toContainText("x=8");
  await page.keyboard.press("ArrowRight");
  await expect(el("vars")).toContainText("x=10");
  await el("stop").click();
});
test("a program reads a text", async ({ page }) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("source").fill(
    'byte name[6]\ninput name[0 : 6]\nput "<", name[0 : 6], ">"\nprint\n',
  );
  await el("run").click();
  await expect(el("status")).toHaveText("Enter a text");
  await el("line").fill("Мир 1");
  await el("line").press("Enter");
  await expect(el("screen")).toContainText("<МИР 1 >");
});
test("negative numbers are entered, shown and compared", async ({ page }) => {
  await page.goto("/iskra-1256.html?mode=interactive&program=frost");
  const el = (k) => page.locator("#fi-" + k);
  await expect(el("status")).toContainText("Ready");
  await el("run").click();
  for (const [wait, text] of [
    ["Enter a text", "MO"],
    ["Enter a number", "-7"],
    ["Enter a text", "TU"],
    ["Enter a number", "4"],
  ]) {
    await expect(el("status")).toHaveText(wait);
    await el("line").fill(text);
    await el("line").press("Enter");
  }
  await expect(el("vars")).toContainText("lowest=-7");
  await expect(el("status")).toHaveText("Enter a text");
  await el("line").fill("0");
  await el("line").press("Enter");
  await expect(el("screen")).toContainText("AVERAGE -1");
  await expect(el("screen")).toContainText("COLDEST MO -7, 7 BELOW ZERO");
});
test("fractions are entered and shown as FAST prints them", async ({
  page,
}) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("source").fill(
    "fraction x\nfraction t[3]\ninput x\nt[1] = x / 3 // cut\nt[2] = sqrt(2.0) * 1.5E12\nprint x : 8.3\nprint t[1]\n",
  );
  await expect(el("color").locator(".number").last()).toHaveText("1");
  await el("run").click();
  await expect(el("status")).toHaveText("Enter a number");
  await el("line").fill("-2.5E-3");
  await el("line").press("Enter");
  await expect(el("screen")).toContainText("-0.00083333333");
  await expect(el("vars")).toContainText("x=-0.0025");
  await expect(el("arrays")).toContainText("-0.00083333333");
  await expect(el("arrays")).toContainText("2.1213204E12");
});
test("a program prints on paper", async ({ page }) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  await el("source").fill(
    'output 12\nfor i = 1 to 3\n    print "ЧИСЛО ", i * i : 3\nend\noutput 5\nprint "ГОТОВО"\nword x = device(32, 6, 0)\n',
  );
  await el("run").click();
  await expect(el("paper")).toHaveText(/ЧИСЛО +1\n.*ЧИСЛО +4\n.*ЧИСЛО +9/s);
  await expect(el("screen")).toContainText("ГОТОВО");
  await expect(el("screen")).not.toContainText("ЧИСЛО");
  // There is no converter on this machine.
  await expect(el("status")).toContainText("no such device · line 7");
  await el("tear").click();
  await expect(el("paper")).toHaveText("");
});
test("a program and its data go to tape and return", async ({ page }) => {
  await visit(page);
  const el = (k) => page.locator("#fi-" + k);
  const enter = async (text, wait) => {
    await el("line").fill(text);
    await el("line").press("Enter");
    await expect(el("status")).toHaveText(wait ?? "Ready");
  };
  await el("source").fill(
    'byte s[4] // kept\nword x = 2\ns[0] = "МИР"\nif x == 2\n    save "DATA", s[0 : 4]\nend\nput s[0 : 4], "."\n',
  );
  await el("run").click();
  await expect(el("screen")).toContainText("МИР.");
  await enter('save "PLAN"');
  await expect(el("tape")).toHaveText(
    /^Tape at zone 5 of 5 · DATA \(data at 0\) · PLAN \(program at 2\)$/,
  );
  await enter('<LINE>"PLAN"');
  await expect(el("tape")).toContainText("PLAN (listing at 5)");
  await enter('save "NEXT"');
  await expect(el("tape")).toContainText("NEXT (program at 6)");
  const saved = page.waitForEvent("download");
  await el("tape-save").click();
  const path = await (await saved).path();
  await el("new").click();
  await expect(el("status")).toHaveText("Ready");
  await enter('load "PLAN"', /File not found/);
  await el("tape-blank").click();
  await expect(el("tape")).toHaveText("Tape at zone 0 of 0");
  await el("tape-file").setInputFiles(path);
  await expect(el("tape")).toContainText("zone 0 of 9");
  await enter('load "PLAN"');
  await expect(el("source")).toHaveValue(
    'byte s[4]\nx = 2\ns[0] = "МИР"\nif x == 2\n  save "DATA", s[0 : 4]\nend\nput s[0 : 4], "."',
  );
  await expect(el("dirty")).toHaveText("Source matches the machine.");
  await el("source").press("Control+End");
  await el("source").pressSequentially("\nprint x");
  await el("run").click();
  await expect(el("screen")).toContainText("МИР.2");
});
test("the Iskra compiles what was typed", async ({ page }) => {
  test.setTimeout(240000);
  const faults = [];
  page.on("pageerror", (e) => faults.push(e.message));
  await page.goto("/iskra-1256.html?mode=interactive&program=multiply#route");
  const el = (k) => page.locator("#fi-" + k);
  await expect(el("status")).toHaveText("Ready");
  await expect(el("route")).toHaveAttribute("open", "");
  await expect(el("compile")).toBeHidden();
  await el("source").fill('for i = 1 to 3\n    print "МИР", i * 7\nend\n');
  await el("strict").uncheck();
  await el("run").click();
  await expect(el("screen")).toContainText("МИР21");
  await el("line").fill('<LINE>"WORLD"');
  await el("line").press("Enter");
  await expect(el("tape")).toContainText("WORLD (listing at 0)");
  await el("compile").click();
  await expect(page.locator("#lab-data")).toHaveValue("listing.fast");
  await expect(page.locator("#lab-note")).toContainText("WORLD lies behind");
  await page.click("#lab-load");
  await expect(page.locator("#lab-build")).toContainText(
    "executable RAM bytes",
    { timeout: 60000 },
  );
  await expect(page.locator("#lab-dirty")).toBeEmpty();
  const status = page.locator("#lab-status");
  await page.click("#lab-run");
  await expect(status).toContainText("Waiting for a key", { timeout: 120000 });
  await page.selectOption("#lab-key", { label: "N · B1" });
  await page.click("#lab-send");
  await expect(status).toContainText("Stopped at 2002", { timeout: 60000 });
  await expect(page.locator("#lab-made-text")).toContainText(
    "recorded a program",
  );
  await page.locator("#lab-screen").screenshot({
    path: test.info().outputPath("compiled.png"),
  });
  expect(faults).toEqual([]);
});
test("the film of the eclipse brings its pictures on tape", async ({
  page,
}) => {
  const faults = [];
  page.on("pageerror", (e) => faults.push(e.message));
  await page.goto("/iskra-1256.html?mode=interactive&program=eclipse");
  const el = (k) => page.locator("#fi-" + k);
  await expect(el("status")).toContainText("Ready");
  await expect(el("tape")).toContainText("ECLIPSE (data at 0)");
  await el("run").click();
  await expect(el("screen")).toContainText("ЖЖЖЖЖЖЖЖ", { timeout: 20000 });
  await el("stop").click();
  await expect(el("status")).toContainText("Paused");
  await el("native").click();
  await page.click("#lab-load");
  await expect(page.locator("#lab-build")).toContainText("ROM bytes", {
    timeout: 30000,
  });
  await page.click("#lab-run");
  // Without its tape the film would end in a range error. The lab stops where a
  // program looks for a key, which is the pause after the first frame.
  await expect(page.locator("#lab-status")).toContainText("Waiting for a key");
  expect(faults).toEqual([]);
});
for (const [name, shown] of [
  ["sokoban", "(C) LLM"],
  ["treasure-island", "ОСТРОВ СОКРОВИЩ"],
  ["chess4", "1 БЕЛЫЕ"],
  ["survey1", "N 1-ОЙ СЕРИИ"],
  ["workbook-redox", "ПОТЕНЦИАЛ ВЕЩЕСТВА"],
])
  test(`${name} fits the machine and starts`, async ({ page }) => {
    await page.goto("/iskra-1256.html?mode=interactive&program=" + name);
    await expect(page.locator("#fi-status")).toContainText("Ready");
    await page.click("#fi-run");
    await expect(page.locator("#fi-screen")).toContainText(shown, {
      timeout: 20000,
    });
    await expect(page.locator("#fi-status")).toHaveText(
      /Running…|Press a key|Enter a (text|number)/,
    );
  });
