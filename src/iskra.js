import { keyboard } from "./iskra-keyboard.js";
import { draw } from "./iskra-display.js";
const el = (id) => document.getElementById(id);
const line = el("line");
const assist = el("assist");
const program = el("program");
let machine, module, worker, tokens, prompt, returnFocus;
let currentRow = "";
const controls = el("keys");
const clearModifiers = keyboard(controls, press);
function keysBusy(busy, error = false) {
  for (const key of controls.children) {
    key.disabled =
      !worker ||
      (busy && !["108", "79"].includes(key.dataset.switch)) ||
      (error && key.dataset.switch !== "108");
  }
}
keysBusy(true);
el("dots").onclick = el("focus-crt").onclick = () => {
  const close = document.querySelector(".cabinet").classList.toggle("closeup");
  el("focus-crt").setAttribute("aria-pressed", String(close));
  el("focus-crt").textContent = close ? "Show cabinet" : "Magnify CRT";
};
el("zoom").onclick = () => {
  const magnified = controls.classList.toggle("magnified");
  el("zoom").setAttribute("aria-pressed", String(magnified));
  el("zoom").textContent = magnified ? "Fit keyboard" : "Magnify keys";
};
function setBusy(busy, error = "") {
  el("message").textContent = error;
  el("state").textContent = error
    ? "Stopped"
    : busy
      ? "Running"
      : prompt === "?"
        ? "Input"
        : "Ready";
  el("state").dataset.mode = error ? "fault" : busy ? "busy" : "ready";
  el("controls").disabled = busy || !!error;
  keysBusy(busy, !!error);
  el("example").disabled = busy || !!error || prompt === "?";
  program.disabled = el("play").disabled = busy || !machine || !module;
}

function render({ cells, width, height, x, y, error, done }) {
  if (cells) {
    const rows = [];
    for (let r = 0; r < height; r++) {
      const row = cells.subarray(r * 64, r * 64 + width);
      rows.push(Array.from(row, (byte) => machine.glyphs[byte]).join(""));
    }
    prompt = rows[y][x - 1];
    const screen = el("screen");
    screen.textContent = rows.join("\n");
    el("large").textContent = rows
      .map((row) => row.trimEnd())
      .join("\n")
      .trimEnd();
    currentRow = rows[y].slice(0, x);
    draw(el("dots"), rows, width, x, y, done && !error);
  }
  if (done) {
    setBusy(false, error);
    if (returnFocus && !error && document.activeElement === document.body)
      line.focus({ preventScroll: true });
    returnFocus = false;
  }
}

function power(contacts = []) {
  if (!module) return location.reload();
  returnFocus = false;
  clearModifiers();
  worker?.terminate();
  setBusy(true);
  line.value = "";
  worker = new Worker(new URL("./iskra.worker.js", import.meta.url), {
    type: "module",
  });
  worker.onmessage = (event) => render(event.data);
  worker.onerror = () =>
    setBusy(false, "Could not run the machine. Try a cold restart.");
  worker.postMessage({ module, reset: true, contacts });
}

// Match the native console's longest key legend, except inside quotes.
function encode(text) {
  let quoted = false;
  const keys = [];
  let s = text
    .toUpperCase()
    .replaceAll("Ё", "Е")
    .replaceAll("×", "*")
    .replaceAll("−", "-")
    .replaceAll("÷", "/");
  while (s) {
    if (!quoted && /^\s/.test(s)) {
      s = s.slice(1);
      continue;
    }
    const token = quoted ? s[0] : tokens.find((key) => s.startsWith(key));
    if (!Object.hasOwn(machine.keys, token))
      throw Error("Unknown key “" + s[0] + "”. Edit the line and try again.");
    keys.push(machine.keys[token].toString(16));
    if (token === '"') quoted = !quoted;
    s = s.slice(token.length);
  }
  if (keys.at(-1) !== "50") keys.push("51");
  return keys;
}

