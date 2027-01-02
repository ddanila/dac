// © LLM, Danila Sukharev, 2027. Modern teaching models for Искра 1256.
// МПСС 1989 №3 pp. 41–42, А. В. Покрепо. Adapted scoring formula.
// Questions, weights and shuffle implementation are modern.
export const exam = [
  [
    "Which block converts an analog input to a number?",
    2,
    "015-11",
    "015-10",
    "015-55",
  ],
  ["Which sheet is larger?", 1, "A3", "A4", "A5"],
  [
    "Which order prevents the general -ент rule from marking exceptions again?",
    2,
    "Protect exceptions first",
    "Delete markers first",
    "Apply the general rule twice",
  ],
  [
    "Which medium held the Лотерея program?",
    1,
    "Cassette",
    "Punched cards",
    "Optical disc",
  ],
  ["What does ПЕЧАТЬ do?", 1, "Print", "Jump", "Stop"],
];
export function shuffle(options, random = Math.random) {
  const a = options.slice();
  for (let n = a.length; n > 1; n--) {
    const j = Math.floor(random() * n);
    [a[n - 1], a[j]] = [a[j], a[n - 1]];
  }
  return a;
}
export function score(answers) {
  let earned = 0,
    total = 0;
  const rows = exam.map(([question, weight, key, ...others], i) => {
    const answer = answers[i];
    if (![key, ...others].includes(answer))
      throw new Error("Complete the quiz first.");
    total += weight;
    if (answer === key) earned += weight;
    return [question, answer, key, answer === key ? weight : 0];
  });
  return { rows, earned, total, grade: 2 + (3 * earned) / total };
}

// С. А. Михайлов, МПСС 1988 №4, figs. 1–2. Adapted dispatch.
// Landscape A3/A5, margins, grid subdivisions and stroke order are modern.
export function drawing(format, document, first) {
  const [width, height, frame] = {
    A3: [420, 297, 11],
    A4: [210, 297, 10],
    A5: [210, 148, 12],
  }[format];
  const [stamp, form] = {
    drawing: [1],
    text: [first ? 2 : 3],
    spec: [first ? 2 : 3, first ? 8 : 9],
  }[document];
  const size = [0, 55, 40, 15][stamp];
  const routines = [frame, ...(form ? [form] : []), 4 + stamp];
  const lines = [];
  const line = (x, y, u, v) => lines.push([x, y, u, v]);
  const box = (x, y, u, v) => {
    line(x, y, u, y);
    line(u, y, u, v);
    line(u, v, x, v);
    line(x, v, x, y);
  };
  const right = width - 5,
    bottom = height - 5,
    left = right - 185,
    top = bottom - size;
  box(20, 5, right, bottom);
  if (form) {
    for (let y = first ? 25 : 15; y < top; y += 10) line(20, y, right, y);
    for (const x of [30, 45, 65, right - 35, right - 20]) line(x, 5, x, top);
  }
  line(left, top, right, top);
  if (left > 20) line(left, top, left, bottom);
  for (const x of [7, 17, 40, 55, 65, 135])
    line(left + x, top, left + x, bottom);
  for (let y = top + 5; y < bottom; y += 5) line(left, y, left + 65, y);
  if (size >= 40) {
    line(left + 65, top + 15, right, top + 15);
    line(left + 135, top + 25, right, top + 25);
    for (const x of [150, 165]) line(left + x, top + 15, left + x, top + 25);
  }
  return { width, height, lines, routines, stamp, size, left, top };
}

// С. Л. Гольдштейн and А. Б. Корчагин, МПСС 1990 №2 p. 92.
// Transcribed block numbers. Descriptions translated. No control protocol.
export const channels = [
  [
    "А",
    "Electrolyte level",
    11,
    5,
    3,
    8,
    "Level sensor",
    "Electrolyte transfer",
  ],
  [
    "Б",
    "Diaphragm resistance",
    10,
    1,
    2,
    9,
    "Pulse current source",
    "Current source or vacuum pump",
  ],
  [
    "В",
    "Liquid composition",
    12,
    6,
    4,
    7,
    "Measuring instruments",
    "Material loader",
  ],
];
export function route(index) {
  const [letter, quantity, sensor, input, output, device, sense, action] =
    channels[index];
  const port = (n) =>
    n + " · " + (n === 1 ? "015-11 ADC" : n === 2 ? "015-10 DAC" : "015-55");
  return {
    quantity,
    read: [sensor + " · " + sense, letter, port(input), "Искра 1256"],
    restore: [
      "Искра 1256",
      port(output),
      letter + "′",
      device + " · " + action,
    ],
  };
}

