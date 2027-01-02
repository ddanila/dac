// © LLM, Danila Sukharev, 2027. Host studies, modern code throughout.
// Н. Н. Гаврикова, В. П. Островский, МПСС 1989 №1 p. 78.
// Transcribed command signals A0 A1 RD WR НУ, sampled during transfer.
export const signals = {
  НУ: "10110",
  ППБ: "00101",
  ПБ: "10101",
  ПБП: "01101",
  ПК: "11101",
  ВПБ: "00011",
  ВБ: "10011",
  ВБП: "01011",
  ВУС: "11011",
};
export function bus(commands) {
  return commands.map((cmd) => {
    if (!Object.hasOwn(signals, cmd)) throw Error("Unknown bus command " + cmd);
    return [
      cmd,
      ...signals[cmd],
      cmd === "НУ" ? "reset" : cmd.startsWith("П") ? "receive" : "send",
    ];
  });
}
// МПСС 1987 №6 p. 68. Abstract handshake, illustrative N/A/F functions.
export function camac(requests) {
  const regs = new Map(),
    rows = [];
  for (const [n, a, f, data = 0] of requests) {
    if (
      ![n, a, f, data].every(Number.isInteger) ||
      n < 1 ||
      n > 23 ||
      a < 0 ||
      a > 15 ||
      ![0, 16, 9].includes(f) ||
      data < 0 ||
      data > 65535
    )
      throw Error("N 1–23, A 0–15, F 0/9/16, data 0–65535");
    const key = n + "/" + a;
    if (f !== 0) regs.set(key, f === 9 ? 0 : data);
    rows.push(
      [n, a, f, "request", data],
      [n, a, f, "acknowledge", regs.get(key) ?? 0],
    );
  }
  return rows;
}

// New 8080 subset for КРОСС-МИКРОС and МИКРОС-Т. A virtual port
// connects the target to a latch. BDOS calls 2 and 9 model CP/M console I/O.
const ops = {
  NOP: [0, 1],
  HLT: [118, 1],
  INR: [60, 1],
  DCR: [61, 1],
  MVI: [62, 2],
  ADI: [198, 2],
  CPI: [254, 2],
  JNZ: [194, 3],
  JZ: [202, 3],
  JMP: [195, 3],
  OUT: [211, 2],
  IN: [219, 2],
  STA: [50, 3],
  LDA: [58, 3],
  CALL: [205, 3],
  RET: [201, 1],
  LXI: [17, 3],
};
function literal(s, max) {
  const n = /^[0-9A-F]+H$/i.test(s) ? parseInt(s.slice(0, -1), 16) : Number(s);
  if (!s || !Number.isInteger(n) || n < 0 || n > max)
    throw Error("Invalid operand " + s);
  return n;
}
export function assemble(text) {
  const labels = new Map(),
    instructions = [];
  let address = 256;
  for (const raw of text.split("\n")) {
    let s = raw.split(";")[0].trim().toUpperCase();
    const label = /^(\w+):/.exec(s);
    if (label) {
      if (labels.has(label[1])) throw Error("Duplicate label");
      labels.set(label[1], address);
      s = s.slice(label[0].length).trim();
    }
    if (!s) continue;
    const [op, ...rest] = s.split(/[\s,]+/);
    if (!Object.hasOwn(ops, op)) throw Error(s);
    let [code, len] = ops[op];
    if (op === "MVI") {
      const r = rest.shift();
      if (!["A", "C", "E"].includes(r)) throw Error(s);
      code = { A: 62, C: 14, E: 30 }[r];
    }
    if ((op === "INR" || op === "DCR") && rest.shift() !== "A") throw Error(s);
    if (op === "LXI" && rest.shift() !== "D") throw Error(s);
    if (rest.length !== Number(len > 1)) throw Error(s);
    instructions.push({ address, s, code, len, arg: rest[0] });
    address += len;
    if (address > 65536) throw Error("Memory full");
  }
  const bytes = [];
  for (const { arg, code, len } of instructions) {
    bytes.push(code);
    if (len > 1) {
      const n = labels.get(arg) ?? literal(arg, len === 2 ? 255 : 65535);
      if (len === 2 && n > 255) throw Error("Byte overflow");
      bytes.push(n & 255);
      if (len === 3) bytes.push(n >> 8);
    }
  }
  return { bytes, instructions };
}
export function monitor(text, steps = 1000, port = 0) {
  const { bytes, instructions } = assemble(text),
    memory = new Uint8Array(65536);
  memory.set(bytes, 256);
  const byPC = new Map(instructions.map((i) => [i.address, i]));
  const stack = [],
    trace = [],
    ports = new Map();
  let pc = 256,
    a = 0,
    c = 0,
    de = 0,
    z = false,
    output = "",
    halt = false;
  if (!Number.isInteger(steps) || steps < 1 || steps > 5000)
    throw Error("Choose 1–5000 steps");
  while (!halt && trace.length < steps) {
    const ins = byPC.get(pc);
    if (!ins || memory[pc] !== ins.code) throw Error("No instruction at " + pc);
    const b = memory[pc + 1],
      w = b + 256 * memory[pc + 2],
      here = pc;
    pc += ins.len;
    let event = "";
    switch (ins.code) {
      case 0:
        break;
      case 118:
        halt = true;
        break;
      case 62:
        a = b;
        break;
      case 14:
        c = b;
        break;
      case 30:
        de = (de & 65280) | b;
        break;
      case 17:
        de = w;
        break;
      case 60:
      case 61:
      case 198:
        a = (a + (ins.code === 60 ? 1 : ins.code === 61 ? -1 : b)) & 255;
        z = a === 0;
        break;
      case 254:
        z = a === b;
        break;
      case 194:
        if (!z) pc = w;
        break;
      case 202:
        if (z) pc = w;
        break;
      case 195:
        pc = w;
        break;
      case 211:
        ports.set(b, a);
        event = "port " + b + " ← " + a;
        break;
      case 219:
        a = ports.get(b) ?? literal(String(port), 255);
        break;
      case 50:
        memory[w] = a;
        event = "[" + w + "] ← " + a;
        break;
      case 58:
        a = memory[w];
        break;
      case 205:
        if (w !== 5) {
          stack.push(pc);
          pc = w;
          break;
        }
        if (c === 2) event = String.fromCharCode(de & 255);
        else if (c === 9) {
          for (let j = de; j < 65536 && memory[j] !== 36; j++) {
            if (j - de >= 255 || j === 65535) throw Error("Missing $");
            event += String.fromCharCode(memory[j]);
          }
        } else throw Error("BDOS 2 and 9 only");
        output += event;
        break;
      case 201:
        if (!stack.length) halt = true;
        else pc = stack.pop();
        break;
    }
    trace.push([
      here.toString(16).padStart(4, "0"),
      ins.s,
      a,
      +z,
      pc.toString(16),
      event,
    ]);
  }
  return { trace, halt, bytes, output, ports: Object.fromEntries(ports) };
}

