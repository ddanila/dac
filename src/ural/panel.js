// Original front elevation. Lamp numbering follows Zhdanyuk fig. 6, Z22.
const tau = 2 * Math.PI;
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const label = (x, y, text, size = 13, tracking = 0) =>
  `<text x="${x}" y="${y}" font-size="${size}" letter-spacing="${tracking}">${text}</text>`;
const dot = (x, y, r, fill) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const screw = (x, y) =>
  `<g transform="translate(${x} ${y}) rotate(-35)">${dot(0, 0, 6, "#232e2e")}${dot(0, -1, 5, "#bab8a6")}<path d="M-4 -1H4" stroke="#494d44" stroke-width="2"/></g>`;
function lamp(id, x, y, caption) {
  return `<g id="lamp-${id}" class="bulb" transform="translate(${x} ${y})">
    <use href="#socket"/><circle class="glass" r="9" fill="#232e2b"/>
    <path d="M-6 -3Q-3 -8 3 -6" fill="none" stroke="#eee6ce" opacity=".58" stroke-width="2"/>
    ${caption
      .split("/")
      .map((line, i) =>
        label(0, 26 + i * 10, line, i || caption.includes("/") ? 8.6 : 12),
      )
      .join("")}</g>`;
}
function bank(id, width, x, y, early = false) {
  return repeat(width, (i) => {
    const bit = width - 1 - i;
    const pos =
      x + i * 33 + 12 * (Math.floor((width - 1) / 3) - Math.floor(bit / 3));
    return (
      lamp(
        id + "-" + bit,
        pos,
        y,
        (bit === 35 && id === "r") || bit === 36
          ? "ЗНАК"
          : id === "command" && bit === 17 && early
            ? ""
            : String(bit + 1),
      ) +
      (bit % 3 === 0
        ? `<text class="octal" id="digit-${id}-${bit / 3}" x="${pos - 16.5 * Math.min(2, width - bit - 1)}" y="${y + 41}" font-size="15" font-weight="bold"></text>`
        : "")
    );
  });
}
// A guide frames the lamps that show the last and the next command.
const frame = (id, x, width) =>
  `<rect class="frame ${id}" x="${x - 20}" y="311" width="${width + 40}" height="66" rx="8"/>`;
const knob = (id, x, fill, mark) =>
  `<g id="knob-${id}" class="knob-button" role="button" tabindex="0" transform="translate(${x} 47)"><title></title>
    <circle class="hit" r="16" fill="transparent"/><g class="cap">${dot(0, 0, 10, "#1b2425")}${dot(0, 0, 9, "#b9b8ae")}${dot(0, 0, 6.5, fill)}<path d="${mark}" fill="none" stroke="#7c352d" stroke-width="1.3"/></g></g>`;
