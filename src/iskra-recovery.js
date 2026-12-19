// The firmware browser has a fixed corpus of recorded sessions. The trainer
// report adds workload witnesses without changing those session indices.
export function recoveryView(data, select, { node, goto, view, hex, title }) {
  const profile = data.coverage;
  const extended = profile?.recovery;
  const unknown = data.regions.filter(([, , kind]) => kind === "unknown");
  const groups = new Map();
  function add(id, label, pcs) {
    groups.set(id, pcs);
    select.add(new Option(label + " · " + pcs.length, id));
  }
  select.replaceChildren(new Option("Baseline routines", ""));
  add("all-code", "All instructions", Object.keys(data.reader.lines).map(Number));
  add("conditions", "Conditional branches", Object.keys(data.reader.lines).map(Number)
    .filter(pc => data.reader.lines[pc].taken !== undefined));
  add("roles", "Algorithm comparisons", Object.keys(data.reader.links).map(Number));
  if (extended) {
    add("entries", "Additional trainer entries", extended.entries);
    add("instructions", "Recovered instructions", extended.instructions);
    add("tables", "Recovered table bytes", extended.tables);
    add("expanded", "Extended instruction coverage",
      Array.from(profile.roles.all, (role, i) => role === "1" ? i : -1).filter(i => i >= 0));
  }
  add("unknown", "Unclassified ranges", unknown.map(([pc]) => pc));
  add("overlaps", "Overlapping targets", extended?.overlaps || [0x23cd]);
  add("open", "Unresolved targets", Object.keys(data.review.unknown).map(Number));
  const unknownCount = unknown.reduce((n, [a,b]) => n + b - a + 1, 0);
  const dashboard = node("p", unknownCount.toLocaleString("en-US") + " unclassified bytes across " + unknown.length + " ranges");
  if (extended) {
    const { baseline, all } = profile.summary;
    dashboard.append(" · " + baseline.pc.toLocaleString("en-US") + " baseline instruction starts → " +
      all.pc.toLocaleString("en-US") + " in " + profile.runs.length + " runs · " +
      extended.entries.length + " additional entries");
  }
  function filter(list, module, q) {
    const pcs = groups.get(select.value);
    const match = q.replaceAll("_", " ");
    let count = 0;
    for (const pc of pcs) {
      if (module && data.loc[pc][0] !== +module) continue;
      const run = profile?.runs[profile.witness[pc]];
      const text = (title(pc) + " " + view(pc) + " " + (run?.id || "")).toUpperCase();
      if (match && !text.replaceAll("_", " ").includes(match)) continue;
      if (++count > 300) continue;
      const b = goto(pc);
      if (!data.names[pc]) b.append(" " + view(pc).split(";")[0].trim());
      b.title = run?.id || view(pc);
      list.append(b);
    }
    return count + " matches" + (count > 300 ? " · first 300 shown, narrow by module or address" : "");
  }
  function show(article, pc, related) {
    if (!extended) return;
    const run = profile.runs[profile.witness[pc]];
    if (!run) return;
    const role = {1:"instruction",2:"operand",4:"table byte"}[profile.roles.all[pc]];
    const p = node("p", "Extended corpus · " + role + " · ");
    const a = node("a",run.id + " ↗");
    a.href = "?mode=trainer&coverage=" + hex(pc) + "#trainer-coverage";
    p.append(a," · " + run.ram + " KiB");
    article.append(p);
    related("Extended incoming", extended.incoming[pc]);
    related("Extended readers", extended.readers[pc]);
    if (run.source || run.keys) {
      const detail = node("details","");
      detail.append(node("summary","Recorded program and keys"),node("pre",[run.source,run.keys].filter(Boolean).join("\n")));
      article.append(detail);
    }
  }
  return { dashboard, filter, show };
}
