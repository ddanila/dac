import {test, expect} from '@playwright/test';

test('ROM replay, motion preference, frame stepping and F1 boundary', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/ps2-model-80.html');
  const canvas = page.locator('#screen');
  await expect(page.getByRole('button', {name:'Play', exact:true})).toBeEnabled();
  await expect(canvas).toHaveAttribute('data-frame', '0');
  const original = await canvas.evaluate(c => c.toDataURL());
  expect(await canvas.evaluate(c => c.getContext('2d').getImageData(0,0,720,400).data.filter((v,i) => i%4!==3 && v>0).length)).toBeGreaterThan(10000);
  for (const frame of ['1','2','3','0']) {
    await page.getByRole('button', {name:'Next frame'}).click();
    await expect(canvas).toHaveAttribute('data-frame', frame);
  }
  await page.getByRole('button', {name:'Replay', exact:true}).click();
  expect(await canvas.evaluate(c => c.toDataURL())).toBe(original);
  await page.getByRole('button', {name:'Play', exact:true}).click();
  await expect(page.getByRole('button', {name:'Pause', exact:true})).toBeVisible();
  await expect.poll(() => canvas.evaluate(c => c.toDataURL())).not.toBe(original);
  await page.keyboard.press('F1');
  await expect(canvas).toHaveAttribute('data-ended', 'true');
  await expect(page.getByRole('status')).toContainText('retries boot');
  expect(await canvas.evaluate(c => c.getContext('2d').getImageData(0,0,720,400).data.filter((v,i) => i%4!==3 && v>0).length)).toBe(0);
  await page.getByRole('button', {name:'Replay', exact:true}).click();
  await expect(canvas).toHaveAttribute('data-ended', 'false');
  await page.getByRole('button', {name:'Press F1', exact:true}).click();
  await expect(canvas).toHaveAttribute('data-ended', 'true');
  expect(errors).toEqual([]);
});

test('small screen and unavailable artwork', async ({page}) => {
  await page.setViewportSize({width:375, height:812});
  await page.goto('/ps2-model-80.html');
  await expect(page.getByRole('button', {name:'Play', exact:true})).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.route('**/ps2-model-80/prompt.json', route => route.fulfill({status:404, body:'missing'}));
  await page.reload();
  await expect(page.getByRole('status')).toContainText('could not be loaded');
  await expect(page.getByRole('button', {name:'Press F1', exact:true})).toBeDisabled();
});
