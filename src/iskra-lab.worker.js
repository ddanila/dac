// One private Wasm instance per lab. No shared CPU state with the exhibit.
import {
  disassemble,
  formatted,
  project,
  wasm,
  stage,
} from "./iskra-toolchain.js";
import {
  common,
  holds,
  programs,
  recorded,
  unknown,
} from "./iskra-segments.js";
const profiles = import.meta.env.VITE_ISKRA_STOCK;
let listing, isa, catalog, analysis;
let c, memory, lines, rom, kind, symbols, timer, breaks, lastBreak;
let running = false,
  count = 0,
  lastFrame = 0,
  reason = "Ready";
let linked, ticks, depth, stepping, stack, kernel;
// At the original speed the program stays beside the clock since this moment.
let paced = false,
  begun;
const TICKS = 10000; // in a millisecond
// The cells with a value: those of the running procedure, and the global variables
let live, everywhere, globals;
// The programs of a project, what the page shows about each one, and the number of the
// one in program RAM, or -1. The page hears about a new one with the next frame.
let segments = [],
  views,
  segment,
  // The last segment that started, or -1 before the first one
  latest,
  shown,
  nowhere;
// The cassette that the page has put in place of that of the project, and how many
// recorded zones the page knows about
let inserted, reported;
const blank = {
  listing: { source: "", decoded: {}, labels: {}, references: [] },
  symbols: {},
  analysis: { defs: [], rows: [], xref: {}, issues: [] },
  rom: new Uint8Array(16384),
  kind: new Uint8Array(16384),
  lines: [],
};
// Retain private snapshots and the retired PCs between them. A key press
// creates an extra boundary so replay never needs to synthesize a contact.
let checkpoints, retained, profile, printedBytes, slots;
function remember() {
  const size = c.lab_snapshot_size();
  const state = view(c.lab_snapshot(), size).slice();
  // Checkpoints share the copy of the tape until the program records a zone.
  const zones = c.lab_recorded();
  const before = checkpoints.at(-1);
  const same = before?.zones === zones;
  const tape = same ? before.tape : view(c.tape_data(), c.tape_size()).slice();
  const entry = {
    state,
    tape,
    zones,
    count,
    ticks,
    depth,
    kernel,
    segment,
    latest,
    live: new Set(live),
    everywhere: new Set(everywhere),
    stack: stack.map((x) => ({ ...x, live: new Set(x.live) })),
    trace: history.slice(),
    paper: Uint8Array.from(printedBytes),
    pcs: new Uint16Array(1024),
    profile: profile.slice(0, slots.size * 3),
  };
  entry.bytes =
    size +
    (same ? 0 : tape.length) +
    entry.paper.length +
    entry.profile.byteLength +
    4096 +
    8192 * (1 + depth);
  checkpoints.push(entry);
  retained += entry.bytes;
  while (retained > 32 * 1024 * 1024 && checkpoints.length > 1) {
    const gone = checkpoints.shift();
    retained -= gone.bytes;
    if (checkpoints[0].tape !== gone.tape) continue;
    checkpoints[0].bytes += gone.tape.length;
    retained += gone.tape.length;
  }
}

// A cell has its first value. Global variables keep theirs in every procedure.
const store = (cell) => (globals.has(cell) ? everywhere : live).add(cell);

const maps = (n) => segments[n] ?? nowhere;

function select(n) {
  segment = n;
  linked = maps(n);
  globals = views[n]?.globals ?? new Set();
  ({ listing, symbols, analysis, rom, kind, lines } = views[n] ?? blank);
}

// The monitor has started a program. Equal segments follow each other.
function started() {
  const memory = view(c.lab_program(), segments[0].link.capacity);
  let found = -1;
  for (let i = 1; i <= segments.length && found < 0; i++) {
    const n = (latest + i) % segments.length;
    if (holds(memory, segments[n])) found = n;
  }
  if (found >= 0) latest = found;
  select(found);
  // RESTART may leave a procedure without its RET.
  live = stack[0]?.live ?? live;
  const shared = common(segments);
  everywhere = new Set([...everywhere].filter((cell) => shared.has(cell)));
  stack = [];
  depth = 0;
}

const stops = (pc, n = segment) =>
  breaks.all.has(pc) || !!breaks.segments[n]?.has(pc);

