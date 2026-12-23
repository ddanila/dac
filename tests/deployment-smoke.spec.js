import {test, expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {expectHistoricalPrompt, historicalScreen, typeHistorical} from './historical-screen.js';
import manifest from '../src/robotron-media.json' with {type:'json'};
import {readFile} from 'node:fs/promises';

// Exercise real boot, keyboard and disk export without the expensive CAD renderer.
// Full 3D picking remains in keyboard-gestures.spec.js on explicit full runs.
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

test('Iskra boots its ROM, calculates and replays the Д14 vector product', async ({page}) => {
  // An old manifest can point to an equally old but internally consistent
  // module. Simulate a stale first response even at the versioned URL.
  let stale = true;
  await page.route('**/iskra-1256/machine.json*', route => {
    if (!new URL(route.request().url()).searchParams.has('v') || stale) {
      stale = false;
      return route.fulfill({ json: { sha256: 'previous-release' } });
    }
    return route.continue();
  });
  await page.goto('/iskra-1256.html');
  const screen = page.locator('#screen');
  await expect(screen).toHaveText(':');
  const ids = await page.locator('#keys button').evaluateAll(keys => keys.map(k=>Number(k.dataset.switch)).sort((a,b)=>a-b));
  expect(ids).toEqual(Array.from({length:110},(_,i)=>i+1));
  const contact = sw => page.locator('[data-switch="'+sw+'"]').click();
  // Replicate 36*8.25+35 SQR⇒A00, with lower register on S44.
  for (const sw of [4,7,15,9,11,3,6,13,4,6,109,44,34,59,1,1,82]) await contact(sw);
  await expect(screen).toContainText('302.91608');
  await contact(108);
  await expect(screen).toHaveText(':');
  const line = page.getByLabel('Keyboard line');
  await line.fill('A00=>A01');
  await line.press('Enter');
  await expect(screen).toContainText('302.91608');
  await expect.poll(()=>page.locator('#dots').evaluate(canvas=>
    canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some(b=>b!==0)
  )).toBe(true);
  await line.fill('372*123');
  await line.press('Enter');
  await expect(screen).toContainText('45756.000');
  await line.fill('A00/2');
  await line.press('Enter');
  await expect(screen).toContainText('22878.000');
  await page.locator('#program').selectOption('library-03');
  await page.locator('#play').click();
  await expect(screen).toContainText(/C1=-14\.000000\s+C2= 0\.0000000\s+C3= 7\.0000000/);
  await page.locator('#restart').click();
  await expect(screen).toHaveText(':');
  await page.locator('#assist').uncheck();
  await line.fill('372*123');
  await line.press('Enter');
  await expect(screen).toContainText('OШИБKA 1');
});

test('Iskra accepts edited inputs and runs both registers of КЛАВ', async ({page}) => {
  await page.goto('/iskra-1256.html');
  const program = page.locator('#program');
  const play = page.locator('#play');
  const screen = page.locator('#screen');
  await expect(program.locator('optgroup')).toHaveCount(5);
  await page.locator('#replies summary').click();
  await page.locator('#inputs').fill('1\n0\n0\n0\n1\n0');
  await play.click();
  await expect(screen).toContainText(/C1= 0\.0000000\s+C2= 0\.0000000\s+C3= 1\.0000000/);
  await program.selectOption('factory-keyboard');
  await play.click();
  await expect(screen).toContainText('TECT KЛAB ПPOШEЛ');
  await page.locator('#manual').click();
  await expect(play).toBeEnabled();
  await page.locator('#keys .next').click();
  await expect(page.locator('#guide')).toContainText('2 / 214');
  await page.locator('[data-switch="6"]').click();
  await expect(screen).toContainText(/HEПPABИЛЬHЫЙ KOД:\s+5/);
  await expect(page.locator('#guide')).toBeEmpty();
  await program.selectOption('manual-delimiter');
  await play.click();
  await expect(page.locator('#diagnostic')).toContainText('error 37');
});

test('Iskra replays a pasted listing and validates it before clearing RAM', async ({page}) => {
  await page.goto('/iskra-1256.html');
  await page.locator('#workbench summary').click();
  const draft = page.locator('#draft');
  const run = page.locator('#run-draft');
  const screen = page.locator('#screen');
  await page.locator('#numbered').check();
  await draft.fill('1 2^21=>А00\n2 ПЕЧАТЬ(А00,)');
  await run.click();
  await expect(screen).toContainText('2097152.0');
  await draft.fill('1 2^2=>А00\n3 ПЕЧАТЬ(А00,)');
  await run.click();
  await expect(page.locator('#message')).toContainText('Line 2');
  await expect(screen).toContainText('2097152.0');
  await page.locator('#program').selectOption('manual-convert');
  await page.locator('#copy-listing').click();
  await expect(page.locator('#numbered')).not.toBeChecked();
  await run.click();
  await expect(screen).toContainText('12.340000-56.780000');
});

test('Iskra identifies restored sessions and runs their reviewed examples', async ({page}) => {
  await page.goto('/iskra-1256.html');
  const program = page.locator('#program');
  await expect(program.locator('optgroup[label="Restored software"] option')).toHaveCount(16);
  for (const [id, source, note, result] of [
    ['workbook-error', /djvu.online/, 'А20', /12\.570[\s\S]*0\.056[\s\S]*0\.45/],
    ['workbook-fit', /djvu.online/, '−0.0008', /-0\.0025.*0\.5144/],
    ['bottles-adapted', /bolknote.ru/, 'error 32', /NO MORE BOTTLES[\s\S]*99 ON THE WALL!/],
  ]) {
    await program.selectOption(id);
    await page.locator('#restoration summary').click();
    await expect(page.locator('#source')).toHaveAttribute('href', source);
    await expect(page.locator('#corrections')).toContainText(note);
    await page.locator('#play').click();
    await expect(page.locator('#screen')).toContainText(result);
  }
  await program.selectOption('library-03');
  await expect(page.locator('#restoration')).toBeHidden();
});

test('Iskra replays two synthetic ADC channels only with device 32 attached', async ({page}) => {
  await page.goto('/iskra-1256.html');
  await page.selectOption('#program', 'adc');
  await expect(page.locator('#adc')).toBeChecked();
  await page.click('#play');
  await expect(page.locator('#screen')).toContainText(/0\s+0\s+510[\s\S]*128\s+256\s+254[\s\S]*255\s+510\s+0/);
  await page.uncheck('#adc');
  await page.click('#play');
  await expect(page.locator('#screen')).toContainText('OШИБKA 43');
  await page.selectOption('#program', 'library-03');
  await expect(page.locator('#adc')).not.toBeChecked();
});

test('Iskra runs Life, prints both surveys and displays titration curves', async ({page}) => {
  await page.goto('/iskra-1256.html');
  await page.selectOption('#program', 'life');
  await expect(page.locator('#ram')).toHaveValue('8');
  await page.click('#play');
  await expect(page.locator('#screen')).toContainText(/\*\s+\*\s+\*[\s\S]*OCTAHOB/);
  for (const id of ['survey1', 'survey2']) {
    await page.selectOption('#program', id);
    await expect(page.locator('#ram')).toHaveValue('4');
    await page.click('#play');
    await expect(page.locator('#paper')).toBeVisible();
    await expect(page.locator('#paper')).toContainText(/132 .*1\.089.*-0\.786/);
    await page.click('#clear-paper');
  }
  for (const [id, value] of [['acid', '11.39'], ['base', '2.60'], ['redox', '1.534'], ['complex', '18.120']]) {
    await page.selectOption('#program', 'workbook-' + id);
    await page.click('#play');
    await expect(page.locator('#screen')).toContainText('1.500 ' + value);
  }
});

test('Iskra boots expanded RAM, reloads a program tape and steers Treasure Island', async ({page}) => {
  await page.goto('/iskra-1256.html');
  await page.selectOption('#ram', '64');
  await page.selectOption('#program', 'factory-07');
  await page.click('#play');
  await expect(page.locator('#screen')).toContainText('64 KБAЙT');
  await page.click('#cassette summary');
  await expect(page.locator('#cassette')).toContainText('the second track runs backwards');
  const results = await page.locator('#cassette a[href$=".json"]').evaluate(a => a.href);
  const report = await (await page.request.get(results)).json();
  expect(report.profile).toContain('Synthetic CRB');
  expect(report.cases).toHaveLength(7);
  expect(report.cases.reduce((count, item) => count + item.zones, 0)).toBe(61);
  const demo = await page.locator('#cassette a[href$=".tap"]').evaluate(a => a.href);
  const tape = await (await page.request.get(demo)).body();
  expect(report.cases.find(item => item.name === 'treasure-island').tap)
    .toBe(createHash('sha256').update(tape).digest('hex'));
  const download = page.waitForEvent('download');
  await page.click('#save-tape');
  await page.locator('#tape').setInputFiles(await (await download).path());
  await expect(page.locator('#zones')).toContainText('Zone position');
  await page.fill('#line', 'RUN');
  await page.press('#line', 'Enter');
  await expect(page.locator('#screen')).toContainText('64 KБAЙT');
  await page.selectOption('#ram', '4');
  await page.selectOption('#program', 'treasure-island');
  await page.click('#play');
  await expect(page.locator('#island')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#screen')).toHaveText(/^\.\*/s);
});

test('Iskra prints independently of the CRT and clears paper', async ({page}) => {
  await page.goto('/iskra-1256.html');
  await page.click('#printer summary');
  await page.click('#workbench summary');
  await page.fill('#draft', 'СЕЛЕКТ(3,12,136)\nПЕЧАТЬ("ABC",)\nСЕЛЕКТ(3,5,64)\nПЕЧАТЬ("CRT",)');
  await page.click('#run-draft');
  await expect(page.locator('#paper')).toHaveText('ABC');
  await expect(page.locator('#screen')).toContainText('CRT');
  await page.click('#clear-paper');
  await expect(page.locator('#paper')).toBeEmpty();
});

test('Iskra switches ROMs and keyboard legends and runs the trainer library', async ({page}) => {
  await page.goto('/iskra-1256.html');
  const screen = page.locator('#screen');
  await expect(screen).toHaveText(':');
  await page.locator('#configuration').selectOption('trainer');
  await expect(page.locator('#cassette')).toBeHidden();
  await expect(page.locator('#keys button')).toHaveCount(110);
  await expect(page.locator('[data-switch="100"]')).toHaveText('PROGRAMBEGIN');
  // Contact order on the photographed 007-30М1 strip, left to right.
  const strip = await page.locator('#keys .rail').evaluateAll(keys => keys
    .sort((a,b) => parseFloat(a.style.left)-parseFloat(b.style.left)).map(k => Number(k.dataset.switch)));
  expect(strip).toEqual([...Array.from({length:16},(_,i)=>92+i),86,87,88,91,90,89]);
  const slide = page.getByRole('switch',{name:'Trainer firmware (T/R switch)'});
  await expect(slide).toBeEnabled({timeout:30000});
  await slide.click();
  await expect(page.locator('#configuration')).toHaveValue('standard');
  // The 1989 strip prints no П7 operator numbers, so the tooltip gives them.
  await expect(page.locator('[data-switch="92"]')).toHaveText('SUBROUTINEPROCEDURE');
  await expect(page.locator('[data-switch="92"]')).toHaveAttribute('title',/^S92 · 16 \/ 1 /);
  await expect(page.locator('[data-switch="78"] .idle')).toHaveText('RUN');
  await expect(slide).not.toBeChecked();
  await expect(slide).toBeEnabled({timeout:30000});
  await slide.click();
  await expect(page.locator('#configuration')).toHaveValue('trainer');
  await expect(slide).toBeChecked();
  const examples = {
    product: '45756.0', sum: 'A=55.0000', double: 'A=42.0000',
    calibration1: '2.3810', calibration2: '2.3438',
    boiler: '861.6', dryer: '1668.0100', assignment: 'A:=1',
    'fortran-common': '6.00', 'algol-precision': '0.516515745727',
    euler: '0.693138', triangle: '1.0', 'algol-sort': '12345', 'fortran-sort': '12345',
    'algol-primes': 'A=15', 'fortran-primes': '15.0', 'algol-procedure': '50.', 'fortran-call': '50.',
  };
  for (const [id, result] of Object.entries(examples)) {
    await page.locator('#program').selectOption(id);
    await page.locator('#play').click();
    await expect(page.locator('#state')).toHaveText('Ready');
    await expect(screen).toContainText(result);
    await expect(screen).toContainText('!0017 STOP');
    await expect(screen).not.toContainText('ERROR');
  }
  await page.locator('#configuration').selectOption('standard');
  await expect(screen).toHaveText(':');
  await expect(page.locator('#program')).toHaveValue('library-03');
  await page.locator('#example').click();
  await expect(screen).toContainText('45756.000');
});

test('Iskra compares recorded power traces without running a user program', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer#w2');
  const panel = page.locator('#w2');
  const columns = panel.locator(':scope > .tc-grid pre');
  await expect(columns.first()).toContainText('0.0');
  await expect(columns.first()).toContainText('BW2 → $3AAE');
  await expect(panel.locator('.w2-legacy')).toContainText('0115 ERROR');
  await expect(panel.locator('.w2-legacy')).toContainText('BW2 → $3A9F');
  await expect(columns.last()).toContainText('BW2 → $3AAE');
  await expect(columns.last()).toContainText('C8_n=1');
  const choice = panel.getByLabel('Recorded expression');
  await choice.selectOption('a-literal-0**(-1)');
  await expect(columns.last()).toContainText('0115 ERROR');
  await expect(panel.locator('.w2-diagnostic')).toContainText('reads $4D');
  await expect(panel.locator('.w2-diagnostic')).toContainText('octal code 0115');
  await choice.selectOption('a-literal-0**(-9)');
  await expect(panel.locator('.w2-diagnostic')).toContainText('reads $4E');
  await expect(panel.locator('.w2-diagnostic')).toContainText('carry at $080E');
  await choice.selectOption('f-literal-1/(2**3)');
  await expect(columns.first()).toContainText('0.0');
  await choice.selectOption('f-literal-0**(-1.)');
  await expect(columns.last()).toContainText('bypasses');
  await panel.locator('summary').click();
  await expect(panel.locator('details pre').first()).toContainText('A=0**(-1.)');
});

test('Iskra executes negative integer powers in both trainer dialects', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer');
  await page.locator('#workbench summary').click();
  const screen = page.locator('#screen');
  for (const [source, expected] of [
    ['PROGRAM\nA=0**(-1)\nWRITE(7,1)A\n1FORMAT(E14.6)\nSTOP\nEND', '0017 STOP'],
    ['BEGIN\nREAL A;A:=0**(-1);ВЫВОД(A) END', '0115 ERROR'],
    ['BEGIN\nREAL A;A:=(1-1)**(-1);ВЫВОД(A) END', '0114 ERROR'],
    ['BEGIN\nREAL A;A:=0**(-9);ВЫВОД(A) END', '0116 ERROR'],
  ]) {
    await page.locator('#draft').fill(source);
    await page.locator('#run-draft').click();
    await expect(screen).toContainText(expected);
    if (source.startsWith('PROGRAM')) await expect(screen).toContainText('0.0');
  }
});

test('Iskra keeps a draft typed while the machine loads', async ({page}) => {
  for (const [query, source, expected] of [
    ['?mode=trainer', 'BEGIN\nREAL A;A:=0**(-1);ВЫВОД(A) END', '0115 ERROR'],
    ['', '#ПЕЧАТЬ("ЧЕРНОВИК",,)\nСЧЕТ', 'ЧEPHOBИK'],
  ]) {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/*.wasm*', async route => { await held; await route.continue(); });
    await page.goto('/iskra-1256.html' + query);
    await page.locator('details:has(#draft) > summary').click();
    const run = page.locator('#run-draft');
    await expect(run).toBeDisabled();
    await page.locator('#draft').fill(source);
    release();
    await expect(run).toBeEnabled();
    await expect(page.locator('#draft')).toHaveValue(source);
    await run.click();
    await expect(page.locator('#screen')).toContainText(expected);
    await page.unroute('**/*.wasm*');
  }
});

test('Iskra trainer accepts edited data, source and physical keys', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer&program=double');
  await expect(page.locator('#program')).toHaveValue('double');
  await page.locator('#replies summary').click();
  await page.locator('#inputs').fill('13');
  await page.locator('#play').click();
  const screen = page.locator('#screen');
  await expect(screen).toContainText('A=26.0000');
  await page.locator('#workbench summary').click();
  await page.locator('#copy-listing').click();
  const draft = page.locator('#draft');
  await draft.fill((await draft.inputValue()).replace('*2', '*3'));
  await page.locator('#run-draft').click();
  await expect(screen).toContainText('A=39.0000');
  await page.locator('#restart').click();
  const tap = sw => page.locator('[data-switch="'+sw+'"]').click();
  await tap(109);
  await tap(100);
  await expect(screen).toContainText("'BEGIN'");
  const line = page.locator('#line');
  await line.fill('REAL A;A:=7;ВЫВОД(A) END$$');
  await line.press('Enter');
  await expect(screen).toContainText('!0003 RUN');
  await tap(84);
  await expect(screen).toContainText('A=7.00000');
  await expect(screen).not.toContainText('ERROR');
});

test('Iskra Д15 display test draws the published Ю at both sizes', async ({page}) => {
  await page.goto('/iskra-1256.html?program=factory-06');
  const screen = page.locator('#screen');
  await expect(screen).toHaveText(':');
  await page.locator('#manual').click();
  await expect(screen).toContainText('F09');
  const advance = () => page.locator('[data-switch="82"]').click();
  for (const width of [64,32]) {
    await advance();
    await expect(screen).toContainText('Ю А Б Ц Д Е Ф Г');
    const matrix = await page.locator('#dots').evaluate((canvas, width) => {
      const rows = document.querySelector('#screen').textContent.split('\n');
      const y = rows.findIndex(row => row.includes('Ю'));
      const x = rows[y].indexOf('Ю');
      const dx = canvas.width / (8 * width), dy = canvas.height / (12 * rows.length);
      const ctx = canvas.getContext('2d');
      return Array.from({length:7}, (_, j) => {
        let bits = 0;
        for (let i=0; i<5; ++i) {
          const alpha = ctx.getImageData((x*8+i+2)*dx, (y*12+j+2.5)*dy, 1, 1).data[3];
          bits = 2*bits + Number(alpha > 128);
        }
        return bits;
      });
    }, width);
    expect(matrix).toEqual([23,21,21,29,21,21,23]);
    await advance();
    await expect(screen).toContainText('H'.repeat(width));
  }
  await page.locator('#restart').click();
  await expect(screen).toHaveText(':');
  await page.locator('#play').click();
  await expect(screen).toContainText('OCTAHOB');
  await page.locator('a[href$="bosgi.svg"]').click();
  await expect(page.locator('svg > g')).toHaveCount(96);
});

