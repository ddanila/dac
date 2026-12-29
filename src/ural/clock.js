// The panel clock (Z16). Photographs of two machines show a clock with the dial
// and knobs of the 123ЧС: running seconds in the centre and a stopwatch with
// its own second and minute hands below. The knobs follow its description.
const el = (id) => document.getElementById(id);
const minute = 60000;

export function clock(panel) {
  let offset = 0,
    lost = 0,
    pulled = false,
    held,
    began,
    elapsed = null,
    timer,
    drag;
  // The right knob brakes the balance, which holds the stopwatch as well.
  const run = () => (held ?? Date.now()) - lost;
  const watch = () => (began === undefined ? (elapsed ?? 0) : run() - began);
  function reading() {
    const s = Math.floor(watch() / 1000);
    return `${Math.floor(s / 60)} min ${s % 60} s`;
  }
  const texts = () => ({
    set: pulled
      ? "Clock knob, pulled out · drag it or use the arrow keys to set the hands · click to push it in"
      : "Clock knob · click to pull it out and set the hands",
    watch:
      held !== undefined
        ? "ПУСК · the clock is stopped · drag left or press ← to start it"
        : (began !== undefined
            ? "ПУСК · stopwatch running · click to stop it"
            : elapsed === null
              ? "ПУСК · click to start the stopwatch"
              : `ПУСК · stopwatch stopped at ${reading()} · click to return it to zero`) +
          " · drag right or press → to stop the clock",
  });
  function draw() {
    clearTimeout(timer);
    const now = new Date(run() + offset);
    const s = now.getSeconds(),
      m = now.getMinutes() + s / 60,
      h = now.getHours() + m / 60,
      w = watch() / 1000;
    for (const [id, angle] of [
      ["hour", h * 30],
      ["minute", m * 6],
      ["second", s * 6],
      ["watch", (w % 60) * 6],
      ["watch-minute", ((w / 60) % 60) * 6],
    ])
      el("hand-" + id)?.setAttribute("transform", `rotate(${angle})`);
    for (const [id, text] of Object.entries(texts())) {
      const knob = el("knob-" + id);
      if (!knob || knob.getAttribute("aria-label") === text) continue;
      knob.setAttribute("aria-label", text);
      knob.querySelector("title").textContent = text;
    }
    el("knob-set")?.classList.toggle("pulled", pulled);
    el("knob-watch")?.classList.toggle("stopped", held !== undefined);
    if (held === undefined)
      timer = setTimeout(
        draw,
        began === undefined ? 1000 - now.getMilliseconds() : 100,
      );
  }
  function press(id) {
    if (id === "set") pulled = !pulled;
    else if (began !== undefined) {
      elapsed = watch();
      began = undefined;
    } else if (elapsed === null) began = run();
    else elapsed = null;
    draw();
    help(id);
  }
  function turn(minutes) {
    offset += minutes * minute;
    draw();
  }
  function brake(on) {
    if (on === (held !== undefined)) return;
    if (on) held = Date.now();
    else {
      lost += Date.now() - held;
      held = undefined;
    }
    draw();
    help("watch");
  }
  const knobAt = (e) => e.target.closest?.(".knob-button")?.id.slice(5);
  const help = (id) => (el("help").textContent = texts()[id]);
  panel.addEventListener("pointerdown", (e) => {
    drag = undefined;
    const id = knobAt(e);
    if (!id || (id === "set" && !pulled)) return;
    drag = { id, x: e.clientX, y: e.clientY, turned: 0 };
    e.target.setPointerCapture(e.pointerId);
  });
  panel.addEventListener("pointermove", (e) => {
    if (!drag || !e.buttons) return;
    if (drag.id === "watch") {
      // Clockwise stops the clock and counterclockwise starts it.
      const by = e.clientX - drag.x;
      if (Math.abs(by) < 8) return;
      drag.moved = true;
      return brake(by > 0);
    }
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
    } else if (step && id === "watch") brake(step > 0);
    else if (step && pulled) turn(step);
    else return;
    e.preventDefault();
  });
  return draw;
}
