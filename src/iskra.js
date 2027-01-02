import { peripheralLab } from "./iskra-peripherals.js";
import cascade from "./iskra-cascade.json";
import sokoban from "./iskra-sokoban.json";
import maze from "./iskra-maze.json";
import game2048 from "./iskra-game2048.json";
import eclipse from "./iskra-eclipse.json";
import journey from "./iskra-journey.json";
import video from "./iskra-video.json";
import laser from "./iskra-laser.json";
import xonix from "./iskra-xonix.json";
import junkyard from "./iskra-junkyard.json";
import seabattle from "./iskra-seabattle.json";
import chess from "./iskra-chess.json";
import chess4 from "./iskra-chess4.json";
import chessrom from "./iskra-chessrom.json";
import liveManifest from "./iskra-live.json";
import { historyPanel, withHistory } from "./iskra-literature.js";
import { cassetteReader } from "./iskra-cassette.js";
import { keyboard } from "./iskra-keyboard.js";
import { videoProject } from "./iskra-native-video.js";
import { showHardware } from "./iskra-hardware.js";
import { draw } from "./iskra-display.js";
const el = (id) => document.getElementById(id);
const line = el("line");
const assist = el("assist");
const program = el("program");
let machine, module, worker, tokens, prompt, returnFocus;
let currentRow = "";
let sweep = null;
const configuration = el("configuration");
let trainer = false;
let trainerLibrary, standardLibrary;
const catalog = () => (trainer ? trainerLibrary : standardLibrary);
const selected = () =>
  catalog().programs.find((item) => item.id === program.value);
for (const id of ["chessrom", "film"]) showHardware(el(id + "-hardware"), "rom");
const inputs = el("inputs");
const meaning = {
  1: "Check the statement syntax and assignment.",
  2: "Program memory is full.",
  7: "Check the loop index and step.",
  23: "The variable range exceeds the selected storage.",
  25: "Division by zero.",
  28: "Check the function domain or numeric range.",
  31: "Index outside the byte range.",
  32: "Check the string length. Empty strings are rejected.",
  33: "Check nested subroutine calls.",
  44: "The selected device is unavailable.",
  46: "Check the selected device and cassette position.",
  37: "Input ended without the required delimiter.",
};
function guide() {
  controls.querySelector(".next")?.classList.remove("next");
  el("guide").textContent = "";
  if (sweep === null) return;
  const key = controls.querySelector(
    '[data-switch="' + ((sweep % 107) + 1) + '"]',
  );
  key.classList.add("next");
  el("guide").textContent =
    sweep +
    1 +
    " / 214 · " +
    (sweep >= 107 ? "Use ФИКСАЦИЯ for the lower register. " : "") +
    "Press " +
    key.title;
}
let chessGame = null;
let live = false, paused = false, liveModule, boot = 0;
el("live-source").href = "https://github.com/ddanila/iskra-1256/blob/" +
  liveManifest.research + "/software/motion.txt";
const liveGames = { cascade, sokoban, maze, game2048, laser, xonix, junkyard, seabattle, chess, chess4, chessrom, video, journey, eclipse };
const credited = ({ credit, lines }) =>
  (credit ? "; " + credit + "\n" : "") + lines.join("\n");
el("eclipse-program").href = "data:text/plain;charset=utf-8," + encodeURIComponent(credited(eclipse) + "\n");
el("eclipse-tape").href = "data:application/octet-stream;base64," + eclipse.tape;
for (const [name, { research }] of Object.entries(liveGames)) {
  const repo = "https://github.com/ddanila/iskra-1256/blob/" + research;
  el(name + "-source").href = repo + (name === "chessrom" ? "/examples/fast/chess/game.fast" : "/software/" + name + ".txt");
  el(name + "-guide").href = repo + "/docs/" + name.replace(/^chess.+/, "chess") + ".md";
  el("live-" + name).onclick = () => launchLive(liveGames[name]);
}
for (const button of document.querySelectorAll(".game-pad button"))
  button.onclick = () => liveControl({ key: Number(button.dataset.code) });
// The large chess programs read the arrow keys, ПУСК and letters of the Iskra.
const chessKeys = { ArrowUp: 85, ArrowDown: 88, ArrowLeft: 87, ArrowRight: 90, Enter: 81, " ": 81,
  a: 58, b: 57, c: 67, d: 63, e: 48, f: 55, g: 50, h: 49 };
// Every chess program takes a square as two digits, its file and its rank.
// The labels beside and below the board tell which square was clicked.
function chessSquare(event) {
  const canvas = el("dots"), rows = el("screen").textContent.split("\n");
  const box = canvas.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width * rows[0].length - 0.5;
  const y = Math.floor((event.clientY - box.top) / box.height * rows.length);
  const rank = rows[y]?.match(/^ ([1-8]) /)?.[1];
  const labels = rows.slice(y).find(row => /^ +(A +B +C|H +G +F) /.test(row));
  if (!rank || !labels) return [];
  const [file] = [...labels.slice(0, 36).matchAll(/[A-H]/g)]
    .sort((a, b) => Math.abs(a.index - x) - Math.abs(b.index - x));
  return Math.abs(file.index - x) > 2.5 ? [] : ["ABCDEFGH".indexOf(file[0]) + 1, Number(rank)];
}
function playSquare(keys) {
  // Leave the program time to read the first digit.
  const speed = Number(el("live-speed").value);
  liveControl({ key: keys[0] });
  setTimeout(() => liveControl({ key: keys[1] }), speed ? 250 / speed : 60);
}
function showPad(demo) {
  chessGame = [chess, chess4, chessrom].includes(demo) ? demo : null;
  for (const [name, game] of Object.entries(liveGames))
    el(name + "-pad").hidden = demo !== game;
}
function liveControl(control) {
  if (live) worker.postMessage({ liveControl: control });
}
el("live-speed").onchange = e => liveControl({ speed: Number(e.target.value) });
el("live-pause").onclick = () => {
  paused = !paused;
  el("live-pause").textContent = paused ? "Resume" : "Pause";
  liveControl({ paused });
};
el("live-stop").onclick = () => press(79, false);
el("live-reset").onclick = () => press(108, false);
document.addEventListener("visibilitychange", () => liveControl({ hidden: document.hidden }));
document.addEventListener("keydown", event => {
  if (!live || paused || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest("input,textarea,select,#machine-code,#accuracy")) return;
  const key = (chessGame && chessGame !== chess4 ? chessKeys[event.key.length === 1 ? event.key.toLowerCase() : event.key] : undefined) ??
    { ArrowUp: el("cascade-pad").hidden ? 8 : 5, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 6 }[event.key]
    ?? (/^[0-9]$/.test(event.key) ? Number(event.key) : undefined);
  if (key === undefined) return;
  event.preventDefault();
  if (!event.repeat) liveControl({ key });
});
async function launchLive(demo) {
  const request = boot;
  try {
    const contacts = demo ? demo.contacts :
      sessionContacts(el("draft").value, el("numbered").checked);
    if (contacts.some(token => token.includes("+")))
      throw Error("Use regular draft mode for scheduled stops.");
    setBusy(true);
    if (demo && demo.sha256 !== liveManifest.sha256)
      throw Error("The live listing and machine builds differ.");
    liveModule ??= await WebAssembly.compile(await asset("live.wasm", liveManifest.sha256));
    if (request !== boot) return;
    if (demo) el("ram").value = String(demo.ramKiB ?? 4);
    el("live-panel").open = true;
    const bytes = text => text && Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const tape = bytes(demo?.tape);
    power(contacts, false, tape, undefined, true, bytes(demo?.rom));
    const game = Object.values(liveGames).includes(demo);
    showPad(demo);
    if (game) setCloseup(true);
    el("focus-crt").focus({ preventScroll: true });
    if (game) document.querySelector(".cabinet").scrollIntoView({ block: "center" });
    else el("dots").scrollIntoView({ block: "nearest" });
  } catch (error) {
    if (request !== boot) return;
    setBusy(false);
    el("message").textContent = error.message;
  }
}
el("live-demo").onclick = () => launchLive(liveManifest);
el("live-draft").onclick = () => launchLive(false);
videoProject(previous => {
  if (live && !paused && !el(previous + "-pad").hidden) el("live-pause").click();
});
if (location.hash === "#live-panel" || document.querySelector("#live-panel > .live-game:target"))
  el("live-panel").open = true;

