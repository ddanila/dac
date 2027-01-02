// © LLM, Danila Sukharev, 2027. Modern exhibit for Информатика и образование.
import {
  star,
  printedTest,
  models,
  rewrite,
  questions,
  grade,
  worksheet,
  sample,
  beetle,
  tapes,
  correct,
  estimates,
  accuracy,
  benchmark,
  arrayBenchmark,
} from "./iskra-ino.mjs";
import {
  exam,
  shuffle,
  score,
  drawing,
  channels,
  route,
  basic,
  sampleBasic,
} from "./iskra-mpss.mjs";
import programs from "./iskra-ino.json";

const el = (id) => document.getElementById(id);
el("printed-test").textContent = printedTest;
function choose(id, items, run) {
  items.forEach((s, i) => el(id).add(new Option(s, i)));
  el(id).onchange = () => run(el(id).selectedIndex);
  el(id).onchange();
}
function submit(id, run) {
  el(id).onsubmit = (e) => {
    e.preventDefault();
    run();
  };
}
function control(id, left, right) {
  const range = el(id);
  for (const [button, delta] of [
    [left, -1],
    [right, 1],
  ])
    el(button).onclick = () => {
      range.value = Number(range.value) + delta;
      range.oninput();
    };
  return (list, paint, end = false) => {
    range.max = list.length - 1;
    range.value = end ? range.max : 0;
    range.oninput = () => {
      const i = +range.value;
      el(left).disabled = i === 0;
      el(right).disabled = i === list.length - 1;
      paint(list[i], i);
    };
    range.oninput();
  };
}
const plotSteps = control("step", "back", "next");
function draw() {
  const { frames, path, source, centre } = star(
    ...["a", "b", "c"].map((k) => +el(k).value),
  );
  const size =
    Math.max(
      10,
      ...path.map(([x, y]) =>
        Math.max(Math.abs(x - centre[0]), Math.abs(y - centre[1])),
      ),
    ) * 1.15;
  const svg = el("plot"),
    marker = svg.querySelector("circle");
  svg.setAttribute("viewBox", [-size, -size, 2 * size, 2 * size].join(" "));
  marker.setAttribute("r", size / 45);
  const points = [centre, ...path].map(([x, y]) =>
    [x - centre[0], centre[1] - y].join(","),
  );
  plotSteps(
    frames,
    (f, i) => {
      svg
        .querySelector("polyline")
        .setAttribute("points", points.slice(0, f.segments + 1).join(" "));
      marker.style.display = i < 3 || i >= frames.length - 2 ? "none" : "";
      marker.setAttribute("cx", f.x - centre[0]);
      marker.setAttribute("cy", centre[1] - f.y);
      el("reading").textContent = [
        i + 1 + " / " + frames.length,
        f.segments + " strokes",
        "heading " + f.heading.toFixed(1) + "°",
        "D = " + (f.d ?? "—"),
      ].join(" · ");
      const trace = el("trace");
      trace.textContent = frames
        .slice(0, i + 1)
        .map(
          ({ line, value }) =>
            String(line).padStart(2) +
            " " +
            source[line - 1].padEnd(24) +
            (value === undefined
              ? ""
              : Number(value).toFixed(Math.abs(value) >= 10 ? 2 : 3)),
        )
        .join("\n");
      trace.scrollTop = trace.scrollHeight;
    },
    true,
  );
}
submit("call", draw);
el("call").onreset = () => setTimeout(draw, 0);
draw();

