import { cue, guides, guideView } from "./guides.js";
// A commented listing that follows the machine. Each entry of `programs` belongs
// to a deck of the same name. A line is
// [code, address, comment, seen on the film, note for the running text].
const oct = (x, n) => x.toString(8).padStart(n, "0");
const divisions = [
  ["0.126957", "0.5", "0.253914"],
  ["0.3125", "0.790569", "0.395285"],
  ["−0.25", "−(1 − 2⁻³⁵)", "0.25", "Negative dividend: φ flashes for one tact"],
  ["−0.386422", "−0.929993", "0.415511", "Negative dividend: φ flashes for one tact"],
  ["0.875", "0.693148", "1.262356", "Overflows on purpose: φ stays lit for three tacts"],
  ["0.001", "0.002", "0.5"],
];
export const programs = {
  film: {
    title: "Division test · 1966 film",
    link: '<a href="https://www.youtube.com/watch?v=WpCA1LylZu4&amp;t=18s" target="_blank" rel="noopener">Watch the lamps on the film ↗</a>',
    intro:
      'The film shows the lamps of a school’s Ural-1 in Leningrad for a few seconds. We rebuilt the program they show: six divisions, each checked against a stored answer, twice a second.',
    real: "Watch φ on the panel. In each pass it has one longer flash, for the overflow in division 5, and two short ones, for the negative dividends in 3 and 4.",
    legend:
      'Addresses and codes are octal. The 4 in 4300 asks for the full-length number at 0300. <b class="seen">film</b> The lamps show this command’s address and its four tacts. The address of its number is ours. <b>ours</b> Fits the lamps, but the film does not show the code. Most digits of the numbers come from the film. <a href="https://github.com/ddanila/ural-1/blob/main/evidence/film.md">What was read and what was filled in</a> · <a href="https://github.com/ddanila/ural-1/blob/main/examples/film/division-test.asm">Whole source</a>',
    groups: [
      ...divisions.map(([a, b, q, note], i) => {
        const at = 0o216 + 6 * i,
          // The leading 4 asks for a full-length number.
          data = 0o4300 + 6 * i,
          stored = i === 4 ? "0.262356" : q;
        return {
          name: `${a} ÷ ${b}`,
          result: q,
          note,
          at,
          lines: [
            [0o02, data, `Dividend ${a} to S`],
            [0o07, data + 2, `Divide S by ${b}`, true],
            [
              0o14,
              data + 4,
              `Compare with ${stored}`,
              false,
              i === 4 && "S has lost the 1 before the point, and so has the stored answer",
            ],
            [0o21, at + 5, "Different: go to the stop"],
            [0o22, at + 6, "Equal: jump over the stop"],
            [0o37, 0, "Stop, the check has failed"],
          ],
        };
      }),
      {
        name: "Start again",
        result: "↻",
        at: 0o262,
        lines: [
          [0o02, 0o4344, "Zero to S"],
          [0o22, 0o216, "Back to division 1"],
        ],
      },
    ],
  },
};
const speeds = { real: "Real · 100 tacts/s", slow: "Slow · 6 tacts/s", read: "Reading · 1 tact/s" };

