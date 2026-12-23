import { printerSetup, printerBytes } from "./iskra-print.js";
import { traceRows } from "./iskra-trace.js";
import { expandColumns } from "./iskra-columns.js";
import { blockSetup } from "./iskra-block.js";

// Generate one verified keyboard run without touching the live machine.
async function replayKeyboard(path, fetchBytes) {
  const wasm = await fetchBytes("trace.wasm", path.replay.wasm);
  const worker = new Worker(new URL("./iskra-trace.worker.js", import.meta.url), { type: "module" });
  try {
    const words = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(Error(data.error)) : resolve(data.words);
      worker.onerror = () => reject(Error("Unable to run the trace emulator"));
      worker.postMessage({ wasm, path });
    });
    path.steps = traceRows(words, path.replay.steps);
  } finally {
    worker.terminate();
  }
}

// Indices in the recording are zero-based. Retired instruction numbers start at one.
const operators = {
  "integer-real": "ALGOL 60 · INTEGER I ← 3/2",
  "integer-half": "ALGOL 60 · INTEGER I ← 1/2",
  "integer-limit": "ALGOL 60 · INTEGER overflow 0104",
  "floor-limit": "ALGOL 60 · ENTIER overflow 0130",
  "entier-tail": "ALGOL 60 · ENTIER(−1.01) · shared byte",
  "entier-half": "ALGOL 60 · ENTIER(−1.5)",
  "entier-whole": "ALGOL 60 · ENTIER(−1.0)",
  "quote-close": "Quoted input · quote and parenthesis fit",
  "quote-short": "Quoted input · only the quote fits",
  "quote-limit": "Quoted input · missing quote and error 2",
  "fields-pair": "Cassette · two named fields",
  "fields-short": "Cassette · short read and error 46",
  "fields-single": "Cassette · one field",
  "string-rewind": "String cassette round trip",
  add: "9 + 3",
  sub: "9 − 3",
  mul: "9 × 3",
  div: "9 / 3",
  zero: "9 / 0",
  "empty-tape": "ВЫВОД П · empty memory",
  "library-03": "П7 · Vector product · И00 < И02",
  "manual-56": "П7 · Figure 56 · Point in a region",
  fraction: "9.1 + 3",
  negative: "3 − 9",
  carry: "9 + 1",
  square: "9 ^ 2",
  power: "9 ^ 3",
  exp: "9 EXP",
  "sqrt-negative": "(3 − 9) SQR",
  "dimension-123": "DIMENSION X(123)",
  "dimension-257": "DIMENSION X(257)",
};
function label(name) {
  const language = name.startsWith("f-")
    ? "FORTRAN IV · "
    : name.startsWith("a-")
      ? "ALGOL 60 · "
      : "";
  return (
    language +
    (operators[language ? name.slice(2) : name] || name.replaceAll("-", " "))
  );
}

const studies = new Map([
  ["Two routes to error 0114", ["bounds", "bounds"]],
  ["Skipping grammar alternatives", ["skip", "pause"]],
  ["A suspended assignment", ["pause", "pause"]],
  ["A suspended grammar trial", ["pause", "pause"]],
  ["Hyperbolic functions", ["scientific", "scientific"]],
  ["Scientific selectors", ["scientific", "scientific"]],
  ["Separate definitions", ["units", "definitions"]],
  ["Boolean arrays at two precisions", ["lists", "lists"]],
  ["FORTRAN RETURN", ["return", "returns"]],
  ["Numeric comparisons", ["order", "order"]],
  ["КОД and separate definitions", ["units", "units"]],
  ["FORTRAN calls ALGOL", ["units", "units"]],
  ["Statement numbers", ["delimiters", "conflicts"]],
  ["Checking formal parameters", ["delimiters", "conflicts"]],
  ["Words between parameters", ["delimiters", "delimiters"]],
  ["Implied DO on input", ["lists", "lists"]],
  ["Implied DO on output", ["lists", "lists"]],
  ["Initial values in ALGOL", ["lists", "lists"]],
]);

function cursorCommand(part, width, height) {
  if (part.clear) return "Clear screen ($03)";
  if (typeof part === "string") {
    if (/^ +$/.test(part))
      return part.length === 1 ? "Write one space" : `Write ${part.length} spaces`;
    return part.replaceAll("\r\n", " ↵\n").trimEnd();
  }
  const { row, column } = part;
  if (row < height && column < width)
    return `Home → row ${row}, column ${column}`;
  // A malformed name can send more line feeds than the CRT has rows.
  const move = ["Home"];
  if (row) move.push(row === 1 ? "one line feed" : row + " line feeds");
  if (column) move.push(column === 1 ? "one tab" : column + " tabs");
  return move.join(" → ");
}

