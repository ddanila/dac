// Read-only view of offline trials. No CPU, worker or ROM writes.
const hex = (n, width = 2) => n.toString(16).padStart(width, "0").toUpperCase();
const word = (n) => hex(n, 4);
const labels = {
  visible: "Output or input changed",
  guard: "Guard stop",
  internal: "Internal change",
  timing: "Timing changed",
  budget: "Inconclusive",
  same: "Same fast state",
};
const palettes = {
  source: [
    ["Repeated low", "#81bfae"],
    ["Cut only", "#487d92"],
    ["D6 assumed low", "#a9a0d4"],
    ["Reconstruction", "#ffba62"],
    ["Unknown", "#483c45"],
  ],
  coverage: [
    ["No natural read", "#394046"],
    ["Instruction", "#8dc8ac"],
    ["Operand", "#e7b66b"],
    ["Table", "#8ab1e5"],
    ["Multiple roles", "#be9fda"],
  ],
  effect: [
    ["Outside sweep", "#394046"],
    ["Output or guard", "#e3a15c"],
    ["State or timing", "#9996da"],
    ["Surviving bit", "#abe1bf"],
    ["Inconclusive", "#e88085"],
    ["Synthetic only", "#90c3fc"],
  ],
};
function note(parent, text, tag = "p") {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

export function explore(root, data, digest) {
  root.innerHTML = `
    <p class="audit-intro"></p>
    <div class="audit-layout">
      <div>
        <label>Color by<select>
          <option value="source">Historical provenance</option>
          <option value="coverage">Execution coverage</option>
          <option value="effect">Mutation sensitivity</option>
        </select></label>
        <canvas width="512" height="512" tabindex="0" role="application"
          aria-label="П7 address map. Arrow keys move one column or row. Page Up and Page Down move one page."></canvas>
        <div class="audit-legend"></div>
        <p>128 bytes per row, starting at 0000. Click a cell or use the arrow keys.</p>
      </div>
      <div class="audit-info">
        <form><label>Hex address <input aria-label="Hex address" maxlength="4" size="4" pattern="[a-fA-F0-9]{1,4}" required></label>
          <button>Go</button><button type="button" data-pc="216A">Power</button>
          <button type="button" data-pc="225A">Mask</button>
          <button type="button" data-pc="22FF">F03 gap</button>
        </form>
        <div class="audit-byte" aria-live="polite"></div>
        <div class="audit-bits" role="group" aria-label="Inspect bit D7 to D0"></div>
        <div class="audit-detail" aria-live="polite"></div>
      </div>
    </div>
    <p class="audit-limits"></p>
    <div class="audit-links"></div>`;
  const find = (s) => root.querySelector(s);
  const canvas = find("canvas"),
    ctx = canvas.getContext("2d");
  const mode = find("select"),
    input = find("input");
  const rec = (pc) => data.bytes[word(pc)];
  const value = (key, pc) => parseInt(data[key].slice(2 * pc, 2 * pc + 2), 16);
  const n = data.summary;
  const number = (count) => count.toLocaleString("en-US");
  find(".audit-intro").textContent =
    `3,640 single-bit flips across 455 reconstructed bytes. ${number(n.visible)} changed output or input, ${n.guard} hit guards and ${n.budget} exceeded the replay budget. The other trials found ${n.timing} timing differences, ${n.internal} internal changes and ${n.same} cases with identical fast state. A passing test cannot establish an original bit.`;
  find(".audit-limits").textContent =
    `The sensitivity map highlights synthetic probes first, then surviving bits, inconclusive results and output or guard changes. ${data.tested.toLocaleString("en-US")} replacement trials include the original single-bit tests. Circuit comparisons use selected inputs. Physical timing remains unverified.`;
  const links = find(".audit-links");
  const base = import.meta.env.BASE_URL + "iskra-1256/";
  note(links, "Methods ↗", "a").href =
    "https://github.com/ddanila/iskra-1256/blob/" +
    data.research +
    "/docs/p7-audit.md";
  for (const [file, text] of [
    ["p7-audit.json", "Full results · JSON"],
    ["p7-map.csv", "Bit masks · CSV"],
  ]) {
    const link = note(links, text, "a");
    link.href = base + file + "?v=" + digest;
    link.download = file;
  }
  let address = 0x216a,
    bit = 0;
  function color(pc, layer) {
    const valid = value("valid", pc);
    if (layer === "source")
      return valid === 0
        ? 4
        : valid === 2
          ? 3
          : pc >= 0x2000 && pc < 0x2400
            ? 2
            : (pc >> 6) & 1;
    const r = value("roles", pc);
    if (layer === "coverage") return [0, 1, 2, 4, 3, 4, 4, 4][r];
    const m = rec(pc)?.masks;
    if (!m) return 0;
    return m.synthetic
      ? 5
      : m.same
        ? 3
        : m.budget
          ? 4
          : m.visible || m.guard
            ? 1
            : 2;
  }
  const background = document.createElement("canvas");
  background.width = background.height = 512;
  function paint() {
    const legend = find(".audit-legend");
    legend.replaceChildren();
    const palette = palettes[mode.value];
    for (const [name, fill] of palette)
      note(legend, name, "span").style.setProperty("--chip", fill);
    const map = background.getContext("2d");
    for (let i = 0; i < 16384; i++) {
      map.fillStyle = palette[color(i, mode.value)][1];
      map.fillRect((i % 128) * 4, (i >> 7) * 4, 4, 4);
    }
    marker();
  }
  function marker() {
    ctx.drawImage(background, 0, 0);
    const x = (address % 128) * 4 + 2,
      y = (address >> 7) * 4 + 2;
    ctx.strokeStyle = "#141b1a";
    ctx.lineWidth = 6;
    ctx.strokeRect(x - 7, y - 7, 14, 14);
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 7, y - 7, 14, 14);
    ctx.fillStyle = "white";
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }
  function inspect() {
    const target = find(".audit-detail");
    target.replaceChildren();
    const row = rec(address);
    const original = value("rom", address);
    const valid = value("valid", address);
    for (const button of find(".audit-bits").children) {
      button.setAttribute("aria-pressed", Number(button.dataset.bit) === bit);
    }
    if (!row) {
      const repeated =
        (value("cut", address) ^ value("cut", address & ~64)) & (1 << bit);
      note(
        target,
        `D${bit} · The files ${repeated ? "differ" : "agree"} at this bit. ` +
          (valid
            ? "This byte was outside the mutation sweep."
            : "This address has no assigned value. The repeated byte belongs to its A6 pair under the current placement."),
      );
      return;
    }
    const r = row.bits[bit],
      w = r.witness;
    const changed = original ^ (1 << bit);
    note(
      target,
      `D${bit} · ${hex(original)} → ${hex(changed)} · ${labels[r.result]}`,
      "strong",
    );
    note(
      target,
      `${r.case} · ${r.runs} replay${r.runs === 1 ? "" : "s"} · ${Object.keys(r.effects).join(", ") || "no state difference"}`,
    );
    if (w.changed) {
      const diffs = ["PC", "ACC", "flags", "stack", "address", "RAM"].filter(
        (_, i) => w.delta & (1 << i),
      );
      note(
        target,
        `First change at ${word(w.pc)} after ${w.keysAtDrift} contacts, step ${w.changed}. ${diffs.join(", ") || "Control or peripheral state"} · next PC ${word(w.expected)} / ${word(w.next)}, ACC ${hex(w.expectedAcc)} / ${hex(w.acc)}.`,
      );
    }
    if (w.guard)
      note(
        target,
        "Guard · " +
          ({
            1: "unarmed keyboard",
            3: "missing ROM byte",
            4: "unlisted opcode",
            5: "empty stack",
            8: "invalid DISPATCH.38 page",
            9: "invalid packed decimal digit",
          }[w.guard] || "unresolved operation"),
      );
    if (w.visible && (w.oldEvent || w.newEvent)) {
      const event = (v) =>
        v < 256
          ? "CRT " + hex(v)
          : v < 512
            ? "printer " + hex(v - 256)
            : v === 512
              ? "input"
              : v === 513
                ? "final wait"
                : "stop " + hex(v);
      note(
        target,
        `First output difference after ${w.keysAtStop} contacts · ${event(w.oldEvent)} → ${event(w.newEvent)}`,
      );
    }
    const check = data.checks.find(
      (c) =>
        c.task.length === 2 && c.task[0] === address && c.task[1] === changed,
    );
    if (check) {
      note(
        target,
        `Circuit replay · ${check.case} · ${check.status}. ` +
          (check.unchanged === false
            ? "The detailed trace differs from the original run."
            : ""),
      );
      if (check.trace?.[0]?.match(/^[wr] /))
        note(
          target,
          "Original and altered RAM access · direction, instruction, address, data and mask",
        );
      for (const line of check.trace || check.difference || [])
        note(target, line, "code");
    }
    const paired = data.pairs.filter(
      (p) => p.task[0] === address || p.task[2] === address,
    );
    if (paired.length) {
      const details = document.createElement("details");
      note(details, `Two-site trials (${paired.length})`, "summary");
      for (const {
        task: [a, x, b, y],
        result,
      } of paired) {
        note(
          details,
          `${word(a)} → ${hex(x)} · ${word(b)} → ${hex(y)} · ${labels[result]}`,
          "code",
        );
      }
      target.append(details);
    }
    if (row.alternatives.length)
      note(
        target,
        "Other values preserving fast state · " +
          row.alternatives.map((n) => hex(n)).join(" "),
      );
    for (const m of data.trainer.filter((m) => m.fragment === row.fragment)) {
      note(
        target,
        `This fragment contains a ${m.instructions}-instruction ${m.exact ? "byte" : "structural"} match at П7 ${word(m.p7)} and trainer ${word(m.trainer)}. ${m.different.length} bytes differ.`,
      );
    }
  }
  function select(pc) {
    address = Math.max(0, Math.min(16383, pc));
    input.setCustomValidity("");
    input.value = word(address);
    marker();
    const box = find(".audit-byte"),
      buttons = find(".audit-bits");
    box.replaceChildren();
    buttons.replaceChildren();
    const row = rec(address),
      valid = value("valid", address),
      byte = value("rom", address);
    const label = word(address);
    note(
      box,
      `${label}  ·  ${valid ? hex(byte) : "??"}  ·  ${palettes.source[color(address, "source")][0]}`,
      "h3",
    );
    note(
      box,
      `First ${hex(value("cut", address & ~64))} · cut ${hex(value("cut", address))} · A6 partner ${word(address ^ 64)}`,
    );
    const role = value("roles", address);
    note(
      box,
      ["Instruction", "Operand", "Table"]
        .filter((_, i) => role & (1 << i))
        .join(" / ") ||
        (row?.masks.synthetic
          ? "Synthetic one-step probe only"
          : "No natural reads"),
    );
    const instruction =
      data.assembly[label] ||
      (role & 2 &&
        data.assembly[word((address & 0x3f00) | ((address - 1) & 255))]);
    if (instruction) note(box, instruction, "code");
    for (let b = 7; b >= 0; b--) {
      const title = row ? labels[row.bits[b].result] : "Outside natural sweep";
      const button = note(
        buttons,
        `D${b}\n${valid ? (byte >> b) & 1 : "?"}`,
        "button",
      );
      button.dataset.bit = b;
      button.title = title;
      if (row) button.dataset.result = row.bits[b].result;
      button.setAttribute(
        "aria-label",
        `D${b}, ${valid ? (byte >> b) & 1 : "unknown"}, ${title}`,
      );
      button.onclick = () => {
        bit = b;
        inspect();
      };
    }
    inspect();
  }
  canvas.onclick = (event) => {
    const rect = canvas.getBoundingClientRect();
    select(
      Math.floor((128 * (event.clientX - rect.left)) / rect.width) +
        128 * Math.floor((128 * (event.clientY - rect.top)) / rect.height),
    );
  };
  canvas.onkeydown = (event) => {
    const delta = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -128,
      ArrowDown: 128,
      PageUp: -256,
      PageDown: 256,
      Home: -16384,
      End: 16384,
    }[event.key];
    if (delta) {
      event.preventDefault();
      select(address + delta);
    }
  };
  find("form").onsubmit = (event) => {
    event.preventDefault();
    const pc = parseInt(input.value, 16);
    if (pc < 16384) select(pc);
    else {
      input.setCustomValidity("Use 0000 through 3FFF");
      input.reportValidity();
    }
  };
  input.oninput = () => input.setCustomValidity("");
  for (const button of root.querySelectorAll("[data-pc]"))
    button.onclick = () => select(parseInt(button.dataset.pc, 16));
  mode.onchange = paint;
  paint();
  select(address);
}
