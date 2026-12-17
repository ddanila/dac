// One private Wasm instance per lab. No shared CPU state with the exhibit.
let c, memory, lines, rom, kind, symbols, timer, breaks, lastBreak;
let running = false,
  count = 0,
  lastFrame = 0,
  reason = "Ready";
const history = new Uint16Array(256);
const decoder = new TextDecoder();
const hex = (n, width = 4) => n.toString(16).padStart(width, "0").toUpperCase();
const string = (p) => decoder.decode(memory.subarray(p, memory.indexOf(0, p)));
const view = (p, n) => memory.subarray(p, p + n);
const next = (pc, n) => (pc & 0x3f00) | ((pc + n) & 255);

function instruction(pc) {
  const size = c.lab_size(pc);
  const bytes = Array.from({ length: size }, (_, i) => {
    const a = next(pc, i);
    return kind[a] ? hex(rom[a], 2) : "??";
  }).join(" ");
  const text = string(c.lab_decode(pc)),
    label = string(c.lab_manual(pc));
  return (
    hex(pc) + "  " + bytes.padEnd(5) + "  " + text.padEnd(16) + " " + label
  );
}

function frame(loaded = false) {
  lastFrame = performance.now();
  const pc = c.pc(),
    width = c.width();
  const state = new Uint32Array(memory.buffer, c.lab_state(), 32);
  const code = [];
  let at = pc;
  for (let i = 0; i < 10 && at < 16384; ++i) {
    code.push({ at, kind: kind[at], line: lines[at], text: instruction(at) });
    at = next(at, c.lab_size(at));
  }
  const trace = [];
  for (let i = Math.max(0, count - 256); i < count; i++)
    trace.push(instruction(history[i & 255]));
  postMessage({
    loaded,
    running,
    reason,
    count,
    state,
    code,
    trace,
    ram: view(c.lab_ram(), state[15]),
    rom: loaded ? rom : null,
    kind: loaded ? kind : null,
    symbols: loaded ? symbols : null,
    width,
    raster: view(c.raster(!running), width * c.height() * 12),
    paper: view(c.print_data(), c.take_print()),
  });
}

function pause(status) {
  clearTimeout(timer);
  running = false;
  reason = status;
  frame();
}

function execute(single = false) {
  let printed = false;
  for (let i = 0; i < 4000; i++) {
    const pc = c.pc();
    if (!single && breaks.has(pc) && lastBreak !== pc) {
      lastBreak = pc;
      return pause("Breakpoint at " + hex(pc));
    }
    lastBreak = null;
    const result = c.lab_step();
    if (result === 1) return pause("Waiting for a key");
    if (result >= 3 && result <= 6)
      return pause(
        [
          "Unknown ROM byte at " + hex(c.fault()),
          "Unknown opcode",
          "Empty stack",
          "Limit",
        ][result - 3],
      );
    if (result === 8) return pause("DISPATCH.38 page exceeds 3F at " + hex(pc));
    if (result === 9) return pause("Invalid packed decimal digit at " + hex(pc));
    if (result === 7) printed = true;
    history[count++ & 255] = pc;
    if (single) return pause("Stepped");
  }
  if (printed || performance.now() - lastFrame > 100) frame();
  timer = setTimeout(() => execute(), 0);
}

self.onmessage = ({ data: d }) => {
  try {
    if (d.module) {
      c = new WebAssembly.Instance(d.module).exports;
      c._initialize();
      memory = new Uint8Array(c.memory.buffer);
      lines = new Uint32Array(memory.buffer, c.lab_lines(), 16384);
      rom = view(c.lab_rom(), 16384);
      kind = view(c.lab_kind(), 16384);
    }
    if (d.action === "load") {
      clearTimeout(timer);
      running = false;
      const bytes = new TextEncoder().encode(d.source);
      if (bytes.length >= c.lab_capacity() || bytes.includes(0))
        throw Error("Source must be under 1 MiB with no NUL bytes");
      memory.set(bytes, c.lab_source());
      memory[c.lab_source() + bytes.length] = 0;
      const result = c.lab_load_mode(d.mode, d.trainer, d.wrap, d.experimental);
      if (result < 0)
        throw Error(
          "Line " + c.lab_error_line() + " · " + string(c.lab_error()),
        );
      if (result > 0)
        throw Error("Expected byte mismatch at " + hex(result - 1));
      symbols = {};
      for (let i = 0; c.lab_symbol(i); i++)
        symbols[string(c.lab_symbol(i))] = c.lab_value(i);
      count = 0;
      lastBreak = null;
      reason = "Loaded";
      return frame(true);
    }
    if (d.action === "reset") {
      c.lab_reset();
      count = 0;
      lastBreak = null;
      return pause("Reset");
    }
    if (d.action === "pause") return pause("Paused");
    if (running) return;
    if (d.action === "key" && !c.lab_key(d.key))
      throw Error("Keyboard is not armed");
    if (d.action === "step") return execute(true);
    breaks = new Set(d.breaks);
    running = true;
    reason = "Running";
    frame();
    execute();
  } catch (error) {
    clearTimeout(timer);
    running = false;
    postMessage({ error: error.message });
  }
};
