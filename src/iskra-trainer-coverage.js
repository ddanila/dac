const hex = (n, width = 4) =>
  Number(n).toString(16).padStart(width, "0").toUpperCase();
const count = (n) => n.toLocaleString("en-US");
const number = (s) => parseInt(s, 16);

export function mountCoverage(host, data) {
  const { summary, roles, comparison, runs, branches, selectors, witness } =
    data;
  const overall = summary.all;
  host.innerHTML = `
 <p>П10 and П9 share one 16 KiB ROM. The map shows fast-core observations, including rejected inputs and keyboard commands. Untouched bytes may be instructions or data.</p>
 <div class="tc-controls"><label>Workloads <select aria-label="Coverage workloads"></select></label>
 <label>ROM offset <input aria-label="Trainer ROM offset" maxlength="4" size="5" value="3A9D"></label>
 <button type="button" class="action">Next gap</button></div>
 <p class="tc-summary"></p>
 <div class="tc-grid">
 <div><p>Choose a page. Brighter pages have more observed bytes.</p><div class="tc-pages"></div>
 <p class="tc-page"></p><div class="tc-bytes"></div>
 <p class="tc-key"><span>Instruction</span><span>Operand</span><span>Table</span><span>Unseen</span></p></div>
 <div><p class="tc-location"></p><div class="tc-links"></div>
 <label>Recorded program <select aria-label="Coverage program"></select></label>
 <p class="tc-note"></p><pre></pre><div class="tc-output"></div></div></div>
 <h3>Independent circuit replay</h3>
 <p>${comparison.matched} of ${comparison.total} sessions matched. Both engines sample carry after XORI $80. <a href="#w2">Compare the power traces</a> or inspect a recorded session below.</p>
 <div class="tc-cases"></div>
 <p>${overall.entryCount - overall.missingEntries.length} of ${overall.entryCount} known entries were visited. The denominator grows as we discover new targets.</p>
 <div class="tc-missing">Unvisited entries </div>
 <p><a href="https://github.com/ddanila/iskra-1256/blob/main/docs/trainer-coverage.md" target="_blank" rel="noopener">Language reference and test methods ↗</a></p>`;
  const $ = (s) => host.querySelector(s);
  const work = $(".tc-controls select"),
    offset = $("input"),
    pick = $(".tc-grid select");
  const label = {
    all: "All sessions",
    a: "ALGOL 60",
    f: "FORTRAN IV",
    cold: "Cold start and commands",
    baseline: "Original 37 sessions",
    diagnostics: "Expected diagnostics",
    success: "Numerical checks",
    expanded: "8 KiB",
    double: "D-RUN · twelve digits",
  };
  for (const [id, title] of Object.entries(label))
    if (roles[id]) work.add(new Option(title, id));
  const button = (text, action) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.onclick = action;
    return b;
  };
  runs.forEach((r, i) => pick.add(new Option(r.id, i)));
  function sample(i) {
    const run = runs[i];
    pick.value = i ?? "";
    const pre = $("pre"),
      out = $(".tc-output");
    pre.hidden = !run;
    out.replaceChildren();
    $(".tc-note").textContent = run
      ? label[run.lang] +
        " · " +
        run.ram +
        " KiB · " +
        count(run.retired) +
        " instructions"
      : "No recorded access in the combined corpus.";
    if (!run) return;
    pre.textContent = [
      run.source,
      run.keys,
      run.error
        ? "First error " + run.error
        : run.expected.length
          ? "Expected " + run.expected.join(", ")
          : run.marker,
      run.paper ? "Printer " + run.paper : "",
    ]
      .filter(Boolean)
      .join("\n");
    const diff = comparison.differences.find((x) => x.id === run.id);
    if (diff) {
      const result = document.createElement("pre");
      result.textContent = [
        "Fast core · " + diff.reference.steps,
        diff.reference.text,
        "Circuit · " + diff.edge.steps,
        diff.edge.text,
      ].join("\n");
      out.append(result);
    }
  }
  pick.onchange = () => sample(+pick.value);
  const pages = $(".tc-pages"),
    bytes = $(".tc-bytes");
  function show(pc) {
    const map = roles[work.value],
      page = pc >> 8,
      role = Number(map[pc]);
    offset.value = hex(pc);
    const v = summary[work.value];
    $(".tc-summary").textContent =
      count(v.pc) +
      " instructions · " +
      count(v.operand) +
      " operands · " +
      count(v.read) +
      " table bytes · " +
      count(v.unknown) +
      " unseen · " +
      v.both +
      " of " +
      v.conditional +
      " visited branches reached both destinations · " +
      v.selectors +
      " dispatch selections";
    pages.replaceChildren();
    for (let p = 0; p < 64; p++) {
      const n = map.slice(p * 256, p * 256 + 256).replaceAll("0", "").length;
      const b = button(hex(p, 2), () => show(p * 256));
      b.title = n + " of 256 bytes observed";
      b.style.backgroundColor = "rgba(178,215,140," + n / 512 + ")";
      b.setAttribute("aria-pressed", p === page);
      pages.append(b);
    }
    $(".tc-page").textContent = "Page $" + hex(page, 2) + " · select a byte";
    bytes.replaceChildren();
    for (let n = page * 256; n < (page + 1) * 256; n++) {
      const b = button("", () => show(n));
      b.title = "$" + hex(n);
      b.setAttribute("aria-label", b.title);
      b.dataset.role = map[n];
      b.setAttribute("aria-pressed", n === pc);
      bytes.append(b);
    }
    const name = [
      "Unseen",
      "Instruction",
      "Operand",
      "Code and operand",
      "Table",
      "Code and table",
      "Operand and table",
      "Multiple roles",
    ][role];
    $(".tc-location").textContent =
      "$" +
      hex(pc) +
      " · " +
      name +
      " · " +
      ["a", "f", "cold"]
        .filter((k) => roles[k][pc] !== "0")
        .map((k) => label[k])
        .join(" / ");
    const links = $(".tc-links");
    const a = document.createElement("a");
    a.href = "?mode=trainer&firmware=trainer&pc=" + hex(pc) + "#machine-code";
    a.textContent = "Open firmware at $" + hex(pc) + " ↗";
    links.replaceChildren(a);
    const p = document.createElement("p");
    p.textContent = "Examples across all workloads";
    links.append(p);
    for (const [dest, id] of Object.entries(branches[pc] || {}))
      links.append(button("→ $" + hex(dest), () => sample(id)));
    for (const [index, slot, id] of selectors[pc] || [])
      links.append(
        button("$" + hex(index, 2) + " → $" + hex(slot), () => sample(id)),
      );
    sample(witness[pc]);
  }
  for (const pc of overall.missingEntries)
    $(".tc-missing").append(button("$" + hex(pc), () => show(pc)));
  for (const diff of comparison.differences)
    $(".tc-cases").append(
      button(diff.id, () => {
        show(0x3a9d);
        sample(runs.findIndex((r) => r.id === diff.id));
        pick.focus();
      }),
    );
  if (!comparison.differences.length)
    $(".tc-cases").append(button("f-negative-zero-base", () => {
      show(0x3a9d);
      sample(runs.findIndex((r) => r.id === "f-negative-zero-base"));
    }));
  let current = () =>
    /^[0-3]?[0-9a-f]{1,3}$/i.test(offset.value) ? number(offset.value) : 0;
  work.onchange = offset.onchange = () => show(current());
  $(".tc-controls button").onclick = () => {
    const map = roles[work.value],
      pc = current();
    const next = map.indexOf("0", pc + 1);
    if (map.includes("0")) show(next < 0 ? map.indexOf("0") : next);
  };
  const initialOffset = new URLSearchParams(location.search).get("coverage");
  show(/^[0-3][a-f0-9]{3}$/i.test(initialOffset || "") ? number(initialOffset) : 0x3a9d);
}