test('Iskra machine code lab keeps the exhibit isolated', async ({page}) => {
  await page.goto('/iskra-1256.html#machine-code');
  const status = page.locator('#lab-status');
  const screen = page.locator('#screen');
  await expect(screen).toHaveText(':');
  await expect(status).toContainText('Loaded');
  await page.click('#lab-step');
  await expect(status).toContainText('1 retired');
  await expect(page.locator('#lab-registers')).toContainText('ACC 05');
  await page.click('#lab-run');
  await expect(status).toContainText('Breakpoint');
  await expect(page.locator('#lab-trace')).toContainText('RET');
  expect(await page.locator('#lab-screen').evaluate(c =>
    c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(Boolean))).toBe(true);
  await page.click('#lab-enlarge');
  await expect(page.locator('#lab-dialog')).toBeVisible();
  await page.click('#lab-dialog button');
  await page.fill('#lab-source','ADDI 256');
  await page.click('#lab-load');
  await expect(page.locator('#lab-error')).toContainText('Line 1');
  await page.click('#lab-reset');
  await expect(page.locator('#lab-code')).toContainText('23 05  ADDI CRT');
  await page.fill('#lab-break','');
  await page.click('#lab-run');
  await expect(status).toContainText('Running');
  await page.click('#lab-pause');
  await expect(status).toContainText('Paused');
  await page.selectOption('#lab-example','10-alias-37');
  await expect(page.locator('#lab-experimental')).toBeChecked();
  await page.click('#lab-load');
  await expect(page.locator('#lab-code')).toContainText('PAGE.37');
  await page.uncheck('#lab-experimental');
  await page.click('#lab-load');
  await expect(page.locator('#lab-error')).toContainText('experimental mnemonics');
  await page.fill('#lab-source','.byte $38,$40,0');
  await page.click('#lab-load');
  await expect(page.locator('#lab-code')).toContainText('.byte $38');
  await page.click('#lab-step');
  await expect(status).toContainText('page exceeds 3F');
  for (const mode of ['stock','trainer']) {
    await page.selectOption('#lab-mode', mode);
    await page.click('#lab-load');
    await expect(status).toContainText(mode+' · Loaded');
    await page.click('#lab-run');
    await expect(status).toContainText('Waiting for a key');
    await page.selectOption('#lab-key',{label:'1 · 01'});
    await page.click('#lab-send');
    await expect(status).toContainText('Waiting for a key');
  }
  await expect(screen).toHaveText(':');
});

test('Iskra plays four photographed listings through the ROM', async ({page}) => {
  await page.goto('/iskra-1256.html?program=ochko');
  const screen = page.locator('#screen');
  await page.click('#play');
  await expect(screen).toContainText('BЫ BЫИГPAЛИ');
  await page.fill('#line', 'ДА');
  await page.press('#line', 'Enter');
  await expect(screen).toContainText('475.00');
  await page.selectOption('#program', 'bega');
  await page.click('#play');
  await expect(screen).toContainText(/ПOБEДИЛ <\s+HOMEP\s+9/);
  await page.selectOption('#program', 'piton');
  await page.click('#play');
  await expect(page.locator('#game-title')).toContainText('Питон');
  await expect(page.locator('#ram')).toHaveValue('8');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => screen.evaluate(e => e.textContent.split('\n')[8].indexOf('Ж'))).toBe(32);
  await page.selectOption('#program', 'pong');
  await page.click('#play');
  await expect(page.locator('#racket')).toBeVisible();
  await page.click('#racket');
  await expect(screen).toContainText('1:  0', {timeout: 12000});
  await expect(page.locator('#racket')).toHaveText('Serve', {timeout: 12000});
  await expect(page.locator('#message')).toBeEmpty();
});

test('Iskra presents matching CPU measurements independently of boot', async ({page}) => {
  await page.goto('iskra-1256.html#accuracy');
  const panel = page.locator('#evidence');
  await expect(panel).toContainText('81 museum sessions');
  await expect(panel).toContainText('22FF');
  await expect(panel).toContainText('1806');
  await expect(panel).toContainText('18F7');
  await expect(panel).toContainText('Undocumented opcode 39');
  await expect(panel).toContainText('intermittent A6');
  await expect(panel).toContainText('A6 was disconnected');
  await expect(panel).toContainText('7,576 in the second');
  const opcodes = panel.locator('#opcode-evidence');
  const select = opcodes.locator('select');
  await expect(opcodes.locator('option')).toHaveCount(12);
  await expect(opcodes.locator('.opcode-map .documented')).toHaveCount(244);
  await expect(opcodes.locator('.opcode-map .experimental')).toHaveCount(6);
  await expect(opcodes.locator('.opcode-map .guarded')).toHaveCount(6);
  await opcodes.locator('.opcode-map button').nth(0x33).click();
  await expect(opcodes.locator('.handling')).toContainText('RET.33');
  await opcodes.locator('.opcode-map button').nth(0x33).press('ArrowRight');
  await expect(select).toHaveValue('34');
  await expect(opcodes.locator('.encoding-detail')).toContainText('guarded');
  await select.selectOption('38');
  await expect(opcodes).toContainText('38 and 30 select different targets');
  await opcodes.locator('summary').first().click();
  await opcodes.locator('summary').last().click();
  const lab = opcodes.locator('.probe-lab');
  await lab.locator('summary').click();
  await expect(lab.locator('svg')).toHaveCount(6);
  await lab.locator('input').press('Home');
  await expect(lab.locator('output')).toContainText('PC 31FF');
  for (const code of ['2a','2b','32','33','34','37','38','39','3a','3c','3d','3e']) {
    await select.selectOption(code);
    await expect(opcodes.locator('.roles')).toContainText('0 instructions');
    await expect(lab).toContainText('489 sequences per model');
    if (code === '33') await expect(opcodes).toContainText('3308 · Speculative path only');
    if (code === '2a') await expect(lab).toContainText('W2 flip → 2E');
    if (code === '3e') await expect(lab).toContainText('300, 264, 228, 192, 156, 120, 84, 48');
    await expect(opcodes.locator('pre')).toContainText('capture');
    await expect(opcodes.locator('.handling')).toContainText(['33','37','38','39','3d','3e'].includes(code) ? 'runs by default' : 'stops on this byte');
    await expect(opcodes.locator('pre')).toContainText(['2a','2b','32','34','3a','3c'].includes(code) ? 'unresolved bus' : 'retire');
  }
  await expect(opcodes).toContainText('did not return within 96');
  const library = panel.locator('#circuit-library');
  await expect(library).toContainText('81 of 81 sessions matched across 210,104,124 instructions');
  await expect(library.locator('option')).toHaveCount(81);
  await library.locator('select').selectOption('life');
  await expect(library).toContainText('Matched · 25,176,858 instructions');
  await library.locator('select').selectOption('survey1');
  await expect(library).toContainText('Matched · 11,897,126 instructions');
  const boot = panel.locator('#circuit-boot');
  await expect(boot).toContainText('36 of 39');
  await expect(boot.locator('code')).toHaveText(['183A','01',':1','02BA']);
  await boot.locator('summary').first().click();
  await boot.locator('summary').last().click();
  await expect(boot.locator('tbody td')).toHaveCount(39);
  await expect(boot.locator('pre')).toContainText('K 1 0 1 1');
  await expect(boot).toContainText('period 74');
  await expect(boot).toContainText('period 1424');
  await expect(boot).toContainText('00 → 02CD / FF → 02FD');
  await boot.locator('select').selectOption('trainer');
  await expect(boot.locator('code')).toHaveText(['0F10','63','PROGRAM','0F10']);
  await expect(boot).toContainText('38 of 39');
  await expect(boot).toContainText('10,618,194');
  await expect(boot).toContainText('00 → 0C4F / FF → 0C4C');
  await expect(boot.locator('tbody td')).toHaveCount(39);
  await expect(boot.locator('pre')).toContainText('K 63 0 1 1');
  const replay = panel.locator('#decimal-replay');
  const choices = replay.locator('option');
  await expect(choices).toHaveCount(73);
  for (const [pc, restore, repeat] of [['1125','1128','1120'], ['07A1','07A4','079C']]) {
    const value = await choices.filter({hasText:pc}).first().getAttribute('value');
    await replay.locator('select').selectOption(value);
    await expect(replay.locator('code').first()).toHaveText(restore);
    await expect(replay.locator('code').last()).toContainText(repeat);
  }
  await expect(panel.locator('a').first()).toHaveAttribute('href', /blob\/[0-9a-f]{40}\/docs\/accuracy.md$/);
  await expect(page.locator('#state')).toHaveAttribute('data-mode', 'ready');
  await page.route('**/iskra-1256/accuracy.json*', route => route.fulfill({body:'{}'}));
  await page.reload();
  await expect(panel).toContainText('No matching measurements');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', 'ready');
});

test('Iskra П7 evidence map stays isolated and separates raw bytes from synthetic trials', async ({page}) => {
  let loads = 0;
  page.on('request', request => {
    if (request.url().includes('/p7-audit.json')) loads++;
  });
  await page.goto('iskra-1256.html#accuracy');
  const panel = page.locator('#p7-explorer');
  await expect(panel).toBeVisible();
  expect(loads).toBe(0);
  await panel.locator('summary').click();
  const address = panel.locator('input');
  await expect(address).toHaveValue('216A');
  await expect(panel).toContainText('First 25 · cut 25');
  await expect(panel.locator('.audit-byte')).toContainText('86');
  await expect(panel.locator('.audit-bits button')).toHaveCount(8);
  await panel.locator('canvas').press('ArrowRight');
  await expect(address).toHaveValue('216B');
  await panel.locator('select').selectOption('coverage');
  await panel.locator('select').selectOption('effect');
  await panel.getByText('F03 gap').click();
  await expect(panel.locator('.audit-byte')).toContainText('22FF · ??');
  await expect(panel).toContainText('First C1 · cut C1');
  for (const [pc, text] of [['0040','First F0 · cut 5E'], ['21F8','Synthetic one-step'], ['225A','Other values preserving fast state']]) {
    await address.fill(pc);
    await address.press('Enter');
    await expect(panel).toContainText(text);
  }
  await address.fill('206b');
  await address.press('Enter');
  await panel.locator('[data-bit="5"]').click();
  await expect(panel).toContainText('detailed trace differs');
  await page.setViewportSize({width:390,height:844});
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.locator('#state')).toHaveAttribute('data-mode', 'ready');
});

test('Iskra project editor formats, maps files and recovers symbolic ROMs', async ({page}) => {
  await page.goto('/iskra-1256.html#machine-code');
  const status = page.locator('#lab-status');
  const source = page.locator('#lab-source');
  const listing = page.locator('#lab-listing');
  await expect(status).toContainText('Loaded');
  await page.selectOption('#lab-example','15-variables');
  await page.click('#lab-load');
  await expect(page.locator('#lab-watches')).toContainText('SAMPLES  $0043');
  await page.click('#lab-run');
  await expect(status).toContainText('Breakpoint');
  await expect(page.locator('#lab-watches')).toContainText('RESULT  $0042  2A');
  await page.click('#lab-disassemble');
  await expect(listing).toHaveValue(/ST \[SAMPLES \+ 3\]/);
  await source.fill('    addi 333\n    jmp missing');
  await page.click('#lab-lint');
  await expect(page.locator('#lab-issues .error')).toHaveCount(2);
  await page.click('#lab-tidy');
  await expect(source).toHaveValue(/addi 333/);
  await expect(status).toContainText('Breakpoint');
  await source.fill('step_here: addi 42 ; пример\ndone: jmp done');
  await page.click('#lab-tidy');
  await expect(source).toHaveValue(/step_here:\n    ADDI +42 +; пример/);
  await page.selectOption('#lab-example','17-library');
  await page.click('#lab-load');
  await expect(page.locator('#lab-code')).toContainText('CALL PUT');
  await page.click('#lab-edit ~ details summary');
  await page.fill('#lab-search','PUT');
  await page.locator('#lab-symbols button').first().click();
  await page.locator('#lab-refs button').first().click();
  await expect(page.locator('#lab-files')).toHaveValue('lib/crt.inc');
  await expect(source).toHaveValue(/XCHG/);
  await page.fill('#lab-break','PUT');
  await page.click('#lab-run');
  await expect(status).toContainText('Breakpoint');
  await expect(page.locator('#lab-location')).toContainText('lib/crt.inc');
  const saved = page.waitForEvent('download');
  await page.click('#lab-bundle');
  const file = await saved;
  const data = await readFile(await file.path());
  expect(Object.keys(JSON.parse(data))).toEqual(['main.asm','lib/crt.inc']);
  await page.selectOption('#lab-example','16-macros');
  await page.click('#lab-load');
  await expect(page.locator('#lab-location')).toContainText('From main.asm');
  await page.locator('#lab-file').setInputFiles({name:file.suggestedFilename(),mimeType:'application/json',buffer:data});
  await expect(source).toHaveValue(/\.include "lib\/crt.inc"/);
  for (const [mode, symbol] of [['stock','keyboard_poll'],['trainer','read_keyboard']]) {
    await page.selectOption('#lab-mode',mode);
    await page.click('#lab-load');
    await expect(status).toContainText(mode+' · Loaded');
    await page.click('#lab-disassemble');
    await expect(listing).toHaveValue(new RegExp(symbol+':'));
    const text = await listing.inputValue();
    expect(text).not.toMatch(/^_*L[0-9A-F]{4}:/m);
    const image = mode === 'trainer' ? 'trainer' : 'p7';
    const {roles, prefixUses} = JSON.parse(await readFile('public/iskra-1256/roles-'+image+'.json','utf8'));
    const starts = new Set(Array.from(text.matchAll(/^    [A-Z].*?; ([0-9A-F]{4}) /gm),
      match => parseInt(match[1], 16)));
    const missing = Array.from(roles, (role, pc) => (role & 1) && !starts.has(pc) ? pc : -1)
      .filter(pc => pc >= 0);
    expect(missing).toEqual([]);
    const bounded = Object.keys(prefixUses || {}).filter(pc =>
      prefixUses[pc].some(([, , role]) => role === 'instruction')).map(Number);
    expect(Array.from(text.matchAll(/^    [A-Z].*?; ([0-9A-F]{4}) .*bounded/gm),
      match => parseInt(match[1],16))).toEqual(bounded);
    const shared = Array.from(text.matchAll(/^    [A-Z].*?; ([0-9A-F]{4}) .*executed \+ table/gm),
      match => parseInt(match[1],16));
    expect(shared).toEqual(Array.from(roles, (role, pc) => role === '5' ? pc : -1)
      .filter(pc => pc >= 0));
    if (mode === 'stock') {
      expect(text).toMatch(/CALL reset_zone_offset +; 3659 .*executed/);
      expect(text).toContain('rewind_cassette:');
      expect(text).toMatch(/CALL copy_or_pad_text +; 366A .*executed/);
      expect(text).toContain('For tag $2F, read a page-one field');
    }
    if (mode === 'trainer') {
      expect(text).toMatch(/BW2 raise_to_integer_power\.general_power +; 0807 /);
      expect(text).toMatch(/\.overlap \$0808\n +SUB B2 +; 0808 42 .*executed/);
      expect(text).toMatch(/CALL enter_product_from_tail +; 0949 .*executed/);
      expect(text).toMatch(/JMP remaining_digit_count +; 094F /);
      expect(text).toContain('.equ bias_integer_count, $0950');
      expect(text).toMatch(/\.overlap \$0950\n +ORI \$57 +; 0950 22 57 .*executed/);
      expect(text).toMatch(/\.overlap \$38B4\n +CALL13 \$0924 +; 38B4 09 24 .*bounded\n/);
      expect(text).toMatch(/ADD .*; 38B5 24 38 .*executed/);
      expect(text).toMatch(/ST B9 +; 2924 C9 .*bounded \+ table/);
      expect(text).toMatch(/ST\.H \[A4\] +; 3838 EC .*bounded \+ table/);
      expect(text).toMatch(/DISPATCH \$38 +; 3816 30 38 .*executed \+ table/);
      expect(text).toMatch(/JMP remaining_digit_count +; 0952 .*executed/);
    } else {
      expect(text).toContain('.expect $2080, $0D');
      expect(text).toMatch(/CALL .*; 207F /);
    }
  }
  await expect(page.locator('#screen')).toHaveText(':');
});

test('Iskra firmware explorer links both source trees, probes and debugger', async ({page}) => {
  await page.goto('/iskra-1256.html#machine-code');
  const status = page.locator('#lab-status');
  const search = page.getByLabel('Search firmware');
  const panel = page.locator('#lab-research');
  await expect(status).toContainText('Loaded');
  await page.click('#lab-explorer > summary');
  await expect(panel.locator('article h3')).toContainText('power_on');
  await search.fill('ПЕЧАТЬ');
  await expect(panel.locator('.fw-list')).toContainText('format_print');
  await search.fill('RAM 004E');
  await panel.getByRole('button',{name:'Watch line_low $004E'}).first().click();
  await expect(page.locator('#lab-watches')).toContainText('line_low');
  await search.fill('0003');
  await panel.locator('.fw-list').getByText('clear_first_page').click();
  await panel.getByText('Run to routine',{exact:true}).click();
  await expect(status).toContainText('Breakpoint');
  await expect(page.locator('#lab-break')).toHaveValue('0003');
  await panel.getByText('Open in assembler',{exact:true}).click();
  await expect(page.locator('#lab-source')).toHaveValue(/clear_first_page:/);
  await page.click('#lab-load');
  await expect(status).toContainText('Loaded');
  await expect(page.locator('#lab-error')).toBeEmpty();
  await page.getByLabel('Firmware image').selectOption('trainer');
  await expect(panel.locator('article h3')).toContainText('power_on');
  await page.getByLabel('Recorded session').selectOption({label:'probe-f-div'});
  await search.fill('38FA');
  await panel.locator('.fw-list').getByText('divide_path').click();
  await panel.getByText('Open in assembler',{exact:true}).click();
  await expect(page.locator('#lab-mode')).toHaveValue('trainer-overlay');
  await page.click('#lab-load');
  await expect(page.locator('#lab-dirty')).toBeEmpty();
  await expect(page.locator('#lab-error')).toBeEmpty();
  await expect(page.locator('#screen')).toHaveText(':');
});

