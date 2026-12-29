export function profiler(el, go) {
  let baseline, last;
  const total = (rows) => rows.reduce((a, r) => a + r.ticks, 0);
  el("pin").onclick = () => {
    baseline = last;
    show(last);
  };
  function show(rows) {
    last = rows;
    const lines = new Map(),
      procedures = new Map();
    for (const r of rows) {
      const segment = r.segment ? r.segment + " · " : "";
      const key = segment + r.file + ":" + r.line;
      for (const [map, id] of [
        [lines, key],
        [procedures, segment + r.procedure],
      ]) {
        const row = map.get(id) || { name: id, ticks: 0, inclusive: 0, loc: r };
        row.ticks += r.ticks;
        row.inclusive += r.inclusive;
        map.set(id, row);
      }
    }
    const box = el("costs");
    const now = total(rows);
    box.replaceChildren();
    if (baseline)
      box.append(
        "Change from pinned run " +
          ((now - total(baseline)) / 10).toFixed(1) +
          " µs",
      );
    for (const [title, group] of [
      ["Procedure", procedures],
      ["Source line", lines],
    ]) {
      const heading = document.createElement("h4");
      heading.textContent = title + " · self / inclusive µs";
      box.append(heading);
      for (const r of [...group.values()].sort((a, b) => b.ticks - a.ticks)) {
        const button = document.createElement("button");
        button.style.cssText =
          "display:block;text-align:left;width:100%;overflow-wrap:anywhere";
        button.style.backgroundImage =
          "linear-gradient(90deg,rgba(225,144,36,.32) " +
          (100 * r.ticks) / Math.max(1, now) +
          "%, transparent 0)";
        button.textContent =
          r.name +
          " · " +
          (r.ticks / 10).toFixed(1) +
          " / " +
          (r.inclusive / 10).toFixed(1);
        button.onclick = () => go(r.loc);
        button.disabled = !r.loc.line;
        box.append(button);
      }
    }
  }
  return show;
}
