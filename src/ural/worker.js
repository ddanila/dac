// The C instance owns the machine. Only the scheduler and paper spool live here.
let u,
  timer,
  state,
  spool = [],
  mounted = false,
  saved = 0,
  batch = 24,
  real = false,
  delay = 160,
  pace;
const fields =
  "pc command s r extra omega phi phiLamp f op device zone progress length stop control writable ticks changes output value listing address instruction result accumulator decimal perforate writes first origin original seeking hold repeat lock protect service printMode response idle idleNext elapsed".split(
    " ",
  );
const oct = (x, n) => x.toString(8).padStart(n, "0");
function format(x) {
  if (!state.decimal) return oct(x, 12);
  const fraction = ((x % 2 ** 35) * 2).toString(16).padStart(9, "0");
  return (x >= 2 ** 35 ? "−" : "+") + fraction;
}
function act(a = 0, v = 0) {
  const values = new Float64Array(
    u.memory.buffer,
    u.ural_action(a, v),
    fields.length,
  );
  state = Object.fromEntries(fields.map((f, i) => [f, values[i]]));
  if (state.listing)
    spool.push(oct(state.address, 4) + "  " + oct(state.instruction, 6));
  if (state.result) spool.push(format(state.accumulator));
  if (state.output)
    spool.push(
      state.output === 2
        ? ""
        : (state.perforate ? "◇ " : "") + format(state.value),
    );
}
function send(extra = {}) {
  const drum = new Uint32Array(u.memory.buffer, u.ural_drum(), 2048).slice();
  postMessage({
    state,
    drum,
    spool,
    mounted,
    dirty: saved !== state.changes,
    zones: u.ural_zones(),
    ...extra,
  });
  spool = [];
}
// Share of time each lamp was lit since the last call. The core counts in µs.
let exposure = null;
function lamps() {
  const n = [37, 36, 18, 5, 11, 1, 1];
  const v = new Float64Array(u.memory.buffer, u.ural_lamps(), 110);
  if (v[109]) {
    let at = 0;
    exposure = Object.fromEntries(
      ["s", "r", "command", "op", "pc", "omega", "phi"].map((id, i) => [
        id,
        Array.from(v.subarray(at, (at += n[i])), (x) => x / v[109]),
      ]),
    );
    u.ural_lamps_clear();
  }
  return exposure;
}
// Real speed: machine time may not run ahead of the clock on the wall.
function follow() {
  const now = performance.now();
  pace ||= { wall: now, machine: state.elapsed };
  const due = pace.machine + (now - pace.wall) * 1e6;
  for (let i = 0; i < 2000 && !state.stop && state.elapsed < due; i++) act(6);
  // After a pause of the page continue from here instead of catching up.
  if (state.elapsed < due) pace = null;
  send({
    clock: Math.min(due, state.elapsed),
    lamps: state.stop ? null : lamps(),
  });
  if (!state.stop) timer = setTimeout(advance, 20);
}
function advance() {
  if (real) return follow();
  // Slow down at the calculation so a visitor can see individual transfers.
  const n = state.device ? batch : 1;
  for (let i = 0; i < n && !state.stop; i++) {
    act(6);
    if (!state.device || state.output) break;
  }
  send();
  if (!state.stop) timer = setTimeout(advance, state.device ? 30 : delay);
}
function mount(kind, bytes) {
  if (bytes.length > 4000000) throw Error("Tape exceeds the 4 MB limit.");
  new Uint8Array(u.memory.buffer, u.ural_buffer(), bytes.length).set(bytes);
  if (!u.ural_mount(kind, bytes.length))
    throw Error(
      "Invalid tape or drive busy. Stop and reset before changing media.",
    );
  if (kind) {
    mounted = kind !== 3;
    saved = 0;
  }
  act();
}
function exportTape() {
  const lines = [];
  for (let i = 0; i < u.ural_zones(); i++) {
    const z = new Uint32Array(u.memory.buffer, u.ural_zone(i), 2050);
    lines.push("zone " + oct(z[0], 4));
    for (let j = 2; j < 2 + z[1]; j += 2)
      lines.push(oct(z[j], 6) + (j + 1 < z[1] + 2 ? oct(z[j + 1], 6) : ""));
  }
  return lines.join("\n") + "\n";
}
onmessage = async ({ data: d }) => {
  try {
    if (d.cmd === "init") {
      const bytes = await (await fetch(d.url)).arrayBuffer();
      machine = await WebAssembly.compile(bytes);
      fresh();
      mount(0, d.bytes);
      send({ loaded: d.name });
      return;
    }
    if (!u || working) return;
    if (d.cmd === "job") {
      working = true;
      try {
        await play(d);
      } catch (e) {
        send({ job: d.name, failure: e.message });
      } finally {
        working = false;
      }
      return;
    }
    if (d.cmd === "mount") {
      mount(d.kind, d.bytes);
      send({ loaded: d.name, kind: d.kind, local: d.local });
      return;
    }
    if (d.cmd === "save") {
      if (!u.ural_zones()) throw Error("No complete zone to save.");
      const file = exportTape();
      saved = state.changes;
      send({ file });
      return;
    }
    if (d.cmd === "switch") {
      u.ural_switch(d.key, d.value);
      act();
      send();
      return;
    }

    if (d.cmd === "speed") {
      real = d.real;
      delay = d.delay;
      pace = null;
      return;
    }
    if (d.cmd === "action") {
      const a = d.action;
      pace = null;
      if (a === 1 || a === 2 || a === 3 || a === 4 || a === 6)
        clearTimeout(timer);
      if (a === 6) {
        act(2);
        act(6);
        if (!state.stop) act(3);
      } else act(a, d.value);
      send();
      if ((a === 1 || a === 2) && !state.stop) timer = setTimeout(advance, 40);
    }
  } catch (e) {
    postMessage({ error: e.message });
  }
};

