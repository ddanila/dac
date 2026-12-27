// Portable keyboard text adapter and one-way native FAST exporter.
// Only native export parses expressions here. RUN always uses the guest ROM.
export function encode(text, keys) {
  const names = Object.keys(keys).sort((a, b) => b.length - a.length);
  const bytes = [];
  const s = text.toUpperCase().replaceAll("\r", "");
  for (let i = 0; i < s.length;) {
    if (s[i] === " " || s[i] === "\t") {
      i++;
      continue;
    }
    const token = names.find((k) => s.startsWith(k, i));
    if (!token) throw Error("Unknown key near " + s.slice(i, i + 12));
    bytes.push(keys[token]);
    i += token.length;
  }
  return bytes;
}

export function listing(ram, keys) {
  const name = Object.fromEntries(Object.entries(keys).map(([k, v]) => [v, k]));
  const rows = [];
  for (let i = 1; i <= 199; i++) {
    const page = ram[3840 + i] & 15;
    if (!page) continue;
    let at = page * 256 + ram[3584 + i] + 1;
    const tokens = [];
    while (ram[at] !== 81 && tokens.length < 64) tokens.push(name[ram[at++]]);
    rows.push(i + " " + tokens.join(" ").replace(/(?<=\d) (?=\d)/g, ""));
  }
  return rows.join("\n");
}

const priority = {
  OR: 1,
  XOR: 2,
  AND: 3,
  "=": 4,
  "#": 4,
  "<": 4,
  ">": 4,
  "<=": 4,
  ">=": 4,
  SLT: 4,
  NORM: 4,
  SHL: 5,
  SHR: 5,
  "+": 6,
  "-": 6,
  "*": 7,
  "/": 7,
  MOD: 7,
  QMUL: 7,
};
const helpers = {
  input: `proc input_number(): word
    word n=0
    byte k=read_key()
    while k<>81
        n=n*10+word(k)
        k=read_key()
    end
    return n
end`,
  print: `proc show(n: word)
    byte started=0
${[10000, 1000, 100, 10]
  .map(
    (k) => `    byte d${k}=0
    while n>=${k}
        d${k}+=1
        n-=${k}
    end
    if d${k} or started
        put(48+d${k})
        started=1
    end`,
  )
  .join("\n")}
    put(48+byte(n))
    put(13)
    put(10)
end`,
  qmul: `proc qmul(x: word, y: word): word
    long p=long(integer(x))*long(integer(y))
    return word(p/4096)
end`,
  norm: `proc norm(a: word, b: word): word
    long x=long(integer(a))
    long y=long(integer(b))
    if x>8192 or x< -8192 or y>8192 or y< -8192
        return 1
    end
    return word(x*x+y*y>67108864)
end`,
};