export function programView(box, { action, speed, open }) {
  let guide, program, selected, tick, origin, began;
  const find = (q) => box.querySelector(q);
  function select(i) {
    if (selected === i) return;
    selected = i;
    const group = program.groups[i];
    box
      .querySelectorAll("[data-group]")
      .forEach((b, n) => b.setAttribute("aria-pressed", n === i));
    find("ol").innerHTML = group.lines
      .map(
        ([code, address, text, seen], n) =>
          `<li data-at="${group.at + n}"><code>${oct(group.at + n, 4)}</code><code>${oct(code, 2)} ${oct(address, 4)}</code><span>${text}</span><b${seen ? ' class="seen"' : ""}>${seen ? "film" : "ours"}</b></li>`,
      )
      .join("");
  }
  function show(id) {
    const next = programs[id];
    document.body.classList.toggle("with-program", !!next || !!guides[id]);
    document.body.classList.toggle("with-guide", !!guides[id]);
    box.hidden = !next && !guides[id];
    guide = guides[id] && guideView(box, guides[id], { action, open });
    if (!guide) cue();
    if (next === program) return;
    program = next;
    selected = tick = origin = began = undefined;
    if (!program) return;
    box.innerHTML = `<h2>${program.title}</h2><p class="film-link">${program.link}</p>
      <div class="buttons"><button class="primary" id="programRun"></button><button id="programStep">Step tact</button>
      <select id="programSpeed" aria-label="Program speed">${Object.entries(speeds)
        .map(([k, v]) => `<option value="${k}">${v}</option>`)
        .join("")}</select></div>
      <p id="programNow"></p>
      <ol></ol>
      <div class="groups">${program.groups
        .map(
          (g, i) =>
            `<button data-group="${i}" title="${g.note || "Show its commands"}"><i>${i < 6 ? i + 1 : ""}</i><span>${g.name}</span><b>${g.result}${i === 4 ? " φ" : ""}</b></button>`,
        )
        .join("")}</div>
      <p>${program.intro}</p><p class="legend">${program.legend}</p>`;
    find(".groups").onclick = (e) => {
      const b = e.target.closest("[data-group]");
      if (b) select(+b.dataset.group);
    };
    find("#programRun").onclick = (e) => action(+e.currentTarget.dataset.do);
    find("#programStep").onclick = () => action(6);
    find("#programSpeed").onchange = (e) => speed(e.target.value);
    select(0);
  }
  function render(d) {
    if (guide) return guide(d);
    if (!program) return;
    const s = d.state,
      timed = !!d.lamps,
      where = (at) =>
        program.groups.findIndex((g) => at >= g.at && at < g.at + g.lines.length);
    // The counter is inside the loop only after the tape has loaded.
    const inside = !s.device && where(s.pc) >= 0,
      group = inside ? where(s.origin) : -1;
    if (s.origin !== origin || (tick !== undefined && s.ticks < tick)) {
      began = tick === s.ticks - 1 ? s.ticks : undefined;
      origin = s.origin;
    }
    const moved = s.ticks !== tick;
    tick = s.ticks;
    // At real speed the listing would change twelve times a second.
    if (moved && group >= 0 && !timed) select(group);
    box
      .querySelectorAll("[data-group]")
      .forEach((b, i) => b.classList.toggle("now", i === group));
    box
      .querySelectorAll("li")
      .forEach((li) =>
        li.classList.toggle("now", !timed && group >= 0 && +li.dataset.at === s.origin),
      );
    const run = find("#programRun"),
      resume = s.stop === 4 && (inside || !!s.device);
    run.dataset.do = s.stop ? (resume ? 2 : 1) : 3;
    run.textContent = s.stop ? (resume ? "▶ Continue" : "▶ Start") : "Pause";
    run.disabled = false;
    find("#programStep").disabled = !resume;
    find("#programNow").textContent = !inside
      ? s.device
        ? "Loading the program from punched tape…"
        : s.stop
          ? "Press Start. The tape loads first, then the test runs by itself."
          : "Starting…"
      : timed
        ? program.real
        : now(s, program.groups[group]);
  }
  function now(s, g) {
    if (!g) return "The program is loaded. The next command is its first.";
    const line = g.lines[s.origin - g.at],
      n = began === undefined ? 0 : s.ticks - began + 1;
    let text = line[2];
    if (line[0] === 0o07) text += n ? ` · tact ${n} of 4` : "";
    if (line[4]) text += ". " + line[4];
    else if (s.phi) text += ". φ is lit: the quotient is greater than 1";
    else if (line[0] === 0o07 && n === 1 && g.name.startsWith("−"))
      text += ". φ flashes inside this tact, which only real speed shows";
    return text + ".";
  }
  return { show, render, speed: (v) => program && (find("#programSpeed").value = v) };
}
