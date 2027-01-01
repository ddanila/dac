import lessons from "./iskra-fast-lessons.json";
import targets from "./iskra-fast-targets.json";
export { lessons, targets };

export const controls = `
  <div id="lab-fast" hidden>
    <div class="lab-bar">
      <label>Optimize <select id="lab-opt"><option>0</option><option>1</option><option selected>2</option><option value="s">s · size</option></select></label>
      <label>Target <select id="lab-target">${Object.values(targets)
        .map((t) => `<option value="${t.name}">${t.label}</option>`)
        .join("")}</select></label>
      <label id="lab-boot-label" hidden><input type="checkbox" id="lab-boot">Boot from cassette</label>
      <label id="lab-data-label" hidden>Behind the program <select id="lab-data"></select></label>
      <label>RAM KiB <select id="lab-kib">${targets.rom.ram.map((k) => "<option>" + k + "</option>").join("")}</select></label>
      <label><input id="lab-strict" type="checkbox" checked> Require declarations</label>
      <label>Arguments <input id="lab-args" size="9" placeholder="7, 9"></label>
    </div>
    <div class="lab-bar"><button id="lab-compile">Compile</button><button id="lab-cancel" disabled>Cancel</button>
    <button id="lab-toggle">Break on line</button></div>
    <div id="lab-build" role="status"></div>
  </div>`;

export const generated = `
  <div id="lab-results" hidden>
    <div class="lab-bar">
      <label id="lab-segment-label" hidden>Segment <select id="lab-segment"></select></label>
      <button id="lab-tape-save" hidden>Save cassette</button>
      <label id="lab-insert-label" hidden>Insert matching tape <input id="lab-insert" type="file" accept=".tap"></label>
      <button id="lab-asm-save">Save assembly</button>
      <button id="lab-debug-save">Debug map</button>
      <button id="lab-link-save">Link map</button>
    </div>
    <details id="lab-optimizations" hidden>
      <summary>Compiler decisions</summary>
      <ul id="lab-passes"></ul>
    </details>
    <textarea readonly wrap="off" id="lab-assembly" aria-label="Generated assembly"></textarea>
  </div>`;

// What the running program has recorded on the cassette
export const recording = `
  <div id="lab-made" hidden>
    <p id="lab-made-text" role="status"></p>
    <div class="lab-bar">
      <button id="lab-made-save">Save recorded program</button>
      <button id="lab-made-load">Load it as the next compiler</button>
    </div>
  </div>`;

