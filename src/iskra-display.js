// БОСГИ 1024. The processor manual specifies 5×7 dots. Hand-drawn
// approximation, one base-32 digit per horizontal row, high bit on the left.
const patterns = {
  " ": "0000000",
  "♦": "04eve40",
  "!": "4444404",
  '"': "aaa0000",
  "#": "aavaava",
  $: "4fke5u4",
  "%": "op248j3",
  "&": "ciicijl",
  "'": "4480000",
  "(": "2488842",
  ")": "8422248",
  "*": "0a4v4a0",
  "+": "004v400",
  ",": "0000048",
  "-": "000v000",
  ".": "0000004",
  "/": "11248gg",
  0: "ehjlphe",
  1: "4c4444e",
  2: "eh1248v",
  3: "v1241he",
  4: "26aiv22",
  5: "vgu11he",
  6: "68guhhe",
  7: "v124888",
  8: "ehhehhe",
  9: "ehhf12c",
  ":": "0040040",
  ";": "0040048",
  "<": "1248421",
  "=": "00v0v00",
  ">": "g84248g",
  "?": "eh12404",
  "@": "ehllnge",
  A: "4ahhvhh",
  B: "uhhuhhu",
  C: "ehggghe",
  D: "sihhhis",
  E: "vgguggv",
  F: "vgguggg",
  G: "ehgnhhf",
  H: "hhhvhhh",
  I: "e44444e",
  J: "72222ic",
  K: "hikskih",
  L: "ggggggv",
  M: "hrllhhh",
  N: "hppljjh",
  O: "ehhhhhe",
  P: "uhhuggg",
  Q: "ehhhlih",
  R: "uhhukih",
  S: "ehge1he",
  T: "v444444",
  U: "hhhhhhe",
  V: "hhhhha4",
  W: "hhhllla",
  X: "hha4ahh",
  Y: "hha4444",
  Z: "v1248gv",
  "[": "e88888e",
  "]": "e22222e",
  "\\": "gg84211",
  "^": "4ah0000",
  _: "000000v",
  Б: "vgguhhu",
  Г: "vgggggg",
  Д: "6aaaivh",
  Ж: "lllelll",
  З: "eh161he",
  И: "hhjlphh",
  Й: "a4hjlph",
  Л: "799999h",
  П: "vhhhhhh",
  У: "hhha48g",
  Ф: "4ellle4",
  Ц: "iiiiiu1",
  Ч: "hhhhf11",
  Ш: "llllllv",
  Щ: "lllllv1",
  Ы: "hhhtllt",
  Ь: "ggguhhu",
  Э: "eh171he",
  Ю: "ijjrjji",
  Я: "fhhf59h",
};
const rows = new Map(
  Object.entries(patterns).map(([key, bits]) => [
    key,
    Array.from(bits, (b) => parseInt(b, 32)),
  ]),
);

export function draw(canvas, text, cols, x, y, cursor) {
  const scale = 64 / cols;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(3 * scale, 3 * scale);
  ctx.fillStyle = "#cef7cb";
  for (let r = 0; r < text.length; r++) {
    for (let c = 0; c < cols; c++) {
      const glyph = rows.get(text[r][c]?.toUpperCase()) || rows.get("?");
      glyph.forEach((bits, j) => {
        for (let i = 0; i < 5; i++)
          if (bits & (16 >> i))
            ctx.fillRect(6 * c + i, 12 * r + j + 2, 0.94, 0.88);
      });
    }
  }
  if (cursor && x < cols) ctx.fillRect(6 * x, 12 * y + 10, 5, 0.9);
  ctx.restore();
}
