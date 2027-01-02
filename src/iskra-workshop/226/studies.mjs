// © LLM, Danila Sukharev, 2027. See magazines.md and studies.md.
// Adapted PLOT macros from Ю. Л. Кетков, МПСС 1988 №1 pp. 25–27.
// Object store, rotation, text metrics and preview coordinates are modern.
export function graphics(text) {
  let x = 0,
    y = 0,
    size = 1,
    dx = 2,
    dy = 0;
  const objects = new Map(),
    lines = [],
    labels = [];
  let active = null,
    ink = false;
  const push = (line) => {
    if (lines.length > 5000) throw Error("Stroke limit");
    lines.push(line);
  };
  for (const raw of text.trim().split(/\n/)) {
    let s = raw.trim(),
      m;
    if (!s) continue;
    if ((m = /^OPEN (\w+)$/i.exec(s))) {
      if (active) throw Error("Nested object");
      active = m[1];
      objects.set(active, []);
      x = y = 0;
      continue;
    }
    if (/^CLOSE$/i.test(s)) {
      active = null;
      continue;
    }
    if ((m = /^COPY (\w+) (.+)$/i.exec(s))) {
      const [a, b, k, r] = m[2].split(/\s+/).map(Number),
        obj = objects.get(m[1]);
      if (!obj || !Number.isFinite(a + b + k + r) || active)
        throw Error("COPY name x y scale degrees");
      const c = k * Math.cos((r * Math.PI) / 180),
        d = k * Math.sin((r * Math.PI) / 180);
      const pos = (u, v) => [a + u * c - v * d, -b - u * d - v * c];
      for (const [u, v, w, z] of obj) push([...pos(u, v), ...pos(w, z)]);
      continue;
    }
    // Кетков p. 25. PRINT on devices 10 and 14 shares the direction codes.
    if ((m = /^PRINT\s*\/\s*(10|14)\s+HEX\s*\(([0-9A-F]{2})\)(.*)$/i.exec(s))) {
      const op = parseInt(m[2], 16);
      if (op === 6 || op === 7) {
        ink = op === 6;
        continue;
      }
      if (op === 1) {
        x = y = 0;
        continue;
      }
      if (op === 13) {
        lines.length = 0;
        labels.length = 0;
        x = y = 0;
        continue;
      }
      const direction = {
        2: [-1, -1],
        3: [1, -1],
        4: [-1, 1],
        5: [1, 1],
        8: [-1, 0],
        9: [1, 0],
        10: [0, -1],
        12: [0, 1],
      }[op];
      if (!direction) throw Error("Unknown direction");
      const v = m[3].split(",").slice(1).map(Number);
      if (
        v.length !== direction.filter(Boolean).length ||
        !v.every((n) => Number.isInteger(n) && n >= 0)
      )
        throw Error("Check displacement");
      const [a, b] = direction.map((k) => (k ? k * v.shift() : 0));
      s = "PLOT <" + a + "," + b + "," + (ink ? "D" : "U") + ">";
    }
    if (!/^PLOT /i.test(s)) throw Error(s);
    s = s.slice(5).trim();
    while (s) {
      m = /^<([^,>]*),([^,>]*),("[^"]*"|[a-z]?)>\s*(?:,\s*|$)/i.exec(s);
      if (!m) throw Error("Expected <x,y,mode> · " + s.slice(0, 40));
      s = s.slice(m[0].length);
      const a = Number(m[1]),
        b = Number(m[2]),
        mode = m[3].toUpperCase();
      if (mode === "R" || m[1] === "R") {
        x = y = 0;
        continue;
      }
      if (!Number.isFinite(a + b)) throw Error("Numeric coordinates required");
      if (mode === "S") {
        dx = a;
        dy = b;
        continue;
      }
      if (mode === "C") {
        if (a < 1 || a > 50) throw Error("Scale 1–50");
        size = a;
        continue;
      }
      if (mode.startsWith('"')) {
        if (active) throw Error("Text belongs on the output sheet");
        const chars = [...m[3].slice(1, -1)];
        x += a;
        y += b;
        for (const char of chars) {
          labels.push([x, -y, char, 7 * size]);
          x += 5 * size + dx;
          y += dy;
        }
        continue;
      }
      if (mode === "D") {
        if (active) objects.get(active).push([x, y, x + a, y + b]);
        else push([x, -y, x + a, -y - b]);
      } else if (!["", "U"].includes(mode)) throw Error("Unknown macro");
      x += a;
      y += b;
    }
  }
  if (active) throw Error("Missing CLOSE");
  return { lines, labels };
}