function table(id, rows) {
  const t = document.createElement("table");
  for (const [i, row] of rows.entries()) {
    const tr = t.insertRow();
    row.forEach((value, j) => {
      const cell = document.createElement(!j || !i ? "th" : "td");
      cell.textContent = value;
      tr.append(cell);
    });
  }
  el(id).replaceChildren(t);
}
function apply() {
  const m = models[el("model").selectedIndex];
  try {
    const rows = rewrite({ ...m, input: el("input").value });
    table(
      "table",
      rows
        .map((row, i) => [
          i ? m.rules[i - 1] : "Input",
          ...row.map((word, j) => (i && rows[i - 1][j] === word ? "—" : word)),
        ])
        .concat([["Result", ...rows.at(-1)]]),
    );
  } catch (e) {
    el("table").textContent = e.message;
  }
}
submit("rewrite", apply);
choose(
  "model",
  models.map((m) => m.title),
  (i) => {
    el("classes").textContent = Object.entries(models[i].classes)
      .map(([k, v]) => k + " = " + v)
      .join(" · ");
    el("rule-source").textContent =
      models[i].source ?? "В. Манзюра and Д. Шмелев · 1989 № 1 · pp. 66–70";
    el("rule-hint").textContent = models[i].title.startsWith("Stress")
      ? "The first -ент model marks some words twice. Compare the correction, where * protects exceptions until the last rule deletes it. In -метр the two marks in килогра′ммоме′тр are printed in rule 6."
      : "";
    el("input").value = models[i].input;
    apply();
  },
);
el("answer").oninput = () => {
  const { score, matched, missed, penalties } = grade(
    el("question").selectedIndex,
    el("answer").value,
  );
  el("score").textContent = [
    Math.round(score * 100) + "%",
    "Found " + (matched.join(", ") || "—"),
    "Missing " + (missed.join(", ") || "—"),
    "Penalty " + (penalties.join(", ") || "—"),
  ].join(" · ");
};
choose(
  "question",
  questions.map((q) => q[0]),
  (i) => {
    el("answer").value = questions[i][1];
    el("answer").oninput();
  },
);
function summarize() {
  try {
    const { rows, sum, mean, rms } = worksheet(
      el("records").value,
      el("sort").value,
      +el("minimum").value,
    );
    table("sheet", [
      ["Name", "Width", "Height", "Area"],
      ...rows.map((r) => [r.name, r.w, r.h, r.area]),
    ]);
    el("stats").textContent = rows.length
      ? "Sum " + sum + " · Mean " + mean.toFixed(3) + " · RMS " + rms.toFixed(6)
      : "No matching rows";
  } catch (e) {
    el("stats").textContent = e.message;
    el("sheet").replaceChildren();
  }
}
el("records").value = sample;
for (const k of ["records", "sort", "minimum"]) el(k).oninput = summarize;
summarize();

const actions = control("frame", "prev", "forward");
function run() {
  const i = el("task").selectedIndex;
  try {
    const frames =
      i < 3
        ? beetle(el("task").selectedOptions[0].text, el("reverse").checked)
        : correct(tapes[i - 3][0], el("tape").value);
    actions(frames, (f, n) => {
      el("grid").textContent =
        f.grid ??
        " " +
          f.text +
          " \n" +
          " ".repeat(f.head + 1) +
          "▲\nЯЩИК  " +
          (f.box || "·");
      el("op").textContent = n + 1 + " / " + frames.length + " · " + f.op;
    });
  } catch (e) {
    actions([null], () => {
      el("grid").textContent = e.message;
      el("op").textContent = "";
    });
  }
}
choose("task", ["дом", "лесенка", "полет", ...tapes.map((t) => t[0])], (i) => {
  el("flip").hidden = i !== 0 && i !== 2;
  el("tape").hidden = i < 3;
  el("tape").value = tapes[i - 3]?.[1] ?? "";
  run();
});
submit("procedure", run);
el("reverse").onchange = run;
for (const key of ["yes", "no"])
  el(key).onclick = () => {
    el("reply").textContent =
      (key === "no" ? "Correct. " : "Try again. ") +
      "The diagonals meet at right angles, but the upper and lower sides differ in length.";
    el("kite").removeAttribute("hidden");
  };
el("dates").onchange = () =>
  (el("date-result").textContent = [
    "",
    "Try again",
    "Correct · option 2",
    "Try again",
  ][el("dates").selectedIndex]);
choose(
  "problem",
  estimates.map((_, i) => "Task " + (i + 1)),
  (i) => {
    el("prompt").textContent = estimates[i][0];
    el("values").value = "";
    el("grade").textContent = "";
  },
);
submit("guess", () => {
  const target = estimates[el("problem").selectedIndex][1],
    values = el("values").value.trim().split(/\s+/).map(Number);
  el("grade").textContent =
    values.length === target.length && values.every(Number.isFinite)
      ? target
          .map(
            (x, i) =>
              accuracy(values[i], x) + " · target " + Number(x.toFixed(4)),
          )
          .join(" / ")
      : "Enter " + target.length + " decimal value(s).";
});
el("seats").oninput = () => {
  const n = +el("seats").value;
  el("cost").textContent =
    n +
    " students + teacher · 1030s at exercise prices " +
    (n + 1) * 10000 +
    " ₽ · 1031 network at advertised prices " +
    (15000 + n * 6000) +
    " ₽";
};
el("seats").oninput();
el("run-bench").onclick = () => {
  const r = benchmark(Math.random);
  el("results").textContent =
    "|1010 − S/5|  " +
    r.error +
    "\n|1000 − R|\n50 R=RND(1)    " +
    r.printed.toFixed(5) +
    "\n50 R=R+RND(1)  " +
    r.accumulated.toFixed(5);
};
el("run-bench").onclick();
for (const p of programs) {
  const a = document.createElement("a");
  a.href = "iskra-1256.html?program=" + p.id;
  a.textContent =
    (p.kind === "modern" ? "Modern" : "Adapted") + " · " + p.title;
  const credit = document.createElement("small");
  credit.className = "byline";
  credit.textContent = p.credit;
  el("programs").append(a, document.createTextNode(p.corrections), credit);
}

