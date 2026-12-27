import config from "./iskra-interactive.json";
import {
  encode,
  listing,
  nativeProject,
} from "./iskra-interactive-translate.mjs";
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
        <label for="fi-source">Numbered source</label>
        <textarea spellcheck="false" id="fi-source" rows="14"></textarea>
        <div class="fi-tools">
          <button id="fi-load">Load into Iskra</button>
          <button id="fi-save">Save source</button>
          <button id="fi-file">Open file</button>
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
        <form class="fi-tools" id="fi-form"><input id="fi-line" aria-label="Keyboard line" autocomplete="off" placeholder="4 FOR I=1 UNTIL 30 or =X"><button>Enter</button></form>
        <div id="fi-pad" class="fi-tools"></div>
        <div class="fi-tools"><label>Line <input id="fi-at" type="number" min="1" max="199" value="4"></label>
          <button id="fi-break">Toggle breakpoint</button><span id="fi-breaks"></span>
        </div>
        <div id="fi-usage"></div>
        <details open><summary>Variables</summary><output id="fi-vars"></output></details>
      </section>
    </div>
    <details><summary>Keyboard guide</summary>
      <p>Run or Step loads changed source through key contacts. Use lines 1–199. Enter a line number alone to delete it. Enter =X to see X, or X=7 to change it. Breakpoints pause before the selected statement. Editing cancels a pause.</p>
      <p>INPUT expects a number and Enter. KEY reads one contact. In Calculator enter a number, press an operator on the keypad, then enter another number. In Guess the number, + means higher and − means lower.</p>
      <p>Words wrap at 65536. BYTE X narrows X. Use A[0] through D[255] for byte arrays. Type keywords with spaces. Programs are local to this tab until you save the source.</p>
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
  function dirty() {
    el("dirty").textContent =
      source.value === loaded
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
    el("vars").textContent = Array.from(
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
      (v, i) => v + "=" + (ram[256 + i * 2] + ram[257 + i * 2] * 256),
    ).join("  ");
    const used = ["end0", "end1", "end2", "end3"].reduce(
      (s, k) => s + cell(k),
      0,
    );
    el("usage").textContent =
      `Source ${used} / 1020 B · Code ${cell("valid") ? (cell("work") - 2) * 256 + cell("state") : "—"} / 1024 B`;
  }
  function execute() {
    try {
      for (let n = 0; n < 50000; n++) {
        const r = c.lab_step();
        if (stop && c.lab_key(config.keys.STOP)) stop = false;
        if (r === 1) {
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
            loaded = listingText;
            if (source.value === sync) source.value = loaded;
            sync = null;
          }
          dirty();
          status(
            cell("err")
              ? errors[cell("err")] + " · line " + cell("line")
              : cell("paused")
                ? "Paused · line " + cell("current")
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
      queue = encode(text, config.keys);
      sync = update ? source.value : null;
      running = true;
      status("Running…");
      execute();
    } catch (e) {
      status(e.message);
    }
  }
  function load(command = "") {
    if (running) return;
    if (waiting) {
      status("Finish the pending input or press Stop");
      return;
    }
    if (source.value !== loaded) {
      try {
        const rows = source.value
          .trim()
          .split(/\r?\n/)
          .filter((s) => s.trim());
        for (const row of rows) {
          if (
            !/^\s*\d+/.test(row) ||
            /[<>](?:RUN|ERASE|LIST|MEM|BREAK|LINE)>/i.test(row)
          )
            throw Error("Use numbered source lines");
          const m = row.trim().match(/^(\d+)(.*)$/);
          if (
            +m[1] < 1 ||
            +m[1] > 199 ||
            encode(row, config.keys).length > 63 ||
            /STOP/i.test(row)
          )
            throw Error("Use lines 1–199 and at most 63 contacts per line");
        }
        const pages = [0, 0, 0, 0],
          numbers = new Set();
        for (const row of rows) {
          const [, number, tail] = row.trim().match(/^(\d+)(.*)$/);
          if (numbers.has(+number)) throw Error("Duplicate line " + number);
          numbers.add(+number);
          const size = encode(tail, config.keys).length + 2;
          const i = pages.findIndex((n) => n + size <= 255);
          if (i < 0) throw Error("Source full");
          pages[i] += size;
        }
        send(
          "<ERASE>" + rows.map((row) => row + "\n").join("") + command,
          true,
        );
      } catch (e) {
        status(e.message);
      }
    } else send(command);
  }
  el("load").onclick = () => load();
  el("run").onclick = () => load("<RUN>");
  el("step").onclick = () => load("STEP");
  el("cont").onclick = () => send("CONTINUE");
  el("list").onclick = () => send("<LIST>");
  el("mem").onclick = () => send("<MEM>");
  el("new").onclick = () => send("<ERASE>", true);
  el("stop").onclick = () => {
    if (running) {
      queue = [];
      stop = true;
    } else send("STOP");
  };
  el("break").onclick = () => load("<BREAK>" + el("at").value + "\n");
  el("form").onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    const change = !waiting && /^\d/.test(text);
    if (running) return;
    if (change && source.value !== loaded) {
      status("Load the draft before editing lines on the machine");
      return;
    }
    send(text + (waiting === 2 ? "" : "\n"), change, true);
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
      await open(nativeProject(source.value, config));
    } catch (e) {
      status(e.message);
    }
  };
  send("");
}