function reverse(mode, target) {
  const here = linked.debug.pcs[c.pc()]?.statement;
  let found = false;
  for (let k = checkpoints.length - 1; k >= 0 && !found; k--) {
    const s = checkpoints[k];
    const end = Math.min(count, checkpoints[k + 1]?.count ?? count);
    for (let i = end - 1; i >= s.count; i--) {
      const pc = s.pcs[i - s.count],
        loc = maps(s.segment).debug.pcs[pc];
      if (
        mode === "back" ||
        (mode === "seek" && i === target) ||
        (mode === "previous" &&
          loc?.line &&
          !loc.generated &&
          loc.statement !== here) ||
        (mode === "rewind" && stops(pc, s.segment))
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
  latest = s.latest;
  select(s.segment);
  live = new Set(s.live);
  everywhere = new Set(s.everywhere);
  stack = s.stack.map((x) => ({ ...x, live: new Set(x.live) }));
  history.set(s.trace);
  profile.fill(0);
  profile.set(s.profile);
  printedBytes = Array.from(s.paper);
  lastBreak = stepping = null;
  while (count < target) {
    const pc = c.pc(),
      acc = registers()[1];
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
  for (const [slot, i] of slots) {
    if (!profile[i]) continue;
    const pc = slot & 0xffff,
      n = slot >> 16;
    const loc = maps(n).debug.pcs[pc];
    rows.push({
      ...(segments.length > 1 && loc ? { segment: n + 1 } : {}),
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

// The monitor is the same for all segments.
const slot = (pc) =>
  segments.length > 1 && pc >= linked.debug.origin
    ? ((segment < 0 ? segments.length : segment) << 16) | pc
    : pc;

function initializeDebug() {
  if (linked) select(0);
  latest = -1;
  retained = 0;
  checkpoints = [];
  printedBytes = [];
  profile = new Float64Array(3 * 16384 * (segments.length + 1));
  slots = new Map();
  ticks = depth = 0;
  stack = [];
  live = new Set();
  everywhere = new Set();
  stepping = null;
  kernel = false;
  reported = undefined;
  if (!linked) return;
  if (linked.debug.target === "unharvard") {
    const { loader } = linked.debug;
    const tape = inserted ?? linked.debug.tape;
    view(c.lab_monitor(), loader.length).set(loader);
    if (segments[0].boot) view(c.tape_data(), tape.length).set(tape);
    const { boot } = segments[0];
    if (!c.lab_unharvard(tape.length - (boot ? 0 : 256), +boot))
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
    store(+a);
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

  const state = registers();
  if (!kernel && pc === symbols.FN_MAIN) {
    ticks = 0;
    kernel = true;
  }
  const elapsed = segments[0].ticks[op * 16 + (acc & 7) * 2 + state[2]];
  ticks += elapsed;
  const key = slot(pc);
  if (!slots.has(key)) slots.set(key, slots.size * 3);
  const i = slots.get(key);
  profile[i]++;
  profile[i + 1] += elapsed;
  profile[i + 2] += elapsed;
  for (const caller of stack) profile[caller.slot + 2] += elapsed;
  if (op < 32) {
    stack.push({ pc, slot: i, live });
    depth++;
    const frame = debug.frames[debug.pcs[c.pc()]?.proc];
    live = new Set(frame?.args.flatMap(([, v]) => v.map((x) => debug.ram[x])));
  } else if (op === 59 && depth) {
    depth--;
    live = stack.pop().live;
    for (const x of debug.frames[debug.pcs[pc]?.proc]?.result || [])
      live.add(debug.ram[x]);
  } else if (op === 37 || op >= 192 || (op >= 88 && op < 96)) store(state[6]);
  if (segments.length > 1 && pc < debug.origin && c.pc() === debug.origin)
    started();
}
const history = new Uint16Array(256);
const decoder = new TextDecoder();
const hex = (n, width = 4) => n.toString(16).padStart(width, "0").toUpperCase();
const string = (p) => decoder.decode(memory.subarray(p, memory.indexOf(0, p)));
// The same array each time, so read it before the next call.
let latch;
function registers() {
  const at = c.lab_state();
  return (latch ??= new Uint32Array(memory.buffer, at, 32));
}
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

// What the program has recorded, once it is whole. Undefined means that the page knows
// it already.
function recording() {
  const start = c.lab_recorded_start(),
    end = c.lab_recorded_end();
  const zones = c.lab_recorded_whole() ? c.lab_recorded() : 0;
  if (zones === reported) return undefined;
  reported = zones;
  const tape = view(c.tape_data() + start, end - start).slice();
  const sizes = zones ? recorded(tape) : null;
  return sizes && { tape, sizes };
}

function frame(loaded = false) {
  const changed = loaded || shown !== segment;
  shown = segment;
  lastFrame = performance.now();
  const pc = c.pc(),
    width = c.width();
  const state = registers();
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
    segment: linked && segment,
    earliest: checkpoints?.[0]?.count ?? 0,
    profile: linked && !running ? costs() : null,
    fast: linked && {
      ticks,
      stack: stack.map((x) => x.pc),
      live: [...live, ...everywhere],
    },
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
          zone: c.tape_position() / 256,
          zones: c.tape_size() / 256,
          made: recording(),
        }
      : {}),
    rom: changed ? rom : null,
    kind: changed ? kind : null,
    metadata: changed ? analysis : null,
    symbols: changed ? symbols : null,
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
  const slow = paced && linked && !single;
  const until = slow ? ticks + 8 * TICKS : Infinity;
  for (let i = 0; i < (linked ? 32000 : 4000) && ticks < until; i++) {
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
    if (!single && !stepping && stops(pc) && lastBreak !== pc) {
      lastBreak = pc;
      return pause("Breakpoint at " + hex(pc));
    }
    lastBreak = null;
    const acc = linked && registers()[1];
    // One checkpoint never covers two segments.
    const last = checkpoints?.at(-1);
    if (
      linked &&
      (!last || count - last.count >= 1024 || last.segment !== segment)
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
    if (linked && result === 0 && c.pc() === pc)
      return pause("Stopped at " + hex(pc));
    if (single) return pause("Stepped");
  }
  const now = performance.now();
  if (printed || now - lastFrame > (slow ? 30 : 100)) frame();
  let ahead = 0;
  if (slow) {
    ahead = (ticks - begun.ticks) / TICKS - (now - begun.at);
    // A browser that cannot keep up does not race afterwards.
    if (ahead < -100) start();
  }
  timer = setTimeout(() => execute(), Math.max(0, ahead));
}

function start() {
  begun = { ticks, at: performance.now() };
}

function reassemble(build) {
  const result = wasm(c, build.source);
  if (result.error) throw Error(result.error);
  if (
    result.bytes.some(
      (b, i) => b !== build.bytes[i] || result.kind[i] !== build.kind[i],
    )
  )
    throw Error("Linked image differs from the lab assembler");
  return {
    ...result,
    source: build.source,
    issues: [],
    xref: {},
    rows: build.source
      .split("\n")
      .map((text, i) => ({ text, file: "generated.asm", line: i + 1 })),
  };
}

// The listing, the symbols and their uses in one image
function describe(result, image, d) {
  const stock = d.trainer ? "trainer" : "p7";
  const names = new Set(result.defs.map((x) => x.name.toUpperCase()));
  const defs = d.mode
    ? [
        ...result.defs,
        ...catalog[stock].filter(
          (s) => !names.has(s.name.toUpperCase()) && !result.lines?.[s.value],
        ),
      ]
    : result.defs;
  const listing = disassemble(image.rom, image.kind, isa, {
    defs,
    experimental: d.experimental,
    rows: result.rows,
    lines: result.lines,
    starts: d.mode ? undefined : result.starts,
    ...(d.mode === 1 ? profiles[stock] : {}),
  });
  const symbols = Object.fromEntries(
    defs
      .filter((s) => s.type === "label")
      .map((s) => [s.name.toUpperCase(), s.value]),
  );
  const { xref } = result;
  for (const s of defs)
    if (s.type === "label" && !s.at)
      xref[s.name] = listing.references
        .filter((r) => r.target === s.value)
        .map((r) => ({ address: r.pc }));
  const analysis = { defs, rows: result.rows, xref, issues: result.issues };
  return { ...image, listing, symbols, analysis };
}

const breakpoints = (list) => ({
  all: new Set(list.all),
  segments: list.segments.map((x) => new Set(x)),
});

self.onmessage = ({ data: d }) => {
  try {
    if (d.module) {
      isa = d.isa;
      catalog = d.catalog;
      c = new WebAssembly.Instance(d.module).exports;
      c._initialize();
      memory = new Uint8Array(c.memory.buffer);
      latch = null;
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
      const assembled = programs(d.build).map(reassemble);
      const result = d.build
        ? assembled[0]
        : d.mode === 1
          ? { source: "", rows: [], defs: [], issues: [], xref: {} }
          : run(
              "main.asm",
              read,
              (text) => wasm(c, text, options),
              options,
              d.file,
            );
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
      const image = {
        rom: view(c.lab_rom(), 16384),
        kind: view(c.lab_kind(), 16384),
        lines: new Uint32Array(memory.buffer, c.lab_lines(), 16384),
      };
      views = [describe(result, image, d)];
      ({ listing, symbols, analysis, rom, kind, lines } = views[0]);
      segments = programs(d.build);
      for (const [i, b] of segments.entries())
        if (i)
          views.push(
            describe(
              assembled[i],
              {
                rom: Uint8Array.from(b.bytes),
                kind: Uint8Array.from(b.kind),
                lines: assembled[i].lines,
              },
              d,
            ),
          );
      for (const [i, b] of segments.entries()) views[i].globals = common([b]);
      nowhere = d.build && unknown(d.build);
      linked = d.build;
      inserted = null;
      segment = 0;
      initializeDebug();
      clearTimeout(timer);
      running = false;
      count = 0;
      lastBreak = null;
      reason = "Loaded";
      return frame(true);
    }
    if (d.action === "reset" || d.action === "insert") {
      if (d.action === "insert") inserted = d.tape;
      c.lab_reset();
      initializeDebug();
      count = 0;
      lastBreak = null;
      return pause(d.action === "insert" ? "Cassette inserted" : "Reset");
    }
    if (d.action === "pace") {
      paced = d.paced;
      return start();
    }
    if (d.action === "pause") return pause("Paused");
    if (running) return;
    if (d.action === "key" && !c.lab_key(d.key))
      throw Error("Keyboard is not armed");
    if (linked && d.action === "key") remember();
    if (linked && ["back", "previous", "rewind", "seek"].includes(d.action)) {
      breaks = breakpoints(d.breaks);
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
    breaks = breakpoints(d.breaks);
    running = true;
    reason = "Running";
    frame();
    start();
    execute();
  } catch (error) {
    postMessage({ error: error.message, id: d.id, action: d.action });
  }
};
