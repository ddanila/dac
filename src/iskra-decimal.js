// Only the short normalized layout is verified. Preserve decimal digits as text.
export function shortDecimal(image, bytes) {
  const native = image === "p7";
  if ((!native && image !== "trainer") || bytes.length !== (native ? 5 : 4))
    return;
  const ordered = Array.from(bytes);
  if (native) ordered.reverse();
  const header = ordered.pop();
  if (ordered.every((b) => b === 0))
    return header === 64 ? "0" : header === 192 && !native ? "-0" : undefined;
  const exponent = header & 127;
  const digits = ordered.map((b) => b.toString(16).padStart(2, "0")).join("");
  if ((native && exponent === 64) || !/^[1-9][0-9]+$/.test(digits)) return;
  const point = 1 + (exponent < 64 ? exponent : exponent - 128);
  const number =
    point <= 0
      ? "0." + "0".repeat(-point) + digits
      : point >= digits.length
        ? digits.padEnd(point, "0")
        : digits.slice(0, point) + "." + digits.slice(point);
  return (
    (header & 128 ? "-" : "") +
    (number.includes(".")
      ? number.replace(/0+$/, "").replace(/\.$/, "")
      : number)
  );
}

const stops = {
  stock: [
    [0x17a0, "Stored decimal"],
    [0x91d, "Cursor read"],
    [0x2c2b, "Program write"],
  ],
  trainer: [
    [0x2564, "Grammar descriptor"],
    [0x3959, "Operator comparison"],
    [0x2156, "Stack byte"],
    [0x234d, "Dimension"],
    [0x2351, "Dimension with carry"],
    [0x3e84, "Stored decimal"],
  ],
};
const hex = (n, width = 4) => n.toString(16).toUpperCase().padStart(width, "0");
export function liveFields(mode, frame, rom) {
  if (frame.running || !stops[mode]) return;
  const { ram, state } = frame,
    pc = state[0];
  const entry = stops[mode].find(([site]) => site === pc);
  if (!entry || ram.length < 128) return;
  const pair = (a) => ram[a] * 256 + ram[a + 1];
  const native = mode === "stock",
    image = native ? "p7" : "trainer";
  const contents = (start, n) =>
    start >= 0 && start + n <= ram.length ? ram.slice(start, start + n) : null;
  let start, bytes, meaning;
  if (pc === 0x17a0 || pc === 0x3e84) {
    if (!native && ram[0x5b] !== 6) return;
    start = native ? ram[26] * 256 + ram[25] - 5 : pair(25) - 3;
    bytes = contents(start, native ? 5 : 4);
    if (bytes) meaning = shortDecimal(image, bytes);
  } else if (pc === 0x91d || pc === 0x2c2b) {
    start = ram[45] * 256 + ram[31];
    bytes = contents(start, 1);
    if (bytes && pc === 0x91d && bytes[0] === state[1])
      meaning = "Byte read into ACC";
    if (bytes && pc === 0x2c2b)
      meaning = "Before store · incoming $" + hex(state[1], 2);
  } else if (pc === 0x2564) {
    const value = ram[24],
      slot = 0x1600 + pair(104);
    if (slot < 0x1600 || slot >= 0x2000 || rom[slot] !== value) return;
    start = 24;
    bytes = contents(start, 1);
    meaning =
      "ROM $" +
      hex(slot) +
      " · " +
      (value < 32
        ? "save position and replace cursor"
        : (value & 192) !== 128
          ? "workspace option"
          : (value & 16 ? "read argument · " : "") +
            (value & 32 ? "check depth" : "dispatch action"));
  } else if (pc === 0x3959) {
    start = 29;
    bytes = contents(start, 2);
    const priority = rom[0x3900 + bytes[0]];
    if (state[3] !== Number(priority >= bytes[1])) return;
    meaning =
      "Stack priority " +
      priority +
      " · incoming " +
      bytes[1] +
      " · next $" +
      (state[3] ? "399C" : "395B");
  } else if (pc === 0x2156) {
    start = pair(102);
    bytes = contents(start, 1);
    if (bytes && bytes[0] === state[1])
      meaning = "Top byte before stack advance";
  } else {
    start = 126;
    bytes = contents(start, 2);
    meaning = "Converted integer " + pair(126);
  }
  if (!bytes || !meaning) return;
  return {
    image,
    pc,
    start,
    text:
      entry[1] +
      " · " +
      meaning +
      " · RAM $" +
      hex(start) +
      " · " +
      Array.from(bytes, (b) => hex(b, 2)).join(" "),
  };
}
export function inspector(root, breakpoint, jump) {
  const select = document.createElement("select"),
    out = document.createElement("p"),
    go = document.createElement("button"),
    link = document.createElement("a");
  select.setAttribute("aria-label", "Layout breakpoint");
  go.type = "button";
  go.textContent = "Set breakpoint";
  go.onclick = () => {
    breakpoint.value = select.value;
    breakpoint.dispatchEvent(new Event("input", { bubbles: true }));
  };
  link.textContent = "Open assembly ↗";
  link.target = "_blank";
  link.rel = "noopener";
  const ram = document.createElement("button");
  ram.type = "button";
  ram.textContent = "Show bytes";
  root.append(select, go, out, ram, link);
  let current;
  return (mode, frame, rom) => {
    if (mode !== current) {
      current = mode;
      select.replaceChildren();
      for (const [pc, label] of stops[mode] || [])
        select.add(new Option("$" + hex(pc) + " · " + label, hex(pc)));
    }
    select.hidden = go.hidden = !stops[mode];
    select.disabled = go.disabled = frame.running;
    const field = liveFields(mode, frame, rom);
    link.hidden = ram.hidden = !field;
    out.textContent =
      field?.text ||
      (!stops[mode]
        ? "Select and load a stock firmware for verified layouts."
        : frame.running
          ? "Pause at a layout breakpoint to decode RAM."
          : "Raw memory only. Set a layout breakpoint and run the matching program.");
    if (field) {
      const url = new URL(location.href);
      url.searchParams.set("firmware", field.image);
      url.searchParams.set("pc", hex(field.pc));
      url.hash = "machine-code";
      link.href = url;
      ram.onclick = () => jump(field.start);
    }
  };
}