const budget = el("seats").oninput;
let positions = [];
function stations() {
  const lessons = ["Диалог", "Глазомер", "Зачёт", "Done"];
  table("network", [
    ["Station", "Current lesson", "Action"],
    ...positions.map((step, i) => [i + 1, lessons[step], ""]),
  ]);
  positions.forEach((step, i) => {
    const button = document.createElement("button");
    button.textContent = "Advance " + (i + 1);
    button.disabled = step === 3;
    button.onclick = () => {
      positions[i]++;
      stations();
    };
    el("network").querySelector("table").rows[i + 1].cells[2].append(button);
  });
}
el("queue").onclick = () => {
  positions = Array(+el("seats").value).fill(0);
  stations();
};
el("seats").oninput = () => {
  budget();
  el("queue").onclick();
};
el("round").onclick = () => {
  positions = positions.map((i) => Math.min(3, i + 1));
  stations();
};
el("queue").onclick();
el("raster").onchange = () => {
  const [w, h] = el("raster").value.split(" × ").map(Number);
  el("bytes").textContent =
    (w * h) / 8 +
    " bytes · " +
    (((w * h) / 8 / 65536) * 100).toFixed(2) +
    "% of RAM";
};
el("raster").onchange();

const array = arrayBenchmark();
el("array").textContent =
  array.calls +
  " calls · " +
  array.stores +
  " writes · final cells " +
  array.cells.join(" / ");
el("station").onchange = () => {
  [...el("work").children].forEach(
    (panel, i) => (panel.hidden = i !== el("station").selectedIndex),
  );
};
const quiz = [
  ["Formula of methane", "CH4"],
  ["Carbon atoms in propane", "3"],
  ["Formula of ethene", "C2H4"],
  ["Hydrogen atoms in ethane", "6"],
  ["Formula of butane", "C4H10"],
];
let question, correctCount;
el("restart").onclick = () => {
  question = correctCount = 0;
  el("exercise").textContent = quiz[0][0];
  el("response").value = "";
  el("chem").hidden = false;
  el("mark").textContent = "";
};
el("restart").onclick();
submit("chem", () => {
  const key = quiz[question][1];
  const ok = el("response").value.trim().toUpperCase() === key;
  if (ok) correctCount++;
  question++;
  el("mark").textContent =
    (ok ? "Correct" : "Expected " + key) +
    " · " +
    correctCount +
    " / " +
    question;
  el("response").value = "";
  if (question === quiz.length) el("chem").hidden = true;
  else el("exercise").textContent = quiz[question][0];
});
const cases = [
  ["101", "Delivery", "Pending"],
  ["102", "Quality", "Pending"],
  ["103", "Terms", "Pending"],
];
function register() {
  table("cases", [["ID", "Dispute", "Reply"], ...cases]);
}
register();
submit("file", () => {
  const record = cases.find((row) => row[0] === el("number").value.trim());
  if (record) record[2] = "Filed";
  el("filing").textContent = record
    ? "Matched " + record[0]
    : "No matching number. Manual search required.";
  register();
});
const devices = [
  ["Г3-110", "1234.5678 kHz · 1.23 V"],
  ["Б5-43", "−1.23 V · −0.15 A"],
  ["Г6-28", "1.5 kHz · 1.2 V"],
  ["Ч3-54", "—"],
  ["В7-23 DC", "—"],
  ["В7-23 AC", "—"],
  ["Ф2-16", "−90.5°"],
  ["С4-48", "—"],
];
choose(
  "device",
  devices.map(([name]) => name),
  (i) => (el("setting").textContent = devices[i][1]),
);
el("elapsed").oninput = () => {
  const t = +el("elapsed").value;
  el("state").textContent =
    t +
    " min · " +
    [5, 20, 35]
      .map((limit) => limit + " min " + (t >= limit ? "✓" : "…"))
      .join(" · ");
};
el("elapsed").oninput();

