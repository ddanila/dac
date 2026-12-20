// Accesses are aggregated across workloads. The replay links identify an
// individual matching instruction in a separately verified recording.
export function evidenceBrowser(data, fetchBytes, ui) {
  const { node, button, hex, goto, replay, watch, view } = ui;
  let accesses;
  async function load() {
    const { file, sha256 } = data.ramIndex;
    const bytes = await fetchBytes(file, sha256);
    return new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
    ).json();
  }
  function link(parent, witness) {
    if (!witness || !replay) return;
    const [name, step] = witness;
    parent.append(button(name + " · #" + step, () => replay(name, step)));
  }
  function ram(addr, label = "") {
    const field = node("details", "");
    field.className = "fw-access";
    field.append(
      node(
        "summary",
        "RAM $" + hex(addr) + " " + label + " · readers and writers",
      ),
    );
    const body = node("div", "");
    field.append(body);
    field.ontoggle = async () => {
      if (!field.open || body.childNodes.length) return;
      body.textContent = "Reading access index…";
      try {
        const rows = (await (accesses ??= load()))[addr] || [];
        body.replaceChildren(
          node(
            "small",
            "All sessions · physical address · byte range and access mask",
          ),
        );
        if (addr < 4096) body.append(watch(addr));
        if (!rows.length) body.append(node("p", "No recorded access."));
        for (const [site, op, mask, count, lo, hi] of rows) {
          const row = node("div", op === "W" ? "Write " : "Read ");
          const alias = data.operands[site]?.[1];
          row.append(
            goto(site),
            (alias ? " " + alias : "") +
              " · $" +
              hex(lo, 2) +
              (lo === hi ? "" : "–$" + hex(hi, 2)) +
              " / $" +
              hex(mask, 2) +
              " × " +
              count.toLocaleString(),
          );
          link(row, data.witness?.[[site, addr, op, mask].join("/")]);
          body.append(row);
        }
      } catch (e) {
        accesses = undefined;
        body.replaceChildren(
          node("p", e.message),
          button("Retry", () => {
            body.replaceChildren();
            field.ontoggle();
          }),
        );
      }
    };
    return field;
  }

  function show(article, pc, record) {
    if (data.exceptions?.[pc])
      article.append(node("p", "Literal operand · " + data.exceptions[pc]));
    const addresses = new Map();
    const slots = new Set();
    for (const site of record?.body || [pc]) {
      const operand = data.operands?.[site];
      if (operand) {
        const [, name, physical] = operand;
        for (const addr of physical) {
          if (!addresses.has(addr)) addresses.set(addr, new Set());
          addresses.get(addr).add(name);
        }
      }
      for (const addr of tables.get(site) || []) slots.add(addr);
    }
    for (const [addr, names] of addresses)
      article.append(ram(addr, [...names].join(", ")));
    // Data declarations can stop halfway through a row where execution
    // starts. Preserve the overlapping lookup and its replay links.
    const region = sharedRows.get(pc) || data.regions?.find(
      ([start, end]) => start <= pc && pc <= end,
    );
    if (region) {
      const [start, end, kind] = region;
      const title = node("p", kind + " · $" + hex(start) + "–$" + hex(end));
      if (start !== pc) title.append(goto(start));
      article.append(title);
      article.append(node("code", region[3]));
      if (region[4]) {
        const shared = node("p", "Instruction starts in these bytes ");
        for (const address of region[4]) shared.append(goto(address));
        article.append(shared);
      }
      for (let i = start; i <= end; i++) if (data.readers[i]) slots.add(i);
      if (!slots.size)
        article.append(node("p", "No reader observed in these sessions."));
    }
    if (slots.size) {
      const details = node("details", "");
      details.className = "fw-access";
      details.append(
        node("summary", "Table accesses · " + slots.size + " offsets"),
      );
      details.ontoggle = () => {
        if (!details.open || details.children.length > 1) return;
        for (const addr of [...slots].sort((a, b) => a - b)) {
          for (const [site, selector, value] of data.readers[addr]) {
            const row = node("div", "");
            row.append(
              goto(site),
              " index $" + hex(selector, 2) + " → ",
              goto(addr),
              " · " +
                view(addr)
                  .trim()
                  .replace(/ +; [A-F0-9]{4}.*$/, "") +
                " → $" +
                hex(value, 2),
            );
            link(row, data.tableWitness?.[site + "/" + addr]);
            details.append(row);
          }
        }
      };
      article.append(details);
    }
    const life = record?.registers;
    if (!life) return;
    const section = node("details", "");
    section.className = "fw-access";
    section.append(
      node(
        "summary",
        "Register use · " + life.calls.toLocaleString() + " recorded calls",
      ),
      node(
        "p",
        "Masks across paired returns, including nested calls. An unchanged value can still have been written.",
      ),
    );
    const table = node("table", "");
    for (const [a, masks] of Object.entries(life.masks)) {
      const reg = +a < 32 ? "A" + (+a - 24) : "B" + hex(+a - 32, 1);
      const row = table.insertRow();
      row.insertCell().append(reg);
      masks.forEach((v, i) =>
        row
          .insertCell()
          .append(["Input ", "Written ", "Changed "][i] + "$" + hex(v, 2)),
      );
    }
    section.append(table);
    const [name, first, last] = life.example;
    section.append("Example CALL and RET ");
    link(section, [name, first]);
    link(section, [name, last]);
    article.append(section);
  }
  const tables = new Map();
  for (const [slot, rows] of Object.entries(data.readers))
    for (const [site] of rows) {
      if (!tables.has(site)) tables.set(site, []);
      tables.get(site).push(+slot);
    }
  const sharedRows = new Map();
  // Only join consecutive addresses read by the same TABLE instruction.
  // Each displayed byte must have a witness in the catalog. Keep the
  // existing regions when one slot belongs to several different readers.
  for (const [site, addresses] of tables) {
    if (data.reader?.lines[site]?.op !== "table") continue;
    const cells = [...new Set(addresses)].filter(a => data.readers[a].length === 1);
    for (let i = 0; i < cells.length;) {
      const start = i++;
      while (i < cells.length && cells[i] === cells[i - 1] + 1) i++;
      const row = cells.slice(start, i);
      const starts = row.filter(a => data.reader.lines[a]?.hits);
      if (!starts.length || starts.length === row.length) continue;
      const bytes = row.map(a => hex(data.readers[a][0][2], 2)).join(" ");
      const span = [row[0], row.at(-1), "Table reads by $" + hex(site), bytes, starts];
      for (const address of row) sharedRows.set(address, span);
    }
  }
  return { ram, show };
}
