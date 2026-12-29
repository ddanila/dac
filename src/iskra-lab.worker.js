// One private Wasm instance per lab. No shared CPU state with the exhibit.
import {
  disassemble,
  formatted,
  project,
  wasm,
  stage,
} from "./iskra-toolchain.js";
const profiles = import.meta.env.VITE_ISKRA_STOCK;
let listing, isa, catalog, analysis;
let c, memory, lines, rom, kind, symbols, timer, breaks, lastBreak;
let running = false,
  count = 0,
  lastFrame = 0,
  reason = "Ready";
let linked, ticks, depth, stepping, stack, live, kernel;
// Retain private snapshots and the retired PCs between them. A key press
// creates an extra boundary so replay never needs to synthesize a contact.
let checkpoints, retained, profile, printedBytes, slots;
function remember() {
  const size = c.lab_snapshot_size();
  const state = view(c.lab_snapshot(), size).slice();
  const tape = view(c.tape_data(), c.tape_size()).slice();
  const entry = {
    state,
    tape,
    count,
    ticks,
    depth,
    kernel,
    live: new Set(live),
    stack: stack.map(({ pc, live }) => ({ pc, live: new Set(live) })),
    trace: history.slice(),
    paper: Uint8Array.from(printedBytes),
    pcs: new Uint16Array(1024),
    profile: profile.slice(0, slots.size * 3),
  };
  entry.bytes =
    size +
    tape.length +
    entry.paper.length +
    entry.profile.byteLength +
    4096 +
    8192 * (1 + depth);
  checkpoints.push(entry);
  retained += entry.bytes;
  while (retained > 32 * 1024 * 1024 && checkpoints.length > 1)
    retained -= checkpoints.shift().bytes;
}

function reverse(mode, target) {
  const here = linked.debug.pcs[c.pc()]?.statement;
  let found = false;
  for (let k = checkpoints.length - 1; k >= 0 && !found; k--) {
    const s = checkpoints[k];
    const end = Math.min(count, checkpoints[k + 1]?.count ?? count);
    for (let i = end - 1; i >= s.count; i--) {
      const pc = s.pcs[i - s.count],
        loc = linked.debug.pcs[pc];
      if (
        mode === "back" ||
        (mode === "seek" && i === target) ||
        (mode === "previous" &&
          loc?.line &&
          !loc.generated &&
          loc.statement !== here) ||
        (mode === "rewind" && breaks.has(pc))
      ) {
        target = i;
        found = true;
        break;
      }
    }
  }
  if (!found) return pause("No earlier match in history");
  while (checkpoints.at(-1).count > target) retained -= checkpoints.pop().bytes;
  const s = checkpoints.at(-1);
  view(c.lab_snapshot(), s.state.length).set(s.state);
  view(c.tape_data(), s.tape.length).set(s.tape);
  c.lab_restore();
  count = s.count;
  ticks = s.ticks;
  depth = s.depth;
  kernel = s.kernel;
  live = new Set(s.live);
  stack = s.stack.map(({ pc, live }) => ({ pc, live: new Set(live) }));
  history.set(s.trace);
  profile.fill(0);
  profile.set(s.profile);
  printedBytes = Array.from(s.paper);
  lastBreak = stepping = null;
  while (count < target) {
    const pc = c.pc(),
      acc = new Uint32Array(c.memory.buffer, c.lab_state(), 32)[1];
    if (pc !== s.pcs[count - s.count])
      throw Error("Replay diverged at " + hex(pc));
    const op = opcode(pc),
      result = c.lab_step();
    if (![0, 2, 7].includes(result))
      throw Error("Replay stopped at " + hex(pc));
    retire(pc, acc, op);
    history[count++ & 255] = pc;
  }
  pause("Reversed");
}

function opcode(pc) {
  return linked.debug.target === "unharvard" ? c.lab_byte(pc) : rom[pc];
}