export function numberExamples(root, data, { node, button, show }) {
  if (!data.numbers) return;
  const panel = node("details", "");
  panel.className = "fw-decoder fw-numbers";
  const choice = node("select", "");
  choice.setAttribute("aria-label", "Arithmetic recording");
  for (const [key, run] of Object.entries(data.numbers)) {
    const expr = run.source
      .split("\n")
      .find(
        (x) => x.startsWith("#") || x.includes("A:=") || x.startsWith("A="),
      );
    choice.add(new Option(key + " · " + expr, key));
  }
  const body = node("div", "");
  panel.append(
    node("summary", "Decimal arithmetic · " + choice.length + " examples"),
    choice,
    body,
  );
  root.append(panel);
  const link = (pc) => button("$" + hex(pc), () => show(pc));
  const native = data.image === "p7";
  function details(text) {
    const part = node("details", ""),
      list = node("div", "");
    part.append(node("summary", text), list);
    body.append(part);
    return list;
  }
  function render() {
    const run = data.numbers[choice.value];
    body.replaceChildren(
      node("pre", run.source),
      node(
        "p",
        "CRT · " +
          run.output +
          " · " +
          run.steps.toLocaleString("en-US") +
          " instructions",
      ),
    );
    if (!run.stores) return;
    const raw = run.stores.map((row) => row[3]);
    const value = shortDecimal(data.image, raw);
    const header = raw[native ? 0 : raw.length - 1],
      scale = header & 127;
    body.append(
      node("strong", "Stored value · " + (value ?? "unclassified")),
      node(
        "p",
        native
          ? "Sign and exponent first, then four digit pairs in reverse order."
          : "Three digit pairs in forward order, then sign and exponent.",
      ),
    );
    for (const [i, [step, pc, addr, v]] of run.stores.entries()) {
      const field =
        i === (native ? 0 : raw.length - 1)
          ? (header & 128 ? "Negative" : "Positive") +
            (/^-?0$/.test(value)
              ? " zero"
              : " · exponent " + (scale < 64 ? scale : scale - 128))
          : "Digit pair " + (native ? 5 - i : i + 1);
      const row = node("div", "");
      row.className = "fw-event";
      row.append(
        node("small", "#" + step + " · " + field),
        link(pc),
        " → RAM $" + hex(addr) + " = $" + hex(v, 2),
      );
      body.append(row);
    }
    if (run.parts) {
      body.append(
        node("p", "High-precision reference · " + run.reference.slice(0, 20)),
        node(
          "p",
          "Separately evaluated subexpressions and replay with their stored values",
        ),
      );
      for (const part of [...run.parts, run.retry]) {
        body.append(
          node(
            "pre",
            part.source
              .split("\n")
              .find((x) => x.includes("A:=") || x.startsWith("A=")) +
              " → " +
              part.value,
          ),
        );
      }
      body.append(
        node(
          "p",
          run.reproduced
            ? "The replay reproduced the stored answer. Intermediate precision accounts for the observed discrepancy."
            : "The replay differs.",
        ),
      );
    }
    const matches = native
      ? run.trainer && Object.values(run.trainer).every(Boolean)
      : run.matchesP7;
    if (matches !== undefined)
      body.append(
        node(
          "p",
          matches
            ? "The ordered selector offsets, nibble positions and values match across both ROMs."
            : "The selector paths differ between ROMs for this input.",
        ),
      );
    if (run.selectors.length) {
      const list = details("Ordered math selectors · " + run.selectors.length);
      for (const [step, slot, low, v] of run.selectors) {
        const row = node("div", "");
        row.append(
          "#" + step + " · ",
          link(slot),
          low ? " low" : " high",
          " → " + hex(v, 1),
        );
        list.append(row);
      }
    }
    if (run.operations.length) {
      const list = details("Arithmetic paths · first occurrence and count");
      for (const [step, pc, target, count] of run.operations) {
        const row = node("div", "");
        row.append(
          "#" + step + " · ",
          link(pc),
          " → ",
          link(target),
          " × " + count,
        );
        list.append(row);
      }
    }
    if (run.tables.length) {
      const list = details("Table reads · first per slot");
      for (const [step, pc, slot, v] of run.tables) {
        const row = node("div", "");
        row.append(
          "#" + step + " · ",
          link(pc),
          " → ",
          link(slot),
          " = $" + hex(v, 2),
        );
        list.append(row);
      }
    }
  }
  choice.onchange = render;
  choice.value = native ? "p-17" : "search-1987-19";
  render();
}
