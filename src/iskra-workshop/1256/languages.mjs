// © LLM, Danila Sukharev, 2027. Modern interpreters for the teaching lab.
// РАЯ after М. Алексеев and Т. Алексеева, ИНФО 1988 №2, pp. 67–69.
// BASIC after С. З. Свердлов, МПСС 1988 №2, p. 21. See docs/workshop.md.
const functions = {
  ABS: Math.abs,
  INT: Math.floor,
  SIN: Math.sin,
  COS: Math.cos,
  SQR: Math.sqrt,
  LOG: Math.log,
  EXP: Math.exp,
};
const operators = {
  ИЛИ: [1, (a, b) => +(a || b)],
  И: [2, (a, b) => +(a && b)],
  "=": [3, (a, b) => +(a === b)],
  "<>": [3, (a, b) => +(a !== b)],
  "<": [3, (a, b) => +(a < b)],
  ">": [3, (a, b) => +(a > b)],
  "<=": [3, (a, b) => +(a <= b)],
  ">=": [3, (a, b) => +(a >= b)],
  "+": [4, (a, b) => a + b],
  "-": [4, (a, b) => a - b],
  "*": [5, (a, b) => a * b],
  "/": [5, (a, b) => a / b],
  "^": [6, (a, b) => a ** b],
};
function number(n) {
  if (!Number.isFinite(n)) throw Error("Недопустимое число");
  return n;
}
export function expression(source, env) {
  if (!source || source.length > 256) throw Error("Проверьте выражение");
  const tokens =
    source
      .toUpperCase()
      .match(/(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?|[A-ZА-ЯЁ]+\d*|<=|>=|<>|\S/g) ??
    [];
  let i = 0;
  function read(min = 1) {
    const t = tokens[i++];
    let value;
    if (t === "-" || t === "+") value = (t === "-" ? -1 : 1) * read(6);
    else if (t === "(" || Object.hasOwn(functions, t)) {
      if (t !== "(" && tokens[i++] !== "(") throw Error("Ожидается (");
      value = read();
      if (tokens[i++] !== ")") throw Error("Ожидается )");
      if (t !== "(") value = functions[t](value);
    } else if (t === "PI") value = Math.PI;
    else if (Object.hasOwn(env, t)) value = env[t];
    else if (/^[.0-9]/.test(t)) value = Number(t);
    else throw Error("Нет значения " + (t ?? ""));
    number(value);
    while (
      Object.hasOwn(operators, tokens[i]) &&
      operators[tokens[i]][0] >= min
    ) {
      const op = tokens[i++],
        [level, apply] = operators[op];
      value = number(apply(value, read(level + (op === "^" ? 0 : 1))));
    }
    return value;
  }
  const result = read();
  if (i !== tokens.length) throw Error("Лишний символ " + tokens[i]);
  return result;
}
function pairs(lines, kind) {
  const stack = [],
    jump = new Map();
  lines.forEach((s, i) => {
    const [open, mid, close] = kind(s);
    if (open) stack.push([open, i]);
    if (mid || close) {
      const top = stack.at(-1);
      if (!top || top[0] !== (mid || close))
        throw Error("Неверная граница блока " + s);
      if (mid) {
        if (top.length > 2) throw Error("Повтор ИНАЧЕ");
        top.push(i);
      } else {
        stack.pop();
        jump.set(top[1], top[2] ?? i);
        if (top[2]) jump.set(top[2], i);
        jump.set(i, top[1]);
      }
    }
  });
  if (stack.length) throw Error("Незакрытый блок");
  return jump;
}
export function raya(source) {
  const lines = source
    .toUpperCase()
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 200) throw Error("1–200 строк");
  const procs = new Map();
  for (let i = 0; i < lines.length; ) {
    const m = /^АЛГ\s+([А-ЯЁA-Z0-9]+)(?:\(([^)]*)\))?$/.exec(lines[i]);
    if (!m || procs.has(m[1]) || lines[i + 1] !== "НАЧ")
      throw Error("АЛГ / НАЧ · " + (i + 1));
    const end = lines.indexOf("КОН", i + 2);
    if (end < 0) throw Error("Ожидается КОН");
    const args = m[2] ? m[2].split(",").map((s) => s.trim()) : [];
    if (
      args.length > 10 ||
      new Set(args).size !== args.length ||
      args.some((a) => !/^[A-Z]$/.test(a))
    )
      throw Error("Параметры");
    procs.set(m[1], { start: i + 2, end, args });
    i = end + 1;
  }
  const jumps = pairs(lines, (s) => [
    /^ЕСЛИ .+ ТО$/.test(s) ? "if" : /^ПОКА .+ НЦ$/.test(s) ? "while" : null,
    s === "ИНАЧЕ" ? "if" : null,
    s === "ВСЕ" ? "if" : s === "КЦ" ? "while" : null,
  ]);
  let x = 0,
    y = 0,
    heading = 0,
    pen = false;
  const path = [],
    trace = [],
    active = new Set();
  function call(name, values) {
    const p = procs.get(name);
    if (!p || values.length !== p.args.length || active.has(name))
      throw Error("Вызов " + name);
    active.add(name);
    const vars = Object.fromEntries(p.args.map((a, j) => [a, values[j]]));
    const calc = (s) => expression(s, vars);
    for (let i = p.start; i < p.end; i++) {
      if (trace.length >= 3000) throw Error("Предел трассы");
      const s = lines[i];
      const step = {
        line: i + 1,
        name,
        s,
        vars: { ...vars },
        strokes: path.length,
      };
      trace.push(step);
      let m;
      if (s === "РИСУЙ" || s === "НЕ РИСУЙ") pen = s === "РИСУЙ";
      else if (s === "КЦ") i = jumps.get(i) - 1;
      else if (s === "ИНАЧЕ") i = jumps.get(i);
      else if (s === "ВСЕ" || s === "ПОКАЖИ") {
      } else if ((m = /^(ЕСЛИ|ПОКА) (.+) (ТО|НЦ)$/.exec(s))) {
        if (!jumps.has(i)) throw Error("Условие");
        if (!calc(m[2])) i = jumps.get(i);
      } else if ((m = /^([A-Z])\s*:=\s*(.+)$/.exec(s))) vars[m[1]] = calc(m[2]);
      else if ((m = /^([А-ЯЁA-Z0-9]+)\s*\((.*)\)$/.exec(s))) {
        const cmd = m[1],
          a = m[2].trim();
        if (["ВПЕРЕД", "ВПЕРЁД", "НАЗАД"].includes(cmd)) {
          const d = calc(a) * (cmd === "НАЗАД" ? -1 : 1),
            r = (heading * Math.PI) / 180;
          const u = number(x + d * Math.sin(r)),
            v = number(y - d * Math.cos(r));
          if (pen) path.push([x, y, u, v]);
          x = u;
          y = v;
        } else if (["НАЛЕВО", "НАПРАВО"].includes(cmd))
          heading += calc(a) * (cmd === "НАЛЕВО" ? -1 : 1);
        else {
          const args = a ? a.split(",").map((v) => v.trim()) : [];
          const result = call(
            cmd,
            args.map((v) =>
              /^[A-Z]$/.test(v) && !Object.hasOwn(vars, v) ? 0 : calc(v),
            ),
          );
          args.forEach((v, j) => {
            if (/^[A-Z]$/.test(v)) vars[v] = result[j];
          });
        }
      } else if (procs.has(s)) call(s, []);
      else throw Error("Строка " + (i + 1) + " · " + s);
      if (trace.at(-1) === step)
        Object.assign(step, { vars: { ...vars }, strokes: path.length });
    }
    active.delete(name);
    return p.args.map((a) => vars[a]);
  }
  call(procs.keys().next().value, []);
  return { path, trace, x, y, heading };
}

