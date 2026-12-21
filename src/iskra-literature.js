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
  const labels = { nord4: "НОРД-4", rostov: "Rostov", lpi86: "LPI 1986", lpi87: "LPI 1987", sverdlov: "Sverdlov" };
  el("source-count").textContent = Object.keys(edition.sources).length + " sources";
  for (const [id, source] of Object.entries(edition.sources)) {
    const link = document.createElement("a");
    const pdf = !source.local && (!source.file || source.file.endsWith(".pdf"));
    link.href = source.url + (pdf ? "#page=" + source.pages[0] : "");
    link.textContent = (source.label || labels[id] || source.title) + " ↗";
    link.title = source.title;
    link.target = "_blank";
    link.rel = "noopener";
    el("history-scans").append(link);
  }
  compareKits(el);
  recording(el);
  sieve(el);
  el("open-history").onclick = () => { el("literature").open = true; };
  if (location.hash === "#literature") el("literature").open = true;
}

function compareKits(el) {
  const { rows, rubles } = edition.configurations;
  const left = el("kit-a"), right = el("kit-b");
  for (const select of [left, right]) {
    rubles.forEach((price, i) => select.append(new Option(`№${i + 1} · ${price} руб.`, i + 1)));
  }
  right.value = "6";
  const body = el("equipment").tBodies[0];
  const component = el("component");
  component.onchange = () => {
    const [, , , power, mass, size] = rows.find(row => row[0] === component.value);
    const ratings = [];
    if (power === "included") ratings.push("Power included with host");
    else if (power != null) ratings.push(power + " VA");
    if (mass != null) ratings.push(mass + " kg");
    if (size) ratings.push(size.join(" × ") + " mm");
    el("rating").textContent = ratings.join(" · ") || "No ratings given";
  };
  left.onchange = right.onchange = () => {
    el("kit-left").textContent = "№" + left.value;
    el("kit-right").textContent = "№" + right.value;
    const selected = component.value;
    body.replaceChildren();
    component.replaceChildren();
    for (const [name, mask, status] of rows) {
      const pair = [left, right].map(select => mask.includes(select.value));
      if (!pair.some(Boolean)) continue;
      component.append(new Option(name, name));
      if (name === selected) component.value = name;
      const row = body.insertRow();
      row.insertCell().textContent = name + " · " + status;
      for (const present of pair) row.insertCell().textContent = present ? "✓" : "–";
    }
    component.onchange();
  };
  left.onchange();
}

function recording(el) {
  const select = el("instrument"), step = el("trace-step");
  select.onchange = () => {
    const events = edition.traces[select.value];
    const sweep = select.value === "sweep";
    el("trace-open").href = "?program=history-" + (sweep ? "sweep" : "controller");
    step.max = events.length - 1;
    step.value = 0;
    step.oninput = () => {
      const i = Number(step.value);
      const [first, ...rest] = events[i];
      const label = sweep ? first : "Tick " + first;
      el("trace-value").textContent = [`${i + 1}/${events.length}`, label, ...rest].join(" · ");
    };
    step.oninput();
  };
  select.onchange();
}

function sieve(el) {
  const select = el("wood-kind"), plot = el("sieve-plot");
  const samples = edition.programs.filter(item => edition.fits[item.id]);
  for (const item of samples) select.append(new Option(item.title, item.id));
  select.onchange = () => {
    const item = samples[select.selectedIndex];
    const { cumulative, printed, observed } = edition.fits[item.id];
    plot.replaceChildren();
    drawFits(el("sieve-curves"), item.inputs.slice(0, 4).map(Number), cumulative, observed, printed);
    cumulative.forEach((percent, i) => {
      const bar = document.createElement("meter");
      bar.max = 100;
      bar.value = percent;
      const mesh = item.inputs[i] + " µm";
      bar.setAttribute("aria-label", mesh);
      const label = document.createElement("span"), value = document.createElement("span");
      label.textContent = mesh;
      value.textContent = percent.toFixed(2) + "%";
      plot.append(label, bar, value);
    });
    el("sieve-fit").textContent = "n and 1000b · printed " + printed.join(", ") +
      " · П7 " + observed.map(x => x.toFixed(5)).join(", ");
    el("sieve-open").href = "?program=" + item.id;
  };
  select.onchange();
}

function drawFits(svg, mesh, cumulative, observed, printed) {
  svg.replaceChildren();
  const add = (name, attrs, text = "") => {
    const node = document.createElementNS(svg.namespaceURI, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.textContent = text;
    svg.append(node);
  };
  const x = d => 43 + 268 * d / mesh.at(-1);
  const y = r => 147 - 1.32 * r;
  for (const percent of [0, 50, 100]) {
    add("line", { x1: 43, x2: 311, y1: y(percent), y2: y(percent), stroke: "#394140" });
    add("text", { x: 38, y: y(percent) + 4, "text-anchor": "end" }, percent + "%");
  }
  for (const fit of [observed, printed]) {
    const [n, b1000] = fit.map(Number);
    const points = Array.from({length: 101}, (_, i) => {
      const d = mesh.at(-1) * i / 100;
      return x(d) + "," + y(100 * Math.exp(-b1000 / 1000 * d ** n));
    });
    const publication = fit === printed;
    add("polyline", { points: points.join(" "), fill: "none", "stroke-width": 2,
      stroke: publication ? "#e7b367" : "#c1d79c", "stroke-dasharray": publication ? "5 4" : "none" });
  }
  mesh.forEach((d, i) => {
    add("circle", { cx: x(d), cy: y(cumulative[i]), r: 4, fill: "#fff", stroke: "#0c1212" });
    add("text", { x: x(d), y: 166, "text-anchor": "middle" }, d);
  });
}