function fresh() {
  u = new WebAssembly.Instance(machine).exports;
  u._initialize();
  u.ural_boot();
  u.ural_lamps_clear();
  exposure = null;
  saved = 0;
  mounted = false;
  spool = [];
  act();
}
const encode = (s) => new TextEncoder().encode(s);
async function hash(text) {
  const bytes = await crypto.subtle.digest("SHA-256", encode(text));
  return Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
function execute(deck, tape, budget) {
  fresh();
  mount(0, encode(deck));
  mount(tape ? 1 : 2, tape ? encode(tape) : []);
  act(1);
  const limit = Math.min(budget + 10, 2000000);
  for (let i = 0; i < limit && !state.stop; ++i) act(6);
  if (state.stop !== 1 || state.phi)
    throw Error("Unexpected stop at " + oct(state.pc, 4) + " · " + state.stop);
}
let machine,
  working = false;
async function play(d) {
  clearTimeout(timer);
  const b = d.bundle;
  let tape = b.tape;
  if (b.translate) {
    execute(b.translate, null, b.translateTacts);
    tape = exportTape();
    if (state.pc !== 0o1403 || (await hash(tape)) !== b.recording)
      throw Error("Native translation differs from the host recording.");
  }
  execute(b.deck, tape, b.check.tacts);
  const drum = new Uint32Array(u.memory.buffer, u.ural_drum(), 2048);
  const pc = oct(state.pc, 4);
  const image =
    "entry " +
    pc +
    "\n" +
    Array.from(drum, (v, i) => oct(i, 4) + " " + oct(v, 6) + "\n").join("");
  const ok =
    pc === b.check.pc &&
    oct(state.s, 13) === b.check.S &&
    oct(state.r, 12) === b.check.R &&
    JSON.stringify(spool) === JSON.stringify(b.check.printer) &&
    (await hash(image)) === b.check.drum;
  send({
    job: d.name,
    loaded: d.name,
    local: true,
    verified: ok,
    translated: !!b.translate,
  });
}
