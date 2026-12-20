import { instructionReader } from "./iskra-reader.js";
import { interpreter } from "./iskra-interpreter.js";
import { algorithms } from "./iskra-algorithms.js";
import { recoveryView } from "./iskra-recovery.js";
import { readingGuide } from "./iskra-guide.js";
import { evidenceBrowser } from "./iskra-evidence.js";
import { mountJourney } from "./iskra-journey.js";
import "./iskra-explorer.css";
const hex = (n, w = 4) => Number(n).toString(16).padStart(w, "0").toUpperCase();
function node(tag, text) {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
function button(text, action) {
  const e = node("button", text);
  e.type = "button";
  e.onclick = action;
  return e;
}
function state(x) {
  return (
    "ACC " +
    hex(x & 255, 2) +
    " · W1/W2 " +
    ((x >> 8) & 1) +
    "/" +
    ((x >> 9) & 1) +
    " · bank " +
    ((x >> 10) & 1) +
    " · page " +
    hex(x >> 11, 2)
  );
}
export function explore(root, fetchImage, inspect, fetchBytes) {
  root.innerHTML = `
 <p>Modern names and original Soviet notation. Select an entry to follow its calls. Traces come from offline sessions. Debug actions use the isolated lab.</p>
 <div class="lab-bar">
 <select aria-label="Firmware image"><option value="p7">П7 · standard</option><option value="trainer">П10 + П9 · trainer</option></select>
 <select aria-label="Firmware module"></select>
 <select aria-label="Recorded session"></select>
 <select aria-label="Firmware evidence"></select>
 <input type="search" aria-label="Search firmware" placeholder="0914, ПЕЧАТЬ, BCDSUB, RAM 004E">
 </div>
 <div class="fw-journey"></div>
 <div class="fw-interpreter"></div>
 <div class="fw-contrasts"></div>
 <div class="fw-summary"></div>
 <div role="status"></div>
 <div class="fw-grid"><div><div class="fw-results"></div><div class="fw-list"></div></div><article></article></div>
 <details><summary>ROM pages and RAM variables</summary><div class="fw-map"></div></details>
 <p>Run reloads the read-only ROM from power on. A routine may require input or never be reached. Open in assembler replaces the editor with a temporary overlay. Save your project first. <a target="_blank" rel="noopener">Research notes ↗</a></p>`;
  const $ = (s) => root.querySelector(s),
    [image, module, session, scope] = root.querySelectorAll("select"),
    query = $("input"),
    list = $(".fw-list"),
    article = $("article"),
    message = $("[role=status]"),
    map = $(".fw-map");
  const cache = {},
    trail = [];
  let data,
    token = 0,
    files,
    lines,
    items,
    recovery,
    openRecording,
    openInterpreter,
    evidence,
    selected;
  const title = (pc) => "$" + hex(pc) + " " + (data.names[pc] || "");
  const goto = (pc) => button(title(pc), () => show(pc));
  const view = (pc) => {
    const [f, n] = data.loc[pc];
    return lines[f][n - 1];
  };
  function action(kind, pc, variable) {
    message.textContent = inspect(kind, data, pc, variable) || "";
  }
  function watch(a) {
    const names = data.aliases?.[a] || [];
    const label = names.length > 1 ? "" : data.variables[a] || names[0] || "";
    return button("Watch " + label + " $" + hex(a), () =>
      action("watch", 0, {
        value: +a,
        name: label || "RAM",
        length: 1,
      }),
    );
  }
  function show(pc, remember = true) {
    if (remember && selected !== undefined && pc !== selected)
      trail.push([data.image, selected]);
    selected = pc;
    article.replaceChildren();
    const r = data.records[pc],
      block = data.blocks[pc],
      [f, line] = data.loc[pc];
    const bar = node("div", "");
    bar.className = "lab-bar";
    if (trail.length)
      bar.append(
        button("Back", () => {
          const [id, p] = trail.pop();
          if (id === data.image) show(p, false);
          else open(id, p);
        }),
      );
    bar.append(
      button("Break here", () => action("break", pc)),
      button("Run to routine", () => action("run", pc)),
      button("Open in assembler", () => action("edit", pc)),
    );
    const link = node("a", "Link to this address");
    const url = new URL(location.href);
    for (const key of ["bounded", "recording", "step", "compareBounded", "compare", "comparePc", "compareStep"])
      url.searchParams.delete(key);
    url.searchParams.set("firmware", data.image);
    url.searchParams.set("pc", hex(pc));
    url.hash = "machine-code";
    link.href = url;
    bar.append(link);
    const sourceLink = node("a", "View source ↗");
    const path =
      files[f] === "main.asm"
        ? data.image === "p7"
          ? "standard.asm"
          : "trainer.asm"
        : files[f];
    sourceLink.href =
      "https://github.com/ddanila/iskra-1256/blob/" +
      data.research +
      "/firmware/" +
      path +
      "#L" +
      line;
    sourceLink.target = "_blank";
    sourceLink.rel = "noopener";
    bar.append(sourceLink);
    const heading = node("h3", title(pc));
    article.append(
      heading,
      node(
        "small",
        files[f] +
          " · line " +
          line +
          " · " +
          ["unknown", "retained", "reconstructed"][data.mask[pc]],
      ),
      bar,
    );
    article.append(readingGuide(data, pc, { node, button, show, hex, title }));
    const related = (label, pcs) => {
      if (!pcs?.length) return;
      const group = node("div", "");
      group.className = "fw-links";
      group.append(node("b", label + "  "));
      for (const n of pcs) group.append(goto(n));
      article.append(group);
    };
    recovery.show(article, pc, related);
    if (r)
      article.append(
        node(
          "p",
          r.evidence +
            " · " +
            r.kind +
            " · " +
            Object.keys(r.hits).length +
            " sessions · " +
            r.completed.toLocaleString() +
            " paired returns",
        ),
      );
    if (block)
      article.append(
        node(
          "p",
          block.evidence +
            " · " +
            Object.keys(block.hits).length +
            " baseline sessions",
        ),
      );
    if (data.review.naming?.literal.includes(pc))
      article.append(
        node(
          "p",
          "This label identifies an instruction or address. Its wider purpose is still under review.",
        ),
      );
    if (r?.first) {
      const ids = Object.keys(r.first);
      const recordings = new Map(data.paths?.map((p) => [p.session, p.name]));
      const recorded = ids.filter((i) => recordings.has(data.sessions[i].name));
      const id = session.value || recorded[0] || ids[0];
      if (r.first[id]) {
        const [step, prev, next, before, after, sp] = r.first[id],
          name = data.sessions[id].name;
        const entry = node("details", "");
        entry.append(
          node("summary", "First visit · " + name + " · #" + step),
          prev === 16384 ? "Reset" : goto(prev),
          " → " + title(pc) + " → ",
          goto(next),
          node("p", "SP " + sp + " · " + state(before) + " → " + state(after)),
        );
        if (openRecording && recordings.has(name))
          entry.append(
            button("Follow this visit", () =>
              openRecording(recordings.get(name), step),
            ),
          );
        article.append(entry);
      }
    }
    if (r?.contract) article.append(node("p", r.contract));
    if (openInterpreter && r?.examples) {
      const detail = node("details", "");
      detail.append(
        node(
          "summary",
          "Interpreter recordings · " + Object.keys(r.examples).length,
        ),
      );
      for (const [name, count] of Object.entries(r.examples))
        detail.append(
          button(name + " × " + count, () => openInterpreter(name)),
        );
      article.append(detail);
    }
    if (r?.effects) {
      const { flags, pages } = r.effects;
      const touched = Object.entries(pages)
        .map(([page, n]) => "$" + hex(page, 2) + " ×" + n)
        .join(", ");
      const effects = node("details", "");
      effects.append(
        node(
          "summary",
          "Net effects across " + r.invocations.length + " caller samples",
        ),
        node(
          "p",
          "W1 changed in " +
            flags[0] +
            " samples and W2 in " +
            flags[1] +
            ". RAM pages with changed bytes at return, including nested calls · " +
            (touched || "none") +
            ". One example per returning caller across all sessions.",
        ),
      );
      article.append(effects);
    }
    if (r?.acc)
      article.append(
        node(
          "small",
          "Observed entry ACC · $" +
            hex(r.acc[0], 2) +
            (r.acc[0] === r.acc[1] ? "" : " to $" + hex(r.acc[1], 2)),
        ),
      );
    const addressByLine = new Map();
    data.loc.forEach(([file, n], address) => {
      if (file === f && !addressByLine.has(n)) addressByLine.set(n, address);
    });
    const text = node("pre", "");
    text.className = "fw-code";
    for (
      let i = Math.max(0, line - 6);
      i < Math.min(lines[f].length, line + 12);
      i++
    ) {
      const row = node("span", lines[f][i] + "\n");
      const address = addressByLine.get(i + 1);
      if (address !== undefined) {
        const jump = button("$" + hex(address), () => show(address));
        jump.setAttribute("aria-label", "Inspect line at $" + hex(address));
        row.prepend(jump, " ");
      } else row.prepend("       ");
      if (i === line - 1) row.className = "selected";
      text.append(row);
    }
    article.append(text);
    article.append(
      instructionReader(data, pc, {
        node,
        button,
        hex,
        state,
        view,
        openRecording,
        openInterpreter,
        goto(address) {
          return button(title(address), () => {
            show(address);
            article.scrollIntoView({ block: "start" });
          });
        },
        compare(dest) {
          trail.push([data.image, pc]);
          open(data.image === "p7" ? "trainer" : "p7", dest);
        },
      }),
    );
    evidence.show(article, pc, r);
    related("Transfers", data.edges[pc]);
    related("Incoming", (r || block)?.sources);
    for (const [src, selector, value] of data.readers[pc] || []) {
      const row = node("div", "Table reader ");
      row.append(
        goto(src),
        " · index $" +
          hex(selector, 2) +
          " → $" +
          hex(value, value > 255 ? 4 : 2),
      );
      article.append(row);
    }
    related("Calls", r?.calls);
    related("Exits", r?.exits);
    related("Returns", r?.returns);
    const isStandard = data.image === "p7";
    // Paired SIN, COS and square-root runs verify the column order at these readers.
    if (pc === data.columns[0]?.reader)
      article.append(
        button("Compare verified decimal column reader", () => {
          trail.push([data.image, pc]);
          open(isStandard ? "trainer" : "p7", isStandard ? 0x05e6 : 0x3dbb);
        }),
      );
    for (const [dest, length, relax, both, count] of data.peers[pc] || []) {
      const other = data.image === "p7" ? "trainer" : "p7";
      article.append(
        button(
          "Compare " +
            (other === "p7" ? "П7" : "trainer") +
            " $" +
            hex(dest) +
            " · " +
            length +
            " instructions" +
            (relax ? " · renamed registers" : "") +
            " · " +
            count +
            " candidates" +
            (both ? " · both traced" : " · partial evidence"),
          () => {
            trail.push([data.image, pc]);
            open(other, dest);
          },
        ),
      );
    }
    if (block && session.value)
      article.append(
        node(
          "p",
          data.sessions[session.value].name +
            " · " +
            (block.hits[session.value] || 0) +
            " visits",
        ),
      );
    if (!r) return;
    for (const [tag, values] of [
      ["Read", r.reads],
      ["Write", r.writes],
    ]) {
      if (!values.length) continue;
      const field = node("div", "");
      field.className = "fw-links";
      field.append(node("b", tag + " · address / mask "));
      for (const [a, mask] of values)
        field.append(
          button(hex(a) + "/" + hex(mask, 2), () => {
            query.value = "RAM " + hex(a);
            filter();
          }),
        );
      article.append(field);
    }
    const selectedSession = data.sessions[session.value];
    if (selectedSession)
      article.append(
        node(
          "p",
          selectedSession.name +
            " · " +
            (r.hits[session.value] || 0) +
            " visits",
        ),
        node("pre", selectedSession.text || selectedSession.result),
      );
    if (r.devices.length)
      article.append(
        node(
          "p",
          "Device / command · " +
            r.devices.map(([d, c]) => d + "/" + c).join(", "),
        ),
      );
    if (r.tables.length)
      related(
        "Table slots",
        r.tables.map(([a]) => a),
      );
    const samplesForSession = r.invocations.filter(
      ([i]) => !selectedSession || i === Number(session.value),
    );
    if (selectedSession && !samplesForSession.length && r.invocations.length)
      article.append(
        node(
          "p",
          "No returning sample for this session. Choose All sessions to see other callers.",
        ),
      );
    if (samplesForSession.length) {
      const samples = node("details", "");
      samples.append(
        node(
          "summary",
          "Returning calls · " + samplesForSession.length + " caller samples",
        ),
      );
      const select = node("select", "");
      select.setAttribute("aria-label", "Recorded caller");
      const info = node("div", "");
      for (const [i, caller] of samplesForSession)
        select.add(
          new Option("$" + hex(caller) + " · " + data.sessions[i].name),
        );
      const display = () => {
        const [
          ,
          caller,
          ret,
          input,
          output,
          device,
          end,
          commands,
          last,
          steps,
          total,
          changes,
        ] = samplesForSession[select.selectedIndex];
        info.replaceChildren(
          "From ",
          goto(caller),
          " via RET ",
          goto(ret),
          " · " + steps + " instructions",
        );
        info.append(node("p", state(input) + " → " + state(output)));
        if (commands)
          info.append(
            node(
              "p",
              "Device " +
                device +
                " → " +
                end +
                " · " +
                commands +
                " commands · last " +
                (last >> 8) +
                "/" +
                (last & 255),
            ),
          );
        info.append(
          node(
            "p",
            "Net changes including nested calls · " +
              changes.length +
              " of " +
              total +
              " bytes",
          ),
        );
        if (total)
          info.append(
            node(
              "pre",
              changes
                .map(([address, before, after]) => {
                  const register =
                    address >= 24 && address < 48
                      ? (address < 32 ? "A" : "B") +
                        hex(address - (address < 32 ? 24 : 32), 1)
                      : "";
                  const name = data.variables[address] || register;
                  return (
                    "$" +
                    hex(address) +
                    "  " +
                    hex(before, 2) +
                    " → " +
                    hex(after, 2) +
                    "  " +
                    name
                  );
                })
                .join("\n"),
            ),
          );
      };
      select.onchange = display;
      display();
      samples.append(select, info);
      article.append(samples);
    }
    const hits = Object.entries(r.hits);
    if (hits.length) {
      const log = node("details", "");
      log.append(
        node(
          "summary",
          "Session hits · " +
            Object.entries(r.phases)
              .map(
                ([k, v]) => ["cold", "contact", "run", "display"][k] + " " + v,
              )
              .join(" · "),
        ),
      );
      for (const [i, n] of hits)
        log.append(node("div", data.sessions[i].name + " × " + n));
      article.append(log);
    }
  }
  function matches(text, q, pc) {
    if (q === "LABELS:OPEN") return data.review.naming?.literal.includes(pc);
    return text.includes(q) || text.replaceAll("_", " ").includes(q);
  }
  function filter() {
    if (!data) return;
    const q = query.value.trim().toUpperCase().replace(/^\$/, "");
    const ram = /^RAM\s+\$?([0-9A-F]{1,4})$/.exec(q);
    const direct = /^[0-9A-F]{4}$/.test(q) ? parseInt(q, 16) : null;
    list.replaceChildren();
    if (scope.value) {
      $(".fw-results").textContent = recovery.filter(list, module.value, q);
      return;
    }
    if (ram && parseInt(ram[1], 16) < 4096)
      list.append(watch(parseInt(ram[1], 16)));
    if (
      direct !== null &&
      direct < 16384 &&
      !data.records[direct] &&
      !data.blocks[direct]
    )
      list.append(goto(direct));
    if (ram && data.ramIndex) {
      const a = parseInt(ram[1], 16);
      list.append(evidence.ram(a, data.aliases[a]?.join(", ")));
    }
    let count = 0;
    for (const [pc, record, index] of items) {
      if (module.value && data.loc[pc][0] !== +module.value) continue;
      if (session.value && !(session.value in record.hits)) continue;
      if (
        ram
          ? !record.reads
              .concat(record.writes)
              .some(([a]) => a === parseInt(ram[1], 16))
          : !matches(index, q, pc)
      )
        continue;
      const b = goto(pc);
      b.title = record.evidence;
      if (!Object.keys(record.hits).length) b.className = "fw-static";
      if (session.value) b.append(" × " + record.hits[session.value]);
      list.append(b);
      count++;
    }
    if (q && !ram) {
      for (const [key, record] of Object.entries(data.blocks)) {
        const pc = +key;
        if (
          !matches(
            (title(pc) + " " + record.evidence + " " + view(pc)).toUpperCase(),
            q,
            pc,
          )
        )
          continue;
        if (module.value && data.loc[pc][0] !== +module.value) continue;
        if (session.value && !(session.value in record.hits)) continue;
        const b = goto(pc);
        if (!Object.keys(record.hits).length) b.className = "fw-static";
        list.append(b);
        count++;
      }
    }
    $(".fw-results").textContent = count + " matches · muted entries untraced";
  }
  async function open(id, pc = 0, recording = "", completed = "", step = null, pair) {
    const request = ++token;
    image.value = id;
    $(".fw-journey").replaceChildren();
    $(".fw-contrasts").replaceChildren();
    $(".fw-interpreter").replaceChildren();
    data = null;
    selected = undefined;
    article.replaceChildren();
    list.replaceChildren();
    map.replaceChildren();
    message.textContent = "Loading source…";
    try {
      const next = (cache[id] ??= await fetchImage(id));
      if (token !== request) return;
      data = next;
      files = Object.keys(data.files);
      lines = Object.values(data.files).map((text) => text.split("\n"));
      $("p a").href =
        "https://github.com/ddanila/iskra-1256/blob/" +
        data.research +
        "/firmware/README.md";
      const host = node("div", "");
      $(".fw-journey").append(host);
      $(".fw-contrasts").replaceChildren(
        algorithms(data, {
          node,
          button,
          show(pc) {
            show(pc);
            article.scrollIntoView({ block: "start" });
          },
          watch,
          hex,
        }),
      );
      openInterpreter = interpreter($(".fw-interpreter"), data, {
        node,
        button,
        hex,
        watch,
        show(pc) {
          show(pc);
          article.scrollIntoView({ block: "start" });
        },
      });
      openRecording = mountJourney(host, data, fetchBytes, {
        node,
        button,
        hex,
        state,
        show,
        title,
        view,
        watch,
        action,
      });
      evidence = evidenceBrowser(data, fetchBytes, {
        node,
        button,
        hex,
        goto,
        replay: openRecording,
        watch,
        view,
      });
      const { entries, unknown } = data.review;
      const summary = $(".fw-summary");
      summary.replaceChildren(
        node(
          "p",
          Object.values(entries).reduce((a, b) => a + b, 0) +
            " entry points · " +
            entries.annotated +
            " annotated · " +
            entries.operation +
            " named by operation · " +
            entries.dispatch +
            " dispatch actions · " +
            entries.unresolved +
            " unresolved · " +
            data.review.contracts +
            " routine contracts",
        ),
      );
      recovery = recoveryView(data, scope, { node, goto, view, hex, title });
      summary.append(recovery.dashboard);
      session.disabled = false;
      const naming = data.review.naming;
      if (naming?.literal.length) {
        const pending = button(
          naming.literal.length + " labels under review",
          () => {
            module.value = "";
            session.value = "";
            scope.value = "";
            session.disabled = false;
            query.value = "labels:open";
            filter();
          },
        );
        pending.title =
          "Show labels that still describe an instruction or address";
        summary.append(pending, " ");
      }
      summary.append("Open questions ");
      for (const key of Object.keys(unknown)) {
        const b = goto(+key);
        b.title = unknown[key];
        summary.append(b);
      }
      items = Object.entries(data.records).map(([key, r]) => [
        +key,
        r,
        [
          title(key),
          ...(data.pages?.[key >> 8] || []),
          r.evidence,
          r.contract,
          ...r.body.map(view),
        ]
          .join(" ")
          .toUpperCase(),
      ]);
      module.replaceChildren(new Option("All modules", ""));
      files.forEach((f, i) => {
        if (i && f.endsWith(".asm")) module.add(new Option(f, String(i)));
      });
      session.replaceChildren(new Option("All sessions", ""));
      data.sessions.forEach((s, i) =>
        session.add(new Option(s.name, String(i))),
      );
      query.value = "";
      message.textContent = "";
      map.append(
        node(
          "p",
          "64 pages · green retained · amber includes reconstruction · red includes holes",
        ),
      );
      for (let p = 0; p < 64; p++) {
        const mask = data.mask.slice(p * 256, p * 256 + 256);
        const b = button(hex(p, 2), () => show(p * 256));
        b.className = mask.includes("0")
          ? "hole"
          : mask.includes("2")
            ? "patch"
            : "retained";
        b.title = data.pages?.[p]?.join(" · ") || files[data.loc[p * 256][0]];
        map.append(b);
      }
      map.append(node("h3", "RAM · page zero"));
      for (const a of Object.keys(data.variables)) map.append(watch(a));
      for (const [addr, names] of Object.entries(data.aliases || {}))
        map.append(evidence.ram(+addr, names.join(", ")));
      filter();
      show(pc, false);
      if (recording) {
        const index = data.paths.findIndex(p => p.name === recording && p.prefix);
        const path = data.paths[index];
        const visit = data.reader.prefixes?.[pc]?.find(([i]) => i === index);
        if (path && step !== null) openRecording(path.name, Number(step), pc, pair);
        else if (path?.prefix.reader === pc) openRecording(path.name, path.prefix.step);
        else if (visit) openRecording(path.name, visit[1]);
      } else if (completed && data.paths.some(p => p.name === completed && !p.prefix)) {
        openRecording(completed, step === null ? undefined : Number(step), pc, pair);
      }
    } catch (e) {
      if (token === request)
        message.replaceChildren(
          e.message,
          button("Retry", () => open(id, pc, recording, completed, step, pair)),
        );
    }
  }
  image.onchange = () => {
    trail.length = 0;
    open(image.value);
  };
  scope.onchange = () => {
    session.value = "";
    session.disabled = !!scope.value;
    query.value = "";
    filter();
    if (data) show(selected, false);
  };
  session.onchange = () => {
    filter();
    if (data) show(selected, false);
  };
  module.onchange = query.oninput = filter;
  const params = new URLSearchParams(location.search);
  const pc = params.get("pc") || "";
  const peer = params.get("compareBounded") || params.get("compare");
  const peerPc = params.get("comparePc") || "";
  open(
    params.get("firmware") === "trainer" ? "trainer" : "p7",
    /^[0-3][a-f0-9]{3}$/i.test(pc) ? parseInt(pc, 16) : 0,
    params.get("bounded"),
    params.get("recording"),
    params.get("step"),
    peer ? {
      name: peer,
      bounded: params.has("compareBounded"),
      pc: /^[0-3][a-f0-9]{3}$/i.test(peerPc) ? parseInt(peerPc, 16) : null,
      step: Number(params.get("compareStep")),
    } : undefined,
  );
}
