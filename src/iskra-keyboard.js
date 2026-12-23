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
legends(29, ":|* .|> ,|< /|? _ COMMENT");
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
function trainerKey(key) {
  const { sw } = key;
  if (!trainerLabels.has(sw)) return key;
  const [main, lower] = trainerLabels.get(sw).split("|");
  const cap = { ...key, main, lower };
  if (sw >= 86 && sw <= 107) {
    cap.style = "rail" + (lower ? " function" : "") + (sw >= 92 ? " dark" : "");
  }
  return cap;
}

// Pass slide to draw the 007-30М1 with its T/R switch.
export function keyboard(panel, dispatch, trainer = false, slide = null) {
  panel.replaceChildren();
  panel.classList.toggle("m1", Boolean(slide));
  panel.setAttribute("aria-label", slide ? "Искра 007-30М1" : "Искра 007-30");
  panel.classList.toggle("trainer", trainer);
  const layout = trainer ? switches.map(trainerKey) : switches.slice();
  let shift = false,
    locked = false;
  const buttons = new Map();
  function modifiers() {
    buttons.get(109).setAttribute("aria-pressed", String(shift));
    buttons.get(110).setAttribute("aria-pressed", String(locked));
    panel.classList.toggle("lower", shift || locked);
  }
  function clear() {
    shift = locked = false;
    modifiers();
  }
  for (const { sw, x, y, main, lower, style, w } of layout.sort(
    (a, b) => a.y - b.y || a.x - b.x,
  )) {
    const button = document.createElement("button");
    buttons.set(sw, button);
    button.type = "button";
    button.dataset.switch = sw;
    const label = main || "Пробел";
    button.className = style;
    button.setAttribute("aria-label", label);
    button.title = "S" + sw + " · " + label + (lower ? " / " + lower : "");
    if (trainer && Math.max(main.length, lower?.length || 0) > 5)
      button.classList.add("compact");
    if (main.length > 2) button.classList.add("word");
    if (main.includes(" ")) button.classList.add("double");
    button.style.left = (x - 70 - w / 2) / 14 + "%";
    button.style.top =
      (y - 350 - (sw >= 86 && sw <= 108 ? 30 : 26)) / 4.6 + "%";
    button.style.width = w / 14 + "%";
    const cap = document.createElement("span");
    cap.textContent = main;
    button.append(cap);
    if (lower) {
      const sub = document.createElement("small");
      if (!style.includes("function")) button.classList.add("secondary");
      if (lower.length > 2) sub.classList.add("long");
      sub.textContent = lower;
      cap.append(sub);
    }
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
  if (slide) {
    const mode = document.createElement("input");
    mode.type = "checkbox";
    mode.setAttribute("role", "switch");
    mode.className = "mode";
    mode.checked = trainer;
    mode.setAttribute("aria-label", "Trainer firmware (T/R switch)");
    mode.title = "T · trainer / R · П7. Switching clears RAM.";
    mode.style.left = (183 - 70 - 12) / 14 + "%";
    mode.style.top = (556 - 350 - 26) / 4.6 + "%";
    mode.onchange = () => slide(mode.checked);
    panel.append(mode);
  }
  clear();
  return clear;
}
