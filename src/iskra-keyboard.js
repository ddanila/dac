// 007-30 execution 1. Centres measured on museum photograph 702.
// S numbers from 3.040.259 ТО, appendix 1, pp. 16–19. No LAT on this variant.
const switches = [];
function key(sw, x, y, legend, style = "", w = 53) {
  const [main, lower] = legend.split("|");
  switches.push({ sw, x, y, main, lower, style, w });
}
function row(x, y, first, legends) {
  legends
    .split(" ")
    .forEach((label, i) => key(first + i, x + 55 * i, y, label));
}
for (let i = 0; i < 15; i++)
  key(92 + i, 170 + 55 * i, 431, i + 16 + "|" + (i + 1), "rail function");
["ВСТАВКА", "↑", "◀┄", "←", "→", "┄▶", "↓"].forEach((label, i) =>
  key([107, 86, 87, 88, 91, 90, 89][i], 997 + 55 * i, 431, label, i ? "rail" : "rail dark"),
);
key(108, 1406, 431, "RESET", "reset", 81);
row(232, 526, 17, ';|+ 1|! 2|" 3|# 4|¤ 5|% 6|& 7|′ 8|( 9|) 0|π −|=');
key(34, 892, 526, "⇒");
row(260, 580, 45, "Й|J Ц|ЦИКЛ У|U К|K Е|СЕЛЕКТ( Н|N Г|G Ш|[ Щ|] З|Z Х|HEX");
key(29, 865, 580, ":|∗");
row(288, 633, 56, "Ф|F Ы|ВЫВОД В|ВВОД А|Y П|ПЕРЕХ Р|R О|O Л|L Д|D Ж|V Э");
key(30, 893, 633, ".|>");
key(75, 315, 686, "Я|Q");
row(370, 686, 67, "Ч|ПЕЧАТЬ С|S М|STR( И|I Т|СТОП Ь Б Ю|W");
row(810, 686, 31, ",|< /|? —");
key(110, 208, 633, "ФИКСАЦИЯ", "red wide", 108);
key(109, 208, 740, "НИЖНИЙ РЕГИСТР", "wide", 108);
key(16, 586, 740, "", "space", 482);
key(82, 888, 740, "ПУСК", "wide", 107);
["ЗН", "СБРОС", "ПРОГР", "СЧЕТ", "ОСТАН"].forEach((label, i) =>
  key([35, 78, 76, 77, 79][i], 999, 526 + i * 53.5, label, "red"),
);
row(1055, 526, 36, "SIN COS TAN ARC|ГР HYP|РГ");
row(1220, 580, 41, "LN|ABS EXP|INT");
row(1220, 633, 43, "(|∧ )|SQR");
key(12, 1220, 686, "−");
key(13, 1220, 740, "+");
key(14, 1275, 686, "/");
key(15, 1275, 740, "∗");
for (let i = 1; i <= 9; i++)
  key(
    i + 1,
    1055 + 55 * ((i - 1) % 3),
    686 - 53 * Math.floor((i - 1) / 3),
    String(i),
    "round",
  );
key(1, 1082, 740, "0", "round", 105);
key(11, 1165, 740, ".", "round");
["РЕД", "ЛИСТ", "СТЕРЕТЬ СИМВОЛ", "СТЕРЕТЬ ОПЕРАТОР", "№"].forEach((label, i) =>
  key([85, 81, 83, 80, 84][i], 1380, 526 + i * 53.5, label, "red"),
);

