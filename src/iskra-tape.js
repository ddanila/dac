const ZONE = 256;
const SUMS = 25;
// Kinds 1 and 2 were programs of earlier ROMs, whose codes this one cannot read.
const PROGRAM = 3;

/** The files on a tape of FAST Interactive, as docs/interactive.md describes. */
export function files(tape, glyphs) {
  const found = [];
  for (let at = 0; at + ZONE <= tape.length; at += ZONE) {
    const head = tape.subarray(at, at + ZONE);
    // A listing begins with its name as a comment and ends with a zero.
    if (head[0] === 47 && head[1] === 47 && head[2] === 32) {
      const end = tape.indexOf(0, at);
      const name = head.subarray(3, head.indexOf(10));
      found.push({
        name: Array.from(name, (b) => glyphs[b]).join(""),
        text: true,
        zone: at / ZONE,
        whole: end >= 0,
      });
      at = Math.floor((end < 0 ? tape.length : end) / ZONE) * ZONE;
      continue;
    }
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

/** The text of a listing that begins at a zone. */
export function listing(tape, zone, glyphs) {
  const codes = tape.subarray(zone * ZONE);
  return Array.from(codes.subarray(0, codes.indexOf(0)), (b) =>
    b === 10 ? "\n" : glyphs[b],
  ).join("");
}

/** Source that types the lines of LIST again. */
export function relist(listing) {
  return listing
    .split("\n")
    .filter((row) => /^ *\d+/.test(row))
    .map((row) =>
      row
        .replace(/^ *\d+ ?\*?/, "")
        .replace(/"[^"]*"|[A-Z]+/g, (part) =>
          part[0] === '"' ? part : part.toLowerCase(),
        ),
    )
    .join("\n");
}