export function mountPowers(host, { powers, cases, boots, library }) {
  host.innerHTML = `
    <h3>Why does FORTRAN print zero for 0**(−1)?</h3>
    <p>Both models take BW2 at $3A9D to $3AAE. The sign of the exponent sets carry after XORI $80. For integer operands the FORTRAN routine then clears the digits. ALGOL follows a different path. The manual leaves W2 unspecified here and the original board timing remains unverified.</p>
    <p>${count(powers.same)} of ${count(powers.total)} power tests and ${library.same} of ${library.total} software sessions matched · ${powers.visible} different outputs · ${powers.timing} different instruction counts · ${boots} startup and Reset checks</p>
    <label>Recorded expression <select aria-label="Recorded expression"></select></label>
    <p class="w2-note"></p>
    <p class="w2-diagnostic"></p>
    <p>Each row shows the state after the instruction. B3 holds the exponent sign here. RAM $38 distinguishes FORTRAN from ALGOL, $3D stores the result mode and bit 4 of $44 selects the real arithmetic path.</p>
    <div class="tc-grid"></div>
    <details><summary>Source and competing flag rules</summary>
      <div class="tc-grid"><pre></pre><pre></pre></div>
      <h4>Previous fast core · clear W2</h4>
      <p>This rule changed ${powers.legacyDifferences} recorded outputs. Compare its branch and result for the selected expression.</p>
      <div class="w2-legacy tc-grid"></div>
      <p>For a short FORTRAN test, enter PROGRAM, A=0**(-1) and END on separate lines. Both engines stop normally. WRITE in the longer example makes the zero visible.</p>
      <p>We compared 441 integer powers with FORTRAN 77 integer division as a guide to this earlier dialect. Clearing W2 agrees in ${powers.f[0]} cases. Sampling carry agrees in ${powers.f[1]}. It misses exactly the negative powers of −1, 0 and 1. For undefined powers we counted any diagnostic as agreement.</p>
    </details>
    <p><a href="?mode=trainer&firmware=trainer&pc=3A9D#machine-code">Inspect BW2 at $3A9D ↗</a> · <a href="https://github.com/ddanila/iskra-1256/blob/main/docs/w2.md">Read the circuit study ↗</a></p>`;
  const select = host.querySelector("select");
  for (const r of cases)
    select.add(
      new Option(
        (r.lang === "f" ? "FORTRAN" : "ALGOL") +
          " · " +
          r.expr +
          " · " +
          r.mode,
        r.id,
      ),
    );
  const grid = host.querySelector(".tc-grid");
  const rules = [
    "Clear",
    "Carry",
    "Hold",
    "Inverted carry",
    "Edge latch",
    "Unknown",
  ];
  function draw() {
    const row = cases[select.selectedIndex];
    const ref = row.reference === "domain" ? "Domain error" : row.reference;
    host.querySelector(".w2-note").textContent =
      ref == null
        ? "Additional probe outside the integer grid"
        : "Language comparison · " + ref;
    const diagnostic = host.querySelector(".w2-diagnostic");
    diagnostic.replaceChildren();
    const read = row.fast.trace.find((v) => v.split(" ")[2] === "0059");
    if (read && row.fast.out.includes("ERROR")) {
      const value = read.split(" ")[4].toUpperCase();
      const link = document.createElement("a");
      link.href = "?mode=trainer&firmware=trainer&pc=0059#machine-code";
      link.textContent = "TABLE at $0059";
      const formatter = document.createElement("a");
      formatter.href = "?mode=trainer&firmware=trainer&pc=0D4B#machine-code";
      formatter.textContent = "The formatter at $0D4B";
      const code = parseInt(value, 16).toString(8).padStart(4, "0");
      diagnostic.append(link, " reads $" + value + ". ", formatter, " completes the octal code " + code + ". ");
      if (row.fast.trace.some((v) => v.includes(" 0810 0842 ")))
        diagnostic.append("Adding $70 to the packed digit produced a carry at $080E.");
    }
    grid.replaceChildren();
    const legacy = host.querySelector(".w2-legacy");
    legacy.replaceChildren();
    if (!row.legacy) legacy.textContent = "No logical W2 read on this path.";
    for (const [label, side] of [
      ["Fast core", row.fast],
      ["Circuit", row.edge],
      ["Previous rule", row.legacy],
    ]) {
      if (!side) continue;
      const col = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = label + " · " + count(side.steps) + " instructions";
      const pre = document.createElement("pre");
      const lines = [side.out, ""];
      if (side.uses.length) {
        const [, , , a, b, , low, high, w1, w2, next] = side.uses[0].split(" ");
        lines.push(
          `A=$${a}   XORI $${b}`,
          `W1=${w1 - 1}   W2=${w2 - 1}   BW2 → $${next.toUpperCase()}`,
        );
        if (side.clocks.length) {
          const [, sample, latch] = side.clocks[0].split(" ");
          lines.push(
            `C4_n=${low - 1}   C8_n=${high - 1}`,
            `Sample tick ${sample} → latch ${latch}`,
          );
        }
      } else lines.push("This path bypasses the W2 test.");
      if (side.trace.length) {
        lines.push("", "PC    ACC W1 W2   B3  38  3D  44");
        for (const event of side.trace) {
          const [, , pc, , acc, lo, hi, ...cells] = event.split(" ");
          lines.push(
            `${pc}   ${acc}  ${lo - 1}  ${hi - 1}   ${cells.join("  ")}`.toUpperCase(),
          );
        }
      }
      pre.textContent = lines.join("\n");
      col.append(title, pre);
      (side === row.legacy ? legacy : grid).append(col);
    }
    const [source, results] = host
      .querySelector("details")
      .querySelectorAll("pre");
    source.textContent = row.source + "$$" + row.commands;
    results.textContent = row.rules
      ? row.rules
          .map((v, i) => rules[i] + " · " + v.split("\n").at(-1).trim())
          .join("\n")
      : "No rule consumed";
  }
  select.onchange = draw;
  draw();
}