export function compiler(module, el, success, failure) {
  let worker,
    sequence = 0;
  function cancel() {
    sequence++;
    worker?.terminate();
    worker = null;
    el("cancel").disabled = true;
  }
  el("cancel").onclick = () => {
    cancel();
    failure("Compilation cancelled");
  };
  return (spec, load) => {
    const id = ++sequence;
    const base = new URL(
      import.meta.env.BASE_URL + "iskra-1256/",
      document.baseURI,
    ).href;
    el("build").textContent = worker ? "Compiling…" : "Loading local compiler…";
    el("cancel").disabled = false;
    worker ??= new Worker(new URL("./iskra-fast.worker.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = (e) => {
      cancel();
      failure(e.message || "Compiler failed to start");
    };
    worker.onmessage = ({ data }) => {
      if (data.id !== sequence) return;
      el("cancel").disabled = true;
      if (data.error) {
        cancel();
        failure(data.error);
        return;
      }
      success(data.result, load);
    };
    worker.postMessage({ id, base, spec, module });
  };
}

export function inspectFrame(el, build, d) {
  const { debug } = build;
  const pc = d.state[0],
    loc = debug.pcs[pc],
    frame = debug.frames[loc?.proc];
  const places = [...d.fast.stack, pc].map((a) => debug.pcs[a]).filter(Boolean);
  el("stack").textContent =
    "Call stack\n" +
    places.map((l) => l.proc + " · " + l.file + ":" + l.line).join("\n");
  const live = new Set(d.fast.live);
  function scalar(type, v) {
    if (type === "record") return v.length + " packed bytes";
    if (type === "matrix") return v.slice(1).join(" × ");
    if (type.endsWith("table")) return v.length + " ROM bytes";
    if (type.endsWith("_array") && type !== "decimal_array") {
      const base = v[0] * 256;
      const preview = Array.from({ length: Math.min(8, v[1]) }, (_, i) => {
        const n = d.ram[base + 2 * i] + 256 * d.ram[base + 2 * i + 1];
        return type === "integer_array" && n > 32767 ? n - 65536 : n;
      });
      return "[" + preview.join(", ") + (v[1] > 8 ? ", …" : "") + "]";
    }
    if (type === "string") {
      const base = v[0] * 256,
        length = d.ram[base];
      if (length > v[1]) return "invalid length";
      return JSON.stringify(
        String.fromCharCode(...d.ram.slice(base + 1, base + 1 + length)),
      );
    }
    if (type === "decimal_array") {
      const base = v[0] * 256;
      const preview = Array.from({ length: Math.min(4, v[1]) }, (_, i) =>
        scalar(
          "decimal",
          Array.from(d.ram.slice(base + i * 8, base + i * 8 + 8)),
        ),
      );
      return "[" + preview.join(", ") + (v[1] > 4 ? ", …" : "") + "]";
    }
    if (v.some((x) => typeof x === "string" && !live.has(debug.ram[x])))
      return "unavailable";
    if (type === "decimal") {
      const digits = [...v]
        .reverse()
        .map((x) =>
          (typeof x === "number" ? x : d.ram[debug.ram[x]])
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
      return /^\d+$/.test(digits)
        ? digits.replace(/^0+(?=\d)/, "")
        : "invalid BCD";
    }
    let value = v.reduce(
      (n, x, i) =>
        n + (typeof x === "number" ? x : d.ram[debug.ram[x]]) * 256 ** i,
      0,
    );
    if (["sbyte", "integer", "long", "fixed"].includes(type)) {
      const modulus = 256 ** v.length;
      if (value >= modulus / 2) value -= modulus;
      if (type === "fixed") return value / 65536;
    }
    return type === "bool" ? String(Boolean(value)) : value;
  }
  const lines = Object.entries(frame?.variables || {})
    .filter(([key]) => !["true", "false"].includes(key))
    .map(([name, [type, v]]) => {
      const range =
        loc.proc === "main" &&
        debug.locations?.find(
          (r) => pc >= r.start && pc < r.end && r.names.includes(name),
        );
      name = debug.sourceNames?.[name] ?? name;
      if (range && !range.cells)
        return name + " · " + type + " = optimized away";
      if (range) v = range.cells;
      const text =
        type === "array"
          ? "[" +
            Array.from(
              d.ram.slice(v[0] * 256, v[0] * 256 + Math.min(8, v[1])),
            ).join(", ") +
            (v[1] > 8 ? ", …" : "") +
            "]"
          : scalar(type, v);
      return name + " · " + type + " = " + text;
    });
  if (pc === debug.done && frame?.result.length)
    lines.unshift("Result = " + scalar(frame.resultType, frame.result));
  el("watches").textContent = lines.join("\n");
  el("watches").hidden = !lines.length;
  const box = el("assembly");
  if (!d.running && box.value === build.source && debug.lines[pc]) {
    const row = debug.lines[pc] - 1;
    const source = build.source.split("\n");
    const start = source.slice(0, row).join("\n").length + (row ? 1 : 0);
    box.setSelectionRange(start, start + source[row].length);
    box.scrollTop = Math.max(0, (row - 4) * 20);
    el("assembly-at").textContent =
      "Assembly line " + (row + 1) + " · " + source[row].trim();
  }
  el("status").textContent += " · " + (d.fast.ticks / 10).toFixed(1) + " µs";
}
