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
  key([107, 86, 87, 88, 91, 90, 89][i], 997 + 55 * i, 431, label, "rail"),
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

export function keyboard(panel, dispatch) {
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
  for (const { sw, x, y, main, lower, style, w } of switches.sort(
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
  clear();
  return clear;
}
