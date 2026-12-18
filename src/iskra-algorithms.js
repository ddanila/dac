// Selected first observations from the independent algorithm runs.
const languages = { p: "П7", a: "ALGOL", f: "FORTRAN" };
const examples = {
  group: "(9 + 3) × 2",
  minus: "(9 − 3) × 2",
  plain: "9 + 3 × 2",
  fraction: "(9 + 3.5) × 2",
  gcd: "Euclidean GCD",
  bisect: "Bisection of √2",
};

export function algorithms(data, { node, button, show, watch, hex }) {
  const paths = data.algorithms;
  const panel = node("details", "");
  panel.className = "fw-algorithms";
  if (!paths) return document.createDocumentFragment();
  const native = data.image === "p7";
  panel.append(
    node(
      "summary",
      "Compare program paths · " +
        Object.keys(paths).length +
        " circuit replays",
    ),
    node(
      "p",
      native
        ? "The grammar reader matches the sign and emits a token. Follow the RAM write, then the arithmetic dispatch."
        : "The trainer compares stacked and incoming priorities. Equal or higher stack priority takes the branch to $399C. A lower value restores the pointer at $395B.",
    ),
    node(
      "p",
      "First step and total occurrences for each selected event. Highlighted rows occur on only one side. Each program ran separately from the baseline on both engines.",
    ),
  );
  const grid = node("div", "");
  panel.append(grid);
  const columns = ["Program", "Compare with"].map((label, i) => {
    const col = node("section", "");
    const select = node("select", "");
    select.setAttribute("aria-label", label + " algorithm");
    for (const key of Object.keys(paths)) {
      const [lang, name] = key.split("-");
      select.add(new Option(languages[lang] + " · " + examples[name], key));
    }
    select.value = (native ? "p" : "a") + (i ? "-minus" : "-group");
    select.onchange = render;
    const body = node("div", "");
    col.append(select, body);
    grid.append(col);
    return { select, body };
  });
  const signature = (e) => e.slice(1, 6).join("/");
  function render() {
    columns.forEach(({ select, body }, i) => {
      const run = paths[select.value];
      const other = new Set(
        paths[columns[1 - i].select.value].events.map(signature),
      );
      body.replaceChildren(
        node("pre", run.source),
        node("strong", "Output " + run.output),
        node(
          "p",
          run.steps.toLocaleString("en-US") +
            " instructions · " +
            run.outsideBaseline.length +
            " instruction addresses unclassified in the baseline",
        ),
      );
      const link = (pc) => button("$" + hex(pc), () => show(pc));
      for (const event of run.events) {
        const [step, pc, slot, value, role, target, count] = event;
        const row = node("div", "");
        row.className = "fw-event";
        if (!other.has(signature(event))) row.classList.add("fw-unique");
        row.append(
          node("small", "#" + step + " · ×" + count + " · " + role),
          link(pc),
        );
        if (slot !== null) {
          row.append(
            " → ",
            role === "Write program byte" ? watch(slot) : link(slot),
            " = $" + hex(value, 2),
          );
        }
        if (target !== null) row.append(" → ", link(target));
        body.append(row);
      }
    });
  }
  render();
  return panel;
}
