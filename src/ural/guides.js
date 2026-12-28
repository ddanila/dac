import { code as split, name } from "./names.js";
// Step-by-step guides. Each belongs to the deck of the same name, assembled from
// https://github.com/ddanila/ural-1/tree/main/examples/guides. A line is
// [code, address, comment, what to see once it has run]. The last part gets the
// numbers on the drum and in S.
const lampRow = "in the top row, СУММАТОР";
const legend =
  'Addresses and codes are octal, with digits 0–7. The first two digits are the operation, and the word beside them is its modern name. In 4200, the 4 asks for the full-length number at 0200. <a href="https://github.com/ddanila/ural-1/blob/main/isa/card.md">All operations</a> · <a href="https://github.com/ddanila/ural-1/tree/main/examples/guides">Sources of the guides</a>';
export const guides = {
  "guide-add": {
    title: "Guide 1 · Add 1 and 2",
    goal: "Load a tape, carry out five commands one at a time and find 3 on paper.",
    start:
      "The program and its two numbers are on punched tape. Press Start. The tape is copied to the drum, which is the memory of the machine.",
    loaded:
      "The tape is on the drum, and the machine has stopped to wait for you. S, the accumulator, is empty: its lamps are dark " +
      lampRow +
      ".",
    done: "The machine has stopped. The paper says 000000000003, and S shows the stored sum. You have run a program on the Ural-1.",
    next: ["guide-loop", "Guide 2 · A loop"],
    legend,
    watch: [
      ["First number", 0o200],
      ["Second number", 0o202],
      ["Sum", 0o204],
    ],
    // Z12, Z15: twelve switches choose the drum cell that the lamps show.
    look: {
      address: 0o4204,
      ask: "One more thing to try: read the sum from the drum itself, as the operator did. Under АДРЕС КОНТРОЛЬНОГО РЕГИСТРА on the desk, set only switches 12, 8 and 3. They spell 4204 in binary: 4000 + 0200 + 4.",
      seen: "The row КОНТРОЛЬНЫЙ РЕГИСТР now shows cell 0204. Lamps 1 and 2 are lit: there is your 3, on the drum.",
    },
    groups: [
      {
        at: 0o20,
        lines: [
          [0o37, 0o4204, "Stop and wait"],
          [0o02, 0o4200, "Copy the first number to S", () => "S holds 1. Lamp 1 is lit at the right end of the top row."],
          [0o01, 0o4202, "Add the second number to S", () => "S holds 3. Lamps 1 and 2 are lit, because 1 + 2 = 3 and lamp 2 is worth two."],
          [0o16, 0o4204, "Store S on the drum", () => "The sum is on the drum too. S has kept its copy."],
          [0o32, 0, "Print S", () => "The printer has typed 000000000003."],
          [0o37, 0o4204, "Stop and show the sum"],
        ],
      },
    ],
  },
  "guide-loop": {
    title: "Guide 2 · Add 1 + 2 + 3 + 4 + 5",
    goal: "The same few commands run five times. A loop makes the next number and adds it to the sum.",
    start: "Press Start. The tape goes onto the drum, as in the first guide.",
    loaded:
      "The machine waits. The last number and the sum are both 0. Step through the first pass and watch them change.",
    done: "The machine has stopped. The paper says 000000000017. That is octal: one eight and seven ones make 15, and 1 + 2 + 3 + 4 + 5 = 15.",
    next: ["guide-add", "Back to guide 1"],
    legend,
    // From the second pass on, let the machine run.
    enough: ({ n }) => n > 0,
    watch: [
      ["The number 1", 0o200],
      ["Last number", 0o202],
      ["Sum", 0o204],
    ],
    groups: [
      {
        at: 0o20,
        lines: [
          [0o37, 0o4204, "Stop and wait"],
          [0o25, 4, "Set the loop counter to 4", () => "The counter holds 4: one pass, then four repeats."],
          [0o02, 0o4202, "Copy the last number to S", ({ s }) => `S holds the last number, ${s}.`],
          [0o01, 0o4200, "Add 1 to S", ({ s }) => `S holds the next number, ${s}.`],
          [0o16, 0o4202, "Store it as the last number", ({ n }) => `The last number on the drum is now ${n}.`],
          [0o01, 0o4204, "Add the sum so far to S", ({ s, n }) => `${n} + ${s - n} = ${s}. S holds the new sum.`],
          [0o16, 0o4204, "Store it as the sum", ({ sum }) => `The sum on the drum is now ${sum}.`],
          [
            0o24,
            0o22,
            "Repeats left? Back to 0022",
            ({ n, sum, pc }) =>
              pc === 0o22
                ? `Pass ${n} of 5 is over and the sum is ${sum}. The machine went back to 0022.`
                : "Pass 5 of 5 is over. No repeats are left, so the machine goes on to the next command.",
          ],
          [0o32, 0, "Print S", () => "The printer has typed 000000000017."],
          [0o37, 0o4204, "Stop and show the sum"],
        ],
      },
    ],
  },
};
// Controls that do the same thing: above the console, on the desk, in the guide.
const cues = {
  1: ["start", "act1", "guideRun"],
  2: ["run", "act2", "guideRun"],
  6: ["step", "act5", "guideStep"],
};
export function cue(ids = [], frames = {}) {
  for (const node of document.querySelectorAll(".cue"))
    if (!ids.includes(node.id)) node.classList.remove("cue");
  for (const id of ids) document.getElementById(id)?.classList.add("cue");
  // Frames around the two lamp groups that show commands.
  const panel = document.getElementById("panel");
  panel.classList.toggle("show-next", !!frames.next);
  panel.classList.toggle("show-ran", !!frames.ran);
}
// Address switches that are not yet where the guide wants them.
const wrong = (address) =>
  Array.from({ length: 12 }, (_, i) => "control" + (i + 1)).filter(
    (id, i) =>
      (document.getElementById(id).ariaPressed === "true") !==
      !!((address >> i) & 1),
  );
