import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import lessons from "../src/iskra-fast-lessons.json" with { type: "json" };

function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object")
    return (
      "{" +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(v[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(v);
}
async function visit(page) {
  page.on("pageerror", (error) => console.error(error));
  await page.goto("/iskra-1256.html#machine-code");
  await expect(page.locator("#lab-status")).toContainText("Loaded");
}
async function load(page, i) {
  await page.selectOption("#lab-example", "fast-" + i);
  await page.click("#lab-load");
  await expect(page.locator("#lab-build")).toContainText(
    lessons[i].target ? "executable RAM bytes" : "ROM bytes",
    {
      timeout: 20000,
    },
  );
  await expect(page.locator("#lab-dirty")).toBeEmpty();
}
async function download(page, id) {
  const wait = page.waitForEvent("download");
  await page.click("#lab-" + id);
  return readFileSync(await (await wait).path());
}

for (const batch of Array.from(
  { length: Math.ceil(lessons.length / 2) },
  (_, i) => i * 2,
))
  test(
    "FAST and linked assembly match native ROMs " + batch,
    async ({ page }) => {
      const python = [];
      page.on("request", (r) => {
        if (r.url().includes("/python/")) python.push(r.url());
      });
      await visit(page);
      expect(python).toEqual([]);
      for (const [i, spec] of lessons.entries()) {
        if (i < batch || i >= batch + 2) continue;
        await load(page, i);
        expect(
          createHash("sha256")
            .update(await download(page, "bin"))
            .digest("hex"),
        ).toBe(spec.exampleROM);
        const debug = JSON.parse(await download(page, "debug-save"));
        const link = JSON.parse(await download(page, "link-save"));
        const kind = Array.from(await download(page, "mask"), (n) =>
          Number(!!n),
        );
        expect(
          createHash("sha256")
            .update(canonical([kind, debug, link]))
            .digest("hex"),
        ).toBe(spec.exampleMaps);
        await page.click("#lab-run");
        await expect(page.locator("#lab-status")).toContainText(
          [
            "move.fast",
            "calculator.fast",
            "compiler.fast",
            "dungeon.fast",
          ].includes(spec.entry)
            ? "Waiting for a key"
            : "Completed",
          { timeout: spec.entry === "mandelbrot.fast" ? 45000 : 8000 },
        );
        if (i === 9) {
          const pixels = await download(page, "pixels");
          expect(pixels.length).toBe(512);
          expect(pixels[0]).toBe(1);
          expect(pixels[8 * 32 + 20]).toBe(0);
        }
        if (i === 6 || i === 7)
          await expect(page.locator("#lab-watches")).toContainText(
            "Result = " + (i === 6 ? "65535" : "1.8125"),
          );
        if (i === 2)
          await expect(page.locator("#lab-watches")).toContainText(
            "Result = 63",
          );
        if (i === 3) {
          const before = await page
            .locator("#lab-screen")
            .evaluate((c) => c.toDataURL());
          await page.selectOption("#lab-key", { index: 1 });
          await page.click("#lab-send");
          await expect
            .poll(() =>
              page
                .locator("#lab-screen")
                .evaluate((c, old) => c.toDataURL() !== old, before),
            )
            .toBe(true);
          await expect(page.locator("#lab-status")).toContainText(
            "Waiting for a key",
          );
        }
      }
    },
  );

test("FAST steps through a call, tracks live variables and keeps the last image", async ({
  page,
}) => {
  await visit(page);
  await load(page, 2);
  const el = (id) => page.locator("#lab-" + id);
  const lines = (await el("source").inputValue()).split("\n");
  const location = (text) =>
    "mixed.fast:" + (1 + lines.findIndex((line) => line.includes(text)));
  await el("into").click();
  await expect(el("location")).toContainText(location("byte x"));
  await expect(el("watches")).toContainText("x · byte = unavailable");
  await el("into").click();
  await expect(el("files")).toHaveValue("math.asm");
  await expect(el("stack")).toContainText("multiply");
  await expect(el("watches")).toContainText("a · byte = 7");
  await el("out").click();
  await expect(el("files")).toHaveValue("mixed.fast");
  await el("over").click();
  await expect(el("watches")).toContainText("x · byte = 63");
  await el("run").click();
  await expect(el("status")).toContainText("255.6 µs");
  await el("reset").click();
  await el("source").evaluate((s) =>
    s.setSelectionRange(s.value.indexOf("byte x"), s.value.indexOf("byte x")),
  );
  await el("toggle").click();
  await el("run").click();
  await expect(el("status")).toContainText("Breakpoint");
  await el("over").click();
  await expect(el("location")).toContainText(location("return x"));
  const project = await download(page, "bundle");
  await el("source").fill("proc main(): byte\nreturn missing\nend");
  await el("load").click();
  await expect(el("issues")).toContainText("unknown name missing");
  await el("issues").locator("button").click();
  await expect(el("dirty")).toContainText("Changes pending");
  await el("run").click();
  await expect(el("watches")).toContainText("Result = 63");
  await el("file").setInputFiles({
    name: "copy.iskra.json",
    mimeType: "application/json",
    buffer: project,
  });
  await expect(el("source")).toHaveValue(/multiply/);
  await el("source").fill(
    (await el("source").inputValue()).replace("7, 9", "6, 8"),
  );
  await el("load").click();
  await expect(el("dirty")).toBeEmpty({ timeout: 15000 });
  await el("run").click();
  await expect(el("watches")).toContainText("Result = 48");
});

test("FAST mobile panes, cancellation and retry", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page);
  await page.selectOption("#lab-example", "fast-0");
  await page.click("#lab-compile");
  await page.click("#lab-cancel");
  await expect(page.locator("#lab-error")).toContainText("cancelled");
  await load(page, 0);
  await page.click('#lab-tabs [data-view="assembly"]');
  await expect(page.locator("#lab-assembly")).toBeVisible();
  await page.click('#lab-tabs [data-view="machine"]');
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText("Result = 210");
  expect(
    await page
      .locator("#lab")
      .evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
  ).toBe(true);
});

