// © LLM, Danila Sukharev, 2027. Modern exhibit. Credits travel with each exercise.
import { printedTest } from "../iskra-ino.mjs";
import { raya, runBasic } from "./1256/languages.mjs";
import {
  records,
  compare,
  flight,
  queens,
  ticket,
  poll,
  sheet,
} from "./1256/classroom.mjs";
import { transistor } from "./226/transistor.mjs";
import listing from "./226/transistor.bas?raw";
import {
  monitor,
  bus,
  camac,
  signals,
  gio,
  loadFragment,
  forth,
} from "./226/station.mjs";
import {
  graphics,
  halftone,
  simulate,
  forest,
  benchmarkRows,
} from "./226/studies.mjs";
import { parts, diskSession, translate } from "./226/applications.mjs";

const $ = (id) => document.getElementById(id);
function elem(tag, text, parent = $("results")) {
  const e = document.createElement(tag);
  e.textContent = text;
  parent.append(e);
  return e;
}
const fmt = (v) => (typeof v === "number" ? +v.toFixed(5) : v);
function table(header, rows) {
  const box = elem("div", "");
  box.className = "scroll";
  const t = elem("table", "", box);
  for (const [i, row] of [header, ...rows].entries()) {
    const tr = t.insertRow();
    for (const value of row) elem(i ? "td" : "th", fmt(value), tr);
  }
}
function picture(lines, labels = [], size = null, dots = []) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  $("results").append(svg);
  function shape(tag, attrs) {
    const e = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.append(e);
    return e;
  }
  let x0 = 0,
    y0 = 0,
    x1 = 1,
    y1 = 1;
  function include(x, y) {
    x0 = Math.min(x, x0);
    x1 = Math.max(x, x1);
    y0 = Math.min(y, y0);
    y1 = Math.max(y, y1);
  }
  for (const [x, y, a, b] of lines) {
    include(x, y);
    include(a, b);
    shape("line", {
      x1: x,
      y1: y,
      x2: a,
      y2: b,
      stroke: "#143e42",
      "stroke-width": size ? 0.4 : 1.55,
      "vector-effect": size ? "none" : "non-scaling-stroke",
    });
  }
  for (const [x, y, s, h = 4] of labels) {
    include(x, y - h);
    include(x + s.length * h * 0.62, y);
    shape("text", {
      x,
      y,
      "font-family": "monospace",
      "font-size": h,
      fill: "#a53320",
    }).textContent = s;
  }
  for (const [x, y] of dots) {
    include(x + 1, y + 1);
    shape("rect", { x, y, width: 0.95, height: 0.95, fill: "#143e42" });
  }
  svg.setAttribute(
    "viewBox",
    size
      ? [0, 0, ...size].join(" ")
      : [x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6].join(" "),
  );
  if (size) {
    svg.setAttribute("width", size[0] + "mm");
    svg.setAttribute("height", size[1] + "mm");
  }
  shape("desc", {}).textContent =
    $("source").textContent +
    " · modern rendering © LLM, Danila Sukharev, 2027";
  return svg;
}
function download(name, data, type = "text/plain") {
  const a = elem("a", "Save " + name + " ↓");
  a.download = name;
  a.href = "data:" + type + ";charset=utf-8," + encodeURIComponent(data);
}
function detail(title, body) {
  const d = elem("details", "");
  elem("summary", title, d);
  elem("pre", body, d);
}
function slider(title, max, paint) {
  const l = elem("label", ""),
    caption = elem("span", "", l),
    input = elem("input", "", l);
  input.type = "range";
  input.min = 0;
  input.max = max;
  input.value = max;
  input.oninput = () => {
    caption.textContent = title + " · " + input.value + " / " + max;
    paint(+input.value);
  };
  input.oninput();
}
function numeric(s) {
  if (!s.trim() || !Number.isFinite(+s))
    throw Error("Expected a finite number");
  return +s;
}
function nums(s) {
  return s.trim().split(/[ ,]+/).map(numeric);
}
function matrix(s) {
  return s.trim().split("\n").map(nums);
}
const list = [];
let machine = 1256;
function add(id, name, source, description, fields, run) {
  list.push({ machine, id, name, source, description, fields, run });
}
const info = "Информатика и образование · ";
const m = "МПСС · ";
add(
  "raya",
  "ГРУША",
  info + "1988 №2, pp. 67–69 · М. Алексеев, Т. Алексеева",
  "Original ТЕСТ and ЗВЕЗДА transcription in a modern РАЯ subset. Edit the call, write a procedure or change the loop. The trace shows executed statements. It uses reconstructed pen behavior and local variables.",
  [["Program", printedTest]],
  (text) => {
    const { path, trace } = raya(text);
    const svg = picture(path),
      lines = [...svg.querySelectorAll("line")],
      status = elem("pre", "");
    slider("Instruction", trace.length, (i) => {
      const step = trace[i - 1];
      lines.forEach((l, j) =>
        l.setAttribute(
          "visibility",
          j < (step?.strokes ?? 0) ? "visible" : "hidden",
        ),
      );
      status.textContent = step
        ? [
            step.name + " · " + step.line,
            step.s,
            JSON.stringify(step.vars),
          ].join("\n")
        : "Start";
    });
    table(
      ["Line", "Procedure", "Instruction", "Strokes"],
      trace.map((t) => [t.line, t.name, t.s, t.strokes]),
    );
    return (
      path.length +
      (path.length === 1 ? " stroke · " : " strokes · ") +
      trace.length +
      " instructions"
    );
  },
);
add(
  "basic",
  "BASIC",
  m + "1988 №2, p. 21 · С. З. Свердлов",
  "Modern numeric subset inspired by the Vologda editor. Try INPUT, IF … THEN, GOSUB, FOR … NEXT, STEP, PRINT, SQR, INT, SIN and COS. This example totals squares. The original cassette and exact Д3-28 dialect are unverified.",
  [
    [
      "Program",
      "10 INPUT N\n20 LET S=0\n30 FOR I=1 TO N\n40 GOSUB 90\n50 NEXT I\n60 PRINT S\n70 END\n90 S=S+I^2\n100 RETURN",
    ],
    ["Input", "5"],
  ],
  (text, input) => {
    const { trace, out, vars } = runBasic(
      text,
      input.trim() ? nums(input) : [],
    );
    detail("Line trace", trace.join(" → "));
    detail("Variables", JSON.stringify(vars, null, 2));
    return out.join("\n") || "OK";
  },
);
add(
  "database",
  "ИНПО-86",
  info + "1991 №3, p. 41 · Е. Большаков, Н. Перцовский, А. Трушников",
  "Modern worksheet. Edit the schema and records together. Mark numeric columns with #. Combine predicates with & or |. Prefix a sort field with a minus for descending order. Clear the projection to see all fields.",
  [
    [
      "Records",
      "Name;W#;H#;Town\nБашня;4;4;Ухта\nАрка;4;5;Миасс\nАнгар;3;4;Ухта",
    ],
    ["Calculated fields", "AREA=W*H"],
    ["Filter", "Town=Ухта & W>=4 | AREA>18"],
    ["Sort", "-AREA,Name"],
    ["Projection", "Name,Town,AREA"],
  ],
  (...args) => {
    const { columns, rows, stats } = records(...args);
    table(columns, rows);
    table(
      ["Field", "Sum", "Mean", "RMS"],
      Object.entries(stats).map(([k, v]) => [k, v.sum, v.mean, v.rms]),
    );
    download("inpo.txt", [columns, ...rows].map((r) => r.join(";")).join("\n"));
    return rows.length + " selected";
  },
);
add(
  "answers",
  "Word positions",
  info + "1990 №4, pp. 45–49 · В. Горбунов",
  "Modern pattern syntax. Use > for order, & for either order and = for adjacency in either order. + requires forward adjacency, ? replaces one character and trailing * matches a word ending. Use / for alternatives, ! for a forbidden word, | to reuse remaining words or || to restore them. The first passing pattern wins.",
  [
    ["Pattern", "перв* = уров* > актуальн* !трет* || актуальн* развит*"],
    ["Answer", "Первый уровень — актуальное развитие ученика."],
    ["Minimum score", "1"],
    [
      "Reference for length check",
      "Первый уровень — актуальное развитие ученика.",
    ],
    ["Length factor", "1.5"],
  ],
  (pattern, s, limit, ref, factor) => {
    const r = compare(pattern, s, numeric(limit), ref, numeric(factor));
    table(["Position", "Match"], r.matched);
    return [
      r.pattern,
      r.masked,
      r.excessive ? "Length exceeds threshold" : "",
      100 * r.score + "% · " + r.extra + " extra words",
      "Missing · " + r.missed.join(", "),
      "Forbidden · " + r.forbidden.join(", "),
    ].join("\n");
  },
);
add(
  "kasmon",
  "КАСМОН",
  info + "1987 №1, p. 104 · В. Левадный · 1256 and 226",
  "Modern two-button classroom poll. Each anonymous terminal gets one token and one row. Add 0 or 1 for each question. Use - for no response. This exercise uses synthetic votes only.",
  [["Terminal and buttons", "T1 1100\nT2 1-10\nT3 1001"]],
  (sessions) => {
    const rows = poll(sessions);
    table(["Question", "0", "1", "Skipped"], rows);
    return (
      sessions.trim().split("\n").length +
      " terminals · " +
      rows.length +
      " questions"
    );
  },
);
const ukhta = info + "1986 №3, pp. 85–87 · О. Туманова, Л. Лихачева";
for (const dock of [false, true])
  add(
    dock ? "dock" : "orbit",
    dock ? "Орбитальная станция" : "Лунолет-2",
    ukhta,
    "New orbital exercise inspired by the Ukhta school report. Each row gives horizontal thrust, vertical thrust and duration. Start in a circular orbit at radius 100. Surface radius is 60. " +
      (dock
        ? "Meet the station within 0.5 units at relative speed below 0.1. The sample docks. Try using less vertical thrust."
        : "Try 0 0 600 for a nearly complete circle. Increase the initial horizontal impulse to escape."),
    [
      [
        "Burn plan",
        dock ? "0.25 0.05 1\n0 0 19\n-0.25 0 1" : "0.13 0 1\n0 0 599",
      ],
    ],
    (plan) => {
      const burns = [];
      for (const [a, b, n] of matrix(plan)) {
        if (!Number.isInteger(n) || n < 1 || burns.length + n > 600)
          throw Error("Use 1–600 time steps");
        for (let j = 0; j < n; j++) burns.push([a, b]);
      }
      const { path, rows, status } = flight(burns, dock);
      const ring = (r) =>
        Array.from({ length: 120 }, (_, i) =>
          [i, i + 1].flatMap((j) => [
            r * Math.sin((j * Math.PI) / 60),
            r * Math.cos((j * Math.PI) / 60),
          ]),
        );
      const svg = picture([
        ...ring(60),
        ...path
          .filter((_, i) => !(i % 10))
          .map(([x, y], i) => [
            x,
            y,
            ...path[Math.min(10 * i + 9, path.length - 1)].slice(2),
          ]),
      ]);
      const lines = [...svg.querySelectorAll("line")].slice(120);
      lines.forEach((l) => l.setAttribute("stroke", "#a53320"));
      slider("Flight", lines.length, (i) =>
        lines.forEach((l, j) =>
          l.setAttribute("visibility", j < i ? "visible" : "hidden"),
        ),
      );
      table(["Time", "X", "Y", "Vx", "Vy", "Range", "Relative speed"], rows);
      return status;
    },
  );
