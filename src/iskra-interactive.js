import config from "./iskra-interactive.json";
import { encode, listing, dictionary } from "./iskra-contacts.js";
import { draw } from "./iskra-display.js";
import "./iskra-interactive.css";

const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => parseInt(h, 16));
const errors = [
  "",
  "Syntax",
  "Line too long",
  "Number outside range",
  "Source full",
  "Unmatched block",
  "Code full",
  "Array or index",
  "Expression too deep",
  "No paused program",
  "Procedure or call depth",
  "Division by zero",
  "Invalid name",
  "Name slots full",
];

export function mountInteractive(root, module, machine, selected, open) {
  root.hidden = false;
  root.innerHTML = `
    <div class="fi-heading"><h2>FAST Interactive</h2><span>Modern ROM · 16 KiB · original processor</span></div>
    <div class="fi-grid">
      <section>
        <div class="fi-tools">
          <label>Example <select id="fi-example"></select></label>
          <button id="fi-insert">Open example</button>
        </div>
        <label for="fi-source">FAST source</label>
        <label><input id="fi-strict" type="checkbox" checked> Require declarations</label>
        <div class="fi-editor"><pre id="fi-color" aria-hidden="true"></pre>
        <textarea spellcheck="false" id="fi-source" rows="14" wrap="off"></textarea></div>
        <div class="fi-tools">
          <button id="fi-load">Load into Iskra</button>
          <button id="fi-save">Save source</button>
          <button id="fi-file">Open file</button><button id="fi-import">Convert numbered source</button>
          <input type="file" id="fi-upload" hidden>
          <button id="fi-native">Open in native FAST</button>
        </div>
        <small id="fi-dirty"></small>
        <details><summary>Source in RAM</summary><pre id="fi-program"></pre></details>
      </section>
      <section>
        <canvas id="fi-crt" width="1024" height="384" aria-label="Interactive display"></canvas>
        <pre id="fi-screen" aria-live="polite"></pre>
        <div class="fi-tools">
          <button id="fi-run">Run</button><button id="fi-stop">Stop</button>
          <button id="fi-step">Step</button><button id="fi-cont">Continue</button>
          <button id="fi-list">List</button><button id="fi-mem">Memory</button>
          <button id="fi-new">New</button>
        </div>
        <output id="fi-status" role="status"></output>
        <form class="fi-tools" id="fi-form"><input id="fi-line" aria-label="Keyboard line" autocomplete="off" placeholder="4 for index = 1 to 30 or =total"><button>Enter</button></form>
        <div id="fi-pad" class="fi-tools"></div>
        <div class="fi-tools"><label>Line <input id="fi-at" type="number" min="1" max="199" value="4"></label>
          <button id="fi-break">Toggle breakpoint</button><span id="fi-breaks"></span>
        </div>
        <div id="fi-usage"></div><small id="fi-timing"></small>
        <pre id="fi-arrays"></pre>
        <details open><summary>Variables</summary><output id="fi-vars"></output></details>
      </section>
    </div>
    <details><summary>Keyboard guide</summary>
      <p>Run or Step loads changed source through key contacts. Lines are numbered 2, 4, … in RAM. Use explicit numbers 1–199 to control placement. Enter a line number alone to delete it. Enter =total to see total, or ?total=7 to change it. Breakpoints pause before the selected statement. Editing cancels a pause.</p>
      <p>INPUT expects a number and Enter. KEY reads one contact. In Calculator enter a number, press an operator on the keypad, then enter another number. In Guess the number, + means higher and − means lower.</p>
      <p>Words wrap at 65536. BYTE X narrows X. Four slots hold byte arrays or decimals. Longer names and static locals receive short aliases. Type keywords with spaces. Programs are local to this tab until you save the source.</p>
    </details>`;
  const el = (id) => root.querySelector("#fi-" + id);
  const c = new WebAssembly.Instance(module).exports;
  c._initialize();
  c.configure(4);
  const view = (ptr, size) => new Uint8Array(c.memory.buffer, ptr, size);
  view(c.lab_rom(), 16384).set(unhex(config.rom));
  view(c.lab_kind(), 16384).set(unhex(config.mask));
  c.lab_reset();
  const ram = view(c.lab_ram(), 4096);
  const cell = (k) => ram[config.cells[k]];
  const source = el("source"),
    example = el("example"),
    input = el("line");
  for (const [k, v] of Object.entries(config.programs))
    example.add(new Option(v.title, k));
  if (Object.hasOwn(config.programs, selected)) example.value = selected;
  let loaded = "",
    queue = [],
    running = false,
    waiting = false,
    stop = false,
    sync = null;
  const status = (t) => (el("status").textContent = t);
  let info = {},
    worker,
    preparing = false,
    loadedStrict = true,
    steps = 0;
  const strict = el("strict");
  function adapt(text, legacy = false) {
    worker ??= new Worker(new URL("./iskra-fast.worker.js", import.meta.url), {
      type: "module",
    });
    return new Promise((resolve, reject) => {
      worker.onerror = (e) => {
        worker.terminate();
        worker = null;
        reject(Error(e.message));
      };
      worker.onmessage = ({ data }) =>
        data.error ? reject(Error(data.error)) : resolve(data.result);
      worker.postMessage({
        base: new URL(
          import.meta.env.BASE_URL + "iskra-1256/",
          document.baseURI,
        ).href,
        module,
        request: { text, strict: strict.checked, legacy, keys: config.keys },
      });
    });
  }
  function paint() {
    const pre = el("color");
    pre.replaceChildren();
    for (const t of source.value
      .split(
        /(\/\/[^\n]*|\b(?:const|let|word|byte|if|else|while|for|to|repeat|until|end|proc|call|key|put|input|print|dec|dprint|bcdadd|bcdsub|and|or|not|xor|mod|shl|shr|qmul|slt|norm|true|false)\b|\b[0-9][0-9a-fx_]*\b)/gi,
      )
      .entries()) {
      const [i, v] = t;
      if (!(i % 2)) {
        pre.append(v);
        continue;
      }
      const token = document.createElement("span");
      token.className = v.startsWith("//")
        ? "comment"
        : /^\d/.test(v)
          ? "number"
          : "keyword";
      token.textContent = v;
      pre.append(token);
    }
    pre.append("\n");
    source.onscroll();
  }
  source.onscroll = () => {
    el("color").scrollTop = source.scrollTop;
    el("color").scrollLeft = source.scrollLeft;
  };
  source.onkeydown = (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    const row = source.value.slice(0, source.selectionStart).split("\n").pop();
    source.setRangeText(
      "\n" +
        row.match(/^\s*/)[0] +
        (/^\s*(?:\d+\s+)?(?:if|for|while|repeat|proc|else)\b/i.test(row)
          ? "    "
          : ""),
      source.selectionStart,
      source.selectionEnd,
      "end",
    );
    dirty();
  };
  strict.onchange = () => dirty();
  function matches() {
    return source.value === loaded && strict.checked === loadedStrict;
  }
  function dirty() {
    paint();
    el("dirty").textContent = matches()
      ? "Source matches the machine."
      : "Draft · Run or Step will load this source.";
  }
  source.oninput = dirty;
  function insert() {
    source.value = config.programs[example.value].source;
    dirty();
  }
  el("insert").onclick = insert;
  insert();
  function frame() {
    const w = c.width(),
      h = c.height();
    draw(el("crt"), view(c.raster(1), w * h * 12), w);
    const cells = view(c.cells(), 1024);
    el("screen").textContent = Array.from({ length: h }, (_, r) =>
      Array.from(
        cells.slice(64 * r, 64 * r + w),
        (b) => machine.screenGlyphs[b],
      )
        .join("")
        .trimEnd(),
    )
      .join("\n")
      .trimEnd();
    const breaks = [];
    for (let i = 1; i <= 199; i++) if (ram[3840 + i] & 128) breaks.push(i);
    el("breaks").textContent = breaks.join(", ");
    const arrays = [],
      values = [];
    for (const [slot, alias] of dictionary(ram, config.keys)) {
      const i = slot.charCodeAt(0) - 65,
        name = info.names?.[alias] ?? alias;
      if (info.procedures?.includes(name)) continue;
      if (info.arrays?.includes(name)) {
        const start = (6 + i) * 256;
        arrays.push(
          name +
            "[0…255]\n" +
            Array.from(
              { length: 16 },
              (_, n) =>
                String(n * 16).padStart(3) +
                "  " +
                Array.from(
                  ram.slice(start + n * 16, start + n * 16 + 16),
                  (x) => x.toString(16).padStart(2, "0"),
                ).join(" "),
            ).join("\n"),
        );
      } else if (info.decimals?.includes(name)) {
        values.push(
          name +
            "=" +
            Array.from(ram.slice(3808 + i * 8, 3816 + i * 8))
              .reverse()
              .map((x) => x.toString(16).padStart(2, "0"))
              .join(""),
        );
      } else
        values.push(name + "=" + (ram[256 + i * 2] + ram[257 + i * 2] * 256));
    }
    el("vars").textContent = values.join("  ");
    el("arrays").textContent = arrays.join("\n");
    el("timing").textContent =
      steps.toLocaleString() +
      " CPU steps · " +
      (info.contacts?.length ?? 0) +
      " entry contacts";
    const used = ["end0", "end1", "end2", "end3"].reduce(
      (s, k) => s + cell(k),
      0,
    );
    el("usage").textContent =
      `Source ${used} B · Names ${255 - ram[127]} B · Free ${1020 - used - (255 - ram[127])} B · Code ${cell("valid") ? (cell("work") - 2) * 256 + cell("state") : "—"} / 1024 B`;
  }
  function execute() {
    try {
      for (let n = 0; n < 50000; n++) {
        const r = c.lab_step();
        steps++;
        if (stop && c.lab_key(config.keys.STOP)) stop = false;
        if (r === 1) {
          if (
            sync !== null &&
            cell("err") &&
            queue.length &&
            queue[0] !== config.keys["<ERASE>"]
          )
            queue = [];
          if (queue.length) {
            if (!c.lab_key(queue.shift())) throw Error("Keyboard did not arm");
            continue;
          }
          running = false;
          frame();
          const listingText = listing(ram, config.keys);
          el("program").textContent = listingText;
          waiting = cell("debug");
          if (sync !== null && !cell("err")) {
            loaded = sync;
            sync = null;
          }
          dirty();
          const line = cell("err") ? cell("line") : cell("current"),
            origin = info.origins?.[line];
          if (
            origin &&
            (matches() || source.value === sync) &&
            (cell("paused") || cell("err"))
          ) {
            const lines = source.value.split("\n"),
              start = lines
                .slice(0, origin - 1)
                .reduce((a, b) => a + b.length + 1, 0);
            source.setSelectionRange(start, start + lines[origin - 1].length);
          }
          status(
            cell("err")
              ? (errors[cell("err")] ?? "Editor error " + cell("err")) +
                  " · line " +
                  line +
                  (origin ? " · source " + origin : "")
              : cell("paused")
                ? "Paused · line " +
                  line +
                  (origin ? " · source " + origin : "")
                : waiting === 1
                  ? "Enter a number"
                  : waiting === 2
                    ? "Press a key"
                    : "Ready",
          );
          return;
        }
        if (r >= 3) throw Error("CPU stop " + r + " at " + c.pc().toString(16));
      }
      frame();
      setTimeout(execute, 0);
    } catch (e) {
      running = false;
      queue = [];
      status(e.message);
    }
  }
  function send(text, update = false, keyboard = false) {
    if (waiting && !keyboard && text !== "STOP") {
      status("Finish the pending input or press Stop");
      return;
    }
    try {
      if (running)
        throw Error("Stop the machine before entering another command");
      steps = 0;
      queue = Array.isArray(text)
        ? text
        : encode(text, { ...config.keys, "?": 159 });
      sync = update ? source.value : null;
      running = true;
      status("Running…");
      execute();
    } catch (e) {
      status(e.message);
    }
  }
  async function load(command = "", legacy = false) {
    if (running || preparing) return;
    if (waiting) return status("Finish the pending input or press Stop");
    if (matches() && !legacy) return send(command);
    preparing = true;
    const draft = source.value,
      checked = strict.checked;
    status("Checking FAST source…");
    try {
      const data = await adapt(draft, legacy);
      if (source.value !== draft || checked !== strict.checked)
        return status("Draft changed · load again");
      if (legacy) {
        source.value = data;
        dirty();
        return status("Converted · review before loading");
      }
      info = data;
      loadedStrict = checked;
      loaded = null;
      send(
        [
          config.keys["<ERASE>"],
          ...data.contacts,
          ...encode(command, config.keys),
        ],
        true,
      );
    } catch (e) {
      status(e.message);
    } finally {
      preparing = false;
    }
  }
  el("import").onclick = () => load("", true);
  el("load").onclick = () => load();
  el("run").onclick = () => load("<RUN>");
  el("step").onclick = () => load("STEP");
  el("cont").onclick = () => send("CONTINUE");
  el("list").onclick = () => send("<LIST>");
  el("mem").onclick = () => send("<MEM>");
  el("new").onclick = () => {
    if (!running && !waiting && !preparing) {
      source.value = "";
      info = {};
      send("<ERASE>", true);
    }
  };
  el("stop").onclick = () => {
    if (running) {
      sync = null;
      queue = [];
      stop = true;
    } else send("STOP");
  };
  el("break").onclick = () => load("<BREAK>" + el("at").value + "\n");
  el("form").onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    const change = !waiting && /^\d/.test(text);
    if (running || preparing) return;
    if (change && !matches()) {
      status("Load the draft before editing lines on the machine");
      return;
    }
    if (change) {
      const [, n, body] = text.match(/^(\d+)\s*(.*)$/),
        line = info.origins?.[n];
      const rows = source.value.split("\n");
      if (line) {
        if (Object.values(info.origins).filter((x) => x === line).length > 1)
          return status("Edit expanded statements in the source pane");
        const comment = rows[line - 1].match(/\s*\/\/.*/)?.[0] ?? "";
        rows[line - 1] = (body ? n + " " + body : "") + comment;
      } else if (body) {
        const after = Object.keys(info.origins ?? {}).find((k) => +k > +n);
        rows.splice(after ? info.origins[after] - 1 : rows.length, 0, text);
      }
      source.value = rows.join("\n");
      dirty();
      load();
    } else {
      const row = waiting
        ? text
        : text.replace(
            /[a-z][a-z0-9_]*/gi,
            (word) =>
              Object.entries(info.names ?? {}).find(
                ([, name]) => name === word.toLowerCase(),
              )?.[0] ?? word,
          );
      send(row + (waiting === 2 ? "" : "\n"), false, true);
    }
    input.value = "";
  };
  for (const k of [..."789/456*123-0+", "Enter"]) {
    const button = document.createElement("button");
    button.textContent = k;
    button.onclick = () => send(k === "Enter" ? "\n" : k, false, true);
    el("pad").append(button);
  }
  el("save").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([source.value], { type: "text/plain" }),
    );
    a.download = "program.fi";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  el("file").onclick = () => el("upload").click();
  el("upload").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    source.value = await f.text();
    dirty();
    e.target.value = "";
  };
  el("native").onclick = async () => {
    try {
      await open({
        entry: "main.fast",
        files: { "main.fast": source.value },
        args: [],
        strict: strict.checked,
      });
    } catch (e) {
      status(e.message);
    }
  };
  send("");
}