// В. Е. Кацман and А. В. Саталкин, МПСС 1988 №6 p. 34.
// Dot population follows the paper. Threshold ordering and image are new.
export function halftone(n, levels) {
  if (![2, 3].includes(n)) throw Error("Choose 2 or 3");
  const pattern = n === 2 ? [0, 2, 3, 1] : [0, 7, 3, 6, 5, 2, 4, 1, 8];
  const dots = [];
  for (const [j, row] of levels.entries())
    for (const [i, l] of row.entries()) {
      if (!Number.isFinite(l) || l < 0 || l > 1) throw Error("Intensity 0–1");
      for (let k = 0; k < n * n; k++)
        if (pattern[k] < Math.round(l * n * n))
          dots.push([i * n + (k % n), j * n + Math.floor(k / n)]);
    }
  return dots;
}

// Transcribed table, Кацман and Малинов, МПСС 1990 №3, p. 14.
// Dimensions, density %, then seconds and iterations for single, double and 226.
export const timings = [
  ["10×10", 100, 31, 10, 35, 10, 24, 10],
  ["10×11", 18.2, 19, 11, 21, 11, 12, 11],
  ["10×12", 60, 17, 10, 19, 10, 23.1, 10],
  ["10×100", 92, 91, 10, 97, 10, 41.2, 11],
  ["10×250", 98.4, 217, 10, 219, 10, 188, 11],
  ["30×30", 100, 630, 35, 289, 32, 437, 32],
  ["30×31", 6.45, 132, 31, 141, 31, 97, 31],
  ["30×32", 56.2, 127, 30, 141, 30, 103, 31],
  ["40×40", 100, 1343, 45, 1443, 49, 1013, 44],
  ["40×41", 4.9, 227, 41, 242, 41, 161, 41],
  ["40×42", 54.8, 219, 40, 244, 40, 171, 41],
  ["60×61", 3.21, 493, 61, 519, 61, 332, 61],
  ["70×71", 2.81, 665, 71, 705, 71, 444, 71],
  ["70×72", 53, 648, 70, 720, 70, 474, 71],
];
export function benchmarkRows(double) {
  const i = double ? 4 : 2;
  return timings.map((r) => [
    r[0],
    r[1],
    r[i],
    r[i + 1],
    r[6],
    r[7],
    r[i] / r[6],
  ]);
}

// New workloads after Гуненко and Антипов, 1989 №5 p. 31 and
// Горбатов et al., 1990 №3 pp. 24–26. No original equations recovered.
export function forest(ages, cut, steps) {
  if (
    ages.length < 2 ||
    ![...ages, cut, steps].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    steps > 100
  )
    throw Error("Nonnegative whole areas, 2+ classes, up to 100 decades");
  const rows = [[0, 0, ...ages]];
  for (let i = 1; i <= steps; i++) {
    const harvested = Math.min(ages.at(-1), cut);
    const next = [harvested, ...ages.slice(0, -1)];
    next[next.length - 1] += ages.at(-1) - harvested;
    rows.push([10 * i, harvested, ...next]);
    ages = next;
  }
  return rows;
}
export function simulate(initial, links, dt, count) {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 500 ||
    !Number.isFinite(dt) ||
    dt <= 0 ||
    !initial.length
  )
    throw Error("Check steps and dt");
  const states = [initial];
  for (let i = 0; i < count; i++) {
    const prev = states.at(-1),
      next = prev.slice();
    for (const [from, to, gain] of links) {
      if (
        !Number.isInteger(from) ||
        !Number.isInteger(to) ||
        from < 0 ||
        to < 0 ||
        from >= prev.length ||
        to >= prev.length
      )
        throw Error("Invalid link");
      next[to] += prev[from] * gain * dt;
    }
    if (!next.every(Number.isFinite)) throw Error("Unstable model");
    states.push(next);
  }
  return states;
}
