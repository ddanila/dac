const TOKEN =
  /"[^"]*"|<[A-Z]+>|0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*(?:\.[0-9]*)?(?:[eE]-?[0-9]+)?|\.[0-9]+(?:[eE]-?[0-9]+)?|[A-Za-z][A-Za-z0-9]*|[<>=!+*/-]=|\S/g;
const ALIAS = { true: "1", false: "0" };

/** Keys for program lines and commands, as in Iskra's rom/machine.py. */
export function encode(text, { words, commands, quoted, letters }) {
  const keys = [];
  const own = (table, key) => Object.hasOwn(table, key);
  for (const line of text.split("\n")) {
    const tokens =
      line
        .replace(/("[^"]*")|\/\/.*/g, (_, quote) => quote ?? "")
        .match(TOKEN) ?? [];
    let command = false;
    for (const token of tokens) {
      const low = ALIAS[token.toLowerCase()] ?? token.toLowerCase();
      if (own(commands, token)) {
        command = !["<BREAK>", "<LINE>", "?"].includes(token);
        keys.push(commands[token]);
      } else if (token.length > 1 && token[0] === '"') {
        keys.push(words['"']);
        for (const char of token.slice(1, -1)) {
          if (!own(quoted, char)) throw Error("No key types " + char);
          keys.push(quoted[char]);
        }
        keys.push(words['"']);
      } else if (own(words, low)) keys.push(words[low]);
      else if (/^[-+*/]=$/.test(token)) keys.push(words[token[0]], words["="]);
      else if (/^(?!0[xb])[\d.].*[.e]|^\.\d/.test(low))
        for (const char of low.replaceAll("_", ""))
          keys.push(
            /\d/.test(char)
              ? Number(char)
              : char === "e"
                ? letters.E
                : words[char],
          );
      else if (/^\d/.test(low))
        keys.push(
          ...String(Number(low.replaceAll("_", "")))
            .split("")
            .map(Number),
        );
      else if (/^[a-z][a-z0-9]*$/.test(low))
        for (const char of low.toUpperCase())
          keys.push(/\d/.test(char) ? Number(char) : letters[char]);
      else throw Error("No key types " + token);
    }
    if (tokens.length && !command) keys.push(words["\n"]);
  }
  return keys;
}

const KINDS = [
  ...[, "word", "byte", "integer", "fraction"],
  ...["words", "bytes", "integers", "fractions", "table", "proc"],
];
const CELL = { words: 2, bytes: 1, integers: 2, fractions: 5 };

/** Five bytes as FAST prints them: sign and exponent, then eight digits. */
export function fraction(bytes) {
  const digits = Array.from(bytes.subarray(1, 5), (byte) =>
    byte.toString(16).padStart(2, "0"),
  )
    .reverse()
    .join("");
  if (!Number(digits)) return "0";
  const exponent = ((bytes[0] & 127) ^ 64) - 64;
  let whole = digits[0],
    part = digits.slice(1);
  if (exponent >= -4 && exponent < 0)
    [whole, part] = ["0", "0".repeat(-exponent - 1) + digits];
  else if (exponent >= 0 && exponent < 8)
    [whole, part] = [digits.slice(0, exponent + 1), digits.slice(exponent + 1)];
  part = part.replace(/0+$/, "");
  return (
    (bytes[0] & 128 ? "-" : "") +
    whole +
    (part && "." + part) +
    (exponent < -4 || exponent > 7 ? "E" + exponent : "")
  );
}
const signed = (value) => (value > 32767 ? value - 65536 : value);

/** Names and values that the ROM keeps on RAM pages 1 and 2. */
export function variables(ram, letters) {
  const digits = Array.from({ length: 10 }, (_, i) => [i, i]);
  const chars = Object.fromEntries([
    ...digits,
    ...Object.entries(letters).map(([char, key]) => [key, char.toLowerCase()]),
  ]);
  const found = [];
  let slot = 0;
  for (let at = 512 + 32; ram[at] && at < 768; slot++) {
    const length = ram[at] & 15;
    const kind = KINDS[ram[at] >> 4];
    const name = Array.from(
      ram.subarray(at + 1, at + 1 + length),
      (code) => chars[code],
    ).join("");
    at += length + 1;
    if (!length || !kind || kind === "proc" || kind === "table") continue;
    const cell = 256 + slot * 2;
    const [low, high] = [ram[cell], ram[cell + 1]];
    let value = kind === "byte" ? low : low + 256 * high;
    if (kind === "integer") value = signed(value);
    if (kind === "fraction" || CELL[kind]) {
      if (!high) continue;
      const start = high * 256 + low;
      if (kind === "fraction") value = fraction(ram.subarray(start, start + 5));
      else {
        const size = low ? ram[start - 1] : 256;
        // RUN is still placing the arrays.
        if (start + size * CELL[kind] > ram.length) continue;
        value = Array.from({ length: size }, (_, i) =>
          kind === "bytes"
            ? ram[start + i]
            : kind === "fractions"
              ? fraction(ram.subarray(start + 5 * i, start + 5 * i + 5))
              : ram[start + 2 * i] + 256 * ram[start + 2 * i + 1],
        );
        if (kind === "integers") value = value.map(signed);
      }
    }
    found.push({ name, kind, value });
  }
  return found;
}