// Resolve each bit independently. A later low-nibble store leaves the
// previous high-nibble producer live. Ignore absent-memory events.
export function producers(steps, i, position, address, mask) {
  const result = [];
  for (let n = i; n >= 0 && mask; n--) {
    const row = steps[n],
      first = row[2] < 3 ? 7 : row[2] < 5 ? 9 : 10;
    for (
      let k = (n === i ? position : row.length) - 5;
      k >= first && mask;
      k -= 5
    ) {
      if (row[k] !== 1 || row[k + 1] !== address) continue;
      const bits = row[k + 2] & mask;
      if (bits) result.push([n, bits]);
      mask &= ~bits;
    }
  }
  if (mask) result.push([-1, mask]);
  return result;
}

function prepare(recording) {
  const { steps } = recording;
  const parent = new Int32Array(steps.length),
    end = new Int32Array(steps.length);
  end.fill(-1);
  const stack = [], contacts = new Map(recording.keys);
  const commands = [], selects = [], reused = new Map(), replaces = new Map();
  for (let i = 0; i < steps.length; i++) {
    const [pc, next, type, , , before, after] = steps[i];
    if (contacts.get(i) === "reset") {
      stack.length = 0;
      selects.push(i);
    }
    if (type === 5) {
      commands.push(i);
      if (!(steps[i][3] & 255)) selects.push(i);
    }
    parent[i] = stack.at(-1) ?? -1;
    if (type === 1) {
      // A wrapped hardware slot overwrites the older return address.
      if (stack.length === 16) {
        const old = stack.shift();
        if (steps[old][6] !== after) throw Error("Stack index changed at #" + (i + 1));
        reused.set(old, i);
        replaces.set(i, old);
      }
      stack.push(i);
    } else if (type === 2 && stack.length) {
      const start = stack.pop(),
        call = steps[start];
      if (
        call[6] === before &&
        call[5] === after &&
        next === ((call[0] & 0x3f00) | ((call[0] + 2) & 255))
      )
        end[start] = i;
      else stack.length = 0;
    }
  }
  return { ...recording, parent, end, contacts, commands, selects, reused, replaces };
}

