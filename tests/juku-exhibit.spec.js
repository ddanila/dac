import {test, expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

const glyphs = readFileSync(new URL('../public/emulator/demo/glyphs.bin',import.meta.url));
const chars = ' JUKAW';
const font = Object.fromEntries([...chars].map(c=>[
  Array.from({length:14},(_,y)=>glyphs[(y+1)*128+c.charCodeAt(0)]).join(','), c
]));

// Decode guest pixels directly. The museum UI has no copy of lesson progress.
async function display(page) {
  return page.locator('#screen').evaluate((screen,font)=>{
    const ctx = screen.getContext('2d');
    function letter(x,y) {
      const pixels = ctx.getImageData(x,y,8,14).data;
      const rows = Array.from({length:14},(_,r)=>{
        let bits = 0;
        for(let i=0;i<8;i++) bits = bits*2 + Number(pixels[4*(r*8+i)+1]>180);
        return bits;
      });
      return font[rows.join(',')] ?? '?';
    }
    return [104,136,168,200].map(x=>letter(x,150)).join('').trimEnd() +
      (letter(128,180)==='W' ? '!' : '');
  },font);
}
async function boot(page) {
  await page.goto('/?machine=juku&software=lesson');
  await expect(page.locator('#power')).toBeEnabled({timeout:15000});
  await page.click('#power');
  await expect(page.locator('#status')).toHaveText('Running');
  await page.click('[data-view=typing]');
  await expect(page.locator('#screen')).toHaveAttribute('width','320');
  await expect.poll(()=>page.locator('#screen').evaluate(e=>
    e.getContext('2d').getImageData(30,222,1,1).data[1])).toBeGreaterThan(180);
}

test('direct entrance isolates reference media and supports machine changes',async({page})=>{
  const requests = [];
  page.on('request',r=>{if(/\/(media\/robotron|models\/robotron-1715m)\//.test(r.url()))requests.push(r.url());});
  await page.goto('/?machine=juku');
  await expect(page.locator('#media-label')).toContainText('JUKU1.CPM');
  await page.reload();
  await expect(page.locator('#power')).toBeEnabled();
  await expect(page.locator('#status')).toHaveText('Powered off');
  await expect(page.locator('#juku-profile')).toHaveValue('mainboard-juku');
  await expect(page.locator('#guided-activities')).toBeHidden();
  await expect(page.locator('#inspection-notes')).toBeHidden();
  expect(requests).toEqual([]);
  await page.selectOption('#machine','1');
  await expect(page.locator('#media-label')).toHaveText('DAC diagnostic ROM');
  await page.selectOption('#machine','0');
  await expect(page.locator('#media-label')).toContainText('JUKU1.CPM');
  await page.locator('#media-controls').evaluate(e=>e.open=true);
  await page.click('#demo');
  await expect(page.locator('#fidelity')).toContainText('pixel diagnostic');
  await page.click('#juku-lesson');
  await expect(page.locator('#media-label')).toContainText('classroom');
  await page.goto('/?machine=1715');
  await expect(page.locator('#machine')).toHaveValue('3',{timeout:15000});
});

test.use({hasTouch:true});
for(const input of ['host','panel','model']) test('Juku classroom via '+input,async({page})=>{
  if(input==='panel'){
    await page.setViewportSize({width:390,height:844});
    await page.route('**/juku.glb*',r=>r.abort());
  } else await page.setViewportSize({width:1350,height:950});
  await boot(page);
  if(input==='panel'){
    await expect(page.locator('#viewport')).toHaveAttribute('data-model','unavailable');
    await page.locator('#juku-keyboard-controls').evaluate(e=>e.open=true);
  }
  if(input==='model')await expect(page.locator('#viewport')).toHaveAttribute('data-model','juku');
  if(input==='host'){
    await page.locator('#screen').focus();
    await page.keyboard.down('a');
    await expect.poll(()=>display(page)).toBe('A');
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('a');
  }
  let typed='';
  for (const key of 'JUKU'){
    if(input==='host') await page.keyboard.press(key.toLowerCase());
    if(input==='panel') await page.locator('#juku-keyboard-panel').getByRole('button',{name:key,exact:true}).tap();
    if(input==='model'){
      const box = await page.locator('#viewport canvas').boundingBox();
      const [x,y]={J:[.522,.56],U:[.515,.45],K:[.562,.56]}[key];
      await page.mouse.move(box.x+box.width*x,box.y+box.height*y);
      await expect(page.locator('#hover-key')).toHaveText(key);
      await page.mouse.down();
      await page.mouse.up();
    }
    typed+=key;
    await expect.poll(()=>display(page)).toBe(typed+(typed==='JUKU'?'!':''));
  }
  await page.click('#reset');
  await expect.poll(()=>display(page)).toBe('');
  await page.click('#power');
  await expect(page.locator('#status')).toHaveText('Powered off');
  await expect(page.locator('#error')).toBeEmpty();
});

test('lesson progress survives camera changes, checkpoint restore and replay',async({page})=>{
  await boot(page);
  await page.locator('#record-controls').evaluate(e=>e.open=true);
  await page.click('#record-start');
  await expect(page.locator('#record-status')).toContainText('Recording from restart');
  await page.locator('#paste-controls').evaluate(e=>e.open=true);
  await page.fill('#paste-text','ju');
  await page.click('#paste-send');
  await expect.poll(()=>display(page)).toBe('JU');
  await expect(page.locator('#paste-status')).toHaveText('Typing complete.');
  const download=page.waitForEvent('download');
  await page.click('#record-stop');
  await page.locator('#record-file').setInputFiles(await (await download).path());
  await expect(page.locator('#record-status')).toContainText('Replay verified',{timeout:15000});
  await page.click('[data-view=under]');
  await expect.poll(()=>display(page)).toBe('JU');
  await page.locator('#checkpoint-controls').evaluate(e=>e.open=true);
  await page.fill('#checkpoint-name','Halfway');
  await page.click('#checkpoint-save');
  await expect(page.locator('#checkpoint-status')).toContainText('saved');
  await page.click('#power');
  await page.click('#checkpoint-restore');
  await expect(page.locator('#checkpoint-status')).toContainText('restored');
  await page.click('#screen-view');
  await expect.poll(()=>display(page)).toBe('JU');
  await page.keyboard.type('ku');
  await expect.poll(()=>display(page)).toBe('JUKU!');
});

// Fingerprint a fixed strip of 8 × 10 guest glyphs, excluding the blinking cursor.
async function line(page,y,width,expected) {
  await expect.poll(()=>page.locator('#screen').evaluate((screen,[y,width])=>{
    const pixels=screen.getContext('2d').getImageData(0,y,width,10).data;
    let hash=0;
    for(let i=1;i<pixels.length;i+=4)hash=(31*hash+Number(pixels[i]>180))>>>0;
    return hash;
  },[y,width]),{timeout:15000}).toBe(expected);
}

test('EKTA boots the supplied CP/Mish disk and executes guest commands',async({page})=>{
  await page.goto('/?machine=juku&software=cpm');
  await expect(page.locator('#media-label')).toContainText('CP/Mish');
  await expect(page.locator('#writable')).not.toBeChecked();
  await page.click('#power');
  await page.click('#screen-view');
  await expect(page.locator('#juku-software')).toBeDisabled();
  await line(page,80,104,277111991); // RomBios 3.43m
  await page.locator('#screen').focus();
  await page.keyboard.type('tdd');
  await line(page,60,16,1042093145); // A>
  await page.keyboard.type('dir');
  await page.keyboard.press('Enter');
  await line(page,90,56,509793029); // A: DIAG
  await page.keyboard.type('diag cpu');
  await page.keyboard.press('Enter');
  await line(page,160,72,1999465104); // CPU: PASS
});

test('Inside locates installed and empty chips on both board photographs',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/?machine=juku');
  await expect(page.locator('#power')).toBeEnabled();
  await page.click('[data-view=juku-board]');
  await expect(page.locator('#juku-chip option')).toHaveCount(107);
  await expect(page.locator('#juku-photo-status')).toBeEmpty();
  await expect(page.locator('#juku-chip')).toHaveValue('D1');
  await page.locator('#viewport').click({position:{x:588,y:145}});
  await expect(page.locator('#juku-chip')).toHaveValue('D93');
  await page.selectOption('#juku-layer','component');
  await expect(page.locator('#juku-photo')).toHaveAttribute('href',/component_grid/);
  await expect(page.locator('#juku-tile')).toHaveAttribute('href',/200358952.jpg$/);
  await page.selectOption('#juku-layer','solder');
  await expect(page.locator('#juku-tile')).toHaveAttribute('href',/200506061.jpg$/);
  await expect(page.locator('#juku-photo-status')).toBeEmpty();
  await expect(page.locator('#juku-photo')).toHaveAttribute('href',/solder_grid/);
  await expect(page.locator('#juku-chip')).toHaveValue('D93');
  await page.selectOption('#juku-chip','D60');
  await expect(page.locator('#juku-chip option:checked')).toContainText('empty');
  await page.click('[data-view=overview]');
  await expect(page.locator('#juku-board-notes')).toBeHidden();
});

test('Classroom skips historical media and CP/Mish rejects a modified disk before power-on',async({page})=>{
  const requests=[];
  await page.route('**/media/juku/**',async route=>{
    requests.push(route.request().url());
    if(route.request().url().includes('juku.img'))await route.fulfill({body:Buffer.alloc(819200)});
    else await route.continue();
  });
  await page.goto('/?machine=juku&software=lesson');
  await expect(page.locator('#power')).toBeEnabled();
  expect(requests).toEqual([]);
  await page.selectOption('#juku-software','cpm');
  await expect(page.locator('#error')).toContainText('integrity check failed');
  await expect(page.locator('#power')).toBeDisabled();
  await page.selectOption('#juku-software','lesson');
  await expect(page.locator('#power')).toBeEnabled();
});

for (const path of ['floppy','janet','plus']) test('Juku boots with the monitor visible · '+path,async({page})=>{
  if(path==='floppy') await page.setViewportSize({width:390,height:844});
  await page.goto('/?machine=juku'+(path==='plus'?'&software=plus':''));
  await expect(page.locator('#power')).toBeEnabled({timeout:15000});
  await expect(page.locator('#screen')).toBeVisible();
  await expect(page.locator('#juku-monitor')).toBeInViewport();
  await page.check('#turbo');
  await page.click('#power');
  await expect(page.locator('#screen')).toBeFocused();
  if(path==='plus'){
    await expect(page.locator('#juku-auto')).toBeVisible();
    await line(page,10,144,3802037494); // CP/M Plus 3.1 Juku
    await line(page,40,16,3666105567); // A>
  }else{
    await line(page,80,104,277111991); // RomBios 3.43m
    if(path==='floppy'){
      await page.locator('[data-boot=tdd]').tap();
      await expect(page.locator('[data-boot=tn0201]')).toBeDisabled();
      await line(page,0,112,1494647787); // 52K EKDOS 2.30
      await line(page,70,16,1042093145); // A>
    }else{
      await page.keyboard.type('tn0201');
      await line(page,0,176,1945389473); // CP/Mish 2.2 Juku NETROM
      await line(page,60,16,1042093145);
    }
  }
  await page.keyboard.type('dir');
  await page.keyboard.press('Enter');
  if(path==='plus')await line(page,60,64,2170424991); // HIST
  if(path==='janet')await line(page,90,56,509793029); // DIAG
  if(path==='floppy')await line(page,120,64,605820839); // BASIC
});
