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
    ['keyboard', 14, 'Completed stock keyboard replay'],
    ['keyboard-bounded', 17, 'Bounded stock keyboard recording'],
    ['unresolved', evidence.counts.open, 'Unresolved'],
    ['slots', gaps.filter(r => r.slot && r.tier==='unresolved').length, 'Forced read at $0069'],
    ['media', gaps.filter(r => r.tier === 'media').length, 'Completed cassette fault replay'],
    ['media-bounded', 2, 'No completed wait verified'],
    ['edited', 14, 'Completed edited cassette replay'],
    ['edited-bounded', 6, 'No completed wait verified'],
    ['excluded', evidence.counts.excluded, 'Proven unreachable'],
    ['pattern', 60, '· $38'],
    ['pairs', 12, 'TABLE RET byte pattern'],
  ]) {
    await filter.selectOption(key);
    await expect(page.locator('#rom-count')).toHaveText(count+' matches');
    await expect(page.locator('#rom-byte')).toContainText(text);
    await expect(page.locator('#rom-totals')).toHaveText(total);
  }
  await expect(page.locator('#rom-accounted')).toContainText(/[1-9][\d,]* accounted for/);
  await filter.selectOption('keyboard-bounded');
  const replay = page.getByRole('button',{name:'Replay keyboard sequence'});
  for (const addr of ['003A','0042','0045']) {
    await page.fill('#rom-address',addr);
    await page.press('#rom-address','Tab');
    await expect(page.locator('#rom-byte h3')).toContainText('$'+addr);
    await expect(page.locator('#rom-byte')).toContainText('Bounded stock keyboard recording');
    await expect(replay).toHaveCount(0);
  }
  await filter.selectOption('keyboard');
  for (const addr of ['0041','004B','004C','004D','06CB','0EEB']) {
    await page.fill('#rom-address',addr);
    await page.press('#rom-address','Tab');
    await expect(page.locator('#rom-byte h3')).toContainText('$'+addr);
    if (addr === '06CB') await expect(page.locator('#rom-byte')).toContainText('falls through without a forced selector');
    await replay.click();
    await expect(page.locator('#rom-byte pre').last()).toContainText('Keyboard wait reached.', {timeout:15000});
  }
  await filter.selectOption('edited-bounded');
  await expect(page.getByRole('button',{name:/Replay edited cassette/})).toHaveCount(0);
  await filter.selectOption('edited');
  for (const [address,item] of Object.entries(evidence.extra)) {
    if (item.tier !== 'edited') continue;
    const addr = Number(address).toString(16).padStart(4,'0').toUpperCase();
    await page.fill('#rom-address',addr);
    await page.press('#rom-address','Tab');
    await expect(page.locator('#rom-byte h3')).toContainText('$'+addr);
    for (const h of item.routes) {
      const button = page.getByRole('button',{name:'Replay edited cassette · '+h.role});
      await button.click();
      await expect(button.locator('+ pre')).toContainText('4,089', {timeout:15000});
    }
  }
  await filter.selectOption('media');
  for (const [address, item] of Object.entries(evidence.extra)) {
    if (item.tier !== 'media') continue;
    const addr = Number(address).toString(16).padStart(4,'0').toUpperCase();
    await page.fill('#rom-address',addr);
    await page.press('#rom-address','Tab');
    await expect(page.locator('#rom-byte h3')).toContainText('$'+addr);
    await page.getByRole('button',{name:'Replay cassette fault'}).click();
    await expect(page.locator('#rom-byte pre').last()).toContainText('4,089', {timeout:15000});
  }
  await page.selectOption('#rom-image',{index:0});
  await expect(page.locator('#rom-closure')).toBeHidden();
  await expect(filter.locator('[value="keyboard"]')).toHaveCount(0);
  await expect(filter).toHaveValue('all');
});
