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
  try {
    await typeHistorical(page, 'DIR\n');
    await expect.poll(() => historicalScreen(page), {timeout:15000}).toMatch(/PIP\s+COM/);
    await expectHistoricalPrompt(page,15000);
  } catch (error) {
    // Separate host delivery, guest echo and disk activity in the Actions log.
    const state = await page.locator('#status, #paste-status, #keyboard-mode, #drive-state, #error')
      .evaluateAll(nodes => Object.fromEntries(nodes.map(n => [n.id, n.textContent])));
    console.error('TOS/M DIR', state, await historicalScreen(page));
    throw error;
  }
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
  await page.locator('#program').selectOption('life');
  await expect(page.locator('#credit')).toContainText('© Е. Шушарина, 1989');
  await page.locator('#program').selectOption('manual-convert');
  await page.locator('#copy-listing').click();
  await expect(draft).toHaveValue(/^; © /);
  await expect(page.locator('#numbered')).not.toBeChecked();
  await run.click();
  await expect(screen).toContainText('12.340000-56.780000');
});

test('Iskra identifies restored sessions and runs their reviewed examples', async ({page}) => {
  await page.goto('/iskra-1256.html');
  const program = page.locator('#program');
  for (const [id, source, note, result] of [
    ['workbook-error', /djvu.online/, 'А20', /12\.570[\s\S]*0\.056[\s\S]*0\.45/],
    ['workbook-fit', /djvu.online/, '−0.0008', /-0\.0025.*0\.5144/],
    ['crane', /mpss-1985-04/, 'three-speed motor drive', /OШИБKA 43/],
    ['izluchatel', /captures\/izluchatel/, 'All 197 lines', /6\.632328330E-13/],
    ['search-1', /iskra1251\.md/, 'example on p. 10', /3\s+3\s+3[\s\S]*4\s+3/],
    ['search-2', /iskra1251\.md/, 'example on p. 10', /3\s+2[\s\S]*4\s+4/],
    ['search-3', /iskra1251\.md/, 'names are invented', /1\s+1\s+3\s+2/],
    ['vocabulary', /VTP\/1990/, 'All 171 statements', /APPLICATION/],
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
  const slide = page.getByRole('switch',{name:'Trainer firmware (Т/В switch)'});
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
  await expect(panel).toContainText(/[1-9]\d* museum sessions/);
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
    if (code === '33') await expect(opcodes).toContainText('3318 · Speculative path only');
    if (code === '2a') await expect(lab).toContainText('W2 flip → 2E');
    if (code === '3e') await expect(lab).toContainText('300, 264, 228, 192, 156, 120, 84, 48');
    await expect(opcodes.locator('pre')).toContainText('capture');
    await expect(opcodes.locator('.handling')).toContainText(['33','37','38','39','3d','3e'].includes(code) ? 'runs by default' : 'stops on this byte');
    await expect(opcodes.locator('pre')).toContainText(['2a','2b','32','34','3a','3c'].includes(code) ? 'unresolved bus' : 'retire');
  }
  await expect(opcodes).toContainText('did not return within 96');
  const library = panel.locator('#circuit-library');
  await expect(library).toContainText(/([1-9]\d*) of \1 sessions matched across [\d,]+ instructions/);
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
  await expect(panel).toContainText(/([1-9]\d*) of \1 sessions matched/);
  await expect(panel.locator('.tc-links a')).toHaveAttribute('href',/pc=3A9D/);
  await page.locator('#configuration').selectOption('standard');
  await expect(panel).toBeHidden();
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

test('Ural visitor tape boots and prints 13/16', async ({page}) => {
  await page.goto('/ural-1.html');
  await page.locator('#start').click();
  await expect(page.locator('#status')).toContainText('Halt', {timeout: 15000});
  await expect(page.locator('#paper')).toHaveText('320000000000');
  await expect(page.locator('#error')).toBeEmpty();
});
