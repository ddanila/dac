let cpu;
let running = false,
  stop = false,
  reset = false;
const hex = (n) => n.toString(16).padStart(4, "0").toUpperCase();

function frame(done, error = "") {
  const cells = new Uint8Array(cpu.memory.buffer, cpu.cells(), 16 * 64);
  const raster = new Uint8Array(
    cpu.memory.buffer,
    cpu.raster(done && !error ? 1 : 0),
    cpu.width() * cpu.height() * 12,
  );
  const count = cpu.take_print();
  postMessage({
    paper: count
      ? new Uint8Array(cpu.memory.buffer, cpu.print_data(), count)
      : null,
    cells,
    raster,
    width: cpu.width(),
    height: cpu.height(),
    x: cpu.x(),
    y: cpu.y(),
    done,
    polling: done && cpu.pc() === 0x1f3b,
    position: cpu.tape_position(),
    length: cpu.tape_size(),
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
      cpu.trainer_mode(data.trainer ? 1 : 0);
      cpu.adc_demo(data.adc ? 1 : 0);
      if (cpu.configure(data.kib)) throw Error("Invalid memory size");
    }
    if (data.tape) {
      if (cpu.mount(data.tape.length)) throw Error("Invalid cassette size");
      new Uint8Array(cpu.memory.buffer, cpu.tape_data(), data.tape.length).set(
        data.tape,
      );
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
    if (data.save) {
      const bytes = new Uint8Array(
        cpu.memory.buffer,
        cpu.tape_data(),
        cpu.tape_size(),
      );
      if (bytes.length < 512 || bytes[0] !== 1 || bytes.at(-256) !== 0x1c)
        return frame(true, "No complete program to save.");
      postMessage({ download: bytes });
    }
    frame(true);
  } catch (error) {
    postMessage({ error: error.message, done: true });
  } finally {
    running = reset = stop = false;
  }
};
