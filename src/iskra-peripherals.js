import scan from "./iskra-scanout.json";
import fidelity from "./iskra-fidelity.json";
import loader from "./iskra-loader.json";
import report from "./iskra-lab.json";

export function peripheralLab(asset, replay) {
  const panel = document.querySelector("#device-lab");
  const field = name => panel.querySelector("#peripheral-" + name);
  field("source").href = "https://github.com/ddanila/iskra-1256/blob/" + report.revision + "/docs/supplement.md";
  field("study").href = "https://github.com/ddanila/iskra-1256/blob/" + loader.revision + "/docs/analog-loader.md";
  for (const example of loader.examples)
    field("size").add(new Option(example.lines + " lines · " + example.payloadBytes + " bytes"));
  field("replay").onclick = () => replay(Uint8Array.from(atob(loader.tape), c => c.charCodeAt(0)));
  let lab;
  const hex = n => n.toString(16).toUpperCase().padStart(2, "0");
  const docs = "https://github.com/ddanila/iskra-1256/blob/" + fidelity.revision + "/docs/";
  field("converter-study").href = docs + "conversion.md";
  field("drawings").href = docs + "revision.md";
  const signed = n => (n & 512 ? -1 : 1) * (n & 511);
  const x = i => 8 + 29 * i;
  function plot(name, values) {
    const path = values.map((v, i) => (i ? "V" : "M8 ") + (70 - v / 80) + "H" + x(i + 1));
    field(name).setAttribute("d", path.join(" "));
  }
  field("evidence").href = "https://github.com/ddanila/iskra-1256/blob/" + scan.revision + "/docs/scanout.md";
  for (const key of ["85", "00", "FF", "31"]) field("byte").add(new Option("$" + key, key));
  function recording() {
    const fill = field("fill").value;
    const slots = scan.samples[field("byte").value][fill];
    const i = field("slot").valueAsNumber;
    field("marker").setAttribute("x", 36 + i * 32);
    field("pulses").setAttribute("d", [1, 2].map(track =>
      "M36 " + (track * 37 - 5) + slots.map(mask =>
        mask & track ? "h12v-22h8v22h12" : "h32").join("")).join(" "));
    const label = i === 9 ? "Separator" : i === 8 ? "Ninth bit" : "Data bit " + i;
    field("pulse").textContent = (i + 1) + "/10 · " + label + " · " +
      (slots[i] === 3 ? "Both tracks" : "Track " + slots[i]);
    field("archive").textContent = (fill === "0" ? scan.words : 0) +
      " of " + scan.words + " intact stereo words match this ninth bit.";
  }
  function sweep() {
    const hz = Number(field("board").value);
    const canvas = field("raster");
    canvas.height = Math.ceil(hz / 50 / 640);
    const line = field("line");
    line.max = canvas.height - 1;
    const y = line.valueAsNumber;
    const scale = field("width").value === "0" ? 1 : 2;
    const data = atob(scan.alphabet[64 / scale]);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#25343b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#081718";
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = "#b9ffd4";
    for (let i = 0; i < data.length; i++) {
      const row = data.charCodeAt(i);
      if (!row) continue;
      for (let b = 0; b < 5; b++) if (row & (128 >> b))
        ctx.fillRect(((i * 8 + b) * scale) % 512, Math.floor(i * scale / 64) * scale, scale, scale);
    }
    ctx.fillStyle = "#ffa04b";
    ctx.fillRect(0, y, 640, 1);
    field("scan").textContent = (y + 1) + "/" + canvas.height + " · " +
      (y >= 256 ? "Vertical blanking" : "Row " + (1 + Math.floor(y / (16 * scale)))) +
      " · " + (hz / 640) + " lines/s";
    const run = scan.runs.find(r => r.hz === hz && r.offset === 0);
    field("motion").textContent = "Night crossing at 64 columns, aligned start · " +
      run.partial + " of " + run.sweeps + " simulated sweeps mixed views. In " +
      run.split + " sweeps a character changed during its seven ink lines.";
  }
  function update() {
    const model = field("model").value;
    const profile = fidelity.profiles[model];
    const trace = profile.trace[field("wave").value];
    const phase = field("phase").valueAsNumber;
    const row = trace[phase];
    plot("input", trace.map(r => r.mv));
    plot("trial", trace.map(r => (r.partial & 512 ? -10 : 10) * r.trial));
    field("trial").style.display = model === "ideal" ? "none" : "";
    field("cursor").setAttribute("d", "M" + x(phase + 0.5) + " 4V136");
    field("phase-time").textContent = phase + " · " + (phase + 1) * 3 + " µs";
    const working = model === "ideal" ? "" :
      " · Retained " + signed(row.partial) + " steps" +
      (row.trial ? " · Trial " + (row.partial & 512 ? -10 : 10) * row.trial + " mV" : "");
    field("conversion").textContent = row.mv + " mV input" + working +
      (phase === 15 ? " · Published " + signed(row.sample) * 10 + " mV" : " · Pending");
    const flags = fidelity.flags[field("flags").value];
    field("differences").textContent = "Unknown RAM · W1 differences " + (flags.differences.w1 ?? 0) +
      " · W2 differences " + (flags.differences.w2 ?? 0) + " · Matching starts " + flags.matches + ".";
    const comparison = profile.programs[field("size").selectedIndex];
    field("timing").textContent = "Cassette " + comparison.cassette.toFixed(2) +
      " s · Analog via cassette " + comparison.seconds.toFixed(2) + " s";
    const drift = Number(field("drift").value);
    const offset = field("offset");
    offset.querySelector('[value="500"]').disabled = drift !== 0;
    if (drift && offset.value === "500") offset.value = "400";
    const frame = offset.value === "500" ? profile.late :
      profile.grid.find(r => r.drift === drift && r.phaseTicks === Number(offset.value));
    field("frame").textContent = "Separate 124-byte transfer · " + frame.errors +
      " wrong bytes out of 127 checked · " + (frame.accepted ? "Accepted" : "Rejected") +
      (frame.exact ? " · RAM matches" : " · RAM differs");
    const run = field("case").value;
    field("run").textContent = run === "screen"
      ? "Output 36 feeds every input. Both processor models agreed after " +
        report.steps.toLocaleString("en-US") + " instructions on the 4 KiB machine."
      : "The functional processor writes to 37 instead. Inputs still read 36, so channel 1 fails the low-range check.";
    field("screen").textContent = report[run];
    field("pattern").textContent = report.patterns[field("width").value].join("\n").trimEnd();
    recording();
    sweep();
    if (!lab) return;
    const wide = Number(field("range").value);
    const mv = Number(field("level").value) * (wide ? 10 : 1);
    const word = lab.convert(field("channel").valueAsNumber, Number(field("port").value), mv, wide);
    field("bytes").textContent = word < 0 || !field("channel").validity.valid
      ? "Choose a channel from 1 to 32."
      : mv + " mV · bytes " + hex(word >> 8) + " " + hex(word & 255) + " · " + lab.micros() + " µs";
    const read = lab.reverse(Number(field("tracks").value), field("protect").checked);
    field("read").textContent = ["No pulse recorded", "Read track 1", "Read track 2", "Read both tracks"][read];
  }
  async function load() {
    if (!panel.open || lab) return;
    try {
      const { instance } = await WebAssembly.instantiate(await asset("lab.wasm", report.sha256));
      instance.exports._initialize();
      lab = instance.exports;
      update();
    } catch {
      field("bytes").textContent = field("read").textContent = "Bench unavailable. Reopen to retry.";
    }
  }
  if (location.hash === "#device-lab") panel.open = true;
  document.querySelector('a[href="#device-lab"]').addEventListener("click", () => { panel.open = true; });
  panel.addEventListener("toggle", load);
  panel.addEventListener("input", update);
  update();
  load();
}
