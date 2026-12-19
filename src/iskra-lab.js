import { inspector } from "./iskra-decimal.js";
import { draw } from "./iskra-display.js";
import "./iskra-lab.css";

const firmware = import.meta.env.VITE_ISKRA_FIRMWARE;
function stockSymbols(machine) {
  return Object.fromEntries(Object.entries(firmware).map(([image, { names, contracts }]) => {
    const notes = new Map(machine.firmwareSymbols[image]
      .filter(s => s.evidence).map(s => [s.value, s]));
    return [image, Object.entries(names).map(([pc, name]) => ({
      ...notes.get(+pc), type: "label", value: +pc, name,
      ...(contracts[pc] ? {evidence: contracts[pc]} : {}),
    }))];
  }));
}

const hex = (n, w = 4) => n.toString(16).padStart(w, "0").toUpperCase();
function save(name, value) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([value]));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function mount(root, module, machine, asset) {
  root.innerHTML = `
    <p>Run a separate 4 KiB machine. Save your work before reloading.
      <a href="./iskra-1256/assembly.html" target="_blank" rel="noopener">Programmer’s guide ↗</a>
    </p>
    <details id="lab-explorer"><summary>Firmware explorer · П7 and П10 + П9</summary>
      <div id="lab-research"></div>
    </details>
    <div class="lab-grid">
      <section>
        <label>Example<select id="lab-example"></select></label>
        <label>ROM<select id="lab-mode">
          <option value="standalone">Standalone · empty ROM</option>
          <option value="stock">П7 · read only</option>
          <option value="trainer">П10 + П9 · read only</option>
          <option value="overlay">П7 · temporary overlay</option>
          <option value="trainer-overlay">П10 + П9 · temporary overlay</option>
        </select></label>
        <div id="lab-edit">
          <div class="lab-bar">
            <select id="lab-files" aria-label="Project file"></select>
            <button id="lab-new">New file</button>
            <button id="lab-bundle">Save project</button>
          </div>
          <div id="lab-editor">
            <pre id="lab-numbers" aria-hidden="true"></pre>
            <pre id="lab-highlight" aria-hidden="true"></pre>
            <textarea id="lab-source" aria-label="Assembly source" wrap="off" spellcheck="false"></textarea>
          </div>
          <div class="lab-bar">
            <button id="lab-lint">Lint</button>
            <button id="lab-tidy">Format</button>
            <button id="lab-save">Save file</button>
          </div>
          <div id="lab-issues" aria-live="polite"></div>
          <pre id="lab-hint"></pre>
        </div>
        <div class="lab-bar">
          <button id="lab-load">Assemble &amp; load</button>
          <label><input id="lab-wrap" type="checkbox"> Wrap at FF</label>
          <label><input id="lab-experimental" type="checkbox"> Experimental mnemonics</label>
          <button id="lab-import">Open file or project</button><input id="lab-file" type="file" hidden>
          <button id="lab-disassemble" disabled>Disassemble ROM</button>
        </div>
        <div id="lab-error" role="alert"></div>
        <p id="lab-dirty"></p>
        <details><summary>Assembly reference &amp; symbols</summary>
          <p>Both modes execute six inferred aliases. Enable experimental mnemonics for RET.33, PAGE.37, DISPATCH.38, BANK.39, BCDADD.3D and BCDSUB.3E. A question mark flags an inferred Soviet equivalent.</p>
          <p>Start at $0000. Use $ for hex, 0o for octal and a semicolon for comments. CALL checks the bank, CALL13 encodes the low 13 bits. Branch labels must share a page.</p>
          <a target="_blank" rel="noopener" href="./iskra-1256/assembly.html#documented-instructions">Opcode index ↗</a>
          <label>Filter symbols<input id="lab-search" type="search"></label>
          <div id="lab-refs"></div>
          <div id="lab-symbols"></div>
        </details>
      </section>
      <section>
        <div class="lab-bar">
          <button id="lab-step">Step</button><button id="lab-run">Run</button>
          <button id="lab-pause">Pause</button><button id="lab-reset">Reset</button>
        </div>
        <p id="lab-status" role="status">Starting…</p>
        <label>Break before · hex or symbol<input id="lab-break" placeholder="0003, DONE"></label>
        <pre id="lab-registers"></pre>
        <div id="lab-code"></div>
        <p id="lab-location"></p>
        <pre id="lab-stack"></pre>
      </section>
      <section>
        <button id="lab-enlarge" aria-label="Enlarge lab CRT" title="Enlarge lab CRT">
          <canvas id="lab-screen" width="1536" height="576" aria-label="Lab CRT"></canvas>
        </button>
        <dialog id="lab-dialog" aria-label="Enlarged lab CRT">
          <canvas id="lab-large" width="1536" height="576"></canvas>
          <form method="dialog" class="lab-bar"><button>Close CRT</button></form>
        </dialog>
        <div class="lab-bar"><select id="lab-key" aria-label="Keyboard contact"></select><button id="lab-send">Send key</button></div>
        <h3>Memory</h3>
        <div class="lab-bar">
          <select id="lab-space" aria-label="Memory space"><option>RAM</option><option>ROM</option></select>
          <input id="lab-address" aria-label="Hex memory address" value="0000" maxlength="4">
          <select id="lab-format" aria-label="Display format"><option>Hex</option><option>Octal</option><option>Characters</option></select>
        </div>
        <pre id="lab-watches" hidden></pre>
        <details id="lab-layout"><summary>Live data structures</summary></details>
        <pre id="lab-memory"></pre>
        <p>R retained · E experimental · U user · ? unknown</p>
        <div class="lab-bar"><button id="lab-bin">Save ROM</button><button id="lab-mask">Save byte map</button></div>
        <h3>Printer</h3><pre id="lab-paper"></pre>
      </section>
    </div>
    <details id="lab-recovered"><summary>Symbolic disassembly · loaded ROM</summary>
      <p>Stock listings use reviewed names and instruction boundaries. “Executed” marks the lab trace. “Source” marks other instructions in the reviewed assembly. Custom projects and overlays may have inferred labels. Temporary bytes export as ordinary bytes.</p>
      <textarea id="lab-listing" aria-label="Recovered source" readonly wrap="off"></textarea>
      <div class="lab-bar"><button id="lab-download">Save listing</button></div>
    </details>
    <details><summary>Recent instructions · last 256 retired</summary><pre id="lab-trace"></pre></details>`;
  const el = (name) => root.querySelector("#lab-" + name);
  const worker = new Worker(new URL("./iskra-lab.worker.js", import.meta.url), {
    type: "module",
  });
  const source = el("source"),
    mode = el("mode"),
    bp = el("break");
  let loaded,
    pending,
    symbols = {},
    rom,
    kind,
    current;
  const stock = () => ["stock", "trainer"].includes(mode.value);
  const snapshot = () => ({
    files: stock() ? {} : projectFiles(),
    name: mode.value,
    wrap: el("wrap").checked,
    experimental: el("experimental").checked,
  });
  const dirty = () =>
    !loaded || JSON.stringify(snapshot()) !== JSON.stringify(loaded);
  const error = (text) => (el("error").textContent = text);

  function update() {
    el("edit").hidden = stock();
    el("disassemble").disabled = !loaded || !!pending;
    if (dirty()) el("highlight").style.removeProperty("--current-line");
    el("load").textContent = stock() ? "Load firmware" : "Assemble & load";
    el("dirty").textContent = dirty()
      ? "Changes pending. Debug controls use the last loaded ROM."
      : "";
    for (const id of ["run", "step", "reset", "bin", "mask", "send"])
      el(id).disabled =
        !loaded ||
        !!pending ||
        current?.running ||
        (id === "send" && !current?.state[12]);
    el("pause").disabled = !current?.running;
    el("load").disabled = !!pending || current?.running;
    bp.disabled = !!current?.running;
  }

  let files = Object.create(null),
    file = "main.asm",
    ticket = 0,
    debounce,
    metadata,
    shown;
  const chooser = el("files");
  const projectFiles = () => ({ ...files, [file]: source.value });
  const refreshFiles = () => {
    chooser.replaceChildren(
      ...Object.keys(files).map((name) => new Option(name, name)),
    );
    chooser.value = file;
  };
  const names = new Set(["CALL", ...machine.instructions.map((i) => i.name)]);
  function paint() {
    const lines = source.value.split("\n");
    el("numbers").textContent = lines.map((_, i) => i + 1).join("\n");
    const layer = el("highlight");
    if (source.value.length > 65536) layer.textContent = source.value + "\n";
    else {
      const fragment = document.createDocumentFragment();
      for (const token of source.value.split(
        /(;[^\n]*|'[^']'|"[^"]*"|\$[\da-f]+|\b\d+\b|\.?[a-z_]\w*(?:\.\w+)*:?)/gi,
      )) {
        if (!token) continue;
        const group = token.startsWith(";")
          ? "note"
          : token.endsWith(":")
            ? "label"
            : names.has(token.toUpperCase())
              ? "instruction"
              : token.startsWith(".")
                ? "directive"
                : /^['"$\d]/.test(token)
                  ? "number"
                  : "";
        const node = group
          ? document.createElement("span")
          : document.createTextNode(token);
        if (group) {
          node.className = group;
          node.textContent = token;
        }
        fragment.append(node);
      }
      fragment.append("\n");
      layer.replaceChildren(fragment);
    }
    scroll();
    help();
  }
  function scroll() {
    el("highlight").scrollTop = el("numbers").scrollTop = source.scrollTop;
    el("highlight").scrollLeft = source.scrollLeft;
  }
  function help() {
    const start = source.value.lastIndexOf("\n", source.selectionStart - 1) + 1;
    const token = source.value
      .slice(start)
      .split("\n", 1)[0]
      .replace(/^\s*[.\w]+:\s*/, "")
      .trim()
      .split(/\s/)[0]
      .toUpperCase();
    const seen = new Set(),
      hints = [];
    machine.instructions.forEach((op, i) => {
      if (
        op.name !== (token === "CALL" ? "CALL13" : token) ||
        seen.has(op.form) ||
        op.name === ".byte"
      )
        return;
      seen.add(op.form);
      hints.push(
        op.name +
          " · " +
          op.manual +
          " · $" +
          hex(i, 2) +
          " · " +
          op.form +
          " · " +
          op.time +
          " µs\n" +
          op.effect,
      );
    });
    el("hint").textContent = hints.join("\n");
  }
  function openFile(name) {
    files[file] = source.value;
    file = name;
    source.value = files[name];
    chooser.value = name;
    el("highlight").style.removeProperty("--current-line");
    paint();
  }
  function showProject(next) {
    files = Object.assign(Object.create(null), next);
    file = "main.asm";
    source.value = files[file];
    refreshFiles();
    paint();
    el("issues").replaceChildren();
    el("refs").replaceChildren();
    error("");
    clearTimeout(debounce);
    ticket++;
  }
  function go(loc, focus = true) {
    if (loc.address !== undefined) {
      el("space").value = "ROM";
      el("address").value = hex(loc.address);
      memory();
      return;
    }
    if (!Object.hasOwn(files, loc.file)) return;
    if (file !== loc.file) openFile(loc.file);
    const rows = source.value.split("\n");
    const start =
      rows.slice(0, loc.line - 1).join("\n").length + (loc.line > 1 ? 1 : 0);
    if (focus) source.focus({ preventScroll: true });
    source.setSelectionRange(start, start + (rows[loc.line - 1]?.length || 0));
    source.scrollTop = Math.max(0, (loc.line - 5) * 20);
    scroll();
    help();
  }
  function jump(label, loc) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = () => go(loc);
    return button;
  }
  function showIssues(issues) {
    const area = el("issues");
    area.replaceChildren();
    for (const d of issues.slice(0, 32)) {
      const button = jump(
        d.code +
          " · " +
          d.file +
          ":" +
          d.line +
          ":" +
          d.column +
          " " +
          d.message,
        d,
      );
      button.className = d.severity;
      area.append(button);
      if (d.related)
        area.append(jump("Related line " + d.related.line, d.related));
      for (const call of d.via || [])
        area.append(
          jump("From " + call.name + " · " + call.file + ":" + call.line, call),
        );
    }
    if (issues.length > 32) area.append("+" + (issues.length - 32) + " more");
  }
  let nextAction, watch;
  function watches() {
    const vars =
      metadata?.defs.filter((s) => ["variable", "register"].includes(s.type)) ||
      [];
    if (watch) vars.unshift(watch);
    el("watches").textContent = vars
      .slice(0, 32)
      .map((s) => {
        const bytes = current.ram.slice(
          s.value,
          s.value + Math.min(s.length, 8),
        );
        return (
          s.name +
          "  $" +
          hex(s.value) +
          "  " +
          Array.from(bytes, (v) => hex(v, 2)).join(" ") +
          (s.length > 8 ? " …" : "")
        );
      })
      .join("\n");
    el("watches").hidden = !vars.length;
  }
  const where = (loc) =>
    loc.file ? loc.file + ":" + loc.line : "$" + hex(loc.address);
  function browse() {
    const container = el("symbols"),
      query = el("search").value.toUpperCase();
    container.replaceChildren();
    if (!shown?.defs) return;
    for (const type of ["label", "constant", "register", "variable", "macro"]) {
      const group = shown.defs.filter(
        (s) => s.type === type && s.name.toUpperCase().includes(query),
      );
      if (!group.length) continue;
      const title = document.createElement("h3");
      title.textContent = type + " · " + group.length;
      container.append(title);
      for (const s of group.slice(0, 80)) {
        const button = document.createElement("button");
        button.textContent =
          s.name +
          (s.value === undefined
            ? ""
            : s.value < 0
              ? " = " + s.value
              : "  $" + hex(s.value));
        button.title = s.evidence || "Definition and references";
        button.onclick = () => {
          const info = el("refs");
          info.replaceChildren();
          if (s.at) info.append(jump("Definition · " + where(s.at), s.at));
          else
            info.append(
              jump(s.evidence || "Inspect $" + hex(s.value), {
                address: s.value,
              }),
            );
          for (const ref of (shown.xref[s.name] || []).slice(0, 100))
            info.append(jump("Use · " + where(ref), ref));
          if (s.type === "label" && !dirty()) {
            const toggle = document.createElement("button");
            toggle.textContent = "Break at " + s.name;
            toggle.onclick = () => {
              bp.value = s.name;
              markBreakpoints();
            };
            info.append(toggle);
          }
          if (["register", "variable"].includes(type)) {
            el("space").value = "RAM";
            el("address").value = hex(s.value);
            memory();
          }
        };
        container.append(button);
      }
    }
  }
  function analyze(action) {
    if (stock() || pending) return;
    clearTimeout(debounce);
    worker.postMessage({
      ...snapshot(),
      action,
      id: ++ticket,
      file,
      mode: mode.value === "standalone" ? 0 : 2,
      trainer: mode.value.startsWith("trainer"),
    });
  }
  function changed() {
    ticket++;
    clearTimeout(debounce);
    update();
    if (!stock() && source.value.length < 65536)
      debounce = setTimeout(() => analyze("lint"), 450);
  }
  source.onscroll = scroll;
  source.onselect = source.onkeyup = source.onclick = help;
  chooser.onchange = () => {
    openFile(chooser.value);
    changed();
  };
  el("new").onclick = () => {
    const name = prompt("Relative file name", "lib/new.inc")?.trim();
    if (!name) return;
    if (!validFile(name) || Object.hasOwn(files, name))
      return error("Choose a new relative file name");
    files[name] = "";
    refreshFiles();
    openFile(name);
    changed();
  };
  function validFile(name) {
    return /^(?:[\w-]+\/)*[\w.-]+\.(?:asm|inc)$/i.test(name);
  }
  el("bundle").onclick = () =>
    save("iskra-project.json", JSON.stringify(projectFiles(), null, 2));
  el("tidy").onclick = () => analyze("format");
  el("lint").onclick = () => analyze("lint");
  el("search").oninput = browse;
  el("disassemble").onclick = () =>
    worker.postMessage({ action: "disassemble" });

  el("download").onclick = () => save("disassembly.asm", el("listing").value);
  function load(first = false) {
    clearTimeout(debounce);
    ++ticket;
    pending = snapshot();
    error("");
    update();
    worker.postMessage({
      action: "load",
      isa: first ? machine.instructions : undefined,
      catalog: first ? stockSymbols(machine) : undefined,
      module: first ? module : undefined,
      ...pending,
      mode: stock() ? 1 : mode.value === "standalone" ? 0 : 2,
      trainer: mode.value.startsWith("trainer"),
    });
  }
  const breakpointWords = () =>
    bp.value
      .toUpperCase()
      .split(/[\s,]+/)
      .filter(Boolean);
  function resolve(word) {
    if (Object.hasOwn(symbols, word)) return symbols[word];
    return /^\$?[0-9A-F]{1,4}$/.test(word)
      ? parseInt(word.replace("$", ""), 16)
      : NaN;
  }
  function markBreakpoints() {
    const addresses = new Set(breakpointWords().map(resolve));
    for (const b of el("code").children)
      b.setAttribute(
        "aria-pressed",
        String(addresses.has(Number(b.dataset.address))),
      );
  }
  bp.oninput = markBreakpoints;
  function send(action) {
    error("");
    const breaks = [];
    if (action === "run" || action === "key") {
      for (const word of breakpointWords()) {
        const addr = resolve(word);
        if (!(addr >= 0 && addr < 16384))
          return error("Invalid breakpoint · " + word);
        breaks.push(addr);
      }
    }
    worker.postMessage({ action, breaks, key: Number(el("key").value) });
  }

  function memory() {
    if (!current) return;
    const isRom = el("space").value === "ROM",
      data = isRom ? rom : current.ram;
    const addr = el("address").value,
      start = parseInt(addr, 16);
    const out = el("memory");
    if (!/^[a-f\d]{1,4}$/i.test(addr) || start >= data.length) {
      out.textContent = "Range 0000–" + hex(data.length - 1);
      return;
    }
    const rows = [];
    for (let i = start; i < Math.min(start + 64, data.length); i += 8) {
      const chunk = data.slice(i, i + 8);
      const values = Array.from(chunk, (v, j) => {
        if (isRom && !kind[i + j]) return "??";
        return el("format").value === "Octal"
          ? v.toString(8).padStart(3, "0")
          : el("format").value === "Characters"
            ? machine.glyphs[v] || "·"
            : hex(v, 2);
      });
      rows.push(
        hex(i) +
          "  " +
          values.join(" ") +
          (isRom
            ? "  " + Array.from(chunk, (_, j) => "?REU"[kind[i + j]]).join("")
            : ""),
      );
    }
    out.textContent = rows.join("\n");
  }

  el("enlarge").onclick = () => {
    el("dialog").showModal();
    if (current) draw(el("large"), current.raster, current.width);
  };

  const displayLayout = inspector(el("layout"), bp, (addr) => {
    el("space").value = "RAM";
    el("address").value = hex(addr);
    memory();
  });
  function frame(d) {
    displayLayout(loaded.name, d, rom);
    const s = d.state;
    el("status").textContent =
      loaded.name +
      " · " +
      d.reason +
      " · " +
      d.count.toLocaleString() +
      " retired";
    el("registers").textContent = [
      "PC",
      "ACC",
      "W1",
      "W2",
      "BANK",
      "PAGE",
      "ADDR",
      "SP",
      "DEV",
      "IN",
      "OUT",
    ]
      .map(
        (k, i) =>
          (i === 4 || i === 8 ? "\n" : "") +
          k +
          " " +
          hex(s[i], [0, 4, 6].includes(i) ? 4 : 2),
      )
      .join(" ");
    el("stack").textContent =
      "Return stack\n" +
      Array.from(
        s.slice(16),
        (v, i) =>
          (i && i % 4 === 0 ? "\n" : "") +
          (s[7] === i ? "▶" : " ") +
          (s[11] & (1 << i) ? hex(v) : "----"),
      ).join(" ");
    el("code").replaceChildren(
      ...d.code.map(({ at, text, kind, line }, i) => {
        const b = document.createElement("button");
        b.textContent = (i ? "  " : "▶ ") + "?REU"[kind] + " " + text;
        b.title = "Toggle breakpoint" + (line ? " · line " + line : "");
        b.disabled = d.running;
        b.dataset.address = at;
        b.onclick = () => {
          const words = breakpointWords();
          const list = words.filter((word) => resolve(word) !== at);
          if (list.length === words.length) list.push(hex(at));
          bp.value = list.join(", ");
          markBreakpoints();
        };
        return b;
      }),
    );
    markBreakpoints();
    const loc = metadata.rows[(d.code[0]?.line || 0) - 1];
    el("location").replaceChildren();
    if (loc) {
      el("location").append(where(loc) + " · " + loc.text);
      if (!dirty())
        for (const call of loc.via || [])
          el("location").append(jump("From " + where(call), call));
    } else
      el("location").textContent =
        "Select an instruction to toggle a breakpoint.";
    if (loc && !dirty() && !d.running && document.activeElement !== source)
      go(loc, false);
    el("highlight").style.setProperty(
      "--current-line",
      loc && loc.file === file && !dirty()
        ? (loc.line - 1) * 20 + "px"
        : "-40px",
    );
    watches();
    draw(el("screen"), d.raster, d.width);
    if (el("dialog").open) draw(el("large"), d.raster, d.width);
    el("paper").textContent = (
      el("paper").textContent +
      Array.from(d.paper, (b) =>
        b === 13 ? "" : b === 12 ? "\n\n" : machine.glyphs[b],
      ).join("")
    ).slice(-65536);
    const trace = el("trace");
    trace.textContent = d.trace.join("\n");
    trace.scrollTop = trace.scrollHeight;
    memory();
    update();
  }

  worker.onerror = (e) => error(e.message);
  worker.onmessage = ({ data: d }) => {
    if (d.listing) {
      el("listing").value = d.listing;
      el("recovered").open = true;
      return;
    }
    if (d.analysis) {
      if (d.action !== "load" && d.id !== ticket) return;
      if (d.action === "load") {
        pending = null;
        nextAction = null;
      }
      showIssues(d.issues);
      const issue = d.issues.find((i) => i.severity === "error");
      if (issue) error("Line " + issue.line + " · " + issue.message);
      else {
        error("");
        if (d.formatted !== undefined) {
          source.value = d.formatted;
          paint();
        }
        shown = d;
        browse();
        if (!d.issues.length) el("issues").textContent = "No diagnostics.";
      }
      update();
      return;
    }
    if (d.error) {
      if (d.action === "load") {
        pending = null;
        nextAction = null;
      }
      error(d.error);
      update();
      return;
    }
    current = d;
    if (d.loaded) {
      watch = null;
      loaded = pending;
      pending = null;
      ({ symbols, rom, kind } = d);
      bp.value = Object.hasOwn(symbols, "DONE") ? "DONE" : "";
      metadata = shown = d.metadata;
      el("refs").replaceChildren();
      el("listing").value = "";
      el("recovered").open = false;
      showIssues(metadata.issues);
      browse();
      const keys = loaded.name.startsWith("trainer")
        ? machine.trainer.keys
        : machine.keys;
      el("key").replaceChildren(
        ...Object.entries(keys).map(
          ([k, v]) => new Option(k + " · " + hex(v, 2), v),
        ),
      );
    }
    if (d.loaded || d.reason === "Reset") el("paper").textContent = "";
    frame(d);
    if (d.loaded && nextAction) {
      const action = nextAction;
      nextAction = null;
      action();
    }
  };
  for (const id of ["run", "pause", "step", "reset", "send"])
    el(id).onclick = () => send(id === "send" ? "key" : id);
  for (const id of ["space", "address", "format"]) el(id).oninput = memory;
  for (const id of ["mode", "wrap", "experimental"]) el(id).oninput = changed;
  source.oninput = () => {
    paint();
    changed();
  };
  el("load").onclick = () => load();
  el("bin").onclick = () => save("iskra.bin", rom);
  el("mask").onclick = () => save("iskra.map", kind);
  el("save").onclick = () => save(file.split("/").pop(), source.value);
  el("import").onclick = () => el("file").click();
  el("file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size >= 1048576) return error("Source must be under 1 MiB");
    try {
      const data = await f.text();
      const next = f.name.endsWith(".json")
        ? JSON.parse(data)
        : { "main.asm": data };
      if (
        !next ||
        !Object.hasOwn(next, "main.asm") ||
        !Object.entries(next).every(
          ([key, v]) => validFile(key) && typeof v === "string",
        )
      )
        throw Error("A project needs main.asm and relative .asm or .inc files");
      if (stock()) mode.value = "standalone";
      showProject(next);
      changed();
    } catch (e) {
      error(e.message);
    } finally {
      el("file").value = "";
    }
  };
  function inspect(action, data, pc, variable) {
    if (pending || current?.running)
      return "Pause the lab and wait for loading to finish.";
    const trainer = data.image === "trainer";
    if (action === "edit") {
      if (
        dirty() &&
        !stock() &&
        !confirm("Replace unsaved edits with the recovered source?")
      )
        return;
      mode.value = trainer ? "trainer-overlay" : "overlay";
      el("wrap").checked = el("experimental").checked = false;
      showProject(data.files);
      const [index, line] = data.loc[pc];
      changed();
      go({ file: Object.keys(data.files)[index], line });
      source.scrollIntoView({ block: "center" });
      return;
    }
    const target = trainer ? "trainer" : "stock";
    const apply = () => {
      if (action === "watch") {
        watch = variable;
        el("space").value = "RAM";
        el("address").value = hex(variable.value);
        memory();
        watches();
        el("watches").scrollIntoView({ block: "center" });
      } else {
        bp.value = hex(pc);
        markBreakpoints();
        if (action === "run") send("run");
        bp.scrollIntoView({ block: "center" });
      }
    };
    if (loaded?.name === target && action !== "run") apply();
    else {
      nextAction = apply;
      mode.value = target;
      load();
    }
  }
  el("explorer").ontoggle = async () => {
    if (!el("explorer").open) return;
    const container = el("research");
    if (container.childNodes.length) return;
    container.textContent = "Opening source…";
    try {
      const { explore } = await import("./iskra-explorer.js");
      explore(
        container,
        async (image) => {
          const bytes = await asset(
            image + ".json",
            import.meta.env.VITE_ISKRA_SOURCES[image],
          );
          const data = JSON.parse(new TextDecoder().decode(bytes));
          if (data.research !== firmware[image].research || data.image !== image)
            throw Error("Firmware revision mismatch");
          if (image === "trainer") {
            const profile = await asset(
              "trainer-coverage.json",
              import.meta.env.VITE_ISKRA_TRAINER,
            );
            data.coverage = JSON.parse(new TextDecoder().decode(profile));
          }
          return data;
        },
        inspect,
        asset,
      );
    } catch (e) {
      container.textContent = e.message;
    }
  };
  if (
    ["trainer", "p7"].includes(
      new URLSearchParams(location.search).get("firmware"),
    )
  )
    el("explorer").open = true;
  const select = el("example");
  for (const item of machine.assembly)
    select.add(new Option(item.source.split("\n")[0].slice(2), item.id));
  select.onchange = () => {
    const item = machine.assembly[select.selectedIndex];
    mode.value = item.mode;
    el("experimental").checked = !!item.experimental;
    showProject({ "main.asm": item.source, ...item.files });
    changed();
  };
  const lesson = new URLSearchParams(location.search).get("lesson");
  const index = machine.assembly.findIndex((item) => item.id === lesson);
  select.selectedIndex = index < 0 ? 2 : index;
  select.onchange();
  load(true);
  root.parentElement.addEventListener("toggle", () => {
    if (!root.parentElement.open) send("pause");
  });
}
