// Physical page headings are reading aids. Only observed transfers are
// shown as execution evidence, including branches into shared tails.
export function readingGuide(data, pc, { node, button, show, hex, title }) {
  const panel = node("section", "");
  panel.className = "fw-guide";
  if (!data.pages) return panel;
  const page = pc >> 8,
    [heading, note] = data.pages[page];
  panel.append(node("strong", heading), " · " + note);
  const target = (address) => button(title(address), () => show(address));
  function fold(label) {
    const group = node("details", "");
    group.append(node("summary", label));
    panel.append(group);
    return group;
  }
  const route = fold("Page guide and entry points");
  const pages = node("select", "");
  pages.setAttribute("aria-label", "Reading route");
  for (const [key, [name]] of Object.entries(data.pages))
    pages.add(new Option("$" + hex(key, 2) + " · " + name, key));
  pages.value = String(page);
  pages.onchange = () => show(+pages.value << 8);
  route.append(pages);
  const list = node("div", "");
  list.className = "fw-links";
  for (const addr of Object.keys(data.records))
    if (addr >> 8 === page) list.append(target(+addr));
  route.append(list);
  const columns = data.columns,
    reader = columns[0].reader;
  const column = columns.find((c) => c.slots.includes(pc));
  if (
    column ||
    pc === reader ||
    /column|math_table/.test(data.names[pc] || "")
  ) {
    const group = fold(
      "Arithmetic columns · " + (column?.label || "two or eight bytes"),
    );
    group.append("TABLE reader ", target(reader));
    for (const c of columns) {
      const samples = data.contrasts.filter((x) =>
        x.columns.includes(c.slots[0]),
      );
      const item = node("details", "");
      item.open = c === column;
      item.append(
        node(
          "summary",
          "$" +
            hex(c.slots[0]) +
            " · " +
            (c.label
              ? c.label + " ≈ " + c.pairs[0] + "." + c.pairs.slice(1)
              : c.pairs),
        ),
      );
      item.append(
        node(
          "small",
          c.observed +
            " of " +
            c.slots.length +
            " positions read in the coverage corpus. " +
            samples.length +
            " focused programs read this column.",
        ),
      );
      const row = node("div", "");
      for (const [i, slot] of c.slots.entries())
        row.append(
          button(
            "$" + hex(slot) + " · " + c.pairs.slice(i * 2, i * 2 + 2),
            () => show(slot),
          ),
        );
      item.append(row);
      group.append(item);
    }
  }
  if (data.contrasts?.length) {
    const group = fold(
      "Program comparisons · " + data.contrasts.length + " checked runs",
    );
    if (data.image === "p7")
      group.append(
        "Final writes from ",
        target(0x2c2b),
        " in descending RAM order. Each assignment is followed by ПЕЧАТЬ and СЧЕТ.",
      );
    group.append(
      node("p", "Column links follow the first use of each arithmetic column."),
    );
    for (const sample of data.contrasts) {
      const row = node("div", "");
      row.append(node("strong", sample.name + " → " + sample.output));
      if (sample.program)
        row.append(node("div", sample.program.match(/../g).join(" ")));
      for (const slot of new Set(sample.columns)) {
        const c = columns.find((x) => x.slots[0] === slot);
        row.append(button(c.label || "$" + hex(slot), () => show(slot)));
      }
      group.append(row);
    }
  }
  return panel;
}