// The 1959 dial follows photographs of the machine, the 1957 one M329.
function stopwatch(early) {
  const r = early ? 17 : 23;
  const at = (i, d) => [Math.sin((tau * i) / 12) * d, -Math.cos((tau * i) / 12) * d];
  return `<g transform="translate(0 ${early ? 29 : 31})">
    <circle class="subdial" r="${r}" stroke="#dad2b9" fill="none"/>
    ${repeat(early ? 12 : 60, (i) => `<path d="M0 ${-r}v${early || i % 5 ? 2 : 3}" transform="rotate(${i * (early ? 30 : 6)})" stroke="#d7d2b9" stroke-width="${early ? 1 : 0.6}"/>`)}
    ${early ? label(0, -7, "60", 6) + label(-10, 2, "45", 6) + label(10, 2, "15", 6) + label(0, 13, "30", 6) : repeat(12, (i) => label(at(i, 17)[0], at(i, 17)[1] + 1.8, i * 5, 5)) + '<path id="watch-arc" d="M-10.5 3A10.5 10.5 0 0 1 10.5 3" fill="none" stroke="none"/><text font-size="4.4"><textPath href="#watch-arc" startOffset="50%">СЕКУНДОМЕР</textPath></text>'}
    <path id="hand-watch-minute" stroke="#e9ddbd" stroke-width="2" d="M0 3V${early ? -9 : -13}"/><path id="hand-watch" stroke="#e9ddbd" d="M0 5V${3 - r}"/>${dot(0, 0, 1.5, "#c7c3ad")}</g>`;
}
function clock(early) {
  return `<g class="clock" transform="translate(740 403) scale(.88)">
    <path fill="${early ? "#bcb7a1" : "#2b2d2e"}" stroke="${early ? "#262c29" : "#191d1e"}" stroke-width="3" d="M-69 27A74 74 0 1 1 69 27Q99 59 59 60Q0 96 -59 60Q-99 59 -69 27"/>
    ${dot(0, 1, 71, "#1b2425")}${dot(0, 0, 67, "#aeab97")}${dot(0, 0, 64, "#141b1d")}
    ${repeat(60, (i) => `<path d="M0 -61v${i % 5 ? 3 : 7}" transform="rotate(${6 * i})" stroke="#f0ebd4" stroke-width="${i % 5 ? 1 : 2}"/>`)}
    ${repeat(12, (i) => (i === 6 ? "" : label(Math.sin((tau * i) / 12) * 47, 5 - Math.cos((tau * i) / 12) * 47, i || 12, 14)))}
    <title>Clock · times a program · your local time · Z16</title>${stopwatch(early)}
    <path id="hand-hour" stroke="#e9ddbd" stroke-width="5" d="M0 5V-30"/><path id="hand-minute" stroke="#e9ddbd" stroke-width="3" d="M0 7V-44"/><path id="hand-second" stroke="#e9ddbd" stroke-width="1.2" d="M0 12V-57"/>
    ${dot(0, 0, 4, "#c7c3ad")}${knob("set", -68, early ? "#aaa799" : "#a3372c", "")}${knob("watch", 68, "#aaa799", "M4 1A4 4 0 1 0 -4 1M-6 -1L-4 1.5L-1.5 0")}</g>`;
}
const modes = [
  ["record", "ЗАПИСЬ/НА НМЛ"],
  ["play", "ВОСПРОИЗВ./С НМЛ"],
  ["read", "СЧИТЫВАНИЕ/С НПЛ"],
  ["print", "ПЕЧАТЬ/РЕЗУЛЬТАТОВ"],
  ["heater", "ПОДОГРЕВ/МБ"],
  ["list", "I ПЕЧАТЬ/ПРОГРАММЫ"],
  ["trace", "II ПЕЧАТЬ/ПРОГРАММЫ"],
  ["repeat", "МНОГОКРАТНАЯ/ВЫДАЧА"],
  ["stop", "ОСТАНОВКА/ "],
  ["power", "НЕИСПРАВНОСТЬ/ПИТАНИЯ"],
  ["mag", "ОБРАЩЕНИЕ/К НМЛ"],
  ["punch", "ОБРАЩЕНИЕ/К НПЛ"],
  ["service", "ПРОФКОНТРОЛЬ/ "],
  ["hold", "БЛОКИРОВКА/СБРОСА РГК"],
  ["lock", "БЛОКИРОВКА/ЗАПИСИ МБ"],
  ["protect", "БЛОКИРОВКА/ЗАПИСИ НМЛ"],
  ["block", "БЛОКИРОВКА/φ"],
];
// Smolnikov II.7 (M329). One magnetic indicator and a perforator.
const earlyModes = [
  ["tape", "ЗАПИСЬ/ВОСПРОИЗВЕДЕ-/НИЯ С НМЛ"],
  ...modes.slice(2, 4),
  ["perforation", "ПЕРФОРИ-/РОВАНИЕ"],
  ...modes.slice(5, 12),
  ["service", "ПРОФ-/КОНТРОЛЬ"],
  ["hold", "БЛОКИРОВКА/СБРОСА РГ/КОМАНД"],
  ["lock", "БЛОКИРОВКА/ЗАПИСИ НМБ"],
  ...modes.slice(15),
];
export function panel(early = false, book = false) {
  const socket = book
    ? '<path fill="none" stroke="#30291f" stroke-width="1.6" d="M-16 0l8 -14h16l8 14 -8 14h-16Z"/><circle r="13" fill="none" stroke="#30291f"/>'
    : (early
        ? '<path fill="#bbbcae" stroke="#1b2624" stroke-width="2" d="M-16 0l8 -14h16l8 14 -8 14h-16Z"/>'
        : dot(0, 2, 16, "#222c2d") + dot(0, 0, 15, "#bbbcae")) +
      dot(0, 0, 13, "#595d55") +
      dot(0, 0, 11, "#aba796");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1480 492" role="group" aria-label="Урал — панель сигнализации" font-family="Arial, sans-serif" fill="#eee7cd" text-anchor="middle">
    <defs><g id="socket">${socket}</g></defs>
    <rect width="1480" height="492" rx="${book ? 0 : 14}" fill="#666f68"/>
    <rect x="17" y="13" width="1446" height="466" rx="32" fill="#3c4846" stroke="#273532" stroke-width="4"/>
    ${book ? dot(11, 60, 8, "none") + dot(1469, 60, 8, "none") : [30, 1450].map((x) => [24, 468].map((y) => screw(x, y)).join("")).join("")}
    ${early ? '<rect x="24" y="20" width="1432" height="452" rx="26" fill="none" stroke="#bfbca6"/>' : repeat(11, (i) => screw(166 + i * 114, 23))}
    ${label(746, 43, "СУММАТОР", 16, 49)}${bank("s", 37, 67, 68)}
    ${label(731, 132, "РЕГИСТР АРИФМЕТИЧЕСКОГО УСТРОЙСТВА", 16, 20)}${lamp("r-35", 67, 157, "ЗНАК")}${bank("r", 35, 145, 157)}
    ${label(746, 220, "КОНТРОЛЬНЫЙ РЕГИСТР", 16, 21)}${bank("control", 36, 100, 245)}
    ${label(137, 306, "НОМЕР ОПЕРАЦИИ", 14, 2)}${bank("op", 5, 65, 331)}${frame("ran", 65, 144)}
    ${label(458, 306, "СЧЁТЧИК КОМАНД", 16, 11)}${bank("pc", 11, 270, 331)}
    ${lamp("phi", 720, 293, "φ")}${lamp("omega", 760, 293, "ω")}
    ${label(1122, 306, "РЕГИСТР КОМАНД", 16, 15)}${bank("command", 18, early ? 805 : 820, 331, early)}${frame("next", early ? 805 : 820, 621)}
    ${clock(early)}${label(356, early ? 388 : 394, "РЕЖИМЫ РАБОТЫ", 15, 24)}
    ${label(945, early ? 388 : 394, "ПРИЧИНЫ ОСТАНОВКИ", 14, 3)}${label(1260, early ? 388 : 394, "НЕ ВЫКЛЮЧЕНО", 14, 9)}
    ${early ? earlyModes.map(([id, text], i) => lamp(id, [80, 159, 236, 313, 391, 469, 549, 629, 852, 940, 1028, 1105, 1180, 1255, 1330, 1405][i], 419, text)).join("") : modes.map(([id, text], i) => lamp(id, i < 9 ? 76 + i * 70 : i < 12 ? 850 + (i - 9) * 94 : 1120 + (i - 12) * 73, 425, text)).join("")}
  </svg>`;
}
