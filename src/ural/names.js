// Names of operations 00–37 from the instruction card. The assembler accepts them.
// https://github.com/ddanila/ural-1/blob/main/isa/card.md
const names =
  "NOP ADD LOAD SUB DIFF MAC MUL DIV SIGN SHIFT AND OR XOR NORM STORE REG " +
  "CONST JNZ JMP KEY LOOP BEGIN SUM NOP27 MOD GROUP PRINT NOP33 FEED NOP35 NOP36 HALT";
const list = names.split(" ");
const oct = (x, n) => x.toString(8).padStart(n, "0");
export const code = (x) => oct((x >> 12) & 31, 2) + " " + oct(x & 0o7777, 4);
// Bit 18 is the minus that asks for indexing.
export const name = (x) => (x >> 17 ? "−" : "") + list[(x >> 12) & 31];
