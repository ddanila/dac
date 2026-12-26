import { panel } from "./panel.js";
import { desk } from "./desk.js";
const $ = (id) => document.getElementById(id);
const worker = new Worker(new URL("./worker.js", import.meta.url), {
  type: "module",
});
const send = (message) => worker.postMessage(message);
const oct = (x, n) => x.toString(8).padStart(n, "0");
const root = new URL("./ural-1/", document.baseURI);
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
  page = 0;
function ready(value) {
  for (const node of document.querySelectorAll("button,input,select"))
    node.disabled = !value;
}
$("panel").innerHTML = panel();
$("desk").insertAdjacentHTML(
  "afterend",
  '<div id="help">Focus a key for its English function and manual page · Zhdanyuk, fig. 1</div>',
);
desk(send);
ready(false);
const lamps = [...document.querySelectorAll(".bulb")].map((node) => [
  node,
  ...node.id.slice(5).split("-"),
]);
const digits = [...document.querySelectorAll(".octal")].map((node) => [
  node,
  ...node.id.slice(6).split("-"),
]);
function renderDrum() {
  const { state: s, drum } = current;
  if ($("follow").checked) page = Math.floor(s.pc / 16) * 16;
  if (document.activeElement !== $("address"))
    $("address").value = oct(page, 4);
  $("drum").textContent =
    "HALF    LEFT      RIGHT\n" +
    Array.from({ length: 8 }, (_, i) => {
      const a = (page + i * 2) % 2048;
      return (
        oct(a, 4) +
        "   " +
        [a, a + 1]
          .map((x) => (x === s.pc ? "›" : " ") + oct(drum[x], 6))
          .join("   ")
      );
    }).join("\n");
}
function paint(d) {
  if (!current) ready(true);
  current = d;
  const s = d.state;
  const display = {
    ...s,
    phi: s.phiLamp,
    stop: s.stop !== 0,
    read: s.device === 1,
    play: s.device === 2,
    record: s.device === 3,
    print: s.output === 1,
    mag: s.stop === 6 && s.device !== 1,
    punch: s.stop === 6 && s.device === 1,
    list: s.printMode === 1,
    trace: s.printMode === 2,
    block: s.response === 1,
  };
  for (const [node, id, bit] of lamps) {
    const lit =
      bit === undefined
        ? !!display[id]
        : !!(Math.floor(display[id] / 2 ** Number(bit)) % 2);
    node.classList.toggle("on", lit);
  }
  for (const [node, id, group] of digits)
    node.textContent = Math.floor(display[id] / 8 ** Number(group)) % 8;
  $("panel").dataset.transfer =
    s.device === 1 || s.device === 2
      ? "input"
      : s.device === 3 || s.writes
        ? "write"
        : s.op === 7 || s.op === 2 || s.op === 31
          ? "arithmetic"
          : "";
  $("status").textContent = stops[s.stop] + "  ·  " + s.ticks + " tacts";
  $("status").dataset.tick = s.ticks;
  $("path").textContent = s.device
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
    : s.output
      ? "S → Printer"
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
    s.phiLamp;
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
    if (d.kind) magName = d.loaded;
    else
      $("deckInfo").textContent = d.loaded + " · mounted. Press Initial start.";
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
  if (b) {
    error("");
    send({ cmd: "action", action: +b.dataset.action });
  }
});
$("aids").onchange = (e) =>
  document.body.classList.toggle("plain", !e.target.checked);
$("clear").onclick = () => ($("paper").textContent = "");
$("follow").onchange = renderDrum;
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
    const file = await fetch(new URL(id + ".upt", root));
    if (!file.ok) throw Error("Missing deck");
    $("lesson").textContent = name;
    $("guide").textContent =
      id === "visitor"
        ? "Initial start loads zones 2–4. The substitute program computes (91/256) ÷ (7/16) and prints 320000000000 in octal, or 13/16."
        : id === "roundtrip"
          ? "Choose New blank, then Initial start. The program records and reads zone 0011. Save the tape to try the playback deck."
          : "Open a recording from Magnetic round trip, then use Initial start. The program reads both operands from zone 0011.";
    send({
      cmd: initial ? "init" : "mount",
      url: new URL("ural1.wasm", root).href,
      kind: 0,
      name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  } catch (e) {
    error(e.message);
    if (current) paint({ ...current, spool: [], file: null });
  }
}
$("deck").onchange = () => load();
load(true);