test("FAST runtime failure leaves the assembly lab available", async ({
  page,
}) => {
  await visit(page);
  await page.route("**/fast/compiler.json", (route) => route.abort());
  await page.selectOption("#lab-mode", "fast");
  await page.click("#lab-load");
  await expect(page.locator("#lab-error")).not.toBeEmpty({ timeout: 10000 });
  await page.click("#lab-step");
  await expect(page.locator("#lab-status")).toContainText("1 retired");
  await page.unroute("**/fast/compiler.json");
  await load(page, 0);
  await page.fill("#lab-args", "10");
  await page.selectOption("#lab-opt", "0");
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty();
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText("Result = 55");
});

test("FAST size mode round trips and rotated variables have location ranges", async ({
  page,
}) => {
  await visit(page);
  await load(page, 4);
  const el = (id) => page.locator("#lab-" + id);
  const debug = JSON.parse(await download(page, "debug-save"));
  expect(debug.locations.some((r) => r.names.includes("a") && r.cells)).toBe(
    true,
  );
  await el("run").click();
  await expect(el("watches")).toContainText("Result = 144");
  await expect(el("watches")).toContainText("optimized away");
  await el("opt").selectOption("s");
  await el("load").click();
  await expect(el("dirty")).toBeEmpty();
  const project = JSON.parse(await download(page, "bundle"));
  expect(project.opt).toBe("s");
  await el("optimizations").locator("summary").click();
  await expect(el("passes")).toContainText("size selected O2");
  await expect(el("passes")).toContainText("paired register rotation");
  await el("run").click();
  await expect(el("watches")).toContainText("Result = 144");
});

test("FAST fractional projects preserve exact arguments and reject overflow", async ({
  page,
}) => {
  await visit(page);
  await load(page, 7);
  const el = (id) => page.locator("#lab-" + id);
  await el("source").fill("proc main(x: fixed): fixed\nreturn x\nend");
  const x = "-0.00001525878906249999";
  await el("args").fill(x);
  await el("load").click();
  await expect(el("dirty")).toBeEmpty();
  await el("run").click();
  await expect(el("watches")).toContainText("Result = 0");
  expect(JSON.parse(await download(page, "bundle")).args).toEqual([x]);
  await el("args").fill("-0.0000152587890625");
  await el("load").click();
  await expect(el("dirty")).toBeEmpty();
  await el("run").click();
  await expect(el("watches")).toContainText("Result = -0.0000152587890625");
  await el("args").fill("32768.0");
  await el("load").click();
  await expect(el("error")).toContainText("out of range");
});

