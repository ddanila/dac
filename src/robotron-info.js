// One user-zero extent on an otherwise empty SCP3 disk. No system tracks copied.
export function infoDisk(program) {
  if (!program.length || program.length > 2048) throw Error('INFO must fit one 2 KiB block');
  const bytes = new Uint8Array(819200).fill(0xe5);
  const base = 4 * 5 * 1024;
  bytes.fill(0, base, base + 32);
  bytes.set(new TextEncoder().encode('INFO    COM'), base + 1);
  bytes[base + 15] = Math.ceil(program.length / 128);
  bytes[base + 16] = 2;
  bytes.set(program, base + 2 * 2048);
  return bytes.buffer;
}

// Tallinn centre, INFO 1988 №2 p.70. Size and text are independent clues.
// No filesystem assumptions, and no files are mounted or uploaded.
export function catalogueClues(bytes) {
  const hints = [];
  if (bytes.length === 40 * 5 * 1024)
    hints.push('200 KiB, consistent with one raw РЕБУС disk (40 × 5 × 1024, single side)');
  const latin = new TextDecoder('windows-1252').decode(bytes).replace(/[^\x20-\x7e]/g, ' ').toUpperCase();
  const cyrillic = ['koi8-r', 'ibm866'].map(encoding =>
    new TextDecoder(encoding).decode(bytes).toUpperCase());
  for (const [label, name] of [['РЕБУС','REBUS'], ['РЕФОР','REFOR'], ['БЕЙСИК','BASIC']]) {
    // Avoid treating WordStar's REFORM and REFORMAT help as the editor.
    const token = word => new RegExp(`(^|[^A-ZА-ЯЁ])${word}([^A-ZА-ЯЁ]|$)`);
    if (token(name).test(latin) || cyrillic.some(text => token(label).test(text)))
      hints.push(label+' name fragment');
  }
  return hints;
}

export function installCatalogueCheck(host) {
  const panel = document.createElement('details');
  panel.innerHTML = `<summary>Tallinn software catalogue · 1988</summary>
    <p>Page 70 lists Бейсик for SCP 5.0, the РЕФОР editor and РЕБУС with examples on two disks. Check local images for size and name clues. A match cannot establish provenance.</p>
    <label>Check disk images locally (up to 1 MiB each)<input type="file" multiple></label>
    <ul aria-live="polite"></ul>
    <a href="https://github.com/ddanila/dac/blob/main/docs/robotron/info-1991.md" target="_blank" rel="noopener">Article guide and model differences</a>`;
  const input = panel.querySelector('input'), list = panel.querySelector('ul');
  input.onchange = async () => {
    list.replaceChildren();
    input.disabled = true;
    try {
      for (const file of input.files) {
        const item = document.createElement('li');
        let result;
        try {
          result = file.size > 1048576 ? 'Skipped, over 1 MiB' :
            catalogueClues(new Uint8Array(await file.arrayBuffer())).join(' · ') || 'No size or name clues';
        } catch { result = 'Could not read this file'; }
        item.textContent = file.name+' — '+result;
        list.append(item);
      }
    } finally { input.disabled = false; }
  };
  host.append(panel);
}
