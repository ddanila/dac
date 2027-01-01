import config from "./iskra-interactive.json";
import { encode, variables } from "./iskra-contacts.js";
import { draw } from "./iskra-display.js";
import { showHardware } from "./iskra-hardware.js";
import { files, listing, relist } from "./iskra-tape.js";
import "./iskra-interactive.css";

const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => parseInt(h, 16));
const errors = {
  1: "Not a statement",
  2: "Line too long",
  3: "Number or line outside the range",
  4: "Memory full",
  5: "Blocks do not match",
  6: "Not allowed here",
  7: "Index outside the array, or a wrong kind of name",
  8: "Blocks or parentheses too deep",
  10: "Recursive call",
  11: "Division by zero",
  12: "Name too long, or already declared",
  13: "No space for names",
  14: "No tape, or no such device",
  15: "The tape is protected",
  16: "File not found before the end of the tape",
  17: "Damaged on tape, or different from memory",
};
// The model counts 100 ns ticks.
const TICKS_PER_MS = 10000;

export function mountInteractive(root, module, machine, selected, open) {
  root.hidden = false;
  root.innerHTML = `
    <div class="fi-heading"><h2>FAST Interactive</h2><span>Modern ROM · 16 KiB · original processor</span></div>
    <p id="fi-hardware"></p>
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
          <button id="fi-file">Open file</button>
          <input type="file" id="fi-upload" hidden>
          <button id="fi-native">Open in native FAST</button>
        </div>
        <small id="fi-dirty"></small>
        <details><summary>Source in RAM</summary><pre id="fi-program"></pre></details>
      </section>
      <section>
        <canvas id="fi-crt" width="1024" height="384" tabindex="0" aria-label="Interactive display, takes digits, arrows and Enter"></canvas>
        <pre id="fi-screen" aria-live="polite"></pre>
        <div class="fi-tools">
          <button id="fi-run">Run</button><button id="fi-stop">Stop</button>
          <button id="fi-step">Step</button><button id="fi-cont">Continue</button>
          <button id="fi-list">List</button><button id="fi-mem">Memory</button>
          <button id="fi-new">New</button>
          <label><input id="fi-pace" type="checkbox" checked> Original speed</label>
        </div>
        <output id="fi-status" role="status"></output>
        <form class="fi-tools" id="fi-form"><input id="fi-line" aria-label="Keyboard line" autocomplete="off" placeholder="2 for index = 1 to 30 or = total"><button>Enter</button></form>
        <div id="fi-pad" class="fi-tools"></div>
        <div class="fi-tools"><label>Line <input id="fi-at" type="number" min="1" max="999" value="3"></label>
          <button id="fi-break">Toggle breakpoint</button><span id="fi-breaks"></span>
        </div>
        <div class="fi-tools"><button id="fi-rewind">Rewind</button>
          <button id="fi-tape-insert">Insert tape</button>
          <input type="file" id="fi-tape-file" accept=".tap" hidden>
          <button id="fi-tape-save">Save tape</button>
          <button id="fi-tape-blank">Blank tape</button>
          <button id="fi-compile" hidden>Compile on the Iskra</button>
        </div>
        <div id="fi-tape"></div>
        <details id="fi-printer"><summary>Printer</summary><pre id="fi-paper"></pre>
          <button id="fi-tear">Remove the paper</button></details>
        <div id="fi-usage"></div><small id="fi-timing"></small>
        <pre id="fi-arrays"></pre>
        <details open><summary>Variables</summary><output id="fi-vars"></output></details>
      </section>
    </div>
    <details id="fi-route"${location.hash === "#route" ? " open" : ""}><summary>From the keyboard to machine code, without another computer</summary>
      <ol>
        <li>Type a program or open an example without fractions, such as Multiply, and press Run.</li>
        <li>Enter <code>&lt;LINE&gt;"MULTIPLY"</code>. The ROM writes the listing to the tape in the drive.</li>
        <li>Press <b>Compile on the Iskra</b> under the tape. It takes the listing to a machine with the UnHarvard card, on the cassette of a compiler that is itself a FAST program.</li>
        <li>Press Run there. At <code>NEW TAPE Y/N</code> send N. The Iskra records the machine code and starts it.</li>
      </ol>
      <p>With FAST Interactive on that card <a href="https://github.com/ddanila/iskra-1256/blob/main/docs/unharvard.md#from-the-keyboard-to-a-program">one Iskra is enough</a>. The card exists only in simulation.</p>
    </details>
    <details><summary>Keyboard guide</summary>
      <p>Run and Step first type changed source at the simulated keyboard. Lines are numbered 1, 2, 3 and so on. Enter <code>4 print x</code> to replace line 4, <code>4+print x</code> to insert after it, or 4 alone to delete it. Enter <code>= total</code> to see a value and <code>? total = 7</code> to change it. A breakpoint pauses before its line. An edit ends the paused run.</p>
      <p>A program that waits for a number takes it from the field above, with Enter. A program that waits for a key takes the keypad or one key from the field. In Guess the number, + means higher and − means lower. Click the display to play from your own keyboard with digits, arrows and Enter.</p>
      <p>A blank tape is in the drive. Enter <code>save "LIFE"</code>, <code>verify "LIFE"</code> or <code>load "LIFE"</code> to keep the program on it. <code>&lt;LINE&gt;"LIFE"</code> records its listing as a native FAST program for a compiler. The tape is lost with this tab unless you save it as a file. The drive here answers at once, while a real one takes 1.3 s for 256 bytes.</p>
      <p>Clear Original speed to run a long calculation as fast as this computer can. The language is described in the <a href="https://github.com/ddanila/iskra-1256/blob/main/docs/interactive.md#keyboard-reference">keyboard reference</a>. Programs stay in this tab until you save the source.</p>
    </details>`;
  const el = (id) => root.querySelector("#fi-" + id);
  showHardware(el("hardware"), "rom");
  const boot = () => {
    const core = new WebAssembly.Instance(module).exports;
    core._initialize();
    core.configure(4);
    const view = (ptr, size) => new Uint8Array(core.memory.buffer, ptr, size);
    view(core.lab_rom(), 16384).set(unhex(config.rom));
    view(core.lab_kind(), 16384).set(unhex(config.mask));
    core.lab_reset();
    return { core, view, ram: view(core.lab_ram(), 4096) };
  };
  const { core: c, view, ram } = boot();
  c.mount(0);
  const key = config.commands;
  const source = el("source"),
    example = el("example"),
    input = el("line");
  const groups = {};
  for (const [k, v] of Object.entries(config.programs)) {
    if (!v.group) {
      example.add(new Option(v.title, k));
      continue;
    }
    if (!groups[v.group]) {
      groups[v.group] = document.createElement("optgroup");
      groups[v.group].label = v.group;
      example.append(groups[v.group]);
    }
    groups[v.group].append(new Option(v.title, k));
  }
  if (Object.hasOwn(config.programs, selected)) example.value = selected;
  let loaded = "",
    queue = [],
    typed = 0,
    running = false,
    waiting = null,
    stop = false,
    sync = null,
    written = 0,
    clock = 0,
    fetching = false;
  const status = (t) => (el("status").textContent = t);
  // The tape as it was inserted or saved, to notice what would be lost.
  let kept = new Uint8Array();
  const tape = () => view(c.tape_data(), c.tape_size());
  const changed = () => {
    const now = tape();
    return now.length !== kept.length || now.some((b, i) => b !== kept[i]);
  };
  function mount(data) {
    if (running) return status("Stop the machine before changing the tape");
    if (changed() && !confirm("Discard what was recorded on this tape?"))
      return false;
    if (data.length % 256 || c.mount(data.length))
      return status("A tape file consists of zones of 256 bytes, up to 1 MiB");
    tape().set(data);
    kept = tape().slice();
    frame();
    return true;
  }
  // The last listing on the tape
  let listed;
  function drive() {
    const data = tape();
    const found = files(data, machine.screenGlyphs);
    listed = found.findLast((f) => f.text && f.whole);
    el("compile").hidden = !listed;
    el("tape").textContent =
      `Tape at zone ${c.tape_position() / 256} of ${data.length / 256}` +
      found
        .map(
          ({ name, text, program, old, zone, whole }) =>
            ` · ${name} (${text ? "listing" : old ? "old program" : program ? "program" : "data"} at ${zone}${whole ? "" : ", damaged"})`,
        )
        .join("");
  }
  let info = {},
    worker,
    preparing = false,
    loadedStrict = true,
    started = 0;
  const strict = el("strict");
  function adapt(text) {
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
        request: { text, strict: strict.checked },
      });
    });
  }
  function paint() {
    const pre = el("color");
    pre.replaceChildren();
    for (const t of source.value
      .split(
        /(\/\/[^\n]*|\b(?:const|let|word|byte|integer|fraction|device|output|sqrt|ln|exp|sin|cos|tan|atan|abs|number|table|if|else|while|for|to|repeat|until|break|continue|return|end|proc|call|key|poll|wait|at|random|save|load|verify|rewind|put|input|print|write|and|or|not|xor|mod|shl|shr|qmul|slt|norm|true|false)\b|\b[0-9][0-9_]*\.?[0-9]*(?:e-?[0-9]+)?\b|\b[0-9][0-9a-fx_]*\b)/gi,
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
        (/^\s*(?:if|for|while|repeat|proc|else)\b/i.test(row) ? "    " : ""),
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
    const { source: text, tape: recorded } = config.programs[example.value];
    if (recorded && !mount(unhex(recorded))) return;
    source.value = text;
    dirty();
  }
  el("insert").onclick = insert;
  insert();
  // OUTPUT 12 sends what the program shows to the printer.
  function print() {
    const n = c.take_print();
    if (!n) return;
    el("printer").open = true;
    el("paper").textContent = (
      el("paper").textContent +
      Array.from(view(c.print_data(), n), (b) =>
        b === 13
          ? ""
          : b === 12
            ? "\n\n"
            : b >= 224
              ? machine.screenGlyphs[b - 128]
              : machine.glyphs[b],
      ).join("")
    ).slice(-65536);
  }
  el("tear").onclick = () => (el("paper").textContent = "");
  function frame() {
    print();
    drive();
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
    const values = [],
      arrays = [];
    for (const { name, kind, value } of variables(ram, config.letters)) {
      const shown = info.names?.[name] ?? name;
      if (!Array.isArray(value)) {
        values.push(shown + "=" + value);
        continue;
      }
      const rows = [shown + "[" + value.length + "]"];
      for (let i = 0; i < value.length; i += 16)
        rows.push(
          String(i).padStart(3) +
            "  " +
            value
              .slice(i, i + 16)
              .map((n) =>
                kind === "bytes"
                  ? n.toString(16).padStart(2, "0")
                  : String(n).padStart(5),
              )
              .join(" "),
        );
      arrays.push(rows.join("\n"));
    }
    el("vars").textContent = values.join("  ");
    el("arrays").textContent = arrays.join("\n");
    el("timing").textContent =
      ((c.live_ticks() - started) / TICKS_PER_MS).toFixed(1) +
      " ms on the original processor";
  }
  // What the machine wants a key for, or null while it computes.
  function wanted() {
    if ((c.live_keys() & 3) !== 1) return null;
    const state = new Uint32Array(c.memory.buffer, c.lab_state(), 32);
    const inside = ([from, to], at) => at >= from && at < to;
    if (!inside(config.waits.read, state[0])) return null;
    const caller = state[16 + state[7]];
    if (inside(config.waits.number, caller)) return "number";
    if (inside(config.waits.text, caller)) return "text";
    return inside(config.waits.key, caller) ? "key" : "prompt";
  }
  // The ROM lists its own program, on a second machine with the same RAM.
  function command(contact) {
    const twin = boot();
    const text = [];
    for (let pressed = false, n = 0; n < 5e6; n++) {
      const result = twin.core.lab_step();
      if (result === 2)
        text.push(
          new Uint32Array(
            twin.core.memory.buffer,
            twin.core.lab_state(),
            32,
          )[10],
        );
      else if (result === 1) {
        if (pressed) break;
        twin.ram.set(ram);
        twin.core.lab_key(contact);
        pressed = true;
      } else if (result) break;
    }
    return text
      .map((b) => (b < 32 ? String.fromCharCode(b) : machine.screenGlyphs[b]))
      .join("")
      .replaceAll("\r", "");
  }
  // The row above the cursor, if the machine wrote since the last command. A
  // game may have left other characters below the message and to its right.
  function message() {
    if (c.live_writes() === written) return null;
    const row = el("screen").textContent.split("\n")[c.y() - 1] ?? "";
    const [, mark, a, b] = row.match(/([?!])(\d+)(?: (\d+))?/) ?? [];
    if (mark === "!") return { paused: true, line: Number(a) };
    return mark ? { code: Number(a), line: Number(b) } : null;
  }
  function settle(why) {
    running = false;
    waiting = why === "prompt" ? null : why;
    frame();
    const note = waiting ? null : message();
    if (!waiting) {
      const rows = command(key["<LIST>"]);
      el("program").textContent = rows;
      el("breaks").textContent = Array.from(
        rows.matchAll(/^ *(\d+) +\*/gm),
        (m) => m[1],
      ).join(", ");
      const [, free, names] =
        command(key["<MEM>"]).match(/(\d+)\D+(\d+)/) ?? [];
      el("usage").textContent =
        `Free for program and arrays ${free} B · Free for names ${names} B`;
    }
    if (sync !== null && !note?.code) loaded = sync;
    sync = null;
    if (fetching && !waiting) {
      fetching = false;
      const rows = el("program").textContent;
      // A search that found nothing left the program in place.
      if (note?.code !== 16 && note?.code !== 14) {
        source.value = loaded = relist(rows);
        // The machine keeps no declaration that it can do without.
        loadedStrict = strict.checked = false;
        info = {
          origins: Object.fromEntries(
            loaded.split("\n").map((_, i) => [i + 1, i + 1]),
          ),
        };
      }
    }
    dirty();
    if (waiting)
      return status(waiting === "key" ? "Press a key" : "Enter a " + waiting);
    if (!note) return status("Ready");
    const origin = info.origins?.[note.line];
    if (origin && matches()) {
      const lines = source.value.split("\n");
      const start = lines.slice(0, origin - 1).join("\n").length + (origin > 1);
      source.setSelectionRange(start, start + lines[origin - 1].length);
    }
    status(
      (note.paused ? "Paused" : (errors[note.code] ?? "Error " + note.code)) +
        " · line " +
        note.line +
        (origin ? " · source " + origin : ""),
    );
  }
  function execute() {
    try {
      const now = performance.now();
      // Typing always runs at full speed.
      const paced = el("pace").checked && !queue.length;
      const deadline =
        c.live_ticks() + Math.floor(Math.min(now - clock, 60) * TICKS_PER_MS);
      clock = now;
      while (paced ? c.live_ticks() < deadline : performance.now() < now + 12) {
        const why = wanted();
        if (stop && c.live_keys() & 1) {
          c.live_key(key["<STOP>"]);
          stop = false;
        } else if (why && queue.length) {
          // An error drops the rest of the program that is being typed.
          if (
            sync !== null &&
            queue.length < typed &&
            c.live_writes() > written
          ) {
            queue = [];
            continue;
          }
          if (!c.live_key(queue.shift())) throw Error("Keyboard did not arm");
        } else if (why) return settle(why);
        const result = c.live_until(
          Math.min(
            c.live_ticks() + (queue.length ? 2000 : 20000),
            paced ? deadline : Infinity,
          ),
        );
        if (result)
          throw Error("CPU stop " + result + " at " + c.pc().toString(16));
      }
      frame();
      setTimeout(execute, paced ? 16 : 0);
    } catch (e) {
      running = false;
      queue = [];
      status(e.message);
    }
  }
  function send(keys, update = false) {
    if (running)
      return status("Stop the machine before entering another command");
    queue = [...keys];
    typed = update ? queue.length : 0;
    sync = update ? source.value : null;
    written = c.live_writes();
    started = c.live_ticks();
    clock = performance.now();
    stop = false;
    running = true;
    status("Running…");
    execute();
  }
  async function load(command = "") {
    if (running || preparing) return;
    if (waiting) return status("Finish the pending input or press Stop");
    if (matches()) return send(encode(command, config));
    preparing = true;
    const draft = source.value,
      checked = strict.checked;
    status("Checking FAST source…");
    try {
      const data = await adapt(draft);
      if (source.value !== draft || checked !== strict.checked)
        return status("Draft changed · load again");
      const lines = encode(data.lines, config);
      info = data;
      loadedStrict = checked;
      loaded = null;
      send([key["<ERASE>"], ...lines, ...encode(command, config)], true);
    } catch (e) {
      status(e.message);
    } finally {
      preparing = false;
    }
  }
  el("load").onclick = () => load();
  el("run").onclick = () => {
    el("crt").focus();
    load("<RUN>");
  };
  el("step").onclick = () => load("<STEP>");
  el("cont").onclick = () => send([key["<CONTINUE>"]]);
  el("list").onclick = () => send([key["<LIST>"]]);
  el("mem").onclick = () => send([key["<MEM>"]]);
  el("new").onclick = () => {
    if (!running && !waiting && !preparing) {
      source.value = "";
      info = {};
      send([key["<ERASE>"]], true);
    }
  };
  el("stop").onclick = () => {
    if (running) {
      queue = [];
      stop = true;
    } else if (waiting) send([key["<STOP>"]]);
  };
  el("break").onclick = () => load("<BREAK>" + el("at").value + "\n");
  function edit(text) {
    if (!matches())
      return status("Load the draft before editing lines on the machine");
    const [, n, insert, body] = text.match(/^(?:(\d+)\s*(\+?))?\s*(.*)$/);
    const rows = source.value.split("\n");
    const line = info.origins?.[n];
    if (n && !line) return status("No line " + n);
    if (!n) rows.splice(rows.at(-1) ? rows.length : rows.length - 1, 0, body);
    else if (insert) rows.splice(line, 0, body);
    else {
      if (Object.values(info.origins).filter((x) => x === line).length > 1)
        return status("Edit expanded statements in the source pane");
      const [indent, comment] = [/^\s*/, /\s*\/\/.*|$/].map(
        (part) => rows[line - 1].match(part)[0],
      );
      if (body) rows[line - 1] = indent + body + comment;
      else rows.splice(line - 1, 1);
    }
    source.value = rows.join("\n");
    dirty();
    load();
  }
  // Names in the source may be longer than those on the machine.
  const translate = (text) =>
    text.replace(
      /[a-z][a-z0-9_]*/gi,
      (word) =>
        Object.entries(info.names ?? {}).find(
          ([, name]) => name === word.toLowerCase(),
        )?.[0] ?? word,
    );
  function type(text) {
    try {
      // Quotes make the letters of a text count as they stand.
      if (waiting === "text")
        return send([
          ...encode(`"${text.toUpperCase()}"`, config).slice(1, -2),
          config.words["\n"],
        ]);
      const keys = encode(text, config);
      if (running) c.live_key(keys[0]);
      else if (waiting === "number") send(keys);
      else if (waiting) send(keys.slice(0, 1));
      else if (/^(save|load|verify)\s*("[^"]*")?$/i.test(text)) {
        if (text[0].toLowerCase() === "l" && !matches() && source.value.trim())
          return status("Save or load the draft first. The tape replaces it.");
        fetching = /^load/i.test(text);
        send(encode(text, config));
      } else if (/^[=?<]/.test(text)) send(encode(translate(text), config));
      else edit(text);
    } catch (e) {
      status(e.message);
    }
  }
  el("form").onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (text && !preparing) type(text);
    input.value = "";
  };
  const PAD = [..."789/456*123-0+", "Enter"];
  const ARROWS = {
    ArrowUp: "8",
    ArrowDown: "2",
    ArrowLeft: "4",
    ArrowRight: "6",
  };
  function press(k) {
    const contact = config.words[k === "Enter" ? "\n" : k] ?? Number(k);
    if (running) {
      if (!queue.length) c.live_key(contact);
    } else if (waiting) send([contact]);
    else status("The program does not wait for a key");
  }
  for (const k of PAD) {
    const button = document.createElement("button");
    button.textContent = k;
    button.onclick = () => press(k);
    el("pad").append(button);
  }
  el("crt").onkeydown = (e) => {
    const k = ARROWS[e.key] ?? e.key;
    if (e.ctrlKey || e.metaKey || e.altKey || !PAD.includes(k)) return;
    e.preventDefault();
    if (!e.repeat) press(k);
  };
  function download(name, data) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data]));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  el("save").onclick = () => download("program.fi", source.value);
  el("rewind").onclick = () => {
    if (waiting) return status("Finish the pending input or press Stop");
    send(encode("? rewind", config));
  };
  el("tape-insert").onclick = () => el("tape-file").click();
  el("tape-file").onchange = async (e) => {
    const f = e.target.files[0];
    if (f && mount(new Uint8Array(await f.arrayBuffer())))
      status("Inserted " + f.name);
    e.target.value = "";
  };
  el("tape-blank").onclick = () => {
    if (mount(new Uint8Array())) status("Blank tape");
  };
  el("tape-save").onclick = () => {
    kept = tape().slice();
    download("program.tap", kept);
  };
  el("file").onclick = () => el("upload").click();
  el("upload").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    source.value = await f.text();
    dirty();
    e.target.value = "";
  };
  el("compile").onclick = async () => {
    try {
      const { default: lessons } = await import("./iskra-fast-lessons.json");
      const compiler = lessons.find((l) => l.entry === "compiler.fast");
      const text = listing(tape(), listed.zone, machine.screenGlyphs);
      const data = "listing.fast";
      await open({
        ...compiler,
        files: {
          [compiler.entry]: compiler.files[compiler.entry],
          [data]: text,
        },
        data,
        note: `${listed.name} lies behind the compiler on the cassette, as FAST Interactive wrote it. Press Run. When the screen asks NEW TAPE Y/N, choose N under the CRT and send it. The Iskra records the machine code and starts it.`,
      });
    } catch (e) {
      status(e.message);
    }
  };
  el("native").onclick = async () => {
    try {
      await open({
        entry: "main.fast",
        files: { "main.fast": source.value },
        args: [],
        strict: strict.checked,
        cassette: tape().slice(),
      });
    } catch (e) {
      status(e.message);
    }
  };
  send([]);
}