const controls = el("keys");
let clearModifiers = keyboard(controls, press);
function keysBusy(busy, error = false) {
  for (const key of controls.children) {
    key.disabled =
      !worker ||
      (busy && !live &&
        key.dataset.switch !== "108" &&
        (trainer || key.dataset.switch !== "79")) ||
      (error && key.dataset.switch !== "108");
  }
}
keysBusy(true);
el("focus-crt").onclick = () => setCloseup();
el("dots").onclick = event => {
  const keys = live && chessGame ? chessSquare(event) : [];
  if (keys.length) playSquare(keys);
  else setCloseup();
};
el("dots").onpointermove = event => {
  el("dots").style.cursor = live && chessGame && chessSquare(event).length ? "pointer" : "";
};
function setCloseup(value) {
  const cabinet = document.querySelector(".cabinet");
  const close = cabinet.classList.toggle("closeup", value ?? !cabinet.classList.contains("closeup"));
  el("focus-crt").setAttribute("aria-pressed", String(close));
  el("focus-crt").textContent = close ? "Show cabinet" : "Magnify CRT";
}
el("zoom").onclick = () => {
  const magnified = controls.classList.toggle("magnified");
  el("zoom").setAttribute("aria-pressed", String(magnified));
  el("zoom").textContent = magnified ? "Fit keyboard" : "Magnify keys";
};
function setBusy(busy, error = "") {
  if (!busy) live = false;
  if (!live) showPad();
  for (const name of [...Object.keys(liveGames), "demo", "draft"])
    el("live-" + name).disabled = busy || !module || trainer;
  el("live-stop").disabled = el("live-reset").disabled = el("live-pause").disabled = !live;
  configuration.disabled = busy || !module;
  el("message").textContent = error;
  el("state").textContent = error
    ? "Stopped"
    : busy
      ? "Running"
      : prompt === "?"
        ? "Input"
        : "Ready";
  el("state").dataset.mode = error ? "fault" : busy ? "busy" : "ready";
  if (error && sweep !== null) {
    sweep = null;
    guide();
    clearModifiers();
  }
  el("controls").disabled = busy || !!error || sweep !== null;
  keysBusy(busy, !!error);
  el("example").disabled = sweep !== null || busy || !!error || prompt === "?";
  el("reel-play").disabled =
  el("copy-listing").disabled =
    el("run-draft").disabled =
    inputs.disabled =
    el("restore").disabled =
    el("mooring").disabled =
    el("tape").disabled =
    el("peripheral-replay").disabled =
    el("save-tape").disabled =
    el("manual").disabled =
    program.disabled =
    el("play").disabled =
      busy || !machine || !module;
}

function render({
  cells,
  raster,
  width,
  height,
  x,
  y,
  error,
  done,
  polling,
  game,
  serving,
  position,
  length,
  download,
  paper,
}) {
  if (paper) {
    const view = el("paper");
    const follow = view.scrollTop + view.clientHeight >= view.scrollHeight - 4;
    const text = Array.from(paper, (b) =>
      b === 13 ? "" : b === 12 ? "\n\n" : machine.glyphs[b],
    ).join("");
    view.textContent = (view.textContent + text).slice(-65536);
    el("paper-state").textContent = "· output";
    el("save-paper").disabled = el("clear-paper").disabled = false;
    if (follow) view.scrollTop = view.scrollHeight;
  }
  if (download) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([download]));
    link.download = "iskra-1256.tap";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return;
  }
  if (done) {
    el("zones").textContent = length
      ? "Zone position " + position / 256 + " of " + length / 256
      : "Blank tape";
    el("rally").hidden = !serving || !!error;
    el("racket").textContent = "Serve";
    el("island").hidden = !polling || !!error;
    if (polling) {
      const snake = game === "piton";
      el("game-title").textContent = snake ? "Питон и мыши" : "Остров сокровищ";
      el("middle-key").textContent = snake
        ? "5 keeps moving."
        : "5 stops movement.";
      document.querySelectorAll(".directions button")[4].textContent = snake
        ? "5 ·"
        : "5 ■";
    }
    if (!polling || error) el("cruise").checked = false;
  }
  if (cells) {
    const rows = [];
    for (let r = 0; r < height; r++) {
      const row = cells.subarray(r * 64, r * 64 + width);
      rows.push(Array.from(row, (byte) => machine.screenGlyphs[byte]).join(""));
    }
    prompt = rows[y][x - 1];
    const screen = el("screen");
    screen.textContent = rows.join("\n");
    el("large").textContent = rows
      .map((row) => row.trimEnd())
      .join("\n")
      .trimEnd();
    if (done) {
      const code = Array.from(
        screen.textContent.matchAll(/OШИБKA\s+(\d+)/g),
      ).at(-1)?.[1];
      el("diagnostic").textContent = code
        ? "Last visible error " +
          code +
          " · " +
          (meaning[code] || "Check the listing and input.")
        : "";
      if (
        sweep !== null &&
        (sweep === 214 || screen.textContent.includes("HEПPABИЛЬHЫЙ KOД"))
      ) {
        sweep = null;
        clearModifiers();
        guide();
      }
    }
    currentRow = rows[y].slice(0, x);
    draw(el("dots"), raster, width);
  }
  if (done) {
    setBusy(false, error);
    if (returnFocus && !error && document.activeElement === document.body)
      line.focus({ preventScroll: true });
    returnFocus = false;
  }
}

function power(contacts = [], manual = false, tape, game, continuous = false, rom) {
  ++boot;
  live = continuous;
  paused = false;
  el("live-pause").textContent = "Pause";
  el("live-time").textContent = live ? "Loading program…" : "";
  el("rally").hidden = true;
  el("island").hidden = true;
  el("cruise").checked = false;
  el("memory").textContent = el("ram").value;
  sweep = manual ? 0 : null;
  guide();
  el("diagnostic").textContent = "";
  if (!module) return location.reload();
  returnFocus = false;
  clearModifiers();
  worker?.terminate();
  setBusy(true);
  line.value = "";
  worker = new Worker(new URL("./iskra.worker.js", import.meta.url), {
    type: "module",
  });
  worker.onmessage = (event) => {
    if (event.target !== worker) return;
    if (event.data.clock !== undefined) {
      const { clock, rate, paused } = event.data;
      el("live-time").textContent = (clock / 1e7).toFixed(2) + " s · " +
        (paused ? "Paused" : rate.toFixed(2) + "× measured");
      return;
    }
    if (live && event.data.done) el("live-time").textContent = "Clock stopped";
    render(event.data);
  };
  worker.onerror = () =>
    setBusy(false, "Could not run the machine. Try a cold restart.");
  worker.postMessage({
    module: live ? liveModule : module,
    live: live ? { speed: Number(el("live-speed").value), hidden: document.hidden } : null,
    trainer,
    reset: true,
    game,
    contacts,
    kib: Number(el("ram").value),
    adc: el("adc").checked,
    tape,
    rom,
  });
}