test("RAM cassette executes decimal arithmetic and reverses", async ({
  page,
}) => {
  await visit(page);
  await load(page, 8);
  await page.selectOption("#lab-target", "unharvard");
  await page.fill("#lab-args", "");
  await page
    .locator("#lab-source")
    .fill(
      "proc main(): decimal\n    decimal balance = 9007199254740993\n    decimal deposit = 7\n    return balance + deposit\nend",
    );
  await page.check("#lab-boot");
  await page.click("#lab-load");
  await expect(page.locator("#lab-build")).toContainText(
    "executable RAM bytes",
  );
  const tape = await download(page, "tape-save");
  expect(tape.subarray(0, 4).toString()).toBe("FAST");
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText(
    "Result = 9007199254741000",
  );
  const before = await page.locator("#lab-status").textContent();
  await page.click("#lab-back");
  await expect(page.locator("#lab-status")).toContainText("Reversed");
  await page.click("#lab-run");
  await expect(page.locator("#lab-status")).toHaveText(before);
  await page.locator("#lab-profile summary").click();
  const costs = JSON.parse(await download(page, "profile-json"));
  expect(costs.some((r) => r.pc < 8192 && r.instructions > 0)).toBe(true);
  expect(costs.some((r) => r.pc >= 8192 && r.instructions > 0)).toBe(true);
});

test("Mandelbrot firmware replay compares the 512 native pixels", async ({
  page,
}) => {
  test.setTimeout(120000);
  await visit(page);
  await load(page, 9);
  await page.click("#lab-run");
  await expect(page.locator("#lab-compare")).toBeVisible({ timeout: 45000 });
  await page.click("#lab-compare");
  await expect(page.locator("#lab-live")).toContainText("8 pixels differ", {
    timeout: 60000,
  });
  await expect(page.locator("#lab-live")).toContainText("225.593 s");
});

test("UnHarvard boots with more data RAM", async ({ page }) => {
  await visit(page);
  await load(page, 8);
  await page.selectOption("#lab-target", "unharvard");
  await page.selectOption("#lab-kib", "16");
  await page.fill("#lab-args", "");
  await page
    .locator("#lab-source")
    .fill(
      "byte big[8192]\nproc main(): byte\n    page p = big\n    p += 31\n    p[9] = 77\n    return p[9]\nend",
    );
  await page.check("#lab-boot");
  await page.click("#lab-load");
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText("Result = 77");
});

test("UnHarvard program writes rewind separately from data RAM", async ({
  page,
}) => {
  await visit(page);
  await load(
    page,
    lessons.findIndex((l) => l.entry === "patch.asm"),
  );
  await page.selectOption("#lab-space", "Program SRAM");
  await page.fill("#lab-address", "203F");
  const memory = page.locator("#lab-memory");
  await expect(memory).toContainText("203F  01");
  await page.click("#lab-run");
  await expect(page.locator("#lab-status")).toContainText("Completed");
  await expect(memory).toContainText("203F  2A");
  await page.locator("#lab-seek").press("Home");
  await expect(page.locator("#lab-status")).toContainText("Reversed");
  await expect(memory).toContainText("203F  01");
  await page.click("#lab-run");
  await expect(memory).toContainText("203F  2A");
  await page.click("#lab-reset");
  await expect(memory).toContainText("203F  01");
});

test("A native program prints, and its sums keep every bit", async ({
  page,
}) => {
  await visit(page);
  await load(page, 0);
  await page.fill("#lab-args", "");
  await page
    .locator("#lab-source")
    .fill(
      'proc main(): word\n    byte a = 200\n    print "SUM ", a + a\n    return a + a\nend',
    );
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty({ timeout: 30000 });
  const picture = () =>
    page.locator("#lab-screen").evaluate((c) => c.toDataURL());
  const before = await picture();
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText("Result = 400");
  expect(await picture()).not.toBe(before);
});

