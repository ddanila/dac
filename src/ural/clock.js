// The panel clock (Z16). M329 draws a thin central hand at rest, a small dial
// and two round fittings. No book explains them. Their use here follows the
// АЧХО aircraft chronograph: the left knob sets the hands, the right one works
// the stopwatch.
const el = (id) => document.getElementById(id);
const minute = 60000;

export function clock(panel) {
  let offset = 0,
    pulled = false,
    began,
    elapsed = null,
    timer,
    drag;
  const watch = () =>
    began === undefined ? (elapsed ?? 0) : performance.now() - began;
  function reading() {
    const s = Math.floor(watch() / 1000);
    return `${Math.floor(s / 60)} min ${s % 60} s`;
  }
  const texts = () => ({
    set: pulled
      ? "Clock knob, pulled out · drag it or use the arrow keys to set the hands · click to push it in"
      : "Clock knob · click to pull it out and set the hands",
    watch:
      began !== undefined
        ? "Stopwatch running · click to stop"
        : elapsed === null
          ? "Stopwatch · click to start"
          : `Stopwatch stopped at ${reading()} · click to return it to zero`,
  });
  function draw() {
    clearTimeout(timer);
    const now = new Date(Date.now() + offset);
    const s = now.getSeconds(),
      m = now.getMinutes() + s / 60,
      h = now.getHours() + m / 60;
    for (const [id, angle] of [
      ["hour", h * 30],
      ["minute", m * 6],
      ["second", s * 6],
      ["watch", ((watch() / 1000) % 60) * 6],
    ])
      el("hand-" + id)?.setAttribute(
        "transform",
        (id === "second" ? "translate(0 29) " : "") + `rotate(${angle})`,
      );
    for (const [id, text] of Object.entries(texts())) {
      const knob = el("knob-" + id);
      if (!knob || knob.getAttribute("aria-label") === text) continue;
      knob.setAttribute("aria-label", text);
      knob.querySelector("title").textContent = text;
    }
    el("knob-set")?.classList.toggle("pulled", pulled);
    timer = setTimeout(
      draw,
      began === undefined ? 1000 - now.getMilliseconds() : 100,
    );
  }
  const knobAt = (e) => e.target.closest?.(".knob-button")?.id.slice(5);
  const help = (id) => (el("help").textContent = texts()[id]);
  function press(id) {
    if (id === "set") pulled = !pulled;
    else if (began !== undefined) {
      elapsed = watch();
      began = undefined;
    } else if (elapsed === null) began = performance.now();
    else elapsed = null;
    draw();
    help(id);
  }
  function turn(minutes) {
    offset += minutes * minute;
    draw();
  }
  panel.addEventListener("pointerdown", (e) => {
    drag = undefined;
    if (knobAt(e) !== "set" || !pulled) return;
    drag = { x: e.clientX, y: e.clientY, turned: 0 };
    e.target.setPointerCapture(e.pointerId);
  });
  panel.addEventListener("pointermove", (e) => {
    if (!drag || !e.buttons) return;
    // Right or up turns the hands forward, a minute for every three pixels.
    const to = Math.trunc((e.clientX - drag.x - (e.clientY - drag.y)) / 3);
    if (to === drag.turned) return;
    turn(to - drag.turned);
    drag.turned = to;
    drag.moved = true;
  });
  panel.addEventListener("click", (e) => {
    const id = knobAt(e);
    const moved = drag?.moved;
    drag = undefined;
    if (id && !moved) press(id);
  });
  panel.addEventListener("focusin", (e) => knobAt(e) && help(knobAt(e)));
  panel.addEventListener("keydown", (e) => {
    const id = knobAt(e);
    if (!id) return;
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[
      e.key
    ];
    if (e.key === "Enter" || e.key === " ") {
      if (!e.repeat) press(id);
    } else if (step && id === "set" && pulled) turn(step);
    else return;
    e.preventDefault();
  });
  return draw;
}
