// One cold, isolated machine for a keyboard-only recording. Each instruction
// is a word count followed by the fields shared with the native recorder.
export const maxSteps = 500_000;
export const maxWords = 8_000_000;
export class TraceMismatch extends Error {}

export function generateTrace(module, { image, keys, replay }) {
  const { ramKiB, steps, words } = replay;
  if (!Number.isInteger(steps) || steps < 1 || steps > maxSteps ||
      !Number.isInteger(words) || words < steps * 8 || words > maxWords)
    throw Error("Invalid trace size");
  const cpu = new WebAssembly.Instance(module).exports;
  cpu._initialize();
  const address = cpu.start(Number(image === "trainer"), ramKiB);
  if (!address) throw Error("Unsupported replay configuration");
  const output = new Uint32Array(words);
  let offset = 0, retired = 0, key = 0;
  for (;;) {
    const count = cpu.batch();
    if (count < 0 || count > words - offset) throw new TraceMismatch("Unexpected CPU stop or length");
    if (count === 0) {
      if (key === keys.length) break;
      const [step, code] = keys[key++];
      if (step !== retired || !Number.isInteger(code) || cpu.contact(code) !== 0)
        throw new TraceMismatch("Different contact boundary");
      continue;
    }
    const block = new Uint32Array(cpu.memory.buffer, address, count);
    output.set(block, offset);
    offset += count;
    for (let i = 0; i < count; i += block[i] + 1) ++retired;
  }
  if (offset !== words || retired !== steps) throw new TraceMismatch("Different final wait");
  return output;
}

export function traceRows(words, count) {
  const rows = new Array(count);
  let i = 0;
  for (let n = 0; n < count; ++n) {
    const size = words[i++];
    if (size < 7 || i + size > words.length) throw Error("Invalid instruction row");
    const row = new Array(size);
    for (let j = 0; j < size; ++j) row[j] = words[i++];
    rows[n] = row;
  }
  if (i !== words.length) throw Error("Unexpected trace length");
  return rows;
}