// Trainer legends of the 007-30М1. Switch codes come from 007-30 execution 3,
// appendix I. The 1989 keyboard in the Iskra repository's photographs prints
// the same legends. Its strip keeps the contact positions of the 1982 one.
const trainerLabels = new Map();
function legends(first, labels) {
  labels.split(" ").forEach((label, i) => trainerLabels.set(first + i, label));
}
legends(17, ";|+ 1|TRUE 2|NOT 3|# 4|¤ 5|OR 6|AND 7|' 8|( 9|) 0|FALSE −|=");
legends(29, ":|∗ .|> ,|< /|? _ COMMENT");
legends(35, "D-RUN TRAN EDIT ERASE LIST TAPE SUPPRES RECORD ( )");
legends(45, "Й|J Ц|C У|U К|K Е|E Н|N Г|G Ш|[ Щ|] З|Z Х|H");
legends(56, "Ф|F Ы|Y В|W А|A П|P Р|R О|O Л|L Д|D Ж|V Э|EQUIV");
legends(67, "Ч|IMPL С|S М|M И|I Т|T Ь|X Б|B Ю|@ Я|Q");
legends(76, "EXEC TRACE RUN DEBUG LINE DELETE CR/LF CHAR DISPLAY RECALL");
legends(
  86,
  "UNTIL DO CALL|WHILE WRITE(|ВЫВОД( READ(|ВВОД( GO\u00a0TO SUBROUTINE|PROCEDURE FUNCTION|VALUE RETURN|SWITCH STOP|LABEL DIMENSION|ARRAY EXTERNAL|REAL COMMON|INTEGER FORMAT(|BOOLEAN PROGRAM|BEGIN END IF THEN CONTINUE|ELSE FOR := STEP",
);
trainerLabels.set(109, "SHIFT");
trainerLabels.set(110, "SHIFT LOCK");
const trainerLegend = (sw) => (trainerLabels.get(sw) || "").split("|");

// Lettering from the two photographed keyboards. A row is text, the firmware
// it serves ("t", "p" or both) and a style. "low" marks the second register.
// Substitutes draw signs that the lettering font lacks.
const drawn = { "⇒": "=>", "−": "-", "∧": "Λ", "′": "◢" };
const words = (text) => text.split(" ");
function m1Rows({ sw, main, lower, style }) {
  const [t, tLow] = trainerLegend(sw);
  if (sw === 16) return [];
  if (sw === 108) return [[main, "", ""]];
  if (sw >= 86 && sw <= 107)
    return [[t, "t", ""], ...(tLow ? [[tLow, "t", "low"]] : [])];
  if (sw === 33) return [["−", "", "bold"]];
  if (sw === 34) return [[t, "t", ""], [main, "p", "sign"]];
  if (!t || (sw < 34 && t === main && !tLow)) return [[main, "", "bold"]];
  if (sw === 43 || sw === 44)
    return [[t, "t", ""], [main, "p", ""], [lower, "p", "low"]];
  if (sw >= 17 && sw <= 75 && !(sw >= 35 && sw <= 44)) {
    const rows = [[main, "", "bold"]];
    if (lower && (tLow === lower || sw === 24)) rows.push([lower, "", "low"]);
    else {
      if (tLow) rows.push([tLow, "t", "low"]);
      if (lower) rows.push([lower, "p", "low"]);
    }
    // These caps print brackets that neither ROM returns.
    if (sw === 25) rows.push(["[", "none", ""]);
    if (sw === 26) rows.push(["]", "none", ""]);
    return rows;
  }
  // HIP is the spelling on the М1. The 1982 keyboard has HYP.
  return [
    [t, "t", ""],
    ["", "", "rule"],
    ...words(main === "HYP" ? "HIP" : main).map((w) => [w, "p", ""]),
    ...(lower ? [[lower, "p", "low"]] : []),
  ];
}
function firstRows({ sw, main, lower, style }) {
  if (sw === 16) return [];
  if (sw === 33) return [["", "", "bar"]];
  const bold = (sw >= 17 && sw <= 75 && !(sw >= 34 && sw <= 44)) || sw <= 15;
  const rows = words(main).map((w) => [
    w, "", bold ? "bold" : main === "⇒" ? "sign" : "",
  ]);
  if (lower)
    rows.push([lower, "", "low" +
      (style.includes("function") || (bold && lower.length > 2) ? "" : " corner")]);
  return rows;
}