// Комаров & Туманов, МПСС 1986 №6 pp. 20–21. Reconstruct the
// three printed GIO' HEX(FFF6) probes and distinguish the fast starts.
export function gio(code, arg) {
  if (code === "FFF6") {
    const reg = new Map([
      ["A", "174056"],
      ["E", "173766"],
      ["F", "173474"],
    ]).get(arg);
    if (!reg) throw Error("Select printed argument A, E or F");
    return ["76000", reg, parseInt(reg, 8), "stop"];
  }
  const start = { "80BC": "76200", "00BD": "76400" }[code];
  if (!start) throw Error("Unknown example");
  return [start, "—", "—", "start resident fragment"];
}

// FORTH-88R after Шмалько and Винников, 1990 №3. Two logical 64K pages.
// An execution token points at a code field that selects a native routine.
export function forth(source) {
  const dictionary = new Uint16Array(32768),
    names = new Map(),
    stack = [],
    output = [],
    trace = [];
  const native = [null],
    frames = [];
  let here = 1;
  const add = (name, fn) => {
    names.set(name, here);
    dictionary[here++] = native.push(fn) - 1;
  };
  const pop = () => {
    if (!stack.length) throw Error("Empty stack");
    return stack.pop();
  };
  add("EXIT", () => frames.pop());
  const exit = names.get("EXIT");
  add("LIT", () => stack.push((dictionary[frames.at(-1).ip++] << 16) >> 16));
  const lit = names.get("LIT");
  add("DUP", () => {
    const v = pop();
    stack.push(v, v);
  });
  add("DROP", pop);
  add("SWAP", () => {
    const a = pop(),
      b = pop();
    stack.push(a, b);
  });
  add(".", () => output.push(pop()));
  for (const [name, fn] of Object.entries({
    "+": (a, b) => a + b,
    "-": (a, b) => a - b,
    "*": (a, b) => a * b,
    "/": (a, b) => {
      if (!b) throw Error("Division by zero");
      return a / b;
    },
  }))
    add(name, () => {
      const b = pop();
      stack.push((fn(pop(), b) << 16) >> 16);
    });
  const colon = native.push((xt) => frames.push({ ip: xt + 1 })) - 1,
    main = [];
  let compiling = false;
  const emit = (v) => {
    if (compiling) dictionary[here++] = v;
    else main.push(v);
  };
  const words = source.trim().toUpperCase().split(/\s+/);
  if (words.length > 8000) throw Error("Dictionary limit");
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === ":") {
      const n = words[++i];
      if (compiling || !n || names.has(n)) throw Error("Invalid definition");
      names.set(n, here);
      dictionary[here++] = colon;
      compiling = true;
    } else if (w === ";") {
      if (!compiling) throw Error("Unexpected ;");
      emit(exit);
      compiling = false;
    } else if (/^-?\d+$/.test(w)) {
      emit(lit);
      emit(+w);
    } else if (names.has(w) && !["LIT", "EXIT"].includes(w)) emit(names.get(w));
    else throw Error("Unknown word " + w);
  }
  if (compiling) throw Error("Missing ;");
  dictionary.set([...main, exit], here);
  frames.push({ ip: here });
  while (frames.length) {
    if (trace.length >= 2000) throw Error("Thread limit");
    const ip = frames.at(-1).ip++,
      xt = dictionary[ip],
      code = dictionary[xt];
    native[code](xt);
    trace.push([ip, xt, code, stack.slice(-6).join(" ")]);
  }
  return { trace, stack, output };
}

// Modern loader illustration. The printed resident program starts at 76000
// octal. Show which 16-bit cells change when a shorter starter is sent.
export function loadFragment(words, patch) {
  if (
    !words.length ||
    words.length > 1024 ||
    patch.length > words.length ||
    ![...words, ...patch].every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 65535,
    )
  )
    throw Error("Supply up to 1024 words and a shorter starter");
  return words.map((w, i) => [
    (0o76000 + i).toString(8),
    w,
    patch[i] ?? w,
    i < patch.length ? "transfer" : "resident",
  ]);
}