function costs() {
  const rows = [];
  for (const [pc, i] of slots) {
    if (!profile[i]) continue;
    const loc = linked.debug.pcs[pc];
    rows.push({
      pc,
      procedure: loc?.proc || "boot",
      file: loc?.file || "loader",
      line: loc?.line || 0,
      instructions: profile[i],
      ticks: profile[i + 1],
      inclusive: profile[i + 2],
    });
  }
  return rows.sort((a, b) => b.ticks - a.ticks);
}

function initializeDebug() {
  retained = 0;
  checkpoints = [];
  printedBytes = [];
  profile = new Float64Array(3 * 16384);
  slots = new Map();
  ticks = depth = 0;
  stack = [];
  live = new Set();
  stepping = null;
  kernel = false;
  if (!linked) return;
  if (linked.debug.target === "unharvard") {
    const { tape, loader } = linked.debug;
    view(c.lab_monitor(), loader.length).set(loader);
    if (linked.boot) view(c.tape_data(), tape.length).set(tape);
    if (!c.lab_unharvard(tape.length - 256, +linked.boot))
      throw Error("Invalid UnHarvard program");
  }
  // A program from FAST Interactive brings the tape of its drive.
  if (linked.cassette) {
    c.mount(linked.cassette.length);
    view(c.tape_data(), linked.cassette.length).set(linked.cassette);
  }
  const ram = view(c.lab_ram(), linked.debug.kib * 1024);
  for (const [a, v] of Object.entries(linked.debug.initial)) {
    ram[+a] = v;
    live.add(+a);
  }
}
function retire(pc, acc, op) {
  const { debug } = linked;
  const n = c.take_print();
  if (n) {
    printedBytes.push(...view(c.print_data(), n));
    if (printedBytes.length > 65536)
      printedBytes.splice(0, printedBytes.length - 65536);
  }

  const state = new Uint32Array(c.memory.buffer, c.lab_state(), 32);
  if (!kernel && pc === symbols.FN_MAIN) {
    ticks = 0;
    kernel = true;
  }
  const elapsed = linked.ticks[op * 16 + (acc & 7) * 2 + state[2]];
  ticks += elapsed;
  if (!slots.has(pc)) slots.set(pc, slots.size * 3);
  const i = slots.get(pc);
  profile[i]++;
  profile[i + 1] += elapsed;
  profile[i + 2] += elapsed;
  for (const caller of stack) profile[slots.get(caller.pc) + 2] += elapsed;
  if (op < 32) {
    stack.push({ pc, live });
    depth++;
    const frame = debug.frames[debug.pcs[c.pc()]?.proc];
    live = new Set(frame?.args.flatMap(([, v]) => v.map((x) => debug.ram[x])));
  } else if (op === 59 && depth) {
    depth--;
    live = stack.pop().live;
    for (const x of debug.frames[debug.pcs[pc]?.proc]?.result || [])
      live.add(debug.ram[x]);
  } else if (op === 37 || op >= 192 || (op >= 88 && op < 96))
    live.add(state[6]);
}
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
    if (linked?.debug.target === "unharvard")
      return c.lab_present(a) ? hex(opcode(a), 2) : "??";
    return kind[a] ? hex(rom[a], 2) : "??";
  }).join(" ");
  const text =
      (linked?.debug.target === "unharvard" ? null : listing.decoded[pc]) ||
      string(c.lab_decode(pc)),
    label = string(c.lab_manual(pc));
  return (
    hex(pc) +
    "  " +
    bytes.padEnd(5) +
    "  " +
    text.padEnd(16) +
    " " +
    label +
    (listing.labels[pc] ? "  · " + listing.labels[pc] : "")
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
    code.push({
      at,
      kind: linked?.debug.target === "unharvard" ? c.lab_present(at) : kind[at],
      line: lines[at],
      text: instruction(at),
    });
    at = next(at, c.lab_size(at));
  }
  const trace = [];
  for (let i = Math.max(0, count - 256); i < count; i++)
    trace.push(instruction(history[i & 255]));
  postMessage({
    loaded,
    earliest: checkpoints?.[0]?.count ?? 0,
    profile: linked && !running ? costs() : null,
    fast: linked && { ticks, stack: stack.map((x) => x.pc), live: [...live] },
    running,
    reason,
    count,
    state,
    code,
    trace,
    ram: view(c.lab_ram(), state[15]),
    ...(linked?.debug.target === "unharvard"
      ? {
          program: view(c.lab_program(), linked.link.capacity),
          initialized: view(c.lab_program_valid(), linked.link.capacity),
          origin: linked.debug.origin,
        }
      : {}),
    rom: loaded ? rom : null,
    kind: loaded ? kind : null,
    metadata: loaded ? analysis : null,
    symbols: loaded ? symbols : null,
    width,
    raster: view(c.raster(!running), width * c.height() * 12),
    paper: linked
      ? Uint8Array.from(printedBytes)
      : view(c.print_data(), c.take_print()),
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
  for (let i = 0; i < (linked ? 32000 : 4000); i++) {
    const pc = c.pc();
    if (linked) {
      const debug = linked.debug;
      if (pc === debug.rejected) return pause("Cassette rejected");
      if (pc === debug.done) return pause("Completed");
      if (pc === debug.rangeTrap) return pause("Range error");
      if (pc === debug.sqrtTrap) return pause("Negative square root");
      if (pc === debug.trap) return pause("Division by zero");
      const loc = debug.pcs[pc];
      if (
        stepping &&
        count > stepping.count &&
        loc &&
        !loc.generated &&
        loc.line
      ) {
        const moved =
          loc.statement !== stepping.statement ||
          pc <= stepping.pc ||
          depth !== stepping.depth;
        const stop =
          stepping.mode === "out"
            ? depth < stepping.depth
            : moved && (stepping.mode === "into" || depth <= stepping.depth);
        if (stop) {
          stepping = null;
          return pause("Source step");
        }
      }
    }
    if (!single && !stepping && breaks.has(pc) && lastBreak !== pc) {
      lastBreak = pc;
      return pause("Breakpoint at " + hex(pc));
    }
    lastBreak = null;
    const acc =
      linked && new Uint32Array(c.memory.buffer, c.lab_state(), 32)[1];
    if (
      linked &&
      (!checkpoints.length || count - checkpoints.at(-1).count >= 1024)
    )
      remember();
    const op = linked && opcode(pc);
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
    if (result === 9)
      return pause("Invalid packed decimal digit at " + hex(pc));
    if (result === 7) printed = true;
    if (linked) {
      checkpoints.at(-1).pcs[count - checkpoints.at(-1).count] = pc;
      retire(pc, acc, op);
    }
    history[count++ & 255] = pc;
    if (single) return pause("Stepped");
  }
  if (printed || performance.now() - lastFrame > 100) frame();
  timer = setTimeout(() => execute(), 0);
}

self.onmessage = ({ data: d }) => {
  try {
    if (d.module) {
      isa = d.isa;
      catalog = d.catalog;
      c = new WebAssembly.Instance(d.module).exports;
      c._initialize();
      memory = new Uint8Array(c.memory.buffer);
      lines = new Uint32Array(memory.buffer, c.lab_lines(), 16384);
      rom = view(c.lab_rom(), 16384);
      kind = view(c.lab_kind(), 16384);
      if (d.action === "init") return;
    }
    if (d.action === "disassemble") {
      postMessage({ listing: listing.source });
      return;
    }
    if (["load", "format", "lint"].includes(d.action)) {
      const options = {
        ...d,
        instructions: ["CALL", ...isa.map((i) => i.name)],
        overlay: d.mode === 2,
        base:
          d.mode === 2
            ? {
                bytes: view(c.lab_base(d.trainer), 16384),
                kind: d.trainer
                  ? new Uint8Array(16384).fill(1)
                  : view(c.lab_base_kind(), 16384),
              }
            : undefined,
        lint: true,
        multiple: true,
      };
      const read = (name) =>
        Object.hasOwn(d.files, name) ? d.files[name] : undefined;
      const run = d.action === "format" ? formatted : project;
      const result = d.build
        ? wasm(c, d.build.source)
        : d.mode === 1
          ? { source: "", rows: [], defs: [], issues: [], xref: {} }
          : run(
              "main.asm",
              read,
              (text) => wasm(c, text, options),
              options,
              d.file,
            );
      if (d.build) {
        if (result.error) throw Error(result.error);
        if (
          result.bytes.some(
            (b, i) =>
              b !== d.build.bytes[i] || result.kind[i] !== d.build.kind[i],
          )
        )
          throw Error("Linked image differs from the lab assembler");
        result.source = d.build.source;
        result.issues = [];
        result.xref = {};
        result.rows = result.source
          .split("\n")
          .map((text, i) => ({ text, file: "generated.asm", line: i + 1 }));
      }
      const failure = result.issues.find((i) => i.severity === "error");
      if (d.action !== "load" || failure) {
        postMessage({
          analysis: true,
          id: d.id,
          action: d.action,
          file: d.file,
          formatted: result.formatted,
          issues: result.issues,
          defs: result.defs,
          xref: result.xref,
        });
        return;
      }
      stage(c, result.source);
      c.configure(d.build?.debug.kib || 4);
      const loaded = c.lab_load_mode(d.mode, d.trainer, d.wrap, d.experimental);
      if (loaded < 0)
        throw Error(
          "Line " + c.lab_error_line() + " · " + string(c.lab_error()),
        );
      if (loaded > 0)
        throw Error("Expected byte mismatch at " + hex(loaded - 1));
      linked = d.build;
      initializeDebug();
      const image = d.trainer ? "trainer" : "p7";
      const names = new Set(result.defs.map((x) => x.name.toUpperCase()));
      const defs = d.mode
        ? [
            ...result.defs,
            ...catalog[image].filter(
              (s) =>
                !names.has(s.name.toUpperCase()) && !result.lines?.[s.value],
            ),
          ]
        : result.defs;
      listing = disassemble(rom, kind, isa, {
        defs,
        experimental: d.experimental,
        rows: result.rows,
        lines: result.lines,
        starts: d.mode ? undefined : result.starts,
        ...(d.mode === 1 ? profiles[image] : {}),
      });
      symbols = Object.fromEntries(
        defs
          .filter((s) => s.type === "label")
          .map((s) => [s.name.toUpperCase(), s.value]),
      );
      const xref = result.xref;
      for (const s of defs)
        if (s.type === "label" && !s.at)
          xref[s.name] = listing.references
            .filter((r) => r.target === s.value)
            .map((r) => ({ address: r.pc }));
      analysis = { defs, rows: result.rows, xref, issues: result.issues };
      clearTimeout(timer);
      running = false;
      count = 0;
      lastBreak = null;
      reason = "Loaded";
      return frame(true);
    }
    if (d.action === "reset") {
      c.lab_reset();
      initializeDebug();
      count = 0;
      lastBreak = null;
      return pause("Reset");
    }
    if (d.action === "pause") return pause("Paused");
    if (running) return;
    if (d.action === "key" && !c.lab_key(d.key))
      throw Error("Keyboard is not armed");
    if (linked && d.action === "key") remember();
    if (linked && ["back", "previous", "rewind", "seek"].includes(d.action)) {
      breaks = new Set(d.breaks);
      return reverse(d.action, d.target);
    }
    stepping = null;
    if (d.action === "step") return execute(true);
    if (linked && ["into", "over", "out"].includes(d.action)) {
      if (d.action === "out" && depth === 0) return pause("At top level");
      stepping = {
        mode: d.action,
        pc: c.pc(),
        count,
        depth,
        statement: linked.debug.pcs[c.pc()]?.statement,
      };
    }
    breaks = new Set(d.breaks);
    running = true;
    reason = "Running";
    frame();
    execute();
  } catch (error) {
    postMessage({ error: error.message, id: d.id, action: d.action });
  }
};
