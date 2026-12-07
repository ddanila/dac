import {test, expect} from '@playwright/test';

// Find the largest connected patch of gold below the HUD: Kolobok's body.
// This checks actual guest VGA output, without a frozen screenshot baseline.
async function hero(page) {
  return page.locator('#display canvas').evaluate(screen => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 200;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(screen, 0, 0, 320, 200);
    const pixels = ctx.getImageData(0, 0, 320, 200).data;
    const seen = new Set();
    let best = null;
    for (let y=100;y<180;y++) for(let x=0;x<320;x++) {
      const origin = y*320+x;
      if(seen.has(origin)) continue;
      const stack=[origin];let count=0,sx=0,sy=0;
      while(stack.length) {
        const p=stack.pop(), px=p%320, py=Math.floor(p/320), i=p*4;
        if(px<0||px>=320||py<80||py>=180||seen.has(p)) continue;
        seen.add(p);
        if(pixels[i]<220||pixels[i+1]<130||pixels[i+1]>225||pixels[i+2]>100) continue;
        count++;sx+=px;sy+=py;
        if(px>0)stack.push(p-1);if(px<319)stack.push(p+1);
        stack.push(p-320,p+320);
      }
      if(count>30&&(!best||count>best.count)) best={count,x:sx/count,y:sy/count};
    }
    return best;
  });
}

test('open DOS boots Kolobok; keyboard, touch, pause and restart work', async ({page}) => {
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/kolobok.html');
  await page.getByRole('button',{name:'Play Kolobok',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Game running', {timeout:30000});
  const display=page.locator('#display');
  await display.press('Enter');
  // The intro accepts Escape, then Enter dismisses the mission card.
  await page.waitForTimeout(600);
  await display.press('Escape');
  await page.waitForTimeout(600);
  await display.press('Enter');
  await expect.poll(()=>hero(page)).not.toBeNull();
  const before=await hero(page);
  await display.focus();
  await page.keyboard.down('ArrowRight');
  await expect.poll(async()=> (await hero(page))?.x ?? 0).toBeGreaterThan(before.x+8);
  await page.keyboard.up('ArrowRight');
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText('Paused');
  await page.waitForTimeout(100);
  const frozen=await hero(page);
  await page.waitForTimeout(200);
  expect(await hero(page)).toEqual(frozen);
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  const right=page.getByRole('button',{name:'Roll right',exact:true});
  const x=(await hero(page)).x;
  await right.scrollIntoViewIfNeeded();
  const box=await right.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await expect.poll(async()=> (await hero(page))?.x ?? 0).toBeGreaterThan(x+8);
  await page.mouse.up();
  await page.getByRole('button',{name:'Restart',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Game running',{timeout:30000});
  await expect(display).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(display).not.toBeFocused();
  expect(errors).toEqual([]);
});

test('failed disk download can be retried', async ({page}) => {
  await page.route('**/kolobok/kolobok.img',route=>route.fulfill({status:404,body:'unavailable'}));
  await page.goto('/kolobok.html');
  await page.getByRole('button',{name:'Play Kolobok',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Could not load');
  await expect(page.getByRole('button',{name:'Try again'})).toBeEnabled();
  await page.unroute('**/kolobok/kolobok.img');
  await page.getByRole('button',{name:'Try again'}).click();
  await expect(page.getByRole('status')).toContainText('Game running',{timeout:30000});
});

test('live AdLib music sounds, mutes, changes volume, pauses and restarts', async ({page}) => {
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  // Meter the actual AudioWorklet output after the music gain control.
  // No prerecorded soundtrack or fake emulator is involved.
  await page.addInitScript(() => {
    const Native = window.AudioWorkletNode;
    window.AudioWorkletNode = new Proxy(Native, {
      construct(Target, args) {
        const node = new Target(...args);
        if (args[1] === 'v86-opl3') {
          const connect = node.connect.bind(node);
          node.connect = destination => {
            const result = connect(destination);
            const analyser = args[0].createAnalyser();
            destination.connect(analyser);
            window.oplMeter = {analyser, context:args[0]};
            return result;
          };
        }
        return node;
      },
    });
  });
  const rms = () => page.evaluate(() => {
    const data=new Float32Array(2048);
    window.oplMeter.analyser.getFloatTimeDomainData(data);
    return Math.sqrt(data.reduce((sum,value)=>sum+value*value,0)/data.length);
  });
  await page.goto('/kolobok.html');
  await page.getByRole('button',{name:'Play Kolobok',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Game running',{timeout:30000});
  await expect.poll(rms).toBeGreaterThan(0.005);
  // The title score has held notes but no rests. Check a phrase, not just its
  // first attack: lost retriggers used to pass the startup sound assertion.
  const longestGap = await page.evaluate(async () => {
    const data = new Float32Array(2048);
    const end = performance.now() + 12000;
    let quietSince = null, longest = 0;
    while (performance.now() < end) {
      oplMeter.analyser.getFloatTimeDomainData(data);
      const level = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
      const now = performance.now();
      if (level < 0.001) {
        quietSince ??= now;
        longest = Math.max(longest, now - quietSince);
      } else quietSince = null;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    return longest;
  });
  expect(longestGap, 'title music must not fade into gaps between notes').toBeLessThan(100);
  await page.locator('#display').press('KeyM');
  await expect.poll(rms).toBeLessThan(0.001);
  await page.getByRole('button',{name:'Music (M)',exact:true}).click();
  await expect.poll(rms).toBeGreaterThan(0.005);
  await page.getByRole('slider',{name:'Music volume'}).focus();
  await page.keyboard.press('Home');
  await expect.poll(rms).toBe(0);
  await page.keyboard.press('End');
  await expect.poll(rms).toBeGreaterThan(0.005);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>oplMeter.context.state)).toBe('suspended');
  const time=await page.evaluate(()=>oplMeter.context.currentTime);
  await page.waitForTimeout(150);
  expect(await page.evaluate(()=>oplMeter.context.currentTime)).toBe(time);
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>oplMeter.context.state)).toBe('running');
  await page.getByRole('button',{name:'Restart',exact:true}).click();
  await expect.poll(rms).toBe(0); // reboot clears the previous voices
  await expect(page.getByRole('status')).toContainText('Game running',{timeout:30000});
  await expect.poll(rms).toBeGreaterThan(0.005);
  expect(errors).toEqual([]);
});

test('DOS prompt accepts the full alphabet, numbers and shifted typing', async ({page}) => {
  await page.goto('/kolobok.html');
  await page.getByRole('button',{name:'Play Kolobok',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Game running', {timeout:30000});
  const display = page.locator('#display');
  await display.press('Escape');
  await expect(display).toContainText('Type KOLOBOK to play again.', {timeout:10000});
  await display.focus();
  // press sends physical key events; insertText would bypass our scancode map.
  for (const letter of 'echo abcdefghijklmnopqrstuvwxyz 0123456789') {
    await page.keyboard.press(letter === ' ' ? 'Space' : letter, {delay:30});
  }
  await page.keyboard.press('Enter');
  await expect(display).toContainText('abcdefghijklmnopqrstuvwxyz 0123456789');
  for (const code of ['KeyE','KeyC','KeyH','KeyO','Space','Shift+KeyY','Shift+Semicolon','Slash','Period']) {
    await page.keyboard.press(code, {delay:30});
  }
  await page.keyboard.press('Enter');
  await expect(display).toContainText('Y:/.');
});