const octal = (x, n) => x.toString(8).padStart(n, "0");
const press = (name, russian) => `Press <b>${name}</b>, or «${russian}» on the desk`;

export function guideView(box, guide, { action, open }) {
  const { at, lines } = guide.groups[0],
    last = at + lines.length - 1;
  const find = (q) => box.querySelector(q);
  box.innerHTML = `<h2>${guide.title}</h2><p>${guide.goal}</p>
    <div class="buttons"><button class="primary" id="guideRun"></button><button id="guideStep">Step tact</button><button id="guideNext">${guide.next[1]} →</button></div>
    <div id="guideNow" aria-live="polite"><p></p><p class="do"></p></div>
    <div id="guideLamps"><p class="ran"></p><p class="next"></p></div>
    <h3>Commands on the drum</h3>
    <ol class="commands">${lines
      .map(
        ([code, address, text], i) =>
          `<li data-at="${at + i}"><code>${octal(at + i, 4)}</code><code>${octal(code, 2)} ${octal(address, 4)}</code><b>${name(code << 12)}</b><span>${text}</span></li>`,
      )
      .join("")}</ol>
    <h3>Numbers on the drum</h3>
    <ol class="cells">${guide.watch
      .map(
        ([text, a]) =>
          `<li data-cell="${a}"><code>${octal(a, 4)}</code><code></code><span>${text}<i></i></span><b></b></li>`,
      )
      .join("")}</ol>
    <dl class="watch"><dt>S, the accumulator</dt><dd></dd><dt>Paper</dt><dd></dd></dl>
    <p class="legend">${guide.legend}</p>`;
  find("#guideRun").onclick = (e) => action(+e.currentTarget.dataset.do);
  find("#guideStep").onclick = () => action(6);
  find("#guideNext").onclick = () => open(guide.next[0]);
  const put = (node, html) => {
    if (node.innerHTML !== html) node.innerHTML = html;
  };
  return function render({ state: s, drum }) {
    const word = (a) => drum[a] * 2 ** 18 + drum[a + 1];
    const inside = !s.device && s.pc > at && s.pc <= last + 1 && s.origin >= at;
    const waiting = inside && s.stop === 1 && s.origin === at,
      done = inside && s.stop === 1 && s.origin === last,
      paused = s.stop === 4 && ((inside && s.origin !== last) || !!s.device),
      ran = inside && lines[s.origin - at];
    const values = { s: s.s, pc: s.pc, n: word(0o202), sum: word(0o204) };
    const enough = guide.enough?.(values) && ran?.[0] === 0o24 && s.pc !== last;
    let seen = guide.start,
      todo = press("Start", "Начальный пуск"),
      next = 1,
      left = [];
    if (done) {
      seen = guide.done;
      todo = `Go on to the next guide, or press <b>Start again</b> to repeat this one.`;
      next = 0;
      if (guide.look) {
        left = wrong(guide.look.address);
        if (left.length) todo = guide.look.ask;
        else seen = guide.look.seen;
      }
    } else if (s.device) {
      seen = "The tape is being copied to the drum…";
      todo = s.stop ? press("Continue", "Пуск") : "";
      next = s.stop ? 2 : 0;
    } else if (waiting || (inside && s.stop === 4)) {
      seen = waiting ? guide.loaded : ran[3]?.(values) || "";
      const line = lines[s.pc - at];
      todo = enough
        ? press("Continue", "Пуск") + " to run the rest, or keep stepping."
        : `${press("Step tact", "Однотактный режим")}. Next command: <b>${name(line[0] << 12)}</b>, ${line[2][0].toLowerCase() + line[2].slice(1)}.`;
      next = enough ? 2 : 6;
    } else if (!s.stop) {
      seen = ran?.[3]?.(values) || "Running…";
      todo = "";
      next = 0;
    }
    // Screen readers wait for the machine to stop.
    find("#guideNow").setAttribute("aria-busy", !s.stop);
    put(find("#guideNow p"), seen);
    put(find(".do"), todo);
    const pause = !s.stop,
      go = waiting || paused;
    find("#guideRun").dataset.do = pause ? 3 : go ? 2 : 1;
    find("#guideRun").textContent = pause
      ? "Pause"
      : go
        ? "▶ Continue"
        : done
          ? "▶ Start again"
          : "▶ Start";
    find("#guideRun").disabled = false;
    find("#guideStep").disabled = !(waiting || (paused && inside));
    find("#guideNext").hidden = !done;
    // Mark the command that has just run and the one that comes next.
    for (const li of box.querySelectorAll(".commands li")) {
      const here = +li.dataset.at;
      li.classList.toggle("now", !!ran && !waiting && here === s.origin);
      li.classList.toggle("next", next === 6 && here === s.pc);
    }
    // The command register holds the next command. The decoder keeps the last one.
    const still = inside && !!s.stop;
    const lit = { ran: still && ran, next: still && !done };
    put(
      find("#guideLamps .ran"),
      lit.ran
        ? `НОМЕР ОПЕРАЦИИ <code>${octal(s.op, 2)}</code> <b>${name(s.op << 12)}</b> has just run`
        : "",
    );
    put(
      find("#guideLamps .next"),
      lit.next
        ? `РЕГИСТР КОМАНД <code>${split(s.command)}</code> <b>${name(s.command)}</b> comes next`
        : "",
    );
    // Codes 01, 02 and 37 read the cell in their address, and 16 writes it.
    const used = ran && !waiting && [1, 2, 0o16, 0o37].includes(ran[0]) && ran[1];
    const number = (x) => x + (x > 7 ? ` · octal ${octal(x, 1)}` : "");
    for (const li of box.querySelectorAll(".cells li")) {
      const a = +li.dataset.cell,
        here = used === 0o4000 + a;
      li.classList.toggle("now", here);
      li.children[1].textContent = inside
        ? octal(drum[a], 6) + " " + octal(drum[a + 1], 6)
        : "";
      li.querySelector("i").textContent = !here
        ? ""
        : ran[0] === 0o16
          ? "written"
          : "read";
      li.lastChild.textContent = inside ? number(word(a)) : "–";
    }
    const [sum, paper] = box.querySelectorAll("dd");
    sum.textContent = inside ? number(s.s) : "–";
    paper.textContent =
      document.getElementById("paper").textContent.trim().split("\n").pop() || "–";
    cue(done ? left : cues[next], lit);
  };
}