add(
  "queens",
  "Ход ферзей",
  ukhta,
  "New eight-queens puzzle inspired by a title in the report. Place eight queens with no shared row, column or diagonal. × marks attacked squares.",
  [["Squares", "a1 b5 c8 d6"]],
  (s) => {
    const r = queens(s);
    elem(
      "pre",
      r.board.map((row, i) => 8 - i + "  " + row.join(" ")).join("\n") +
        "\n   a b c d e f g h",
    );
    return r.won ? "Eight safe queens" : "Place another queen";
  },
);
add(
  "ticket",
  "Счастливые билеты",
  ukhta,
  "New digit puzzle. Find a six-digit ticket whose halves have the same sum. Leading zeros count. Try 999999.",
  [["Ticket", "024123"]],
  (s) => {
    const t = ticket(s);
    return (
      t.left +
      " / " +
      t.right +
      " · " +
      (t.lucky ? "Lucky" : "Unequal") +
      "\nNext lucky ticket · " +
      t.next
    );
  },
);
add(
  "sheets",
  "САПР",
  m + "1988 №4, pp. 69–70 · С. А. Михайлов",
  "Adapted sheet selection with a modern editor. Use six semicolon-separated cells for specifications and plain lines for other sheets. The exported pen file uses illustrative millimetre commands. No physical device is addressed.",
  [
    ["Format", ["A4", "A3", "A5"]],
    ["Document", ["spec", "text", "drawing"]],
    ["Page", ["First", "Later"]],
    ["Identifier", "ИСКРА-1256"],
    ["Rows", "1;A;01;Panel;4;pcs\n2;B;02;Frame;1;pcs"],
  ],
  (format, kind, page, id, body) => {
    const d = sheet(format, kind, page === "First", id, body);
    const svg = picture(d.lines, d.labels, [d.width, d.height]);
    download(
      "drawing.svg",
      new XMLSerializer().serializeToString(svg),
      "image/svg+xml",
    );
    elem("span", " · ");
    download(
      "pen.txt",
      "; Modern format · " +
        $("source").textContent +
        "\n" +
        d.commands.join("\n"),
    );
    detail("Pen commands", d.commands.join("\n"));
    return (
      d.routines.map((i) => "П" + i).join(" → ") +
      " · " +
      d.lines.length +
      " strokes"
    );
  },
);
machine = 226;
const diagram = listing
  .split("\n")
  .filter((s) => /^(330|370) /.test(s))
  .map((s) => s.slice(4))
  .join("\n");
