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

export function holds(memory, build) {
  const { origin } = build.debug;
  const size = Math.ceil(payload(build) / 256) * 256;
  for (let i = 0; i < size; i++) {
    const at = origin + i;
    if (memory[i] !== (build.kind[at] ? build.bytes[at] : 0)) return false;
  }
  return true;
}
