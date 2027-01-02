import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { historicalScreen, expectHistoricalPrompt, typeHistorical } from './historical-screen.js';

async function exportedDisk(page) {
  await page.locator('#media-controls').evaluate(e => e.open = true);
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  return readFile(await (await download).path());
}

// Optional longer real-OS qualification; no extra historical boot in routine CI.
test('S600 file editing and checkpoint restore preserve guest text and disk bytes', async ({ page }) => {
  test.skip(process.env.DAC_HISTORICAL_QUALIFICATION !== '1', 'Run npm run test:historical explicitly.');
  test.setTimeout(120000);
  // Keep the key manifest for real DOM-to-matrix Ctrl+Z input; omit heavy meshes.
  await page.route(/\/models\/robotron-1715m\/(?!model\.json)/,
    route => route.fulfill({ status: 503, body: 'Geometry omitted in OS workflow fixture' }));
  await page.goto('/');
  await expect(page.locator('#power')).toBeEnabled();
  await page.locator('#media-controls').evaluate(e => e.open = true);
  await page.locator('#writable').check();
  await page.locator('#historical').click();
  await expect(page.locator('#power')).toBeEnabled();
  await page.locator('#turbo').check();
  await page.locator('#power').click();
  await expectHistoricalPrompt(page);
  await expect(page.locator('#keyboard-mode')).toContainText('Keyboard firmware');

  await typeHistorical(page, 'PIP\n');
  await expect.poll(() => historicalScreen(page), { timeout: 15000 }).toMatch(/\n\*[^\n]*$/);
  await typeHistorical(page, 'DACEDIT.TXT=CON:\n');
  await expect.poll(() => historicalScreen(page)).toContain('*DACEDIT.TXT=CON:');
  await typeHistorical(page, 'S600 CHECKPOINT TEXT\n');
  await expect.poll(() => historicalScreen(page)).toContain('S600 CHECKPOINT TEXT');
  await page.locator('#screen-view').click();
  await page.locator('#screen').focus();
  await page.keyboard.press('Control+KeyZ', { delay: 150 });
  await expect.poll(() => historicalScreen(page), { timeout: 20000 }).toMatch(/\n\*[^\n]*$/);
  await typeHistorical(page, '\n');
  await expectHistoricalPrompt(page, 15000);
  await typeHistorical(page, 'TYPE DACEDIT.TXT\n');
  await expect.poll(() => historicalScreen(page), { timeout: 15000 })
    .toMatch(/TYPE DACEDIT\.TXT\nS600 CHECKPOINT TEXT\nA>$/);

  await page.locator('#checkpoint-controls').evaluate(e => e.open = true);
  await page.locator('#checkpoint-name').fill('S600 edited file');
  await page.locator('#checkpoint-save').click();
  await expect(page.locator('#checkpoint-status')).toContainText('saved with both disks');
  const savedDisk = await exportedDisk(page);
  const savedScreen = await historicalScreen(page);
  await typeHistorical(page, 'ERA DACEDIT.TXT\n');
  await expect.poll(() => historicalScreen(page), { timeout: 15000 }).toMatch(/ERA DACEDIT\.TXT\nA>$/);
  expect((await exportedDisk(page)).equals(savedDisk), await historicalScreen(page)).toBe(false);

  await page.locator('#checkpoint-restore').click();
  await expect(page.locator('#checkpoint-status')).toContainText('restored');
  await expect.poll(() => historicalScreen(page)).toBe(savedScreen);
  expect((await exportedDisk(page)).equals(savedDisk)).toBe(true);
  await typeHistorical(page, 'TYPE DACEDIT.TXT\n');
  await expect.poll(() => historicalScreen(page), { timeout: 15000 })
    .toMatch(/TYPE DACEDIT\.TXT\nS600 CHECKPOINT TEXT\nA>$/);
  await expect(page.locator('#error')).toBeEmpty();
});