test("FAST arrays, signed tables and loop exits appear in the inspector", async ({
  page,
}) => {
  await visit(page);
  await load(page, 0);
  await page.fill("#lab-args", "");
  await page
    .locator("#lab-source")
    .fill(
      "word sums[8]\ninteger scores[8]\ntable step: sbyte = -21,\n  8\n" +
        "proc main(): integer\n    for i = 0 to 7\n        if i == 3\n" +
        "            continue\n        else if i == 5\n            break\n        end\n" +
        "        sums[i] = 1000 * word(i)\n        scores[i] = step[i and 1]\n    end\n" +
        "    return scores[4]\nend",
    );
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty();
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText("Result = -21");
  await expect(page.locator("#lab-watches")).toContainText(
    "scores · integer_array = [-21, 8, -21, 0, -21, 0, 0, 0]",
  );
  await expect(page.locator("#lab-watches")).toContainText(
    "sums · word_array = [0, 1000, 2000, 0, 4000, 0, 0, 0]",
  );
});

const segments = lessons.findIndex((l) => l.entry === "segments.fast");
const row = (text) =>
  lessons[segments].files["segments.fast"]
    .split("\n")
    .findIndex((l) => l.includes(text)) + 1;
async function breakOn(page, text) {
  await page.locator("#lab-source").evaluate(
    (el, n) => {
      const at = el.value.split("\n").slice(0, n).join("\n").length + 1;
      el.setSelectionRange(at, at);
    },
    row(text) - 1,
  );
  await page.click("#lab-toggle");
}

test("Segments load each other and the page follows them", async ({ page }) => {
  await visit(page);
  await load(page, segments);
  const status = page.locator("#lab-status");
  await expect(page.locator("#lab-boot")).toBeChecked();
  await expect(page.locator("#lab-boot")).toBeDisabled();
  await expect(page.locator("#lab-segment option")).toHaveCount(2);
  await expect(status).toContainText("segment 1 of 2");
  await page.click("#lab-disassemble");
  const listing = page.locator("#lab-listing");
  await expect(listing).not.toHaveValue("");
  const first = await listing.inputValue();
  await page.click("#lab-run");
  await expect(status).toContainText("Completed");
  await expect(status).toContainText("segment 2 of 2");
  await expect(page.locator("#lab-segment")).toHaveValue("1");
  await expect(listing).not.toHaveValue(first);
  await expect(page.locator("#lab-watches")).toContainText("Result = 54");
  await expect(page.locator("#lab-watches")).toContainText("found · byte = 54");
  // The same processor time as python3 -m tools.fast run
  await expect(status).toContainText("52436.6 µs");
  await page.locator("#lab-profile summary").click();
  const costs = JSON.parse(await download(page, "profile-json"));
  const spent = (n) =>
    costs.some((r) => r.segment === n && r.procedure === "main" && r.ticks);
  expect([spent(1), spent(2), spent(undefined)]).toEqual([true, true, false]);
  await expect(page.locator("#lab-costs")).toContainText("2 · main");
  const csv = (await download(page, "profile-csv")).toString();
  expect(csv).toContain("segment,pc,");
  expect(new Set(csv.split("\n").map((l) => l.split(",").length)).size).toBe(1);
  await page.click("#lab-reset");
  await expect(status).toContainText("segment 1 of 2");
  await expect(page.locator("#lab-segment")).toHaveValue("0");
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText("Result = 54");
});

test("Breakpoints belong to a segment or to the common part", async ({
  page,
}) => {
  await visit(page);
  await load(page, segments);
  const status = page.locator("#lab-status");
  const at = page.locator("#lab-location");
  const run = () => page.click("#lab-run");
  await breakOn(page, "restart");
  await breakOn(page, "found += 1");
  await run();
  await expect(status).toContainText("Breakpoint");
  await expect(status).toContainText("segment 1 of 2");
  await expect(at).toContainText(":" + row("restart"));
  await run();
  await expect(status).toContainText("segment 2 of 2");
  await expect(at).toContainText(":" + row("found += 1"));
  await expect(page.locator("#lab-watches")).toContainText("n · byte = 2");
  // Back through the load, and forward again
  await page.click("#lab-rewind");
  await expect(status).toContainText("segment 1 of 2");
  await expect(at).toContainText(":" + row("restart"));
  await expect(page.locator("#lab-segment")).toHaveValue("0");
  await page.click("#lab-over");
  await expect(status).toContainText("Source step");
  await expect(status).toContainText("segment 2 of 2");
  await page.click("#lab-previous");
  await expect(status).toContainText("segment 1 of 2");
  await expect(at).toContainText(":" + row("restart"));
  // The first run stops where it stands.
  await run();
  await expect(status).toContainText("Breakpoint");
  await run();
  await expect(page.locator("#lab-watches")).toContainText("n · byte = 2");
  await breakOn(page, "restart");
  await breakOn(page, "found += 1");
  await expect(page.locator("#lab-break")).toHaveValue("");
  // The common part stops in both segments.
  await breakOn(page, "product[n] = value");
  await page.click("#lab-reset");
  await run();
  await expect(status).toContainText("segment 1 of 2");
  await expect(at).toContainText(":" + row("product[n] = value"));
  const words = (await page.inputValue("#lab-break")).split(", ");
  expect(new Set(words.map((w) => w[0]))).toEqual(new Set(["1", "2"]));
  await page.fill("#lab-break", words.filter((w) => w[0] === "2").join(", "));
  await run();
  await expect(status).toContainText("segment 2 of 2");
  await expect(at).toContainText(":" + row("product[n] = value"));
  await page.fill("#lab-break", "3:2010");
  await run();
  await expect(page.locator("#lab-error")).toContainText("Invalid breakpoint");
});