function send(text) {
  if (el("controls").disabled) return;
  try {
    const contacts = encode(text);
    returnFocus = document.activeElement === line;
    setBusy(true);
    worker.postMessage({ contacts });
    line.value = "";
  } catch (error) {
    el("message").textContent = error.message;
  }
}

function calculation(text) {
  return (
    assist.checked &&
    /^(?:[\d.()+*/^\s-]|[AА]\d\d|PI|SQR|SIN|COS|TAN|ARC|HIP|ABS|INT|LN|EXP|ЗН|×|÷|−)+$/i.test(
      text,
    )
  );
}

el("console").onsubmit = (event) => {
  event.preventDefault();
  let text = line.value.trim();
  if (currentRow.startsWith(":") && calculation(currentRow.slice(1) + text))
    text += "⇒A00";
  send(text);
};
function press(sw, lower) {
  if (sw === 108) line.value = "";
  if (el("state").dataset.mode === "busy") {
    const interrupt = sw === 108 ? "reset" : "stop";
    worker.postMessage({ interrupt, contacts: [sw === 108 ? "reset" : "4e"] });
    return;
  }
  if (sw === 82 && !lower && line.value) {
    el("console").requestSubmit();
    return;
  }
  const contacts =
    sw === 108 ? ["reset"] : [((sw - 1) | (lower ? 128 : 0)).toString(16)];
  if (
    sw === 82 &&
    !lower &&
    currentRow.startsWith(":") &&
    calculation(currentRow.slice(1))
  ) {
    contacts.unshift("21", "3a", "0", "0");
  }
  setBusy(true);
  worker.postMessage({ contacts });
}
el("restart").onclick = () => power();
el("list").onclick = () => send("LIST");
el("example").onclick = () => send("372*123⇒A00");
el("play").onclick = () =>
  power(machine.programs[program.selectedIndex].contacts);
program.onchange = () => {
  const { id, lines } = machine.programs[program.selectedIndex];
  el("listing").textContent = lines.join("\n");
  el("hint").textContent =
    {
      "manual-32":
        "Run the same program from two different lines. Watch the first value change from 10 to 0.",
      "factory-07": "The factory test measures installed RAM.",
      "library-03":
        "Multiply two vectors. Look for the components −14, 0 and 7.",
      "library-09": "The replay presses ОСТАН after ten values.",
      "library-11":
        "The printed listing may contain a variable typo. Try a second input at the question mark.",
    }[id] ||
    (["library-10", "library-12"].includes(id)
      ? "At the question mark, enter another argument."
      : "");
};

// Pin the manifest to this build as well as the module to its manifest.
// Otherwise a cached manifest and its older module agree with each other
// even when the current worker requires a newer set of exports.
async function asset(name, digest) {
  const url = import.meta.env.BASE_URL + "iskra-1256/" + name + "?v=" + digest;
  for (const cache of ["default", "reload"]) {
    const response = await fetch(url, { cache });
    if (!response.ok) continue;
    const bytes = await response.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (
      Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") ===
      digest
    )
      return bytes;
  }
  throw Error("Could not load the matching Iskra " + name);
}

async function load() {
  const data = await asset("machine.json", import.meta.env.VITE_ISKRA_MANIFEST);
  machine = JSON.parse(new TextDecoder().decode(data));
  tokens = Object.keys(machine.keys).sort((a, b) => b.length - a.length);
  const compiled = await WebAssembly.compile(
    await asset("iskra.wasm", machine.sha256),
  );
  if (
    !WebAssembly.Module.exports(compiled).some(
      (e) => e.name === "slice" && e.kind === "function",
    )
  )
    throw Error("This Iskra build needs a newer emulator module");
  module = compiled;
  el("limits").textContent =
    machine.experimental +
    " bytes are experimental. The machine stops if it needs any of the " +
    machine.unresolved +
    " unknown bytes.";
  for (const item of machine.programs)
    program.add(new Option(item.title, item.id));
  program.value = "library-03";
  program.onchange();
  power();
}
load().catch((error) => setBusy(false, error.message + ". Reload to retry."));