const prompts = [
  "П2 closed (X2) or open (X1)",
  "Larger current · emitter X1 or collector X3",
  "Electrons · emitter to base X2 or reverse X3",
  "Pins from top · emitter X1, base X2, collector X3",
  "Signs · base, collector, emitter twice · + X3, − X2",
];
add(
  "transistor",
  "Транзистор",
  m + "1990 №3, pp. 83–84 · В. Л. Баранов, Ю. Ф. Булаев, С. А. Павлючков",
  "Adapted quiz in line 410 order. Try the filled answers or start a fresh timed run. Each question accepts digit keys until the answer is complete or the timer expires. The diagram replays the listing’s pen strokes with modern labels.",
  [
    ["Teacher keys X1 X2 X3", "123"],
    ["Seconds per question", "15"],
    ...prompts.map((s, i) => [s, ["2", "1", "2", "321", "3322"][i]]),
  ],
  (keys, seconds, ...answers) => {
    const r = transistor(answers, keys);
    picture(graphics(diagram).lines, [
      [165, -170, "N", 10],
      [165, -139, "P", 10],
      [165, -100, "N", 10],
      [57, -142, "B", 9],
      [210, -209, "C", 9],
      [210, -60, "E", 9],
    ]);
    table(
      ["Branch", "Keys", "Mark"],
      r.correct.map((ok, i) => [
        [1030, 1120, 910, 420, 730][i],
        answers[i] || "—",
        ok ? "✓" : "×",
      ]),
    );
    detail(
      "Original · reading transcription · BASIC 02 · uncertain typography",
      listing,
    );
    elem("a", "Source and transcription notes ↗").href =
      "https://github.com/ddanila/iskra-226/tree/main/sources";
    return (
      r.count +
      " / 5 correct · report grade " +
      r.grade +
      "\nLine 570 sum " +
      r.pinSum +
      " · line 860 polarity " +
      r.polarity +
      " / " +
      r.target
    );
  },
);
add(
  "plot",
  "PLOT",
  m + "1988 №1, pp. 25–27 · Ю. Л. Кетков",
  "Adapted relative macros. D draws, U moves, R resets. C sets text scale. OPEN, CLOSE and COPY are modern object commands. COPY takes a name, x, y, scale and rotation in degrees. Try PRINT /10 HEX(06) then PRINT /10 HEX(05),100,200 to lower the pen and draw a diagonal.",
  [
    [
      "Graphics",
      'OPEN V\nPLOT <,,R>,<25,40,D>,<25,-40,D>,<-50,0,D>\nCLOSE\nCOPY V 50 50 1 0\nCOPY V 50 50 1 90\nCOPY V 50 50 1 180\nCOPY V 50 50 1 270\nPLOT <,,R>,<1,,C>,<20,-12,"ИСКРА 226">',
    ],
  ],
  (s) => {
    const g = graphics(s);
    const svg = picture(g.lines, g.labels);
    download(
      "plot.svg",
      new XMLSerializer().serializeToString(svg),
      "image/svg+xml",
    );
    table(
      ["x", "y", "to x", "to y"],
      g.lines.map(([a, b, c, d]) => [a, -b, c, -d]),
    );
    return g.lines.length + " lines";
  },
);
add(
  "tone",
  "Halftones",
  m + "1988 №6, p. 34 · В. Е. Кацман, А. В. Саталкин",
  "Adapted dot-count shading with a modern threshold pattern. Compare 2×2 and 3×3 cells on the same shaded shape.",
  [
    ["Cell width", ["2", "3"]],
    ["Shape", ["Sphere", "Diamond", "Ramp"]],
  ],
  (width, shape) => {
    const n = +width,
      levels = Array.from({ length: 28 }, (_, j) =>
        Array.from({ length: 48 }, (_, i) => {
          const x = (i - 23.5) / 14,
            y = (j - 13.5) / 14;
          return shape === "Ramp"
            ? i / 47
            : shape === "Diamond"
              ? Math.max(0, 1 - Math.abs(x) - Math.abs(y))
              : Math.sqrt(Math.max(0, 1 - x * x - y * y));
        }),
      );
    const dots = halftone(n, levels);
    picture([], [], null, dots);
    return n * n + 1 + " possible levels · " + dots.length + " dots";
  },
);
add(
  "bench",
  "ЛП-МИКРО-2",
  m + "1990 №3, p. 14 · В. Е. Кацман, В. Г. Малинов",
  "Original measurements, modern ratios. Compare the 1030 LPSMA runs to LPSM on the 226. T is seconds, K is iterations. Ratios above one favor the 226. The article gives no complete test matrices.",
  [["1030 precision", ["Single", "Double"]]],
  (mode) => {
    const rows = benchmarkRows(mode === "Double");
    table(
      ["Matrix", "Density %", "1030 T", "K", "226 T", "K", "T ratio"],
      rows,
    );
    return (
      "226 faster in " +
      rows.filter((r) => r[6] > 1).length +
      " of " +
      rows.length +
      " published runs"
    );
  },
);
add(
  "forest",
  "Forest inventory",
  m + "1989 №5, p. 31 · В. М. Гуненко, А. И. Антипов",
  "Modern age-class exercise. Each decade harvest up to the quota from the oldest class, replant that area and age each younger class. Compare total area over time.",
  [
    ["Areas · youngest first", "200 100 50 80"],
    ["Quota", "70"],
    ["Decades", "6"],
  ],
  (a, b, c) => {
    const ages = nums(a),
      rows = forest(ages, numeric(b), numeric(c));
    table(
      ["Years", "Harvest", ...ages.map((_, i) => "Class " + (i + 1))],
      rows,
    );
    return "Cumulative harvest · " + rows.reduce((s, r) => s + r[1], 0);
  },
);
add(
  "dynamic",
  "Dynamic models",
  m + "1990 №3, pp. 24–26 · В. С. Горбатов и др.",
  "Modern coupled-state exercise. Each row adds gain × source to the target derivative. Number states from zero. The sample is a damped oscillator. Try reducing the step size.",
  [
    ["Initial values", "1 0"],
    ["Source target gain", "1 0 1\n0 1 -1\n1 1 -0.25"],
    ["Time step", "0.05"],
    ["Steps", "300"],
  ],
  (a, b, c, d) => {
    const states = simulate(nums(a), matrix(b), numeric(c), numeric(d));
    picture(
      states.slice(1).map((r, i) => [i, -60 * states[i][0], i + 1, -60 * r[0]]),
    );
    table(
      ["Time", ...states[0].map((_, i) => "x" + i)],
      states.map((r, i) => [i * c, ...r]),
    );
    return "Euler integration · first state over time";
  },
);
const cross = "MVI A,3\nLOOP: OUT 12H\nDCR A\nJNZ LOOP\nHLT";
for (const cp of [false, true])
  add(
    cp ? "cpm" : "cross",
    cp ? "CP/M-80" : "МИКРОС-Т",
    cp
      ? m + "1986 №6, p. 21 · К. Э. Поом и др."
      : m +
          "1985 №1, pp. 34–35 · А. А. Туманов / 1987 №1, p. 94 · А. В. Найденов и др.",
    (cp
      ? "Modern transient program at 0100H. CALL 5 with C=2 prints E. C=9 prints a dollar-terminated string at DE. "
      : "Modern two-pass cross-assembler and simulator. Use a smaller instruction budget to stop early. Ports use local latches. ") +
      "8080 subset only. No ROM, external hardware or boot disk.",
    [
      [
        "Source",
        cp ? "MVI C,2\nMVI E,79\nCALL 5\nMVI E,75\nCALL 5\nRET" : cross,
      ],
      ["Instruction budget", "100"],
      ["Unconnected port input", "0"],
    ],
    (text, budget, input) => {
      const r = monitor(text, numeric(budget), numeric(input));
      const hex = r.bytes.map((v) => v.toString(16).padStart(2, "0")).join(" ");
      download("object.hex.txt", hex);
      table(["PC hex", "Source", "A", "Z", "Next PC", "I/O"], r.trace);
      return [
        r.halt ? "Stopped" : "Budget exhausted",
        r.output,
        hex,
        JSON.stringify(r.ports),
      ]
        .filter(Boolean)
        .join("\n");
    },
  );
