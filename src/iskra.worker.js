let cpu;
const hex = (n) => n.toString(16).padStart(4, "0").toUpperCase();

function frame(done, error = "") {
  const cells = new Uint8Array(cpu.memory.buffer, cpu.cells(), 16 * 64);
  postMessage({
    cells,
    width: cpu.width(),
    height: cpu.height(),
    x: cpu.x(),
    y: cpu.y(),
    done,
    error,
  });
}

self.onmessage = async ({ data: { module, reset, contacts } }) => {
  try {
    if (module) {
      cpu = (await WebAssembly.instantiate(module)).exports;
      cpu._initialize();
    }
    const input = reset ? ["power", ...contacts] : contacts;
    let last = performance.now();
    for (const token of input) {
      const [key, delay] = token.split("+");
      const status = cpu.advance(
        key === "power" ? -1 : parseInt(key, 16),
        Number(delay || 0),
      );
      if (status) {
        const reason =
          status === 3
            ? "Missing П7 byte " + hex(cpu.fault())
            : status === 6
              ? "Instruction limit reached"
              : "Machine stopped at " + hex(cpu.pc());
        return frame(true, reason + ". Cold restart to continue.");
      }
      if (performance.now() - last > 32) {
        frame(false);
        last = performance.now();
      }
    }
    frame(true);
  } catch (error) {
    postMessage({ error: error.message, done: true });
  }
};