function trainerContacts(source) {
  const keys = machine.trainer.keys;
  const result = [];
  let quoted = false;
  const text = source.toUpperCase().replaceAll("−", "-").replaceAll("×", "*");
  for (let i = 0; i < text.length;) {
    const token = quoted
      ? text[i]
      : tokens.find((key) => text.startsWith(key, i));
    if (!Object.hasOwn(keys, token))
      throw Error(
        "Unknown trainer key “" +
          text[i] +
          "” on line " +
          text.slice(0, i).split("\n").length +
          ".",
      );
    result.push(keys[token].toString(16));
    if (token === "'") quoted = !quoted;
    i += token.length;
  }
  return result;
}

function trainerDraft(text) {
  const source = uncredited(text).trim().replaceAll("\r", "");
  if (!source) throw Error("Enter a program first.");
  // A main program and a separately entered procedure end in END$ each.
  if (/END\s*\$$/i.test(source))
    return trainerContacts(source + "<DISPLAY>");
  if (/\$\$<(D-RUN|DEBUG|TRACE)><DISPLAY>$/i.test(source))
    return trainerContacts(source);
  const end = source.indexOf("$$");
  if (end < 0) return trainerContacts(source + "$$<DISPLAY>");
  const body = source.slice(0, end + 2);
  const rest = source
    .slice(end + 2)
    .trim()
    .replace(/^<DISPLAY>/i, "")
    .trim();
  return trainerContacts(body + "<DISPLAY>" + (rest ? rest + " " : ""));
}

// Match the native console's longest key legend, except inside quotes.
function encode(text) {
  if (trainer) {
    const command = text.endsWith("$$") || /<(DISPLAY|RUN)>$/i.test(text);
    return trainerContacts(command ? text : text + "\n");
  }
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

// Compile the whole draft before resetting. Only keyboard contacts cross
// into the worker. Session syntax matches the native console, including
// the raw switch rows and scheduled stops used by factory diagnostics.
// The first line of a listing names its author. It is not a keystroke.
const uncredited = (text) => text.replace(/^; ©.*(?:\r?\n|$)/gm, "");

function sessionContacts(source, numbered) {
  const contacts = [];
  let statement = 1;
  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    let row = raw.trim();
    if (!row || row.startsWith("; ©")) continue;
    try {
      if (numbered) {
        const match = row.match(/^(\d+)\s+(.+)$/);
        if (!match || Number(match[1]) !== statement)
          throw Error(
            "Expected statement " + statement + " followed by a space.",
          );
        statement++;
        row = "#" + match[2];
      }
      const delay = row.match(/\s+~(\d{1,9})$/);
      if (delay) {
        if (!Number(delay[1])) throw Error("Stop delay must be positive.");
        row = row.slice(0, delay.index);
      }
      if (row.startsWith("@")) {
        const hex = row.slice(1).trim();
        if (!/^(?:[\da-f]{2}\s*)+$/i.test(hex))
          throw Error("Expected hex key codes after @.");
        for (const code of hex.match(/[\da-f]{2}/gi)) contacts.push(code);
      } else {
        for (const code of encode(row)) contacts.push(code);
      }
      if (delay) contacts[contacts.length - 1] += "+" + delay[1];
    } catch (error) {
      throw Error("Line " + (index + 1) + " · " + error.message);
    }
  }
  if (!contacts.length) throw Error("Enter a program first.");
  if (numbered) contacts.push(...encode("СЧЕТ"));
  return contacts;
}
el("copy-listing").onclick = () => {
  el("draft").value = credited(selected());
  if (trainer && selected().modeKeys)
    el("draft").value += "$$" + selected().modeKeys + "<DISPLAY>";
  if (trainer && selected().inputs)
    el("draft").value +=
      "$$<DISPLAY>" + inputs.value.trim().split(/\s+/).join(" ");
  el("numbered").checked = false;
};
el("run-draft").onclick = () => {
  try {
    const text = el("draft").value;
    power(
      trainer
        ? trainerDraft(text)
        : sessionContacts(text, el("numbered").checked),
      false,
      undefined,
      selected().game ? selected().id : undefined,
    );
  } catch (error) {
    el("message").textContent = error.message;
  }
};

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
    !trainer &&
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
  if (live && sw !== 108 && sw !== 79) {
    liveControl({ key: (sw - 1) | (lower ? 128 : 0) });
    return;
  }
  if (trainer && sw === 108) return power();
  if (sw === 108) {
    line.value = "";
    sweep = null;
    guide();
  }
  if (el("state").dataset.mode === "busy") {
    const interrupt = sw === 108 ? "reset" : "stop";
    worker.postMessage({ interrupt, contacts: [sw === 108 ? "reset" : "4e"] });
    return;
  }
  if (sweep !== null) {
    sweep++;
    if (sweep < 214) guide();
    setBusy(true);
    worker.postMessage({
      contacts: [((sw - 1) | (lower ? 128 : 0)).toString(16)],
    });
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
function racket() {
  if (el("rally").hidden) return;
  if (el("state").dataset.mode === "busy") {
    worker.postMessage({ interrupt: "return" });
  } else {
    el("racket").textContent = "Return";
    press(2, false);
  }
}
el("racket").onclick = racket;
document.addEventListener("keydown", (event) => {
  if (
    el("rally").hidden ||
    event.code !== "Space" ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.target.closest("#machine-code, #accuracy") ||
    event.target.matches(
      "input,textarea,select,summary,button:not(#racket,#play)",
    )
  )
    return;
  event.preventDefault();
  if (!event.repeat) racket();
});
function steer(digit) {
  if (el("island").hidden || el("state").dataset.mode !== "ready") return;
  press(Number(digit) + 1, false);
}
for (const [i, symbol] of Array.from("↖↑↗←■→↙↓↘").entries()) {
  const button = document.createElement("button");
  const digit = "789456123"[i];
  button.textContent = digit + " " + symbol;
  button.onclick = () => steer(digit);
  document.querySelector(".directions").append(button);
}
document.addEventListener("keydown", (event) => {
  if (
    event.target.closest("#machine-code, #accuracy") ||
    el("island").hidden ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.target.matches("input,textarea,select")
  )
    return;
  const digit =
    { ArrowUp: 8, ArrowLeft: 4, ArrowRight: 6, ArrowDown: 2 }[event.key] ||
    (/^[1-9]$/.test(event.key) && event.key);
  if (digit) {
    event.preventDefault();
    steer(digit);
  }
});
setInterval(() => {
  if (el("cruise").checked && !document.hidden) steer(0);
}, 400);
el("save-tape").onclick = () => {
  if (el("controls").disabled || !currentRow.startsWith(":")) {
    el("message").textContent =
      "Save at the colon prompt after entering program lines.";
    return;
  }
  setBusy(true);
  worker.postMessage({
    save: true,
    tape: new Uint8Array(),
    contacts: encode("ВЫВОДП(,)"),
  });
};
el("tape").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size < 512 || file.size % 256 || file.size > 1048576)
      throw Error("Choose a complete Iskra program in 256-byte zones.");
    const tape = new Uint8Array(await file.arrayBuffer());
    if (trainer) return;
    if (tape[0] !== 1 || !tape.some((v, i) => i % 256 === 0 && v === 28))
      throw Error("Missing Iskra program header or closing zone.");
    power(encode("ВВОДП(,)"), false, tape);
  } catch (error) {
    el("message").textContent = error.message;
  }
};
el("save-paper").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([el("paper").textContent], { type: "text/plain;charset=utf-8" }),
  );
  link.download = "iskra-print.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
