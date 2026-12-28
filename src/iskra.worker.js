import { liveClock } from "./iskra-clock.js";
let clock;
let cpu;
let game,
  flight = false;
let running = false,
  stop = false,
  reset = false;
const hex = (n) => n.toString(16).padStart(4, "0").toUpperCase();

function flushPaper() {
  const count = cpu.take_print();
  if (count) postMessage({ paper: new Uint8Array(cpu.memory.buffer, cpu.print_data(), count) });
}

function frame(done, error = "", zone, block) {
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
    game,
    serving: done && !!cpu.rally_idle(),
    polling: done && cpu.pc() === 0x1f3b,
    zone,
    block,
    position: cpu.tape_position(),
    length: cpu.tape_size(),
    error,
  });
}

self.onmessage = async ({ data }) => {
  if (data.liveControl) {
    clock?.message(data.liveControl);
    return;
  }
  if (data.interrupt === "return") {
    if (running && flight) cpu.return_key();
    return;
  }
  if (running) {
    if (data.interrupt === "reset") reset = true;
    if (data.interrupt === "stop") stop = true;
    if (reset || stop) clock?.message({});
    return;
  }
  running = true;
  try {
    if (data.module) {
      cpu = (await WebAssembly.instantiate(data.module)).exports;
      cpu._initialize();
      if (data.live) {
        clock = liveClock(cpu, frame, flushPaper);
        clock.message(data.live);
      }
      if (data.disconnected) cpu.attach_cassette(0);
      if (data.printerDisconnected) cpu.attach_printer(0);
      if (data.daro) {
        const { resetPolls, bytePolls, paperOut } = data.daro;
        cpu.printer_handshake(resetPolls, bytePolls, Number(paperOut));
      }
      game = data.game;
      cpu.rally_mode(game === "pong" ? 1 : 0);
      cpu.trainer_mode(data.trainer ? 1 : 0);
      cpu.adc_demo(data.adc ? 1 : 0);
      if (cpu.configure(data.kib)) throw Error("Invalid memory size");
      // A modern program in place of П7: its bytes, then which of them are known.
      if (data.rom) {
        const half = data.rom.length / 2;
        if (half !== 16384) throw Error("Invalid ROM");
        new Uint8Array(cpu.memory.buffer, cpu.own_rom(), half).set(data.rom.subarray(0, half));
        new Uint8Array(cpu.memory.buffer, cpu.own_valid(), half).set(data.rom.subarray(half));
        cpu.use_own_rom(1);
      }
    }
    if (data.p12) {
      const { bytePolls, rewindPolls, badFrame, lossAt, disconnectAfter,
        atBeginning, protectedMedia } = data.p12;
      if (!data.trainer || data.disconnected || !data.tape ||
          cpu.mount_p12(data.tape.length, bytePolls, rewindPolls, badFrame,
            lossAt, disconnectAfter, atBeginning, protectedMedia))
        throw Error("Invalid П12 medium");
      new Uint8Array(cpu.memory.buffer, cpu.tape_data(), data.tape.length).set(data.tape);
    } else if (data.tape) {
      if (cpu.mount(data.tape.length)) throw Error("Invalid cassette size");
      new Uint8Array(cpu.memory.buffer, cpu.tape_data(), data.tape.length).set(
        data.tape,
      );
    }
    const input = data.reset ? ["power", ...data.contacts] : data.contacts;
    let last = performance.now();
    let enterLive = !!clock;
    for (const [index, token] of input.entries()) {
      // A trainer key may request contact 4E after one 6,000-instruction
      // paced slice. The ROM polls the keyboard at its own boundaries.
      const timed = token.endsWith("@6000");
      if (token.includes("@") && (!data.trainer || !/^[0-9a-f]{2}@6000$/.test(token)))
        throw Error("Invalid trainer contact schedule");
      const [key, delay] = token.split("+");
      let code =
        key === "power" ? -1 : key === "reset" ? -2 : parseInt(key, 16);
      flight = code >= 0 && code !== 0x4e && !!cpu.rally_idle();
      cpu.pace(flight || timed ? 1 : 0);
      // Keep race redraws visible while still loading the listing at full speed.
      const delayMs = flight ? 32 : game === "bega" ? 140 : 0;
      let status = cpu.slice(code, Number(delay || 0));
      if (timed) {
        cpu.pace(0);
        if (status !== 1) throw Error("Trainer stopped before the scheduled key");
        status = cpu.slice(-4, 0);
      }
      // A program may never yield at a keyboard read after RUN.
      if (enterLive && index === input.length - 1 && (status === 0 || status === 1)) {
        await clock.run(() => reset || stop);
        // Without its program the machine gets П7 back and starts cold.
        if (data.rom) cpu.use_own_rom(0);
        status = cpu.slice(data.rom ? -1 : reset ? -2 : -4, 0);
        reset = stop = enterLive = false;
        clock = undefined;
      }
      while (status === 1) {
        frame(false);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        if (reset || stop) {
          enterLive = false;
          input.length = 0;
          flight = false;
          cpu.pace(0);
        }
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
      // Capture the wait after TAPE before another key can clear the report.
      // Regular animation frames depend on host timing and can miss it.
      if (data.captureTape && code === 0x27) {
        postMessage({
          tapeScreen: new Uint8Array(cpu.memory.buffer, cpu.cells(), 16 * 64),
          width: cpu.width(),
          height: cpu.height(),
        });
      }
      if (performance.now() - last > 32) {
        frame(false);
        last = performance.now();
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (reset || stop) {
          enterLive = false;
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
    const zone = data.inspectZone && cpu.tape_size() === 256
      ? new Uint8Array(cpu.memory.buffer, cpu.tape_data(), 256)
      : undefined;
    const block = data.p12
      ? new Uint8Array(cpu.memory.buffer, cpu.tape_data(), cpu.tape_size()).slice()
      : undefined;
    frame(true, "", zone, block);
  } catch (error) {
    postMessage({ error: error.message, done: true });
  } finally {
    clock = undefined;
    flight = running = reset = stop = false;
  }
};