test('WordStar guide detects save and reopen and restores its own recovery point', async ({page})=>{
 test.skip(process.env.DAC_HISTORICAL_QUALIFICATION!=='1','Optional real application workflow.');
 test.setTimeout(150000);
 await page.route(/\/models\/robotron-1715m\/(?!model\.json)/,r=>r.fulfill({status:503,body:'No geometry in application fixture'}));
 await page.goto('/?activity=wordstar');
 await expect(page.locator('#power')).toBeEnabled();
 await page.locator('#media-controls').evaluate(e=>e.open=true);
 await page.locator('#writable').check();await page.locator('#historical').click();
 await expect(page.locator('#power')).toBeEnabled();await page.locator('#turbo').check();await page.locator('#power').click();
 await expectHistoricalPrompt(page);
 const guide=page.locator('#activity-instructions'),checks=guide.locator('input[type=checkbox]');
 await expect(checks.nth(0)).toBeChecked();
 await guide.getByRole('button',{name:'Save practice recovery point',exact:true}).click();
 await expect(guide.locator('[data-practice-status]')).toContainText('saved');
 await typeHistorical(page,'WS DAC.TXT\n');
 await expect.poll(()=>historicalScreen(page),{timeout:20000}).toContain('A:DAC.TXT');
 await typeHistorical(page,'HELLO FROM DAC\n');
 await expect(checks.nth(2)).toBeChecked();
 await page.locator('#screen-view').click();await page.locator('#screen').focus();
 await page.keyboard.press('Control+KeyK',{delay:150});
 await typeHistorical(page,'D');
 await expect.poll(()=>historicalScreen(page),{timeout:20000}).toContain('EDITING NO FILE');
 await expect(checks.nth(3)).toBeChecked({timeout:10000});
 await typeHistorical(page,'D');
 await expect.poll(()=>historicalScreen(page)).toContain('NAME OF FILE');
 await typeHistorical(page,'DAC.TXT\n');
 await expect.poll(()=>historicalScreen(page),{timeout:20000}).toContain('HELLO FROM DAC');
 await expect(checks.nth(4)).toBeChecked();
 await guide.getByRole('button',{name:'Restore practice recovery point',exact:true}).click();
 await expectHistoricalPrompt(page);
 await expect(checks.nth(3)).not.toBeChecked();
 await expect(checks.nth(4)).not.toBeChecked();
 await expect(page.locator('#error')).toBeEmpty();
});

test('INFO runs Z80 exercises from drive B on the reference machine', async ({page}) => {
  test.skip(process.env.DAC_HISTORICAL_QUALIFICATION !== '1', 'Optional TOS/M qualification');
  test.setTimeout(180000);
  await page.route(/\/models\/robotron-1715m\/(?!model\.json)/, r => r.abort());
  await page.goto('/?activity=info');
  await expect(page.locator('#power')).toBeEnabled();
  await expect(page.locator('#disk-b-status')).toContainText('inserted');
  await page.locator('#turbo').check();
  await page.locator('#power').click();
  await expectHistoricalPrompt(page);
  for (const [command, result] of [
    ['VIDEO','Both rows now match.'],
    ['HELLO','FCB name [8] = HELLO'],
    ['DIR','Private DMA found INFO    COM'],
    ['STACK','Seven levels back at menu'],
    ['BATCH','Replay order = DIR B: then B:INFO'],
    ['PRINT','INFO 1991 PRINT OK'],
    ['KEYS','Press A or Shift+A now'],
  ]) {
    await typeHistorical(page, 'B:INFO '+command+'\n');
    await expect.poll(() => historicalScreen(page), {timeout: 20000}).toContain(result);
    if (command === 'VIDEO') {
      // A black-on-green MENU in each row, then ordinary green-on-black OUTSIDE.
      // Sample the top-left background dot of M and O in the 8x12 reference font.
      await expect.poll(() => page.locator('#screen').evaluate(canvas => {
        const ctx = canvas.getContext('2d');
        return [4,6].map(row => [9,15].map(column =>
          ctx.getImageData(column*8,row*12,1,1).data[1] > 100));
      })).toEqual([[true,false],[true,false]]);
    }
    if (command === 'KEYS') {
      await typeHistorical(page, 'a');
      await expect.poll(() => historicalScreen(page)).toContain('S600 bytes = E0 61');
    }
    await expectHistoricalPrompt(page,15000);
  }
  await expect(page.locator('#activity-instructions')).toContainText('8 of 8');
  await page.locator('#printer-panel').evaluate(e => e.open=true);
  const download = page.waitForEvent('download');
  await page.locator('#printer-export').click();
  const data = await readFile(await (await download).path());
  expect(data.subarray(0,2000)).toEqual(Buffer.alloc(2000));
  expect(data.subarray(2000).toString()).toBe('INFO 1991 PRINT OK\r\n');
});
