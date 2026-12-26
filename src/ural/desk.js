const el = (id) => document.getElementById(id);
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const switchNames = [
  [2, "Запись МБ", "Inhibit drum writing", 4],
  [4, "Стоп НПЛ", "Stop on punched access", 5],
  [5, "Стоп НМЛ", "Stop on magnetic access", 5],
  [3, "Запись НМЛ", "Inhibit magnetic writing", 5],
  [9, "Повтор", "Repeat command", 6],
  [10, "Блок. РГК", "Hold command", 6],
  [11, "По тактам", "Split arithmetic step", 6],
  [12, "Десятичная", "Panel decimal", 9],
  [13, "Дец. печать", "Printer decimal", 9],
  [14, "Перфорация", "Punch output", 9],
  [17, "Счёт групп", "Count output groups", 10],
];
const actions = [
  [1, "Начальный пуск", "Initial start", 19],
  [4, "Начальный сброс", "Initial reset", 5],
  [3, "Остановка", "Stop", 5],
  [2, "Пуск", "Run", 5],
  [5, "Однотактный режим", "Single step", 6],
  [7, "Пропуск такта", "Clear command to skip", 6],
  [10, "Сброс φ", "Clear overflow lamp", 7],
  [9, "Печать С", "Print accumulator", 10],
];
function key(id, caption, help, page, attr = "") {
  return `<button id="${id}" title="${help} · Z${page}" aria-label="${caption} — ${help}" ${attr}>${caption}</button>`;
}
const toggle = (id, name, help, page, attr = "") =>
  key(id, name, help, page, `class="toggle" aria-pressed="false" ${attr}`);
function bits(id, n, name, page) {
  return `<div class="bits">${range(n, (i) => toggle(id + (n - i), n - i, name + " · bit " + (n - i), page, `data-bit="${id}"`))}</div>`;
}
function keyboard(id, n) {
  return `<div class="keyboard ${id}">${range(
    n,
    (i) =>
      `<div>${range(8, (j) =>
        key(
          id + "-" + i + "-" + (7 - j),
          7 - j,
          (n === 6 ? "Command" : "Number") +
            " column " +
            (i + 1) +
            " digit " +
            (7 - j),
          12,
          `data-column="${i}" aria-pressed="false"`,
        ),
      )}</div>`,
  )}
    <div class="entry">${key(id + "-release", "Вз", "Release keys", 13)}${key(id + "-enter", "И", "Transfer " + (n === 6 ? "command" : "number"), 13)}</div></div>`;
}
export function desk(send) {
  const box = el("desk");
  box.innerHTML = `<aside><div class="meter" title="Power meter · illustrative only · Z4">V</div>
    <div class="inactive">СЕТЬ　НАКАЛ　АНОД<br>Power · inactive</div>
    <h3>Магнитный барабан</h3><div class="erase">${[1, 2].map((n) => key("erase" + n, "Стирание", "Latch both to erase drum", 4, 'aria-pressed="false"')).join("")}</div>
    <h3>Передача управления</h3>${bits("keys", 7, "Transfer key", 11)}</aside>
    <div class="center"><div class="plate"><span>ПЕНЗЕНСКИЙ СОВНАРХОЗ</span><strong>Урал</strong>1959</div>
    <div class="keys">${keyboard("cmd", 6)}${keyboard("num", 12)}</div></div>
    <aside><h3>Остановка по адресу</h3>${toggle("sw6", "Вкл.", "Enable address stop", 6, 'data-sw="6"')}${bits("stop", 11, "Stop address", 6)}
    <h3>Адрес контрольного регистра</h3>${bits("control", 12, "Control address", 12)}
    <div class="selectors">
    <label title="Overflow policy · Z7">φ <select id="response"><option>Skip</option><option>Block</option><option>Stop</option></select></label>
    <label title="Program listing · Z8–11">Печать <select id="listing"><option>Off</option><option>I</option><option>II</option></select></label></div></aside>
    <div class="lower">${switchNames.map(([id, n, h, p]) => toggle("sw" + id, n, h, p, `data-sw="${id}"`)).join("")}
    ${actions.map(([id, n, h, p]) => key("act" + id, n, h, p, `data-action="${id}"`)).join("")}</div>`;
  for (const id of ["sw3", "sw5"]) el(id).classList.add("magnetic");
  const value = (id) =>
    Array.from(
      box.querySelectorAll('[data-bit="' + id + '"][aria-pressed=true]'),
    ).reduce((a, b) => a + 2 ** (+b.textContent - 1), 0);
  const set = (key, value) => send({ cmd: "switch", key, value });
  let erase;
  box.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const kb = b.closest(".keyboard");
    if (kb) {
      const id = kb.classList[1];
      if (b.id.endsWith("enter")) {
        let v = 0;
        for (const column of kb.querySelectorAll(":scope>div:not(.entry)"))
          v =
            v * 8 +
            Number(
              column.querySelector("[aria-pressed=true]")?.textContent || 0,
            );
        send({ cmd: "action", action: id === "cmd" ? 7 : 8, value: v });
      } else {
        const scope = b.id.endsWith("release") ? kb : b.parentNode;
        for (const k of scope.querySelectorAll("[aria-pressed]"))
          k.ariaPressed = "false";
        if (scope !== kb) b.ariaPressed = "true";
      }
      return;
    }
    if (!b.hasAttribute("aria-pressed")) return;
    b.ariaPressed = String(b.ariaPressed !== "true");
    if (b.dataset.bit)
      set(
        { keys: 0, stop: 7, control: 8 }[b.dataset.bit],
        value(b.dataset.bit),
      );
    if (b.dataset.sw) set(+b.dataset.sw, Number(b.ariaPressed === "true"));
    if (b.id.startsWith("erase")) {
      clearTimeout(erase);
      if (
        el("erase1").ariaPressed === "true" &&
        el("erase2").ariaPressed === "true"
      ) {
        erase = setTimeout(() => {
          send({ cmd: "action", action: 11, value: 1000 });
          el("erase1").ariaPressed = el("erase2").ariaPressed = "false";
        }, 1000);
      }
    }
  };
  el("response").onchange = (e) => set(1, e.target.selectedIndex);
  el("listing").onchange = (e) => set(15, e.target.selectedIndex);
  for (const name of ["focusin", "pointerover"])
    box.addEventListener(name, (e) => {
      const b = e.target.closest("[title]");
      if (b) el("help").textContent = b.title;
    });
}