test('Iskra named helpers expose the observed caller, net changes and unresolved slots', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=1E90#machine-code');
  const panel = page.locator('#lab-research');
  const article = panel.locator('article');
  await expect(article.locator('h3')).toContainText('initialize_program_cursor');
  await expect(panel.locator('.fw-summary')).toContainText('942 entry points');
  await expect(article).toContainText('reconstructed code at $23E3');
  await article.getByText(/Returning calls/).click();
  await expect(article).toContainText('Net changes');
  await expect(article).toContainText('$01C1 start_next_numbered_line');
  await page.getByLabel('Search firmware').fill('free memory message length');
  await panel.locator('.fw-list button').filter({hasText:'$052A'}).first().click();
  await expect(article.locator('h3')).toContainText('set_free_memory_message_length');
  await expect(article).toContainText('A4 = 17');
  await expect(panel.getByRole('button', {name:/labels under review/})).toHaveCount(0);
  await page.getByLabel('Search firmware').fill('binary_to_packed_decimal');
  await panel.locator('.fw-list button').filter({hasText:'$1A50'}).first().click();
  await expect(article).toContainText('$2912');
  await panel.locator('.fw-summary').getByText(/22F1/).click();
  await expect(article).toContainText('Missing transfer-count branch');
  await page.getByLabel('Search firmware').fill('2A2B');
  await panel.locator('.fw-list button').first().click();
  await expect(article).toContainText('index $04');
  await page.getByLabel('Firmware image').selectOption('trainer');
  await expect(panel.locator('.fw-summary')).toContainText('695 entry points');
  await page.getByLabel('Search firmware').fill('20A2');
  await panel.locator('.fw-list').getByText('$20A2 copy_pointer').click();
  await expect(article).toContainText('source in the high nibble and destination in the low');
  await expect(article.locator('pre').first()).toContainText('source_pair');
  await expect(page.locator('#screen')).toHaveText(':');
});

test('Iskra recorded calculations link verified source, RAM and comparison paths',async ({page})=>{
  await page.goto('/iskra-1256.html?firmware=p7&pc=0375#machine-code');
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  await expect(panel.locator('article h3')).toContainText('read_key_expansion_char');
  await panel.getByLabel('Recorded session').selectOption({label:'probe-add'});
  await panel.locator('article').getByText(/First visit/).click();
  await panel.getByText('Follow this visit').click();
  await expect(journey.locator('.path-cards')).toContainText('$0375');
  const stage=journey.getByLabel('Trace milestone');
  await stage.selectOption({label:'Assignment'});
  await expect(journey).toContainText('01 00 00 00 12');
  await expect(journey).toContainText('$049B');
  await journey.getByLabel('Compare trace').selectOption('sub');
  await expect(journey.locator('.path-cards > div')).toHaveCount(2);
  await stage.selectOption({label:'Arithmetic'});
  await expect(journey).toContainText('$159A');
  await expect(journey).toContainText('$159E');
  await journey.getByText('Next difference').click();
  await expect(journey.getByLabel('Instruction number')).toHaveValue('72751');
  await journey.getByLabel('Trace program').selectOption('empty-tape');
  await expect(journey).toContainText('Empty memory');
  await stage.selectOption({label:'Error code'});
  await expect(journey).toContainText('Store 21');
  await panel.getByLabel('Firmware image').selectOption('trainer');
  await journey.getByText(/Follow execution/).click();
  await stage.selectOption({label:'Assignment'});
  await expect(journey).toContainText('$00DC');
  await journey.getByLabel('Compare trace').selectOption('a-add');
  await expect(journey.locator('.path-cards > div')).toHaveCount(2);
  await stage.selectOption({label:'Assignment'});
  await expect(journey).toContainText('$00D0');
  await expect(page.locator('#screen')).toHaveText(':');
});

test('Iskra links array bounds to ROM tables, physical RAM and paired calls',async ({page})=>{
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2300#machine-code');
  const panel=page.locator('#lab-research');
  const article=panel.locator('article');
  const cards=panel.locator('.path-cards');
  await expect(article.locator('h3')).toContainText('hundreds_low');
  await expect(article.locator('code')).toContainText('64 C8 2C 90 F4 58 BC 20 84');
  await expect(article).toContainText('Table reads by $2346 · $2300–$2308');
  await expect(article).toContainText('Instruction starts in these bytes');
  await article.getByText(/Table accesses/).click();
  await article.getByText(/f-dimension-257 · #/).first().click();
  await expect(cards).toContainText('$2346');
  await panel.getByLabel('Trace milestone').selectOption({label:'Bound'});
  await expect(cards).toContainText('$2351');
  const search=panel.getByLabel('Search firmware');
  await search.fill('RAM 007F');
  const ram=panel.locator('.fw-list .fw-access');
  await ram.locator('summary').click();
  const write=ram.locator('div > div').filter({hasText:'$2349'}).last();
  await expect(write).toContainText('dimension_low');
  await write.getByText(/f-dimension-123/).click();
  await expect(cards).toContainText('$2349');
  await search.fill('decode_dimension');
  await panel.locator('.fw-list').getByText('$2312 decode_dimension').click();
  await article.getByText(/Register use/).click();
  await expect(article.locator('table').first()).toContainText('Input');
  await expect(page.locator('#screen')).toHaveText(':');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2309#machine-code');
  await expect(article).toContainText('Table reads by $2341 · $2309–$2311');
  await expect(article.locator('code')).toContainText('00 00 01 01 01 02 02 03 03');
});

test('Iskra opens power grammar evidence on a narrow screen and rejects damaged RAM data', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route('**/ram-p7.bin*',route=>route.fulfill({body:'broken'}),{times:2});
  await page.goto('/iskra-1256.html?firmware=p7&pc=2E07#machine-code');
  const panel=page.locator('#lab-research');
  const article=panel.locator('article');
  await expect(article.locator('h3')).toContainText('power_digit_test');
  await article.getByText(/Table accesses/).click();
  await article.getByText(/(power|square) · #/).first().click();
  await panel.getByLabel('Trace program').selectOption('square');
  await panel.getByLabel('Trace milestone').selectOption({label:'Exponent'});
  await expect(panel.locator('.path-cards')).toContainText('$2E09');
  await panel.getByLabel('Search firmware').fill('RAM 004E');
  const ram=panel.locator('.fw-list .fw-access');
  await ram.locator('summary').click();
  await ram.getByText('Retry').click();
  await expect(ram).toContainText('physical address');
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.locator('#screen')).toHaveText(':');
});

test('Iskra arithmetic columns, program encodings and masked writers', async ({page}) => {
  const {producers} = await import('../src/iskra-journey.js');
  const steps = [[0,1,0,0,0,0,0,1,12,255,0,33],
    [1,2,0,0,0,0,0,1,12,15,33,36], [2,3,4,0,0,0,0,5,6,0,12,255,36,36]];
  expect(producers(steps,2,9,12,255)).toEqual([[1,15],[0,240]]);
  expect(producers(steps,1,7,13,15)).toEqual([[-1,15]]);
  await page.goto('/iskra-1256.html?firmware=p7&pc=3D43#machine-code');
  const panel = page.locator('#lab-research');
  const guide = panel.locator('.fw-guide');
  await guide.getByText('Arithmetic columns · π',{exact:true}).click();
  await expect(guide).toContainText('π ≈ 3.141592653589798');
  await guide.getByText('$3D4E · 41',{exact:true}).click();
  await expect(panel.locator('article h3')).toContainText('$3D4E');
  await guide.getByText(/Program comparisons/).click();
  await expect(guide).toContainText('29 14 23 BA 09 7A 1C A2');
  await guide.getByText(/Page guide and entry points/).click();
  await guide.getByLabel('Reading route').selectOption('42');
  await expect(panel.locator('article h3')).toContainText('$2A00');
  const journey=panel.locator('.fw-journey');
  await journey.getByText(/Follow execution/).click();
  const step = journey.getByLabel('Instruction number');
  await step.fill('18607');
  await step.press('Enter');
  await expect(journey.locator('.path-cards')).toContainText('$2C2B');
  await journey.getByText('Last writers').first().click();
  await journey.getByRole('button',{name:/mask FF/}).first().click();
  await expect(step).not.toHaveValue('18607');
  await panel.getByLabel('Firmware image').selectOption('trainer');
  await guide.getByText(/Program comparisons/).click();
  await guide.getByText('π',{exact:true}).first().click();
  await expect(panel.locator('article h3')).toContainText('$0543');
});

test('Iskra maps trainer coverage, discloses flag differences and edits two-unit FORTRAN', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer&program=fortran-call');
  await expect(page.locator('#program')).toHaveValue('fortran-call');
  await page.locator('#workbench > summary').click();
  await page.click('#copy-listing');
  const draft = page.locator('#draft');
  await draft.fill((await draft.inputValue()).replace('A=7.', 'A=6.'));
  await page.click('#run-draft');
  await expect(page.locator('#screen')).toContainText('36.00');
  await expect(page.locator('#screen')).not.toContainText('ERROR');
  const panel=page.locator('#trainer-coverage');
  await panel.locator('summary').click();
  await expect(panel.locator('.tc-pages button')).toHaveCount(64);
  await expect(panel.locator('.tc-bytes button')).toHaveCount(256);
  await panel.getByLabel('Coverage workloads').selectOption('a');
  await panel.getByText('Next gap').click();
  await expect(panel.locator('.tc-location')).toContainText('Unseen');
  await panel.getByRole('button',{name:'f-negative-zero-base',exact:true}).click();
  await expect(panel.getByLabel('Coverage program').locator('option:checked')).toHaveText('f-negative-zero-base');
  await expect(panel).toContainText('604 of 604 sessions matched');
  await expect(panel.locator('.tc-links a')).toHaveAttribute('href',/pc=3A9D/);
  await page.locator('#configuration').selectOption('standard');
  await expect(panel).toBeHidden();
});

test('Iskra separates expanded trainer evidence, tables and overlapping targets', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=0115#machine-code');
  const panel = page.locator('#lab-research');
  const article = panel.locator('article');
  const scope = panel.getByLabel('Firmware evidence');
  const query = panel.getByLabel('Search firmware');
  await expect(panel.locator('.fw-summary')).toContainText('160 additional entries');
  await expect(article).toContainText('cold-record');
  await scope.selectOption('entries');
  await expect(panel.locator('.fw-results')).toContainText('160 matches');
  await expect(panel.getByLabel('Recorded session')).toBeDisabled();
  await scope.selectOption('tables');
  await query.fill('0018');
  await panel.locator('.fw-list button').first().click();
  await expect(article).toContainText('Extended readers');
  await expect(article).toContainText('$0064');
  await scope.selectOption('overlaps');
  await panel.locator('.fw-list').getByText(/0950/).click();
  await expect(article).toContainText('ORI $57');
  await expect(article).toContainText('Operand of');
  await expect(article).toContainText('Extended corpus · operand');
  await scope.selectOption('instructions');
  await query.fill('0BFC');
  await panel.locator('.fw-list button').first().click();
  await article.getByRole('link',{name:/cold-editor-1/}).click();
  await expect(page.locator('.tc-location')).toContainText('$0BFC');
  await expect(page.getByLabel('Coverage program').locator('option:checked')).toHaveText('cold-editor-1');
});

test('Iskra compares the verified column readers across the two images', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=3DBB#machine-code');
  const panel = page.locator('#lab-research');
  await panel.getByText('Compare verified decimal column reader').click();
  await expect(panel.locator('article h3')).toContainText('$05E6');
  await panel.getByText('Compare verified decimal column reader').click();
  await expect(panel.locator('article h3')).toContainText('$3DBB');
});

test('Iskra program contrasts connect sign tokens, operator priorities and caller effects', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=25FD#machine-code');
  const panel = page.locator('.fw-algorithms');
  await panel.locator('summary').click();
  await expect(panel.locator('strong')).toHaveText(['Output 24.000000','Output 12.000000']);
  await expect(panel.locator('.fw-unique').first()).toContainText('$2535');
  await panel.getByRole('button',{name:'$159E',exact:true}).click();
  await expect(page.locator('#lab-research article h3')).toContainText('159E');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2038#machine-code');
  const article = page.locator('#lab-research article');
  await expect(article).toContainText('ACC.H selects a pointer');
  await expect(article).toContainText('Net effects across');
  await panel.locator('summary').click();
  await panel.getByLabel('Program algorithm').selectOption('a-gcd');
  await panel.getByLabel('Compare with algorithm').selectOption('f-gcd');
  await expect(panel.locator('strong')).toHaveText(['Output 6.00000','Output 0.600000E+01']);
  await expect(panel).toContainText('Stack 0 ≥ input 0');
  await panel.getByRole('button',{name:'$3959',exact:true}).first().click();
  await expect(article.locator('h3')).toContainText('3959');
});

test('Iskra decodes recorded program tokens, grammar descriptors and array bounds', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=2530#machine-code');
  const panel=page.locator('.fw-records');
  await panel.getByText(/Inside the interpreter/).click();
  await expect(panel).toContainText('RAM $0FFE = $14');
  await panel.getByLabel('Interpreter recording').selectOption('sub');
  await expect(panel).toContainText('RAM $0FFE = $15');
  await panel.getByRole('button',{name:'$2537',exact:true}).first().click();
  await expect(page.locator('#lab-research article h3')).toContainText('2537');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2564#machine-code');
  await panel.getByText(/Inside the interpreter/).click();
  await expect(panel).toContainText('Grammar descriptors');
  await panel.getByLabel('Interpreter recording').selectOption('f-dimension-257');
  await panel.getByText(/Decimal bound conversions/).click();
  await expect(panel).toContainText('RAM $007F = $01');
  await panel.getByLabel('Filter decoded fields').fill('Push');
  await expect(panel).toContainText('Byte stack');
});

test('Iskra live layouts follow the stock ROM at verified breakpoints', async ({page}) => {
  const {layoutChecks}=await import('./iskra-layouts.js');
  await layoutChecks();
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3E84#machine-code');
  await page.selectOption('#lab-mode','trainer');
  await page.click('#lab-load');
  await expect(page.locator('#lab-status')).toContainText('trainer · Loaded');
  const layout=page.locator('#lab-layout');
  await layout.locator('summary').click();
  await layout.getByLabel('Layout breakpoint').selectOption('2564');
  await layout.getByRole('button',{name:'Set breakpoint'}).click();
  await page.click('#lab-run');
  await expect(page.locator('#lab-status')).toContainText('Breakpoint at 2564');
  await expect(layout).toContainText('ROM $1680');
  await layout.getByRole('button',{name:'Show bytes'}).click();
  await expect(page.locator('#lab-address')).toHaveValue('0018');
  await page.click('#lab-step');
  await expect(layout).toContainText('Raw memory only');
});

test('Iskra numerical comparisons show the stored intermediate values', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3E84#machine-code');
  const panel=page.locator('.fw-numbers');
  await panel.getByText(/Decimal arithmetic/).click();
  await expect(panel).toContainText('Stored value · 0.028595');
  await expect(panel).toContainText('reproduced the stored answer');
  await panel.getByLabel('Arithmetic recording').selectOption('a-edge-0');
  await expect(panel).toContainText('Negative zero');
  await panel.getByLabel('Arithmetic recording').selectOption('f-17');
  await expect(panel).toContainText('Ordered math selectors · 95');
});

