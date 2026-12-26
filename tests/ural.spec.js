import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const native = JSON.parse(readFileSync("tests/ural-native.json"));
const lamps = (page) =>
  page.evaluate(() => {
    const values = {};
    for (const id of ["s", "r", "pc", "command", "op", "omega", "phi"]) {
      values[id] = Array.from(
        document.querySelectorAll(
          "#lamp-" + id + '.on,[id^="lamp-' + id + '-"].on',
        ),
      ).reduce((n, node) => n + 2 ** (+node.id.split("-")[2] || 0), 0);
    }
    return values;
  });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.Worker;
    window.Worker = class extends Original {
      constructor(...args) {
        super(...args);
        window.samples = {};
        this.addEventListener("message", ({ data: d }) => {
          if (!d.state) return;
          queueMicrotask(() =>
            setTimeout(() => {
              if (
                document.querySelector("#status")?.dataset.tick !==
                String(d.state.ticks)
              )
                return;
              const bitValues = {};
              for (const id of ["s", "r", "pc", "command", "omega", "phi"]) {
                bitValues[id] = Array.from(
                  document.querySelectorAll(
                    "#lamp-" + id + '.on,[id^="lamp-' + id + '-"].on',
                  ),
                ).reduce(
                  (n, node) => n + 2 ** (+node.id.split("-")[2] || 0),
                  0,
                );
              }
              window.samples[d.state.ticks] = {
                state: d.state,
                lamps: bitValues,
              };
              window.finalDrum = Array.from(d.drum);
            }, 0),
          );
        });
      }
    };
  });
  await page.goto("/ural-1.html");
  await expect(page.locator("#status")).toContainText("Paused");
});
test("native division, lamps, drum and operator actions", async ({
  page,
}, info) => {
  const status = page.locator("#status");
  await page.click("#start");
  await expect(status).toContainText("Running");
  await page.click("#pause");
  await expect(status).toContainText("Paused");
  const tick = Number(await status.getAttribute("data-tick"));
  await page.click("#step");
  await expect(status).toHaveAttribute("data-tick", String(tick + 1));
  await page.click("#run");
  await expect(status).toContainText("Halt");
  await expect(page.locator("#paper")).toHaveText("320000000000");
  const final = native.checkpoints[1400];
  expect(await lamps(page)).toEqual({
    s: final.s,
    r: final.r,
    pc: final.pc,
    command: final.command,
    op: final.decoder,
    phi: final.phi,
    omega: final.omega,
  });
  await expect
    .poll(() => page.evaluate(() => Object.keys(window.samples)))
    .toContain("1400");
  const actual = await page.evaluate(() => ({
    samples: window.samples,
    drum: window.finalDrum,
  }));
  for (let t = 1392; t <= 1400; t++) {
    const expected = native.checkpoints[t],
      sample = actual.samples[t];
    for (const k of Object.keys(sample.lamps))
      expect(sample.lamps[k], k + " lamp at " + t).toBe(expected[k]);
    for (const k of [
      "pc",
      "command",
      "s",
      "r",
      "omega",
      "phi",
      "extra",
      "f",
      "zone",
      "progress",
      "device",
    ])
      expect(sample.state[k], k + " at " + t).toBe(expected[k]);
  }
  expect(actual.drum).toEqual(
    Array.from({ length: 2048 }, (_, i) => native.drum[i] || 0),
  );
  await page.screenshot({ path: "build/ural-panel.png", fullPage: true });
  await page.click("#reset");
  await expect(status).toHaveAttribute("data-tick", "1400");
  await expect(status).toContainText("Paused");
  await expect.poll(async () => (await lamps(page)).pc).toBe(0);
  await page.click("#follow");
  await page.fill("#address", "1724");
  await page.locator("#address").blur();
  await expect(page.locator("#drum")).toContainText("623355   045031");
  await page.click("#act9");
  await expect(page.locator("#paper")).toHaveText(
    /320000000000\s+320000000000/,
  );
});
test("record, export and remount a local tape", async ({ page }, info) => {
  await page.click("#blank");
  await page.selectOption("#deck", "roundtrip");
  await expect(page.locator("#deckInfo")).toContainText("Magnetic round trip");
  await page.click("#start");
  await expect(page.locator("#status")).toContainText("Halt");
  await expect(page.locator("#drive")).toContainText("unsaved");
  const pending = page.waitForEvent("download");
  await page.click("#save");
  const path = info.outputPath("test.umt");
  await (await pending).saveAs(path);
  expect(readFileSync(path, "utf8")).toBe(
    "zone 0011\n133000000000\n160000000000\n",
  );
  await page.click("#eject");
  await expect(page.locator("#drive")).toContainText("No tape");
  await page.setInputFiles("#umt", path);
  await expect(page.locator("#protect")).toBeChecked();
  await page.click("#start");
  await expect(page.locator("#status")).toContainText("Protected");
  await page.click("#reset");
  await page.selectOption("#deck", "playback");
  await expect(page.locator("#deckInfo")).toContainText("Read zone");
  await page.click("#clear");
  await page.click("#start");
  await expect(page.locator("#status")).toContainText("Halt");
  await expect(page.locator("#paper")).toHaveText("320000000000");
});
test("desk switches, keyboard and small screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const click = (id) => page.locator("#" + id).click();
  await click("num-0-4");
  await click("num-11-3");
  await click("num-enter");
  await expect.poll(async () => (await lamps(page)).r).toBe(0o400000000003);
  await click("num-release");
  await click("cmd-0-2");
  await click("cmd-1-2");
  await click("cmd-5-7");
  await click("cmd-enter");
  await expect.poll(async () => (await lamps(page)).command).toBe(0o220007);
  await click("act5");
  await expect.poll(async () => (await lamps(page)).pc).toBe(7);
  await click("sw2");
  await expect(page.locator("#lamp-lock")).toHaveClass(/on/);
  await click("aids");
  await expect(page.locator("#readout")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("historical software uses real media and matches native results", async ({
  page,
}) => {
  await page.locator("#software > summary").click();
  const jobs = page.locator("#jobs");
  await expect(jobs.locator("option")).toHaveCount(105);
  const live = await jobs
    .locator("option")
    .evaluateAll((nodes) =>
      nodes.filter((n) => n.text.startsWith("▶")).map((n) => n.value),
    );
  expect(live.length).toBe(16);
  for (const id of live) {
    await jobs.selectOption(id);
    await page.locator("#playJob").click();
    await expect(page.locator("#outcome"), id).toContainText(
      "Matched native C",
    );
    if (id.startsWith("era-"))
      await expect(page.locator("#outcome")).toContainText(
        "Native recording verified",
      );
  }
  await page.locator("#searchJobs").fill("linear");
  await expect(page.locator("#jobInfo")).toContainText(
    "make workload ID=linear",
  );
  await expect(page.locator("#playJob")).toBeDisabled();
});
