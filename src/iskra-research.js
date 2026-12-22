import "./iskra-research.css";

function element(tag, text = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

function picker(label, choices, update) {
  const input = element("select");
  input.setAttribute("aria-label", label);
  for (const [id, title] of choices) input.add(new Option(title, id));
  input.onchange = () => update(input.value);
  return input;
}

const hex = (n, width = 2) => n.toString(16).toUpperCase().padStart(width, "0");

export async function mountResearch(host, asset) {
  const raw = await asset("research.json", import.meta.env.VITE_ISKRA_RESEARCH);
  const data = JSON.parse(new TextDecoder().decode(raw));
  const source = "https://github.com/ddanila/iskra-1256/blob/" + data.revision + "/";
  const reference = (title, path) => {
    const a = element("a", title + " ↗");
    a.href = source + path;
    return a;
  };
  const nav = element("div"), panel = element("section");
  nav.className = "research-nav";
  const footer = element("p");
  footer.append("Model predictions · ", reference(data.revision.slice(0, 8), "docs/behavior.md"), " · ",
    reference("Real-machine checklist · RU", "docs/hardware-tests-ru.md"));
  host.replaceChildren(nav, panel, footer);

  let module;
  async function replay(item, output, button) {
    button.disabled = true;
    try {
      module ??= await WebAssembly.compile(await asset("audit.wasm", data.wasm));
      const { exports: cpu } = await WebAssembly.instantiate(module);
      cpu._initialize();
      cpu.trainer_mode(Number(item.image === "trainer"));
      if (cpu.configure(item.ramKiB)) throw Error("Unsupported memory configuration");
      for (const key of ["", ...item.contacts]) {
        if (cpu.advance(key ? parseInt(key, 16) : -1, 0)) throw Error("Replay stopped early");
      }
      const cells = new Uint8Array(cpu.memory.buffer, cpu.cells(), 1024);
      const screen = Array.from({ length: cpu.height() }, (_, y) =>
        Array.from(cells.subarray(y*64, y*64 + cpu.width()), b => data.glyphs[b]).join("").trim()
      ).filter(Boolean);
      if (JSON.stringify(screen) !== JSON.stringify(item.screen)) throw Error("Display differs from saved evidence");
      output.textContent = "Verified CRT replay\n\n" + screen.join("\n");
    } catch (error) {
      output.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  function programs(cases, intro) {
    const view = element("div");
    const show = id => {
      const r = cases.find(x => x.id === id);
      const pair = element("div");
      pair.className = "research-pair";
      const code = element("pre", r.source);
      const output = element("pre", r.output);
      output.setAttribute("aria-live","polite");
      pair.append(code, output);
      const button = element("button","Replay on a separate machine");
      button.className = "action";
      button.onclick = () => replay(r, output, button);
      view.replaceChildren(element("p", [r.image === "trainer" ? "П10 + П9" : "П7", r.mode,
        r.ramKiB + " KiB", r.retired.toLocaleString("en-US") + " instructions"].join(" · ")), pair, button);
      const comparison = element("p", "Independent circuit comparison · " + r.verification);
      if (r.store) comparison.append(" · $" + r.store.pc + " writes 01 at $" + r.store.address.toUpperCase() + " on step " + r.store.step);
      view.append(comparison);
      if (r.circuit) view.append(element("code", "Transcript SHA-256 · " + r.circuit.sha256));
      if (r.reference) view.append(reference("Original listing", r.reference));
      if (r.store) view.append(reference("Follow the store", "firmware/trainer-arrays.md#boolean-displacement"));
    };
    const choices = cases.map(r => {
      let title = r.id.replaceAll("-", " ");
      if (r.id.startsWith("boolean-")) {
        const [, size, index] = r.id.split("-");
        title = "BOOLEAN X[1:" + size + "] · write X[" + index + "]";
      } else if (r.id.startsWith("power-")) title = r.source.split("\n").find(x => x.includes("**"));
      return [r.id, title + " · " + r.mode + " · " + r.ramKiB + " KiB"];
    });
    panel.append(element("p",intro), picker("Program experiment",choices,show),view);
    show(cases[0].id);
  }

  function reconstruction() {
    const view = element("div"), grid = element("div");
    grid.className = "research-grid";
    const field = element("input");
    field.setAttribute("aria-label","П7 address in hex");
    field.id = "research-offset";
    field.maxLength = 4;
    field.placeholder = "225A";
    const byAddress = new Map(data.overlays.map(r => [r.address,r]));
    const cells = new Map();
    function show(key) {
      const r = byAddress.get(key);
      for (const [address, button] of cells) button.setAttribute("aria-pressed", String(key === address));
      if (!r) {
        view.textContent = "Choose a reconstructed or missing reader offset from the grid.";
        return;
      }
      const title = "$" + key + (r.value === undefined ? "" : " = " + hex(r.value)) + " · " + r.constraint;
      view.replaceChildren(element("h3",title));
      if (r.readers) {
        view.append(element("p", r.survivors.length + " alternatives passed the sampled native checks."),
          element("code", r.survivors.map(v => hex(v)).join(" ")));
        const readers = element("details");
        readers.append(element("summary", "Readers · instruction (I), operand (O), lookup (T)"),
          element("p", Object.entries(r.readers).map(([name,roles]) => name + " · " + roles).join(", ")));
        view.append(readers);
      } else view.append(element("p", r.guards.join(", ") || "No guard reached by this corpus."));
      const checks = data.checks.filter(c => hex(c.task[0],4) === key);
      for (const c of checks.filter(c => c.status !== "match"))
        view.append(element("p","Circuit disagreement · " + c.case + " · " + hex(c.task[1]) + " · " + c.difference.join(" / ")));
      if (checks.length) view.append(element("p",checks.filter(c => c.status === "match").length +
        " of " + checks.length + " selected modified runs agree between CPUs."));
      view.append(reference("How to interpret this search","docs/p7-audit.md#whole-byte-search"));
    }
    const label = element("label", "Reader offset in hex ");
    label.htmlFor = field.id;
    for (const r of data.overlays) {
      const square = element("button");
      square.title = "$" + r.address + " · " + r.constraint;
      square.setAttribute("aria-label",square.title);
      square.dataset.state = r.origin === "unknown" ? "unknown" : r.constraint.split(" ")[0];
      square.tabIndex = r.address === "225A" ? 0 : -1;
      square.onkeydown = event => {
        const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        const delta = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-columns, ArrowDown:columns}[event.key];
        if (!delta) return;
        event.preventDefault();
        const next = grid.children[Array.from(grid.children).indexOf(square) + delta];
        next?.click();
        next?.focus();
      };
      square.onclick = () => {
        grid.querySelector('[tabindex="0"]').tabIndex = -1;
        square.tabIndex = 0;
        field.value = r.address;
        show(r.address);
      };
      cells.set(r.address, square);
      grid.append(square);
    }
    field.oninput = () => show(field.value.toUpperCase());
    panel.append(element("p","Missing half of D6 in reader order. Green indicates one survivor under these checks, blue indicates alternatives and grey indicates unknown bytes. A unique result cannot establish an original value."),
      grid, label,field,view);
    field.value = "225A";
    show(field.value);
  }

  function questions() {
    const list = element("ol");
    const rows = Object.entries(data.questions);
    const filter = value => {
      list.replaceChildren(...rows.filter(([,r]) => r.status === value).map(([id,r]) =>
        element("li",id + " · " + r.question.replace(/\[([^\]]+)\]\([^)]+\)/g,"$1").replaceAll("`",""))));
    };
    const states = ["local","formal","physical","history","partial","resolved"];
    panel.append(element("p","Resolved entries apply within the assumptions recorded for each experiment."),
      picker("Research status",states.map(s => [s,s+" · "+rows.filter(([,r])=>r.status===s).length]),filter),
      reference("Questions and discriminating observations","docs/open-questions.md"),list);
    filter("local");
  }

  function configurations() {
    programs(data.configuration.cases.filter(r => !r.reference),
      "Compare RAM sizes and precision. The circuit library supports 4 and 8 KiB. Larger configurations use the functional CPU.");
    const entries = data.configuration.startup;
    const result = element("p");
    const show = i => {
      const r = entries[i];
      result.textContent = r.stop + " at $" + r.pc + " · " + r.retired + " instructions" +
        (r.period ? " · cycle length " + r.period : "");
    };
    panel.append(element("h3","4 KiB startup comparisons"),picker("Startup state",entries.map((r,i) =>
      [i, r.image+" · "+r.seed+" · "+r.stage]),show),result);
    show(0);
    const devices = element("details");
    devices.append(element("summary","Printer and cassette comparisons"));
    for (const row of data.configuration.devices)
      devices.append(element("p",row.id + " · " + row.retired + " instructions · " + row.circuit.printerBytes + " printer bytes · circuit matched"));
    panel.append(devices);
  }

  const pages = [
    ["Firmware quirks", () => programs(data.defects.cases,
      "Set A to one, then write TRUE into X. Compare X[1] with X[2] and look at the last digits of A. Each replay starts cold and leaves the main keyboard session untouched.")],
    ["П7 reconstruction",reconstruction],
    ["Configurations",configurations],
    ["Historical listings",() => programs(data.configuration.cases.filter(r => r.reference),
      "Compare the printed results of the original examples before and after the second СЧЕТ.")],
    ["Questions",questions],
  ];
  for (const [name,render] of pages) {
    const button = element("button",name);
    button.onclick = () => {
      for (const other of nav.children) other.setAttribute("aria-pressed",String(other === button));
      panel.replaceChildren();
      render();
    };
    nav.append(button);
  }
  nav.firstChild.click();
}