// Modern numeric BASIC exercise inspired by С. З. Свердлов, МПСС 1988 №2 p. 21.
// The grammar, diagnostics, shortcuts and sample are ours. No tape was recovered.
export const sampleBasic = "10 LET E=4\n20 LET T=6\n30 PRINT 2+3*E/T\n40 END";
export function basic(text) {
  const program = new Map(),
    output = [],
    memory = new Map();
  let pos = 0;
  function fail(message, offset = pos) {
    const error = new Error(message);
    error.offset = offset;
    throw error;
  }
  function take(pattern) {
    while (/[ \t]/.test(text.charAt(pos))) pos++;
    const token = text.slice(pos).match(pattern)?.[0];
    if (token) pos += token.length;
    return token;
  }
  function required(pattern, message) {
    return take(pattern) ?? fail(message);
  }
  function atom(depth) {
    if (depth > 50) fail("Слишком глубокая вложенность");
    if (take(/^-/)) {
      const inner = atom(depth + 1);
      return () => -inner();
    }
    if (take(/^\(/)) {
      const inner = expr(depth + 1);
      required(/^\)/, "Ожидается )");
      return inner;
    }
    const number = take(/^(?:\d+(?:\.\d*)?|\.\d+)/);
    if (number) return () => Number(number);
    const variable = required(
      /^[A-Z]/i,
      "Ожидается число или переменная",
    ).toUpperCase();
    const at = pos - 1;
    return () => memory.get(variable) ?? fail("Нет значения " + variable, at);
  }
  function expr(depth = 0, min = 0) {
    let left = atom(depth);
    while (min < 2) {
      const op = take(min === 0 ? /^[+*/-]/ : /^[*/]/);
      if (!op) return left;
      const at = pos - 1,
        previous = left,
        right = expr(depth + 1, op === "+" || op === "-" ? 1 : 2);
      left = () => {
        const a = previous(),
          b = right();
        if (op === "/" && b === 0) fail("Деление на ноль", at);
        const n =
          op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b;
        return Number.isFinite(n) ? n : fail("Переполнение", at);
      };
    }
    return left;
  }
  if (text.length > 4000) fail("Предел в 4000 знаков");
  while (pos < text.length) {
    if (take(/^\r?\n/)) continue;
    if (pos === text.length) break;
    const line = Number(required(/^\d{1,5}\b/, "Ожидается номер строки"));
    const command = required(
      /^(LET|PRINT|GOTO|END)\b/i,
      "Ожидается LET, PRINT, GOTO или END",
    ).toUpperCase();
    let execute;
    if (command === "LET") {
      const name = required(/^[A-Z]/i, "Ожидается переменная").toUpperCase();
      required(/^=/, "Ожидается =");
      const value = expr();
      execute = () => {
        memory.set(name, value());
      };
    } else if (command === "PRINT") {
      const value = expr();
      execute = () => {
        output.push(value());
      };
    } else if (command === "GOTO") {
      const target = Number(required(/^\d{1,5}\b/, "Ожидается номер строки"));
      execute = () => target;
    } else execute = () => null;
    take(/^[ \t]+/);
    if (pos < text.length && !take(/^\r?\n/)) fail("Лишний символ");
    program.set(line, { execute, at: pos });
  }
  const keys = [...program.keys()].sort((a, b) => a - b);
  let index = 0,
    steps = 0;
  while (index < keys.length) {
    const { execute, at } = program.get(keys[index]);
    if (++steps > 1000) fail("Предел в 1000 шагов", at - 1);
    const target = execute();
    if (target === null) break;
    index = target === undefined ? index + 1 : keys.indexOf(target);
    if (index < 0) fail("Нет строки " + target, at - 1);
  }
  return output;
}
