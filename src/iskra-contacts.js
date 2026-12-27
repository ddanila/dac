export function encode(text, keys) {
  const bytes = [];
  const tokens =
    text
      .toUpperCase()
      .replaceAll("\r", "")
      .match(/<[A-Z]+>|[A-Z]+|==|!=|<=|>=|[^ \t]/g) ?? [];
  for (const t of tokens) {
    const token = { TO: "UNTIL", "==": "=", "!=": "#" }[t] ?? t;
    if (Object.hasOwn(keys, token)) bytes.push(keys[token]);
    else if (/^[A-Z]+$/.test(token)) for (const c of token) bytes.push(keys[c]);
    else throw Error("Unknown key " + token);
  }
  return bytes;
}

export function listing(ram, keys) {
  const name = Object.fromEntries(Object.entries(keys).map(([k, v]) => [v, k]));
  for (const [slot, n] of dictionary(ram, keys)) name[keys[slot]] = n;
  const rows = [];
  for (let i = 1; i <= 199; i++) {
    const page = ram[3840 + i] & 15;
    if (!page) continue;
    let at = page * 256 + ram[3584 + i] + 1;
    const tokens = [];
    while (ram[at] !== 81 && tokens.length < 64) tokens.push(name[ram[at++]]);
    rows.push(i + " " + tokens.join(" ").replace(/(?<=\d) (?=\d)/g, ""));
  }
  return rows.join("\n");
}

export function dictionary(ram, keys) {
  const letters = Object.fromEntries(
    Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (c) => [keys[c], c]),
  );
  const records = [];
  for (let pos = 3328 + ram[127]; pos < 3583;) {
    const header = ram[pos++];
    let name = "";
    for (let n = 0; n <= (header & 7); n++) name += letters[ram[pos++]];
    records.push([String.fromCharCode(65 + (header >> 3)), name.toLowerCase()]);
  }
  return records.reverse();
}
