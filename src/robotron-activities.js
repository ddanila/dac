// A bounded plain-text paper view, not an emulation of a particular printer.
export function printerPages(bytes) {
  const pages = []; let lines = [[]], row = 0, column = 0;
  const finish = () => pages.push(lines.map(line => line.join('')).join('\n'));
  const put = character => {
    const line = lines[row] ||= [];
    while (line.length < column) line.push(' ');
    line[column++] = character;
    if (column >= 256) {column=0; row++;}
  };
  for (const byte of bytes.subarray(0, 65536)) {
    if (byte === 13) column = 0;
    else if (byte === 10) {row++;lines[row] ||= [];}
    else if (byte === 12) {finish();lines=[[]];row=column=0;}
    else if (byte === 8) column = Math.max(0,column-1);
    else if (byte === 9) {const n=8-column%8;for(let i=0;i<n;i++)put(' ');}
    else if (byte >= 32 && byte < 127) put(String.fromCharCode(byte));
    else for (const character of `⟦${byte.toString(16).padStart(2,'0')}⟧`) put(character);
  }
  finish(); return pages;
}
export const activities = Object.freeze({
  info: {
    title: 'Robotron in the classroom · 1991',
    steps: `1. Power on, open Screen and wait for A>. Drive B holds a new Z80 adaptation of Ю. Соловьев’s examples from Информатика и образование, 1991 №3–4. Press Enter after each command and wait for A> again.
2. Run B:INFO VIDEO at normal speed. Watch OUTSIDE in the upper row before the two rows match. The lower row ends the reverse field before it starts.
3. Run B:INFO KEYS. When prompted, tap A without Shift. Compare the two S600 bytes with a second run holding Shift while tapping A.
4. Run B:INFO HELLO to inspect the first eight filename characters in the default file control block.
5. Run B:INFO DIR to find INFO.COM with a private disk buffer.
6. Run B:INFO STACK to return directly from seven nested calls.
7. Run B:INFO BATCH. Compare stored and replay order for two simulated command records. Neither command runs.
8. With the printer ready, run B:INFO PRINT. Export printer output to inspect the 2,000 NUL bytes before the text. The generic receiver models readiness, not printer power-up noise.`
  },
  wordstar: {title:'Practice: WordStar', steps:'1. Power on and wait for A>.\n2. Type WS DAC.TXT and press Enter.\n3. Write HELLO FROM DAC and press Enter.\n4. Press Ctrl+K, then D to save and return to the WordStar menu.\n5. Press D, wait for NAME OF FILE, enter DAC.TXT and press Enter to reopen your saved document.\n6. Export the practice disk if you want to keep it.'},
  pascal: {title:'Practice: Turbo Pascal', steps:"1. Power on and wait for A>.\n2. Type PIP and press Enter. Wait for *, then type DAC.PAS=CON: and press Enter.\n3. Type these lines, pressing Enter after each:\nprogram DAC;\nbegin writeln('HELLO FROM DAC') end.\n4. Press Ctrl+Z, wait for *, then press Enter to return to A>.\n5. Type TP and press Enter.\n6. Answer N to messages; W selects the work file.\n7. Enter DAC.PAS, then R to compile and run."},
  printer: {title:'Practice: printer', steps:'1. Power on and wait for A>.\n2. Type PIP LST:=AUTOEXC.SUB and press Enter.\n3. Open Printer output and refresh the paper preview.\n4. Export printer output for the original bytes.'},
});
