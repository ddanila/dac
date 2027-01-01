import {
  compiler,
  lessons,
  targets,
  controls,
  generated,
  inspectFrame,
  recording,
} from "./iskra-fast.js";
import { inspector } from "./iskra-decimal.js";
import { draw } from "./iskra-display.js";
import { behind, programs, unknown } from "./iskra-segments.js";
import "./iskra-lab.css";

const firmware = import.meta.env.VITE_ISKRA_FIRMWARE;
function stockSymbols(machine) {
  return Object.fromEntries(
    Object.entries(firmware).map(([image, { names, contracts }]) => {
      const notes = new Map(
        machine.firmwareSymbols[image]
          .filter((s) => s.evidence)
          .map((s) => [s.value, s]),
      );
      return [
        image,
        Object.entries(names).map(([pc, name]) => ({
          ...notes.get(+pc),
          type: "label",
          value: +pc,
          name,
          ...(contracts[pc] ? { evidence: contracts[pc] } : {}),
        })),
      ];
    }),
  );
}

const hex = (n, w = 4) => n.toString(16).padStart(w, "0").toUpperCase();
import { profiler } from "./iskra-profile.js";
import { explorer, plotControls } from "./iskra-fractal.js";
import { contact, gameNote, isGame } from "./iskra-controls.js";
import { showHardware } from "./iskra-hardware.js";
function save(name, value) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([value]));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function mount(root, module, machine, asset) {
  root.innerHTML = `
    <p>Run a separate machine, initially 4 KiB. Save your work before reloading.
      <a href="https://github.com/ddanila/iskra-1256/blob/main/docs/fast.md" target="_blank" rel="noopener">FAST guide ↗</a>
      <a href="./iskra-1256/assembly.html" target="_blank" rel="noopener">Programmer’s guide ↗</a>
    </p>
    <details id="lab-explorer"><summary>Firmware explorer · П7 and П10 + П9</summary>
      <div id="lab-research"></div>
    </details>
    <div class="lab-bar" id="lab-tabs" hidden>
      <button data-view="source">Source</button><button data-view="assembly">Assembly</button><button data-view="machine">Machine</button>
    </div>
    <p id="lab-hardware" hidden></p>
    <div class="lab-grid">
      <section>
        <label>Example<select id="lab-example"></select></label>
        <p id="lab-note" hidden></p>
        <label>ROM<select id="lab-mode">
          <option value="standalone">Standalone · empty ROM</option>
          <option value="fast">FAST · standalone ROM</option>
          <option value="linked">Linked assembly</option>
          <option value="stock">П7 · read only</option>
          <option value="trainer">П10 + П9 · read only</option>
          <option value="overlay">П7 · temporary overlay</option>
          <option value="trainer-overlay">П10 + П9 · temporary overlay</option>
        </select></label>
        ${controls}
        <div id="lab-edit">
          <div class="lab-bar">
            <select id="lab-files" aria-label="Project file"></select>
            <button id="lab-new">New file</button>
            <button id="lab-recover">Recover edits</button>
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
        <div id="lab-stepping" class="lab-bar" hidden>
          <button id="lab-back">Back one instruction</button><button id="lab-previous">Previous line</button>
          <button id="lab-rewind">Previous breakpoint</button>
          <label>History <input type="range" id="lab-seek" min="0" max="0"></label>
          <button id="lab-into">Step into</button><button id="lab-over">Step over</button><button id="lab-out">Step out</button>
        </div>
        <p id="lab-status" role="status">Starting…</p>
        <label>Break before · hex or symbol<input id="lab-break" placeholder="0003, DONE"></label>
        <pre id="lab-registers"></pre>
        ${generated}<div id="lab-assembly-at"></div>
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
        <div class="lab-bar"><select id="lab-key" aria-label="Keyboard contact"></select><button id="lab-send">Send key</button>
          <label><input id="lab-paced" type="checkbox"> Original speed</label></div>
        ${recording}
        ${plotControls}
        <h3>Memory</h3>
        <div class="lab-bar">
          <select id="lab-space" aria-label="Memory space"><option>RAM</option><option>ROM</option><option hidden>Program SRAM</option></select>
          <input id="lab-address" aria-label="Hex memory address" value="0000" maxlength="4">
          <select id="lab-format" aria-label="Display format"><option>Hex</option><option>Octal</option><option>Characters</option></select>
        </div>
        <pre id="lab-watches" hidden></pre>
        <details id="lab-layout"><summary>Live data structures</summary></details>
        <pre id="lab-memory"></pre>
        <p>R retained · E experimental · U user · ? unknown</p>
        <div class="lab-bar"><button id="lab-bin">Save ROM</button><button id="lab-mask">Save byte map</button></div>
        <details id="lab-profile" hidden><summary>Execution profile</summary>
          <label>Open circuit trace <input id="lab-circuit" type="file" accept=".json"></label>
          <output id="lab-comparison"></output>
          <div class="lab-bar"><button id="lab-profile-json">JSON</button><button id="lab-profile-csv">CSV</button></div>
          <button id="lab-pin">Pin run for comparison</button><div id="lab-costs"></div></details>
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
  const linked = () => ["fast", "linked"].includes(mode.value);
  let entry = "main.asm",
    // The loaded project as its segments, and the one in program RAM
    active = [],
    activeBuild,
    nextBuild,
    // The last project that was compiled, and the segment that is on show
    preview,
    seen,
    // What the Iskra recorded, and the recorded program that runs in place of the project
    made,
    maker;
  // Only the monitor leaves the tape behind a program, and only it loads segments.
  const booted = () =>
    !!el("data").value ||
    /^\s*segment\s*(?:\/\/.*)?$/m.test(projectFiles()[entry] ?? "");
  const options = () => ({
    ...(el("strict").checked ? {} : { strict: false }),
    entry,
    version: 1,
    opt: el("opt").value === "s" ? "s" : +el("opt").value,
    kib: +el("kib").value,
    ...(targets[el("target").value].cassette
      ? {
          target: el("target").value,
          boot: el("boot").checked || booted(),
          ...(el("data").value ? { data: el("data").value } : {}),
        }
      : {}),
    args: el("args").value.trim()
      ? el("args")
          .value.trim()
          .split(/[,\s]+/)
          .map((s) =>
            s.includes(".") || !Number.isSafeInteger(Number(s)) ? s : Number(s),
          )
      : [],
  });
  const stock = () => ["stock", "trainer"].includes(mode.value);
  const snapshot = () => ({
    files: stock() ? {} : projectFiles(),
    name: mode.value,
    ...(linked() ? options() : {}),
    wrap: el("wrap").checked,
    experimental: el("experimental").checked,
  });
  const dirty = () =>
    !loaded || JSON.stringify(snapshot()) !== JSON.stringify(loaded);
  const error = (text) => (el("error").textContent = text);

  const showProfile = profiler(el, go);
  const fractal = explorer(
    el,
    lessons.find((l) => l.entry === "mandelbrot.fast").files["mandelbrot.fast"],
    (text) => {
      if (file !== entry) openFile(entry);
      source.value = text;
      paint();
      changed();
      nextAction = () => send("run");
      load();
    },
    save,
    module,
  );
  function showMade() {
    el("made").hidden = !made;
    if (!made) return;
    const { sizes, tape } = made;
    const same =
      maker?.length === tape.length && maker.every((x, i) => x === tape[i]);
    el("made-text").textContent =
      "The Iskra recorded " +
      (sizes.length > 1 ? sizes.length + " segments" : "a program") +
      " · " +
      sizes.map((n) => n.toLocaleString()).join(" + ") +
      " bytes" +
      (maker
        ? same
          ? " · identical to the compiler that made it"
          : " · different from the compiler that made it"
        : "");
    // Only a compiler that has read its own source makes another one.
    el("made-load").hidden = !loaded?.data || loaded.data !== loaded.entry;
    el("made-load").disabled = !!pending || !!current?.running;
  }
  function update() {
    el("edit").hidden = stock();
    el("fast").hidden = !linked();
    el("recover").hidden = !linked();
    const target = targets[el("target").value];
    showHardware(
      el("hardware"),
      stock() ? "" : linked() && target.cassette ? "card" : "rom",
    );
    el("boot-label").hidden = !target.cassette;
    el("data-label").hidden = !target.cassette;
    el("boot").disabled = linked() && booted();
    if (el("boot").disabled && target.cassette) el("boot").checked = true;
    el("kib").disabled = target.ram.length === 1;
    el("tape-save").hidden = el("insert-label").hidden = !preview?.debug.tape;
    el("insert").disabled = !!pending || !!current?.running;
    showMade();
    for (const id of ["back", "previous", "rewind", "seek"])
      el(id).disabled =
        !activeBuild || !!current?.running || !!pending || !current?.count;
    el("profile").hidden = !activeBuild || !current?.profile;
    el("seek").min = current?.earliest || 0;
    el("seek").max = current?.count || 0;
    el("seek").value = el("seek").max;
    el("example").disabled = mode.disabled = !!pending;
    el("import").disabled = !!pending;
    el("results").hidden = !linked() || !preview;
    el("tabs").hidden = !linked();
    root.classList.toggle("fast-project", linked());
    el("stepping").hidden = !activeBuild;
    for (const id of ["into", "over", "out"])
      el(id).disabled = !activeBuild || !!pending || !!current?.running;
    el("compile").disabled = !!pending || !!current?.running;
    el("toggle").disabled = !activeBuild || dirty() || !!current?.running;
    el("lint").hidden = el("tidy").hidden = linked();
    for (const id of ["wrap", "experimental"])
      el(id).parentNode.hidden = linked();
    source.setAttribute(
      "aria-label",
      file.endsWith(".fast") ? "FAST source" : "Assembly source",
    );
    el("disassemble").disabled = !loaded || !!pending;
    if (dirty()) el("highlight").style.removeProperty("--current-line");
    el("load").textContent = stock()
      ? "Load firmware"
      : linked()
        ? "Compile & load"
        : "Assemble & load";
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
    const data = el("data").value;
    el("data").replaceChildren(
      new Option("nothing", ""),
      ...Object.keys(files).map((name) => new Option(name, name)),
    );
    el("data").value = Object.hasOwn(files, data) ? data : "";
  };
  const names = new Set(["CALL", ...machine.instructions.map((i) => i.name)]);
  const keywords = new Set(
    "byte word bool integer sbyte long fixed decimal fraction record string table page proc return while for to downto repeat until end if else extern import export const and or xor not mod shl shr asm segment restart".split(
      " ",
    ),
  );
  function paint() {
    const lines = source.value.split("\n");
    el("numbers").textContent = lines.map((_, i) => i + 1).join("\n");
    const layer = el("highlight");
    if (source.value.length > 65536) layer.textContent = source.value + "\n";
    else {
      const fragment = document.createDocumentFragment();
      for (const token of source.value.split(
        file.endsWith(".fast")
          ? /(\/\/[^\n]*|"[^"]*"|\b(?:0x[0-9a-f]+|\d+(?:\.\d+)?)\b|[a-z_]\w*)/gi
          : /(;[^\n]*|'[^']'|"[^"]*"|\$[\da-f]+|\b\d+\b|\.?[a-z_]\w*(?:\.\w+)*:?)/gi,
      )) {
        if (!token) continue;
        const group =
          token.startsWith(";") || token.startsWith("//")
            ? "note"
            : token.endsWith(":")
              ? "label"
              : file.endsWith(".fast")
                ? keywords.has(token)
                  ? "instruction"
                  : /^["\d]/.test(token)
                    ? "number"
                    : ""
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
    if (file.endsWith(".fast")) {
      el("hint").textContent =
        "Ctrl+Space completes names · F12 opens a declaration";
      return;
    }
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
    source.setAttribute(
      "aria-label",
      file.endsWith(".fast") ? "FAST source" : "Assembly source",
    );
    chooser.value = name;
    el("highlight").style.removeProperty("--current-line");
    paint();
  }
  function showProject(next) {
    files = Object.assign(Object.create(null), next);
    file = entry = linked() ? entry : "main.asm";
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
    if (!linked() && !stock() && source.value.length < 65536)
      debounce = setTimeout(() => analyze("lint"), 450);
  }
  source.addEventListener("keydown", (event) => {
    if (
      !file.endsWith(".fast") ||
      !(event.key === "F12" || (event.ctrlKey && event.code === "Space"))
    )
      return;
    event.preventDefault();
    const prefix =
      source.value.slice(0, source.selectionStart).match(/\w+$/)?.[0] || "";
    const word =
      prefix +
      (source.value.slice(source.selectionStart).match(/^\w+/)?.[0] || "");
    const names = new Set(keywords);
    for (const [name, text] of Object.entries(projectFiles())) {
      if (!name.endsWith(".fast")) continue;
      for (const [i, line] of text.split("\n").entries()) {
        const match = line.match(
          /^\s*(?:export\s+)?(?:proc|byte|word|bool|integer|sbyte|long|fixed|decimal|record|string|table|page|const)\s+(\w+)/,
        );
        if (!match) continue;
        names.add(match[1]);
        if (event.key === "F12" && word === match[1])
          return go({ file: name, line: i + 1 });
      }
    }
    if (event.key === "F12") return;
    const options = [...names].filter((n) => n.startsWith(prefix));
    if (options.length === 1) {
      source.setRangeText(
        options[0],
        source.selectionStart - prefix.length,
        source.selectionStart - prefix.length + word.length,
        "end",
      );
      source.oninput();
    } else el("hint").textContent = options.join(" · ");
  });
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
    return /^(?:[\w-]+\/)*[\w.-]+\.(?:asm|inc|fast)$/i.test(name);
  }
  el("bundle").onclick = () =>
    save(
      "iskra-project.json",
      JSON.stringify(
        linked()
          ? { ...options(), files: projectFiles(), breakpoints: bp.value }
          : projectFiles(),
        null,
        2,
      ),
    );
  el("tidy").onclick = () => analyze("format");
  el("lint").onclick = () => analyze("lint");
  el("search").oninput = browse;
  el("disassemble").onclick = () =>
    worker.postMessage({ action: "disassemble" });

  el("download").onclick = () => save("disassembly.asm", el("listing").value);
  function showBuild(project, n = 0) {
    preview = project;
    const parts = programs(project);
    const b = (seen = parts[n]);
    el("segment-label").hidden = parts.length < 2;
    el("segment").replaceChildren(
      ...parts.map(({ link }, i) => {
        const used = (link.capacity - link.free).toLocaleString();
        const text = `${i + 1} · ${used} of ${link.capacity?.toLocaleString()} bytes`;
        return new Option(text, i, i === n, i === n);
      }),
    );
    el("results").hidden = !b;
    el("assembly").value = b?.source || "";
    el("assembly-at").textContent = "";
    const passes = new Set(b?.debug.decisions);
    el("optimizations").hidden = !passes.size;
    el("passes").replaceChildren(
      ...Array.from(passes, (decision) => {
        const item = document.createElement("li");
        item.textContent = decision;
        return item;
      }),
    );
    if (b)
      el("build").textContent =
        (parts.length > 1 ? "Segment " + (n + 1) + " · " : "") +
        ((b.link.capacity || 16384) - b.link.free) +
        (b.link.capacity ? " executable RAM bytes · " : " ROM bytes · ") +
        b.link.cells.length +
        " scalar cells · " +
        b.link.pages.length +
        " array pages · depth " +
        b.link.depth;
  }
  const compile = compiler(
    module,
    el,
    (build, load) => {
      showBuild(build);
      showIssues([]);
      if (!load) {
        pending = null;
        update();
        return;
      }
      if (inserted) {
        const tape = inserted;
        inserted = null;
        if (
          !build.debug.tape ||
          tape.length !== build.debug.tape.length ||
          tape.some((x, i) => x !== build.debug.tape[i])
        ) {
          pending = null;
          update();
          return error("Tape does not match the edited project");
        }
        build.debug.tape = Array.from(tape);
      }
      build.boot = !!pending?.boot;
      build.cassette = cassette;
      nextBuild = build;
      worker.postMessage({ action: "load", build, mode: 0, trainer: false });
    },
    (message) => {
      pending = null;
      nextAction = null;
      nextBuild = null;
      inserted = null;
      error(message);
      update();
      el("build").textContent = "No new image loaded";
      const issue = message.match(/^([^:]+):(\d+): (.*)$/);
      if (issue)
        showIssues([
          {
            file: issue[1],
            line: +issue[2],
            column: 1,
            severity: "error",
            code: "FAST",
            message: issue[3],
          },
        ]);
    },
  );
  el("compile").onclick = () => load(false, false);
  el("segment").onchange = () => showBuild(preview, +el("segment").value);
  let inserted, importedFiles, cassette;
  let contacts = {},
    typed = null,
    spaced = false;
  el("insert").onchange = async () => {
    const f = el("insert").files[0];
    el("insert").value = "";
    if (!f) return;
    const expected = preview?.debug.tape;
    if (f.size !== expected?.length)
      return error("Tape length differs from the compiled image");
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (bytes.some((b, i) => b !== expected[i]))
      return error(
        "Tape differs from the compiled image. Open its matching project first.",
      );
    inserted = bytes;
    el("boot").checked = true;
    load();
  };
  el("tape-save").onclick = () =>
    save("program.tap", Uint8Array.from(preview.debug.tape));
  el("circuit").onchange = async () => {
    const input = el("circuit").files[0];
    el("circuit").value = "";
    if (!input) return;
    try {
      const build = active[0];
      const trace = JSON.parse(await input.text());
      const digest = await crypto.subtle.digest(
        "SHA-256",
        Uint8Array.from(build.bytes),
      );
      if (
        build !== active[0] ||
        trace.version !== 1 ||
        !Array.isArray(trace.pcs) ||
        trace.image !==
          Array.from(new Uint8Array(digest), (n) =>
            n.toString(16).padStart(2, "0"),
          ).join("") ||
        JSON.stringify(trace.initial) !== JSON.stringify(build.debug.initial)
      )
        throw Error("Trace does not match the loaded image and arguments");
      const first = trace.firstDifference;
      const pc = trace.pcs.at(-1),
        // The addresses do not say which segment they belong to.
        loc = active.length === 1 && build.debug.pcs[pc];
      el("comparison").textContent = first
        ? "First difference at step " +
          first.step +
          " · " +
          first.reference +
          " / " +
          first.edge
        : trace.pcs.length + " matching retirements · " + trace.stop;
      if (loc?.line && !dirty()) go(loc);
    } catch (e) {
      error(e.message);
    }
  };
  el("profile-json").onclick = () =>
    save("profile.json", JSON.stringify(current.profile, null, 2));
  el("profile-csv").onclick = () =>
    save(
      "profile.csv",
      [
        (active.length > 1 ? "segment," : "") +
          "pc,procedure,file,line,instructions,ticks,inclusive",
        ...current.profile.map(({ segment, ...r }) =>
          [...(active.length > 1 ? [segment] : []), ...Object.values(r)].join(
            ",",
          ),
        ),
      ].join("\n"),
    );
  const suffix = () =>
    preview.segments?.length ? "-" + (+el("segment").value + 1) : "";
  el("asm-save").onclick = () =>
    save("generated" + suffix() + ".asm", seen.source);
  for (const key of ["link", "debug"])
    el(key + "-save").onclick = () =>
      save(
        "program" + suffix() + "." + key + ".json",
        JSON.stringify(seen[key], null, 2),
      );
  el("assembly").onclick = () => {
    if (!activeBuild || dirty() || preview !== active[0]) return;
    const row = el("assembly")
      .value.slice(0, el("assembly").selectionStart)
      .split("\n").length;
    const pc = Object.keys(seen.debug.lines).find(
      (a) => seen.debug.lines[a] === row,
    );
    const loc = seen.debug.pcs[pc];
    if (loc?.line) go(loc, false);
  };
  el("tabs").onclick = (e) => {
    if (e.target.dataset.view) root.dataset.view = e.target.dataset.view;
  };
  root.dataset.view = "source";
  for (const id of ["into", "over", "out"]) el(id).onclick = () => send(id);
  el("target").oninput = () => {
    const target = targets[el("target").value];
    if (!target.ram.includes(+el("kib").value))
      el("kib").value = String(target.ram[0]);
    if (!target.cassette) el("boot").checked = false;
    changed();
  };
  el("made-save").onclick = () => save("recorded.tap", made.tape);
  el("made-load").onclick = () => {
    maker = made.tape;
    const source = behind(active[0].debug.tape);
    worker.postMessage({
      action: "insert",
      tape: Uint8Array.from([...maker, ...source]),
    });
  };
  for (const id of ["opt", "kib", "args", "boot", "strict", "data"])
    el(id).oninput = changed;
  el("toggle").onclick = () => {
    const line = source.value
      .slice(0, source.selectionStart)
      .split("\n").length;
    const targets = [];
    // What the segments share has an address in each of them.
    for (const [n, { debug }] of active.entries()) {
      let previous;
      for (const [pc, loc] of Object.entries(debug.pcs)) {
        const from = original(loc);
        const statement = loc.statement + (from ? " " + where(from) : "");
        const here = [loc, from].some(
          (x) => x?.file === file && x.line === line,
        );
        if (here && previous !== statement) targets.push(place(n, +pc));
        previous = statement;
      }
    }
    if (!targets.length) return error("No executable code on this line");
    const words = new Set(breakpointWords());
    const remove = targets.every((x) => words.has(x));
    targets.forEach((x) => (remove ? words.delete(x) : words.add(x)));
    bp.value = [...words].join(", ");
    markBreakpoints();
    error("");
  };
  function load(first = false, install = true) {
    clearTimeout(debounce);
    ++ticket;
    pending = snapshot();
    if (linked()) {
      if (
        pending.args.some(
          (n) =>
            !Number.isSafeInteger(n) &&
            !/^[0-9]{1,16}$/.test(n) &&
            !/^[+-]?\d+\.\d+$/.test(n),
        )
      ) {
        pending = null;
        error("Use integers or decimal fractions for main arguments.");
        update();
        return;
      }
      if (first)
        worker.postMessage({
          module,
          isa: machine.instructions,
          catalog: stockSymbols(machine),
          action: "init",
        });
      error("");
      update();
      compile(pending, install);
      return;
    }
    nextBuild = null;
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
  // The line of a procedure whose copy stands in place of a call
  const original = (loc) =>
    loc.inline && { file: loc.originalFile ?? loc.file, line: loc.original };
  const breakpointWords = () =>
    bp.value
      .toUpperCase()
      .split(/[\s,]+/)
      .filter(Boolean);
  // A breakpoint is an address or a symbol, and counts in every segment. A number and a
  // colon before it choose one of them.
  const place = (n, at) =>
    active.length > 1 && at >= active[0].debug.origin
      ? n + 1 + ":" + hex(at)
      : hex(at);
  function resolve(word) {
    const [, n, name] = word.match(/^(?:(\d+):)?(.*)$/);
    const chosen = active.length > 1 && n ? active[n - 1] : undefined;
    if (n && !chosen) return [{ at: NaN }];
    const found = [];
    if (active.length > 1) {
      for (const [i, b] of active.entries())
        if ((!chosen || b === chosen) && Object.hasOwn(b.symbols, name))
          found.push({ n: i, at: b.symbols[name] });
    } else if (Object.hasOwn(symbols, name)) found.push({ at: symbols[name] });
    if (found.length) return found;
    const at = /^\$?[0-9A-F]{1,4}$/.test(name)
      ? parseInt(name.replace("$", ""), 16)
      : NaN;
    return [{ n: chosen && n - 1, at }];
  }
  const stops = (word, n, at) =>
    resolve(word).some((x) => x.at === at && (x.n ?? n) === n);
  function markBreakpoints() {
    const words = breakpointWords();
    for (const b of el("code").children)
      b.setAttribute(
        "aria-pressed",
        String(
          words.some((word) =>
            stops(word, current.segment, Number(b.dataset.address)),
          ),
        ),
      );
  }
  bp.oninput = markBreakpoints;
  function send(action) {
    error("");
    const breaks = { all: [], segments: active.map(() => []) };
    if (action === "run" || action === "key" || action === "rewind") {
      for (const word of breakpointWords()) {
        for (const { n, at } of resolve(word)) {
          if (!(at >= 0 && at < 16384))
            return error("Invalid breakpoint · " + word);
          (breaks.segments[n] ?? breaks.all).push(at);
        }
      }
    }
    worker.postMessage({
      action,
      breaks,
      target: +el("seek").value,
      key: Number(el("key").value),
    });
  }

  function memory() {
    if (!current) return;
    const space = el("space");
    space.options[2].hidden = !current.program;
    if (!current.program && space.selectedIndex === 2) space.value = "RAM";
    const isRom = space.value === "ROM",
      program = space.selectedIndex === 2,
      origin = program ? current.origin : 0,
      data = program ? current.program : isRom ? rom : current.ram;
    const addr = el("address").value,
      start = parseInt(addr, 16) - origin;
    const out = el("memory");
    if (!/^[a-f\d]{1,4}$/i.test(addr) || start < 0 || start >= data.length) {
      out.textContent =
        "Range " + hex(origin) + "–" + hex(origin + data.length - 1);
      return;
    }
    const rows = [];
    for (let i = start; i < Math.min(start + 64, data.length); i += 8) {
      const chunk = data.slice(i, i + 8);
      const values = Array.from(chunk, (v, j) => {
        if ((program && !current.initialized[i + j]) || (isRom && !kind[i + j]))
          return "??";
        return el("format").value === "Octal"
          ? v.toString(8).padStart(3, "0")
          : el("format").value === "Characters"
            ? machine.glyphs[v] || "·"
            : hex(v, 2);
      });
      rows.push(
        hex(origin + i) +
          "  " +
          values.join(" ") +
          (isRom
            ? "  " + Array.from(chunk, (_, j) => "?REU"[kind[i + j]]).join("")
            : program
              ? "  EXEC"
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
      " retired" +
      (active.length < 2
        ? ""
        : d.segment < 0
          ? " · unknown program"
          : " · segment " + (d.segment + 1) + " of " + active.length) +
      (d.zones ? " · tape zone " + d.zone + " of " + d.zones : "");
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
          const list = words.filter((word) => !stops(word, d.segment, at));
          if (list.length === words.length) list.push(place(d.segment, at));
          bp.value = list.join(", ");
          markBreakpoints();
        };
        return b;
      }),
    );
    markBreakpoints();
    const point = activeBuild?.debug.pcs[s[0]];
    // The compiler links libraries that are no files of the project.
    const loc = activeBuild
      ? point?.line && Object.hasOwn(loaded.files, point.file)
        ? {
            ...point,
            text: loaded.files[point.file].split("\n")[point.line - 1],
          }
        : null
      : metadata.rows[(d.code[0]?.line || 0) - 1];
    el("location").replaceChildren();
    if (loc) {
      el("location").append(where(loc) + " · " + loc.text);
      if (!dirty())
        for (const call of loc.via || [])
          el("location").append(jump("From " + where(call), call));
      const from = activeBuild && original(loc);
      if (from && !dirty())
        el("location").append(
          jump("In " + loc.inline + " · " + where(from), from),
        );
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
    fractal(loaded?.files?.["mandelbrot.fast"], d, !pending && !dirty());
    if (activeBuild) inspectFrame(el, activeBuild, d);
    else watches();
    draw(el("screen"), d.raster, d.width);
    if (el("dialog").open) draw(el("large"), d.raster, d.width);
    el("paper").textContent = (
      (d.fast ? "" : el("paper").textContent) +
      Array.from(d.paper, (b) =>
        b === 13 ? "" : b === 12 ? "\n\n" : machine.glyphs[b],
      ).join("")
    ).slice(-65536);
    if (d.profile) showProfile(d.profile);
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
        nextBuild = null;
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
        nextBuild = null;
        pending = null;
        nextAction = null;
      }
      error(d.error);
      update();
      return;
    }
    current = d;
    if (d.loaded) made = maker = null;
    if (d.made !== undefined) made = d.made;
    if (d.loaded) {
      watch = null;
      el("comparison").textContent = "";
      active = programs(nextBuild);
      showBuild(nextBuild);
      nextBuild = null;
      loaded = pending;
      pending = null;
      ({ symbols, rom, kind } = d);
      activeBuild = active[d.segment];
      if (!activeBuild || importedFiles !== JSON.stringify(loaded.files))
        bp.value = !activeBuild && Object.hasOwn(symbols, "DONE") ? "DONE" : "";
      importedFiles = null;
      metadata = shown = d.metadata;
      el("refs").replaceChildren();
      el("listing").value = "";
      el("recovered").open = false;
      showIssues(metadata.issues);
      browse();
      const keys = loaded.name.startsWith("trainer")
        ? machine.trainer.keys
        : { ...machine.keys, ПУСК: 81 };
      contacts = keys;
      el("paced").checked = isGame(loaded.files);
      el("paced").onchange();
      el("key").replaceChildren(
        ...Object.entries(keys).map(
          ([k, v]) => new Option(k + " · " + hex(v, 2), v),
        ),
      );
    } else if (d.metadata) {
      // Another segment is in program RAM.
      activeBuild = active[d.segment] ?? unknown(active[0]);
      ({ symbols, rom, kind } = d);
      metadata = shown = d.metadata;
      browse();
      if (el("listing").value) worker.postMessage({ action: "disassemble" });
      if (preview === active[0] && active[d.segment])
        showBuild(preview, d.segment);
    }
    if (d.loaded || ["Reset", "Cassette inserted"].includes(d.reason))
      el("paper").textContent = "";
    frame(d);
    if (typed && !d.running) {
      if (d.state[12]) sendTyped();
      else typed = null;
    }
    if (d.loaded && nextAction) {
      const action = nextAction;
      nextAction = null;
      action();
    }
  };
  el("seek").onchange = () => send("seek");
  for (const id of [
    "run",
    "pause",
    "step",
    "reset",
    "send",
    "back",
    "previous",
    "rewind",
  ])
    el(id).onclick = () => send(id === "send" ? "key" : id);
  // The CRT of either size takes keys for the program. One that comes while the program
  // computes waits until it asks.
  for (const id of ["enlarge", "dialog"]) {
    el(id).onkeydown = (event) => {
      if (!current || (!current.running && el("send").disabled)) return;
      const code = contact(event, loaded?.files, contacts);
      if (code === undefined) return;
      event.preventDefault();
      if (event.code === "Space") spaced = true;
      typed = { code, place: event.code, held: event.repeat };
      if (!current.running) sendTyped();
    };
    el(id).onkeyup = (event) => {
      // A button would take the space bar for a click.
      if (event.code === "Space" && spaced) {
        event.preventDefault();
        spaced = false;
      }
      if (typed?.held && typed.place === event.code) typed = null;
    };
  }
  function sendTyped() {
    el("key").value = typed.code;
    typed = null;
    send("key");
  }
  el("paced").onchange = () =>
    worker.postMessage({ action: "pace", paced: el("paced").checked });
  el("space").oninput = () => {
    el("address").value = hex(
      el("space").selectedIndex === 2 ? current.origin : 0,
    );
    memory();
  };
  for (const id of ["address", "format"]) el(id).oninput = memory;
  for (const id of ["wrap", "experimental"]) el(id).oninput = changed;
  mode.oninput = () => {
    if (
      linked() &&
      ((mode.value === "fast") !== entry.endsWith(".fast") ||
        (entry === "main.asm" &&
          !Object.values(projectFiles()).some((s) => s.includes(".proc "))))
    ) {
      if (
        JSON.stringify(loaded?.files) !== JSON.stringify(projectFiles()) &&
        !confirm("Open an example and replace the current edits?")
      ) {
        mode.value = entry.endsWith(".fast") ? "fast" : "standalone";
        update();
        return;
      }
      select.value = mode.value === "fast" ? "fast-0" : "fast-5";
      select.onchange();
      return;
    }
    if (!stock()) {
      const ext = mode.value === "fast" ? ".fast" : ".asm";
      entry =
        Object.keys(projectFiles()).find((k) => k.endsWith(ext)) ||
        "main" + ext;
      if (!Object.hasOwn(files, entry))
        files[entry] =
          ext === ".fast"
            ? "proc main(): byte\n    return 42\nend\n"
            : "done:\n    JMP done\n";
      if (!linked() && !Object.hasOwn(files, "main.asm"))
        files["main.asm"] = files[entry];
      if (!linked()) entry = "main.asm";
      refreshFiles();
      openFile(entry);
    }
    changed();
  };
  const recovery = "iskra.fast.draft.v1";
  el("recover").onclick = () => {
    try {
      const draft = JSON.parse(localStorage.getItem(recovery));
      if (!draft) return error("No saved edits in this browser");
      if (
        !dirty() ||
        confirm("Replace current edits with the last saved draft?")
      ) {
        openLinked(draft);
        bp.value = draft.breakpoints || "";
      }
    } catch {
      error("Cannot read the saved draft");
    }
  };
  source.oninput = () => {
    if (linked())
      try {
        localStorage.setItem(
          recovery,
          JSON.stringify({
            ...options(),
            files: projectFiles(),
            breakpoints: bp.value,
          }),
        );
      } catch {
        error("Browser storage unavailable. Save the project to keep edits.");
      }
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
        : f.name.endsWith(".fi")
          ? { entry: "main.fast", files: { "main.fast": data } }
          : f.name.endsWith(".fast")
            ? { entry: f.name, files: { [f.name]: data } }
            : { "main.asm": data };
      if (next?.files && Object.hasOwn(next.files, next.entry)) {
        if (
          !Object.entries(next.files).every(
            ([k, v]) => validFile(k) && typeof v === "string",
          )
        )
          throw Error("Invalid project file");
        openLinked(next);
        return;
      }
      if (
        !next ||
        !Object.hasOwn(next, "main.asm") ||
        !Object.entries(next).every(
          ([key, v]) => validFile(key) && typeof v === "string",
        )
      )
        throw Error("A project needs main.asm and relative .asm or .inc files");
      mode.value = "standalone";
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
          if (
            data.research !== firmware[image].research ||
            data.image !== image
          )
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
  function openLinked(spec) {
    if (
      !Object.hasOwn(targets, spec.target ?? "rom") ||
      !targets[spec.target ?? "rom"].ram.includes(spec.kib ?? 4) ||
      !Array.isArray(spec.args ?? []) ||
      ![0, 1, 2, "s"].includes(spec.opt ?? 2) ||
      (spec.version ?? 1) !== 1 ||
      (spec.data && !Object.hasOwn(spec.files, spec.data)) ||
      !/\.(?:fast|asm)$/.test(spec.entry)
    )
      throw Error("Invalid project settings");
    el("strict").checked = spec.strict !== false;
    entry = spec.entry;
    mode.value = entry.endsWith(".fast") ? "fast" : "linked";
    el("opt").value = String(spec.opt ?? 2);
    el("target").value = spec.target || "rom";
    el("boot").checked = !!spec.boot;
    el("kib").value = String(spec.kib ?? 4);
    el("args").value = (spec.args || []).join(", ");
    el("wrap").checked = el("experimental").checked = false;
    showProject(spec.files);
    el("data").value = spec.data ?? "";
    note(spec.note ?? gameNote(spec.files));
    bp.value = spec.breakpoints || "";
    importedFiles = JSON.stringify(spec.files);
    cassette = spec.cassette;
    el("build").textContent = "";
    changed();
  }
  function note(text = "") {
    el("note").textContent = text;
    el("note").hidden = !text;
  }
  const select = el("example");
  for (const item of machine.assembly)
    select.add(new Option(item.source.split("\n")[0].slice(2), item.id));
  for (const [i, l] of lessons.entries())
    select.add(new Option("FAST · " + l.title, "fast-" + i));
  select.onchange = () => {
    if (select.value.startsWith("fast-"))
      return openLinked(lessons[+select.value.slice(5)]);
    note();
    const item = machine.assembly[select.selectedIndex];
    mode.value = item.mode;
    el("experimental").checked = !!item.experimental;
    showProject({ "main.asm": item.source, ...item.files });
    changed();
  };
  const lesson = new URLSearchParams(location.search).get("lesson");
  const index = machine.assembly.findIndex((item) => item.id === lesson);
  select.selectedIndex = index < 0 ? 2 : index;
  if (lesson && lessons.some((_, i) => lesson === "fast-" + i))
    select.value = lesson;
  select.onchange();
  load(true);
  root.parentElement.addEventListener("toggle", () => {
    if (!root.parentElement.open) send("pause");
  });
  return { openLinked };
}
