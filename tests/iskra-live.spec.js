import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const demo = JSON.parse(readFileSync(new URL("../src/iskra-live.json", import.meta.url)));

test("4 KiB continuous motion, steering and interruption", async ({ page }) => {
  await page.goto("/iskra-1256.html#live-panel");
  await page.locator("#live-demo").click();
  const clock = page.locator("#live-time");
  const screen = page.locator("#screen");
  await expect(clock).toContainText("measured");
  await expect(screen).toContainText("++");
  await expect(page.locator("#memory")).toHaveText("4");
  await expect(page.locator("#island")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  // The guest clears the previous pair before printing the next one.
  // Observe each frame so polling cannot repeatedly sample the erase.
  const atColumn = x => page.waitForFunction(column =>
    document.querySelector("#screen").textContent.split("\n")
      .some(row => row.indexOf("XX") === column), x, { polling: "raf", timeout: 5000 });
  await atColumn(10);
  await page.locator('#keys [data-switch="5"]').click();
  await atColumn(8);
  await page.locator("#live-pause").click();
  await expect(clock).toContainText("Paused");
  const stamp = await clock.textContent();
  await page.waitForTimeout(300);
  expect(await clock.textContent()).toBe(stamp);
  await page.locator("#live-speed").selectOption("2");
  await page.locator("#live-pause").click();
  await expect(clock).toContainText("measured");
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await page.locator("#live-demo").click();
  await expect(clock).toContainText("measured");
  await page.locator("#live-pause").click();
  await expect(clock).toContainText("Paused");
  await page.locator("#live-reset").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(screen).not.toContainText("++");
});

test("continuous mode accepts a user listing and exits on cold restart", async ({ page }) => {
  await page.goto("/iskra-1256.html");
  await page.locator("details:has(#draft) > summary").click();
  await page.locator("#draft").fill(demo.lines.join("\n"));
  await page.locator("#live-draft").click();
  await expect(page.locator("#live-time")).toContainText("measured");
  await expect(page.locator("#screen")).toContainText("++");
  await page.locator("#restart").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(page.locator("#live-time")).toBeEmpty();
});

test("visibility freezes the clock without catch-up or synthetic input", async ({ page }) => {
  await page.goto("/iskra-1256.html");
  await page.locator("#live-panel summary").click();
  await page.locator("#live-demo").click();
  const clock = page.locator("#live-time");
  await expect(clock).toContainText("measured");
  const visibility = hidden => page.evaluate(hidden => {
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await visibility(true);
  await expect(clock).toContainText("Paused");
  const time = parseFloat(await clock.textContent());
  await page.waitForTimeout(800);
  await visibility(false);
  await expect(clock).toContainText("measured");
  expect(parseFloat(await clock.textContent()) - time).toBeLessThan(0.5);
  await expect(page.locator("#cruise")).not.toBeChecked();
  await page.locator("#live-speed").selectOption("0");
  await page.locator("#live-reset").click();
  await expect(page.locator("#state")).toHaveText("Ready");
});

test("Cascade steers, rotates and settles on the standard machine", async ({page}) => {
  await page.goto("/iskra-1256.html#cascade");
  await page.locator("#live-cascade").click();
  await expect(page.locator("#live-time")).toContainText("measured", {timeout: 20000});
  await expect(page.locator("#memory")).toHaveText("4");
  const pad = page.locator("#cascade-pad");
  await expect(pad).toBeVisible();
  const field = () => page.locator("#screen").evaluate(el =>
    el.textContent.split("\n").map(row => row.slice(0, 24)).join("\n"));
  await expect.poll(field).toContain("<!        [][][]");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(field).toContain("<!      [][][]");
  await page.keyboard.press("ArrowUp");
  await expect.poll(field).toMatch(/<! {6}\[\] .*\n<! {4}\[\]\[\] .*\n<! {6}\[\] /);
  await pad.getByRole("button", {name:"0 Drop"}).click();
  // Settled and falling cells look alike, so look for the piece on the floor.
  await expect.poll(async () => (await field()).split("\n").slice(13, 16).map(row => row.slice(0, 12)))
    .toEqual(["<!      []  ", "<!    [][]  ", "<!      []  "]);
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(pad).toBeHidden();
});

// The Iskra repository checks every rule of these games against a separate model.
// Here each one starts, takes its touch controls and the keyboard, and stops.
for (const {game, memory = "4", title, begin, started, key, after} of [
  {game: "sokoban", title: /XOДЫ +0/, key: "ArrowUp", after: /XOДЫ +1(?!\d)/},
  {game: "maze", title: /KAPTA/, begin: "ПУСК", started: /ШAГИ +0/, key: "ArrowUp", after: /ШAГИ +1(?!\d)/},
  // The typed listings show the same words, so look for these titles in their place.
  {game: "game2048", title: /^ {44}2 0 4 8 /, begin: "ПУСК", started: /^.{0,39}\d/m},
  {game: "laser", title: /^Л A З E P /, begin: "ПУСК", started: /XOДЫ +0/, key: "5", after: /XOДЫ +1(?!\d)/},
  {game: "xonix", title: /^\s*K C O H И K C/, begin: "ПУСК", started: /\[\][^]*УPOBEHЬ +1/, key: "ArrowDown", after: /\+\+/},
  {game: "junkyard", title: /^\s*C B A Л K A/, begin: "ПУСК", started: /\[\][^]*УP +1  POБOTЫ +4/, key: "0", after: /ПPЫЖKИ +1(?!\d)/},
  {game: "seabattle", title: /^MOPCKOЙ БOЙ  ПУCK/, begin: "ПУСК", started: /KOPAБЛЬ 4/, key: "5", after: /KOPAБЛЬ 3/},
]) test(`${game} starts, answers a key and stops`, async ({page}) => {
  await page.goto("/iskra-1256.html#" + game);
  await page.locator("#live-" + game).click();
  const screen = page.locator("#screen");
  const pad = page.locator(`#${game}-pad`);
  await expect(pad).toBeVisible({timeout: 20000});
  await expect(page.locator(".game-pad:visible")).toHaveCount(1);
  await expect(page.locator("#memory")).toHaveText(memory);
  await page.locator("#live-speed").selectOption("2");
  const shows = pattern => expect.poll(() => screen.textContent(), {timeout: 25000}).toMatch(pattern);
  // The ROM echoes the title while entering the listing. Only RUN starts the clock.
  await expect(page.locator("#live-time")).toContainText("measured", {timeout: 25000});
  await shows(title);
  if (begin) {
    await pad.getByRole("button", {name: begin, exact: true}).click();
    await shows(started);
  }
  if (key) {
    await page.keyboard.press(key);
    await shows(after);
  } else {
    // The tiles are random, so one direction may move nothing.
    const before = await screen.textContent();
    await expect(async () => {
      for (const arrow of ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"]) {
        await page.keyboard.press(arrow);
        await page.waitForTimeout(400);
      }
      expect(await screen.textContent()).not.toBe(before);
    }).toPass({timeout: 15000});
  }
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(pad).toBeHidden();
});

// A click sends the two digits of its square. Find squares by the labels.
for (const game of ["chess", "chess4", "chessrom"])
  test(`${game} selects a side and plays E2–E4 on the board`, async ({page}) => {
    await page.goto("/iskra-1256.html#" + game);
    await page.locator("#live-" + game).click();
    const level = game !== "chess4";
    const pad = page.locator(`#${game}-pad`), dots = page.locator("#dots");
    await expect(pad).toBeVisible({timeout: 20000});
    await expect(page.locator("#memory")).toHaveText(game === "chess" ? "64" : "4");
    await page.locator("#live-speed").selectOption("2");
    await expect(page.locator("#live-time")).toContainText("measured", {timeout: 25000});
    const rows = async () => (await page.locator("#screen").textContent()).split("\n");
    const shows = pattern => expect.poll(async () => (await rows()).join("\n"), {timeout: 25000}).toMatch(pattern);
    // A П7 listing writes the shapes that both alphabets share in Latin.
    const latin = text => new RegExp(text.replace(/[А-Я]/g, c => "[" + c + ("ABCEHKMOPTX"["АВСЕНКМОРТХ".indexOf(c)] ?? "") + "]"));
    await shows(latin("ШАХМАТЫ"));
    await pad.getByRole("button", {name: "1", exact: true}).click();
    if (level) {
      await shows(game === "chess" ? /3 ГЛУБOKO.*9 MИH/ : /\* 1 БЕЛЫЕ/); // it is ready for a level
      await page.keyboard.press("1");
    }
    await shows(level ? latin("ВАШ ХОД") : /A   B   C[^]*\?/);
    const click = async (file, rank) => {
      const text = await rows(), box = await dots.boundingBox();
      const y = text.findIndex(row => row.startsWith(` ${rank} `));
      const x = text.find(row => /^ +A +B/.test(row)).indexOf(file);
      await page.mouse.click(box.x + (x + 0.5) * box.width / text[0].length, box.y + (y + 0.5) * box.height / text.length);
    };
    await click("E", 2);
    await shows(level ? latin("ВАШ ХОД +E2-") : /52/);
    await page.waitForTimeout(400);
    await click("E", 4);
    if (level) await shows(latin("ВЫ +E2 E4"));
    else await expect.poll(async () => (await rows()).filter(row => / 4 .* П /.test(row)).length, {timeout: 25000}).toBeGreaterThan(0);
    await page.locator("#live-stop").click();
    await expect(page.locator("#state")).toHaveText("Ready");
    await expect(pad).toBeHidden();
  });

test("CRT text keeps the specified 230 by 150 proportions in both views", async ({page}) => {
  for (const width of [390, 1500]) {
    await page.setViewportSize({width, height: 900});
    await page.goto("/iskra-1256.html");
    await expect(page.locator("#state")).toHaveText("Ready");
    for (let view = 0; view < 2; view++) {
      const [text, tube] = await page.evaluate(() => ["#dots", ".tube"].map(s => {
        const {left, right, top, bottom, width, height} = document.querySelector(s).getBoundingClientRect();
        return {left, right, top, bottom, ratio: width / height};
      }));
      expect(Math.abs(text.ratio - 230 / 150)).toBeLessThan(0.02);
      expect(text.left).toBeGreaterThan(tube.left);
      expect(text.right).toBeLessThan(tube.right);
      expect(text.top).toBeGreaterThan(tube.top);
      expect(text.bottom).toBeLessThan(tube.bottom);
      await page.locator("#focus-crt").click();
    }
  }
});

test("Reef Crossing plays both polarities through the stock keyboard", async ({ page }) => {
  await page.goto("/iskra-1256.html#video");
  await page.locator("#live-video").click();
  await expect(page.locator("#live-time")).toContainText("measured");
  await expect(page.locator("#memory")).toHaveText("4");
  await page.locator("#video-pad button").click();
  const screen = page.locator("#screen");
  await expect(screen).toContainText("ЖЖЖЖЖЖЖЖЖЖ");
  await page.waitForFunction(() => document.querySelector("#screen").textContent.split("Ж").length > 280, null, { timeout: 8000 });
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
});

test("Night Journey reads its eight zones and draws on stock П7", async ({ page }) => {
  await page.goto("/iskra-1256.html#journey");
  await page.locator("#live-journey").click();
  await expect(page.locator("#live-time")).toContainText("measured");
  await expect(page.locator("#memory")).toHaveText("4");
  await page.locator("#journey-pad button").click();
  await expect(page.locator("#screen")).toContainText("ЖЖЖЖЖЖЖЖЖЖЖЖЖ", { timeout: 8000 });
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(page.locator("#zones")).toHaveText("Zone position 8 of 8");
});

test("Eclipse plays from one artwork tape and can be paused and restarted", async ({ page }) => {
  const film = JSON.parse(readFileSync(new URL("../src/iskra-eclipse.json", import.meta.url)));
  await page.goto("/iskra-1256.html#eclipse");
  for (const [link, expected] of [["program", Buffer.from("; " + film.credit + "\n" + film.lines.join("\n") + "\n")],
    ["tape", Buffer.from(film.tape, "base64")]]) {
    const download = page.waitForEvent("download");
    await page.locator("#eclipse-" + link).click();
    expect(readFileSync(await (await download).path())).toEqual(expected);
  }
  await page.locator("#live-eclipse").click();
  const clock = page.locator("#live-time");
  await expect(clock).toContainText("measured");
  await expect(page.locator("#memory")).toHaveText("4");
  await page.locator("#eclipse-pad button").click();
  await expect(page.locator("#screen")).toContainText("...+Ж", { timeout: 8000 });
  await page.locator("#live-pause").click();
  await expect(clock).toContainText("Paused");
  await page.locator("#live-speed").selectOption("2");
  await page.locator("#live-pause").click();
  await expect(clock).toContainText("measured");
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(page.locator("#zones")).toHaveText("Zone position 8 of 8");
  await page.locator("#live-eclipse").click();
  await expect(clock).toContainText("measured");
  await page.locator("#eclipse-pad button").click();
  await expect(page.locator("#screen")).toContainText("...+Ж", { timeout: 8000 });
  await page.locator("#live-reset").click();
  await expect(page.locator("#state")).toHaveText("Ready");
});

test("Night Tide runs a separate ROM and leaves the stock session intact", async ({ page }) => {
  await page.goto("/iskra-1256.html#night-tide");
  const play = page.locator("#film-play"), pause = page.locator("#film-pause");
  const status = page.locator("#film-status"), frame = page.locator("#film-clock");
  await play.click();
  await expect(status).toContainText("Playing");
  await expect(frame).toContainText("/ 450");
  const visible = () => page.locator("#film-crt").evaluate(canvas =>
    canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data.some(Boolean));
  await pause.click();
  await expect(status).toHaveText("Paused");
  expect(await visible()).toBe(true);
  const frozen = await frame.textContent();
  await pause.click();
  await expect(frame).not.toHaveText(frozen);
  await page.locator("#film-stop").click();
  await expect(status).toHaveText("Stopped");
  expect(await visible()).toBe(false);
  await play.click();
  await expect(status).toContainText("Playing");
  await expect(page.locator("#memory")).toHaveText("4");
});

test("Orbit decodes its own tape and responds to guest controls", async ({ page }) => {
  await page.goto("/iskra-1256.html#orbit");
  const play = page.locator("#film-play"), pause = page.locator("#film-pause");
  const clock = page.locator("#film-clock");
  await play.click();
  await expect(page.locator("#film-scene")).toContainText("Observatory");
  await expect(clock).toContainText("/ 2190");
  await pause.click();
  await expect(page.locator("#film-status")).toHaveText("Paused");
  const frozen = await clock.textContent();
  await pause.click();
  await expect(clock).not.toHaveText(frozen);
  await play.click();
  await expect(page.locator("#film-scene")).toContainText("0:00");
  await page.locator("#film-stop").click();
  await expect(clock).toBeEmpty();
  await expect(play).toHaveText("Play Orbit");
  await expect(page.locator("#memory")).toHaveText("4");
});

test("One video project switches tests without leaving a hidden player running", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/iskra-1256.html#bad-apple");
  const project = page.locator("#bad-apple");
  const choice = project.getByLabel("Playback test");
  const play = project.locator("#film-play");
  await expect(choice).toHaveValue("bad-apple");
  await expect(project.getByRole("link", { name: /Anira/ })).toBeVisible();
  await expect(project.locator("canvas")).toHaveCount(1);
  await expect(page.locator("#live-panel [id^=live-video], #live-panel #live-journey, #live-panel #live-eclipse")).toHaveCount(0);
  await expect(play).toHaveText("Play Bad Apple!!");
  await play.click();
  await expect(project.locator("#film-clock")).toContainText("/ 1752");
  await choice.selectOption("night-tide");
  await expect(play).toHaveText("Play Night Tide");
  await expect(project.locator("#film-tape")).toHaveAttribute("href", /night\/movie.tap$/);
  await play.click();
  await expect(project.locator("#film-clock")).toContainText("/ 450");
  await choice.selectOption("journey");
  await expect(project.locator("canvas")).toBeHidden();
  await expect(project.locator("#live-journey")).toBeVisible();
  await expect(project.locator("#live-video")).toBeHidden();
  await page.reload();
  await expect(choice).toHaveValue("journey");
  await choice.selectOption("orbit");
  await expect(project.locator("#film-clock")).toBeEmpty();
  await expect(project.locator("#film-tape")).toHaveAttribute("href", /orbit\/movie.tap$/);
  await expect(project.locator("canvas")).toBeVisible();
  expect(await project.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("Local video stays in the tab and uses the museum emulator", async ({ page }) => {
  const { createHash } = await import("node:crypto");
  const source = file => readFileSync(new URL("../public/iskra-1256/orbit/" + file, import.meta.url));
  const { frames, fps } = JSON.parse(source("manifest.json"));
  const header = Buffer.alloc(13);
  header.write("IVLOCAL1");
  header[8] = fps;
  header.writeUInt32LE(frames, 9);
  const body = Buffer.concat([header, source("player.rom"), source("movie.tap")]);
  const buffer = process.env.ISKRA_TEST_VIDEO ? readFileSync(process.env.ISKRA_TEST_VIDEO)
    : Buffer.concat([body, createHash("sha256").update(body).digest()]);
  const file = { name: "private.iskra-video", mimeType: "application/octet-stream", buffer };
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/iskra-1256.html#local-video");
  const play = page.locator("#film-play"), picker = page.locator("#film-file");
  const status = page.locator("#film-status");
  await expect(play).toBeDisabled();
  await expect(page.locator("#film-downloads")).toBeHidden();
  const requests = [];
  page.on("request", r => requests.push(r));
  const broken = Buffer.from(buffer);
  broken[15] ^= 1;
  await picker.setInputFiles({ ...file, buffer: broken });
  await play.click();
  await expect(status).toContainText("checksum mismatch");
  await picker.setInputFiles(file);
  await play.click();
  await expect(status).toHaveText("Playing · " + buffer[8] + " fps");
  await expect(page.locator("#film-clock")).toContainText("/ " + buffer.readUInt32LE(9));
  await page.locator("#film-pause").click();
  await expect(status).toHaveText("Paused");
  await play.click();
  await expect(status).toContainText("Playing");
  await page.locator("#film-choice").selectOption("orbit");
  await expect(picker).toHaveValue("");
  await expect(page.locator("#film-downloads")).toBeVisible();
  expect(requests.every(r => r.method() === "GET" && !/private|movie\.tap|player\.rom/.test(r.url()))).toBe(true);
  await page.locator("#film-choice").selectOption("local-video");
  await expect(play).toBeDisabled();
  expect(await page.locator("#bad-apple").evaluate(n => n.scrollWidth <= n.clientWidth)).toBe(true);
});

test("the gallery shows every game and starts it", async ({page}) => {
  await page.goto("/iskra-games.html");
  const cards = page.locator(".cards li");
  const names = await cards.evaluateAll(items => items.map(item => item.id));
  for (const image of await page.locator(".shot img").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  }
  await page.getByRole("link", {name: "Play Junkyard"}).click();
  await expect(page.locator("#junkyard-pad")).toBeVisible({timeout: 20000});
  await expect(page.locator("#live-time")).toContainText("measured");
  // Each card names a program that the machine page can start, and none is missing.
  const pads = await page.locator(".game-pad").evaluateAll(all => all.map(pad => pad.id.replace("-pad", "")));
  expect(names.toSorted()).toEqual(pads.toSorted());
});

const openBenches = async page => {
  const closed = page.locator("#device-lab .lab-bench:not([open]) > summary");
  while (await closed.count()) await closed.first().click();
};

test("independent converter and external tape benches", async ({page}) => {
  await page.goto("/iskra-1256.html");
  await page.locator('a[href="#device-lab"]').click();
  await expect(page.locator("#device-lab .lab-bench[open]")).toHaveCount(1);
  await openBenches(page);
  const bytes = page.locator("#peripheral-bytes");
  await expect(bytes).toHaveText("-300 mV · bytes 81 2C · 200 µs");
  await page.locator("#peripheral-range").selectOption("1");
  await page.locator("#peripheral-channel").fill("32");
  await page.locator("#peripheral-port").selectOption("39");
  await expect(bytes).toHaveText("-3000 mV · bytes 81 2C · 150 µs");
  await expect(page.locator("#peripheral-read")).toHaveText("Read both tracks");
  await page.locator("#peripheral-protect").check();
  await expect(page.locator("#peripheral-read")).toHaveText("No pulse recorded");
  await expect(page.locator("#peripheral-screen")).toContainText("AHAЛOГ");
  await page.locator("#peripheral-case").selectOption("unwired");
  await expect(page.locator("#peripheral-screen")).toContainText("HE ПPOШEЛ");
  await page.locator("#peripheral-width").selectOption("1");
  await expect(page.locator("#peripheral-pattern")).toContainText("¤");
});

test("analog receiver benchmark and verified two-line cassette", async ({page}) => {
  await page.goto("/iskra-1256.html#device-lab");
  await openBenches(page);
  const timing = page.locator("#peripheral-timing");
  await expect(timing).toContainText("Analog via cassette");
  const first = await timing.textContent();
  await page.locator("#peripheral-size").selectOption({index: 2});
  await expect(timing).not.toHaveText(first);
  await page.locator("#peripheral-replay").click();
  await expect(page.locator("#screen")).toContainText("5.0000000");
  await expect(page.locator("#memory")).toHaveText("4");
});

test("recorded converter phases and processor trials", async ({page}) => {
  await page.goto("/iskra-1256.html#device-lab");
  await openBenches(page);
  const field = name => page.locator("#peripheral-" + name);
  await expect(field("conversion")).toContainText("Published -2560 mV");
  await expect(field("frame")).toContainText("Accepted");
  await field("offset").selectOption("500");
  await expect(field("frame")).toContainText("Rejected");
  await field("phase").press("Home");
  await expect(field("conversion")).toContainText("Pending");
  await field("phase").press("End");
  await field("model").selectOption("ideal");
  await expect(field("conversion")).toContainText("Published 150 mV");
  await expect(field("frame")).toContainText("RAM matches");
  await field("wave").selectOption("threshold");
  await field("model").selectOption("sar");
  await expect(field("conversion")).toContainText("Published 2550 mV");
  await field("model").selectOption("sar-tolerance");
  await expect(field("conversion")).toContainText("Published 2560 mV");
  await field("drift").selectOption("0.001");
  await field("offset").selectOption("0");
  await expect(field("frame")).toContainText("RAM matches");
  await field("flags").selectOption("48");
  await expect(field("differences")).toContainText("W2 differences 0");
  await expect(field("drawings")).toHaveAttribute("href", /\/docs\/revision\.md$/);
});

test("internal recording and experimental sweep", async ({page}) => {
  await page.goto("/iskra-1256.html#device-lab");
  await openBenches(page);
  const field = name => page.locator("#peripheral-" + name);
  await expect(field("pulse")).toContainText("Ninth bit · Track 2");
  await expect(field("archive")).toContainText("55040 of 55040");
  await field("fill").selectOption("1");
  await expect(field("pulse")).toContainText("Ninth bit · Track 1");
  await field("slot").press("End");
  await expect(field("pulse")).toContainText("Separator · Both tracks");
  await field("slot").press("Home");
  await field("byte").selectOption("00");
  await expect(field("pulse")).toContainText("Data bit 0 · Track 2");
  await expect(field("evidence")).toHaveAttribute("href", /[a-f0-9]{40}\/docs\/scanout.md$/);
  const ink = () => field("raster").evaluate(canvas => {
    const { data } = canvas.getContext("2d").getImageData(0, 0, 512, 256);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] === 255) count++;
    return count;
  });
  const normal = await ink();
  expect(normal).toBeGreaterThan(0);
  await expect(field("scan")).toContainText("33/282 · Row 3");
  await field("width").selectOption("1");
  await expect(field("scan")).toContainText("Row 2");
  expect(await ink()).toBeGreaterThan(normal * 2);
  await field("board").selectOption("10000000");
  await field("line").press("End");
  await expect(field("scan")).toContainText("313/313 · Vertical blanking");
  await expect(field("motion")).toContainText("170 of 404");
});
