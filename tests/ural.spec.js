import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { copyFileSync, readFileSync } from "node:fs";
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
const offlineErrors = [];
test.afterEach(() => {
  expect(offlineErrors.splice(0)).toEqual([]);
});
test.beforeEach(async ({ page }, info) => {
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
  if (info.project.use.offline) {
    const file = info.outputPath("Урал 1.html");
    copyFileSync("build/standalone/ural-1.html", file);
    page.on("pageerror", e => offlineErrors.push(e.message));
    page.on("request", request => {
      if (/^https?:/.test(request.url())) offlineErrors.push(request.url());
    });
    page.on("console", msg => {
      if (msg.type() === "error") offlineErrors.push(msg.text());
    });
    await page.goto(pathToFileURL(file).href);
    await expect(page.locator("header")).toContainText("Offline");
    await expect(page.locator("#credits")).toContainText("MIT License");
  } else {
    await page.goto("/ural-1.html");
  }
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
test("record, export and remount a local tape", { tag: "@standalone" }, async ({ page }, info) => {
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
test("a store just before the next command shows an idle tact", async ({
  page,
}) => {
  // 20 0017, 16 0021, 37 0000 from 0002: the store repeats the fetch of 0004.
  const words = [0o200017, 0o160021, 0o370000, ...Array(24).fill(0)];
  const zone = ["82000200000", "80000000000", "80000200000"]
    .concat(Array(2).fill("80000000000"))
    .concat(words.map((w) => "80" + w.toString(8).padStart(6, "0") + "000"));
  await page.setInputFiles("#upt", {
    name: "near.upt",
    mimeType: "text/plain",
    buffer: Buffer.from("# Zone 2\n" + zone.join("\n") + "\n"),
  });
  await expect(page.locator("#deckInfo")).toContainText("near.upt");
  await page.click("#start");
  await expect(page.locator("#status")).toContainText("Halt");
  const idle = await page.evaluate(() =>
    Object.values(window.samples).map((x) => x.state.idle),
  );
  expect(idle.filter(Boolean)).toEqual([2]);
});
test("machine time counts drum turns and can run at real speed", async ({
  page,
}) => {
  const status = page.locator("#status");
  await expect(status).toContainText("0 tacts  ·  0.00 s");
  await page.click("#start");
  // Pause only after the first batch has moved the tape past the zone marker.
  await expect(status).not.toHaveAttribute("data-tick", "0");
  await page.click("#pause");
  await expect(status).toContainText("Paused");
  await page.click("#reset");
  await page.check("#real");
  const began = Date.now();
  await page.click("#start");
  // The tape has just passed zone 2 and must go round before it is read again.
  await expect(page.locator("#path")).toContainText("Waiting for the tape");
  await page.waitForTimeout(2000);
  const shown = await status.textContent();
  const wall = Date.now() - began;
  await page.click("#pause");
  await expect(status).toContainText("Paused");
  const seconds = Number(shown.match(/([\d.]+) s$/)[1]);
  expect(seconds).toBeGreaterThan(1.5);
  expect(seconds * 1000).toBeLessThan(wall + 1000);
  const samples = await page.evaluate(() =>
    Object.values(window.samples).map((x) => x.state),
  );
  const last = samples.reduce((a, b) => (b.ticks > a.ticks ? b : a));
  expect(last.elapsed).toBeGreaterThan(last.ticks * 1e7 + 1e10);
});
test("the filmed division test runs with lamps lit for their share of time", async ({
  page,
}) => {
  await page.goto("/ural-1.html?deck=film");
  await expect(page.locator("#deckInfo")).toContainText("1966 film");
  await expect(page.locator("#response")).toHaveValue("Block");
  await expect(page.locator("#real")).toBeChecked();
  await page.evaluate(() => {
    window.lit = [];
    const read = (id) =>
      Number(
        document.querySelector("#lamp-" + id).style.getPropertyValue("--lit"),
      );
    new MutationObserver(() => {
      if (document.querySelector("#panel").classList.contains("timed"))
        window.lit.push({
          pc: parseInt(document.querySelector("#registers").textContent.slice(3), 8),
          phi: read("phi"),
          omega: read("omega"),
          index: read("command-17"),
          operation: read("command-12"),
        });
    }).observe(document.querySelector("#status"), { childList: true });
  });
  await page.click("#start");
  await expect(page.locator("#registers")).toContainText("PC 02");
  await page.waitForTimeout(3000);
  await expect(page.locator("#status")).toContainText("Running");
  const lit = (await page.evaluate(() => window.lit)).filter(
    (x) => x.pc >= 0o216 && x.pc <= 0o263,
  );
  expect(lit.length).toBeGreaterThan(30);
  const mean = (key) => lit.reduce((n, x) => n + x[key], 0) / lit.length;
  // One overflow of three tacts and two signs of one tact in a pass of 50.
  expect(mean("phi")).toBeGreaterThan(0.04);
  expect(mean("phi")).toBeLessThan(0.2);
  expect(Math.max(...lit.map((x) => x.phi))).toBeGreaterThan(0.8);
  expect(mean("omega")).toBeLessThan(0.1);
  expect(mean("operation")).toBeGreaterThan(0.2);
  expect(lit.every((x) => x.index === 0)).toBe(true);
  await page.click("#pause");
  await expect(page.locator("#panel")).not.toHaveClass(/timed/);
});
test("one click runs the film test and its listing follows the machine", async ({
  page,
}) => {
  const now = page.locator("#programNow");
  const line = page.locator("#program li.now");
  await expect(page.locator("#program")).toBeHidden();
  // The button also works while another program runs.
  await page.click("#start");
  await expect(page.locator("#status")).toContainText("Running");
  await page.click("#playFilm");
  await expect(now).toContainText("Watch φ", { timeout: 15000 });
  await expect(line).toHaveCount(0);
  await page.click("#programRun");
  await expect(page.locator("#status")).toContainText("Paused");
  // The listing shows the commands that the tape put on the drum.
  const groups = page.locator("#program [data-group]");
  await expect(groups).toHaveCount(7);
  for (let i = 0; i < 7; i++) {
    await groups.nth(i).click();
    const rows = await page.locator("#program li").evaluateAll((all) =>
      all.map((li) => {
        const [at, code] = [...li.querySelectorAll("code")].map((c) => c.textContent);
        const word = window.finalDrum[parseInt(at, 8)].toString(8).padStart(6, "0");
        return [code, word.slice(0, 2) + " " + word.slice(2)];
      }),
    );
    for (const [shown, stored] of rows) expect(shown).toBe(stored);
  }
  // One pass by hand: every command but the six stops, 07 for four tacts.
  const seen = [];
  for (let i = 0; i < 50; i++) {
    const tick = Number(await page.locator("#status").getAttribute("data-tick"));
    await page.click("#programStep");
    await expect(page.locator("#status")).toHaveAttribute("data-tick", String(tick + 1));
    await expect(line).toHaveCount(1);
    seen.push([await line.getAttribute("data-at"), await now.textContent()]);
  }
  const at = seen.map(([a]) => Number(a));
  expect(new Set(at).size).toBe(32);
  expect(at.filter((a) => a === 0o247)).toHaveLength(4);
  expect(at).not.toContain(0o253);
  expect(
    seen.filter(([a, text]) => Number(a) === 0o247 && text.includes("φ is lit")),
  ).toHaveLength(4);
  await page.selectOption("#programSpeed", "slow");
  await expect(page.locator("#real")).not.toBeChecked();
  await page.click("#programRun");
  await expect(line).toHaveCount(1);
  await page.click("#programRun");
  await page.selectOption("#deck", "visitor");
  await expect(page.locator("#program")).toBeHidden();
});
test("the guides explain each step up to the printed sum", async ({ page }) => {
  const now = page.locator("#guideNow");
  const step = page.locator("#guideStep");
  const values = page.locator("#program .watch dd");
  const cells = page.locator("#program .cells li");
  // The two framed lamp groups agree with the marked lines of the listing.
  const framed = async (ran, next) => {
    const lit = await lamps(page);
    expect(lit.op).toBe(ran);
    expect(lit.command).toBe(next);
    await expect(page.locator("#panel .frame.next")).toBeVisible();
    await expect(page.locator("#panel .frame.ran")).toBeVisible();
  };
  const cued = () =>
    page.locator(".cue").evaluateAll((all) => all.map((node) => node.id).sort());
  // The listing shows the commands that the tape put on the drum.
  const listed = async () => {
    const rows = await page.locator("#program .commands li").evaluateAll((all) =>
      all.map((li) => {
        const [at, code] = [...li.querySelectorAll("code")].map((c) => c.textContent);
        return [code.replace(" ", ""), window.finalDrum[parseInt(at, 8)]];
      }),
    );
    for (const [shown, stored] of rows)
      expect(shown).toBe(stored.toString(8).padStart(6, "0"));
  };
  // A guide also starts while another program runs.
  await page.click("#start");
  await expect(page.locator("#status")).toContainText("Running");
  await page.click("[data-play=guide-add]");
  await expect(page.locator("#program h2")).toHaveText("Guide 1 · Add 1 and 2");
  await expect(now).toContainText("Press Start");
  await expect(step).toBeDisabled();
  await expect.poll(cued).toEqual(["act1", "guideRun", "start"]);
  await page.click("#guideRun");
  await expect(now).toContainText("stopped to wait for you");
  await listed();
  await expect.poll(cued).toEqual(["act5", "guideStep", "step"]);
  await step.click();
  await expect(now).toContainText("S holds 1");
  await framed(0o02, 0o014202);
  await expect(page.locator("#guideLamps")).toContainText("01 4202 ADD comes next");
  await expect(cells.nth(0)).toContainText("read");
  expect((await lamps(page)).s).toBe(1);
  // The key on the desk does the same.
  await page.click("#act5");
  await expect(now).toContainText("S holds 3");
  expect((await lamps(page)).s).toBe(3);
  await step.click();
  await expect(now).toContainText("The sum is on the drum too");
  await framed(0o16, 0o320000);
  await expect(cells.nth(2)).toHaveText("0204000000 000003Sumwritten3");
  await step.click();
  await expect(page.locator("#paper")).toHaveText("000000000003");
  await expect(values.last()).toHaveText("000000000003");
  await step.click();
  await expect(now).toContainText("You have run a program");
  await expect(step).toBeDisabled();
  // The control register shows the sum. Only the switches still to set are marked.
  await page.click("#control1");
  await expect.poll(cued).toEqual(["control1", "control12", "control3", "control8"]);
  for (const id of ["control1", "control12", "control3", "control8"])
    await page.click("#" + id);
  await expect(now).toContainText("there is your 3");
  await expect(page.locator('[id^="lamp-control-"].on')).toHaveCount(2);
  await expect(page.locator(".cue")).toHaveCount(0);

  // The drum view names the same commands.
  await page.click("#follow");
  await page.fill("#address", "0020");
  await page.locator("#address").blur();
  await page.click("#asCommands");
  await expect(page.locator("#drum")).toContainText("37 4204 HALT      02 4200 LOAD");
  await page.click("#asCommands");
  await expect(page.locator("#drum")).toContainText("374204    024200");

  await page.click("#guideNext");
  await expect(page.locator("#program h2")).toContainText("1 + 2 + 3 + 4 + 5");
  await expect(now).toContainText("Press Start");
  await expect(page.locator("#paper")).toBeEmpty();
  await page.click("#guideRun");
  await expect(now).toContainText("The machine waits");
  await listed();
  for (const text of [
    "The counter holds 4",
    "S holds the last number, 0",
    "S holds the next number, 1",
    "drum is now 1",
    "1 + 0 = 1",
    "The sum on the drum is now 1",
    "Pass 1 of 5 is over",
  ]) {
    await step.click();
    await expect(now).toContainText(text);
  }
  await expect.poll(cued).toEqual(["act2", "guideRun", "run"]);
  await page.click("#guideRun");
  await expect(now).toContainText("make 15", { timeout: 15000 });
  await expect(page.locator("#paper")).toHaveText("000000000017");
  await expect(values.first()).toHaveText("15 · octal 17");
  // Start again gives the same sum, because the tape restores the numbers.
  await page.click("#guideRun");
  await expect(now).toContainText("The machine waits");
  await expect(cells.nth(2)).toContainText("Sum0");
  await page.selectOption("#deck", "visitor");
  await expect(page.locator("#program")).toBeHidden();
  await expect(page.locator(".cue")).toHaveCount(0);
  await expect(page.locator("#panel .frame.next")).toBeHidden();
});
test("the voltmeter, the power buttons and the clock work as on the machine", async ({
  page,
}) => {
  const desk = page.locator(".supply59");
  const volts = desk.locator(".volts");
  const button = (id, on) =>
    desk.locator(`[data-power=${id}]${on ? "[data-on]" : ":not([data-on])"}`);
  const dial = desk.locator("[data-dial='1']");
  // Three positions each: phase and line voltage after the stabiliser, mains.
  await expect(volts).toContainText("220 V · after the stabiliser, lines 1–2");
  for (let i = 0; i < 3; i++) await dial.press("ArrowLeft");
  await expect(volts).toContainText("127 V");
  await dial.press("ArrowLeft");
  await expect(volts).toContainText("140 V · rectifier 25 of 36");
  await page.click("#start");
  await expect(page.locator("#status")).toContainText("Running");
  // The interlock drops the anode supply with the heaters and stops the machine.
  await button("heat").click();
  await expect(volts).toContainText("0 V");
  await expect(page.locator("#status")).toContainText("Paused");
  await expect(page.locator(".bulb.on")).toHaveCount(0);
  await page.click("#start");
  await expect(page.locator("#error")).toContainText("No anode power");
  await button("anode", true).click();
  await expect(page.locator("#error")).toContainText("Switch on Накал first");
  await button("heat", true).click();
  await button("anode", true).click();
  await expect(desk.locator("[data-pilot=anode]")).not.toHaveClass(/lit/);
  await expect(page.locator("#error")).toContainText("Press Анод", {
    timeout: 9000,
  });
  await button("anode", true).click();
  await expect(volts).toContainText("140 V");
  await expect(page.locator("#registers")).toContainText("PC 0000");
  await button("mains").click();
  for (let i = 0; i < 3; i++) await dial.press("ArrowLeft");
  await expect(volts).toContainText("0 V · mains");
  // The clock shows the time of the visitor and moves.
  const hand = () => page.locator("#hand-second").getAttribute("transform");
  const before = await hand();
  await expect.poll(hand).not.toBe(before);
  const minute = await page.locator("#hand-minute").getAttribute("transform");
  const expected = await page.evaluate(() => new Date().getMinutes() * 6);
  expect(
    Math.abs(Number(minute.match(/[\d.]+/)[0]) - expected) % 354,
  ).toBeLessThan(7);
});
test("the clock knobs set the hands and work the stopwatch", async ({
  page,
}) => {
  const angle = async (id) =>
    Number(
      (await page.locator("#hand-" + id).getAttribute("transform")).match(
        /rotate\(([\d.]+)/,
      )[1],
    );
  // Turning past 12 wraps, and a minute may pass between two readings.
  const minutes = async (from) =>
    Math.round((((await angle("minute")) - from + 366) % 360) / 6) - 1;
  const set = page.locator("#knob-set");
  const watch = page.locator("#knob-watch");
  const start = await angle("minute");
  await set.focus();
  await set.press("ArrowRight");
  expect(await minutes(start)).toBeLessThan(2);
  await set.click();
  await expect(set).toHaveAttribute("aria-label", /pulled out/);
  for (let i = 0; i < 10; i++) await set.press("ArrowRight");
  expect(await minutes(start)).toBeGreaterThanOrEqual(10);
  expect(await minutes(start)).toBeLessThan(12);
  const box = await set.locator(".cap").boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 5 });
  await page.mouse.up();
  expect(await minutes(start)).toBeGreaterThanOrEqual(30);
  expect(await minutes(start)).toBeLessThan(32);
  await expect(set).toHaveAttribute("aria-label", /pulled out/);
  await set.click();
  await expect(set).toHaveAttribute("aria-label", /click to pull/);
  // Start, stop, zero.
  expect(await angle("watch")).toBe(0);
  await watch.click();
  await expect.poll(() => angle("watch")).toBeGreaterThan(6);
  expect(await angle("watch-minute")).toBeGreaterThan(0);
  // Turning the same knob right brakes the clock with its stopwatch.
  await watch.press("ArrowRight");
  await expect(page.locator("#help")).toContainText("the clock is stopped");
  const braked = [await angle("second"), await angle("watch")];
  await page.waitForTimeout(1200);
  expect([await angle("second"), await angle("watch")]).toEqual(braked);
  await watch.press("ArrowLeft");
  await expect.poll(() => angle("second")).not.toBe(braked[0]);
  const cap = await watch.locator(".cap").boundingBox();
  const at = [cap.x + cap.width / 2, cap.y + cap.height / 2];
  for (const [by, text] of [
    [20, /clock is stopped/],
    [-20, /stopwatch running/],
  ]) {
    await page.mouse.move(...at);
    await page.mouse.down();
    await page.mouse.move(at[0] + by, at[1], { steps: 4 });
    await page.mouse.up();
    await expect(watch).toHaveAttribute("aria-label", text);
  }
  // Another console keeps the clock running and the hands as set.
  await page.selectOption("#edition", "1957");
  await expect(watch).toHaveAttribute("aria-label", /running/);
  expect(await minutes(start)).toBeGreaterThanOrEqual(30);
  await watch.press("Enter");
  await expect(page.locator("#help")).toContainText("stopped at 0 min");
  const stopped = await angle("watch");
  await page.waitForTimeout(300);
  expect(await angle("watch")).toBe(stopped);
  await watch.press(" ");
  expect(await angle("watch")).toBe(0);
});
test("desk switches, keyboard and small screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const click = (id) => page.locator("#" + id).click();
  await click("num-0-4");
  await click("num-11-3");
  await click("num-enter");
  await expect.poll(async () => (await lamps(page)).r).toBe(0o400000000003);
  await click("num-release");
  await click("num-minus");
  await click("num-11-3");
  await click("num-enter");
  await expect.poll(async () => (await lamps(page)).r).toBe(0o400000000003);
  await click("num-release");
  await expect(page.locator("#num-minus")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await click("num-enter");
  await expect.poll(async () => (await lamps(page)).r).toBe(0);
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

test("historical software uses real media and matches native results", { tag: "@standalone" }, async ({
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

test("Smolnikov foldouts share the machine and keyboard with the museum desk", async ({
  page,
}) => {
  const view = page.locator("#edition");
  await page.click("#cmd-0-2");
  await page.selectOption("#response", "Block");
  await view.selectOption("1957");
  await expect(page.locator("#response1")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#lamp-tape")).toBeVisible();
  await expect(page.locator("#lamp-perforation")).toBeVisible();
  await expect(page.locator("#lamp-heater")).toHaveCount(0);
  await expect(page.locator("#cmd-0-2")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page
    .locator(".cabinet")
    .screenshot({ path: test.info().outputPath("smolnikov.png") });
  await page.click("#listing2");
  await expect(page.locator("#lamp-trace")).toHaveClass(/on/);
  await page.click("#listing2");
  await page.click("#response2");
  await expect(page.locator("#lamp-block")).toHaveClass(/on/);
  await view.selectOption("1959");
  await expect(page.locator("#response")).toHaveValue("Block");
  await view.selectOption("1957");
  await page.click("#response1");
  await expect(page.locator("#response")).toHaveValue("Stop");
  await expect(page.locator("#lamp-block")).not.toHaveClass(/on/);
  await page.click("#response2");
  await page.click("#cmd-release");
  await page.click("#sw9");
  await expect(page.locator("#lamp-repeat")).toHaveClass(/on/);
  await view.selectOption("1959");
  await expect(page.locator("#response")).toHaveValue("Skip");
  await expect(page.locator("#sw9")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#lamp-heater")).toBeVisible();
  await page.click("#sw9");
  await view.selectOption("1957");
  await page.click("#act1");
  await expect(page.locator("#status")).toContainText("Halt");
  await expect(page.locator("#paper")).toHaveText("320000000000");
  const final = await lamps(page);
  expect(final.s).toBe(native.checkpoints[1400].s);
  await view.selectOption("1959");
  expect(await lamps(page)).toEqual(final);
  await expect(page.locator("#paper")).toHaveText("320000000000");
});

test("Smolnikov p. 103 keyboard example and p. 100 output selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ural-1.html?console=1957");
  await expect(page.locator("#status")).toContainText("Paused");
  await expect(page.locator("#edition")).toHaveValue("1957");
  const enter = async (id, digits) => {
    for (const [i, n] of [...digits].entries())
      await page.click(`#${id}-${i}-${n}`);
    await page.click("#" + id + "-enter");
  };
  await enter("cmd", "221345");
  await page.click("#act5");
  await expect.poll(async () => (await lamps(page)).pc).toBe(0o1345);
  await enter("num", "022155126072");
  await page.click("#sw12");
  await page.click("#act9");
  await expect(page.locator("#paper")).toContainText("022155126072");
  await page.click("#sw13");
  await page.click("#act9");
  // M104 prints +0.123695875. M95 and M101 give an implicit even low bit.
  await expect(page.locator("#paper")).toContainText("+123695874");
  await page.click("#sw14");
  await page.click("#act9");
  await expect(page.locator("#lamp-perforation")).toHaveClass(/on/);
  await expect(page.locator("#lamp-print")).not.toHaveClass(/on/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("book drawing keeps the live desk and printed legends", async ({
  page,
}) => {
  await page.goto("/ural-1.html?console=book");
  await expect(page.locator("#status")).toContainText("Paused");
  await expect(page.locator("#edition")).toHaveValue("book");
  await expect(page.locator("#aids")).not.toBeChecked();
  await expect(page.locator(".book-caption")).toBeVisible();
  await expect(page.locator(".foldout .dial")).toHaveCount(2);
  await page
    .locator(".cabinet")
    .screenshot({ path: test.info().outputPath("book.png") });
  await page.click("#cmd-0-2");
  await page.selectOption("#edition", "1957");
  await expect(page.locator("#cmd-0-2")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.selectOption("#edition", "book");
  await page.click("#cmd-1-2");
  await page.click("#cmd-5-7");
  await page.click("#cmd-enter");
  await page.click("#act5");
  await expect.poll(async () => (await lamps(page)).pc).toBe(7);
  await page.click("#aids");
  await expect(page.locator("#sw14")).toBeVisible();
  await page.selectOption("#edition", "1959");
  await expect(page.locator(".book-caption")).toBeHidden();
  expect((await lamps(page)).pc).toBe(7);
});

test("local punched tape, console changes, guides and film", { tag: "@standalone" }, async ({ page }) => {
  await page.setInputFiles("#upt", "public/ural-1/visitor.upt");
  await expect(page.locator("#deckInfo")).toContainText("visitor.upt");
  await page.click("#start");
  await expect(page.locator("#paper")).toHaveText("320000000000");
  await expect(page.locator("#status")).toContainText("Halt");
  const final = await lamps(page);
  for (const id of ["1957", "book", "1959"]) {
    await page.selectOption("#edition", id);
    await expect(page.locator("#lamp-heater")).toHaveCount(id === "1959" ? 1 : 0);
    const shield = page.locator("#desk svg.nameplate");
    if (id === "1957") {
      await expect(shield).toBeVisible();
      await expect(shield).toHaveAccessibleName(/Урал.*1957.*009/);
      await expect(shield.locator("#np-brass")).toHaveCount(1);
    } else {
      await expect(shield).toBeHidden();
    }
    expect(await lamps(page)).toEqual(final);
    await expect(page.locator("#paper")).toHaveText("320000000000");
  }
  for (const guide of ["guide-add", "guide-loop"]) {
    await page.click(`[data-play="${guide}"]`);
    await expect(page.locator("#deck")).toHaveValue(guide);
    await expect(page.locator("#guideNow")).toContainText("Press Start");
  }
  await page.click("#playFilm");
  await expect(page.locator("#programNow")).toContainText("Watch φ", { timeout: 15000 });
  await expect(page.locator("#panel .on").first()).toBeVisible();
  await expect(page.locator("#program li[data-at]").first()).toBeVisible();
});

test("console changes when the viewer blocks URL updates", { tag: "@standalone" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    history.replaceState = () => {
      throw new DOMException("Read-only document URL", "SecurityError");
    };
  });
  const original = page.url();
  for (const id of ["1957", "book", "1959"]) {
    await page.selectOption("#edition", id);
    await expect(page.locator("#year")).toHaveText(id === "1959" ? "1959" : "1957");
    await expect(page.locator(".machine.book")).toHaveCount(id === "book" ? 1 : 0);
    await expect(page.locator("#desk svg.nameplate")).toBeVisible({ visible: id === "1957" });
    expect(page.url()).toBe(original);
  }
});