// Bounded, numeric line language. Shared expressions, no host eval.
export function runBasic(source, input = []) {
  const map = new Map(),
    vars = {},
    returns = [],
    loops = [],
    out = [],
    trace = [];
  for (const raw of source.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const m = /^\s*(\d{1,5})\s+(.+)$/.exec(raw);
    if (!m) throw Error("Ожидается номер строки · " + raw);
    map.set(+m[1], m[2].trim());
  }
  const keys = [...map.keys()].sort((a, b) => a - b),
    lines = keys.map((k) => map.get(k));
  const jumps = pairs(lines, (s) => [
    /^FOR /i.test(s) ? "for" : null,
    null,
    /^NEXT\b/i.test(s) ? "for" : null,
  ]);
  const calc = (s) => expression(s, vars);
  let read = 0;
  function target(n) {
    const j = keys.indexOf(+n);
    if (j < 0) throw Error("Нет строки " + n);
    return j - 1;
  }
  for (let pc = 0; pc < lines.length; pc++) {
    const line = keys[pc],
      s = lines[pc];
    if (trace.length >= 10000) throw Error("Предел в 10000 шагов");
    trace.push(line);
    let m;
    try {
      if (/^(END|STOP)$/i.test(s)) break;
      if (/^REM\b/i.test(s)) continue;
      if ((m = /^(?:LET\s+)?([A-Z]\d?)\s*=\s*(.+)$/i.exec(s)))
        vars[m[1].toUpperCase()] = calc(m[2]);
      else if ((m = /^PRINT\s+(.+)$/i.exec(s)))
        out.push(
          m[1]
            .split(/[,;]/)
            .map((v) =>
              /^"[^"]*"$/.test(v.trim()) ? v.trim().slice(1, -1) : calc(v),
            )
            .join(" "),
        );
      else if ((m = /^INPUT\s+([A-Z]\d?)$/i.exec(s)))
        vars[m[1].toUpperCase()] = number(input[read++]);
      else if ((m = /^IF (.+) THEN (?:GOTO )?(\d+)$/i.exec(s))) {
        if (calc(m[1])) pc = target(m[2]);
      } else if ((m = /^(GOTO|GOSUB) (\d+)$/i.exec(s))) {
        if (m[1].toUpperCase() === "GOSUB") returns.push(pc);
        pc = target(m[2]);
      } else if (/^RETURN$/i.test(s)) {
        if (!returns.length) throw Error("Нет GOSUB");
        pc = returns.pop();
      } else if (
        (m = /^FOR ([A-Z])\s*=\s*(.+?) TO (.+?)(?: STEP (.+))?$/i.exec(s))
      ) {
        const key = m[1].toUpperCase(),
          start = calc(m[2]),
          end = calc(m[3]),
          delta = calc(m[4] ?? "1");
        if (!delta) throw Error("Нулевой шаг");
        vars[key] = start;
        if ((start - end) * delta > 0) pc = jumps.get(pc);
        else loops.push({ key, end, delta, pc });
      } else if ((m = /^NEXT(?: ([A-Z]))?$/i.exec(s))) {
        const loop = loops.at(-1);
        if (
          !loop ||
          loop.pc !== jumps.get(pc) ||
          (m[1] && m[1].toUpperCase() !== loop.key)
        )
          throw Error("Нет FOR");
        vars[loop.key] += loop.delta;
        if ((vars[loop.key] - loop.end) * loop.delta <= 0) pc = loop.pc;
        else loops.pop();
      } else throw Error("Неизвестная команда");
    } catch (e) {
      throw Error(line + " · " + e.message);
    }
  }
  return { out, trace, vars };
}