test("Projects and cassettes keep all segments", async ({ page }) => {
  await visit(page);
  await load(page, segments);
  await breakOn(page, "found += 1");
  const tape = await download(page, "tape-save");
  const project = await download(page, "bundle");
  const name = "segments.tap",
    mimeType = "application/octet-stream";
  const damaged = Buffer.from(tape);
  damaged[damaged.length - 200] ^= 1;
  await page.setInputFiles("#lab-insert", { name, mimeType, buffer: damaged });
  await expect(page.locator("#lab-error")).toContainText("Tape differs");
  const status = page.locator("#lab-status");
  await page.setInputFiles("#lab-insert", { name, mimeType, buffer: tape });
  await expect(status).toContainText("Loaded");
  await page.fill("#lab-break", "");
  await page.click("#lab-run");
  await expect(page.locator("#lab-watches")).toContainText("Result = 54");
  await page.selectOption("#lab-example", "fast-0");
  await page.setInputFiles("#lab-file", {
    name: "project.json",
    mimeType: "application/json",
    buffer: project,
  });
  await expect(page.locator("#lab-boot")).toBeChecked();
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty();
  await page.click("#lab-run");
  await expect(status).toContainText("Breakpoint");
  await expect(status).toContainText("segment 2 of 2");
});

// A program that winds the tape to load its first segment again. A variable would get its
// first value each time, but an array keeps what it holds.
const winding = {
  entry: "main.fast",
  target: "unharvard",
  args: [],
  files: {
    "main.fast": `byte turns[256]
extern proc tape_state(): byte
extern proc tape_move(code: byte)

segment
proc main()
    turns[0] += 1
    restart
end

segment
proc main(): byte
    byte state = 1
    if turns[0] < 3
        state = tape_state()
        tape_move(15)
        repeat
            state = tape_state()
        until (state and 8) == 0
        restart
    end
    return turns[0]
end
`,
    "tape.asm": `.proc tape_state
.result byte, B0
    ADDI 8
    XCHG
    ANDI 0
    IO
    XORI 2
    BNW1 .none
    ADDI 15
    IO
    ANDI 0
    XCHG
.none:
    ST B0
    RET
.endproc

; 0 stops, 4 records, 12 plays and 15 rewinds.
.proc tape_move
.param code, byte, B0
    ADD B0
    XCHG
    ANDI 0
    ADDI 11
    IO
    ANDI 0
    RET
.endproc
`,
  },
};
async function open(page, project) {
  await page.setInputFiles("#lab-file", {
    name: "project.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await page.click("#lab-load");
  await expect(page.locator("#lab-build")).toContainText("Segment 1");
  await expect(page.locator("#lab-dirty")).toBeEmpty();
}

test("A program winds the tape and loads a segment again", async ({ page }) => {
  await visit(page);
  await open(page, winding);
  await page.click("#lab-run");
  const status = page.locator("#lab-status");
  await expect(status).toContainText("Completed");
  await expect(status).toContainText("segment 2 of 2");
  await expect(page.locator("#lab-watches")).toContainText("Result = 3");
});

test("A program that is no segment shows addresses only", async ({ page }) => {
  await visit(page);
  await open(page, winding);
  const own = await download(page, "tape-save");
  // The first segment of this program, and then a program of another cassette
  const other = structuredClone(winding);
  other.files["main.fast"] = winding.files["main.fast"].replace(
    "return turns[0]",
    "return turns[0] + 9",
  );
  await open(page, other);
  const tape = await download(page, "tape-save");
  const first = 256 * (1 + own[9]);
  await open(page, {
    ...winding,
    cassette: [
      ...own.subarray(0, first),
      ...tape.subarray(256 * (1 + tape[9])),
    ],
  });
  await page.fill("#lab-break", "2001");
  const status = page.locator("#lab-status");
  await page.click("#lab-run");
  await expect(status).toContainText("segment 1 of 2");
  await page.click("#lab-run");
  await expect(status).toContainText("Breakpoint at 2001");
  await expect(status).toContainText("unknown program");
  await expect(page.locator("#lab-location")).not.toContainText("main.fast");
  await expect(page.locator("#lab-watches")).toBeHidden();
  await page.click("#lab-rewind");
  await expect(status).toContainText("segment 1 of 2");
});

const self = lessons.findIndex((l) => l.entry === "compiler.fast");
const recorded = (page) => page.locator("#lab-made-text");
// Compile what lies behind the compiler, and answer NEW TAPE Y/N.
async function compileThere(page, key) {
  const status = page.locator("#lab-status");
  await page.click("#lab-run");
  await expect(status).toContainText("Waiting for a key", { timeout: 200000 });
  await page.selectOption("#lab-key", { label: key });
  await page.click("#lab-send");
}
const N = "N · B1",
  other = "1 · 01";

test("The Iskra compiles a program and starts it", async ({ page }) => {
  await visit(page);
  await load(page, self);
  const status = page.locator("#lab-status");
  await expect(page.locator("#lab-note")).toContainText("NEW TAPE Y/N");
  await expect(page.locator("#lab-data")).toHaveValue("gcd.fast");
  await expect(page.locator("#lab-boot")).toBeDisabled();
  await expect(page.locator("#lab-made")).toBeHidden();
  // Any other key records at the start of the tape.
  await compileThere(page, other);
  await expect(status).toContainText("Completed");
  await expect(recorded(page)).toContainText("recorded a program · 42 bytes");
  // Only a compiler can be the next compiler.
  await expect(page.locator("#lab-made-load")).toBeHidden();
  const tape = await download(page, "made-save");
  expect(tape.length).toBe(512);
  expect(tape.subarray(0, 4).toString()).toBe("FAST");
  // Back to before the question, and on with the other answer
  await page.locator("#lab-seek").evaluate((el) => {
    el.value = el.min;
    el.dispatchEvent(new Event("change"));
  });
  await expect(status).toContainText("Reversed");
  await expect(page.locator("#lab-made")).toBeHidden();
  await compileThere(page, N);
  await expect(status).toContainText("Stopped at 2002");
  await expect(status).toContainText("unknown program");
  await expect(recorded(page)).toContainText("42 bytes");
  expect(await download(page, "made-save")).toEqual(tape);
  await page.fill("#lab-address", "0020");
  await expect(page.locator("#lab-memory")).toHaveText(/^0020 {2}11 /);
  await page.click("#lab-reset");
  await expect(status).toContainText(/segment 1 of \d/);
  await expect(page.locator("#lab-made")).toBeHidden();
  // The project brings its text along.
  const project = JSON.parse(await download(page, "bundle"));
  expect(project.data).toBe("gcd.fast");
  project.data = "missing.fast";
  await page.setInputFiles("#lab-file", {
    name: "project.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect(page.locator("#lab-error")).toContainText("Invalid project");
});

test("The Iskra compiles a program with an import", async ({ page }) => {
  await visit(page);
  await load(page, self);
  await page.selectOption("#lab-data", "imports.fast");
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty({ timeout: 30000 });
  await compileThere(page, N);
  await expect(page.locator("#lab-status")).toContainText("Stopped at 2002");
  await page.fill("#lab-address", "0020");
  // The last digit of 2 to the power of 50
  await expect(page.locator("#lab-memory")).toHaveText(/^0020 {2}04 /);
});

test("With less RAM the Iskra compiles in several rounds", async ({ page }) => {
  await visit(page);
  await load(page, self);
  const segment = (n) =>
    `segment\nproc main()${n === 3 ? ": byte" : ""}\n` +
    Array.from(
      { length: 60 },
      (_, i) => `add(${7 * n + i})\nif n == ${i}\ntotal += ${i % 5}\nend\n`,
    ).join("") +
    (n === 3 ? "return n\nend\n" : "restart\nend\n");
  await page.selectOption("#lab-files", "gcd.fast");
  await page
    .locator("#lab-source")
    .fill(
      "word total = 1000\nbyte n = 0\n" +
        "proc add(a: byte)\ntotal += a\nn += 1\nend\n" +
        [1, 2, 3].map(segment).join(""),
    );
  await page.selectOption("#lab-kib", "8");
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty({ timeout: 30000 });
  await compileThere(page, N);
  await expect(page.locator("#lab-status")).toContainText("Stopped at 2002", {
    timeout: 60000,
  });
  await page.fill("#lab-address", "0020");
  await expect(page.locator("#lab-memory")).toHaveText(/^0020 {2}B4 /);
  // Each round has recorded one behind the others.
  await expect(recorded(page)).toContainText("3 segments");
});

test("The compiler on the Iskra names the wrong line", async ({ page }) => {
  await visit(page);
  await load(page, self);
  await page.selectOption("#lab-files", "gcd.fast");
  const source = page.locator("#lab-source");
  const text = await source.inputValue();
  await source.fill(text.replace("a -= b", "a -= c"));
  await expect(page.locator("#lab-dirty")).toContainText("Changes pending");
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty({ timeout: 30000 });
  await page.click("#lab-run");
  await expect(page.locator("#lab-status")).toContainText("Stopped at");
  await expect(page.locator("#lab-status")).toContainText(/segment 2 of \d/);
  const line = text.split("\n").findIndex((l) => l.includes("a -= b")) + 1;
  await expect(page.locator("#lab-watches")).toContainText(
    `line · byte = ${line}`,
  );
  await expect(page.locator("#lab-made")).toBeHidden();
});

test("The compiler makes the same compiler again", async ({ page }) => {
  test.setTimeout(600000);
  await visit(page);
  await load(page, self);
  await page.selectOption("#lab-data", "compiler.fast");
  await page.click("#lab-load");
  await expect(page.locator("#lab-dirty")).toBeEmpty({ timeout: 30000 });
  const status = page.locator("#lab-status");
  await page.click("#lab-run");
  // The page answers during the long run.
  await expect(status).toContainText(/segment 2 of \d/);
  await page.click("#lab-pause");
  await expect(status).toContainText("Paused");
  await page.click("#lab-back");
  await expect(status).toContainText("Reversed");
  await compileThere(page, other);
  // It makes the code once more while it records.
  await expect(status).toContainText("Completed", { timeout: 60000 });
  await expect(recorded(page)).toContainText(/recorded \d+ segments/);
  await expect(recorded(page)).not.toContainText("identical");
  const second = await download(page, "made-save");
  await page.click("#lab-made-load");
  await expect(status).toContainText("Cassette inserted");
  await expect(page.locator("#lab-made")).toBeHidden();
  await compileThere(page, other);
  await expect(status).toContainText("Stopped at", { timeout: 60000 });
  await expect(recorded(page)).toContainText("identical to the compiler");
  expect(await download(page, "made-save")).toEqual(second);
});

const dungeon = lessons.findIndex((l) => l.entry === "dungeon.fast");

test("says which programs need another ROM, and that the processor is the original", async ({
  page,
}) => {
  await visit(page);
  const note = page.locator("#lab-hardware");
  for (const [mode, text] of [
    ["standalone", "Modified ROM, original processor."],
    ["fast", "Modified ROM, original processor."],
    ["stock", ""],
    ["overlay", "Modified ROM, original processor."],
    ["trainer", ""],
  ]) {
    await page.selectOption("#lab-mode", mode);
    if (text) await expect(note).toContainText(text);
    else await expect(note).toBeHidden();
  }
  await page.selectOption("#lab-example", "fast-" + dungeon);
  await expect(note).toContainText("UnHarvard card");
  await page.selectOption("#lab-target", "rom");
  await expect(note).toContainText("Its П7 ROM has to be replaced");
  await expect(page.locator("#chessrom-hardware")).toContainText(
    "original processor",
  );
  await expect(page.locator("#film-hardware")).toContainText(
    "original processor",
  );
});

// Begin dungeon 7 as fast as the browser can. Return a procedure that presses a key and waits
// for the next question of the program.
async function enterDungeon(page, lesson = dungeon) {
  const status = page.locator("#lab-status");
  const waits = () =>
    expect(status).toContainText("Waiting for a key", { timeout: 30000 });
  const time = async () =>
    Number(/([\d.]+) µs/.exec(await status.textContent())[1]);
  await visit(page);
  await load(page, lesson);
  await expect(page.locator("#lab-paced")).toBeChecked();
  await page.uncheck("#lab-paced");
  await page.click("#lab-run");
  await waits();
  const press = async (key) => {
    const before = await time();
    await page.keyboard.press(key);
    await expect.poll(time, { timeout: 30000 }).toBeGreaterThan(before);
    await waits();
  };
  await page.click("#lab-enlarge");
  for (const key of ["Enter", "7", "Enter"]) await press(key);
  return press;
}

test("The dungeon plays from the ROM as well", async ({ page }) => {
  const place = lessons.findLastIndex((l) => l.entry === "dungeon.fast");
  expect(lessons[place].target).toBeUndefined();
  const press = await enterDungeon(page, place);
  const picture = () =>
    page.locator("#lab-large").evaluate((c) => c.toDataURL());
  const view = await picture();
  await press("KeyE");
  expect(await picture()).not.toBe(view);
  await press("KeyQ");
  expect(await picture()).toBe(view);
});

test("A game takes the keys of a modern keyboard", async ({ page }) => {
  const press = await enterDungeon(page);
  await expect(page.locator("#lab-note")).toContainText("Space strikes");
  await press("KeyW");
  // The space bar must not close the large CRT.
  await press("Space");
  await expect(page.locator("#lab-dialog")).toBeVisible();
  const picture = () =>
    page.locator("#lab-large").evaluate((c) => c.toDataURL());
  await press("KeyE");
  const view = await picture();
  await press("ArrowRight");
  expect(await picture()).not.toBe(view);
  await press("KeyQ");
  expect(await picture()).toBe(view);
  await press("PageDown");
  expect(await picture()).not.toBe(view);
  await press("KeyR");
  expect(await picture()).toBe(view);
});

test("A game runs at the original speed", async ({ page }) => {
  await enterDungeon(page);
  await page.keyboard.press("Escape");
  await page.check("#lab-paced");
  await page.focus("#lab-enlarge");
  // A turn of a quarter of a second shows a picture from halfway, and both build up in rows.
  const turn = await page.evaluate(async () => {
    const canvas = document.querySelector("#lab-screen");
    const shown = new Set();
    const begun = performance.now();
    document
      .querySelector("#lab-enlarge")
      .dispatchEvent(
        new KeyboardEvent("keydown", { code: "KeyE", key: "e", bubbles: true }),
      );
    let ended;
    const text = document.querySelector("#lab-status");
    const time = () => Number(/([\d.]+) µs/.exec(text.textContent)[1]) / 1000;
    const before = time();
    while (!ended) {
      await new Promise(requestAnimationFrame);
      shown.add(canvas.toDataURL());
      const now = performance.now() - begun;
      if (now > 100 && text.textContent.includes("Waiting")) ended = now;
    }
    return { pictures: shown.size, ended, spent: time() - before };
  });
  // The page takes at least about as long as the processor.
  expect(turn.spent).toBeGreaterThan(100);
  expect(turn.ended).toBeGreaterThan(0.8 * turn.spent);
  expect(turn.pictures).toBeGreaterThan(3);
});

test("The fractal zooms in whole units", async ({ page }) => {
  await visit(page);
  await load(
    page,
    lessons.findIndex((l) => l.entry === "mandelbrot.fast"),
  );
  const source = page.locator("#lab-source");
  const zoom = page.locator("#lab-zoom");
  await page.click("#lab-step");
  // 384 and 512 units can be halved seven times.
  for (let i = 0; i < 7; i++) {
    await zoom.click();
    // Each zoom draws the whole fractal, and only its source matters here.
    await page.click("#lab-pause");
  }
  await expect(zoom).toBeDisabled();
  await expect(source).toHaveValue(/cr \+= 3\n/);
  await expect(source).toHaveValue(/ci \+= 4\n/);
  await page.click("#lab-home");
  await expect(source).toHaveValue(lessons[9].files["mandelbrot.fast"]);
});
