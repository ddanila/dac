// A FAST project is one program, or a cassette with several segments. They all lie at the
// same address of program RAM, so each one has its own maps.
export const programs = (build) =>
  build ? [build, ...(build.segments ?? [])] : [];

// Program RAM can also hold something that is no segment of the project.
export const unknown = (build) => ({
  ...build,
  source: "",
  debug: {
    ...build.debug,
    pcs: {},
    frames: {},
    lines: {},
    locations: [],
    done: null,
    trap: null,
    rangeTrap: null,
    sqrtTrap: null,
  },
});

// The size of the code. Zeros fill the last page of a program on tape.
export function payload(build) {
  const { origin } = build.debug;
  let end = origin + build.link.capacity;
  while (end > origin && !build.kind[end - 1]) end--;
  return end - origin;
}

// The cells of the global variables. Each procedure of these programs knows them by the
// same name.
export function common(builds) {
  // A routine in assembly lists only its parameters. A procedure in FAST also knows TRUE.
  const frames = builds
    .flatMap((b) => Object.values(b.debug.frames))
    .filter((f) => f.variables?.true);
  const { ram } = builds[0].debug;
  const [first, ...others] = frames.map((f) =>
    Object.entries(f.variables).map(([name, [, v]]) => name + " " + v),
  );
  const rest = others.map((x) => new Set(x));
  const cells = new Set();
  for (const text of first ?? []) {
    if (!rest.every((x) => x.has(text))) continue;
    for (const cell of text.slice(text.indexOf(" ") + 1).split(","))
      if (Object.hasOwn(ram, cell)) cells.add(ram[cell]);
  }
  return cells;
}

const magic = [0x46, 0x41, 0x53, 0x54, 1, 0, 32, 0, 32];

const isProgram = (tape, at) => magic.every((x, i) => tape[at + i] === x);
const after = (tape, at) => at + 256 * (1 + tape[at + 9]);

// What lies behind the programs on the cassette of a project
export function behind(tape) {
  let at = 0;
  while (isProgram(tape, at)) at = after(tape, at);
  return tape.slice(at);
}

// The code sizes of the programs in a recording, or null unless it is nothing but
// complete programs. A zone with the size and the checksum comes before the code.
export function recorded(tape) {
  const sizes = [];
  for (let at = 0; at < tape.length;) {
    if (!isProgram(tape, at)) return null;
    const end = after(tape, at);
    if (end > tape.length) return null;
    const code = tape.subarray(at + 256, end);
    if ((code.reduce((sum, x) => sum + x, 0) & 255) !== tape[at + 10])
      return null;
    sizes.push(code.findLastIndex((x) => x) + 1);
    at = end;
  }
  return sizes.length ? sizes : null;
}

export function holds(memory, build) {
  const { origin } = build.debug;
  const size = Math.ceil(payload(build) / 256) * 256;
  for (let i = 0; i < size; i++) {
    const at = origin + i;
    if (memory[i] !== (build.kind[at] ? build.bytes[at] : 0)) return false;
  }
  return true;
}
