// Voltmeter, power buttons and clock. B is volume III of the technical
// description with PDF pages, Z is Zhdanyuk.
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const names = {
  mains: ["Сеть", "Mains", "B5"],
  heat: ["Накал", "Valve heaters, then the bias by itself", "B5 B9"],
  anode: ["Анод", "Anode supply, blocked until the bias is on", "B6 B25"],
};
const pairs = ["1–2", "2–3", "3–1"];
// The bias follows the heaters after two to three minutes (B9).
const warming = { real: 150, slow: 5 };

function meter(top) {
  return `<svg class="voltmeter" viewBox="0 0 160 88" role="img" aria-label="Voltmeter">
    <rect x="3" y="3" width="154" height="82" rx="8" fill="#efe9cf" stroke="#394540" stroke-width="6"/>
    <path d="M22 39Q80 4 138 39" stroke="#292f2c" fill="none"/>
    ${range(31, (i) => `<path d="M80 17v${i % 5 ? 3 : 6}" transform="rotate(${(i - 15) * 2.1} 80 132)" stroke="#242924"/>`)}
    ${range(7, (i) => `<text x="${21 + i * 19.6}" y="${14 + 1.6 * (i - 3) ** 2}" text-anchor="middle" font-size="8">${(top / 6) * i}</text>`)}
    <text x="56" y="66" font-size="16">V</text><path class="needle" d="M80 78V29" stroke="#222" stroke-width="2"/>
  </svg>`;
}
function dial(n) {
  const digits = range(12, (i) => {
    const angle = (i * Math.PI) / 6;
    return `<path d="M0 -21v-6" transform="rotate(${i * 30})"/>
      <text x="${34 * Math.sin(angle)}" y="${3 - 34 * Math.cos(angle)}">${i || 12}</text>`;
  });
  return `<button data-dial="${n}"><svg class="dial" viewBox="-42 -42 84 84" aria-hidden="true">
    ${digits}<g class="knob"><circle r="18"/><circle r="9"/>
    ${range(8, (i) => `<path d="M-5 -14Q0 -21 5 -14" transform="rotate(${45 * i})"/>`)}<path class="mark" d="M0 -9V-20"/></g>
  </svg></button>`;
}
export function supplyHtml(early) {
  const captions = early
    ? { heat: "Накал-смещение" }
    : { anode: "Анод-смещение" };
  return `<div class="gauge">${meter(early ? 300 : 60)}<div>Контроль напряжений</div>
      <div class="dials">${dial(1)}${dial(2)}</div><div class="volts"></div></div>
    <div class="power">${Object.entries(names)
      .map(
        ([id, [caption, help, page]]) => `<div><i class="pilot" data-pilot="${id}"></i>
        <button data-power="${id}" data-on="1" title="${help} · on · ${page}" aria-label="${caption} включено — ${help}, on"></button>
        <span>${captions[id] || caption}</span>
        <button data-power="${id}" title="${help} · off · ${page}" aria-label="${caption} выключено — ${help}, off"></button></div>`,
      )
      .join("")}</div>`;
}

export function power(box, { isReal, changed, notice }) {
  const on = { mains: true, heat: true, bias: true, anode: true };
  const at = { 1: 4, 2: 1 };
  let warm = 1;
  // ПI: 1–3 phase and 4–6 line voltage after the stabiliser, 7–9 line voltage
  // of the mains, 10–12 the three decks of ПII with the rectifiers (B7 B27).
  function reading() {
    const n = at[1] - 1,
      pair = pairs[n % 3];
    if (n < 3)
      return [on.mains * 127, `after the stabiliser, phase ${n + 1}`];
    if (n < 6) return [on.mains * 220, `after the stabiliser, lines ${pair}`];
    if (n < 9) return [on.mains * 220, `mains, lines ${pair}`];
    return [on.anode * 140, `rectifier ${(n - 9) * 12 + at[2]} of 36`];
  }
  function render() {
    const [volts, what] = reading();
    for (const node of box.querySelectorAll(".needle"))
      node.style.transform = `rotate(${(volts / 300 - 0.5) * 63}deg)`;
    for (const node of box.querySelectorAll(".voltmeter"))
      node.setAttribute("aria-label", `Voltmeter: ${volts} V, ${what}`);
    for (const node of box.querySelectorAll(".volts"))
      node.textContent = `${volts} V · ${what}`;
    for (const node of box.querySelectorAll(".pilot"))
      node.classList.toggle("lit", on[node.dataset.pilot]);
    for (const node of box.querySelectorAll("[data-dial]")) {
      const n = node.dataset.dial;
      node.querySelector(".knob").style.transform = `rotate(${30 * at[n]}deg)`;
      node.title =
        n === "1"
          ? `ПI ${at[1]} · ${what} · arrow keys or click · B7 B27`
          : `ПII ${at[2]} · picks a rectifier when ПI is at 10–12 · B25 B27`;
      node.setAttribute("aria-label", node.title);
    }
  }
  function update(change) {
    const before = on.anode;
    Object.assign(on, change);
    render();
    if (before !== on.anode) changed(on.anode);
  }
  function press(id, turnOn) {
    if (!turnOn) {
      const order = ["mains", "heat", "bias", "anode"];
      return update(
        Object.fromEntries(
          order.slice(order.indexOf(id)).map((name) => [name, false]),
        ),
      );
    }
    if (on[id]) return;
    if (id === "heat" && on.mains) {
      warm = 0;
      update({ heat: true });
    } else if (id === "mains") update({ mains: true });
    else if (id === "anode" && on.bias) update({ anode: true });
    else
      notice(
        !on.mains
          ? "Switch on Сеть first."
          : !on.heat
            ? "Switch on Накал first."
            : "The anode supply is blocked until the bias comes on.",
      );
  }
  setInterval(() => {
    if (!on.heat || on.bias) return;
    const total = isReal() ? warming.real : warming.slow;
    warm += 0.25 / total;
    if (warm < 1)
      return notice(
        `The valves are warming up. The bias comes on in ${Math.ceil((1 - warm) * total)} s` +
          (isReal() ? ". Turn off Real speed to shorten the wait." : "."),
      );
    notice("The bias is on. Press Анод.");
    update({ bias: true });
  }, 250);
  const turn = (node, step) => {
    const n = node.dataset.dial;
    at[n] = ((at[n] + step + 11) % 12) + 1;
    render();
    document.getElementById("help").textContent = node.title;
  };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-power],[data-dial]");
    if (!b) return;
    if (b.dataset.dial) return turn(b, e.shiftKey ? -1 : 1);
    notice("");
    press(b.dataset.power, !!b.dataset.on);
  });
  box.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[
      e.key
    ];
    const b = e.target.closest("[data-dial]");
    if (!b || !step) return;
    e.preventDefault();
    turn(b, step);
  });
  render();
  return {
    ready: () => on.anode,
    restore: () => update({ mains: true, heat: true, bias: true, anode: true }),
  };
}

// An ordinary clock for timing a program (Z16). It keeps the visitor's time.
export function clock() {
  const now = new Date();
  const s = now.getSeconds(),
    m = now.getMinutes() + s / 60,
    h = now.getHours() + m / 60;
  for (const [id, angle] of [
    ["hour", h * 30],
    ["minute", m * 6],
    ["second", s * 6],
  ])
    document
      .getElementById("hand-" + id)
      ?.setAttribute(
        "transform",
        (id === "second" ? "translate(0 29) " : "") + `rotate(${angle})`,
      );
  return 1000 - now.getMilliseconds();
}
