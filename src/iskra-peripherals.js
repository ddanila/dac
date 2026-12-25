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
  function update() {
    const comparison = loader.examples[field("size").selectedIndex];
    field("timing").textContent = "Cassette " + comparison.loadSeconds.toFixed(2) +
      " s · Analog via cassette " + comparison.totalSeconds.toFixed(2) + " s";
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