add(
  "interface",
  "I/O adapter",
  m + "1989 №1, pp. 77–78 · Н. Н. Гаврикова, В. П. Островский",
  "Transcribed signal values during each command. Edit the command sequence. Each horizontal interval represents a command, without assuming bus timing in nanoseconds.",
  [
    [
      "Commands · " + Object.keys(signals).join(" "),
      Object.keys(signals).join(" "),
    ],
  ],
  (s) => {
    const rows = bus(s.trim().split(/\s+/)),
      names = ["A0", "A1", "RD", "WR", "НУ"];
    const lines = [];
    rows.forEach((row, i) =>
      names.forEach((_, j) => {
        const x = i * 20 + 20,
          y = j * 18 + 10 - row[j + 1] * 7;
        if (i) lines.push([x, j * 18 + 10 - rows[i - 1][j + 1] * 7, x, y]);
        lines.push([x, y, x + 20, y]);
      }),
    );
    picture(
      lines,
      names.map((n, j) => [0, j * 18 + 8, n, 6]),
    );
    table(["Command", ...names, "Direction"], rows);
    return "Logical samples · " + rows.length + " commands";
  },
);
add(
  "camac",
  "КАМАК",
  m + "1987 №6, p. 68 · В. М. Калужный и др.",
  "Modern handshake exercise. Enter station, subaddress, function and optional word. Function 16 writes, 0 reads, 9 clears. The local register bank illustrates the article’s exchange flag.",
  [["N A F data", "1 2 16 1256\n1 2 0\n1 2 9\n1 2 0"]],
  (s) => {
    const rows = camac(matrix(s));
    table(["N", "A", "F", "Phase", "Data"], rows);
    return rows.length / 2 + " exchanges";
  },
);
add(
  "gio",
  "BASIC → assembler",
  m + "1986 №6, pp. 20–21 · И. Е. Комаров, А. А. Туманов",
  "Printed GIO′ entry points and Б7 observations. FFF6 stops for an address probe. Compare the resident starts with a modern transfer example. Words are decimal and addresses octal.",
  [
    ["HEX", ["FFF6", "80BC", "00BD"]],
    ["Printed argument", ["A", "E", "F"]],
    ["Resident words", "0 0 128 32 64"],
    ["Starter", "1 2"],
  ],
  (code, arg, words, patch) => {
    const [pc, reg, , action] = gio(code, arg);
    table(
      ["Address", "Old", "New", "Transfer"],
      loadFragment(nums(words), nums(patch)),
    );
    return action + " · PC " + pc + " · Б7 " + reg;
  },
);
add(
  "forth",
  "FORTH-88R",
  m + "1990 №3, pp. 39–40 · С. Г. Шмалько, А. В. Винников",
  "Modern indirect-threaded subset. Define a word with : and finish with ;. Use DUP, DROP, SWAP, arithmetic and . for output. Addresses are word indices in the model.",
  [["Thread", ": SQUARE DUP * ;\n: FOURTH SQUARE SQUARE ;\n3 FOURTH ."]],
  (s) => {
    const r = forth(s);
    table(["IP", "Token", "Code field", "Stack"], r.trace);
    return "Output · " + r.output.join(" ") + "\nStack · " + r.stack.join(" ");
  },
);
add(
  "disk",
  "STEP / ESO / УНИКС",
  m + "1988 №4, p. 49 · 1989 №1, pp. 56–57 · 1987 №5, p. 41",
  "Modern scratch disk with 128-byte sectors. Write and edit files, back up the index, patch bytes and pipe lines through sort, grep or wc. Each run starts empty. No host files are touched.",
  [
    [
      "Commands",
      "write A beta\\nalpha\\ngamma\nedit A beta delta\ncat A | sort | save B\nindex\nbackup\nrm A\nrestore\ncat B | grep a\npatch 1 42\ndump 1",
    ],
  ],
  (s) => {
    const r = diskSession(s);
    table(
      ["Pipe", "Operation", "Argument", "Files", "Sectors used"],
      r.history,
    );
    return r.output.join("\n\n") || "Complete";
  },
);
add(
  "parts",
  "Деталь / СОФОРД",
  m + "1989 №3, p. 41 · Л. А. Григорьев и др. / 1988 №4, p. 49",
  "Modern indexed search with exact match, ~ substring and numeric comparisons. Use & to combine constraints. Edit the form to change the printed fields.",
  [
    [
      "Records",
      "id;part;material;mass\n01;shaft;steel;90\n02;hub;alloy;120\n03;pin;steel;15",
    ],
    ["Find", "material=steel & mass<100"],
    ["Form", "{id} · {part} / {mass} g"],
  ],
  (...args) => {
    const r = parts(...args);
    table(r.header, r.hits);
    return r.rendered.join("\n") || "No matches";
  },
);
add(
  "translator",
  "ПАКТ / АРАП",
  m +
    "1989 №6, p. 45 · В. Е. Кацман, Я. М. Коновал / 1989 №4, pp. 27–29 · И. П. Саркисов",
  "Modern translation exercise. Convert simple FORTRAN assignments, DO loops and branches to numbered BASIC. Check labels, remove jumps to the following line and mark manual I/O for review.",
  [
    [
      "FORTRAN",
      "S=0\nDO 20 I=1,5\nS=S+I**2\n20 CONTINUE\nGO TO 50\n50 PRINT *,S\nEND",
    ],
  ],
  (s) => {
    const r = translate(s);
    detail("Before optimization", r.listing.join("\n"));
    download("translation.bas", r.optimized.join("\n"));
    return r.optimized.join("\n") + "\nManual review · " + r.manual.length;
  },
);
let timer;
function view() {
  clearInterval(timer);
  const choice = list.find((o) => o.id === location.hash.slice(1)) ?? list[0];
  const { machine, id, name, source, description, fields, run } = choice;
  $("notes").href =
    "https://github.com/ddanila/iskra-" +
    machine +
    "/blob/main/" +
    (machine === 226 ? "studies.md" : "docs/workshop.md");
  $("choices").replaceChildren();
  for (const n of [1256, 226]) {
    const link = $("to" + n);
    if (machine === n) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const ex of list.filter((o) => o.machine === machine)) {
    const a = elem("a", ex.name, $("choices"));
    a.href = "#" + ex.id;
    if (id === ex.id) a.setAttribute("aria-current", "page");
  }
  $("source").textContent = source;
  $("heading").textContent = name;
  $("intro").textContent = description;
  $("fields").replaceChildren();
  const inputs = fields.map(([title, value]) => {
    const l = elem("label", title, $("fields"));
    const input = elem(
      Array.isArray(value)
        ? "select"
        : value.includes("\n")
          ? "textarea"
          : "input",
      "",
      l,
    );
    if (Array.isArray(value))
      value.forEach((option) => input.add(new Option(option, option)));
    else {
      input.maxLength = input.tagName === "TEXTAREA" ? 6000 : 512;
      input.value = value;
      input.spellcheck = false;
      input.rows = Math.min(16, value.split("\n").length + 1);
    }
    return input;
  });
  function stop() {
    clearInterval(timer);
    $("remaining").textContent = "";
    inputs.forEach((e) => (e.disabled = false));
    $("clock").disabled = false;
    $("run").disabled = false;
  }
  function execute() {
    stop();
    $("results").replaceChildren();
    $("display").className = "";
    try {
      $("display").textContent = run(...inputs.map((e) => e.value));
    } catch (e) {
      $("results").replaceChildren();
      $("display").className = "error";
      $("display").textContent = e.message;
    }
  }
  $("inputs").onsubmit = (e) => {
    e.preventDefault();
    execute();
  };
  $("reset").onclick = view;
  $("clock").hidden = id !== "transistor";
  $("clock").onclick = () => {
    const seconds = Number(inputs[1].value);
    if (
      !Number.isInteger(seconds) ||
      seconds < 1 ||
      seconds > 300 ||
      !/^\d{3}$/.test(inputs[0].value) ||
      new Set(inputs[0].value).size !== 3
    ) {
      $("remaining").textContent =
        "Use three distinct digits and 1–300 seconds.";
      return;
    }
    inputs.forEach((v, i) => {
      v.disabled = true;
      if (i > 1) v.value = "";
    });
    $("clock").disabled = $("run").disabled = true;
    $("display").textContent = "Type digit keys in the active answer box.";
    $("results").replaceChildren();
    picture(graphics(diagram).lines, [
      [165, -170, "N", 10],
      [165, -139, "P", 10],
      [165, -100, "N", 10],
    ]);
    let question = 0,
      deadline;
    function next() {
      const field = inputs[question + 2];
      if (!field) {
        inputs.forEach((e) => (e.oninput = null));
        execute();
        return;
      }
      deadline = Date.now() + seconds * 1000;
      field.disabled = false;
      field.inputMode = "numeric";
      field.focus();
      const advance = () => {
        field.disabled = true;
        field.oninput = null;
        question++;
        next();
      };
      field.oninput = () => {
        field.value = field.value
          .replace(/\D/g, "")
          .slice(0, [1, 1, 1, 3, 4][question]);
        if (field.value.length === [1, 1, 1, 3, 4][question]) advance();
      };
      field.expire = advance;
    }
    next();
    timer = setInterval(() => {
      const left = Math.ceil((deadline - Date.now()) / 1000);
      $("remaining").textContent =
        "Question " + (question + 1) + " · " + left + " s";
      if (left <= 0) inputs[question + 2]?.expire();
    }, 100);
  };
  execute();
}
window.addEventListener("hashchange", view);
view();
