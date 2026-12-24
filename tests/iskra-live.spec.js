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

test("Sokoban pushes a box, takes it back and starts again", async ({page}) => {
  await page.goto("/iskra-1256.html#sokoban");
  await page.locator("#live-sokoban").click();
  const screen = page.locator("#screen");
  const pad = page.locator("#sokoban-pad");
  await expect(pad).toBeVisible({timeout: 20000});
  await expect(page.locator("#cascade-pad")).toBeHidden();
  await expect(page.locator("#memory")).toHaveText("4");
  const count = (moves, pushes) =>
    expect(screen).toContainText(new RegExp(`XOДЫ +${moves} +TOЛЧKИ +${pushes}(?!\\d)`), {timeout: 12000});
  await count(0, 0);
  // Wait for each step. The game ignores keys while it draws.
  for (const [i, key] of ["Up", "Left", "Left", "Left", "Up", "Up", "Up", "Left"].entries()) {
    await page.keyboard.press("Arrow" + key);
    await count(i + 1, i === 7 ? 1 : 0);
  }
  await pad.getByRole("button", {name: "5 Undo"}).click();
  await count(7, 0);
  await pad.getByRole("button", {name: "ПУСК"}).click();
  await count(0, 0);
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(pad).toBeHidden();
});

test("Maze builds, walks, turns and shows its map", async ({page}) => {
  await page.goto("/iskra-1256.html#maze");
  await page.locator("#live-maze").click();
  const screen = page.locator("#screen");
  const pad = page.locator("#maze-pad");
  await expect(pad).toBeVisible({timeout: 20000});
  await expect(page.locator("#sokoban-pad")).toBeHidden();
  await expect(page.locator("#memory")).toHaveText("4");
  await expect(screen).toContainText("KAPTA", {timeout: 12000});
  // Building takes 12 nominal seconds.
  await page.locator("#live-speed").selectOption("2");
  await pad.getByRole("button", {name: "ПУСК"}).click();
  await expect(screen).toContainText(/ШAГИ +0/, {timeout: 20000});
  const compass = async () => (await screen.textContent()).match(/KOMПAC (\S+)/)?.[1];
  const names = ["CEBEP", "BOCTOK", "ЮГ", "ЗAПAД"];
  // The first heading is open, east or south. The maze itself is random.
  const heading = names.indexOf(await compass());
  expect([1, 2]).toContain(heading);
  await page.keyboard.press("ArrowUp");
  await expect(screen).toContainText(/ШAГИ +1(?!\d)/);
  await page.keyboard.press("ArrowRight");
  await expect.poll(compass).toBe(names[heading + 1]);
  await expect(screen).toContainText(/ШAГИ +1(?!\d)/);
  await pad.getByRole("button", {name: "5 Map"}).click();
  await expect.poll(async () => (await screen.textContent()).split("\n").slice(0, 15)
    .map(row => row.slice(44, 59)).join("\n")).toMatch(/^:{15}\n[^]*\*[^]*\n:{15}$/);
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(pad).toBeHidden();
});

test("2048 slides, joins and scores tiles", async ({page}) => {
  await page.goto("/iskra-1256.html#game2048");
  await page.locator("#live-game2048").click();
  const screen = page.locator("#screen");
  const pad = page.locator("#game2048-pad");
  await expect(pad).toBeVisible({timeout: 20000});
  await expect(page.locator("#maze-pad")).toBeHidden();
  await expect(page.locator("#memory")).toHaveText("4");
  // The typed listing shows the same words, so look for the title in its place.
  await expect.poll(() => screen.textContent(), {timeout: 20000}).toMatch(/^ {44}2 0 4 8 /);
  await page.locator("#live-speed").selectOption("2");
  const board = async () => {
    const rows = (await screen.textContent()).split("\n");
    return {
      tiles: [0, 1, 2, 3].flatMap(y => [0, 1, 2, 3].map(x =>
        Number(rows[y * 4 + 1].slice(x * 10 + 2, x * 10 + 9).replace(".", "")))),
      score: Number(rows[3].slice(44)),
    };
  };
  const sum = async () => (await board()).tiles.reduce((a, b) => a + b);
  await pad.getByRole("button", {name: "ПУСК"}).click();
  await expect.poll(sum).toBeGreaterThan(3);
  // The tiles are random. Every changed board gains a 2 or a 4.
  for (let turn = 0; turn < 12; turn++) {
    const before = await sum();
    await page.keyboard.press(["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"][turn % 4]);
    // The longest slides take almost 1.5 s, halved at double speed.
    await page.waitForTimeout(1000);
    expect([0, 2, 4]).toContain(await sum() - before);
  }
  const {tiles, score} = await board();
  expect(tiles.every(tile => tile === 0 || Number.isInteger(Math.log2(tile)))).toBe(true);
  // A tile made from 2s scores at most (exponent - 1) times itself, less for each 4 dealt.
  const most = tiles.filter(Boolean).reduce((a, tile) => a + (Math.log2(tile) - 1) * tile, 0);
  expect(score).toBeGreaterThan(0);
  expect(score).toBeLessThanOrEqual(most);
  await page.locator("#live-stop").click();
  await expect(page.locator("#state")).toHaveText("Ready");
  await expect(pad).toBeHidden();
});

test("Laser chooses and turns mirrors", async ({page}) => {
  await page.goto("/iskra-1256.html#laser");
  await page.locator("#live-laser").click();
  const screen = page.locator("#screen");
  const pad = page.locator("#laser-pad");
  await expect(pad).toBeVisible({timeout: 20000});
  await expect(page.locator("#game2048-pad")).toBeHidden();
  await expect(page.locator("#memory")).toHaveText("4");
  // The typed listing shows the same words, so look for the title in its place.
  await expect.poll(() => screen.textContent(), {timeout: 20000}).toMatch(/^Л A З E P /);
  await page.locator("#live-speed").selectOption("2");
  await pad.getByRole("button", {name: "ПУСК"}).click();
  await expect(screen).toContainText(/XOДЫ +0/, {timeout: 25000});
  const cursor = async () => {
    const text = await screen.textContent();
    return {at: text.search(/\[[/\\]\]/), mirror: text.match(/\[([/\\])\]/)?.[1]};
  };
  await expect.poll(async () => (await cursor()).at).toBeGreaterThan(0);
  await expect(screen).toContainText(/\n>/);
  const first = await cursor();
  await pad.getByRole("button", {name: "5 Turn"}).click();
  await expect(screen).toContainText(/XOДЫ +1(?!\d)/, {timeout: 10000});
  expect(await cursor()).toEqual({at: first.at, mirror: first.mirror === "/" ? "\\" : "/"});
  // One turn can solve the first level, and then the cursor stays.
  if (!/ГOTOBO!/.test(await screen.textContent())) {
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await cursor()).at).not.toBe(first.at);
    await expect.poll(async () => (await cursor()).at).toBeGreaterThan(0);
  }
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
  for (const [link, expected] of [["program", Buffer.from(film.lines.join("\n") + "\n")],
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
  await expect(choice).toHaveValue("orbit");
  await expect(project.locator("canvas")).toHaveCount(1);
  await expect(page.locator("#live-panel [id^=live-video], #live-panel #live-journey, #live-panel #live-eclipse")).toHaveCount(0);
  await expect(play).toHaveText("Play Orbit");
  await play.click();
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
