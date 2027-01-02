// © LLM, Danila Sukharev, 2027. New classroom exercises based on reports.
// The model syntax and all input records are modern. See docs/workshop.md.
import { expression } from "./languages.mjs";
import { drawing } from "../mpss.mjs";

// В. Горбунов, ИНФО 1990 №4. Alternatives, relative positions and masks.
export function compare(
  model,
  answer,
  minimum = 1,
  reference = "",
  factor = 1,
) {
  const words = answer.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  if (
    answer.length > 255 ||
    model.length > 512 ||
    !(minimum > 0 && minimum <= 1) ||
    !(factor > 0)
  )
    throw Error("Check lengths (255 / 512) and threshold (0–1)");
  const used = new Set();
  const attempts = [];
  // || restores the input. | carries the already consumed words forward.
  for (const item of model.split(/(\|\|?)/)) {
    if (item === "||") {
      used.clear();
      continue;
    }
    if (item === "|") continue;
    const pattern = item.trim(),
      tokens = pattern.toLowerCase().split(/\s+/);
    const mask = (s, w) =>
      s
        .split("/")
        .some((part) =>
          part.endsWith("*")
            ? w.startsWith(part.slice(0, -1))
            : part.length === w.length &&
              [...part].every((c, i) => c === "?" || c === w[i]),
        );
    let pos = -1,
      mode = ">";
    const matched = [],
      missed = [],
      forbidden = [];
    for (const token of tokens) {
      if (["+", ">", "=", ":", "&"].includes(token)) {
        mode = token;
        continue;
      }
      if (token.startsWith("!")) {
        if (words.some((w) => mask(token.slice(1), w))) forbidden.push(token);
        continue;
      }
      const index = words.findIndex(
        (w, i) =>
          !used.has(i) &&
          (mode === "&" ||
            pos < 0 ||
            (mode === "="
              ? Math.abs(i - pos) === 1
              : mode === "+"
                ? i === pos + 1
                : i > pos)) &&
          mask(token, w),
      );
      if (index < 0) missed.push(token);
      else {
        pos = index;
        used.add(index);
        matched.push([index + 1, words[index]]);
      }
      mode = ">";
    }
    if (!pattern || (!matched.length && !missed.length) || mode !== ">")
      throw Error("Incomplete model");
    const score =
      Math.max(0, matched.length - forbidden.length) /
      (matched.length + missed.length);
    const masked = words
      .map((w, i) => (used.has(i) ? "X".repeat(w.length) : w))
      .join(" ");
    const extra = words.length - matched.length;
    const excessive =
      Boolean(reference) && answer.length > reference.length * score * factor;
    attempts.push({
      pattern,
      matched,
      missed,
      forbidden,
      extra,
      score,
      masked,
      excessive,
    });
    if (score >= minimum) break;
  }
  return (
    attempts.find((t) => t.score >= minimum) ??
    attempts.sort((a, b) => b.score - a.score)[0]
  );
}