// Pass slide to draw the 007-30М1 with its Т/В switch (Cyrillic).
export function keyboard(panel, dispatch, trainer = false, slide = null) {
  panel.replaceChildren();
  panel.classList.toggle("m1", Boolean(slide));
  panel.classList.toggle("trainer", trainer);
  panel.setAttribute("aria-label", slide ? "Искра 007-30М1" : "Искра 007-30");
  let shift = false,
    locked = false;
  const buttons = new Map();
  function modifiers() {
    buttons.get(109).setAttribute("aria-pressed", String(shift));
    buttons.get(110).setAttribute("aria-pressed", String(locked));
    panel.classList.toggle("lower", shift || locked);
    panel.classList.toggle("locked", locked);
  }
  function clear() {
    shift = locked = false;
    modifiers();
  }
  for (const item of [...switches].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const { sw, x, y, style, w } = item;
    const p7 = [item.main || "Пробел", item.lower];
    const alt = trainerLabels.has(sw) ? trainerLegend(sw) : p7;
    const name = ([main, lower]) => main + (lower ? " / " + lower : "");
    const active = trainer ? alt : p7;
    const other = trainer ? p7 : alt;
    const button = document.createElement("button");
    buttons.set(sw, button);
    button.type = "button";
    button.dataset.switch = sw;
    button.className = style;
    if (slide && sw >= 92 && sw <= 107) button.classList.add("dark");
    button.setAttribute("aria-label", active[0]);
    button.title = "S" + sw + " · " + name(active) +
      (slide && name(other) !== name(active)
        ? " · " + (trainer ? "П7 " : "trainer ") + name(other)
        : "");
    button.style.left = (x - 70 - w / 2) / 14 + "%";
    button.style.top =
      (y - 350 - (sw >= 86 && sw <= 108 ? 30 : 26)) / 4.6 + "%";
    button.style.width = w / 14 + "%";
    const cap = document.createElement("span");
    const rows = slide ? m1Rows(item) : firstRows(item);
    cap.dataset.rows = rows.length;
    const rail = sw >= 86 && sw <= 107;
    if (sw >= 45 && sw <= 75) cap.classList.add("letter");
    const room = (w / 14) * (rail ? 0.86 : 0.68);
    const lines = rows.filter(([text]) => text).length;
    const tight = lines > 2;
    const split = words(item.main);
    for (const [text, set, kind] of rows) {
      const line = document.createElement("small");
      line.className = kind;
      if (set === "none" || (set && slide && set !== (trainer ? "t" : "p")))
        line.classList.add("idle");
      line.textContent = drawn[text] ?? text;
      if (/[↑←→↓◀▶]/.test(text)) line.classList.add("arrow");
      if (text === "′") line.classList.add("mark");
      // Keep long words on the cap. Glyphs average 0.6 em. Words of one
      // legend and both lines of the strip share a size.
      const group = rail ? rows.map((r) => r[0]) : split.includes(text) ? split : [text];
      const length = Math.max(...group.map((s) => (drawn[s] ?? s).length), 1);
      if (text === "∗") line.classList.remove("bold");
      const size = text === "∗" ? (sw === 15 ? 1.7 : 1.05)
        : kind.includes("bold") ? (tight ? 1.02 : 1.2)
        : kind.includes("sign") ? (rows.length > 1 ? 1.2 : 1.7)
        : text === "′" ? 0.55
        : /[↑←→↓◀▶]/.test(text) ? 1.4
        : w > 60 ? (tight ? 0.86 : 0.95) : tight ? 0.76 : 0.84;
      line.style.fontSize =
        Math.min(size, room / (length * 0.62)).toFixed(2) + "cqw";
      cap.append(line);
    }
    button.append(cap);
    button.onclick = () => {
      if (sw === 109) {
        if (locked) clear();
        else shift = !shift;
      } else if (sw === 110) {
        locked = !locked;
        shift = false;
      } else {
        dispatch(sw, shift || locked);
        shift = false;
        if (sw === 108) locked = false;
      }
      modifiers();
    };
    panel.append(button);
  }
  // The manual lists an АЛ102ВМ diode in §6.3. Its place between the two
  // register keys suggests that it shows the lock.
  const lamp = document.createElement("i");
  lamp.className = "lamp";
  lamp.title = "Indicator diode. We assume that it shows the register lock.";
  panel.append(lamp);
  const mode = document.createElement(slide ? "input" : "i");
  mode.className = slide ? "mode" : "cover";
  mode.style.left = (183 - 70 - 12) / 14 + "%";
  mode.style.top = (556 - 350 - 26) / 4.6 + "%";
  if (slide) {
    mode.type = "checkbox";
    mode.setAttribute("role", "switch");
    mode.checked = trainer;
    mode.setAttribute("aria-label", "Trainer firmware (Т/В switch)");
    mode.title = "Т · trainer / В · П7. Switching clears RAM.";
    mode.onchange = () => slide(mode.checked);
  }
  panel.append(mode);
  clear();
  return clear;
}