test('Iskra audits both firmware images and replays the completion message in isolation', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  const detail = page.locator('#rom-byte');
  await expect(detail).toContainText('emit_completed_message');
  await expect(detail.locator('a')).toHaveAttribute('href', /\/firmware\/p7\/1a_prompts_math.asm#L\d+/);
  await expect(page.locator('#rom-run')).toHaveValue('trap-1');
  await expect(page.locator('#screen')).toContainText(':');
  const before = await page.locator('#screen').textContent();
  await page.click('#rom-play');
  await expect(page.locator('#rom-screen')).toContainText('BЫПOЛHEH');
  await expect(page.locator('#screen')).toHaveText(before);
  await page.click('#rom-compare');
  await expect(page.locator('#rom-negative')).toContainText('HE BЫПOЛHEH');
  await expect(page.locator('#rom-positive')).toContainText('BЫПOЛHEH');
  await expect(page.locator('#rom-positive')).not.toContainText('HE BЫПOЛHEH');
  await page.click('#rom-skipped');
  await expect(detail).toContainText('emit_not_completed_message');
  await expect(page.locator('#rom-run')).toHaveValue('jump-skipped');
  await page.click('#rom-play');
  await expect(page.locator('#rom-screen')).toContainText('HE BЫПOЛHEH');
  await page.click('#rom-taken');
  await expect(detail).toContainText('emit_completed_message');
  await expect(page.locator('#rom-run')).toHaveValue('jump-taken');
  await page.fill('#rom-address','0507');
  await page.press('#rom-address','Tab');
  await expect(detail).toContainText('Table read · jump-skipped');
  await expect(detail.getByRole('button',{name:'0548'})).toBeVisible();
  await page.selectOption('#rom-run','jump-short');
  await expect(page.locator('#rom-info')).toContainText('12 contacts');
  await page.click('#rom-play');
  await expect(page.locator('#rom-screen')).toContainText('HE BЫПOЛHEH');
  await expect(page.locator('#screen')).toHaveText(before);
  await page.selectOption('#rom-filter','mixed');
  await expect(page.locator('#rom-address')).toHaveValue('37C9');
  await expect(detail).toContainText('catalog-manual-delimiter');
  await expect(detail).toContainText('p7-318');
  await detail.getByRole('button',{name:'37BA'}).click();
  await expect(detail).toContainText('DISPATCH');
  await page.selectOption('#rom-filter','all');
  await page.selectOption('#rom-origin','0');
  await expect(page.locator('#rom-count')).toHaveText('57 matches');
  await page.selectOption('#rom-origin','');
  await page.selectOption('#rom-image',{index:1});
  await expect(page.locator('#rom-jumps')).toBeHidden();
  await expect(detail).toContainText('search-1256-600');
  await expect(detail).toContainText('JMP remaining_digit_count');
  await page.locator('#rom-map').press('ArrowRight');
  await expect(page.locator('#rom-address')).toHaveValue('0950');
  await expect(detail).toContainText('bias_integer_count');
  await expect(detail).toContainText('Operand');
  await page.selectOption('#rom-filter','new');
  const audit=JSON.parse(await readFile('public/iskra-1256/roles-trainer.json','utf8'));
  const changed=Array.from(audit.roles).filter((role,i)=>role!==audit.baseline[i]);
  await expect(page.locator('#rom-count')).toHaveText(changed.length.toLocaleString('en-US')+' matches');
  await page.selectOption('#rom-filter','mixed');
  const mixed=Array.from(audit.roles).filter(role=>['3','5','6','7'].includes(role));
  await expect(page.locator('#rom-count')).toHaveText(mixed.length.toLocaleString('en-US')+' matches');
  await expect(detail).toContainText('Instruction · integer-real');
  await expect(detail).toContainText('Operand · search-1256-600');
  await page.click('#rom-play');
  await expect(page.locator('#rom-screen')).toContainText('A=1.50000');
  await page.fill('#rom-address','0808');
  await page.press('#rom-address','Tab');
  await expect(page.locator('#rom-address')).toHaveValue('0808');
  await expect(detail).toContainText('Instruction · entier-tail');
  await expect(detail).toContainText('Operand · catalog-boiler');
  await page.selectOption('#rom-run','entier-tail');
  await page.click('#rom-play');
  await expect(page.locator('#rom-play')).toBeEnabled();
  await expect(page.locator('#rom-screen')).not.toBeEmpty();
  await expect(page.locator('#rom-screen')).toContainText('A=13.0000');
  await expect(page.locator('#rom-screen')).not.toContainText('failed');
  await page.fill('#rom-address','0B01');
  await page.press('#rom-address','Tab');
  await expect(detail).toContainText('Instruction · catalog-boiler');
  await expect(detail).toContainText('Table read · token-tail-fe');
  await expect(detail).toContainText('TABLE');
  await page.fill('#rom-address','0BFE');
  await page.press('#rom-address','Tab');
  await expect(detail).toContainText('Operand · key-edit-delete');
  await expect(detail).toContainText('Table read · token-tail-pr');
  await page.setViewportSize({width:390,height:844});
  expect(await page.locator('#rom-results').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('Iskra replays 015-30 status, print framing and interrupted input', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  const screen = page.locator('#rom-screen');
  const info = page.locator('#rom-info');
  const play = async id => {
    await page.selectOption('#rom-run', id);
    await page.click('#rom-play');
    await expect(page.locator('#rom-play')).toBeEnabled();
  };
  await play('p7-print-busy');
  await expect(info).toContainText('015-30');
  await expect(screen).toContainText(/Printer bytes.*\s+ABC␊\s*␍/);
  await play('p7-print-console');
  await expect(screen).toContainText('<0F><03>:');
  await play('p7-print-fault');
  await expect(screen).toContainText('OШИБKA 44');
  await expect(screen).toContainText('No bytes sent');
  await page.selectOption('#rom-image', {index: 1});
  await play('paper-report-first');
  await expect(info).toContainText('0 busy replies after initialization');
  await expect(screen).toContainText(/␍␊\s+0\.200000E\+01/);
  await play('paper-list-fault');
  await expect(screen).toContainText('DEBUGSUPPRES');
  await play('input-a-record-done');
  await expect(info).toContainText('Cassette disconnected');
  await expect(screen).toContainText('!0143 ERROR');
  await play('input-a-record-next');
  await expect(screen).toContainText('A=12.0000');
});

test('Iskra separates program output from console bytes in the trace', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=3136#machine-code');
  const journey = page.locator('#lab-research .fw-journey');
  await journey.getByText(/Follow execution · recorded programs/).click();
  const program = journey.getByLabel('Trace program');
  await program.selectOption('print-console');
  const panel = journey.locator('.path-examples');
  await panel.locator('summary').click();
  await expect(panel).toContainText('СЕЛЕКТ(16,12,100)');
  await expect(panel).toContainText('<0F><03>:');
  await journey.getByLabel('Trace milestone').selectOption({label:'Retry the poll'});
  await expect(journey.locator('.path-cards')).toContainText('$1E5F');
  await program.selectOption('print-fault');
  await expect(panel).toContainText('No bytes sent');
  await journey.getByLabel('Trace milestone').selectOption({label:'Change bank'});
  await expect(journey.locator('.path-cards')).toContainText('$3136');
});

test('Iskra follows a bounded dispatch into the PAGE operand without crediting an audit visit', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  const totals=await page.locator('#rom-totals').innerText();
  await page.selectOption('#rom-filter','bounded');
  await page.fill('#rom-address','3501');
  await page.locator('#rom-address').press('Tab');
  const detail=page.locator('#rom-byte');
  await expect(detail).toContainText('0 retirements in completed sessions');
  await expect(page.locator('#rom-totals')).toHaveText(totals);
  await detail.getByRole('link',{name:/scan-page #129955/}).click();
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(journey.getByLabel('Trace program')).toHaveValue('scan-page');
  await expect(journey.getByLabel('Instruction number')).toHaveValue('129955');
  await expect(cards).toContainText('Bounded circuit recording');
  await expect(cards).toContainText('$3515');
  await journey.getByText('Step →').click();
  await expect(cards).toContainText('PAGE');
  await expect(cards).toContainText('#129956 of 129973');
  await journey.locator('.path-examples > summary').click();
  await expect(journey.locator('.path-examples')).toContainText('B=22');
  await expect(journey.locator('.path-examples')).toContainText('Output after RUN at this boundary');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=3501#machine-code');
  const reader=page.locator('#lab-research .fw-reader');
  await expect(reader).toContainText('Executed in bounded recordings only');
  await reader.getByRole('button',{name:/Replay letter-o #/}).click();
  await expect(cards).toContainText('PAGE');
  await expect(cards).toContainText('Bounded circuit recording');
  await journey.getByLabel('Compare trace').selectOption('scan-page');
  await journey.locator('.path-examples > summary').click();
  await journey.getByRole('button',{name:'Inspect dispatch #129955'}).click();
  await expect(cards).toContainText('#129955 of 129973');
  await expect(journey).toContainText('Aligned at the two bounded dispatches');
  const pair=cards.getByRole('link',{name:'Link to both steps'});
  await expect(pair).toHaveAttribute('href',/bounded=letter-o&step=\d+&compareBounded=scan-page&comparePc=3504&compareStep=129955#/);
  await pair.click();
  await expect(journey).toContainText('Aligned at steps');
  await expect(cards).toContainText('#129955 of 129973');
  await expect(cards.getByText(/Bounded circuit recording/)).toHaveCount(2);
});

test('Iskra follows a shared CALL into the class directory and ends before an unlisted byte', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=trainer&pc=38B4#machine-code');
  const reader=page.locator('#lab-research .fw-reader');
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(reader).toContainText('Bank 1 · bounded recording');
  await expect(reader).toContainText('push $38B6');
  await reader.getByRole('button',{name:/Replay place-c0 #/}).click();
  await expect(cards).toContainText('CALL13 $0924');
  await expect(cards).toContainText('SP 14 → 15');
  await journey.getByText('Step →').click();
  await expect(cards).toContainText('ST B9');
  await expect(cards).toContainText('Clear B9');
  const number=journey.getByLabel('Instruction number');
  await number.fill(await number.getAttribute('max'));
  await number.press('Tab');
  await expect(cards).toContainText('ST.L A2');
  await expect(cards).toContainText('The next byte $2B at $292A is unlisted and did not retire');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=3816&bounded=place-c3#machine-code');
  await expect(cards).toContainText('The next byte $34 at $3825 is unlisted and did not retire');
  expect(await number.inputValue()).toEqual(await number.getAttribute('max'));
});

test('Iskra links an interior store in the byte map to its exact bounded instruction', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  await page.selectOption('#rom-filter','bounded');
  await page.fill('#rom-address','2925');
  await page.locator('#rom-address').press('Tab');
  const detail=page.locator('#rom-byte');
  await expect(detail).toContainText('0 retirements in completed sessions');
  await expect(detail).toContainText('table in completed sessions');
  await detail.getByRole('link',{name:/place-c0 #.*instruction at \$2925/}).click();
  const journey=page.locator('#lab-research .fw-journey');
  await expect(journey.locator('.path-cards')).toContainText('ST BA');
  await expect(journey.getByLabel('Instruction number')).toHaveValue('153269');
  await expect(page.locator('#lab-research .fw-reader')).toContainText('Executed in bounded recordings only');
});

test('Iskra distinguishes priority zero from a jump through a table', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=trainer&pc=394D&bounded=place-df#machine-code');
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('ROM $393F = $00');
  await expect(cards).toContainText('Look up priority zero');
  await expect(page.locator('#lab-research .fw-reader')).toContainText(' = $00 · next ');
  await journey.getByText('Step →').click();
  await expect(cards).toContainText('Save the priority');
  await journey.locator('.path-examples > summary').click();
  await journey.getByRole('button',{name:/Inspect TABLE #/}).click();
  await expect(cards).toContainText('Look up priority zero');
});

test('Iskra shows the raw pad replacements, the CRT alphabet and writes beyond RAM', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=trainer&pc=0F49#machine-code');
  const journey=page.locator('#lab-research .fw-journey');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  const milestone=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await program.selectOption('pad-ops');
  const examples=journey.locator('.path-examples');
  await examples.locator(':scope > summary').click();
  await expect(examples).toContainText('S13 ($0C) → Shift S17 ($90)');
  await expect(examples).toContainText('0123456789.-+/* @Ъ()');
  await milestone.selectOption({label:'Look up +'});
  await expect(cards).toContainText('$0E90');
  await program.selectOption('letter-i');
  await milestone.selectOption({label:'Carry into the next page'});
  await expect(cards).toContainText('$1000 · absent · reads 00');
  await program.selectOption('buffer-dot');
  await milestone.selectOption({label:'Try to store the frame marker'});
  await expect(cards).toContainText('$FFFD · absent · 21 discarded');
  await journey.getByLabel('Compare trace').selectOption('buffer-nine');
  await expect(examples).toContainText('!0017 STOP');
  await expect(examples).toContainText('!0105 ERROR');
});

test('Iskra separates the last П7 operator from the S107 table entry', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=044B#machine-code');
  const journey=page.locator('#lab-research .fw-journey');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  const milestone=journey.getByLabel('Trace milestone');
  await program.selectOption('switch-106-shift');
  await milestone.selectOption({label:'Select operator 30'});
  await expect(journey.locator('.path-cards')).toContainText('$36EB');
  const panel=journey.locator('.path-examples');
  await panel.locator('summary').click();
  await expect(panel).toContainText('Shift S106 ($E9)');
  await expect(panel).not.toContainText('DISPLAY');
  await program.selectOption('switch-107-shift');
  await milestone.selectOption({label:'Read the table'});
  await expect(journey.locator('.path-cards')).toContainText('$025B');
});

test('Iskra replays the disconnected printer and keyboard Reset on the trainer map', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  const screen=page.locator('#rom-screen');
  const info=page.locator('#rom-info');
  const play=async id=>{
    await page.selectOption('#rom-run',id);
    await page.click('#rom-play');
    await expect(page.locator('#rom-play')).toBeEnabled();
  };
  await play('printer-offline');
  await expect(info).toContainText('29 contacts');
  await expect(info).toContainText('Printer disconnected');
  await expect(screen).toContainText(/!0142 ERROR\s+!0142 ERROR/);
  await play('reset-read');
  await expect(info).toContainText('Keyboard Reset (S108)');
  await expect(info).not.toContainText('Printer disconnected');
  await expect(screen).toContainText('!0017 STOP');
  await expect(screen).not.toContainText('A=12.0000');
  await play('reset-rerun');
  await expect(screen).toContainText('A=12.0000');
  await expect(screen).toContainText('!0017 STOP');
});

test('Iskra separates S108 from the preceding branch and the next RUN contact', async ({page})=>{
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=0100#machine-code');
  const reader=panel.locator('.fw-reader');
  await expect(reader).toContainText('S108');
  await reader.getByRole('button',{name:/Replay reset-rerun/}).first().click();
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('Keyboard Reset · S108 · RAM retained');
  await expect(cards).toContainText('$0100');
  await expect(cards).toContainText('$0F00');
  const stage=journey.getByLabel('Trace milestone');
  await stage.selectOption({label:'First RUN'});
  await expect(cards).toContainText('$0C06');
  await stage.selectOption({label:'Second RUN'});
  await expect(cards).toContainText('$0C08');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('<RESET><RUN><RUN><DISPLAY>');
  await journey.getByLabel('Trace program').selectOption('printer-offline');
  await expect(examples).toContainText('Device 12 (printer) is disconnected.');
  await stage.selectOption({label:'No reply'});
  await expect(cards).toContainText('$0C3B');
});

test('Iskra shows which write wins in overlapping COMMON storage',async ({page})=>{
  const journey=page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2E57#machine-code');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('alias-b');
  await journey.getByLabel('Compare trace').selectOption('separate-b');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('COMMON X(2,2)');
  await expect(examples).toContainText('SUBROUTINE P');
  await expect(examples).toContainText('0.300000E+01');
  await expect(examples).toContainText('0.900000E+01');
  const stage=journey.getByLabel('Trace milestone');
  await stage.selectOption({label:'Read B'});
  await expect(journey).toContainText('Aligned at Read B');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('Read $30 at $010D');
  await expect(cards).toContainText('Read $90 at $0141');
  await journey.getByLabel('Trace program').selectOption('common-row');
  await stage.selectOption({label:'Overwritten bound'});
  await expect(cards).toContainText('reads $30 from $0104');
  await stage.selectOption({label:'Negative difference'});
  await expect(cards).toContainText('$34C4');
});

test('Iskra follows a grammar call across a page boundary in both directions',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/iskra-1256.html?firmware=trainer&pc=16FF#machine-code');
  const reader=page.locator('#lab-research .fw-reader');
  await expect(reader).toContainText('Grammar descriptor $05');
  await expect(reader).toContainText('Offset $96');
  await reader.getByRole('button',{name:/1700/}).click();
  await expect(reader).toContainText('Operand of grammar record');
  await reader.getByRole('button',{name:/16FF/}).click();
  await reader.getByRole('button',{name:/1B96/}).click();
  await expect(reader).toContainText('Called from grammar records');
  await reader.getByRole('button',{name:/16FF/}).click();
  await reader.getByRole('button',{name:'Inspect external-list'}).click();
  const panel=page.locator('.fw-records');
  await panel.getByLabel('Filter decoded fields').fill('16FF');
  await expect(panel).toContainText('grammar call to');
  await expect(panel).toContainText('$1B96');
  await expect(panel).toContainText('$1744');
  expect(await reader.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(3);
});

test('Iskra follows computed GO TO through the saved opcode and a repeated target',async ({page})=>{
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=366F#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('keep ACC across XOR');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await program.selectOption('index-one');
  await stage.selectOption({label:'Read the same class'});
  await expect(cards).toContainText('$0040 selects class six again');
  for(const [name,target] of [['index-one','00F0'],['index-reverse','00E0'],['index-tail','00E3']]){
    await program.selectOption(name);
    await stage.selectOption({label:'Use the last address'});
    await expect(cards).toContainText('Pointer six supplies $'+target);
  }
  await stage.selectOption({label:'Repeated label'});
  await expect(cards).toContainText('$2133');
  await expect(cards).toContainText('pointer to $00C5');
});

test('Iskra shows both binding outcomes for one ALGOL label and its two jump frames',async ({page})=>{
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2A22#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('report octal 0071');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  await program.selectOption('switch-direct');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await stage.selectOption({label:'Direct reference'});
  await expect(cards).toContainText('$2A27');
  await expect(cards).toContainText('report the crossing');
  await stage.selectOption({label:'SWITCH reference'});
  await expect(cards).toContainText('$2A27');
  await expect(cards).toContainText('Continue to binding');
  await program.selectOption('enter-two');
  await stage.selectOption({label:'Frame marker 2'});
  await expect(cards).toContainText('$376B');
  await program.selectOption('long-formal');
  await stage.selectOption({label:'End of spelling'});
  await expect(cards).toContainText('After 6 marker writes');
});

test('Iskra compares a missing definition with a conflicting FORTRAN call',async ({page})=>{
  const journey=page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2FB6#machine-code');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('same-arity');
  await journey.getByLabel('Compare trace').selectOption('other-arity');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('0074 ERROR');
  await expect(examples).toContainText('0077 ERROR');
  const stage=journey.getByLabel('Trace milestone');
  await stage.selectOption({label:'Display diagnostic'});
  await expect(journey).toContainText('Aligned at Display diagnostic');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('receives $3C');
  await expect(cards).toContainText('receives $3F');
});

async function trainerJourney(page, pc, name, other) {
  const panel=page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc='+pc+'#machine-code');
  await panel.getByText(/Follow execution/).click();
  const program=panel.getByLabel('Trace program');
  const stage=panel.getByLabel('Trace milestone');
  const cards=panel.locator('.path-cards');
  await program.selectOption(name);
  if(other) await panel.getByLabel('Compare trace').selectOption(other);
  return {program, stage, cards, panel};
}

async function pairedSteps({panel,stage,cards}, label, pc) {
  await stage.selectOption({label});
  await expect(panel).toContainText('Aligned at '+label);
  const views=cards.locator(':scope > *');
  await expect(views).toHaveCount(2);
  await expect(views).toContainText([pc,pc]);
  return (await views.allTextContents()).map(s=>Number(s.match(/#(\d+) of /)[1]));
}

test('Iskra follows the initial block link into an actual argument',async ({page})=>{
  const pair=await trainerJourney(page,'3C96','formal-inner','formal-evaluate');
  await pairedSteps(pair,'Link in the formal','$223F');
  await expect(pair.cards).toContainText('$00B8');
  await pair.stage.selectOption({label:'Read the block header'});
  await expect(pair.cards).toContainText('$3E9A');
  await expect(pair.cards).toContainText('$00B8');
  await pair.program.selectOption('inspect-inner');
  await pairedSteps(pair,'Replace the link','$3CA4');
  await pairedSteps(pair,'Actual address','$223F');
  await expect(pair.cards).toContainText('$0125');
  await expect(pair.cards).toContainText('$0126');
  await pair.stage.selectOption({label:'Output after binding'});
  await expect(pair.cards).toContainText('changed A to zero');
});

test('Iskra compares the shared slot header with the bytes left by the initializer',async ({page})=>{
  const pair=await trainerJourney(page,'3FC5','common-pad','common-align');
  await pairedSteps(pair,'Name tag','$2E40');
  await pairedSteps(pair,'Second initializer','$3E55');
  await expect(pair.cards).toContainText('$0110');
  await expect(pair.cards).toContainText('$0113');
  await pairedSteps(pair,'Indexed read','$3E9A');
  await pairedSteps(pair,'Header on readback','$3EAD');
  await expect(pair.cards).toContainText('$21 at $0116');
  await expect(pair.cards).toContainText('$00 at $0119');
});

test('Iskra restores a real left operand after an INTEGER procedure returns',async ({page})=>{
  const pair=await trainerJourney(page,'33DA','add-restore','add-before');
  await pairedSteps(pair,'Resume the caller','$3A29');
  await pairedSteps(pair,'Restore the left operand’s flags','$21C5');
  await expect(pair.cards).toContainText('$10 to the control');
  await expect(pair.cards).toContainText('$00 to the control');
  await pairedSteps(pair,'Merge the types','$33E3');
  await expect(pair.cards).toContainText('Keep bit four');
  await expect(pair.cards).toContainText('Both operands are integer');
  await pair.stage.selectOption({label:'Convert for I'});
  await expect(pair.cards).toContainText('$3F99');
});

test('Iskra keeps the DEBUG cursor on an empty and a multi-page comment',async ({page})=>{
  const pair=await trainerJourney(page,'36CE','debug-empty','debug-page');
  await pairedSteps(pair,'End address','$36C3');
  await expect(pair.cards).toContainText('$00BA');
  await expect(pair.cards).toContainText('$0118');
  await pairedSteps(pair,'Resume without copying','$36D2');
  await expect(pair.cards).toContainText('addresses are equal');
  await expect(pair.cards).toContainText('page subtraction gives $FF');
  await pairedSteps(pair,'Next byte','$290E');
  await expect(pair.cards).toContainText('separator');
  await expect(pair.cards).toContainText('leading space');
});

test('Iskra follows the two class dispatches and displays a field separator',async ({page})=>{
  const {program,stage,cards}=await trainerJourney(page,'293F','keys-pair');
  await stage.selectOption({label:'Unshifted Й'});
  await expect(cards).toContainText('$6A');
  await stage.selectOption({label:'Execute class seven'});
  await expect(cards).toContainText('$2922');
  await stage.selectOption({label:'List class seven'});
  await expect(cards).toContainText('$2948');
  await program.selectOption('debug-fields');
  await stage.selectOption({label:'Emit a comma'});
  await expect(cards).toContainText('$2956');
  await expect(cards).toContainText('$2C');
  await stage.selectOption({label:'Send to П10'});
  await expect(cards).toContainText('$2188');
});

test('Iskra shows which spelling shares the value at $00E1',async ({page})=>{
  const pair=await trainerJourney(page,'0E6C','keys-latin','keys-conflict');
  await pairedSteps(pair,'Second assignment','$0E6C');
  await expect(pair.cards).toContainText('Cyrillic Х');
  await expect(pair.cards).toContainText('$36');
  await pairedSteps(pair,'Same storage','$3E55');
  await expect(pair.cards).toContainText('$20');
  await pairedSteps(pair,'Read with X','$3E55');
  await expect(pair.cards).toContainText('$00DD');
});

test('Iskra separates the sixteenth character from its octal rule address',async ({page})=>{
  const pair=await trainerJourney(page,'24F0','length-goto-x','length-goto-digit');
  await pairedSteps(pair,'Sixteenth character','$24F2');
  await pairedSteps(pair,'Try another grammar path','$26A4');
  await pairedSteps(pair,'Grammar address','$1119');
  await expect(pair.cards).toContainText('4321');
  await expect(pair.cards).toContainText('4325');
  await pair.stage.selectOption({label:'Delimiter'});
  await expect(pair.cards).toContainText('semicolon');
});

test('Iskra distinguishes a stack page change from a class mismatch',async ({page})=>{
  const {program,stage,cards}=await trainerJourney(page,'23D6','nest-self-28');
  await stage.selectOption({label:'Current stack'});
  await expect(cards).toContainText('$0EFD');
  await stage.selectOption({label:'Different pages'});
  await expect(cards).toContainText('$23D6');
  await program.selectOption('types-mixed');
  await stage.selectOption({label:'Classes differ'});
  await expect(cards).toContainText('$24C2');
  await program.selectOption('types-reverse');
  await stage.selectOption({label:'Borrow on zero'});
  await expect(cards).toContainText('$24D6');
  await stage.selectOption({label:'Grammar address'});
  await expect(cards).toContainText('1571');
});

test('Iskra distinguishes a local ABS, a built-in and the count through T', async ({page})=>{
  const {program,stage,cards}=await trainerJourney(page,'3117','bound-shadow');
  await stage.selectOption({label:'Scope error'});
  await expect(cards).toContainText('octal 0057');
  await program.selectOption('bound-builtin');
  await stage.selectOption({label:'Direct call'});
  await expect(cards).toContainText('BA is zero');
  await expect(cards).toContainText('$351A');
  await program.selectOption('call-abs-empty');
  await stage.selectOption({label:'One argument required'});
  await expect(cards).toContainText('0 XOR 1 gives 1');
  await expect(cards).toContainText('$3552');
  await stage.selectOption({label:'Report 0063'});
  await expect(cards).toContainText('$2148');
});

test('Iskra compares the order of stores to I and X[1]',async ({page})=>{
  const pair=await trainerJourney(page,'3BEE','chain-index','chain-next');
  await pairedSteps(pair,'Defer the store','$3BFD');
  await expect(pair.cards).toContainText('$3BFF');
  const [x1,x2]=await pairedSteps(pair,'Write $0124','$3E55');
  const [i1,i2]=await pairedSteps(pair,'Write $0118','$3E55');
  expect(x1).toBeLessThan(i1);
  expect(x2).toBeGreaterThan(i2);
  await pairedSteps(pair,'Read X[2]','$3E9A');
  await expect(pair.cards).toContainText('still contains eight');
});

test('Iskra follows P(F) into P and P((F)) into F first',async ({page})=>{
  const pair=await trainerJourney(page,'3BE3','nullary-number','nullary-group');
  await pairedSteps(pair,'Select the body','$3A63');
  await expect(pair.cards).toContainText('entry for P');
  await expect(pair.cards).toContainText('entry for F');
  await pair.stage.selectOption({label:'Use the saved formal'});
  await expect(pair.cards).toContainText('$3BE5');
  await pair.stage.selectOption({label:'Unbound T'});
  await expect(pair.cards).toContainText('program header at $00A9');
  await pair.stage.selectOption({label:'Result slot'});
  await expect(pair.cards).toContainText('$0112 is still $FF');
});

test('Iskra places the second DISPLAY on opposite sides of the result read',async ({page})=>{
  const pair=await trainerJourney(page,'3A21','return-small','return-inferred');
  const [p,i]=await pairedSteps(pair,'Read the same header','$3EAD');
  await expect(pair.cards).toContainText('$03 at $011D');
  await expect(pair.cards).toContainText('$06 at $010B');
  const [dp,di]=await pairedSteps(pair,'Press DISPLAY','$0F4C');
  expect(p).toBeLessThan(dp);
  expect(i).toBeGreaterThan(di);
  await pairedSteps(pair,'Use the current cursor','$15FD');
  await expect(pair.cards).toContainText('$290A');
});

test('Iskra reaches the shared priority after RETURN and after END',async ({page})=>{
  const pair=await trainerJourney(page,'3872','implicit-twice','explicit-function');
  await pairedSteps(pair,'Common priority','$3599');
  await pair.stage.selectOption({label:'Implicit RETURN · 2'});
  await expect(pair.cards).toContainText('$98 from $3874');
  await expect(pair.cards).toContainText('$3598');
});

test('Iskra checks the last copy, the decimal guard and the COMMON collision', async ({page})=>{
  const panel=page.locator('#lab-research');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=3C73#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('initializer_repetitions');
  const journey=panel.locator('.fw-journey');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await program.selectOption('repeat-limit');
  await stage.selectOption({label:'Copy 219'});
  await expect(cards).toContainText('$0472');
  await expect(cards).toContainText('$3E55');
  await program.selectOption('repeat-high');
  await stage.selectOption({label:'Carry before multiplication'});
  await expect(cards).toContainText('$2553');
  await expect(cards).toContainText('Leave $43 unchanged');
  await program.selectOption('repeat-common');
  await journey.getByLabel('Compare trace').selectOption('repeat-preserve');
  await stage.selectOption({label:'Last header'});
  await expect(cards).toContainText('$00FB');
  await expect(cards).toContainText('$00FE');
  await expect(cards).toContainText('leaves $10 intact');
});

test('Iskra follows both calls of a FORTRAN statement function', async ({page})=>{
  const panel=page.locator('#lab-research');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=3A2E#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('apply pending conversion');
  const journey=panel.locator('.fw-journey');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('statement-twice');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await stage.selectOption({label:'Return to the caller'});
  await expect(cards).toContainText('#194643');
  await stage.selectOption({label:'Return to the caller · 2'});
  await expect(cards).toContainText('#201017');
  await expect(cards).toContainText('$3A29');
  await stage.selectOption({label:'Store A'});
  await expect(cards).toContainText('digit pair is $25');
});

test('Iskra explains how a SWITCH changes the listing after STOP', async ({page})=>{
  const panel=page.locator('#lab-research');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=38ED#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('self-reference');
  const journey=panel.locator('.fw-journey');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await program.selectOption('edit-direct');
  await stage.selectOption({label:'Save the workspace'});
  await expect(cards).toContainText('$0130');
  await program.selectOption('edit-cross');
  await stage.selectOption({label:'Finish the stack pointer'});
  await expect(cards).toContainText('$018B');
  await stage.selectOption({label:'Overwrite BEGIN'});
  await expect(cards).toContainText('$00F7');
  await stage.selectOption({label:'Class one'});
  await expect(cards).toContainText('$27B5');
  await stage.selectOption({label:'Print ARRAY'});
  await expect(cards).toContainText('$0BBB');
  const examples=journey.locator('.path-examples');
  await examples.locator(':scope > summary').click();
  await expect(examples).toContainText('ARRAY :A:=A');
});

test('Iskra shows which half of an address remains when the stack fills', async ({page})=>{
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2200#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('W2 is set on equality');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await program.selectOption('layout-fit');
  await stage.selectOption({label:'Space remains'});
  await expect(cards).toContainText('distance is 2 bytes');
  await program.selectOption('layout-pair');
  await stage.selectOption({label:'Already written'});
  await expect(cards).toContainText('$08 at $0FF7');
  await stage.selectOption({label:'Stack collision'});
  await expect(cards).toContainText('$2168');
  await expect(cards).toContainText('addresses coincide');
  await stage.selectOption({label:'Restart RUN'});
  await expect(cards).toContainText('$28DB');
});

test('Iskra shows the raw editor keys, screen clear and one-byte translation gap', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/iskra-1256.html?firmware=trainer&pc=21EB#machine-code');
  const journey=page.locator('#lab-research .fw-journey');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('layout-recall');
  const examples=journey.locator('.path-examples');
  await examples.locator(':scope > summary').click();
  await expect(examples).toContainText('A × 3407');
  await expect(examples).toContainText('Clear screen ($03)');
  await expect(examples).toContainText('!0014 RECALL');
  await examples.getByText('Show all keys').click();
  await expect(examples.locator('details pre')).toHaveText('<EDIT>BEGIN\nCOMMENT '+'A'.repeat(3407)+';END$$<TRAN><DISPLAY>');
  expect(await examples.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(3);
  const stage=journey.getByLabel('Trace milestone');
  await stage.selectOption({label:'Use the last cell'},{timeout:20000});
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('$00A8');
  await stage.selectOption({label:'Cursors meet'});
  await expect(cards).toContainText('$21F8');
  await expect(cards).toContainText('at $00A9');
});

test('Iskra follows a dropped quote into a repeated buffer and П7 cleanup', async ({page})=>{
  await page.goto('/iskra-1256.html?firmware=p7&pc=2C95#machine-code');
  const panel=page.locator('#lab-research');
  await expect(panel.locator('article')).toContainText('180 writes');
  await expect(panel.locator('.fw-reader')).toContainText('while A5 differs from the quote character');
  const journey=panel.locator('.fw-journey');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('quote-limit');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await stage.selectOption({label:'Input at the prompt'});
  await expect(cards).toContainText('#ПЕЧАТЬ("ТОЧТАМ")');
  await stage.selectOption({label:'Read the first write'});
  await expect(cards).toContainText('$01E0');
  await stage.selectOption({label:'Last byte'});
  await expect(cards).toContainText('$012D');
  await stage.selectOption({label:'Abort the copy'});
  await expect(cards).toContainText('$012C');
  await expect(cards).toContainText('$21D8');
});

test('Iskra explains how DELETE erases the assignment token and keeps A', async ({page})=>{
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=1053#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('reads 2 at $0B92');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('delete-assign');
  await journey.getByLabel('Compare trace').selectOption('delete-letter');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  const columns=examples.locator('.path-programs > div');
  await expect(columns.first()).toContainText('Home → row 7, column 1');
  await expect(columns.first()).toContainText('Write 2 spaces');
  await expect(columns.first().locator('pre').last()).toHaveText('!0001 EDIT\nA');
  await expect(columns.last()).toContainText('Write one space');
  await expect(columns.last().locator('pre').last()).toHaveText('!0001 EDIT');
  await journey.getByLabel('Trace milestone').selectOption({label:'Spelling width'});
  await expect(journey).toContainText('Aligned at Spelling width');
  await expect(journey.locator('.path-cards')).toContainText('$105C');
  await expect(journey.locator('.path-cards')).toContainText('$1058');
  await page.setViewportSize({width:390,height:844});
  expect(await examples.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('Iskra reads a numeric label in both directions',async ({page})=>{
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2889#machine-code');
  await expect(panel.locator('.fw-reader')).toContainText('if letter and numeric_label stop');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('edit-label-pair');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await stage.selectOption({label:'Keep A separate'});
  await expect(cards).toContainText('$274A');
  await stage.selectOption({label:'Second digit'});
  await expect(cards).toContainText('$28B4');
  await stage.selectOption({label:'End the label'});
  await expect(cards).toContainText('$28A0');
  await expect(cards).toContainText('Leave it out of the GO TO operand');
});

test('Iskra restores a FORMAT and distinguishes the two kinds of parentheses',async ({page})=>{
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  const play=async id=>{
    await page.selectOption('#rom-run',id);
    await page.click('#rom-play');
    await expect(page.locator('#rom-play')).toBeEnabled();
  };
  await play('edit-format');
  await expect(page.locator('#rom-screen')).toContainText(/!0001 EDIT\s+PROGRAM\s+1 FORMAT\(\(I3\),2HXY,1X,I4\/F6\.2,E14\.6\)/);
  await play('edit-dimension');
  await expect(page.locator('#rom-screen')).toContainText(/!0001 EDIT\s+PROGRAM\s+DIMENSION\s+X\(2\)\s+X\(1\)=1\./);
  await play('delete-assign');
  await expect(page.locator('#rom-screen')).toContainText(/!0001 EDIT\s+A\s*$/);
});

test('Iskra compares cassette replies and inspects the recorded zone', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await expect(page.locator('#screen')).toContainText(':');
  const before = await page.locator('#screen').textContent();
  const panel = page.locator('#rom-cassette');
  await expect(panel).toBeHidden();
  await page.selectOption('#rom-image',{index:1});
  await panel.getByRole('button',{name:'Replay all three'}).click();
  await expect(panel.locator('#rom-offline')).toContainText('!0143 ERROR');
  await expect(panel.locator('#rom-empty')).toContainText('!0022 END OF FILE');
  await expect(panel.locator('#rom-record')).toContainText('!0145 ERROR');
  await expect(panel.locator('#rom-zone-summary')).toContainText('256 bytes · zone sum $9E · 4,088-byte block sum $23');
  await panel.locator('#rom-zone-summary').click();
  await expect(panel.locator('#rom-dump')).toContainText('0010  00 00 00 00 00 00 00 00 02');
  await expect(panel.locator('#rom-dump mark')).toHaveText('02');
  await panel.getByRole('button',{name:'Call $15CA'}).click();
  await expect(page.locator('#rom-byte')).toContainText('report_diagnostic');
  await expect(page.locator('#rom-run')).toHaveValue('cassette-record');
  await panel.getByRole('button',{name:'$1F59 → $1F5B'}).click();
  await page.click('#rom-play');
  await expect(page.locator('#rom-screen')).toContainText('!0143 ERROR');
  await page.setViewportSize({width:390,height:844});
  expect(await page.locator('#rom-results').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  await page.selectOption('#rom-image',{index:0});
  await expect(panel).toBeHidden();
  await expect(page.locator('#screen')).toHaveText(before);
});

test('Iskra replays the listing and the timed CHAR diagnostic from the ROM map', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  const panel = page.locator('#rom-words');
  const detail = page.locator('#rom-byte');
  const hit = panel.locator('#rom-hit');
  const control = panel.locator('#rom-control');
  await expect(page.locator('#screen')).toContainText(':');
  const before = await page.locator('#screen').textContent();
  await panel.getByRole('button',{name:'Compare listings'}).click();
  await expect(hit).toHaveText(/\n1 CTOП\n2 CTOП\n:$/);
  await expect(control).toHaveText(/ПPOГP 1\n1 CTOП\n:$/);
  await panel.getByRole('button',{name:'ПЕЧАТЬ $28A3'}).click();
  await expect(detail).toContainText('28DE');
  await expect(page.locator('#rom-run')).toHaveValue('word-print');
  await panel.getByRole('button',{name:'Listing $01D3'}).click();
  await expect(detail).toContainText('prepare_editor_output');
  await page.selectOption('#rom-image',{index:1});
  await expect(hit).toBeEmpty();
  await panel.getByRole('button',{name:'Compare PAUSE and STOP'}).click();
  await expect(hit).toContainText('!0015 PAUSE');
  await expect(control).toContainText('!0017 STOP');
  await panel.getByRole('button',{name:'PAUSE $0A29'}).click();
  await expect(detail).toContainText('word_pause');
  await expect(detail).toContainText('0A07');
  await expect(page.locator('#rom-info')).toContainText('15 contacts');
  await page.click('#rom-play');
  await expect(page.locator('#rom-screen')).toContainText('!0015 PAUSE');
  const dictionary = page.locator('#rom-dictionary');
  await dictionary.getByText(/Trainer dictionary · (\d+) of \1 entries observed/).click();
  await expect(dictionary.locator('option')).toHaveCount(63);
  await dictionary.getByRole('button',{name:'Caller $15B6'}).click();
  await expect(detail).toContainText('select_diagnostic_token');
  await dictionary.getByRole('button',{name:'Replay dictionary-eof'}).click();
  await expect(dictionary.locator('#rom-output')).toContainText('!0022 END OF FILE');
  await page.selectOption('#rom-token',String(0xdf));
  await expect(dictionary.locator('#rom-evidence')).toContainText('First complete lookup in token-tail-pr.');
  await expect(dictionary.locator('#rom-evidence')).toContainText('$DF at $0E1E');
  await dictionary.getByRole('button',{name:'Replay token-tail-pr'}).click();
  await expect(dictionary.locator('#rom-output')).toContainText('!0003 RUN',{timeout:15000});
  await dictionary.getByRole('button',{name:'Name scan $211C'}).click();
  await expect(page.locator('#rom-address')).toHaveValue('211C');
  await dictionary.getByRole('button',{name:'Offset $0BDE'}).click();
  await expect(page.locator('#rom-address')).toHaveValue('0BDE');
  await dictionary.getByRole('button',{name:'Length $0B94'}).click();
  await expect(page.locator('#rom-address')).toHaveValue('0B94');
  await dictionary.getByRole('button',{name:'Shares text with PROGRAM'}).click();
  const roles=await page.request.get('/iskra-1256/roles-trainer.json');
  expect(roles.ok()).toBe(true);
  const entry=(await roles.json()).dictionary.find(row=>row.text===' PROGRAM ');
  expect(entry.count).toBeGreaterThan(0);
  await expect(dictionary.locator('#rom-evidence')).toContainText(entry.count+' complete lookups');
  await expect(page.locator('#screen')).toHaveText(before);
  await page.setViewportSize({width:390,height:844});
  expect(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('Iskra follows both condition writers, checks a return and compares the assignment routines', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=34CB#machine-code');
  const panel = page.locator('#lab-research');
  const reader = panel.locator('.fw-reader');
  const decisions = reader.locator('.fw-decision');
  await expect(decisions).toHaveCount(2);
  await expect(decisions.first()).toContainText('$0438');
  await expect(decisions.last()).toContainText('$076B');
  await decisions.first().getByRole('button',{name:/^\$0438/}).click();
  await expect(reader).toContainText('ACC − B4');
  await panel.getByLabel('Firmware evidence').selectOption('all-code');
  const select = async pc => {
    await panel.getByLabel('Search firmware').fill(pc);
    await panel.locator('.fw-list button').filter({hasText:'$'+pc}).first().click();
  };
  await select('0375');
  await reader.getByText(/^Uses of B4/).click();
  await expect(reader).toContainText('result_byte');
  await expect(reader).toContainText('staged_index');
  await reader.getByText(/^Recorded return/).click();
  await expect(reader).toContainText('$001D / $FF');
  await reader.getByRole('button',{name:/Replay add/}).first().click();
  await expect(panel.locator('.path-cards')).toContainText('expansion_offset = B4');
  await select('178C');
  await reader.getByRole('button',{name:'Compare role in trainer $3E67'}).click();
  await expect(reader).toContainText('RAM[A1:A2] ← B1');
  await reader.getByRole('button',{name:'Compare role in П7 $178C'}).click();
  await expect(reader).toContainText('RAM[A2:A1] ← B4');
});

test('Iskra separates decoder evidence, operand overlap and unseen branches', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const reader=page.locator('#lab-research .fw-reader');
  const open=(image,pc)=>page.goto('/iskra-1256.html?firmware='+image+'&pc='+pc+'#machine-code');
  await open('trainer','1680');
  await expect(reader).toContainText('Grammar descriptor $91');
  await expect(reader).toContainText('read #287 → decode #297');
  await reader.getByRole('button',{name:/^Inspect /}).click();
  await expect(page.locator('.fw-interpreter details').first()).toHaveAttribute('open','');
  await open('p7','37C9');
  await expect(reader).toContainText('Operand of');
  await expect(reader).toContainText('Read as table data');
  await open('p7','00E0');
  await expect(reader.locator('.fw-decision')).toHaveCount(2);
  await expect(reader.locator('.fw-decision').first()).toContainText('Unobserved');
  await expect(reader.locator('.fw-decision').last()).toContainText('Unobserved');
  expect(await reader.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(3);
});

test('Iskra replays the string cassette and follows its shared copy loop',async ({page})=>{
  await page.goto('/iskra-1256.html#rom-audit');
  await page.locator('#rom-string summary').click();
  await page.locator('#rom-string-links').getByText('Read $3600').click();
  await expect(page.locator('#rom-run')).toHaveValue('p7-string-rewind');
  await expect(page.locator('#rom-byte')).toContainText('variable_input_device');
  await page.locator('#rom-string-play').click();
  await expect(page.locator('#rom-string-result')).toContainText(/TEST\s*:/);
  await page.locator('#rom-string a').click();
  const panel=page.locator('#lab-research');
  await expect(panel.locator('article h3')).toContainText('$366A');
  await panel.locator('.fw-reader').getByRole('button',{name:/Replay string-rewind/}).first().click();
  const journey=panel.locator('.fw-journey');
  await expect(journey.locator('.path-cards')).toContainText('copy_or_pad_text');
  await journey.getByLabel('Trace milestone').selectOption({label:'Rewind status'});
  await expect(journey.locator('.path-cards')).toContainText('$1F7D');
  await expect(page.locator('#screen')).toHaveText(':');
});

test('Iskra traces the shared branch operand and the short cassette read', async ({page})=>{
  const panel=page.locator('#lab-research');
  const reader=panel.locator('.fw-reader');
  const journey=panel.locator('.fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=0808#machine-code');
  await expect(reader).toContainText('Operand of');
  await expect(reader).toContainText('$0807');
  await reader.getByRole('button',{name:/Replay entier-tail/}).first().click();
  await expect(journey.locator('.path-cards')).toContainText('$0808');
  await journey.getByLabel('Trace milestone').selectOption({label:'Return'});
  await expect(journey.locator('.path-cards')).toContainText('$0835');
  await page.goto('/iskra-1256.html?firmware=p7&pc=3652#machine-code');
  await reader.getByRole('button',{name:/Replay fields-short/}).first().click();
  await expect(journey.locator('.path-cards')).toContainText('$3652');
  await journey.getByLabel('Trace milestone').selectOption({label:'Retry'});
  await expect(journey.locator('.path-cards')).toContainText('$36E6');
});

test('Iskra follows both integer assignment paths and the final ENTIER rounding', async ({page})=>{
  const panel=page.locator('#lab-research');
  const journey=panel.locator('.fw-journey');
  for(const [pc,name,milestone,target] of [
    ['0950','integer-real','Count','0926'],
    ['08D0','integer-half','Subunit','08D0'],
    ['08E9','integer-limit','Diagnostic','08EC'],
    ['08EF','floor-limit','Range error','08E7'],
    ['0808','entier-tail','Round product','0833'],
  ]){
    await page.goto('/iskra-1256.html?firmware=trainer&pc='+pc+'#machine-code');
    await panel.locator('.fw-reader').getByRole('button',{name:new RegExp('Replay '+name)}).first().click();
    await journey.getByLabel('Trace milestone').selectOption({label:milestone});
    await expect(journey.locator('.path-cards')).toContainText('$'+target);
  }
});

test('Iskra compares indexed ALGOL and FORTRAN stores through the second write', async ({page})=>{
  const journey=page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=3F91#machine-code');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('algol-indexed');
  await journey.getByLabel('Compare trace').selectOption('fortran-indexed');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('X[1]:=-1.5');
  await expect(examples).toContainText('I(1)=-1.5');
  await expect(examples).toContainText('END$$');
  await expect(examples).toContainText('-0.100000E+01');
  const stage=journey.getByLabel('Trace milestone');
  const cards=journey.locator('.path-cards');
  await stage.selectOption({label:'Stored value'});
  await expect(cards).toContainText('$00F7 are 15 00 00 80');
  await expect(cards).toContainText('$0107 are 10 00 00 80');
  await stage.selectOption({label:'Stored value · 2'});
  await expect(cards).toContainText('$00FF are 15 00 00 80');
  await expect(cards).toContainText('$00F8 are 10 00 00 80');
  await expect(journey.getByRole('status')).toContainText('Aligned at Stored value');
});

test('Iskra shows typed contacts, partial entry and the post-diagnostic record', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  const journey=page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=1146#machine-code');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  await program.selectOption('array-io');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('<DISPLAY>1␣2␣3␣4␣');
  await expect(examples).toContainText('X=3.00000 4.00000');
  await expect(examples).toBeInViewport();
  expect(await examples.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThan(2);
  await program.selectOption('missing-index');
  await expect(examples).toContainText('2060 ERROR');
  await expect(examples).not.toContainText('$$');
  await expect(examples).not.toContainText('<DISPLAY>');
  await program.selectOption('count-limit');
  await expect(examples).toContainText('!0104 ERROR');
  await journey.getByLabel('Trace milestone').selectOption({label:'Stored value'});
  await expect(journey.locator('.path-cards')).toContainText('$00DE are 10 00 00 00 00 00 03');
  await program.selectOption('integer-limit');
  await expect(examples).toBeHidden();
});

test('Iskra compares the size check for full and short array arguments',async ({page})=>{
  const journey=page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=3B21#machine-code');
  await expect(page.locator('#lab-research .fw-reader')).toContainText('required size');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('array-parameter');
  await journey.getByLabel('Compare trace').selectOption('short-argument');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('DIMENSION X(2)');
  await expect(examples).toContainText('DIMENSION X(1)');
  await expect(examples).toContainText('<DISPLAY><DISPLAY>');
  await expect(examples).toContainText('!0100 ERROR');
  await journey.getByLabel('Trace milestone').selectOption({label:'Compare extents'});
  await expect(journey).toContainText('Aligned at Compare extents');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('Two is less than three.');
  await expect(cards).toContainText('Two equals one plus one.');
  await expect(cards).toContainText('$3B25');
  await expect(cards).toContainText('$3B39');
});

test('Iskra shows the final contact on an entry error and follows a returned value',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  const journey=page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=1F95#machine-code');
  await journey.getByText(/Follow execution/).click();
  const program=journey.getByLabel('Trace program');
  await program.selectOption('bad-constant');
  const examples=journey.locator('.path-examples');
  await examples.locator('summary').click();
  await expect(examples).toContainText('A=1.2E+↵');
  await expect(examples).toContainText('ENTER key ($51)');
  await expect(examples).not.toContainText('<DISPLAY>');
  await expect(examples).toContainText('!2515 ERROR');
  await program.selectOption('argument-comma');
  await expect(examples).toContainText('!2275 ERROR');
  await expect(examples).not.toContainText('↵');
  await journey.getByLabel('Trace milestone').selectOption({label:'Unexpected comma'});
  await expect(journey.locator('.path-cards')).toContainText('$1F97');
  await program.selectOption('integer-result');
  await journey.getByLabel('Trace milestone').selectOption({label:'Stored value · 2'});
  await expect(journey.locator('.path-cards')).toContainText('$0106 are 25 00 00 00');
  expect(await journey.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThan(3);
});

test('Iskra links matching digit algorithms and distinguishes scale limits',async ({page})=>{
  const reader=page.locator('#lab-research .fw-reader');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=00AF#machine-code');
  await expect(reader).toContainText('tens 10…12 for x ≥ 100');
  await reader.getByRole('button',{name:'Compare role in П7 $1321'}).click();
  await expect(reader).toContainText('pack_decimal_digits');
  await reader.getByRole('button',{name:'Compare role in trainer $00AF'}).click();
  await expect(reader).toContainText('pack_exponent_digits');
  const journey=page.locator('#lab-research .fw-journey');
  await journey.getByText(/Follow execution/).click();
  await journey.getByLabel('Trace program').selectOption('power-within');
  await journey.getByLabel('Compare trace').selectOption('power-large');
  await expect(journey.locator('.path-programs')).toContainText('!0116 ERROR');
  await journey.getByLabel('Trace milestone').selectOption({label:'Scale check'});
  await expect(journey).toContainText('Aligned at Scale check');
  await expect(journey.locator('.path-cards')).toContainText('$9D plus $62 gives $FF');
  await expect(journey.locator('.path-cards')).toContainText('$9D plus $63 carries');
});

test('Iskra reads two new RECORD blocks in fresh trainer machines and rejects a changed sum', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await expect(page.locator('#screen')).toContainText(':');
  const before = await page.locator('#screen').textContent();
  await page.selectOption('#rom-image',{index:1});
  const panel = page.locator('#rom-blocks');
  await expect(panel.locator('#rom-source-algol')).toContainText('A:=9+3');
  await expect(panel.locator('#rom-source-fortran')).toContainText('WRITE(7,1)A');
  const play = panel.getByRole('button',{name:'Record and load both programs'});
  await play.click();
  await expect(play).toBeEnabled();
  for (const [lang,sum,result] of [['algol','$60','A=12.0000'],['fortran','$C6','0.120000E+02']]) {
    const save = panel.locator('#rom-save-'+lang);
    const load = panel.locator('#rom-load-'+lang);
    await expect(save).toContainText('!0021 RECORD');
    await expect(save).toContainText('!0022 END OF FILE');
    // TAPE sends HOME (01) before END OF FILE overwrites the banner.
    await expect(load).not.toContainText('!0020 TAPE');
    await expect(load).toContainText('!0022 END OF FILE');
    await expect(load).toContainText('!0017 STOP');
    await expect(load).toContainText(result);
    for (const area of [save,load])
      await expect(area).toContainText('Position 4,089 of 4,089 · sum '+sum+' · stored '+sum);
  }
  await expect(panel.locator('#rom-bad-sum')).toContainText(/!0145 ERROR\s+A=12.0000\s+!0017 STOP/);
  await expect(panel.locator('#rom-bad-sum')).toContainText('sum $60 · stored $61');
  await expect(page.locator('#screen')).toHaveText(before);
  await page.setViewportSize({width:390,height:844});
  await panel.locator('#rom-controller > summary').click();
  expect(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('Iskra distinguishes controller failures and keeps the original medium for a later replay', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  await page.locator('#rom-controller > summary').click();
  const panel = page.locator('#rom-controller');
  const play = async () => {
    await page.click('#rom-play');
    await expect(page.locator('#rom-play')).toBeEnabled();
  };
  for (const [button,trial,description,result] of [
    ['No reply $156A','interface','after request 6','!0143 ERROR'],
    ['Lost ready $1F59','drive','drops ready','!0143 ERROR'],
    ['Protected $151B','protected','Write protection','!0144 ERROR'],
    ['Framing fault $1564','separator','after 25 bytes','!0145 ERROR'],
    ['Bad sum $15AF','checksum','from $60 to $61','A=12.0000'],
  ]) {
    await panel.getByRole('button',{name:button}).click();
    await expect(page.locator('#rom-run')).toHaveValue('p12-'+trial);
    await expect(page.locator('#rom-info')).toContainText(description);
    await play();
    await expect(page.locator('#rom-screen')).toContainText(result);
    if (trial==='separator') await expect(page.locator('#rom-screen')).toContainText('Position 25 of 4,089');
  }
  await page.selectOption('#rom-run','p12-load-algol');
  await play();
  await expect(page.locator('#rom-screen')).toContainText('sum $60 · stored $60');
  await expect(page.locator('#rom-screen')).not.toContainText('ERROR');
});

test('Iskra opens a complete cassette recording on the selected status or comparison', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  await page.locator('#rom-controller > summary').click();
  await page.locator('#rom-controller').getByRole('link',{name:'Step through p12-load-fortran'}).click();
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(journey.getByLabel('Trace program')).toHaveValue('p12-load-fortran');
  await expect(cards).toContainText('Poll again');
  await expect(cards).toContainText('$1567');
  await journey.getByText('Step →').click();
  await expect(cards).toContainText('Change the working byte');
  await journey.locator('.path-examples > summary').click();
  await expect(journey.locator('.path-examples')).toContainText('Each request gets one busy poll');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=159B&recording=p12-record-algol#machine-code');
  await expect(cards).toContainText('Read B0 again');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=15AF&recording=p12-checksum#machine-code');
  await expect(cards).toContainText('Reject the sum');
  await expect(cards).toContainText('W2 is set');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=1562#machine-code');
  await expect(page.locator('#lab-research .fw-reader')).toContainText('leave data in IN');
});

test('Iskra checks the truncated and complete media at the end of RECORD', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  await page.locator('#rom-controller > summary').click();
  const panel = page.locator('#rom-endings');
  for (const [choice, end, result, count] of [
    ['Last payload byte','payload','4,087 of 4,089 bytes accepted · no checksum','once'],
    ['Checksum request','sum','4,088 of 4,089 bytes accepted · no checksum','twice'],
    ['Checksum poll','poll','4,088 of 4,089 bytes accepted · no checksum','twice'],
    ['Stop write','stop','Position 4,089 of 4,089 · sum $22 · stored $22','once'],
    ['Verification separator','verify','Position 0 of 4,089 · sum $22 · stored $22','once'],
  ]) {
    const button = panel.getByRole('button',{name:new RegExp(choice)});
    await expect(button.locator('..')).toContainText('0143 '+count);
    await button.click();
    await expect(page.locator('#rom-run')).toHaveValue('p12-end-'+end);
    await page.click('#rom-play');
    await expect(page.locator('#rom-play')).toBeEnabled();
    await expect(page.locator('#rom-screen')).toContainText(result);
    expect((await page.locator('#rom-screen').textContent()).match(/!0143 ERROR/g)).toHaveLength(1);
  }
  await page.setViewportSize({width:390,height:844});
  expect(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('Iskra follows command zero from a failed checksum to the CRT', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=1F62&recording=p12-end-poll#machine-code');
  const cards = page.locator('#lab-research .fw-journey .path-cards');
  await expect(cards).toContainText('Send stop write to the CRT');
  await expect(cards).toContainText('Command $0B · reply $02');
  await expect(cards).toContainText('Device 5 · input $00 · output $00');
  const select = cards.getByRole('button',{name:/Device selected at .*\$0C1F/});
  await expect(select).toBeVisible();
  await cards.getByRole('button',{name:/Next command .*\$1F53/}).click();
  await expect(cards).toContainText('Read status from the CRT');
  await expect(cards).toContainText('Command $0F · reply $02');
  await select.click();
  await expect(cards).toContainText('Command $00 · reply $02 · select device 5');
  await cards.getByRole('button',{name:/Next command .*\$0C25/}).click();
  await cards.getByRole('button',{name:/Next command .*\$0C38/}).click();
  await expect(cards).toContainText('Device 5 · input $00 · output $01');
  await cards.getByRole('button',{name:/Next command .*\$1F62/}).click();
  await expect(cards).toContainText('Send stop write to the CRT');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=1F62&recording=p12-end-stop#machine-code');
  await expect(cards).toContainText('Command $0B · no reply');
  await expect(cards).toContainText('Device 8 · input $00 · output $00');
  await cards.getByRole('button',{name:/Device selected at .*\$1618/}).click();
  await expect(cards).toContainText('select device 8');
});

test('Iskra separates a tape state change from the checksum error it causes', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  await page.locator('#rom-controller > summary').click();
  const button = page.locator('#rom-wait-play');
  await button.click();
  await expect(button).toBeEnabled();
  for (const [part, expected, sum] of [
    ['valid',/!0022 END OF FILE\s+!0032 ERROR/,'sum $60 · stored $60'],
    ['sum',/!0145 ERROR\s+!0032 ERROR/,'sum $60 · stored $61'],
    ['bit',/!0145 ERROR\s+1\s+Position/,'sum $61 · stored $60'],
  ]) {
    await expect(page.locator('#rom-wait-'+part)).toContainText(expected);
    await expect(page.locator('#rom-wait-'+part)).toContainText(sum);
  }
  await page.locator('#rom-wait-returns').getByRole('link',{name:'Step through p12-wait-cold',exact:true}).click();
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('Return through the wrapper');
  await expect(cards).toContainText('Slot 1 · operand $25A4 · resume at $25A5');
  await cards.getByRole('button',{name:/Previous RET .*\$15F9/}).click();
  await expect(cards).toContainText('Slot 2 · operand $2295 · resume at $2296');
  await cards.getByRole('button',{name:/Saved by #735 · \$2294/}).click();
  await expect(cards).toContainText('Save the inner return');
  await cards.getByRole('button',{name:/Returns at .*\$15F9/}).click();
  await cards.getByRole('button',{name:/Next RET .*\$2296/}).click();
  await cards.getByRole('button',{name:/Saved by #733 · \$25A3/}).click();
  await expect(cards).toContainText('Cold source entry');
  await journey.locator('.path-examples > summary').click();
  await expect(journey.locator('.path-examples')).toContainText('Flip bit 0 of payload byte $29');
});

test('Iskra returns from the same keyboard wrapper to three other callers', async ({page}) => {
  for (const [name, caller, pc] of [
    ['reject','20FC','20FE'],
    ['bound','2386','2388'],
    ['run','2908','290A'],
  ]) {
    await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2296&recording=p12-wait-'+name+'#machine-code');
    const cards=page.locator('#lab-research .fw-journey .path-cards');
    await expect(cards).toContainText('Return through the wrapper');
    await expect(cards).toContainText('resume at $'+pc);
    await expect(cards.getByRole('button',{name:/Saved by/})).toContainText('$'+caller);
  }
});

test('Iskra shows which CALL reused a slot after RUN and which RET consumed it after TRACE', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=222E&recording=wait-wrap#machine-code');
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('Overwrite the old return');
  await expect(cards).toContainText('Slot 7 · operand $222F · resume at $2230');
  await cards.getByRole('button',{name:/Replaces #87045 · \$1112/}).click();
  await expect(cards).toContainText('Slot 7 · operand $1113 · resume at $1114');
  await expect(cards.getByRole('button',{name:/Returns at/})).toHaveCount(0);
  await cards.getByRole('button',{name:/Reused by #88763 · \$222E/}).click();
  await expect(cards).toContainText('Overwrite the old return');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=15F2&recording=wait-trace#machine-code');
  await expect(cards).toContainText('Choose the return');
  await journey.getByText('Step →').click();
  await cards.getByRole('button',{name:/Saved by #87045 · \$1112/}).click();
  await expect(cards).toContainText('Slot 7 · operand $1113 · resume at $1114');
  await cards.getByRole('button',{name:/Returns at #88148 · \$15F9/}).click();
  await cards.getByRole('button',{name:/Next RET .*\$1114/}).click();
  await expect(cards).toContainText('resume at $11CF');
});

test('Iskra keeps the final insertion in the long editor recording', async ({page}) => {
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2635&recording=wait-through#machine-code');
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('$0F XOR $0E gives one');
  await journey.getByLabel('Trace milestone').selectOption({label:'Store Z'});
  await expect(cards).toContainText('#5275806');
  await expect(cards).toContainText('$0DE8');
  await expect(cards).toContainText('→ 5A');
});

test('Iskra links to the second use of E and checks the requested instruction', async ({page}) => {
  const start = '/iskra-1256.html?mode=trainer&firmware=trainer&pc=13A2&recording=editfield-twice';
  await page.goto(start+'#machine-code');
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await expect(cards).toContainText('First E field');
  await expect(cards).toContainText('$13B1');
  await journey.getByLabel('Trace milestone').selectOption({label:'Retest the real flag'});
  const link=cards.getByRole('link',{name:'Link to step #114555'});
  await expect(link).toHaveAttribute('href',/pc=13A2&recording=editfield-twice&step=114555#machine-code$/);
  await link.click();
  await expect(page).toHaveURL(/step=114555#machine-code$/);
  await expect(cards).toContainText('The E flag is still one, but A5 is zero');
  await expect(cards).toContainText('$13A4');
  await page.goto(start.replace('twice','repeat')+'&step=123625#machine-code');
  await expect(cards).toContainText('E and the real flag agree');
  await expect(cards).toContainText('$13B1');
  await page.goto(start+'&step=114556#machine-code');
  await expect(journey).toContainText('The requested step does not execute $13A2');
});

test('Iskra shows the extra scale correction between 95 and 96', async ({page}) => {
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=00BD&recording=wide-161#machine-code');
  await expect(cards).toContainText('The quotient by eight is 11');
  await expect(cards).toContainText('$00C1');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=00BF&recording=wide-160#machine-code');
  await expect(cards).toContainText('Subtract six once more');
  await journey.getByLabel('Trace milestone').selectOption({label:'Print the units'});
  await expect(cards).toContainText('The low digit supplies 6.');
});

test('Iskra follows wrapped field digits into program text and back to the DISPLAY poll', async ({page}) => {
  const journey=page.locator('#lab-research .fw-journey');
  const cards=journey.locator('.path-cards');
  const jump=label=>journey.getByLabel('Trace milestone').selectOption({label});
  const run=(pc,name)=>page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc='+pc+'&recording=span-'+name+'#machine-code');
  await run('13FE','192');
  await expect(cards).toContainText('Both counts are zero');
  await jump('Decrement the request');
  await expect(cards).toContainText('$1442');
  await expect(cards).toContainText('00 → FF');
  await jump('Read the program text');
  await expect(cards).toContainText('survives as $31 at $00B5');
  await jump('Read digit 256');
  await expect(cards).toContainText('The final low half comes from $0088');
  await run('0CD8','w191');
  await expect(cards).toContainText('Stay on row fourteen');
  await run('0CE3','w192');
  await expect(cards).toContainText('Clear DISPLAY');
  await jump('Return to the poll');
  await expect(cards).toContainText('$0F10');
  await run('15FD','w192-resume');
  await expect(cards).toContainText('Execution reaches the STOP statement');
  await jump('Accept the second DISPLAY');
  await expect(cards).toContainText('$0F25');
  await jump('Erase the field');
  await expect(cards).toContainText('#164873');
  await expect(cards).toContainText('Device 5 · input $00 · output $03');
  await journey.locator('.path-examples > summary').click();
  await expect(journey.locator('.path-examples')).toContainText('After the second DISPLAY');
});

test('Iskra checks both results of the split and where the leading pair goes', async ({page}) => {
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await page.goto('/iskra-1256.html?firmware=p7&pc=109F&recording=split-manual&step=66562#machine-code');
  await expect(cards).toContainText('Zero minus six gives $FA');
  await expect(cards).toContainText('$10A1');
  await panel.getByLabel('Trace program').selectOption('split-exp');
  await panel.getByLabel('Trace milestone').selectOption({label:'Keep the remainder'});
  await expect(cards).toContainText('W2 chooses a paged copy');
  await expect(cards).toContainText('$10B5');
  for (const [image, pc, name, step, address] of [
    ['p7','124B','split-exp',40670,'$04A5'],
    ['trainer','075C','split-high-a',123825,'$009C'],
    ['trainer','075C','split-high-d',125047,'$009F'],
  ]) {
    await page.goto('/iskra-1256.html?firmware='+image+'&pc='+pc+'&recording='+name+'&step='+step+'#machine-code');
    await expect(cards).toContainText('Save the leading pair');
    await expect(cards).toContainText(address);
    await expect(cards).toContainText('→ 53');
  }
});

test('Iskra compares a repeated column read and stops before a nondecimal subtraction', async ({page}) => {
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=05E6&bounded=tail-columns&step=134485#machine-code');
  await expect(cards).toContainText('Two matching passes of 71,869 instructions');
  await expect(cards).toContainText('$059B');
  await cards.getByRole('button',{name:'Next pass #206354'}).click();
  await expect(cards).toContainText('#206354 of 278158');
  await expect(cards).toContainText('$059B');
  await cards.getByRole('button',{name:'Previous pass #134485'}).click();
  await expect(cards).toContainText('#134485 of 278158');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=01F5&bounded=tail-zero#machine-code');
  await expect(cards).toContainText('$0102');
  await cards.getByRole('button',{name:'Loop start #193680'}).click();
  await expect(cards).toContainText('#193680 of 194164');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=05E6&bounded=tail-shift#machine-code');
  await expect(cards).toContainText('Read the nondecimal pair');
  const number=panel.getByLabel('Instruction number');
  await number.fill(await number.getAttribute('max'));
  await number.press('Tab');
  await expect(cards).toContainText('Last retirement. The circuit stops before the decimal subtraction at $03EA');
  await expect(cards).toContainText('needs digit A');
  await expect(cards).not.toContainText('unlisted');
});

test('Iskra distinguishes the repeated scale diagnostics from the final screen', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=trainer&pc=07D8&recording=fraction-million&step=135573#machine-code');
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await expect(cards).toContainText('Index fourteen reads $30');
  await expect(cards).toContainText('$0730');
  await panel.locator('.path-examples > summary').click();
  await expect(panel).toContainText('prints 31 errors');
  await expect(panel).toContainText('Last visible lines');
  await panel.getByLabel('Trace program').selectOption('fraction-nine');
  await panel.getByLabel('Trace milestone').selectOption({label:'Read the DISPATCH page'});
  await expect(cards).toContainText('Index twelve reads $02');
  await expect(cards).toContainText('$0702');
  await expect(panel).toContainText('prints 32 errors');
  await panel.getByLabel('Trace milestone').selectOption({label:'Last error on product 254'});
  await expect(cards).toContainText('#418035');
});

test('Iskra follows alternate operators through the priority and hundreds columns', async ({page}) => {
  test.setTimeout(90000);
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=3951&recording=operand-pair&step=190340#machine-code');
  await expect(cards).toContainText('The result is $FC');
  await expect(cards).toContainText('SUB.L A2');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2311&recording=operand-name&step=17258744#machine-code');
  await expect(cards).toContainText('Call across the table boundary',{timeout:45000});
  await expect(cards).toContainText('$2382');
  await expect(cards).toContainText('#17258744 of 17264231');
  await panel.locator('.path-examples > summary').click();
  await expect(panel).toContainText('checks all 133,801 console bytes');
  await expect(panel).toContainText('Line 2 ends with one space');
  await expect(panel).toContainText('!0014 RECALL');
  const stage = panel.getByLabel('Trace milestone');
  await stage.selectOption({label:'Finish the first walk'});
  await expect(cards).toContainText('#8728959');
  await expect(cards).toContainText('$230D');
  await stage.selectOption({label:'Finish the second walk'});
  await expect(cards).toContainText('#17258735');
  await expect(cards).toContainText('$230F');
  await stage.selectOption({label:'Read a startup CALL'});
  await expect(cards).toContainText('#17259012');
  await expect(cards).toContainText('$1640');
});

test('Iskra distinguishes checked caller conditions from a second observed outcome', async ({page}) => {
  const panel = page.locator('#lab-research .fw-reader');
  const claim = panel.locator('.fw-argument');
  for (const [pc, bit, text] of [
    ['05A0', 'W1 = 1', 'second group'],
    ['08D2', 'W2 = 1', 'Mode zero has already left'],
    ['2560', 'W2 = 0', 'at most 219'],
    ['36CC', 'W1 = 0', 'copy leaves W1 clear'],
    ['06C9', 'W2 = 1', 'operation 1'],
  ]) {
    await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc='+pc+'#machine-code');
    await expect(claim).toContainText('Only '+bit+' has a witness');
    await expect(claim).toContainText(text);
    await expect(panel.locator('.fw-decision').filter({hasText:'Unobserved'})).toHaveCount(1);
  }
  await claim.getByRole('button',{name:/^\$0686/}).click();
  await expect(panel).toContainText('push $0688');
  await expect(claim).toHaveCount(0);
});

test('Iskra follows raw shifted codes, an immediate expression and Boolean assignment', async ({page}) => {
  const journey = page.locator('#lab-research .fw-journey');
  const cards = journey.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2531&recording=instant-matrix-shifted&step=30928#machine-code');
  await expect(cards).toContainText('S107 shifted · 352');
  await journey.locator('.path-examples > summary').click();
  await expect(journey.locator('.path-programs')).toContainText('Press ? then S1…S107 in the shifted register');
  await journey.getByText('Show all contacts').click();
  await expect(journey.locator('.path-programs')).toContainText('Shift S107 ($EA)');
  await journey.getByRole('button',{name:/Compare the normal key map/}).click();
  await expect(page.locator('#lab-research .fw-reader')).toContainText('ROM[$0E:ACC]');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=223F&recording=instant-print-sum&step=35343#machine-code');
  await expect(cards).toContainText('Store the generated byte at $00AF');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=223F&recording=choose-yes&step=185363#machine-code');
  await expect(cards).toContainText('Write B');
  await journey.getByLabel('Trace milestone').selectOption({label:'Read B back'});
  await expect(cards).toContainText('#187265');
});

test('Iskra distinguishes a full page of pending names from a zero countdown', async ({page}) => {
  const journey = page.locator('#lab-research .fw-journey');
  const cards = journey.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2E63&recording=pending-128&step=2977753#machine-code');
  await expect(cards).toContainText('The stack still contains 128 pairs');
  await expect(cards).toContainText('$2E70');
  await journey.getByLabel('Trace milestone').selectOption({label:'Both bytes match'});
  await expect(cards).toContainText('$2E65');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3B74&bounded=switchprev-zero&step=421892#machine-code');
  await expect(cards).toContainText('A6 has reached zero after 256 decrements');
  await expect(cards).toContainText('$3B7A');
});

test('Iskra replays the two copies of COMMENT and EXTERNAL on fresh trainers', async ({page}) => {
  test.setTimeout(90000);
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  await page.locator('#rom-controller > summary').click();
  const panel = page.locator('#rom-controller');
  const play = panel.locator('#rom-field-play');
  const original = panel.locator('#rom-field-original');
  const copy = panel.locator('#rom-field-copy');
  for (const [choice, change, source, intact, damaged] of [
    ['short', '$BD to $B9', 'COMMENT A;', 'A=1.00000', 'A=1.00000'],
    ['extra', '$00 to $10', 'COMMENT A;', 'A=1.00000', 'A=1.00000'],
    ['flag', '$D1 to $F1', 'EXTERNAL F', '0.400000E+01', '!0102 ERROR'],
  ]) {
    await panel.locator('#rom-field').selectOption(choice);
    await expect(panel.locator('#rom-field-change')).toContainText(change);
    await expect(panel.locator('#rom-field-source')).toContainText(source);
    await play.click();
    await expect(play).toBeEnabled({timeout:20000});
    await expect(original).toContainText(intact);
    await expect(original).not.toContainText('0145');
    await expect(copy).toContainText('!0145 ERROR');
    await expect(copy).toContainText(damaged);
  }
  await panel.getByRole('button',{name:'Changed type $3667'}).click();
  await expect(page.locator('#rom-info')).toContainText('Load FORTRAN IV EXTERNAL F');
  await panel.getByRole('link',{name:'Step through p12-field-short'}).click();
  const journey = page.locator('#lab-research .fw-journey');
  const cards = journey.locator('.path-cards');
  await expect(cards).toContainText('Read through pointer four');
  await journey.locator('.path-examples > summary').click();
  await expect(journey.locator('.path-programs')).toContainText('Load ALGOL 60 COMMENT');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3E83&recording=p12-field-flag&step=4100268#machine-code');
  await expect(cards).toContainText('replaces page one of the saved destination');
  await journey.getByLabel('Trace milestone').selectOption({label:'Assign the result'});
  await expect(cards).toContainText('$000F');
});

test('Iskra follows the even power sign and the carry past nines on П7', async ({page}) => {
  await page.goto('/iskra-1256.html?firmware=p7&pc=3AD7&recording=powerstep-minus&step=51608#machine-code');
  const journey = page.locator('#lab-research .fw-journey');
  const cards = journey.locator('.path-cards');
  await expect(cards).toContainText('Discard the negative sign');
  await expect(cards).toContainText('80 → 00');
  const stage = journey.getByLabel('Trace milestone');
  await stage.selectOption({label:'Select the even power'});
  await expect(cards).toContainText('Selector eight reads $FA from $3E74');
  await stage.selectOption({label:'Pass the nines'});
  await expect(cards).toContainText('$99 + $67 sets W2');
  await stage.selectOption({label:'Correct the pair'});
  await expect(cards).toContainText('40 → 41');
});

test('Iskra reopens both call modes at the formal and then follows the link', async ({page}) => {
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3B9A&recording=bridge-sub-name&step=222231#machine-code');
  await expect(cards).toContainText('Control $90 has bit seven');
  await panel.getByLabel('Compare trace').selectOption('bridge-sub-value');
  await panel.getByLabel('Trace milestone').selectOption({label:'Follow the definition of X'});
  await expect(cards).toContainText('$3B9C');
  await expect(cards).toContainText('$3BC1');
  const pair = cards.getByRole('link',{name:'Link to both steps'});
  await expect(pair).toHaveAttribute('href',/step=222231&compare=bridge-sub-value&comparePc=3B9A&compareStep=229096#/);
  await pair.click();
  await expect(panel).toContainText('Aligned at steps #222231 and #229096');
  await expect(cards).toContainText('Control $10 has bit seven clear');
  await panel.getByLabel('Trace milestone').selectOption({label:'Read both stack words'});
  await expect(cards).toContainText('#222412 of');
  await expect(cards).toContainText('#229574 of');
  await panel.locator('.path-examples > summary').click();
  const inputs = panel.locator('.path-programs');
  await expect(inputs).toContainText('0.300000E+01');
  await expect(inputs).toContainText('0.200000E+01');
  await expect(inputs.getByRole('link',{name:'Recording checks'}).first()).toHaveAttribute(
    'href',/blob\/[0-9a-f]+\/tools\/trainer_units\.py$/);
  await page.goto(page.url().replace('comparePc=3B9A', 'comparePc=3B9C'));
  await expect(panel).toContainText('comparison step and address do not match');
  await expect(cards).toBeHidden();
});

test('Iskra follows the delimiter scan into a full lap and the final blank CRT', async ({page}) => {
  test.setTimeout(80000);
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2AE1&recording=sep-naked&step=409794&compare=sep-expr&comparePc=2AE1&compareStep=429317#machine-code');
  await expect(cards).toContainText('W is named',{timeout:35000});
  await expect(cards).toContainText('$2AE3');
  await expect(cards).toContainText('An expression skips the class comparison');
  await expect(cards).toContainText('$2AEE');
  const stage = panel.getByLabel('Trace milestone');
  await stage.selectOption({label:'Reposition after the diagnostic'});
  await expect(cards).toContainText('#8937287 of 8946377');
  await expect(cards).toContainText('$0C38');
  await expect(cards).toContainText('Outside recording');
  await expect(cards.getByRole('link',{name:'Link to both steps'})).toHaveCount(0);
  await panel.locator('.path-examples > summary').click();
  const inputs = panel.locator('.path-programs');
  await expect(inputs).toContainText('End of the console stream');
  await expect(inputs).toContainText('Home → 255 line feeds → 19 tabs');
  await expect(inputs).not.toContainText('row 255');
  await expect(inputs).toContainText('67,179 console bytes');
  await expect(inputs).toContainText('Final screen · 32 × 8');
  await expect(inputs).toContainText('All rows are blank');
  await expect(inputs.getByRole('link',{name:'Walkthrough'}).first()).toHaveAttribute(
    'href',/firmware\/trainer-delimiters\.md$/);
});

test('Iskra distinguishes the second Boolean and the second visit to Y(2)', async ({page}) => {
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=223F&recording=init-bool-ab&step=194892&compare=init-bool-ba&comparePc=223F&compareStep=194464#machine-code');
  await expect(cards).toContainText('supplies $00 at $0111');
  await expect(cards).toContainText('supplies $01 at $0111');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3E55&recording=read-inner&step=373589&compare=read-first&comparePc=3E55&compareStep=382092#machine-code');
  await expect(cards).toContainText('$60. This replaces input 3.');
  await expect(cards).toContainText('$50. This replaces input 2.');
  await panel.getByLabel('Trace milestone').selectOption({label:'Store Y(2)'});
  await expect(cards).toContainText('#349715 of');
  await expect(cards).toContainText('#358237 of');
  await panel.getByLabel('Trace milestone').selectOption({label:'Store Y(2) · 2'});
  await expect(cards).toContainText('#373589 of');
  await expect(cards).toContainText('#382092 of');
});

test('Iskra separates the bounded RETURN exit from completed flag counts', async ({page}) => {
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image',{index:1});
  await page.selectOption('#rom-filter','bounded');
  await page.fill('#rom-address','2DA4');
  await page.locator('#rom-address').press('Tab');
  const detail = page.locator('#rom-byte');
  const link = detail.getByRole('link',{name:/route-main-early #55389/});
  await expect(link).toContainText('additional branch exit at $2DA4');
  await link.click();
  const panel = page.locator('#lab-research');
  const decisions = panel.locator('.fw-reader .fw-decision');
  const taken = decisions.first();
  await expect(decisions).toHaveCount(2);
  await expect(taken).toContainText('Taken · W1 = 0');
  await expect(taken).toContainText('Bounded recordings only · no audit visits');
  await expect(taken).toContainText('$2DA2');
  await expect(taken).not.toContainText('Unobserved');
  await expect(decisions.last()).toContainText('Fall through · W1 = 1');
  await expect(decisions.last()).not.toContainText('Bounded recordings only');
  await expect(decisions.last()).toContainText('×');
  const journey = panel.locator('.fw-journey');
  await expect(journey.getByLabel('Instruction number')).toHaveValue('55389');
  await taken.getByRole('button',{name:'Replay route-main-early #55389'}).click();
  const cards = journey.locator('.path-cards');
  await expect(cards).toContainText('Two matching passes of 28 instructions');
  await cards.getByRole('button',{name:'Loop start #55418'}).click();
  await cards.getByRole('button',{name:'Next pass #55446'}).click();
  await expect(cards).toContainText('#55446 of 55474');
  await journey.locator('.path-examples > summary').click();
  const inputs = journey.locator('.path-programs');
  await expect(inputs).toContainText('No final ENTER or RUN was sent');
  await expect(inputs).toContainText('Console at this boundary');
  await expect(inputs).not.toContainText('Output after RUN');
  await expect(inputs.getByRole('link',{name:'Recording checks'})).toHaveAttribute(
    'href',/\/tools\/trainer_returns\.py$/);
});

test('Iskra links an open DO and a completed RETURN at the same instruction', async ({page}) => {
  const panel = page.locator('#lab-research .fw-journey');
  const cards = panel.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2DA4&bounded=route-main-early&step=55389&compare=route-main-after&comparePc=2DA4&compareStep=70064#machine-code');
  await expect(cards).toContainText('$2DAA');
  await expect(cards).toContainText('$2DA6');
  await expect(cards).toContainText('The unit marker gives zero');
  await cards.getByRole('link',{name:'Link to both steps'}).click();
  await expect(panel).toContainText('Aligned at steps #55389 and #70064');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2DA0&bounded=route-main-early&step=55414&compareBounded=route-call-early&comparePc=2DA0&compareStep=112858#machine-code');
  await expect(cards).toContainText('RAM[$0031] is $00');
  await expect(cards).toContainText('RAM[$0050] is $EB');
  await expect(page.locator('#lab-research .fw-reader')).toContainText('Operand of');
  await page.goto('/iskra-1256.html?firmware=trainer&pc=2DAF&bounded=route-call-early#machine-code');
  await expect(cards).toContainText('#112857 of 112918');
  await expect(cards).toContainText('Jump into a branch operand');
  const reader = page.locator('#lab-research .fw-reader');
  await expect(reader).toContainText('Supplied the operand');
  await expect(reader).not.toContainText('Supplied the CALL operand');
});

test('Iskra identifies a second body and a literal that requires a classified formal', async ({page}) => {
  const journey = page.locator('#lab-research .fw-journey');
  const cards = journey.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=314C&recording=unit-repeat&step=136953&compare=unit-repeat&comparePc=314C&compareStep=216896#machine-code');
  await expect(cards).toContainText('Bit six of $D1 is set');
  await expect(cards).toContainText('Bit six of $11 is clear');
  await expect(cards).toContainText('$3134');
  await expect(page.locator('#lab-research .fw-decision').filter({hasText:'Unobserved'})).toHaveCount(0);
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=2ACB&recording=unit-pair&step=321310&compare=unit-pair-zero&comparePc=2ACB&compareStep=337147#machine-code');
  await expect(cards).toContainText('The class digit is $F');
  await expect(cards).toContainText('The class digit is $2');
  await journey.locator('.path-examples > summary').click();
  const inputs = journey.locator('.path-programs');
  await expect(inputs).toContainText('!0073 ERROR');
  await expect(inputs).toContainText('0.400000E+01');
  await expect(inputs.getByRole('link',{name:'Recording checks'}).first()).toHaveAttribute(
    'href',/\/tools\/trainer_definitions\.py$/);
});

test('Iskra identifies the two overwritten Boolean elements in D-RUN', async ({page}) => {
  const panel = page.locator('#lab-research .fw-journey');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=223F&recording=stride-direct-clear-twelve&step=189743&compare=stride-formal-clear-twelve&comparePc=223F&compareStep=267959#machine-code');
  const cards = panel.locator('.path-cards');
  await expect(cards).toContainText('The expression flag now supplies $80 at $0113');
  await expect(cards).toContainText('The procedure stack address ($0FF1) now supplies $0F at $013A');
  await panel.locator('.path-examples > summary').click();
  const inputs = panel.locator('.path-programs');
  await expect(inputs.getByRole('link',{name:'Recording checks'}).first()).toHaveAttribute(
    'href',/\/tools\/trainer_lists\.py$/);
  await expect(inputs).toContainText('BOOLEAN ARRAY T');
});

test('Iskra follows strict order in both ROM sets and both ends of a П7 loop', async ({page}) => {
  const reader = page.locator('#lab-research .fw-reader');
  const journey = page.locator('#lab-research .fw-journey');
  const cards = journey.locator('.path-cards');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=033E#machine-code');
  await expect(reader).toContainText('compare sign-extended seven-bit scales');
  await reader.getByRole('button',{name:'Compare role in П7 $1165'}).click();
  await expect(reader).toContainText('return ACC = 0 on success');
  await reader.getByRole('button',{name:'Compare role in trainer $033E'}).click();
  await expect(reader).toContainText('put 0 on success or 1 on failure in B4');
  await page.goto('/iskra-1256.html?firmware=p7&pc=1ECE&recording=library-03&step=386384&compare=library-03&comparePc=1ECE&compareStep=489847#machine-code');
  await expect(cards).toContainText('Look up the target');
  await expect(cards).toContainText('Skip the target lookup');
  await journey.locator('.path-examples > summary').click();
  await expect(journey.getByRole('link',{name:'Program and inputs'}).first()).toHaveAttribute(
    'href',/\/software\/library-03\.txt$/);
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3D22&recording=order-lt-lower&step=172156&compare=order-ge-lower&comparePc=3D22&compareStep=172534#machine-code');
  await expect(cards).toContainText('Write 1 at $42 for IF');
  await expect(cards).toContainText('Write 0 at $42 for IF');
});

test('Iskra distinguishes the saved class, live class and grammar page after RECORD', async ({page}) => {
  test.setTimeout(150000);
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image', {index: 1});
  await page.locator('#rom-controller > summary').click();
  const panel = page.locator('#rom-controller');
  const play = panel.locator('#rom-pause-play');
  for (const [field, address, original, changed] of [
    ['class', '$FE0', '1700 ERROR', 'A=1.00000'],
    ['live', '$3C', '1700 ERROR', '1700 ERROR'],
    ['cursor', '$68', '0.300000E+01', '0.300000E+01'],
  ]) {
    await panel.getByLabel('Saved field').selectOption(field);
    await expect(panel.locator('#rom-pause-change')).toContainText('RAM ' + address);
    await expect(panel.locator('#rom-pause-source')).toContainText(field === 'cursor' ? 'FUNCTION F(X)' : 'C:=TRUE;B:=1');
    await expect(panel.locator('#rom-pause-resume')).toContainText(field === 'cursor' ? 'F=X+1.' : ';');
    await play.click();
    await expect(play).toBeEnabled({timeout: 30000});
    await expect(panel.locator('#rom-pause-original')).toContainText(original);
    await expect(panel.locator('#rom-pause-original')).not.toContainText('0145 ERROR');
    await expect(panel.locator('#rom-pause-sum')).toContainText(original);
    await expect(panel.locator('#rom-pause-copy')).toContainText(changed);
    for (const id of ['sum','copy'])
      await expect(panel.locator('#rom-pause-' + id)).toContainText('0145 ERROR');
  }
  await panel.getByRole('link', {name:'Step through p12-pause-cursor'}).click();
  const journey = page.locator('#lab-research .fw-journey');
  await expect(journey.locator('.path-cards')).toContainText('Defer the mismatch', {timeout:30000});
  await journey.locator('.path-examples > summary').click();
  const inputs = journey.locator('.path-programs');
  await expect(inputs).toContainText('FUNCTION F(X)');
  await expect(inputs).toContainText('F=X+1.');
  await expect(inputs.getByRole('link',{name:'Walkthrough'})).toHaveAttribute('href',/trainer-pause\.md$/);
  await journey.getByLabel('Trace milestone').selectOption({label:'Recover page five'});
  await expect(journey.locator('.path-cards')).toContainText('Pop the high byte');
  await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=3F80&recording=p12-pause-reverse&step=4211855#machine-code');
  await expect(journey.locator('.path-cards')).toContainText('Reuse 0 for B:=1', {timeout:30000});
});

test('Iskra compares the same selector change in both scientific libraries', async ({page}) => {
  const journey = page.locator('#lab-research .fw-journey');
  for (const [image, pc, left, right] of [
    ['trainer', '0083', 119761, 119899],
    ['p7', '3B39', 37486, 37640],
  ]) {
    await page.goto('/iskra-1256.html?firmware='+image+'&pc='+pc+'&recording=hyper-sh-001&step='+left+
      '&compare=hyper-th-001&comparePc='+pc+'&compareStep='+right+'#machine-code');
    await expect(journey.getByLabel('Trace program')).toHaveValue('hyper-sh-001');
    await expect(journey.getByLabel('Compare trace')).toHaveValue('hyper-th-001');
    await expect(journey.locator('.path-cards')).toContainText('Save $19 in A4');
    await expect(journey.locator('.path-cards')).toContainText('Save $1A in A4');
    await journey.locator('.path-examples > summary').click();
    await expect(journey.locator('.path-programs').getByRole('link',{name:'Walkthrough'}).first())
      .toHaveAttribute('href',/trainer-scientific\.md$/);
    await journey.getByLabel('Trace milestone').selectOption({label:'Select a continuation'});
    await expect(journey.locator('.path-cards')).toContainText('Offset $19 supplies $D1');
  }
});

test('Iskra follows the two offset changes through skipped grammar actions', async ({page}) => {
  test.setTimeout(120000);
  await page.goto('/iskra-1256.html#rom-audit');
  await page.selectOption('#rom-image', {index: 1});
  await page.locator('#rom-controller > summary').click();
  const panel = page.locator('#rom-controller');
  const play = panel.locator('#rom-pause-play');
  for (const [field, sender, after, offset, slot, result] of [
    ['finish-skip', 'END$', '$<DISPLAY>', '$9E to $9A', '$23B4', '0017 STOP'],
    ['common-skip', 'COMMON', 'A=2.', '$C6 to $C7', '$23BB', '0.200000E+01'],
  ]) {
    await panel.getByLabel('Saved field').selectOption(field);
    await expect(panel.locator('#rom-pause-change')).toContainText('RAM $69 changes from ' + offset);
    await expect(panel.locator('#rom-pause-source')).toContainText(sender);
    await expect(panel.locator('#rom-pause-resume')).toContainText(after);
    await expect(panel.locator('#rom-pause-keys')).toContainText(slot);
    await play.click();
    await expect(play).toBeEnabled({timeout:30000});
    for (const id of ['original','sum','copy']) {
      const output = panel.locator('#rom-pause-' + id);
      await expect(output).toContainText(result);
      if (id === 'original') await expect(output).not.toContainText('0145 ERROR');
      else await expect(output).toContainText('0145 ERROR');
    }
  }
  await panel.getByRole('link', {name:'Step through p12-pause-common-skip'}).click();
  const journey = page.locator('#lab-research .fw-journey');
  await journey.getByLabel('Trace milestone').selectOption({label:'Skip the clear'});
  await expect(journey.locator('.path-cards')).toContainText('Skip the clear', {timeout:30000});
  await journey.locator('.path-examples > summary').click();
  await expect(journey.locator('.path-programs').getByRole('link',{name:'Walkthrough'}))
    .toHaveAttribute('href',/trainer-skip\.md$/);
});

test('Iskra locates the two 0114 reads in adjacent columns', async ({page}) => {
  for (const [run, slot] of [['minus-overflow', '$0048'], ['bound-overflow', '$0049']]) {
    await page.goto('/iskra-1256.html?mode=trainer&firmware=trainer&pc=0059&recording=' + run + '#machine-code');
    const journey = page.locator('#lab-research .fw-journey');
    await expect(journey.locator('.path-cards')).toContainText('Read the error number', {timeout:30000});
    await expect(journey.locator('.path-cards')).toContainText('gives ' + slot);
    await journey.locator('.path-examples > summary').click();
    await expect(journey.locator('.path-programs').getByRole('link',{name:'Walkthrough'}))
      .toHaveAttribute('href',/trainer-bounds\.md$/);
  }
});
