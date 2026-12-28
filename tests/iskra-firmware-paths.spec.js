import {test, expect} from '@playwright/test';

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
