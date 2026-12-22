import {test, expect} from '@playwright/test';
import evidence from '../src/iskra-rom-evidence.json' with {type:'json'};

test('Trainer ROM evidence keeps forced and bounded reads out of session totals', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  const filter = page.locator('#rom-filter');
  await expect(page.locator('#rom-byte')).toContainText('emit_completed_message');
  await page.selectOption('#rom-image',{index:1});
  const total = await page.locator('#rom-totals').innerText();
  const gaps = Object.values(evidence.extra);
  for (const [key, count, text] of [
    ['zero', gaps.length, ''],
    ['bounded-only', gaps.filter(r => r.tier === 'bounded').length, 'Bounded recording only'],
    ['selector', gaps.filter(r => r.tier === 'selector').length, 'forced A3'],
    ['unresolved', gaps.filter(r => r.tier === 'unresolved').length, 'Padding remains unproved'],
    ['slots', gaps.filter(r => r.slot).length, 'Forced read at $0064'],
    ['pattern', 91, '· $38'],
    ['pairs', 15, 'TABLE RET byte pattern'],
  ]) {
    await filter.selectOption(key);
    await expect(page.locator('#rom-count')).toHaveText(count+' matches');
    await expect(page.locator('#rom-byte')).toContainText(text);
    await expect(page.locator('#rom-totals')).toHaveText(total);
  }
  await page.selectOption('#rom-image',{index:0});
  await expect(filter.locator('[value="selector"]')).toHaveCount(0);
  await expect(filter).toHaveValue('all');
});
