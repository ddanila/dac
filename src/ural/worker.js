// The C instance owns the machine. Only the scheduler and paper spool live here.
let u,
  timer,
  state,
  spool = [],
  mounted = false,
  saved = 0,
  batch = 24;
const fields =
  "pc command s r extra omega phi phiLamp f op device zone progress length stop control writable ticks changes output value listing address instruction result accumulator decimal perforate writes first origin original seeking hold repeat lock protect service printMode response".split(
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
function advance() {
  // Slow down at the calculation so a visitor can see individual transfers.
  const n = state.device ? batch : 1;
  for (let i = 0; i < n && !state.stop; i++) {
    act(6);
    if (!state.device || state.output) break;
  }
  send();
  if (!state.stop) timer = setTimeout(advance, state.device ? 30 : 160);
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
      const { instance } = await WebAssembly.instantiate(bytes);
      u = instance.exports;
      u._initialize();
      u.ural_boot();
      act();
      mount(0, d.bytes);
      send({ loaded: d.name });
      return;
    }
    if (!u) return;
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

    if (d.cmd === "action") {
      const a = d.action;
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