// ИНПО-86, ИНФО 1991 №3. Editable semicolon records, numeric formulas,
// disjunction of conjunctions, projection, ordered keys and statistics.
export function records(
  text,
  formula = "",
  filter = "",
  order = "",
  projection = "",
) {
  const [header, ...data] = text
    .trim()
    .split(/\r?\n/)
    .map((s) => s.split(";").map((v) => v.trim()));
  const fields = header.map((s) => s.replace(/#$/, ""));
  if (
    new Set(fields).size !== fields.length ||
    fields.some((s) => !/^\p{L}[\p{L}\d]*$/u.test(s))
  )
    throw Error("Unique field names required");
  const parse = (name, v) => {
    const i = fields.indexOf(name);
    if (i < 0) throw Error("Unknown field " + name);
    if (!header[i].endsWith("#")) return v;
    if (!v || !Number.isFinite(+v)) throw Error("Number required · " + name);
    return +v;
  };
  let rows = data.map((values) => {
    if (values.length !== fields.length) throw Error("Column count");
    return Object.fromEntries(fields.map((f, i) => [f, parse(f, values[i])]));
  });
  for (const assignment of formula.split(";").filter(Boolean)) {
    const [name, calc] = assignment.split("=").map((v) => v.trim());
    if (!/^[A-Z]+$/.test(name) || fields.includes(name) || !calc)
      throw Error("Use AREA=W*H");
    rows.forEach((row) => (row[name] = expression(calc, row)));
    fields.push(name);
    header.push(name + "#");
  }
  const compare = (a, b) =>
    typeof a === "number" ? a - b : a.localeCompare(b, "ru");
  if (filter.trim()) {
    const groups = filter.split("|").map((g) =>
      g.split("&").map((c) => {
        const m = /^\s*([\p{L}\d]+)\s*(>=|<=|!=|=|<|>)\s*(.+)$/u.exec(c);
        if (!m) throw Error("Use W>=3 & H<5");
        const [, f, op, v] = m,
          expected = parse(f, v.trim());
        return (row) => {
          const d = compare(row[f], expected);
          return {
            "=": d === 0,
            "!=": d !== 0,
            ">": d > 0,
            "<": d < 0,
            ">=": d >= 0,
            "<=": d <= 0,
          }[op];
        };
      }),
    );
    rows = rows.filter((row) => groups.some((g) => g.every((fn) => fn(row))));
  }
  const names = (s) =>
    s
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  const columns = projection.trim() ? names(projection) : fields,
    sort = names(order);
  for (const key of [...columns, ...sort.map((k) => k.replace(/^-/, ""))])
    if (!fields.includes(key)) throw Error("Unknown field " + key);
  rows.sort((a, b) => {
    for (const key of sort) {
      const f = key.replace(/^-/, ""),
        d = compare(a[f], b[f]);
      if (d) return key === f ? d : -d;
    }
    return 0;
  });
  const stats = {};
  for (const f of columns)
    if (rows.length && typeof rows[0][f] === "number") {
      const sum = rows.reduce((n, r) => n + r[f], 0);
      stats[f] = {
        sum,
        mean: sum / rows.length,
        rms: Math.sqrt(rows.reduce((n, r) => n + r[f] ** 2, 0) / rows.length),
      };
    }
  return { columns, rows: rows.map((r) => columns.map((f) => r[f])), stats };
}

// КАСМОН, ИНФО 1987 №1. Synthetic two-button terminals. No medical data.
export function poll(sessions) {
  const totals = [],
    tokens = new Set();
  let width = 0;
  for (const line of sessions.trim().split(/\n/)) {
    const [id, votes, ...rest] = line.trim().split(/\s+/);
    if (
      tokens.has(id) ||
      !votes ||
      rest.length ||
      !/^[01-]{1,67}$/.test(votes) ||
      tokens.size >= 20
    )
      throw Error("Use up to 20 unique tokens, then 1–67 buttons (0, 1 or -)");
    if (width && width !== votes.length)
      throw Error("Different ballot lengths");
    width = votes.length;
    tokens.add(id);
    [...votes].forEach((v, i) => {
      totals[i] ??= [i + 1, 0, 0, 0];
      totals[i][v === "-" ? 3 : 1 + Number(v)]++;
    });
  }
  return totals;
}

// С. А. Михайлов, МПСС 1988 №4. Modern text layout and generic pen exchange.
export function sheet(format, kind, first, id, body) {
  const d = drawing(format, kind, first);
  const labels = [[d.left + 68, d.top + 9, id]];
  const start = kind === "spec" ? (first ? 21 : 11) : 14;
  if (id.length > 22) throw Error("Drawing ID too long");
  if (body)
    body
      .trimEnd()
      .split("\n")
      .forEach((row, i) => {
        const y = start + i * 10;
        if (y >= d.top) throw Error("Start a new sheet at row " + (i + 1));
        const stops =
          kind === "spec"
            ? [20, 30, 45, 65, d.width - 40, d.width - 25, d.width - 5]
            : [20, d.width - 5];
        row.split(";").forEach((s, j) => {
          if (
            j >= stops.length - 1 ||
            s.length * 2.5 > stops[j + 1] - stops[j] - 2
          )
            throw Error("Text outside column · row " + (i + 1));
          labels.push([stops[j] + 1, y, s]);
        });
      });
  const commands = [
    "ZERO",
    ...d.lines.flatMap(([x, y, u, v]) => [
      "OFF",
      "LINE " + x + " " + y,
      "ON",
      "LINE " + u + " " + v,
      "WAIT",
    ]),
    "OFF",
    ...labels.map(
      ([x, y, s]) => "TEXT " + x + " " + y + " " + JSON.stringify(s),
    ),
  ];
  return { ...d, labels, commands };
}

// New puzzles inspired by the Ukhta school report, ИНФО 1986 №3.
// Dimensionless two-axis flight. Symplectic Euler, one burn per second.
export function flight(burns, dock = false) {
  let x = 0,
    y = -100,
    u = 1,
    v = 0;
  const path = [],
    rows = [];
  if (burns.length > 600) throw Error("At most 600 burns");
  for (const [a, b] of burns) {
    if (![a, b].every(Number.isFinite))
      throw Error("Expected horizontal and vertical thrust");
    u += a;
    v += b;
    for (let j = 0; j < 20; j++) {
      const r = Math.hypot(x, y),
        g = 100 / r ** 3;
      u -= (x * g) / 20;
      v -= (y * g) / 20;
      const xx = x + u / 20,
        yy = y + v / 20;
      path.push([x, y, xx, yy]);
      x = xx;
      y = yy;
      if (Math.hypot(x, y) <= 60)
        return { path, rows, status: "Surface contact" };
    }
    const t = (rows.length + 1) / 100 + 0.05,
      X = 100 * Math.sin(t),
      Y = -100 * Math.cos(t);
    const distance = Math.hypot(X - x, Y - y),
      speed = Math.hypot(u - Math.cos(t), v - Math.sin(t));
    rows.push([rows.length + 1, x, y, u, v, distance, speed]);
    if (dock && distance < 0.5 && speed < 0.1)
      return { path, rows, status: "Docked" };
  }
  return {
    path,
    rows,
    status: dock
      ? "Rendezvous pending"
      : u * u + v * v < 200 / Math.hypot(x, y)
        ? "Bound orbit"
        : "Escape",
  };
}
export function queens(moves) {
  const board = Array.from({ length: 8 }, () => Array(8).fill("·"));
  const placed = [];
  for (const s of moves.toLowerCase().trim().split(/\s+/).filter(Boolean)) {
    if (!/^[a-h][1-8]$/.test(s)) throw Error("Use a1 through h8");
    const x = s.charCodeAt(0) - 97,
      y = 8 - Number(s[1]);
    if (board[y][x] !== "·") throw Error("Attacked square " + s);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++)
        if (i === y || j === x || Math.abs(i - y) === Math.abs(j - x))
          board[i][j] = "×";
    board[y][x] = "♛";
    placed.push(s);
  }
  return { board, won: placed.length === 8 };
}
export function ticket(value) {
  if (!/^\d{6}$/.test(value)) throw Error("Six digits required");
  const sum = (s) => [...s].reduce((a, c) => a + Number(c), 0);
  const halves = (s) => [sum(s.slice(0, 3)), sum(s.slice(3))];
  const [left, right] = halves(value);
  let next;
  for (let n = 1; n <= 1000000; n++) {
    next = String((+value + n) % 1000000).padStart(6, "0");
    const [a, b] = halves(next);
    if (a === b) break;
  }
  return { left, right, lucky: left === right, next };
}
