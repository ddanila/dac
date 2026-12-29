const ZONE = 256;
const SUMS = 25;
// Kinds 1 and 2 were programs of earlier ROMs, whose codes this one cannot read.
const PROGRAM = 3;

/** The files on a tape of FAST Interactive, as docs/interactive.md describes. */
export function files(tape, glyphs) {
  const found = [];
  for (let at = 0; at + ZONE <= tape.length; at += ZONE) {
    const head = tape.subarray(at, at + ZONE);
    if (head[0] !== 70 || head[1] !== 73 || head[2] !== 1) continue;
    if (head.reduce((a, b) => a + b, 0) % 256) continue;
    const zones = Math.ceil((head[4] + 256 * head[5]) / ZONE);
    found.push({
      name: Array.from(head.subarray(9, 9 + head[8]), (b) => glyphs[b]).join(
        "",
      ),
      program: head[3] === PROGRAM,
      old: head[3] === 1 || head[3] === 2,
      zone: at / ZONE,
      whole: Array.from({ length: zones }).every((_, i) => {
        const part = tape.subarray(at + ZONE * (i + 1), at + ZONE * (i + 2));
        const sum = part.reduce((a, b) => a + b, 0) % 256;
        return part.length === ZONE && sum === head[SUMS + i];
      }),
    });
    at += zones * ZONE;
  }
  return found;
}

/** Source that types the lines of LIST again. LIST shows == as =. */
export function relist(listing) {
  return listing
    .split("\n")
    .filter((row) => /^ *\d+/.test(row))
    .map((row) => {
      let assigned = false,
        before = "";
      const [, indent, text] = row.match(/^ *\d+ ?\*?( *)(.*)$/);
      for (const part of text.match(/"[^"]*"|[<>!=]=|=|[^"=<>!]+|./g) ?? []) {
        const target =
          /^((const|word|byte|integer|fraction|table|for) +)?[a-z]\w*( *\[.*\])? *[-+*/]?$/;
        if (part !== "=") before += part[0] === '"' ? part : part.toLowerCase();
        else if (!assigned && target.test(before)) {
          assigned = true;
          before += "=";
        } else before += "==";
      }
      return indent + before;
    })
    .join("\n");
}
