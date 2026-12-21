import edition from "./iskra-literature.json";

export function withHistory(library, trainer) {
  const programs = edition.programs.filter(item => Boolean(item.language) === trainer);
  return { ...library, programs: [...library.programs, ...programs] };
}

export function historyPanel() {
  const el = id => document.getElementById(id);
  const files = edition.files;
  const select = el("side2-file");
  for (const file of files) select.append(new Option(file.name, file.name));
  select.onchange = () => {
    const file = files[select.selectedIndex];
    const tags = [file.address, file.lineCount + " complete lines",
      file.crcBlocks + " checked blocks", file.recovered + " / " + file.size + " bytes"];
    if (file.partial) tags.push("truncated");
    if (file.repair) tags.push("repaired from both channels");
    el("side2-info").textContent = tags.join(" · ");
    el("side2-preview").textContent = file.lines.map(line =>
      "+" + line.offset.toString(16).padStart(4, "0") + "   " +
      String(line.number).padStart(4) + "   " + line.text).join("\n");
  };
  select.onchange();
  for (const [id,label] of [["nord4","НОРД-4"],["rostov","Rostov"],
      ["lpi86","LPI 1986"],["lpi87","LPI 1987"],["sverdlov","Sverdlov"]]) {
    const source = edition.sources[id];
    const link = document.createElement("a");
    link.href = source.url + "#page=" + source.pages[0];
    link.textContent = label + " ↗";
    link.title = source.title;
    link.target = "_blank";
    link.rel = "noopener";
    el("history-scans").append(link);
  }
  el("open-history").onclick = () => { el("literature").open = true; };
  if (location.hash === "#literature") el("literature").open = true;
}
