import { numberExamples } from "./iskra-decimal.js";
// All observations belong to the selected recording. No lab state is read here.
export function interpreter(root, data, { node, button, hex, show, watch }) {
  const record = data.interpreter;
  if (!record || record.version !== 1) return;
  const { runs, layout } = record;
  const native = data.image === "p7";
  const panel = node("details", "");
  panel.className = "fw-decoder fw-records";
  const select = node("select", "");
  select.setAttribute("aria-label", "Interpreter recording");
  for (const name of Object.keys(runs)) select.add(new Option(name, name));
  const search = node("input", "");
  search.type = "search";
  search.placeholder = "Find a token, field or address";
  search.setAttribute("aria-label", "Filter decoded fields");
  const source = node("pre", ""),
    screen = node("pre", ""),
    box = node("div", "");
  const controls = node("div", "");
  controls.className = "lab-bar";
  controls.append(select, search);
  const grid = node("div", "");
  grid.className = "fw-pair";
  grid.append(source, screen);
  panel.append(
    node(
      "summary",
      "Inside the interpreter · " + select.length + " recordings",
    ),
    controls,
    grid,
    node(
      "p",
      "Recorded on 4 KiB RAM. Both engines agreed on replay. Step numbers refer to the fast trace. Select a ROM address to open the source. Watch reads the separate lab machine.",
    ),
    box,
  );
  root.append(panel);
  numberExamples(root, data, { node, button, show });
  const rom = (pc) => button("$" + hex(pc), () => show(pc));
  const byte = (v) => "$" + hex(v, 2);
  function render() {
    const run = runs[select.value],
      q = search.value.trim().toLowerCase();
    source.textContent = run.source;
    screen.textContent = run.screen.trim();
    box.replaceChildren();
    function group(name, rows, view, open = false) {
      const section = node("details", ""),
        list = node("div", "");
      let matches = rows;
      if (q)
        matches = rows.filter((row) =>
          view(row).textContent.toLowerCase().includes(q),
        );
      if (!matches.length) return;
      section.append(node("summary", name + " · " + matches.length), list);
      let count = 0;
      function more() {
        const end = Math.min(matches.length, count + 24);
        for (; count < end; count++) list.append(view(matches[count]));
        next.hidden = count === matches.length;
      }
      const next = button("Show more", more);
      section.append(next);
      section.ontoggle = () => {
        if (section.open && !count) more();
      };
      box.append(section);
      section.open = open || !!q;
    }
    function row(label, ...parts) {
      const r = node("div", "");
      r.className = "fw-event";
      r.append(node("small", label), ...parts);
      return r;
    }
    group(
      "Execution milestones",
      run.events,
      ([step, pc, label, slot, value, dest, keys]) =>
        row(
          "#" + step + " · " + label + " · " + keys + " contacts",
          rom(pc),
          ...(slot === null ? [] : [" read ", rom(slot), " = " + byte(value)]),
          " → ",
          rom(dest),
        ),
    );
    group(
      "Byte stack · individual push and pop operations",
      run.stack,
      ([step, call, pc, addr, value]) =>
        row(
          "#" + step + " · " + (call === 0x20c5 ? "Push" : "Pop"),
          rom(call),
          " → ",
          rom(pc),
          " · RAM $" + hex(addr) + " = " + byte(value),
        ),
    );
    group(
      "Decimal bound conversions · declaration first",
      run.bounds,
      ([step, pc, label, addr, value]) =>
        row(
          "#" + step + " · " + label,
          rom(pc),
          " → RAM $" + hex(addr) + " = " + byte(value),
        ),
    );
    if (native) {
      group(
        "Program bytes · last writes by $2C2B",
        run.program,
        ([step, pc, addr, value, read, label]) => {
          const parts = [rom(pc), " → RAM $" + hex(addr) + " = " + byte(value)];
          if (read) parts.push(" · read #" + read[0] + " at ", rom(read[1]));
          const rec = layout.records.find((r) => parseInt(r[2], 16) === value);
          if (rec && label === layout.tokens[hex(value, 2)])
            parts.push(" · grammar ", rom(parseInt(rec[0], 16)));
          return row("#" + step + " · " + label, ...parts);
        },
        true,
      );
      group(
        "Arithmetic dictionary · four verified paths",
        layout.records,
        (record) => {
          const [start, ch, token, end, grammar, runtime] = record.map((x) =>
            parseInt(x, 16),
          );
          const el = row(
            layout.tokens[record[2]] + " · token " + byte(token),
            rom(0x25fd),
            " → ",
            rom(start),
            " · grammar action ",
            rom(grammar),
            " · runtime ",
            rom(runtime),
          );
          [7, 14, 105, ch, 128, token, end].forEach((value, i) =>
            el.append(
              node("br", ""),
              rom(start + i),
              " " + layout.fields[i] + " " + byte(value),
            ),
          );
          return el;
        },
      );
    } else {
      group(
        "Grammar descriptors · first use per slot",
        run.descriptors,
        ([step, reader, addr, value, use, label, operand]) => {
          const el = row(
            "#" + step + " · " + label,
            rom(reader),
            " read ",
            rom(addr),
            " = " + byte(value) + " · #" + use + " ",
            rom(0x2564),
          );
          if (operand) {
            const [read, site, pos, arg, store, written, target] = operand;
            el.append(
              node("br", ""),
              "#" + read + " ",
              rom(site),
              target === undefined ? " read argument " : " read offset ",
              rom(pos),
              " = " + byte(arg) + " · #" + store + " ",
              rom(0x21b6),
            );
            if (target !== undefined)
              el.append(" · #" + written + " grammar call to ", rom(target));
          }
          return el;
        },
        true,
      );
    }
    group(
      "RAM fields · last write per site and address",
      run.fields,
      ([step, pc, label, addr, value]) =>
        row(
          "#" + step + " · " + label,
          rom(pc),
          " → RAM $" + hex(addr) + " = " + byte(value) + " ",
          watch(addr),
        ),
    );
    if (!box.childElementCount)
      box.append(node("p", "No fields match this filter."));
  }
  select.onchange = render;
  search.oninput = render;
  function open(name) {
    select.value = name;
    search.value = "";
    render();
    panel.open = true;
    panel.scrollIntoView({ block: "start" });
  }
  select.value = native ? "add" : "a-add";
  render();
  return open;
}