export function mountJourney(
  root,
  data,
  fetchBytes,
  { node, button, hex, state, show, title, view, watch, action },
) {
  if (!data.paths?.length) return;
  root.innerHTML = `
 <details><summary>Follow execution · recorded programs</summary>
 <p>Step through a verified program. Each card identifies a browser replay or a saved recording. Debug actions open the isolated lab.</p>
 <div class="lab-bar"><select aria-label="Trace program"></select><select aria-label="Compare trace"></select></div>
 <div role="status"></div><section hidden>
 <div class="lab-bar"><select aria-label="Trace milestone"></select>
 <button type="button" data-step="-1">← Step</button>
 <input type="number" aria-label="Instruction number" min="1">
 <button type="button" data-step="1">Step →</button>
 <button type="button" data-diff>Next difference</button>
 <button type="button" data-values>Next state difference</button></div>
 <input type="range" min="1" aria-label="Recorded instruction">
 <div class="path-cards"></div></section></details>`;
  const [program, compare, stage] = root.querySelectorAll("select");
  const [number, slider] = root.querySelectorAll("input");
  const cards = root.querySelector(".path-cards"),
    controls = root.querySelector("section"),
    status = root.querySelector("[role=status]"),
    diff = root.querySelector("[data-diff]"),
    values = root.querySelector("[data-values]");
  let primary,
    secondary,
    version = 0,
    position = 0,
    offset = 0;
  const paths = new Map(data.paths.map((path) => [path.name, path]));
  function caption(name) {
    const example = paths.get(name).example;
    if (!example) return label(name);
    if (example.p12) return "П12 · " + example.title;
    if (example.lines || example.contact !== undefined) return "П7 · " + example.title;
    if (!example.source) return "Editor · " + example.title;
    const language = example.source.startsWith("PROGRAM")
      ? "FORTRAN IV"
      : "ALGOL 60";
    return language + " · " + example.title;
  }
  compare.add(new Option("Compare with…", ""));
  for (const select of [program, compare]) {
    const groups = new Map();
    for (const { name, example } of data.paths) {
      const option = new Option(caption(name), name);
      if (!example) {
        select.add(option);
        continue;
      }
      if (!groups.has(example.group)) {
        const group = document.createElement("optgroup");
        group.label = example.group;
        select.append(group);
        groups.set(example.group, group);
      }
      groups.get(example.group).append(option);
    }
  }

  const examples = document.createElement("details");
  examples.className = "path-examples";
  const inputs = node("div", "");
  inputs.className = "path-programs";
  examples.append(
    node("summary", "Program, input and terminal output"),
    inputs,
  );
  controls.prepend(examples);
  function contact(code) {
    return (code & 128 ? "Shift " : "") + "S" + ((code & 127) + 1) +
      " ($" + hex(code, 2) + ")";
  }
  function showExamples() {
    inputs.replaceChildren();
    for (const name of [program.value, compare.value]) {
      const {example, prefix} = paths.get(name) || {};
      const panel = node("div", "");
      const base = "https://github.com/ddanila/iskra-1256/blob/";
      if (!example) {
        if (data.image === "p7" && ["manual-56", "library-03"].includes(name)) {
          const program = node("a", "Program and inputs");
          program.href = base + data.research + "/software/" + name + ".txt";
          const guide = node("a", "Walkthrough");
          guide.href = base + "main/firmware/trainer-order.md#how-п7-uses-the-same-test";
          panel.append(node("strong", caption(name)), node("br", ""), program, " · ", guide);
          inputs.append(panel);
        }
        continue;
      }
      const { source = "", partial, keys = "<DISPLAY>", output } = example;
      const finalEnter = partial && source.endsWith("\n");
      const text = finalEnter
        ? source.slice(0, -1) + "↵"
        : partial
          ? source
          : source.trimEnd();
      panel.append(node("strong", caption(name)));
      const study = studies.get(prefix && partial && name.startsWith("route-")
        ? "FORTRAN RETURN" : example.group);
      if (study && (data.image === "trainer" || study[0] === "scientific")) {
        const guide = node("a", "Walkthrough");
        guide.href = base + "main/firmware/trainer-" + study[0] + ".md";
        const checks = node("a", "Recording checks");
        checks.href = base + data.research + "/tools/trainer_" + study[1] + ".py";
        panel.append(node("br", ""), guide, " · ", checks);
      }
      if (prefix) {
        panel.append(
          node("p", "Bounded circuit recording through #" + prefix.end +
            (prefix.reason === "P3_D12_D13_inputs"
              ? ". The circuit stops before the decimal operation at $" + hex(prefix.guard) + " with an invalid input digit."
              : prefix.guard === undefined
              ? ". The recording ends before a keyboard wait."
              : ". Both models stop before the unlisted byte $" + hex(prefix.opcode,2) +
                " at $" + hex(prefix.guard) + ".")),
          button((prefix.table !== undefined ? "Inspect TABLE #" : "Inspect dispatch #") + prefix.step, () => {
            const step = primary.prefix?.step || Math.min(primary.steps.length, prefix.step);
            if (secondary?.prefix) {
              offset = secondary.prefix.step - step;
              status.textContent = primary.prefix?.table !== undefined || secondary.prefix.table !== undefined
                ? "Aligned at the selected ROM reads."
                : primary.prefix
                ? "Aligned at the two bounded dispatches."
                : "Aligned at the second recording’s dispatch.";
            } else offset = 0;
            go(step - 1);
          }),
        );
      }
      if (source) {
        panel.append(node("pre", partial || text.endsWith("$") ? text : text + "$$"));
        // A space just before ENTER is invisible but can move every
        // subsequent token. Keep the actual source available to copy.
        text.split("\n").forEach((line, i) => {
          const spaces = line.length - line.trimEnd().length;
          if (spaces && line.endsWith(" ".repeat(spaces)))
            panel.append(node("small", "Line " + (i + 1) + " ends with " +
              (spaces === 1 ? "one space" : spaces + " spaces") + " before ENTER."));
        });
      }
      const setup = printerSetup(example);
      if (setup) panel.append(node("p", setup));
      if (example.p12) panel.append(node("p", blockSetup(example)));
      if (example.pendingSource) panel.append(
        node("b", "First machine · press RECORD after the last character"),
        node("pre", example.pendingSource),
      );
      if (example.disconnected)
        panel.append(node("p", "The cassette drive is disconnected."));
      if (example.contact !== undefined) {
        panel.append(node("b", "One contact from power on"), node("pre", contact(example.contact)));
      } else if (example.lines) {
        panel.append(
          node("b", "Enter each line with ПУСК"),
          node("pre", example.lines.join("\n")),
        );
      } else if (example.keyScan) {
        const shifted = example.keyScan === "shifted";
        const full = node("details", "");
        const contacts = Array.from({ length: 107 }, (_, i) =>
          contact(i + (shifted ? 128 : 0)));
        full.append(
          node("summary", "Show all contacts"),
          node("pre", contacts.join("\n")),
        );
        panel.append(
          node("b", "Keys from power on"),
          node("p", "Press " + keys + " then S1…S107 in the " +
            example.keyScan + " register. Each group of three octal digits is the raw contact code."),
          full,
          button("Compare the normal key map at $0E6C", () => show(0x0e6c)),
        );
      } else if (!source) {
        // Count the literal keystrokes in this recording. Keep the entire
        // contact stream available for a direct copy into the harness.
        const summary = keys.replace(/(A)\1{15,}/g, run => "A × " + run.length + " ");
        panel.append(
          node("b", example.pendingSource ? "Second machine · keys from power on" : "Keys from power on"),
          node("pre", summary),
        );
        const full = node("details", "");
        full.append(node("summary", "Show all keys"), node("pre", keys));
        panel.append(full);
      } else if (partial) {
        panel.append(
          node(
            "p",
            prefix
              ? "The loop begins during entry. No final ENTER or RUN was sent."
              : finalEnter
              ? "↵ is the final ENTER key ($51). It triggers the diagnostic."
              : "Entry stops at the last character, before the run key.",
          ),
        );
      } else {
        const contacts = keys.replaceAll(" ", "␣").replaceAll("\t", "⇥");
        panel.append(node("b", "Keys after entry"), node("pre", contacts));
        if (contacts.includes("␣"))
          panel.append(node("small", "␣ means one space."));
      }
      if (example.substitute) {
        const changes = Object.entries(example.substitute).map(([a,b]) =>
          contact(parseInt(a, 16)) + " → " + contact(parseInt(b, 16)));
        panel.append(node("b", "Replacement contacts"), node("pre", changes.join("\n")));
      }
      if (example.cursorOutput) {
        const width = example.screenWidth ?? 64;
        const commands = example.cursorOutput.map(part => cursorCommand(part, width, width / 4));
        panel.append(
          node("b", example.consoleBytes ? "End of the console stream" :
            "Terminal output with cursor movements"),
          node("pre", commands.join("\n")),
          node("small", "↵ sends CR and LF. Home sends SOH, then line feeds and tabs. " +
            (example.consoleBytes ? "Angle brackets enclose hexadecimal byte values." :
              "Coordinates start at zero.")),
        );
      }
      if (example.diagnosticCount)
        panel.append(node("p", "The terminal prints " + example.diagnosticCount +
          " errors. Eight remain visible on alternating rows."));
      if (example.consoleBytes)
        panel.append(node("p", "The recording checks all " +
          example.consoleBytes.toLocaleString("en-US") +
          " console bytes, including echo and cursor controls."));
      if (example.outputBeforeDisplay) {
        panel.append(
          node("b", "Before the second DISPLAY"),
          node("pre", example.outputBeforeDisplay.join("\n").replaceAll("$", "¤").replaceAll("_", "Ъ")),
          node("small", "DISPLAY sends clear screen ($03)."),
        );
      }
      const blank = example.screenWidth && output.every(row => !row);
      panel.append(
        node("b", example.screenWidth ? "Final screen · " + example.screenWidth + " × " + output.length :
          prefix && partial ? "Console at this boundary" :
          prefix ? "Output after RUN at this boundary" :
          example.outputBeforeDisplay ? "After the second DISPLAY" :
          example.cursorOutput || example.diagnosticCount || example.consoleBytes ?
            "Last visible lines" : "Terminal output"),
        node("pre", blank ? "All rows are blank." : example.display ?? (output.join("\n").replaceAll("$", "¤").replaceAll("_", "Ъ") ||
          (prefix ? "No characters yet" : ""))),
      );
      if (example.paperHex !== undefined || example.paper !== undefined) {
        const bytes = example.paperHex !== undefined
          ? Array.from(example.paperHex.match(/../g) || [], pair => parseInt(pair, 16))
          : new TextEncoder().encode(example.paper);
        panel.append(
          node("b", "Printer bytes"),
          node("pre", printerBytes(bytes)),
          node("small", "␍ is CR, ␊ is LF. Angle brackets enclose hexadecimal byte values."),
        );
      }
      inputs.append(panel);
    }
    examples.hidden = !inputs.childElementCount;
  }
  async function load(name, previous) {
    if (!name) return null;
    if (previous?.name === name) return previous;
    const meta = paths.get(name);
    const bytes = await fetchBytes(meta.file, meta.sha256);
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    const path = expandColumns(await new Response(stream).json());
    if (path.replay) await replayKeyboard(path, fetchBytes);
    if (path.rowPool) {
      // Only equal rows share storage. Every instruction keeps its step.
      for (let i = 0; i < path.steps.length; ++i) {
        const id = path.steps[i];
        if (!Number.isInteger(id) || !Array.isArray(path.rowPool[id]))
          throw Error("Invalid retirement row at step " + (i + 1));
        path.steps[i] = path.rowPool[id];
      }
      delete path.rowPool;
    }
    const session = data.sessions.find((s) => s.name === path.session);
    const audited = data.reader.runs.includes(path.session);
    const expected = meta.prefix ? meta.prefix.end :
      meta.auditSteps && audited ? meta.auditSteps : session?.steps;
    if (meta.prefix) {
      const { step, reader, target, slot, table, guard } = meta.prefix;
      const row = path.steps[step - 1];
      if (audited || session || meta.auditSteps || !row ||
          row[0] !== reader || row[1] !== target || row[2] !== (table === undefined ? 3 : 4) ||
          row[7] !== slot || row[8] !== (table ?? (target & 255)) ||
          (guard !== undefined && path.steps.at(-1)[1] !== guard))
        throw Error("Invalid bounded ROM read or final fetch");
    }
    if (
      path.image !== data.image ||
      path.session !== meta.session ||
      expected !== path.steps.length
    )
      throw Error("Recording and source differ");
    return prepare({...path, name, prefix: meta.prefix});
  }
  async function refresh(step, address, pair) {
    const request = ++version;
    controls.hidden = true;
    status.textContent = "Opening recording…";
    try {
      if (pair && (!compare.value || !!paths.get(compare.value).prefix !== pair.bounded ||
          !Number.isSafeInteger(step) || !Number.isSafeInteger(pair.step)))
        throw Error("The comparison needs two recorded instructions.");
      const [a, b] = await Promise.all([
        load(program.value, primary),
        load(compare.value, secondary),
      ]);
      if (version !== request) return;
      if (address !== undefined && step !== undefined) {
        if (!Number.isSafeInteger(step) || a.steps[step - 1]?.[0] !== address)
          throw Error("The requested step does not execute $" + hex(address) + " in this recording.");
      } else if (address !== undefined) {
        const at = a.guide.find(([i]) => a.steps[i][0] === address)?.[0] ??
          a.steps.findIndex(row => row[0] === address);
        if (at < 0) throw Error("Address is absent from this recording");
        step = at + 1;
      }
      if (pair && (!Number.isInteger(pair.pc) || b.steps[pair.step - 1]?.[0] !== pair.pc))
        throw Error("The comparison step and address do not match the second recording.");
      primary = a;
      secondary = b;
      showExamples();
      const occurrences = new Map();
      stage.replaceChildren(
        ...a.guide.map(([i, name]) => {
          const count = (occurrences.get(name) || 0) + 1;
          occurrences.set(name, count);
          return new Option(count === 1 ? name : name + " · " + count, i);
        }),
      );
      number.max = slider.max = a.steps.length;
      diff.hidden = values.hidden = !b;
      status.textContent = "";
      if (pair) {
        offset = pair.step - step;
        status.textContent = "Aligned at steps #" + step + " and #" + pair.step + ".";
        go(step - 1);
      } else {
        seekStage();
        if (step !== undefined) go(step - 1);
      }
      controls.hidden = false;
    } catch (error) {
      if (version === request)
        status.replaceChildren(
          error.message,
          button("Retry", () => refresh(step, address, pair)),
        );
    }
  }
  function card(rec, i, side) {
    const block = node("div", "");
    block.append(node("strong", caption(side)));
    if (i < 0 || i >= rec.steps.length) {
      block.append(" · Outside recording");
      return block;
    }
    const row = rec.steps[i],
      [pc, next, kind, before, after, sp, newSp] = row;
    const checkpoint = rec.guide.findLast((g) => g[0] <= i);
    if (!rec.prefix)
      block.append(node("small", rec.replay ? "Browser replay · verified against recording" : "Saved recording"));
    if (rec.prefix)
      block.append(node("small", "Bounded circuit recording · ends at #" + rec.prefix.end));
    if (rec.prefix?.guard !== undefined && i === rec.steps.length - 1)
      block.append(node("p", rec.prefix.reason === "P3_D12_D13_inputs"
        ? "Last retirement. The circuit stops before the decimal subtraction at $" + hex(next) + "."
        : "Last retirement. The next byte $" + hex(rec.prefix.opcode,2) +
          " at $" + hex(next) + " is unlisted and did not retire."));
    if (rec.prefix?.period) {
      const {repeatStep, period} = rec.prefix;
      block.append(node("p", "Two matching passes of " + period.toLocaleString("en-US") +
        " instructions begin at #" + repeatStep + "."));
      const jump = (label, at) => {
        const step = rec === primary ? at : at - offset;
        if (at >= repeatStep - 1 && at < rec.steps.length && step >= 0 && step < primary.steps.length)
          block.append(button(label + " #" + (at + 1), () => go(step)));
      };
      if (i < repeatStep - 1) jump("Loop start", repeatStep - 1);
      else {
        jump("Previous pass", i - period);
        jump("Next pass", i + period);
      }
    }
    block.append(node("p", checkpoint[1] + " · " + checkpoint[2]));
    const type = [
      "Instruction",
      "Call",
      "Return",
      "Dispatch",
      "Table",
      "I/O",
      "Poll",
      "Exchange",
    ][kind];
    block.append(
      node(
        "div",
        `#${i + 1} of ${rec.steps.length} · ${type} · SP ${sp} → ${newSp}`,
      ),
      button(title(pc), () => show(pc)),
      " → ",
      button(title(next), () => show(next)),
      node("pre", view(pc).trim() + "\n" + state(before) + "\n" + state(after)),
    );
    const url = new URLSearchParams();
    if (data.image === "trainer") url.set("mode", "trainer");
    url.set("firmware", data.image);
    url.set("pc", hex(pc));
    url.set(rec.prefix ? "bounded" : "recording", side);
    url.set("step", i + 1);
    const permalink = node("a", "Link to step #" + (i + 1));
    permalink.href = "?" + url + "#machine-code";
    block.append(permalink);
    if (rec === primary && secondary?.steps[i + offset]) {
      const pair = node("a", "Link to both steps");
      url.set(secondary.prefix ? "compareBounded" : "compare", compare.value);
      url.set("comparePc", hex(secondary.steps[i + offset][0]));
      url.set("compareStep", i + offset + 1);
      pair.href = "?" + url + "#machine-code";
      block.append(" · ", pair);
    }
    const operation = data.reader.lines[pc];
    block.append(
      node("pre", [operation.line, operation.note].filter(Boolean).join("\n")),
    );
    function linkStep(links, label, at) {
      if (at === undefined || at < 0) return;
      const step = rec === primary ? at : at - offset;
      const text = label + " #" + (at + 1) + " · $" + hex(rec.steps[at][0]);
      if (step < 0 || step >= primary.steps.length) {
        links.append(node("small", text + " (outside alignment)"));
        return;
      }
      links.append(button(text, () => go(step)));
    }
    if (kind === 1 || kind === 2) {
      const call = kind === 1 ? i : rec.parent[i];
      if (call >= 0 && (kind === 1 || rec.end[call] === i)) {
        // The circuit stores the operand address. Only the low byte
        // advances on return, even at a page boundary.
        const site = rec.steps[call][0];
        const advance = n => (site & 0x3f00) | ((site + n) & 255);
        const slot = rec.steps[call][6];
        const links = node("div", "");
        links.className = "tc-controls";
        block.append(node("div", "Slot " + slot + " · operand $" + hex(advance(1)) +
          " · resume at $" + hex(advance(2))));
        if (kind === 1) {
          linkStep(links, "Returns at", rec.end[i]);
          linkStep(links, "Reused by", rec.reused.get(i));
          linkStep(links, "Replaces", rec.replaces.get(i));
          if (rec.end[i] < 0 && !rec.reused.has(i))
            links.append(node("small", "No matching return before the recording ends or the stack resets."));
        } else {
          linkStep(links, "Saved by", call);
          if (rec.steps[i + 1]?.[2] === 2) linkStep(links, "Next RET", i + 1);
          if (rec.steps[i - 1]?.[2] === 2) linkStep(links, "Previous RET", i - 1);
        }
        block.append(links);
      }
    }
    if (kind === 3 || /^\s*(BW1|BW2|BNW1)\b/.test(view(pc))) {
      const flow = node("details", "");
      flow.append(node("summary", "Recorded destinations"));
      flow.ontoggle = () => {
        if (!flow.open || flow.childElementCount > 1) return;
        const paths = new Map();
        rec.steps.forEach(([at, dest], n) => {
          if (at !== pc) return;
          if (!paths.has(dest)) paths.set(dest, { first: n, count: 0 });
          paths.get(dest).count++;
        });
        for (const [dest, { count, first }] of paths) {
          const step = rec === primary ? first : first - offset;
          const item = node("div", "");
          item.append(
            button(title(dest), () => show(dest)),
            " × " + count + " ",
          );
          if (step >= 0 && step < primary.steps.length)
            item.append(button("First at #" + (first + 1), () => go(step)));
          flow.append(item);
        }
      };
      block.append(flow);
    }
    if (rec.contacts.get(i) === "reset")
      block.append(node("div", "Keyboard Reset · S108 · RAM retained"));
    else if (rec.contacts.has(i))
      block.append(node("div", "Key contact $" + hex(rec.contacts.get(i), 2)));
    if (kind === 3 || kind === 4)
      block.append(
        node(
          "div",
          "Index $" +
            hex(before & 255, 2) +
            " · ROM $" +
            hex(row[7]) +
            " = $" +
            hex(row[8], 2),
        ),
      );
    if (kind >= 5) {
      block.append(
        node(
          "div",
          `Device ${row[7]} · input $${hex(row[8], 2)} · output $${hex(row[9], 2)}`,
        ),
      );
      if (kind === 5) {
        const reply = after & 256 ? "reply $" + hex(after & 255, 2) : "no reply";
        const cmd = before & 255;
        block.append(node("div", "Command $" + hex(cmd, 2) + " · " + reply +
          (cmd === 0 ? " · select device " + row[9] : "")));
      }
      const links = node("div", "");
      links.className = "tc-controls";
      const jump = (label, at) => linkStep(links, label, at);
      const selected = rec.selects.findLast(at => at <= i);
      if (selected < i && rec.steps[selected][2] === 5)
        jump("Device selected at", selected);
      const prev = rec.commands.findLastIndex(at => at < i);
      jump("Previous command", rec.commands[prev]);
      jump("Next command", rec.commands[prev + (kind === 5 ? 2 : 1)]);
      block.append(links);
    }
    const memory = node("div", "");
    memory.className = "path-memory";
    for (let k = kind < 3 ? 7 : kind < 5 ? 9 : 10; k < row.length; k += 5) {
      const [flag, a, mask, old, value] = row.slice(k, k + 5);
      const name =
        data.variables[a] ||
        (a >= 24 && a < 48
          ? (a < 32 ? "A" : "B") + hex(a - (a < 32 ? 24 : 32), 1)
          : "");
      const transfer = flag === 3 ? "absent · " + hex(value, 2) + " discarded" :
        flag === 2 ? "absent · reads 00" :
        hex(old, 2) + (flag & 1 ? " → " + hex(value, 2) : "");
      const line = node(
        "div",
        `${flag & 1 ? "Write" : "Read"} ${name} $${hex(a)} · ${transfer} · mask ${hex(mask, 2)} `,
      );
      if (flag < 2) {
        line.append(
          watch(a),
          button("Next access", () => {
            for (let index = i + 1; index < rec.steps.length; index++) {
              const row = rec.steps[index];
              for (
                let k = row[2] < 3 ? 7 : row[2] < 5 ? 9 : 10;
                k < row.length;
                k += 5
              ) {
                if (row[k + 1] === a && row[k] < 2) {
                  go(rec === primary ? index : index - offset);
                  return;
                }
              }
            }
            status.textContent =
              "No further access to $" + hex(a) + " in this recording.";
          }),
        );
      }
      if (flag === 0) {
        const links = node("span", "");
        const find = button("Last writers", () => {
          links.replaceChildren();
          for (const [at, bits] of producers(rec.steps, i, k, a, mask)) {
            const label = "mask " + hex(bits, 2);
            if (at < 0) links.append(" No recorded writer · " + label);
            else {
              const step = rec === primary ? at : at - offset;
              const desc =
                "#" + (at + 1) + " · $" + hex(rec.steps[at][0]) + " · " + label;
              links.append(
                step < 0 || step >= primary.steps.length
                  ? desc + " (outside alignment)"
                  : button(desc, () => go(step)),
              );
            }
          }
        });
        links.append(find);
        line.append(links);
      }
      memory.append(line);
    }
    block.append(memory);
    const chain = [];
    for (
      let j = kind === 1 ? i : rec.parent[i];
      j >= 0 && chain.length < 16;
      j = rec.parent[j]
    ) {
      const at = j;
      chain.unshift(
        button(
          title(rec.steps[j][1]) +
            " · " +
            (rec.reused.has(j) ? "reused #" + (rec.reused.get(j) + 1) :
              rec.end[j] < 0 ? "open" : "RET #" + (rec.end[j] + 1)),
          () => go(rec === primary ? at : at - offset),
        ),
      );
    }
    if (chain.length) {
      const tree = node("details", "");
      tree.append(node("summary", "Call path · " + chain.length), ...chain);
      block.append(tree);
    }
    const screen = node("details", "");
    screen.append(
      node("summary", "Final transcript · last 300 characters"),
      node("pre", rec.screen),
    );
    block.append(
      screen,
      button("Open instruction in debugger", () => {
        show(pc);
        action("break", pc);
      }),
    );
    return block;
  }
  function go(i) {
    if (!primary || !Number.isInteger(i)) return;
    position = Math.max(0, Math.min(primary.steps.length - 1, i));
    number.value = slider.value = position + 1;
    stage.value = primary.guide.findLast((g) => g[0] <= position)[0];
    cards.replaceChildren(card(primary, position, program.value));
    if (secondary)
      cards.append(card(secondary, position + offset, compare.value));
  }
  function seekStage() {
    const i = +stage.value,
      title = primary.guide[stage.selectedIndex][1];
    const index = primary.guide
      .slice(0, stage.selectedIndex)
      .filter((g) => g[1] === title).length;
    const paired = secondary?.guide.filter((g) => g[1] === title)[index];
    offset = paired ? paired[0] - i : 0;
    status.textContent = secondary
      ? paired
        ? "Aligned at " + title
        : "No matching milestone. Comparing by instruction number."
      : "";
    go(i);
  }
  diff.onclick = () => difference(false);
  values.onclick = () => difference(true);
  function difference(stateOnly) {
    for (let i = position + 1; i < primary.steps.length; i++) {
      const a = primary.steps[i],
        b = secondary.steps[i + offset];
      if (!b) {
        if (i + offset < 0) continue;
        break;
      }
      const changed = stateOnly
        ? a[4] !== b[4] ||
          a[6] !== b[6] ||
          a.length !== b.length ||
          a.some((value, j) => j >= 7 && value !== b[j])
        : a[0] !== b[0] || a[1] !== b[1];
      if (changed) {
        status.textContent = stateOnly
          ? "Different post-instruction state, stack pointer or bus access."
          : "Different instruction or successor.";
        go(i);
        return;
      }
    }
    status.textContent = stateOnly
      ? "No further state or bus differences in the overlapping range."
      : "No further control-flow differences in the overlapping range.";
  }
  root
    .querySelectorAll("[data-step]")
    .forEach((b) => (b.onclick = () => go(position + Number(b.dataset.step))));
  number.onchange = slider.oninput = (e) => go(+e.target.value - 1);
  stage.onchange = seekStage;
  program.onchange = compare.onchange = () => refresh();
  root.querySelector("details").ontoggle = (e) => {
    if (e.target.open && !version) refresh();
  };

  return (name, step, address, pair) => {
    program.value = name;
    compare.value = pair?.name ?? "";
    root.querySelector("details").open = true;
    refresh(step, address, pair);
    root.scrollIntoView({ block: "start" });
  };
}
