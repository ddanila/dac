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
  [10, "Сброс φ", "Clear the trigger in the rack that remembers an overflow. The φ lamp above shows the arithmetic unit itself", 7],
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
    if (b.closest(".signs")) {
      for (const k of b.parentNode.children)
        k.ariaPressed = String(k === b);
      return;
    }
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
        // Z12, B449: − feeds the sign input beside the 4 of the first digit.
        if (id === "num" && el("num-minus").ariaPressed === "true")
          v = (v % 2 ** 35) + 2 ** 35;
        send({ cmd: "action", action: id === "cmd" ? 7 : 8, value: v });
      } else {
        const scope = b.id.endsWith("release") ? kb : b.parentNode;
        for (const k of scope.querySelectorAll("[aria-pressed]"))
          k.ariaPressed = "false";
        if (scope !== kb) b.ariaPressed = "true";
        else if (id === "num")
          for (const name of ["num-plus", "num-minus"])
            el(name).ariaPressed = "false";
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
  return layouts(box);
}

function voltageDial() {
  const scale = range(12, (i) => {
    const angle = (i * Math.PI) / 6;
    return `<path d="M0 -21v-6" transform="rotate(${i * 30})"/>
      <text x="${34 * Math.sin(angle)}" y="${3 - 34 * Math.cos(angle)}">${i || 12}</text>`;
  });
  return `<svg class="dial" viewBox="-42 -42 84 84" aria-hidden="true">
    ${scale}<circle r="18"/><circle r="9"/>
    ${range(8, (i) => `<path d="M-5 -14Q0 -21 5 -14" transform="rotate(${45 * i})"/>`)}
  </svg>`;
}
// Reuse the keys so pending digits and the erase latch survive view changes.
function layouts(box) {
  const slot = (id) => `<span data-slot="${id}"></span>`;
  const group = (...ids) => `<div class="row">${ids.map(slot).join("")}</div>`;
  const pair = (id, index, text, help) =>
    key(
      id + index,
      text,
      help,
      id === "response" ? 7 : 8,
      `class="toggle" aria-pressed="false" data-select="${id}" data-index="${index}"`,
    );
  const early = document.createElement("div");
  early.className = "foldout";
  early.innerHTML = `
    <aside class="supply" title="Power and voltage checks · illustrative · M330">
      <svg viewBox="0 0 160 88" aria-hidden="true">
        <rect x="3" y="3" width="154" height="82" rx="8" fill="#efe9cf" stroke="#394540" stroke-width="6"/>
        <path d="M22 39Q80 4 138 39" stroke="#292f2c" fill="none"/>
        ${range(31, (i) => `<path d="M80 17v${i % 5 ? 3 : 6}" transform="rotate(${(i - 15) * 2.1} 80 132)" stroke="#242924"/>`)}
        ${range(7, (i) => `<text x="${21 + i * 19.6}" y="${14 + 1.6 * (i - 3) ** 2}" text-anchor="middle" font-size="8">${50 * i}</text>`)}
        <text x="74" y="49" font-size="16">V</text><path d="M80 73L23 38" stroke="#222" stroke-width="2"/>
      </svg>
      Контроль напряжений
      <div class="dials"><i></i><i></i>${voltageDial()}${voltageDial()}</div>
      <div class="power-label">Включено</div>
      <div class="power"><div>Сеть</div><span>Накал-смещение</span><div>Анод</div></div>
      <div class="power-label">Выключено</div>
    </aside>
    <aside class="drives"><h3>Магнитный барабан</h3>${group("sw2", "erase1")}
      <h3>Магнитная лента</h3>${group("sw5", "sw3")}</aside>
    <div class="center">
      <div class="plate"><span>СССР ☆ МП и СА</span>УНИВЕРСАЛЬНАЯ АВТОМАТИЧЕСКАЯ<br>ЦИФРОВАЯ ВЫЧИСЛИТЕЛЬНАЯ МАШИНА
      <strong>Урал</strong><span>1957　　 САМ　　 № 009</span></div>
      ${slot("keys")}
      <div class="row transport57"><div>Перфолента${slot("sw4")}</div>
      ${[1, 4, 3, 2, 5, 7].map((n) => slot("act" + n)).join("")}${slot("sw9")}${slot("sw10")}</div>
    </div>
    <aside class="right57">
      <h3>Остановка по адресу</h3>${group("sw6", "stop")}
      <div class="row">${pair("response", 1, "Блокировка φ", "Block overflow")}${slot("act10")}${pair("response", 2, "Остановка по φ", "Stop on overflow")}</div>
      <div class="row">${slot("erase2")}<div>Печать программы
      <div class="row">${pair("listing", 1, "I режим", "List instructions")}${pair("listing", 2, "II режим", "Trace instructions")}</div></div>
      ${slot("sw12")}${slot("act9")}</div>
      <h3>Передача управления</h3>${slot("transfer")}
      <h3>Адрес контрольного регистра</h3>${slot("control")}
    </aside>
    <div class="book-caption">Рис. II.8. Пульт управления</div>
    <div class="aux">Additional controls · Zhdanyuk ${group("sw11", "sw13", "sw14", "sw17")}</div>`;
  const links = Array.from(early.querySelectorAll("[data-slot]"), (target) => {
    const id = target.dataset.slot;
    const node =
      id === "keys"
        ? box.querySelector(".keys")
        : ["stop", "control", "transfer"].includes(id)
          ? el((id === "transfer" ? "keys" : id) + "1").parentNode
          : el(id);
    const anchor = document.createComment(id);
    node.before(anchor);
    return { node, anchor, target, original: node.textContent };
  });
  const labels = {
    sw2: "Блокировка записи",
    sw3: "Блокировка записи",
    sw4: "Остановка при обращении",
    sw5: "Остановка при обращении",
    sw9: "Многократная выдача",
    sw10: "Блокировка сброса регистра команд",
    sw12: "Печать восьмеричная / десятичная",
    act9: "Печать содержимого сумматора",
  };
  const signs = document.createElement("div");
  signs.className = "signs";
  signs.innerHTML =
    key("num-plus", "+", "Number sign plus", 12, 'aria-pressed="false"') +
    key("num-minus", "−", "Number sign minus", 12, 'aria-pressed="false"');
  box.querySelector(".num").before(signs);
  box.append(early);
  early.addEventListener("click", (e) => {
    const b = e.target.closest("[data-select]");
    if (!b) return;
    e.stopPropagation();
    const select = el(b.dataset.select);
    const index = Number(b.dataset.index);
    if (select.id === "response") {
      // M97–98: block masks the stop switch without releasing it.
      b.ariaPressed = String(b.ariaPressed !== "true");
      select.selectedIndex =
        el("response1").ariaPressed === "true"
          ? 1
          : el("response2").ariaPressed === "true"
            ? 2
            : 0;
    } else {
      select.selectedIndex = select.selectedIndex === index ? 0 : index;
    }
    select.dispatchEvent(new Event("change"));
  });
  for (const id of ["response", "listing"]) {
    const select = el(id);
    select.addEventListener("change", () => {
      if (id === "response" && box.classList.contains("early")) return;
      for (const b of early.querySelectorAll(`[data-select="${id}"]`))
        b.ariaPressed = String(
          select.selectedIndex === Number(b.dataset.index),
        );
    });
  }
  return (enabled) => {
    box.classList.toggle("early", enabled);
    for (const { node, anchor, target, original } of links) {
      if (enabled) target.append(node);
      else anchor.after(node);
      if (labels[node.id])
        node.textContent = enabled ? labels[node.id] : original;
    }
    const release = el("cmd-release").parentNode;
    if (enabled) {
      box.querySelector(".cmd").prepend(release);
    } else {
      box.querySelector(".cmd").append(release);
    }
  };
}
