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
