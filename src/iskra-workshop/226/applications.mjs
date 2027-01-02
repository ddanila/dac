// © LLM, Danila Sukharev, 2027. Modern teaching implementations.
// STEP and СОФОРД (МПСС 1988 №4), ESO (1989 №1), УНИКС-226
// (1987 №5). Synthetic sectors, local strings only. No host files or shell.
export function diskSession(script) {
  const disk = new Uint8Array(128 * 128),
    directory = new Map(),
    output = [],
    history = [];
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  let cursor = 1,
    backup;
  function entry(name) {
    const slot = directory.get(name);
    if (!slot) throw Error("No file " + name);
    return slot;
  }
  function read(name) {
    const [s, size] = entry(name);
    return dec.decode(disk.slice(128 * s, 128 * s + size));
  }
  function put(name, text) {
    if (!/^[\w.\-]+$/.test(name)) throw Error("Use a flat filename");
    const bytes = enc.encode(text);
    if (bytes.length > 4096 || 128 * cursor + bytes.length > disk.length)
      throw Error("Disk full");
    disk.set(bytes, cursor * 128);
    directory.set(name, [cursor, bytes.length]);
    cursor += Math.max(1, Math.ceil(bytes.length / 128));
  }
  function sector(s) {
    if (!/^\d+$/.test(s) || +s >= 128) throw Error("Sector 0–127");
    return +s * 128;
  }
  for (const raw of script.trim().split("\n")) {
    let text = "";
    if (!raw.trim()) continue;
    for (const [i, stage] of raw.split("|").entries()) {
      const [op, name, ...args] = stage.trim().split(/\s+/);
      switch (op.toLowerCase()) {
        case "write":
          put(name, args.join(" ").replaceAll("\\n", "\n"));
          break;
        case "edit": {
          const [find, replace] = args;
          if (!find || !replace) throw Error("edit file old new");
          put(name, read(name).replaceAll(find, replace));
          break;
        }
        case "save":
          put(name, text);
          text = "";
          break;
        case "cat":
        case "type":
          text = read(name);
          break;
        case "ls":
        case "dir":
          text = [...directory.keys()].sort().join("\n");
          break;
        case "index":
          text = [...directory]
            .map(([n, [s, l]]) => [n, s, l].join(" "))
            .sort()
            .join("\n");
          break;
        case "locate":
          text = String(entry(name)[0]);
          break;
        case "backup":
          backup = new Map(directory);
          break;
        case "restore":
          if (!backup) throw Error("No index backup");
          directory.clear();
          backup.forEach((v, k) => directory.set(k, v));
          break;
        case "rm":
        case "era":
          entry(name);
          directory.delete(name);
          break;
        case "dump":
          text = Array.from(disk.slice(sector(name), sector(name) + 128), (v) =>
            v.toString(16).padStart(2, "0"),
          ).join(" ");
          break;
        case "patch": {
          const start = sector(name);
          if (args.length > 128 || !args.every((v) => /^[a-f0-9]{2}$/i.test(v)))
            throw Error("Hexadecimal bytes only");
          disk.set(
            args.map((v) => parseInt(v, 16)),
            start,
          );
          break;
        }
        case "grep":
          text = text
            .split("\n")
            .filter((s) => s.includes(name))
            .join("\n");
          break;
        case "sort":
          text = text.split("\n").sort().join("\n");
          break;
        case "wc":
          text = String(text ? text.split("\n").length : 0);
          break;
        default:
          throw Error("Unknown command " + op);
      }
      history.push([i, op, name ?? "", directory.size, cursor - 1]);
    }
    if (text) output.push(text);
  }
  return { output, history };
}

