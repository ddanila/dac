// Play each real-time program and save what the emulated display shows.
// Run the development server, then: node scripts/shoot-iskra-games.mjs [url] [names...]
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const [url = "http://127.0.0.1:4198/", ...names] = process.argv.slice(2);
const out = process.env.SHOTS || "public/iskra-1256/games";
const start = [81, 1500];
const L = 4, R = 6, U = 8, D = 2;
const keys = (list, wait) => [...list].map(k => [Number(k), wait]);
// Each entry lists a key and the pause after it in milliseconds at double speed.
const plays = {
  cascade: [[0, 0], ...["440", "660", "50", "4440", "6660", "5440", "5660", "0", "440"].flatMap(p => keys(p, 350)), [L, 1200]],
  sokoban: keys([U, L, L, L, U, U, U, L, L], 700),
  maze: [[81, 9000], [U, 1500], [U, 1500]],
  game2048: [start, ...Array.from({ length: 44 }, (_, i) => [[L, D, L, D, R, D][i % 6], 850])],
  laser: [[81, 7000], [5, 2500], [R, 700], [5, 2500]],
  xonix: [start, [R, 450], [D, 1800], [L, 250], [U, 420]],
  junkyard: [[81, 2500], [5, 700]],
  seabattle: [[81, 4000], [81, 4500], ...[[R, R], [D, R], [L, D], [D, R], [R, U], [U, U], [L, L], [D, D]].flatMap(([a, b]) => [[a, 250], [b, 250], [5, 2500]])],
  chess: [[1, 1500], [1, 9000], ...[[5, 2, 5, 4], [7, 1, 6, 3], [6, 1, 3, 4]].flatMap(m => m.map((k, i) => [k, i === 3 ? 22000 : 400])), [4, 400], [2, 600]],
  chessrom: [[1, 700], [2, 1500], ...[[5, 2, 5, 4], [7, 1, 6, 3], [6, 1, 3, 4]].flatMap(m => m.map((k, i) => [k, i === 3 ? 9000 : 400])), [4, 400], [2, 600]],
  chess4: [[1, 3500], ...[[5, 2, 5, 4], [7, 1, 6, 3]].flatMap(m => m.map((k, i) => [k, i === 3 ? 32000 : 400]))],
  eclipse: [[81, 14000]],
  journey: [[81, 2000]],
  video: [[81, 1800]],
};
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const queue = Object.keys(plays).filter(n => !names.length || names.includes(n));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let name; (name = queue.shift());) {
    const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
    await page.goto(url + "iskra-1256.html?play=" + name);
    await page.locator("#" + name + "-pad").waitFor({ timeout: 30000 });
    await page.locator("#live-speed").selectOption("2");
    await page.waitForFunction(() => /measured/.test(document.querySelector("#live-time").textContent), null, { timeout: 30000 });
    await page.waitForTimeout(3500);
    for (const [key, wait] of plays[name]) {
      if (key === 81) await page.locator("#" + name + '-pad [data-code="81"]').click();
      else await page.keyboard.press(String(key));
      await page.waitForTimeout(wait);
    }
    const image = await page.evaluate(() => {
      const crt = document.querySelector("#dots");
      const canvas = Object.assign(document.createElement("canvas"), { width: 960, height: 600 });
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#0c1a16";
      ctx.fillRect(0, 0, 960, 600);
      ctx.drawImage(crt, 40, 40, 880, 520);
      return canvas.toDataURL("image/webp", 0.8).split(",")[1];
    });
    writeFileSync(out + "/" + name + ".webp", Buffer.from(image, "base64"));
    console.log(name, (await page.locator("#screen").textContent()).trimEnd().split("\n").at(-1));
    await page.close();
  }
}));
await browser.close();
