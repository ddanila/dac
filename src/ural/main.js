import { MachineWorker, asset } from "./assets.js";
import { panel } from "./panel.js";
import { desk } from "./desk.js";
import { programView } from "./program.js";
import { clock } from "./clock.js";
import { power } from "./power.js";
import { code, name } from "./names.js";
const $ = (id) => document.getElementById(id);
const worker = new MachineWorker();
const send = (message) => worker.postMessage(message);
const oct = (x, n) => x.toString(8).padStart(n, "0");
const stops = [
  "Running",
  "Halt · 37",
  "Overflow",
  "Unsupported",
  "Paused",
  "Address stop",
  "Access stop",
  "Protected",
  "Tape error",
];
let current,
  dirty = false,
  magName = "",
  page = 0,
  autostart = false;
function setSpeed(value) {
  $("real").checked = value === "real";
  view.speed(value);
  send({ cmd: "speed", real: value === "real", delay: value === "read" ? 1000 : 160 });
}
const operate = (message) => {
  if (message.cmd === "action" && !supply.ready())
    return error("No anode power. Use Сеть, Накал and Анод on the desk.");
  send(message);
};
const act = (action) => {
  error("");
  operate({ cmd: "action", action });
};
const view = programView($("program"), { action: act, speed: setSpeed, open: play });
function ready(value) {
  for (const node of document.querySelectorAll("button,input,select"))
    node.disabled = !value;
}

