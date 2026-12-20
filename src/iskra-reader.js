// Only index aliases that the source actually uses at an instruction.
// Other uses of the same location need their own evidence.
const contexts = new WeakMap();
function storageRoles(reader) {
  if (contexts.has(reader)) return contexts.get(reader);
  const uses = new Map();
  for (const [pc, operation] of Object.entries(reader.lines)) {
    const m = /^(\w+) = ([AB][0-9A-F]|\$[0-9A-F]{4})$/.exec(operation.note);
    if (!m) continue;
    const [, alias, storage] = m;
    if (!uses.has(storage)) uses.set(storage, new Map());
    const roles = uses.get(storage);
    if (!roles.has(alias)) roles.set(alias, +pc);
  }
  contexts.set(reader, uses);
  return uses;
}

// The audit and the downloadable recordings cover different sets of inputs.
// Never use a recording as a witness for an outcome unless the writer and
// tested bit match too.
export function instructionReader(
  data,
  pc,
  {
    node,
    button,
    goto,
    hex,
    state,
    view,
    compare,
    openRecording,
    openInterpreter,
  },
) {
  const r = data.reader,
    box = node("section", "");
  box.className = "fw-reader";
  const l = r.lines[pc],
    route = r.links[pc],
    head = r.heads[pc];
  const byte = (v) => "$" + hex(v, 2);
  function details(title) {
    const el = node("details", "");
    el.append(node("summary", title));
    box.append(el);
    return el;
  }
  function navigation(title, addresses) {
    if (!addresses?.length) return;
    const row = node("div", title + " ");
    row.className = "fw-links";
    for (const address of addresses) row.append(goto(address));
    box.append(row);
  }
  function replay(parent, visit) {
    if (!openRecording || !visit) return;
    const [path, step] = visit,
      name = data.paths[path].name;
    parent.append(
      button("Replay " + name + " #" + step, () => openRecording(name, step)),
    );
  }
  function device(d, k) {
    const name = { 1: "keyboard", 5: "display", 8: "cassette", 12: "printer" }[
      d
    ];
    const action =
      d === 5 && k === 9
        ? "write character"
        : d === 1 && k === 2
          ? "acknowledge key"
          : d === 1 && k === 4
            ? "query ready"
            : "";
    return ["Device " + d, name, "command " + byte(k), action]
      .filter(Boolean)
      .join(" · ");
  }
  if (r.origins[pc] !== undefined) navigation("Operand of", [r.origins[pc]]);
  navigation("Read as table data by", r.readers[pc]);
  const bounded = r.prefixes?.[pc] || [];
  const executed = bounded.some(([, , role]) => role === "instruction");
  if (bounded.length) {
    const panel = details("Bounded recordings · " + bounded.length);
    panel.open = executed || bounded.length <= 3;
    panel.append(node("p", "These observations come from traces stopped at a chosen instruction. Audit totals exclude them."));
    for (const [path, step, role] of bounded) {
      const {prefix} = data.paths[path];
      const row = node("div", {
        instruction: "Executed here · ",
        table: "Read this byte · ",
        reader: "Read an additional slot · ",
        operand: r.lines[r.origins[pc]]?.op === "call"
          ? "Supplied the CALL operand · " : "Supplied the operand · ",
        outcome: "Took an additional branch exit · ",
      }[role]);
      row.className = "fw-links";
      if (step === prefix.step) {
        row.append(goto(prefix.reader), " reads ", goto(prefix.slot));
        if (prefix.table === undefined) row.append(" → ", goto(prefix.target), " ");
        else row.append(" = ", byte(prefix.table), " · next ", goto(prefix.target), " ");
      }
      replay(row, [path, step]);
      panel.append(row);
    }
  }
  if (r.heads[pc - 1]?.operand?.[2] === pc)
    navigation("Operand of grammar record", [pc - 1]);
  if (head) {
    box.append(
      node("h4", "Grammar descriptor " + byte(head.value)),
      node(
        "p",
        head.meaning + " · read #" + head.step + " → decode #" + head.use,
      ),
      goto(head.reader),
      goto(0x2564),
    );
    if (head.operand) {
      const [step, site, pos, value, store, written, target] = head.operand;
      const row = node("p", target === undefined ? "Argument " : "Offset ");
      row.append(
        byte(value) + " at ",
        goto(pos),
        " · #" + step + " read by ",
        goto(site),
        " · #" + store + " stored by ",
        goto(0x21b6),
      );
      if (target !== undefined)
        row.append(" · #" + written + " grammar call to ", goto(target));
      box.append(row);
    }
    navigation("Called from grammar records", head.callers);
    if (openInterpreter)
      box.append(
        button("Inspect " + head.name, () => openInterpreter(head.name)),
      );
  }
  if (!l) {
    if (r.readers[pc] || bounded.length) box.append(node("pre", view(pc).trim()));
    return box;
  }
  box.append(node("h4", route?.title || "Instruction path"));
  if (route?.why) box.append(node("p", route.why));
  if (route?.peer !== undefined)
    box.append(
      button(
        "Compare role in " +
          (data.image === "p7" ? "trainer" : "П7") +
          " $" +
          hex(route.peer),
        () => compare(route.peer),
      ),
    );
  if (route?.algorithm) {
    box.append(node("pre", route.algorithm));
    if (r.counts[pc])
      box.append(
        node(
          "small",
          r.counts[pc].toLocaleString() +
            " checked predictions in recorded paths",
        ),
      );
    if (r.prefixCounts?.[pc])
      box.append(node("small", r.prefixCounts[pc].toLocaleString() +
        " checked predictions in bounded recordings"));
    else if (route.auditOnly)
      box.append(
        node(
          "small",
          "Checked against catalog events. No step recording here.",
        ),
      );
  }
  const instruction = node(
    "pre",
    view(pc).trim() + "\n" + l.line + (l.note ? "\n" + l.note : ""),
  );
  instruction.className = "fw-operation";
  box.append(instruction);
  const places = new Set(l.line.match(/\b(?:A[0-7]|B[0-9A-F])\b/g) || []);
  for (const m of l.line.matchAll(/RAM\[(\$[0-9A-F]{4})\]/g)) places.add(m[1]);
  for (const place of places) {
    const roles = storageRoles(r).get(place);
    if (!roles?.size) continue;
    const links = details(
      "Uses of " + place + " · " + roles.size + " named contexts",
    );
    links.append(
      node(
        "p",
        "One source example per alias. A role applies only where the assembly uses that alias.",
      ),
    );
    for (const [alias, example] of roles) {
      const row = node("div", alias + " · ");
      row.append(goto(example));
      links.append(row);
    }
  }
  if (l.tests)
    box.append(
      node(
        "p",
        "Using the incoming values, W1 = (" +
          l.tests[0] +
          "), W2 = (" +
          l.tests[1] +
          ").",
      ),
    );
  else box.append(node("small", "W1 and W2 preserved."));
  box.append(
    node(
      "p",
      l.hits
        ? l.hits.toLocaleString() +
            (l.hits === 1 ? " audit visit · " : " audit visits · first in ") +
            r.runs[l.run]
        : executed ? "Executed in bounded recordings only · no audit visits"
          : "Static instruction · no audit visits",
    ),
  );
  replay(box, r.visits[pc]);
  if (l.taken !== undefined) {
    const flag = l.op.replace("!", "");
    for (const taken of [true, false]) {
      const bit = Number(taken !== (l.op === "!W1"));
      const group = node(
        "div",
        (taken ? "Taken" : "Fall through") + " · " + flag + " = " + bit + " → ",
      );
      const dest = taken ? l.taken : l.fall;
      group.append(goto(dest));
      const evidence =
        data.records[dest]?.contract ||
        data.records[dest]?.evidence ||
        data.blocks[dest]?.evidence;
      if (evidence && !evidence.startsWith("Describes the entry"))
        group.append(node("p", evidence));
      else if (r.lines[dest]) group.append(" · ", r.lines[dest].line);
      const rows = (r.flags[pc] || []).filter((row) => row[1] === bit);
      const limited = (r.prefixOutcomes?.[pc] || []).filter((row) => row[3] === bit);
      if (!rows.length && !limited.length) group.append(" Unobserved");
      function explain(line, writer) {
        if (writer === 16384) line.append("Reset");
        else
          line.append(
            goto(writer),
            " · " +
              r.lines[writer].tests[flag === "W1" ? 0 : 1] +
              " is " +
              Boolean(bit),
          );
      }
      for (const [writer, , count, run] of rows) {
        const line = node(
          "div",
          count.toLocaleString() + " × · " + r.runs[run] + " · ",
        );
        explain(line, writer);
        replay(line, r.outcomes[[pc, writer, bit].join("/")]);
        group.append(line);
      }
      // An input that never reaches a keyboard wait can still establish
      // an exit. Show each writer once. Do not mix it into completed counts.
      if (limited.length) {
        group.append(node("strong", " Bounded recordings only · no audit visits"));
        const byWriter = new Map();
        for (const [path, step, writer] of limited) {
          if (!byWriter.has(writer)) byWriter.set(writer, []);
          byWriter.get(writer).push([path, step]);
        }
        for (const [writer, [first, ...others]] of byWriter) {
          const line = node("div", "");
          explain(line, writer);
          replay(line, first);
          if (others.length) {
            const more = node("details", "");
            more.append(node("summary", "More recordings with this writer"));
            for (const visit of others) replay(more, visit);
            line.append(more);
          }
          group.append(line);
        }
      }
      group.className = "fw-decision";
      box.append(group);
    }
    const claim = r.conditions?.[pc];
    if (claim) {
      const panel = node("section", "");
      panel.className = "fw-operation fw-argument";
      panel.append(
        node("strong", "Checked caller condition · " + claim.title),
        node("p", claim.scope),
        node("p", claim.reason),
      );
      const path = node("p", "Follow the argument ");
      for (const address of claim.points) path.append(goto(address), " ");
      panel.append(
        path,
        node(
          "small",
          "Only " + flag + " = " + claim.bit + " has a witness. This argument adds no audit visits.",
        ),
      );
      box.append(panel);
    }
    if (!l.hits) {
      // A local predecessor can explain a fall-through, but other arrivals
      // could carry flags from elsewhere.
      let at = pc;
      const seen = new Set();
      while (!seen.has(at)) {
        seen.add(at);
        const prev = (r.incoming[at] || []).find(
          (p) =>
            r.lines[p].fall === at &&
            !["call", "dispatch", "return", "jump"].includes(r.lines[p].op),
        );
        if (prev === undefined) break;
        const tests = r.lines[prev].tests;
        if (tests) {
          const line = node(
            "p",
            "On straight-line entry only, " +
              flag +
              " tests " +
              tests[flag === "W1" ? 0 : 1] +
              " at ",
          );
          line.append(goto(prev));
          box.append(line);
          break;
        }
        at = prev;
      }
    }
  } else if (l.banks) {
    l.banks.forEach((dest, bank) =>
      navigation(
        "Bank " +
          bank +
          (l.observed?.includes(dest)
            ? " · observed"
            : r.prefixCalls?.[pc]?.includes(dest)
              ? " · bounded recording"
            : l.targets.includes(dest)
              ? " · static"
              : " · encoding only"),
        [dest],
      ),
    );
    navigation("Saved continuation", [l.fall]);
  } else if (l.op === "return" || l.op === "dispatch") {
    navigation("Observed destinations", l.observed);
  } else navigation("Next", l.targets);
  navigation("Incoming instructions", r.incoming[pc]);
  navigation("Calls in bounded recordings", Object.entries(r.prefixCalls || {})
    .filter(([, targets]) => targets.includes(pc)).map(([caller]) => +caller));
  if (r.dispatch[pc]) {
    const table = details("Observed table slots · " + r.dispatch[pc].length);
    table.append(
      node(
        "p",
        "Only observed selectors are shown. Gaps do not establish table boundaries.",
      ),
    );
    for (const [selector, slot, result] of r.dispatch[pc]) {
      const row = node("div", "ACC " + byte(selector) + " → ");
      row.append(
        goto(slot),
        " → ",
        l.op === "dispatch" ? goto(result) : byte(result),
      );
      table.append(row);
    }
  }
  if (r.access[pc]) {
    const access = details("Accesses at this instruction across the audit");
    access.append(
      node(
        "pre",
        r.access[pc]
          .map(([kind, a, v]) =>
            kind === "D"
              ? device(a, v)
              : (kind === "R" ? "Read" : "Write") +
                " $" +
                hex(a) +
                " · mask " +
                byte(v),
          )
          .join("\n"),
      ),
    );
  }
  const segment = r.segments[pc];
  if (segment) {
    const block = details(
      "Entry through first transfer · " + segment.path.length + " instructions",
    );
    block.append(
      node("p", "Inputs · " + (segment.inputs.join(", ") || "none")),
      node("p", "Writes · " + (segment.writes.join(", ") || "none")),
      node(
        "small",
        "Includes temporary writes. Indirect addresses may alias. last is the saved RAM address. A call ends this summary before the callee runs.",
      ),
    );
    for (const address of segment.path) {
      const step = r.lines[address],
        row = node("div", "");
      row.append(
        goto(address),
        " ",
        step.line,
        step.note ? " · " + step.note : "",
      );
      block.append(row);
    }
  }
  const body = data.records[pc]?.body.filter((a) => r.lines[a]);
  if (body?.length > 1) {
    const overview = details(
      "Routine paths · " + body.length + " instructions",
    );
    // A routine body can contain loops and multiple entries. Order the
    // listing by source address, and identify control transfers explicitly.
    overview.append(
      node(
        "p",
        "Address order, including shared paths. Choose a decision to see its flag writers. Accesses are the union across audit visits to each instruction. Callees have their own listings.",
      ),
    );
    const reads = new Set(),
      writes = new Set(),
      commands = new Set();
    const label = (a) =>
      a >= 24 && a < 32
        ? "A" + (a - 24)
        : a >= 32 && a < 48
          ? "B" + hex(a - 32, 1)
          : "$" + hex(a);
    for (const a of body) {
      for (const [kind, address, mask] of r.access[a] || []) {
        if (kind === "D") commands.add(device(address, mask));
        else
          (kind === "R" ? reads : writes).add(
            label(address) +
              (mask === 15 ? ".low" : mask === 240 ? ".high" : ""),
          );
      }
    }
    for (const [title, values] of [
      ["Read", reads],
      ["Written", writes],
      ["Device activity", commands],
    ])
      if (values.size)
        overview.append(node("p", title + " · " + [...values].join(", ")));
    overview.ontoggle = () => {
      if (!overview.open || overview.querySelector("ol")) return;
      const list = node("ol", "");
      for (const a of body) {
        const ins = r.lines[a],
          row = node("li", "");
        row.append(goto(a), " ", ins.line, ins.note ? " · " + ins.note : "");
        if (ins.taken !== undefined)
          row.append(
            " · " +
              (r.flags[a]
                ? new Set(r.flags[a].map((item) => item[1])).size
                : 0) +
              "/2 outcomes observed",
          );
        if (!ins.hits) row.append(" · static");
        list.append(row);
      }
      overview.append(list);
    };
  }
  const s = r.samples[pc];
  if (s) {
    const example = details(
      "Recorded return · " +
        data.paths[s.path].name +
        " #" +
        s.start +
        "–" +
        s.end,
    );
    example.append(
      node(
        "p",
        "One path including nested calls. Device replies and installed memory come from the recording.",
      ),
      node("pre", state(s.before) + "\n→ " + state(s.after)),
    );
    replay(example, [s.path, s.start]);
    example.append(" Return at ", goto(s.exit), " to ", goto(s.resume));
    replay(example, [s.path, s.end]);
    const cell = (a, m) => "$" + hex(a) + " / " + byte(m);
    example.append(
      node(
        "pre",
        [
          "Inputs · address / mask · masked value",
          ...s.inputs.map(([a, m, v]) => cell(a, m) + " · " + byte(v)),
          "Writes · address / mask · whole byte before → after",
          ...s.writes.map(
            ([a, m, v, w]) => cell(a, m) + " · " + byte(v) + " → " + byte(w),
          ),
          ...s.commands.map((x) => device(x >> 8, x & 255)),
        ].join("\n"),
      ),
    );
  }
  return box;
}
