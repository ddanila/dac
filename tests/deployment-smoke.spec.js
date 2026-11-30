import {test, expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {expectHistoricalPrompt, historicalScreen, typeHistorical} from './historical-screen.js';
import manifest from '../src/robotron-media.json' with {type:'json'};
import {readFile} from 'node:fs/promises';

// Exercise real boot, keyboard and disk export without the expensive CAD renderer.
// Full 3D picking remains in historical-media.spec.js on nightly/manual runs.
test('museum boots TOS/M, accepts DIR and exports the unchanged disk', async ({page}) => {
  // Keep the actual keyboard map; only mesh/photo loading is omitted.
  await page.route(/\/models\/robotron-1715m\/(?!model\.json)/,
    route => route.fulfill({status:503,body:'CAD omitted in deployment smoke'}));
  await page.goto('/');
  await expect(page.locator('#power')).toBeEnabled();
  await expect(page.locator('#key-list-toggle')).toBeEnabled();
  await expect(page.locator('#media-label')).toHaveText('S550 · TOS/M 1.0');
  await page.locator('#turbo').check();
  await page.locator('#power').click();
  await expectHistoricalPrompt(page);
  await typeHistorical(page, 'DIR\n');
  await expect.poll(() => historicalScreen(page), {timeout:15000}).toMatch(/PIP\s+COM/);
  await expectHistoricalPrompt(page,15000);
  await page.locator('#power').click();
  await page.locator('#media-controls').evaluate(e => e.open = true);
  const downloaded = page.waitForEvent('download');
  await page.locator('#export').click();
  const bytes = await readFile(await (await downloaded).path());
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(manifest.files[2].sha256);
  await expect(page.locator('#error')).toBeEmpty();
});

for (const [file, lang] of [['index','en'],['ru','ru']]) {
  test(`1715W ${lang} guide serves its links and verified ROM`, async ({page,request}) => {
    await page.goto(`/docs/robotron-1715w/${file}.html`);
    await expect(page.locator('html')).toHaveAttribute('lang',lang);
    const links = await page.locator('a[href],link[href]').evaluateAll(nodes => nodes.map(n=>n.href));
    for (const href of new Set(links)) {
      if (new URL(href).origin !== new URL(page.url()).origin) continue;
      expect((await request.get(href)).ok(),href).toBe(true);
    }
    const rom = await (await request.get('/docs/robotron-1715w/rom-w4.bin')).body();
    const identity = await (await request.get('/docs/robotron-1715w/rom-w4.json')).json();
    expect(rom.length).toBe(2048);
    expect(createHash('sha256').update(rom).digest('hex')).toBe(identity.sha256);
    await page.setViewportSize({width:390,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}