$("desk").insertAdjacentHTML("afterend", '<div id="help"></div>');
const arrange = desk(operate);
const supply = power($("desk"), {
  isReal: () => $("real").checked,
  notice: error,
  // Without anode power nothing runs. After switching on, the operator had to
  // press the initial reset (B431).
  changed(on) {
    if (on) act(4);
    else if (!current.state.stop) send({ cmd: "action", action: 3 });
    showLamps(current.state);
  },
});
ready(false);
let showLamps;
const drawClock = clock($("panel"));
function consoleView() {
  const book = $("edition").value === "book";
  const early = book || $("edition").value === "1957";
  $("year").textContent = early ? "1957" : "1959";
  $("panel").closest(".machine").classList.toggle("book", book);
  $("panel").innerHTML = panel(early, book);
  arrange(early);
  $("help").textContent = early
    ? "Smolnikov · II.7–8 · Focus a control for its function"
    : "Zhdanyuk · figs. 1 and 6 · Focus a control for its function";
  const lamps = [...document.querySelectorAll(".bulb")].map((node) => [
    node,
    ...node.id.slice(5).split("-"),
  ]);
  const digits = [...document.querySelectorAll(".octal")].map((node) => [
    node,
    ...node.id.slice(6).split("-"),
  ]);
  showLamps = (s, timed) => {
    const lit = supply.ready();
    if (!lit) timed = null;
    $("panel").classList.toggle("timed", !!timed);
    const display = !lit ? {} : {
      ...s,
      stop: s.stop !== 0,
      read: s.device === 1,
      play: s.device === 2,
      record: s.device === 3,
      tape: s.device === 2 || s.device === 3,
      perforation: s.output === 1 && s.perforate,
      print: s.output === 1 && (!early || !s.perforate),
      mag: s.stop === 6 && s.device !== 1,
      punch: s.stop === 6 && s.device === 1,
      list: s.printMode === 1,
      trace: s.printMode === 2,
      block: s.response === 1,
      // B19, Z15: bias checking lights this lamp. Its panel is not modelled.
      service: false,
    };
    for (const [node, id, bit] of lamps) {
      const glow =
        bit === undefined
          ? !!display[id]
          : !!(Math.floor(display[id] / 2 ** Number(bit)) % 2);
      node.classList.toggle("on", glow);
      node.style.setProperty(
        "--lit",
        timed && id in timed ? timed[id][Number(bit ?? 0)] : Number(glow),
      );
    }
    for (const [node, id, group] of digits)
      node.textContent = lit
        ? Math.floor(display[id] / 8 ** Number(group)) % 8
        : "";
  };
  drawClock();
  if (current) showLamps(current.state, current.lamps);
}
const url = new URL(location.href);
const requested = url.searchParams.get("console");
if (requested === "book") {
  $("aids").checked = false;
  document.body.classList.add("plain");
}
if (["1957", "book"].includes(requested)) $("edition").value = requested;
$("edition").onchange = () => {
  consoleView();
  // Some mobile file viewers allow scripts but forbid changing the URL.
  try {
    const view = new URL(location.href);
    if ($("edition").value !== "1959")
      view.searchParams.set("console", $("edition").value);
    else view.searchParams.delete("console");
    history.replaceState(history.state, "", view);
  } catch {
    // The address is optional. Keep the selected console active.
  }
};
consoleView();
function renderDrum() {
  const { state: s, drum } = current;
  if ($("follow").checked) page = Math.floor(s.pc / 16) * 16;
  if (document.activeElement !== $("address"))
    $("address").value = oct(page, 4);
  const commands = $("asCommands").checked;
  $("drum").textContent =
    (commands ? "HALF    LEFT             RIGHT\n" : "HALF    LEFT      RIGHT\n") +
    Array.from({ length: 8 }, (_, i) => {
      const a = (page + i * 2) % 2048;
      return (
        oct(a, 4) +
        "   " +
        [a, a + 1]
          .map(
            (x) =>
              (x === s.pc ? "›" : " ") +
              (commands
                ? code(drum[x]) + " " + name(drum[x]).padEnd(6)
                : oct(drum[x], 6)),
          )
          .join("   ")
      );
    }).join("\n");
}
function duration(ns) {
  const s = ns / 1e9;
  if (s < 60) return s.toFixed(2) + " s";
  const pad = (x) => String(Math.floor(x)).padStart(2, "0");
  return s < 3600
    ? Math.floor(s / 60) + ":" + pad(s % 60) + " min"
    : Math.floor(s / 3600) + ":" + pad((s / 60) % 60) + " h";
}
function paint(d) {
  if (!current) ready(true);
  if (d.job) {
    playing = false;
    ready(true);
    magName = d.job + (d.translated ? " · native recording" : "");
    $("outcome").textContent =
      d.failure ||
      (d.verified
        ? (d.translated ? "Native recording verified · " : "") +
          "Matched native C · PC " +
          oct(d.state.pc, 4) +
          " · drum, registers and printer"
        : "Mismatch with native C");
  }
  current = d;
  updateJob();
  const s = d.state;
  if (!s.stop && !supply.ready()) send({ cmd: "action", action: 3 });
  showLamps(s, d.lamps);
  $("panel").dataset.transfer =
    s.device === 1 || s.device === 2
      ? "input"
      : s.device === 3 || s.writes
        ? "write"
        : s.op === 7 || s.op === 2 || s.op === 31
          ? "arithmetic"
          : "";
  $("status").textContent =
    stops[s.stop] +
    "  ·  " +
    s.ticks +
    " tacts  ·  " +
    duration(d.clock ?? s.elapsed);
  $("status").dataset.tick = s.ticks;
  $("path").textContent =
    d.clock < s.elapsed - 5e7
      ? "Waiting for the tape or the printer"
      : s.device
        ? [
            "",
            "Punched tape → Drum",
            "Magnetic tape → Drum",
            "Drum → Magnetic tape",
          ][s.device] +
          "   /   " +
          oct(s.zone, 4) +
          "   " +
          s.progress +
          " of " +
          s.length
        : s.idle
          ? s.idle === 1
            ? "Idle tact · command skipped"
            : "Idle tact · command fetched again after a store"
          : s.output
            ? s.perforate
              ? "S → Punch"
              : "S → Printer"
            : s.writes
              ? "S → Drum"
              : s.op === 7
                ? "S ÷ R → S"
                : s.op === 2 || s.op === 31
                  ? "Drum → R → S"
                  : "Command register";
  $("registers").textContent =
    "PC " +
    oct(s.pc, 4) +
    "   S " +
    oct(s.s, 13) +
    "   R " +
    oct(s.r, 12) +
    "   ω " +
    s.omega +
    "   φ " +
    s.phi +
    (s.phiLamp ? "   φ remembered" : "");
  renderDrum();
  if (d.spool.length) {
    const paper = $("paper");
    paper.textContent = (paper.textContent + d.spool.join("\n") + "\n").slice(
      -40000,
    );
    paper.scrollTop = paper.scrollHeight;
  }
  if (d.loaded) {
    error("");
    if (!d.kind) {
      $("deck").dataset.current = d.loaded;
      if (d.local) {
        $("deck").selectedIndex = -1;
        $("lesson").textContent = d.loaded;
        $("guide").textContent =
          "Local punched tape. Initial start reads zone 2. Use Reset to interrupt a transfer.";
      }
    }
    if (!d.kind && !d.local && !d.job && $("deck").value === "film") {
      // The fifth division overflows on purpose, and the film runs at 100 tacts
      // a second.
      $("response").value = "Block";
      $("response").dispatchEvent(new Event("change"));
      setSpeed("real");
    }
    if (!d.kind) {
      view.show(d.local || d.job ? "" : $("deck").value);
      if ($("program").hidden) setSpeed($("real").checked ? "real" : "slow");
      if (autostart) act(1);
      autostart = false;
    }
    if (d.kind) magName = d.loaded;
    else
      $("deckInfo").textContent = d.loaded + " · mounted. Press Initial start.";
  }
  if (d.job) {
    $("guide").textContent = $("outcome").textContent;
    $("deckInfo").textContent = d.job + " · " + stops[s.stop];
  }
  $("desk").classList.toggle("no-mag", !d.mounted);
  dirty = d.dirty;
  $("drive").textContent = d.mounted
    ? magName + " · " + d.zones + " zones" + (dirty ? " · unsaved" : "")
    : "No tape mounted";
  const busy = !s.stop || !!s.device;
  $("protect").checked = !s.writable;
  $("protect").disabled = $("eject").disabled = busy || !d.mounted;
  $("save").disabled = !d.zones || busy;
  for (const id of ["blank", "deck", "upt", "umt", "start", "act1"])
    $(id).disabled = busy;
  $("pause").disabled = !!s.stop;
  $("run").disabled = $("step").disabled = !s.stop;
  $("act5").disabled = busy;
  view.render(d);
  if (d.file) {
    const a = document.createElement("a");
    a.download = "ural.umt";
    a.href = URL.createObjectURL(new Blob([d.file], { type: "text/plain" }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
}
function error(msg) {
  $("error").textContent = msg;
}
worker.onerror = (e) => error(e.message);
worker.onmessage = ({ data }) => (data.error ? error(data.error) : paint(data));
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (b) act(+b.dataset.action);
});
$("aids").onchange = (e) =>
  document.body.classList.toggle("plain", !e.target.checked);
$("real").onchange = (e) => setSpeed(e.target.checked ? "real" : "slow");
$("clear").onclick = () => ($("paper").textContent = "");
$("follow").onchange = $("asCommands").onchange = renderDrum;
function jump(n) {
  $("follow").checked = false;
  page = ((n + 2048) % 2048) & ~1;
  renderDrum();
}
$("address").onchange = (e) =>
  /^[0-3]?[0-7]{1,3}$/.test(e.target.value)
    ? jump(parseInt(e.target.value, 8))
    : error("Use octal addresses 0000–3777.");
$("prev").onclick = () => jump(page - 16);
$("next").onclick = () => jump(page + 16);
const discard = () =>
  !dirty || confirm("Discard the unsaved magnetic recording?");
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
$("blank").onclick = () => {
  if (discard()) send({ cmd: "mount", kind: 2, name: "New tape", bytes: [] });
};
$("eject").onclick = () => {
  if (discard()) send({ cmd: "mount", kind: 3, bytes: [] });
};
$("protect").onchange = (e) =>
  send({ cmd: "switch", key: 16, value: +e.target.checked });
$("save").onclick = () => send({ cmd: "save" });
for (const [kind, id] of ["upt", "umt"].entries())
  $(id).onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || (kind && !discard())) return;
    error("");
    if (file.size > 4000000) return error("Tape exceeds the 4 MB limit.");
    send({
      cmd: "mount",
      name: file.name,
      kind,
      local: true,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  };
async function load(initial = false) {
  try {
    const id = $("deck").value,
      name = $("deck").selectedOptions[0].textContent;
    $("start").disabled = $("act1").disabled = $("deck").disabled = true;
    const file = await fetch(asset(id + ".upt"));
    if (!file.ok) throw Error("Missing deck");
    $("lesson").textContent = name;
    const guided = id.startsWith("guide");
    // The counter may still point into the program of an earlier tape.
    if (guided && !initial) send({ cmd: "action", action: 4 });
    if (guided) $("paper").textContent = "";
    $("guide").textContent = guided
      ? "Follow the steps next to the console. The button to press next has an orange frame."
      : id === "visitor"
        ? "New here? Take guide 1. This tape divides two fractions: Initial start loads zones 2–4, and the substitute program computes (91/256) ÷ (7/16) and prints 320000000000 in octal, or 13/16."
        : id === "roundtrip"
          ? "Choose New blank, then Initial start. The program records and reads zone 0011. Save the tape to try the playback deck."
          : id === "film"
            ? "A program rebuilt from a film of a real Ural-1. The commented listing next to the console follows the machine."
            : "Open a recording from Magnetic round trip, then use Initial start. The program reads both operands from zone 0011.";
    send({
      cmd: initial ? "init" : "mount",
      url: asset("ural1.wasm"),
      kind: 0,
      name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  } catch (e) {
    autostart = false;
    error(e.message);
    if (current) paint({ ...current, spool: [], file: null });
  }
}
$("deck").onchange = () => load();
function play(id) {
  supply.restore();
  // A running machine has to stop before the tape can be changed.
  act(4);
  // In a guide the visitor presses Start.
  autostart = id === "film";
  $("deck").value = id;
  load();
}
for (const b of document.querySelectorAll("[data-play]"))
  b.onclick = () => play(b.dataset.play);
const deck = url.searchParams.get("deck");
if ([...$("deck").options].some((o) => o.value === deck)) $("deck").value = deck;
load(true);

let catalog = [],
  selected,
  bundle,
  playing = false;
async function software(file) {
  const response = await fetch(asset("software/" + file + ".json"));
  if (!response.ok) throw Error("Program data unavailable.");
  return response.json();
}
function updateJob() {
  $("playJob").disabled =
    playing || !bundle || !current?.state.stop || !!current.state.device;
}
async function selectJob() {
  const job = (selected = catalog.find((r) => r.id === $("jobs").value));
  bundle = null;
  updateJob();
  $("jobListing").hidden = !job?.live;
  $("jobText").textContent = $("outcome").textContent = "";
  $("jobInfo").textContent = job
    ? [
        job.source,
        job.variant,
        job.replay,
        job.first_divergence
          ? "C and EMURAL differ at " +
            job.first_divergence.slice(1).join(" / ")
          : "Compared checkpoints agree",
        "Result " + job.result,
      ].join(" · ")
    : "No matching program";
  if (!job?.live) return;
  try {
    const data = await software(job.id);
    if (job !== selected) return;
    bundle = data;
    $("jobText").textContent =
      JSON.stringify({ input: data.inputs, expected: data.expected }, null, 2) +
      "\n\n" +
      data.listing;
    updateJob();
  } catch (e) {
    error(e.message);
  }
}
function filterJobs() {
  const query = $("searchJobs").value.toLowerCase().trim();
  $("jobs").replaceChildren(
    ...catalog
      .filter((r) =>
        [r.id, r.title, r.source, r.variant]
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
      .map(
        (r) => new Option((r.live ? "▶ " : "") + r.id + " · " + r.title, r.id),
      ),
  );
  selectJob();
}
$("software").ontoggle = async () => {
  if (!$("software").open || catalog.length) return;
  try {
    catalog = await software("index");
    filterJobs();
  } catch (e) {
    error(e.message);
  }
};
$("searchJobs").oninput = filterJobs;
$("jobs").onchange = selectJob;
$("playJob").onclick = () => {
  if (!bundle || playing || !discard()) return;
  supply.restore();
  playing = true;
  for (const key of document.querySelectorAll("#desk [aria-pressed]"))
    key.ariaPressed = "false";
  $("response").selectedIndex = $("listing").selectedIndex = 0;
  ready(false);
  $("paper").textContent = "";
  $("outcome").textContent = bundle.translate
    ? "Translating and reloading…"
    : "Executing…";
  send({ cmd: "job", name: selected.id, bundle });
};
if (location.hash === "#software") $("software").open = true;