// Деталь, МПСС 1989 №3 p.41. Modern miniature parts catalogue and СОФОРД forms.
export function parts(data, query, form) {
  const [header, ...values] = data
    .trim()
    .split("\n")
    .map((row) => row.split(";").map((s) => s.trim()));
  if (
    new Set(header).size !== header.length ||
    !header.every((f) => /^\w+$/.test(f))
  )
    throw Error("Unique field names required");
  const rows = values.map((v) => {
    if (v.length !== header.length) throw Error("Column count");
    return Object.fromEntries(header.map((h, i) => [h, v[i]]));
  });
  const index = new Map();
  for (const row of rows)
    for (const h of header) {
      const key = h + "=" + row[h];
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(row);
    }
  const predicates = query
    .split("&")
    .filter((s) => s.trim())
    .map((s) => {
      const m = /^(\w+)\s*(>=|<=|!=|=|~|<|>)\s*(.+)$/.exec(s.trim());
      if (!m || !header.includes(m[1]))
        throw Error("Use material=steel & mass<100");
      const [, f, op, v] = m;
      return (row) => {
        const a = row[f];
        if (op === "=") return index.get(f + "=" + v)?.has(row);
        if (op === "!=") return a !== v;
        if (op === "~") return a.includes(v);
        if (![+a, +v].every(Number.isFinite))
          throw Error("Expected numeric field");
        return { "<": +a < +v, ">": +a > +v, "<=": +a <= +v, ">=": +a >= +v }[
          op
        ];
      };
    });
  const hits = rows.filter((row) => predicates.every((test) => test(row)));
  const rendered = hits.map((row) =>
    form.replace(/\{(\w+)\}/g, (_, name) => {
      if (!header.includes(name)) throw Error("Unknown field " + name);
      return row[name];
    }),
  );
  return { header, hits: hits.map((r) => header.map((f) => r[f])), rendered };
}

// ПАКТ (1989 №6 p.45) and АРАП (1989 №4 pp.27–29).
// New restricted FORTRAN to BASIC translation. Keep manual I/O visible.
export function translate(text) {
  const labels = new Map(),
    code = [],
    loops = [],
    manual = [];
  for (const raw of text.toUpperCase().split("\n")) {
    if (!raw.trim()) continue;
    const [, label, body] = /^\s*(?:(\d+)\s+)?(.+)$/.exec(raw);
    const s = body.trim();
    if (label) {
      if (labels.has(label)) throw Error("Duplicate label " + label);
      labels.set(label, code.length);
    }
    let m;
    if (
      (m = /^DO\s+(\d+)\s+([A-Z])\s*=\s*([^,]+),([^,]+)(?:,(.+))?$/.exec(s))
    ) {
      loops.push([m[1], m[2]]);
      code.push(
        "FOR " +
          m[2] +
          "=" +
          m[3] +
          " TO " +
          m[4] +
          (m[5] ? " STEP " + m[5] : ""),
      );
    } else if (s === "CONTINUE" && label && loops.at(-1)?.[0] === label) {
      do {
        code.push("NEXT " + loops.pop()[1]);
      } while (loops.at(-1)?.[0] === label);
    } else if ((m = /^GO\s*TO\s+(\d+)$/.exec(s))) code.push("GOTO @" + m[1]);
    else if (/^[A-Z]\d?\s*=/.test(s))
      code.push("LET " + s.replaceAll("**", "^"));
    else if (["STOP", "END", "RETURN"].includes(s)) code.push(s);
    else {
      manual.push(s);
      code.push("REM MANUAL " + s);
    }
  }
  if (loops.length) throw Error("Missing CONTINUE " + loops.at(-1)[0]);
  const dead = new Set();
  code.forEach((s, i) => {
    if (s.startsWith("GOTO @")) {
      const j = labels.get(s.slice(6));
      if (j === undefined) throw Error("Missing target " + s);
      if (j === i + 1) dead.add(i);
    }
  });
  function emit(skip) {
    let n = 10;
    const numbers = code.map((_, i) => {
      const a = n;
      if (!skip.has(i)) n += 10;
      return a;
    });
    return code.flatMap((s, i) =>
      skip.has(i)
        ? []
        : [
            numbers[i] +
              " " +
              s.replace(
                /^GOTO @(\d+)$/,
                (_, k) => "GOTO " + numbers[labels.get(k)],
              ),
          ],
    );
  }
  return { listing: emit(new Set()), optimized: emit(dead), manual };
}