function clearReport() {
  el("grade-result").textContent = "";
  el("grade-sheet").replaceChildren();
  el("print-grade").hidden = true;
}
function newPaper() {
  clearReport();
  el("paper").replaceChildren(
    ...exam.map(([prompt, weight, ...choices], i) => {
      const field = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = prompt + " (" + weight + " pt)";
      field.append(legend);
      for (const answer of shuffle(choices)) {
        const label = document.createElement("label"),
          radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "q" + i;
        radio.value = answer;
        radio.required = true;
        label.append(radio, " " + answer);
        field.append(label);
      }
      return field;
    }),
  );
}
el("reshuffle").onclick = newPaper;
submit("lottery-form", () => {
  const form = new FormData(el("lottery-form"));
  const result = score(exam.map((_, i) => form.get("q" + i)));
  el("grade-result").textContent =
    result.earned +
    " / " +
    result.total +
    " points · grade " +
    result.grade.toFixed(2);
  el("print-grade").hidden = false;
  table("grade-sheet", [
    ["Question", "Answer", "Key", "Points"],
    ...result.rows,
  ]);
});
el("paper").onchange = clearReport;
el("print-grade").onclick = () => window.print();
newPaper();

const pen = control("pen", "pen-back", "pen-next");
function plotSheet() {
  const format = el("format").value,
    kind = el("document-kind").value;
  el("sheet-number").disabled = kind === "drawing";
  const { width, height, lines, routines, stamp, size, left, top } = drawing(
    format,
    kind,
    el("sheet-number").selectedIndex === 0,
  );
  el("dispatch").textContent =
    routines.map((n) => "П" + n).join(" → ") +
    " · STAMP" +
    stamp +
    " · 185 × " +
    size +
    " mm";
  const svg = el("blueprint");
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.setAttribute("width", width + "mm");
  svg.setAttribute("height", height + "mm");
  svg.replaceChildren(
    ...lines.map((coords) => {
      const line = document.createElementNS(svg.namespaceURI, "line");
      ["x1", "y1", "x2", "y2"].forEach((key, i) =>
        line.setAttribute(key, coords[i]),
      );
      line.setAttribute("stroke", "#143e42");
      line.setAttribute("stroke-width", ".45");
      return line;
    }),
  );
  const description = document.createElementNS(svg.namespaceURI, "desc");
  description.textContent =
    "Modern geometry © LLM, Danila Sukharev, 2027. Adapted from С. А. Михайлов, МПСС 1988 № 4, pp. 69–70.";
  svg.prepend(description);
  const title = document.createElementNS(svg.namespaceURI, "text");
  title.textContent = el("drawing-id").value;
  title.setAttribute("x", left + 100);
  title.setAttribute("y", top + 9);
  title.setAttribute("text-anchor", "middle");
  title.setAttribute("font-size", "4");
  title.setAttribute("font-family", "monospace");
  svg.append(title);
  el("save-sheet").href =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(svg));
  pen(
    lines,
    ([x, y, u, v], i) => {
      title.setAttribute(
        "visibility",
        i === lines.length - 1 ? "visible" : "hidden",
      );
      Array.from(svg.querySelectorAll("line")).forEach((line, j) => {
        line.setAttribute("visibility", j <= i ? "visible" : "hidden");
        line.setAttribute("stroke", j === i ? "#a53320" : "#143e42");
      });
      el("pen-position").textContent =
        i +
        1 +
        " / " +
        lines.length +
        "\n(" +
        x +
        ", " +
        y +
        ") → (" +
        u +
        ", " +
        v +
        ")";
    },
    true,
  );
}
for (const id of ["format", "document-kind", "sheet-number"])
  el(id).onchange = plotSheet;
el("drawing-id").oninput = plotSheet;
plotSheet();

function showRoute() {
  const ports = route(el("channel").selectedIndex);
  el("signal").replaceChildren(
    ...(el("return-path").checked ? ports.restore : ports.read).map((label) => {
      const li = document.createElement("li");
      li.textContent = label;
      return li;
    }),
  );
}
choose(
  "channel",
  channels.map(([key, name]) => key + " · " + name),
  showRoute,
);
el("return-path").onchange = showRoute;

const editor = el("basic-source");
function execute() {
  try {
    el("basic-result").textContent = basic(editor.value).join("\n") || "OK";
  } catch (error) {
    el("basic-result").textContent = error.message;
    editor.focus();
    editor.setSelectionRange(error.offset, error.offset + 1);
  }
}
for (const keyword of ["LET", "PRINT", "GOTO", "END"]) {
  const button = document.createElement("button");
  button.textContent = keyword;
  button.onclick = () => {
    editor.setRangeText(
      keyword + " ",
      editor.selectionStart,
      editor.selectionEnd,
      "end",
    );
    editor.focus();
    el("basic-result").textContent = "";
  };
  el("keywords").append(button);
}
editor.oninput = () => {
  el("basic-result").textContent = "";
};
el("run-basic").onclick = execute;
el("reset-basic").onclick = () => {
  editor.value = sampleBasic;
  execute();
};
el("reset-basic").onclick();
