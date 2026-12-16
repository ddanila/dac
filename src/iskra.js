const el = (id) => document.getElementById(id);
const line = el("line");
const assist = el("assist");
const program = el("program");
let machine, module, worker, tokens, prompt, returnFocus;
const keypad = [
  "7",
  "8",
  "9",
  "/",
  "(",
  ")",
  "SQR",
  "⌫",
  "4",
  "5",
  "6",
  "*",
  "SIN",
  "COS",
  "PI",
  "ЗН",
  "1",
  "2",
  "3",
  "−",
  "^",
  "A00",
  "⇒",
  "C",
  "0",
  ".",
  "+",
  "A01",
  ",",
  "#",
  "PRINT",
  "RUN",
];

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
    screen.style.fontSize = 158 / width + "cqw";
    screen.style.lineHeight = 50 / height + "cqw";
    const cursor = el("cursor");
    cursor.hidden = !done || !!error || x === width;
    cursor.style.left = (x * 94.8) / width + "%";
    cursor.style.top = ((y + 0.9) * 100) / height + "%";
    cursor.style.width = 94.8 / width + "%";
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

el("console").onsubmit = (event) => {
  event.preventDefault();
  let text = line.value.trim();
  if (
    assist.checked &&
    prompt === ":" &&
    /^(?:[\d.()+*/^\s-]|[AА]\d\d|PI|SQR|SIN|COS|TAN|ARC|HIP|ABS|INT|LN|EXP|ЗН|×|÷|−)+$/i.test(
      text,
    )
  )
    text += "⇒A00";
  send(text);
};
for (const key of keypad) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = key;
  if (/^[0-9.]$/.test(key)) button.className = "number";
  if (key === "⌫" || key === "C")
    button.setAttribute("aria-label", key === "C" ? "Clear line" : "Backspace");
  button.onclick = () => {
    const start = line.selectionStart,
      end = line.selectionEnd;
    if (key === "C") line.value = "";
    else if (key === "⌫")
      line.setRangeText(
        "",
        start === end ? Math.max(0, start - 1) : start,
        end,
        "end",
      );
    else line.setRangeText(key, start, end, "end");
    if (matchMedia("(pointer: fine)").matches)
      line.focus({ preventScroll: true });
  };
  el("keys").append(button);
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

async function load() {
  const base = import.meta.env.BASE_URL + "iskra-1256/";
  const response = await fetch(base + "machine.json");
  if (!response.ok) throw Error("Machine data unavailable");
  machine = await response.json();
  tokens = Object.keys(machine.keys).sort((a, b) => b.length - a.length);
  const bytes = await (
    await fetch(base + "iskra.wasm?v=" + machine.sha256)
  ).arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (
    Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !==
    machine.sha256
  )
    throw Error("Machine and ROM versions disagree");
  module = await WebAssembly.compile(bytes);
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