el("clear-paper").onclick = () => {
  el("paper").textContent = el("paper-state").textContent = "";
  el("save-paper").disabled = el("clear-paper").disabled = true;
};
el("mooring").onclick = () => {
  const contacts = sessionContacts(machine.mooring, false);
  automaticRam = false;
  el("ram").value = "64";
  el("printer").open = true;
  power(contacts);
  el("printer").scrollIntoView({ block: "center" });
};
el("restart").onclick = () => power();
el("list").onclick = () => send("LIST");
el("example").onclick = () => send("372*123⇒A00");
el("manual").onclick = () => {
  const item = selected();
  power(
    item.contacts.slice(0, item.start),
    item.id === "factory-keyboard",
    undefined,
    item.game ? item.id : undefined,
  );
};
el("restore").onclick = () => {
  inputs.value = selected().inputs.join("\n");
};
el("play").onclick = () => {
  const item = selected();
  if (item.printer) {
    el("printer").open = true;
    el("printer").scrollIntoView({ block: "center" });
  }
  if (!item.inputs || inputs.value === item.inputs.join("\n"))
    return power(
      item.contacts,
      false,
      undefined,
      item.game ? item.id : undefined,
    );
  try {
    const values = inputs.value.trim().split("\n");
    if (values.length !== item.inputs.length)
      throw Error("Enter " + item.inputs.length + " numbers, one per line.");
    if (
      ["workbook-fit", "workbook-error"].includes(item.id) &&
      values[0] !== item.inputs[0]
    )
      throw Error(
        "Keep the sample count at " +
          item.inputs[0] +
          " or use the program editor to change the dataset size.",
      );
    if (item.id === "history-namyv") {
      const shares = values.map(Number);
      if (shares.some(x => !Number.isFinite(x) || x <= 0) || shares[0] < 3 ||
          Math.abs(shares.reduce((a, b) => a + b, 0) - 100) > 1e-8)
        throw Error("Use positive percentages totaling 100, with at least 3% in the first bin.");
    }
    const contacts = item.contacts.slice(0, item.start);
    if (trainer) {
      const numbers = values.map((value) =>
        value.trim().replaceAll("−", "-").toUpperCase(),
      );
      if (
        numbers.some(
          (value) => !/^-?(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?$/.test(value),
        )
      )
        throw Error("Use one number per line, for example 2.5 or 1.1E6.");
      if (item.id.startsWith("calibration")) {
        const n = Number(item.inputs[0]);
        const mIndex = 1 + 2 * n;
        const m = Number(item.inputs[mIndex]);
        if (Number(numbers[0]) !== n || Number(numbers[mIndex]) !== m)
          throw Error(
            "Keep N = " +
              n +
              " and M = " +
              m +
              " or change the dataset in the program editor.",
          );
      }
      return power(contacts.concat(trainerContacts(numbers.join(" ") + " ")));
    }
    for (let value of values) {
      value = value.trim().replace(/^[-−](.+)$/, "$1ЗН");
      if (!/^(?:\d+\.?\d*|\.\d+)(?:ЗН)?$/.test(value))
        throw Error("Use one number per line, for example 2.5 or −3.");
      contacts.push(...encode(value));
    }
    const delay = item.contacts.at(-1).match(/\+\d+$/);
    if (delay) contacts[contacts.length - 1] += delay[0];
    power(contacts);
  } catch (error) {
    el("message").textContent = error.message;
  }
};
let automaticRam = false;
el("ram").addEventListener("change", () => {
  automaticRam = false;
});
program.onchange = () => {
  el("adc").checked = !!selected().adc;
  const ram = el("ram");
  if (automaticRam) ram.value = "4";
  automaticRam = ram.value === "4" && selected().ramKiB > 4;
  if (automaticRam) ram.value = String(selected().ramKiB);
  const {
    id,
    expected,
    inputs: replies,
    corrections,
    source,
    url,
  } = selected();
  const urlState = new URL(location.href);
  if (trainer) urlState.searchParams.set("mode", "trainer");
  else urlState.searchParams.delete("mode");
  if (id !== (trainer ? "product" : "library-03"))
    urlState.searchParams.set("program", id);
  else urlState.searchParams.delete("program");
  history.replaceState(null, "", urlState);
  el("input-guide").textContent =
    "One number per line. " + (selected().inputGuide || "");
  el("restoration").hidden = !corrections;
  el("restoration").open = false;
  el("source").textContent = source || "";
  el("source").href = url || "";
  el("corrections").textContent = corrections || "";
  el("credit").textContent = selected().credit || (source ? "Source: " + source : "");
  el("listing").textContent = credited(selected());
  el("replies").hidden = !replies;
  el("replies").open = false;
  inputs.value = replies?.join("\n") || "";
  el("manual").hidden =
    !selected().game && id !== "factory-keyboard" && id !== "factory-06";
  el("manual").textContent = selected().game
    ? "Start game without sample inputs"
    : id === "factory-06"
      ? "Start manual display test"
      : "Start manual key test";
  const note =
    {
      "factory-07": " The reported size follows your RAM selection.",
      "library-09": " The replay presses ОСТАН after ten values.",
      "library-11":
        " The printed listing may contain a variable typo. Try a second input at the question mark.",
      "factory-keyboard":
        " Restart & run tests both registers automatically. For manual testing, follow the highlighted key.",
    }[id] ||
    (["library-10", "library-12"].includes(id)
      ? " At the question mark, enter another argument."
      : "");
  const prefix = selected().kind === "modern" ? "Modern program · "
    : selected().kind === "adapted" ? "Adapted program · "
    : selected().kind === "original" ? "Original listing · "
    : id === "history-ingot-print" ? "Printed diagnostic · " : id.startsWith("history-") ? "Reconstruction · " : "Worked example · ";
  el("hint").textContent = prefix + expected + note;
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

// Inspect recorded paths without changing either emulated machine.
function decimalReplay(traces) {
  const box = document.createElement("div");
  box.id = "decimal-replay";
  const label = document.createElement("label");
  label.textContent = "Compare a decimal subtraction";
  const select = document.createElement("select");
  select.id = "trace-choice";
  label.htmlFor = select.id;
  const output = document.createElement("div");
  output.setAttribute("aria-live", "polite");
  const hex = (n, width = 4) => n.toString(16).toUpperCase().padStart(width, "0");
  for (const [index, t] of traces.entries()) {
    const image = t.pc === 0x1125 ? "П7" : "П10 + П9";
    select.add(new Option(`${index + 1} · ${image} · ${t.session} · ${hex(t.pc)}`, index));
  }
  const render = () => {
    const t = traces[select.selectedIndex];
    const description = document.createElement("p");
    description.textContent = `At ${hex(t.pc + 1)}, W2 determines whether to subtract again. The manual path matches the recorded run through return to ${hex(t.returnPC)}. The alternative is a simulation.`;
    const paths = [
      ["Manual §1.10 · copy W1", t.manual],
      ["Alternative · full-width no-borrow", t.fullWidth],
    ];
    output.replaceChildren(description, ...paths.map(([name, path]) => {
      const row = document.createElement("p");
      const heading = document.createElement("strong");
      heading.textContent = name;
      const code = document.createElement("code");
      code.textContent = path.branches.map(pc => hex(pc)).join(" → ");
      row.append(heading, document.createElement("br"), code,
        document.createElement("br"), `Decimal field ${path.result} · ACC ${hex(path.acc, 2)}`);
      return row;
    }));
  };
  select.addEventListener("change", render);
  render();
  box.append(label, select, output);
  return box;
}

// Samples come from the research runner. Never step the visitor's CPU.
function probeTiming(container, {trace, alternatives, feedback, paths}) {
  const ticks = trace.map(line => line.split(" "));
  const slider = container.querySelector("input");
  slider.max = ticks.length;
  slider.value = 2;
  const chart = container.querySelector(".probe-signals");
  chart.replaceChildren();
  const events = tick => parseInt(tick[9], 16);
  for (const [label, high] of [
    ["ROM request", t => t[6] === "1"],
    ["AP count", t => events(t) & 2],
    ["W1", t => t[5][0] === "2"],
    ["W2", t => t[5][1] === "2"],
    ["RAM call", t => events(t) & 4096],
    ["Retire", t => events(t) & 0x800000],
  ]) {
    const name = document.createElement("span");
    name.textContent = label;
    const wave = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    wave.setAttribute("viewBox", `0 0 ${ticks.length} 16`);
    wave.setAttribute("preserveAspectRatio", "none");
    const path = document.createElementNS(wave.namespaceURI, "path");
    path.setAttribute("d", "M0 13 " + ticks.map(t => `V${high(t) ? 3 : 13}h1`).join(""));
    path.setAttribute("vector-effect", "non-scaling-stroke");
    wave.append(path);
    chart.append(name, wave);
  }
  slider.oninput = () => {
    const [edge, period, phase, pc, acc, flags, request, sp, bank] = ticks[slider.value - 1];
    const x = (slider.value - 0.5) * 100 / ticks.length;
    chart.style.setProperty("--tick", x + "%");
    container.querySelector("output").textContent =
      `Tick ${edge}/${ticks.length} · P${+period+1}.t${+phase+1} · PC ${pc} · ACC ${acc} · SP ${sp} · bank ${bank} · ROM ${request} · W1/W2 ${flags}`;
  };
  slider.oninput();
  const notes = container.querySelector(".probe-notes");
  notes.replaceChildren();
  const note = text => {
    const line = document.createElement("p");
    line.textContent = text;
    notes.append(line);
  };
  if (feedback.length) {
    note(`Assuming carry on 225 clears the П5 latch, offsets 0–7 take ${feedback.join(", ")} free-running half cycles. Both models agree on this prediction. Measure 225 and 234 at IV.t2 to check it. The chart includes C memory service ticks on a separate time scale.`);
    note("The sequence 58 followed by this byte with initial ACC 10 writes 0F at address zero. Both decimal paths stop on that invalid digit.");
  }
  if (alternatives.length) {
    note("Injected changes after the probe show what to measure on hardware. Each pair gives the original result first, then the changed result.");
    for (const change of alternatives) note(change);
  }
  const pins = container.querySelector(".probe-pins");
  pins.replaceChildren();
  for (const pin of paths) {
    const line = document.createElement("li");
    line.textContent = `${pin.board} (${pin.variant}) · ${pin.source} → ${pin.sink} · ${pin.condition} · ${pin.evidence}`;
    pins.append(line);
  }
}

function opcodeEvidence({ undocumented, decodeAudit, encodings }) {
  const panel = document.createElement("section");
  panel.id = "opcode-evidence";
  panel.innerHTML = `
    <h2>Undocumented opcodes</h2>
    <p>Table 12 lists 244 instruction bytes. Six others share control signals with listed instructions. Six remain unresolved. Neither firmware executed any of these twelve bytes in the catalog runs.</p>
    <p>250 executable encodings · 244 documented · 6 experimental (amber) · 6 guarded (red)</p>
    <div class="opcode-map" role="group" aria-label="Opcode map. Use arrow keys to inspect bytes."></div>
    <p class="encoding-detail" aria-live="polite"></p>
    <label>Undocumented byte details <select></select></label>
    <div aria-live="polite">
      <strong></strong>
      <p class="trial"></p>
      <p class="timing"></p>
      <p class="handling"></p>
    </div>
    <details><summary>Firmware occurrences</summary>
      <div class="roles"></div>
      <p>Counts refer to known locations. Possible instruction addresses come from following both sides of branches and assuming calls return. Some lead into data.</p>
    </details>
    <details class="probe-lab"><summary>Experimental sequence at 31FF</summary>
      <p class="sequence-result"></p>
      <p>The trace starts with ACC 07 and a pending keyboard request. Move the marker to inspect a C tick. In the readout, 1 means low and 2 means high for W1 and W2.</p>
      <div class="probe-signals" aria-hidden="true"></div>
      <input type="range" min="1" aria-label="Experimental tick">
      <output></output>
      <div class="probe-notes"></div>
      <p>Selected signal paths and drawing variants</p>
      <ul class="probe-pins"></ul>
    </details>
    <details><summary>Edge trace at 12FF</summary>
      <p>One trial with accumulator 01. Columns show edge, period and phase, ROM addresses, accumulator, W1/W2, stack pointer, bank, RAM page, raw M2/F and events. Flag values 1 and 2 mean low and high.</p>
      <pre tabindex="0"></pre>
    </details>`;
  const select = panel.querySelector("select");
  for (const code of Object.keys(undocumented).sort()) {
    select.append(new Option(code.toUpperCase() + " · " + undocumented[code].description, code));
  }
  const grid = panel.querySelector(".opcode-map");
  const describe = (index) => {
    const row = encodings[index];
    const button = grid.children[index];
    const previous = grid.querySelector('[aria-pressed="true"]');
    if (previous) {
      previous.tabIndex = -1;
      previous.setAttribute("aria-pressed", "false");
    }
    button.tabIndex = 0;
    button.setAttribute("aria-pressed", "true");
    panel.querySelector(".encoding-detail").textContent =
      button.title + (row.form === "unknown" ? "" : " · " + row.size + " byte" + (row.size === "1" ? "" : "s") + " · " + row.effect);
  };
  encodings.forEach((row, index) => {
    const button = document.createElement("button");
    const code = row.opcode.toLowerCase();
    const status = !decodeAudit[code] ? "documented" : undocumented[code].peer ? "experimental" : "guarded";
    button.textContent = row.opcode;
    button.className = status;
    button.tabIndex = -1;
    button.onkeydown = (event) => {
      const delta = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-16, ArrowDown:16}[event.key];
      if (!delta) return;
      event.preventDefault();
      const next = grid.children[(index + delta + 256) % 256];
      next.click();
      next.focus();
    };
    button.title = [row.opcode, status, row.name, row.manual].join(" · ");
    button.setAttribute("aria-label", button.title);
    button.onclick = () => {
      if (decodeAudit[code]) {
        select.value = code;
        update();
      } else describe(index);
    };
    grid.append(button);
  });
  select.value = "38";
  const update = () => {
    const code = select.value;
    describe(parseInt(code, 16));
    const row = undocumented[code];
    const label = code.toUpperCase();
    const peer = row.peer?.toUpperCase();
    panel.querySelector("strong").textContent = peer
      ? `${label} shares the modeled controls of ${peer} (${row.description})`
      : `${label} has no visible decoder output connection`;
    const stops = row.cases - row.retired;
    const exception = {
      "33": "An unwritten stack slot stopped both probes.",
      "38": "Two missing ROM reads stopped both probes. With ACC=FE the table reads the opcode itself, so 38 and 30 select different targets.",
      "3d": "Invalid decimal input stopped both probes.",
      "3e": "Invalid decimal input stopped both probes.",
    }[code];
    panel.querySelector(".trial").textContent = peer
      ? `${row.retired} paired trials completed. ${exception || "All tested states agreed."}`
      : `All ${stops} trials stopped before the first address increment. The timing model shows a common count pulse. We cannot confirm a no-op.`;
    const [low, high] = row.projection.halfCycles;
    panel.querySelector(".timing").textContent = high === null
      ? `With signal 234 low, the timing circuit returned to its starting phase after ${low} half cycles. With it high, the circuit did not return within 96. Decimal correction timing remains open.`
      : `The timing circuit returned to its starting phase after ${low} half cycles with signal 234 either high or low.`;
    panel.querySelector(".handling").textContent = decodeAudit[code].handling === "trap"
      ? "The playable CPU stops on this byte. The disassembler preserves it as .byte."
      : `Experimental ${encodings[parseInt(code,16)].name} runs by default. The lab preserves .byte unless experimental mnemonics are enabled. ` +
        `${row.validation.overlays.length} temporary overlays passed in both engines. Catalog sessions reached ${row.validation.sites.p7} П7 and ${row.validation.sites.trainer} trainer sites for the documented instruction.`;
    panel.querySelector("pre").textContent = row.trace.join("\n");
    const lab = panel.querySelector(".probe-lab");
    const {deep} = row;
    lab.querySelector(".sequence-result").textContent =
      `${deep.count} sequences per model · ${deep.edges.toLocaleString("en-US")} C ticks · ${deep.waits.toLocaleString("en-US")} held ticks. ` +
      (peer ? `Selected control signals match ${deep.control}.` :
        `With open outputs assumed unloaded, both this byte and ${deep.control} advance PC once and preserve ACC, W1 and W2. W0 clears.`) +
      " The formal check covers selected controls. Physical behavior remains unverified.";
    probeTiming(lab, deep);
    const roles = panel.querySelector(".roles");
    roles.replaceChildren();
    for (const [image, r] of [["П7", row.rom.p7], ["П10 + П9", row.rom.trainer]]) {
      const line = document.createElement("p");
      line.textContent = `${image} · ${r.known} locations (${r.reconstructed} reconstructed), ${r.executed} instructions, ${r.operand} operands, ${r.lookup} table reads, ${r.unobserved} unobserved.` +
        (r.possible.length ? " Possible addresses include " + r.possible.join(", ") + "." : "");
      roles.append(line);
      for (const w of r.witnesses) {
        const path = document.createElement("p");
        path.textContent = `${w.pc} · ${w.returnedPath ? "Matched call path" : "Speculative path only"} · ${w.path.join(" → ")}. Nearby bytes, centered on ${label} · ${w.context}.` +
          (w.dispatch.length ? " Possible table reads (dispatch + ACC) · " + w.dispatch.join(", ") : "");
        roles.append(path);
      }
      if (r.witnesses.length) {
        const limits = document.createElement("p");
        limits.textContent = `Paths show address/bank=byte. The second search starts at power and Reset, follows recorded dispatch targets and requires matching returns. It stops before stack wrap at ${r.walk.depthCuts} call sites` +
          (r.walk.holes.length ? " and at ROM gaps " + r.walk.holes.join(", ") : "") + ". Missing paths may still exist.";
        roles.append(limits);
      }
    }
  };
  select.addEventListener("change", update);
  update();
  return panel;
}

function libraryComparison(results) {
  const panel = document.createElement("section");
  panel.id = "circuit-library";
  const number = (n) => n.toLocaleString("en-US");
  const matches = results.filter((r) => r.matched).length;
  const total = results.reduce((sum, r) => sum + r.retired, 0);
  panel.innerHTML = `
    <h2>Software library comparison</h2>
    <p>${matches} of ${results.length} sessions matched across ${number(total)} instructions. Both CPUs replayed the same contacts. Checks covered register and RAM activity, keyboard waits, CRT and printer output, and final RAM contents.</p>
    <label>Inspect a session <select></select></label>
    <p aria-live="polite"></p>
    <p>These are recorded runs. The circuit model uses experimental decimal correction and a second RAM bank for 8 KiB sessions. Both CPUs share keyboard and display components.</p>`;
  const select = panel.querySelector("select");
  const byId = new Map(results.map((r) => [r.id, r]));
  for (const [label, programs] of [["П7", machine.programs], ["П10 + П9", machine.trainer.programs]]) {
    const group = document.createElement("optgroup");
    group.label = label;
    for (const item of programs) {
      if (!byId.has(item.id)) throw Error("Missing session comparison");
      group.append(new Option(item.title, item.id));
    }
    select.append(group);
  }
  const update = () => {
    const row = byId.get(select.value);
    panel.querySelector("[aria-live]").textContent = [
      row.matched ? "Matched" : "Difference",
      number(row.retired) + " instructions",
      number(row.contacts) + " contacts",
      number(row.displayBytes) + " CRT bytes",
      number(row.printerBytes) + " printer bytes",
    ].join(" · ");
  };
  select.addEventListener("change", update);
  update();
  return panel;
}

function circuitBoot({ boots, matrix }) {
  const panel = document.createElement("section");
  panel.id = "circuit-boot";
  panel.innerHTML = `
    <h2>Independent circuit boot</h2>
    <p>The edge model ran both 4 KiB machines from zeroed RAM, accepted one key and returned to an armed wait. The exhibit uses the fast CPU. Both share keyboard and screen models.</p>
    <label>Firmware <select>
      <option value="p7">П7 · reconstructed</option>
      <option value="trainer">П10 + П9 · trainer</option>
    </select></label>
    <div class="boot-path"></div>
    <p class="comparison"></p>
    <details><summary>Terminal trace</summary>
      <p>Hexadecimal values except instruction counts. B shows device, command, output, status and input. D shows the display write, geometry, cursor and bell count. K marks the key and I marks an armed wait.</p>
      <pre></pre>
    </details>
    <details><summary>RAM and Reset results</summary>
      <p>Cold starts include a key. A cycle repeats the complete CPU and RAM state without display output. For unknown RAM, 00 and FF fills show how the first unresolved branch can go either way.</p>
      <div class="boot-scroll"><table>
        <thead><tr><th>RAM</th><th>Cold</th><th>Immediate Reset</th><th>Reset after run</th></tr></thead>
        <tbody></tbody>
      </table></div>
    </details>`;
  const select = panel.querySelector("select");
  const pc = (value) => value.padStart(4, "0").toUpperCase();
  const update = () => {
    const boot = boots[select.value];
    const path = panel.querySelector(".boot-path");
    path.replaceChildren();
    for (const [label, value] of [
      ["Armed at", pc(boot.idle[0][0])],
      ["Key code", boot.contact.padStart(2, "0")],
      ["CRT", boot.display],
      ["Rearmed at", pc(boot.idle[1][0])],
    ]) {
      const item = document.createElement("span");
      const code = document.createElement("code");
      code.textContent = value;
      item.append(label, code);
      path.append(item);
    }
    const rows = matrix.filter((row) => row.image === select.value);
    const waits = rows.filter((row) => row.stop === "idle").length;
    panel.querySelector(".comparison").textContent =
      `${boot.retired.toLocaleString("en-US")} instructions compared with the fast CPU. ` +
      "Both engines agree on logical W2 after its first write. " +
      `${waits} of ${rows.length} startup trials reached a wait.`;
    panel.querySelector("pre").textContent = boot.trace.join("\n");
    const table = panel.querySelector("tbody");
    table.replaceChildren();
    for (const seed of new Set(rows.map((row) => row.seed))) {
      const tr = table.insertRow();
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = seed;
      tr.append(th);
      for (const stage of ["cold", "immediate Reset", "Reset after run"]) {
        const {stop, pc: address, period, witnesses, retired} = rows.find((row) => row.seed === seed && row.stage === stage);
        const cell = tr.insertCell();
        cell.textContent = (stop === "P4_D5_condition" ? "unknown condition" : stop) + " · " + pc(address);
        if (period) cell.textContent += ` · period ${period}`;
        else if (witnesses) cell.textContent += ` · 00 → ${pc(witnesses["00"])} / FF → ${pc(witnesses.ff)}`;
        else cell.textContent += " · " + retired.toLocaleString("en-US");
      }
    }
  };
  select.addEventListener("change", update);
  update();
  return panel;
}

function romExplorer(core) {
  const panel = document.createElement("details");
  panel.id = "p7-explorer";
  panel.innerHTML = "<summary>П7 ROM evidence explorer</summary><section></section>";
  const body = panel.querySelector("section");
  let loading = false;
  panel.addEventListener("toggle", async () => {
    if (!panel.open || loading) return;
    loading = true;
    body.textContent = "Loading ROM evidence…";
    try {
      const digest = import.meta.env.VITE_ISKRA_AUDIT;
      const [bytes, module] = await Promise.all([
        asset("p7-audit.json", digest), import("./iskra-audit.js"),
      ]);
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (data.version !== 1 || data.core !== core || data.wasm !== machine.sha256) throw Error("Different core");
      module.explore(body, data, digest);
    } catch {
      body.textContent = "Evidence unavailable. Reopen this section to retry.";
      loading = false;
    }
  });
  return panel;
}

function accuracyPanel() {
  const panel = el("accuracy");
  const content = el("evidence");
  let loading = false;
  const show = async () => {
    if (!panel.open || loading) return;
    loading = true;
    try {
      const bytes = await asset("accuracy.json", import.meta.env.VITE_ISKRA_ACCURACY);
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (
        data.version !== 1 ||
        data.manifest !== import.meta.env.VITE_ISKRA_MANIFEST ||
        ["research", "core", "hardware", "sha256"].some(
          (key) => data[key] !== machine[key],
        )
      ) throw Error("Different build");
      const { p7, sparse, trainer } = data.cold;
      const { coverage, timing, flagTrials, decimalLoops, decodeAudit } = data;
      const [firstRead, cutRead] = data.acquisitions;
      const combined = flagTrials["48"];
      const number = (n) => n.toLocaleString("en-US");
      const notes = [
        ["One CPU, two ROM images",
          `${data.sessions} museum sessions retired ${number(data.retired)} instructions across ${data.opcodes} of 244 listed encodings. FORTRAN IV and ALGOL 60 share the trainer ROM. ${number(data.vectors)} separate HDL checks passed for arithmetic, logic and branch conditions.`],
        ["Earlier circuit baseline",
          `The П7 comparison reached ${number(p7.captures)} instruction captures and ${number(p7.transactions)} RAM events before stopping at ${p7.pc}. With reconstructed bytes disabled, it stops at ${sparse.pc.toUpperCase()}. The trainer reaches ${trainer.pc}, where that profile stops before indexed dispatch.`],
        ["Reset branch at 1806",
          `The baseline circuit kept the old W2 after reading RAM. Clocking the flags on that read sent ${Object.keys(combined.resets).length} reset runs to 18F7, matching the emulator. With low carry enabled too, all ${combined.powerRuns} П7 cold starts agree on known flags through ${p7.pc}. The exact clock timing remains open.`],
        ["Decimal flags",
          `The manual specifies copying W1 to W2 when subtracting with РгО2. We replayed ${decimalLoops.byPC["1125"]} П7 cases and ${decimalLoops.byPC["07a1"]} trainer cases. Using full-width no-borrow changed the returned accumulator in ${decimalLoops.differentAcc} cases. The emulator already follows the manual.`],
        ["Undocumented opcode 39",
          `39 shares decoder signals with ${decodeAudit["39"].sameLines.join(", ")} (BANK). Both passed bank selection, call and return tests. Neither firmware exercised 39. It remains experimental, and ${Object.values(decodeAudit).filter(d => d.handling === "trap").length} other unlisted encodings still stop execution.`],
        ["Two faulty П7 reads",
          `The first read (${firstRead.file}) had ${firstRead.reportedA6} A6. For the second (${cutRead.file}), A6 was ${cutRead.reportedA6}. Comparing addresses that differ only in bit 6 gives ${number(firstRead.differingPairs)} differing pairs in the first file and ${number(cutRead.differingPairs)} in the second. Both repeat all 512 pairs at 2000–23FF. Neither verifies the missing half.`],
        ["П7 reconstruction",
          `Catalog sessions read ${coverage.catalog} of ${coverage.experimental} reconstructed bytes. Additional probes bring that to ${coverage.experimental - coverage.unreached.length}. The ${coverage.holes} missing bytes remain guarded, including binary output at 22FF. A read alone cannot establish the original value.`],
        ["Timing",
          `The Д15 timing test and its keyboard entry retired ${number(timing["factory-03"].retired)} instructions. The manual gives an estimated ${timing["factory-03"].manualUs.map((v) => (v / 1e6).toFixed(2)).join("–")} seconds before refresh and external waits. The trainer still waits for a repeated five-instruction polling loop.`],
      ];
      const link = document.createElement("a");
      link.href = "https://github.com/ddanila/iskra-1256/blob/" + data.research + "/docs/accuracy.md";
      link.textContent = "Methods and limitations ↗";
      const file = document.createElement("a");
      file.href = import.meta.env.BASE_URL + "iskra-1256/accuracy.json?v=" + import.meta.env.VITE_ISKRA_ACCURACY;
      file.textContent = "Measurement data (JSON)";
      const sources = document.createElement("div");
      const flags = document.createElement("a");
      flags.href = link.href.replace("accuracy.md", "flags.md");
      flags.textContent = "Flag circuits and replay method ↗";
      const circuit = document.createElement("a");
      circuit.href = link.href.replace("accuracy.md", "circuit-boot.md");
      circuit.textContent = "Reproduce both circuit boots ↗";
      const opcodes = document.createElement("a");
      opcodes.href = link.href.replace("accuracy.md", "undocumented.md");
      opcodes.textContent = "Decoder drawings and experiments ↗";
      sources.append(link, document.createElement("br"), opcodes, document.createElement("br"), circuit, document.createElement("br"), flags, document.createElement("br"), file);
      content.replaceChildren(...notes.map(([title, text]) => {
        const block = document.createElement("div");
        const heading = document.createElement("h2");
        const body = document.createElement("p");
        heading.textContent = title;
        body.textContent = text;
        block.append(heading, body);
        return block;
      }), sources, romExplorer(data.core), libraryComparison(data.circuit.library), circuitBoot(data.circuit), opcodeEvidence(data), decimalReplay(data.decimalTraces));
    } catch {
      content.textContent = "No matching measurements are available for this build.";
      loading = false;
    }
  };
  panel.addEventListener("toggle", show);
  if (location.hash === "#accuracy") panel.open = true;
  show();
}

async function load() {
  const data = await asset("machine.json", import.meta.env.VITE_ISKRA_MANIFEST);
  machine = JSON.parse(new TextDecoder().decode(data));
  historyPanel();
  standardLibrary = withHistory(machine, false);
  trainerLibrary = withHistory({
    ...machine.trainer,
    programs: [...machine.trainer.programs, ...machine.trainer.exercises],
  }, true);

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
  accuracyPanel();
  const research = el("research");
  research.ontoggle = async () => {
    if (!research.open || research.dataset.loaded) return;
    research.dataset.loaded = "1";
    try {
      const { mountResearch } = await import("./iskra-research.js");
      await mountResearch(el("research-results"), asset);
    } catch (error) {
      el("research-results").textContent = error.message + ". Close and reopen to retry.";
      delete research.dataset.loaded;
    }
  };
  if (location.hash === "#research") research.open = true;
  const audit = el("rom-audit");
  audit.ontoggle = async () => {
    if (!audit.open || audit.dataset.loaded) return;
    audit.dataset.loaded = "1";
    try {
      const { mountAudit } = await import("./iskra-roles.js");
      await mountAudit(el("rom-results"), machine, asset, trainer);
    } catch (error) {
      el("rom-results").textContent = error.message + ". Close and reopen to retry.";
      delete audit.dataset.loaded;
    }
  };
  if (location.hash === "#rom-audit") audit.open = true;
  const coverage = el("trainer-coverage");
  coverage.ontoggle = async () => {
    if (!coverage.open || coverage.dataset.loaded) return;
    coverage.dataset.loaded = "1";
    const host = el("trainer-results");
    try {
      const [{ mountCoverage, mountPowers }, bytes] = await Promise.all([
        import("./iskra-trainer-coverage.js"),
        asset("trainer-coverage.json", import.meta.env.VITE_ISKRA_TRAINER),
      ]);
      mountCoverage(host, JSON.parse(new TextDecoder().decode(bytes)));
      const powers = document.createElement("section");
      powers.id = "w2";
      host.append(powers);
      try {
        const report = await asset("w2.json", import.meta.env.VITE_ISKRA_W2);
        mountPowers(powers, JSON.parse(new TextDecoder().decode(report)));
      } catch (error) {
        powers.textContent = "Power traces unavailable. " + error.message;
        delete coverage.dataset.loaded;
      }
      if (location.hash === "#w2") powers.scrollIntoView();
    } catch (error) {
      host.textContent = error.message + ". Close and reopen to retry.";
      delete coverage.dataset.loaded;
    }
  };
  if (["#w2", "#trainer-coverage"].includes(location.hash)) coverage.open = true;
  const panel = el("machine-code");
  let lab;
  const openLab = async () => {
    if (!panel.open) return;
    panel.removeEventListener("toggle", openLab);
    try {
      const { mount } = await import("./iskra-lab.js");
      lab = mount(el("lab"), module, machine, asset);
    } catch (error) {
      el("lab").textContent = error.message;
    }
  };
  panel.addEventListener("toggle", openLab);
  if (location.hash === "#machine-code") panel.open = true;
  openLab();
  el("limits").textContent =
    machine.experimental +
    " bytes are experimental. The machine stops if it needs any of the " +
    machine.unresolved +
    " unknown bytes.";
  const params = new URLSearchParams(location.search);
  const interactive = params.get("mode") === "interactive";
  configuration.value = interactive ? "interactive" :
    params.get("mode") === "trainer" ? "trainer" : "standard";
  configuration.disabled = false;
  configuration.onchange = () => {
    if (interactive || configuration.value === "interactive") {
      location.search = new URLSearchParams({ mode: configuration.value });
      return;
    }
    laterKeyboard = false;
    configure();
  };
  if (interactive) {
    document.body.classList.add("interactive-mode");
    const { mountInteractive } = await import("./iskra-interactive.js");
    mountInteractive(el("interactive"), module, machine, params.get("program"), async spec => {
      panel.open = true;
      if (!lab) await openLab();
      lab.openLinked(spec);
      panel.scrollIntoView();
    });
    return;
  }
  cassetteReader(asset, (tape, record) => {
    if (trainer) return;
    const contacts = encode(record.command);
    const print = record.kind === "program";
    if (print) contacts.push(...encode("СЧЕТ"));
    automaticRam = false;
    el("ram").value = print ? "64" : "4";
    if (print) el("printer").open = true;
    power(contacts, false, tape);
    el(print ? "printer" : "dots").scrollIntoView({ block: "center" });
  });
  // Keep a draft typed during loading with the mode it was typed for.
  trainer = configuration.value === "trainer";
  configure(params.get("program"));
  // The gallery links straight into a running game.
  const play = params.get("play");
  if (!trainer && Object.hasOwn(liveGames, play)) launchLive(liveGames[play]);
}

const drafts = { standard: "", trainer: "" };
const placeholder = el("draft").placeholder;
// The М1 stays in place when its own switch selects П7.
let laterKeyboard = false;
function slide(toTrainer) {
  laterKeyboard = true;
  configuration.value = toTrainer ? "trainer" : "standard";
  configure();
}
function configure(requested) {
  drafts[trainer ? "trainer" : "standard"] = el("draft").value;
  trainer = configuration.value === "trainer";
  el("draft").value = drafts[configuration.value];
  el("draft").placeholder = trainer
    ? "BEGIN\nREAL A;\nA:=1;\nВЫВОД(A)\nEND"
    : placeholder;
  line.placeholder = trainer ? "PROGRAM or BEGIN" : "372*123";
  document
    .querySelectorAll("[data-trainer]")
    .forEach((node) => (node.hidden = !trainer));
  document
    .querySelectorAll("[data-standard]")
    .forEach((node) => (node.hidden = trainer));
  clearModifiers = keyboard(
    controls,
    press,
    trainer,
    trainer || laterKeyboard ? slide : null,
  );
  tokens = Object.keys(catalog().keys).sort((a, b) => b.length - a.length);
  program.replaceChildren();
  const groups = trainer
    ? [
        ["FORTRAN IV", "FORTRAN IV"],
        ["ALGOL 60", "ALGOL 60"],
      ]
    : [
        ["library-", "Д14 · Mathematical library"],
        ["manual-", "Programming lessons"],
        ["factory-", "Д15 · Factory diagnostics"],
        ["restored", "Restored software"],
      ];
  groups.push(["history", "Historical applications"]);
  for (const [prefix, label] of groups) {
    const group = document.createElement("optgroup");
    group.label = label;
    for (const item of catalog().programs) {
      const historical = item.id.startsWith("history-");
      if (historical !== (prefix === "history")) continue;
      const matches = trainer ? item.language === prefix
        : prefix === "restored" ? item.corrections : item.id.startsWith(prefix);
      if (historical || matches) group.append(new Option(item.title, item.id));
    }
    if (group.children.length) program.append(group);
  }
  program.value = catalog().programs.some((item) => item.id === requested)
    ? requested
    : trainer
      ? "product"
      : "library-03";
  automaticRam = false;
  program.onchange();
  power();
}
load().catch((error) => setBusy(false, error.message + ". Reload to retry."));

peripheralLab(asset, tape => {
  if (trainer || !module) return;
  automaticRam = false;
  el("ram").value = "4";
  el("adc").checked = false;
  power([...encode("ВВОДП(,)"), ...encode("СЧЕТ")], false, tape);
  el("dots").scrollIntoView({ block: "center" });
});
