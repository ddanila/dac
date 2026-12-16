let cpu;
let running = false,
  stop = false,
  reset = false;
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

self.onmessage = async ({ data }) => {
  if (running) {
    if (data.interrupt === "reset") reset = true;
    if (data.interrupt === "stop") stop = true;
    return;
  }
  running = true;
  try {
    if (data.module) {
      cpu = (await WebAssembly.instantiate(data.module)).exports;
      cpu._initialize();
    }
    const input = data.reset ? ["power", ...data.contacts] : data.contacts;
    let last = performance.now();
    for (const token of input) {
      const [key, delay] = token.split("+");
      let code =
        key === "power" ? -1 : key === "reset" ? -2 : parseInt(key, 16);
      let status = cpu.slice(code, Number(delay || 0));
      while (status === 1) {
        frame(false);
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (reset || stop) input.length = 0;
        status = cpu.slice(reset ? -2 : stop ? -4 : -3, 0);
        stop = reset = false;
      }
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
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (reset || stop) {
          input.length = 0;
          const result = cpu.advance(reset ? -2 : 0x4e, 0);
          if (result) throw Error("Interrupt stopped at " + hex(cpu.pc()));
          break;
        }
      }
    }
    frame(true);
  } catch (error) {
    postMessage({ error: error.message, done: true });
  } finally {
    running = reset = stop = false;
  }
};