export function nativeProject(text, { keys, libraries }) {
  const names = Object.fromEntries(
    Object.entries(keys).map(([k, v]) => [v, k]),
  );
  const lines = new Map();
  for (const row of text.trim().split(/\r?\n/)) {
    const match = row.trim().match(/^(\d+)(.*)$/);
    if (!match || +match[1] < 1 || +match[1] > 199)
      throw Error("Expected lines 1–199");
    const tokens = encode(match[2], keys).map((n) => names[n]);
    if (tokens.length) lines.set(+match[1], tokens);
    else lines.delete(+match[1]);
  }
  const main = [],
    procs = [],
    blocks = [],
    globals = new Set(),
    used = new Set(),
    bytes = new Set(),
    files = {};
  let body = main,
    tokens,
    line;
  function take(want) {
    const t = tokens.shift();
    if (!t || (want && t !== want))
      throw Error("Line " + line + " expected " + (want || "operand"));
    return t;
  }
  function letter() {
    const t = take();
    if (!/^[A-Z]$/.test(t)) throw Error("Expected variable on line " + line);
    return t;
  }
  function variable() {
    const v = letter();
    globals.add("word " + v + "=0");
    return v;
  }
  function decimal() {
    const v = "dec" + letter();
    globals.add("decimal " + v + "=0");
    return v;
  }
  function index(v) {
    globals.add("byte arr" + v + "[256]");
    take("[");
    const i = expr();
    take("]");
    return "arr" + v + "[byte(" + i + ")]";
  }
  function number() {
    let n = take();
    if (!/^\d$/.test(n)) throw Error("Expected digits on line " + line);
    while (/^\d$/.test(tokens[0])) n += take();
    return n;
  }
  function expr(min = 1) {
    let x;
    if (tokens[0] === "(") {
      take();
      x = expr();
      take(")");
    } else if (tokens[0] === "-" || tokens[0] === "NOT")
      x = "(" + take().toLowerCase() + " " + expr(8) + ")";
    else if (/^\d$/.test(tokens[0])) x = "word(" + number() + ")";
    else {
      x = variable();
      if (tokens[0] === "[") x = "word(" + index(x) + ")";
    }
    while (priority[tokens[0]] >= min) {
      const op = take(),
        y = expr(priority[op] + 1);
      if (op === "QMUL" || op === "NORM") {
        used.add(op.toLowerCase());
        x = op.toLowerCase() + "(" + x + "," + y + ")";
      } else if (op === "SLT")
        x = "word(integer(" + x + ")<integer(" + y + "))";
      else
        x =
          "word(" +
          x +
          " " +
          (op === "#" ? "<>" : op.toLowerCase()) +
          " " +
          y +
          ")";
    }
    return x;
  }
  function add(code) {
    body.push("    ".repeat(blocks.length + 1) + code);
  }
  function store(v, x) {
    add(v + "=" + (bytes.has(v) ? "byte(" + x + ")" : x));
  }
  for ([line, tokens] of [...lines].sort((a, b) => a[0] - b[0])) {
    const op = take();
    add("// " + line);
    if (op === "BYTE") {
      const v = variable();
      bytes.add(v);
      add(v + "=byte(" + v + ")");
    } else if (op === "PRINT") {
      used.add("print");
      add("show(" + expr() + ")");
    } else if (op === "PUT") add("put(byte(" + expr() + "))");
    else if (op === "KEY" || op === "INPUT") {
      if (op === "INPUT") used.add("input");
      store(variable(), op === "INPUT" ? "input_number()" : "read_key()");
    } else if (op === "PROC") {
      body = procs;
      body.push("proc run" + letter() + "()");
      blocks.push({ op });
    } else if (op === "CALL") add("run" + letter() + "()");
    else if (op === "IF" || op === "WHILE" || op === "REPEAT") {
      add(op.toLowerCase() + (op === "REPEAT" ? "" : " " + expr()));
      blocks.push({ op });
    } else if (op === "ELSE") {
      body.push("    ".repeat(blocks.length) + "else");
    } else if (op === "UNTIL") {
      blocks.pop();
      add("until " + expr());
    } else if (op === "FOR") {
      const v = variable();
      take("=");
      const start = expr();
      take("UNTIL");
      const limit = "lim" + line,
        flag = "active" + line;
      add("word " + limit + "=" + expr());
      store(v, start);
      add("byte " + flag + "=" + v + "<=" + limit);
      add("while " + flag);
      blocks.push({ op, v, limit, flag });
    } else if (op === "END") {
      const b = blocks.pop();
      if (!b) throw Error("Unmatched END on line " + line);
      if (b.op === "FOR") {
        add("    if " + b.v + "=" + b.limit);
        add("        " + b.flag + "=0");
        add("    else");
        add("        " + b.v + "+=1");
        add("    end");
      }
      if (b.op === "PROC") {
        body.push("end");
        body = main;
      } else add("end");
    } else if (op === "DEC") {
      const v = decimal();
      take("=");
      add(v + "=" + number());
    } else if (op === "DPRINT") {
      const v = decimal();
      for (let i = 15; i >= 0; i--) add("put(48+digit(" + v + "," + i + "))");
      add("put(13)");
      add("put(10)");
    } else if (op === "BCDADD" || op === "BCDSUB") {
      const d = decimal();
      take(",");
      const x = decimal();
      take(",");
      add(d + "=" + x + (op === "BCDADD" ? "+" : "-") + decimal());
    } else {
      tokens.unshift(op);
      const v = variable(),
        dst = tokens[0] === "[" ? index(v) : v;
      take("=");
      const value = expr();
      if (dst === v) store(v, value);
      else add(dst + "=byte(" + value + ")");
    }
    if (tokens.length)
      throw Error("Unexpected " + tokens[0] + " on line " + line);
  }
  if (blocks.length) throw Error("Unclosed block");
  const source = [
    ...globals,
    ...[...used].map((k) => helpers[k]),
    ...procs,
    "proc main()",
    ...main,
    "end",
  ].join("\n");
  const imports = [];
  if (source.includes("put(")) {
    files["display.asm"] = libraries.display;
    imports.push("extern proc put(code: byte)");
  }
  if (source.includes("read_key(")) {
    files["keyboard.asm"] = libraries.keyboard;
    imports.push("extern proc read_key(): byte");
  }
  files["main.fast"] = [...imports, source, ""].join("\n");
  return { version: 1, entry: "main.fast", files, kib: 4, opt: 2, args: [] };
}
